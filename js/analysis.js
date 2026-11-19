/* Turns raw simulated counts into results, labels and executive briefs. Pure functions, no DOM. */
(function (root) {
  const S = typeof require !== 'undefined' ? require('./stats.js') : root.Stats;
  const D = typeof require !== 'undefined' ? require('./data.js') : root.Data;

  const MIN_LIFT = 0.02;       // minimum meaningful lift (2 pp)
  const THIN_ARM = 1000;       // fewer than this per arm = limited subgroup evidence

  const pp = (f, d = 1) => (f >= 0 ? '+' : '−') + Math.abs(f * 100).toFixed(d) + ' pp';
  const pct = (f, d = 1) => (f * 100).toFixed(d) + '%';
  const ciPP = (r) => `${r.lo >= 0 ? '+' : '−'}${Math.abs(r.lo * 100).toFixed(1)} to ${r.hi >= 0 ? '+' : '−'}${Math.abs(r.hi * 100).toFixed(1)} pp`;
  const num = (n) => n.toLocaleString('en-US');
  const signed = (f, d = 1) => (f >= 0 ? '+' : '−') + Math.abs(f).toFixed(d);

  function verdictFor(r, nPerArm) {
    if (r.lo > 0) return r.lo >= MIN_LIFT ? 'clear' : (r.diff >= MIN_LIFT ? 'promising' : 'small');
    if (r.hi < 0) return 'negative';
    return 'inconclusive';
  }

  const VERDICT_TEXT = {
    clear: 'Clear gain',
    promising: 'Promising',
    small: 'Small gain',
    inconclusive: 'Inconclusive',
    negative: 'Likely harmful',
  };

  function limited(r, nPerArm) {
    return nPerArm < THIN_ARM || (r.hi - r.lo) > 0.06;
  }

  /** Tickets guardrail: Pass / Watch / Breach */
  function ticketStatus(t, limit) {
    if (t.hi <= limit) return 'pass';
    if (t.diff <= limit) return 'watch';
    return 'breach';
  }

  /** Teammate-invite secondary metric: Stable / Watch / Decline (percentage points) */
  function inviteStatus(r) {
    if (r.diff > -0.01) return 'stable';
    if (r.diff >= -0.03) return 'watch';
    return 'decline';
  }

  function analyse(exp) {
    const seg = {};
    for (const key of ['small', 'larger']) {
      seg[key] = {
        arms: exp.arms[key], tickets: exp.tickets[key], invites: exp.invites[key],
      };
    }
    seg.all = {
      arms: { c: S.addArms(seg.small.arms.c, seg.larger.arms.c), v: S.addArms(seg.small.arms.v, seg.larger.arms.v) },
      tickets: { c: S.addArms(seg.small.tickets.c, seg.larger.tickets.c), v: S.addArms(seg.small.tickets.v, seg.larger.tickets.v) },
      invites: { c: S.addArms(seg.small.invites.c, seg.larger.invites.c), v: S.addArms(seg.small.invites.v, seg.larger.invites.v) },
    };
    const out = {};
    for (const key of ['all', 'small', 'larger']) {
      const s = seg[key];
      const act = S.twoProportion(s.arms.c, s.arms.v);
      const nArm = Math.min(s.arms.c.n, s.arms.v.n);
      const tk = S.ratePer100(s.tickets.c, s.tickets.v);
      const inv = S.twoProportion(s.invites.c, s.invites.v);
      out[key] = {
        key, c: s.arms.c, v: s.arms.v, act, nArm,
        verdict: verdictFor(act, nArm),
        limited: limited(act, nArm),
        needed: S.sampleSizePerArm(act.p1, MIN_LIFT),
        tk, tkStatus: ticketStatus(tk, exp.guardrail.limit),
        tickets: s.tickets,
        inv, invStatus: inviteStatus(inv), invites: s.invites,
      };
    }
    out.interaction = S.diffOfLifts(out.small.act, out.larger.act);
    return out;
  }

  const FIT = {
    well: 'Well supported by the evidence',
    partly: 'Partly supported by the evidence',
    weak: 'Weakly supported by the evidence',
  };

  /** Executive brief for (experiment, decision). R is the output of analyse(). */
  function buildBrief(expId, decision, R) {
    const exp = D.EXPERIMENTS[expId];
    const { all, small, larger, interaction: ix } = R;
    const lg = `${pp(larger.act.diff)} (95% CI ${ciPP(larger.act)}) with ${num(larger.nArm)} trials per arm`;
    const sm = `${pp(small.act.diff)} (95% CI ${ciPP(small.act)}) with ${num(small.nArm)} trials per arm`;
    const ov = `${pp(all.act.diff)} (95% CI ${ciPP(all.act)})`;
    const tkRange = `95% CI ${signed(all.tk.lo, 1)} to ${signed(all.tk.hi, 1)}`;
    const tkLine = `Support tickets per 100 trials moved ${signed(all.tk.diff, 1)} (${tkRange}) against a limit of +${exp.guardrail.limit.toFixed(1)}.`;
    const invLine = `Teammate invites within 14 days moved ${pp(all.inv.diff)} overall.`;
    const needL = `about ${num(larger.needed)} trials per arm to detect a ${pp(MIN_LIFT)} lift in larger teams (collected: ${num(larger.nArm)})`;
    const ixLine = `The gap between the two segment lifts is ${pp(ix.diff)} (95% CI ${ciPP(ix)}; p = ${ix.pValue.toFixed(2)}).`;
    const extraT = Math.round(all.tk.diff * 100 / 10) * 10;       // extra tickets per 10,000 trials
    const extraA = Math.round(all.act.diff * 10000 / 10) * 10;    // extra activated accounts per 10,000 trials
    const share = pct(D.FUNNEL.small[0] / D.FUNNEL.all[0], 0);

    const B = {};
    if (expId === 'guidance') {
      const notProven = `The test was not built to show that small and larger teams respond differently. ${ixLine} That is itself inconclusive, so the wider larger-team interval may reflect its smaller sample rather than a different response.`;
      B.roll = {
        fit: 'well', title: 'Roll out guided setup to small teams first; keep testing larger teams',
        lead: 'A small-team rollout is a reasonable first step. It does not claim that larger teams respond differently.',
        supports: [
          `Why small teams first: they show the clearest gain, ${sm}. The interval sits above zero.`,
          `Small teams are ${share} of trials, and workspace set up is their biggest drop-off, so the change targets where they stall.`,
          `Overall activation rose ${ov} and the ticket guardrail passed. ${tkLine}`,
          'The rollout is low-risk and reversible, especially with a holdout group.',
        ],
        limits: [
          `Why larger teams remain inconclusive: ${lg}. The interval runs from a small decline (${pp(larger.act.lo)}) to a gain bigger than the small-team estimate (${pp(larger.act.hi)}), so the data neither show a benefit nor rule one out.`,
          notProven,
          'Four weeks cannot show retention or revenue effects.',
        ],
        next: [
          'Ship to small teams (1–10 seats) and keep a 10% holdout for 4 weeks to confirm the lift holds.',
          `Keep larger teams in the experiment until there are ${needL}.`,
          'Check 30-day retention of newly activated small teams and ticket topics.',
        ],
      };
      B.refine = {
        fit: 'partly', title: 'Refine before a wider rollout',
        lead: 'Reasonable for larger teams, but it delays a gain that is already clear for small teams.',
        supports: [
          `Larger teams are inconclusive (${lg}), so more data or a better-targeted variant is justified there.`,
          `Small teams show a clear gain (${sm}) and the guardrail passed, so there is little reason to hold them back.`,
        ],
        limits: [
          notProven,
          'Refining the whole product would postpone value you can already capture in the segment with most trials.',
        ],
        next: [
          'Split the decision: ship to small teams now, and refine only the larger-team experience (for example an admin or approval step).',
          `Re-test larger teams with ${needL}.`,
        ],
      };
      B.stop = {
        fit: 'weak', title: 'Stopping discards a clear small-team gain',
        lead: 'Not supported: the data do not show harm, and one segment shows a clear benefit.',
        supports: [
          `The open question is larger teams (${lg}). An interval that includes zero is missing evidence, not evidence of no effect.`,
        ],
        limits: [
          `Small teams gained ${pp(small.act.diff)} (95% CI ${ciPP(small.act)}) and the ticket guardrail passed.`,
          notProven,
        ],
        next: [
          'If cost is the concern, ship the variant to small teams only and drop the larger-team follow-up.',
          'Document the result so the larger-team question can be revisited with a powered test.',
        ],
      };
    } else {
      const ticketsMatter = `Tickets matter even though activation improved. The variant raised them by ${signed(all.tk.diff, 1)} per 100 trials (${tkRange}), past the agreed +${exp.guardrail.limit.toFixed(1)} limit. Per 10,000 trials that is roughly ${num(extraT)} more tickets alongside roughly ${num(extraA)} more activated accounts. Rising tickets can signal confusion, such as unclear sample data, and they use support capacity that grows with volume.`;
      const gap = `Segment results are directional. The gap between the two lifts is ${pp(ix.diff)} (95% CI ${ciPP(ix)}; p = ${ix.pValue.toFixed(2)}), unadjusted for the several comparisons made, so treat it as a hint rather than proof.`;
      B.roll = {
        fit: 'weak', title: 'A full rollout gets ahead of the evidence',
        lead: 'Activation improved, but the support-ticket guardrail failed.',
        supports: [
          `Activation rose ${ov} overall; small teams ${sm}.`,
        ],
        limits: [
          ticketsMatter,
          `${invLine} Activation counts both groups equally, but fewer invites may mean weaker adoption later.`,
          `Larger teams: ${lg}. The point estimate is ${larger.act.diff < 0 ? 'negative' : 'near zero'}, and tickets in that segment rose ${signed(larger.tk.diff, 1)} per 100.`,
          gap,
        ],
        next: [
          'If leadership wants to ship anyway, limit it to small teams and set a ticket alert at +1.0 per 100.',
          'Look at 30-day retention and active seats before deciding how much invite loss matters.',
        ],
      };
      B.refine = {
        fit: 'well', title: 'Refine: keep the small-team gain, fix the support and invite costs',
        lead: 'The idea shows promise for small teams. The side effects are what need fixing.',
        supports: [
          `Small teams gained ${sm}.`,
          ticketsMatter,
          `${invLine} Deferring the prompt may be costing collaboration.`,
        ],
        limits: [
          `Larger teams are inconclusive (${lg}).`,
          'We do not yet know why tickets rose. Sample-data confusion is plausible but untested.',
          gap,
        ],
        next: [
          'Review ticket topics for the variant. If sample data is the cause, label it clearly and make it easy to clear.',
          'Re-introduce the invite prompt right after the first workflow runs, and re-test.',
          `Power the larger-team subgroup properly: ${needL}.`,
        ],
      };
      B.stop = {
        fit: 'partly', title: 'Stop is defensible, but gives up a promising small-team result',
        lead: 'Cautious and reasonable, though it may be an early exit.',
        supports: [
          ticketsMatter,
          `${invLine}`,
          `Larger teams show no benefit (${lg}).`,
        ],
        limits: [
          `Small teams gained ${pp(small.act.diff)} (95% CI ${ciPP(small.act)}), a clear result.`,
          'The side effects look fixable, so stopping may discard value that a revised variant could keep.',
        ],
        next: [
          'If you stop, record the small-team learning and the ticket cause.',
          'Consider a narrower follow-up test for small teams with a deferred but still visible invite prompt.',
        ],
      };
    }
    const b = B[decision];
    return Object.assign({ decision, expName: exp.name, fitText: FIT[b.fit] }, b);
  }

  const api = { MIN_LIFT, THIN_ARM, VERDICT_TEXT, analyse, buildBrief, pp, pct, ciPP, num, signed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Analysis = api;
})(typeof window !== 'undefined' ? window : globalThis);
