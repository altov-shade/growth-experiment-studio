/* Growth Experiment Studio: Diagnose -> Test -> Decide. All data is simulated. */
(function () {
  const D = window.Data, A = window.Analysis;
  const { pp, pct, ciPP, num, signed } = A;
  const $ = (s, r = document) => r.querySelector(s);

  const state = {
    step: 'diagnose',          // diagnose | test | decide
    segment: 'all',            // all | small | larger | compare
    exp: null,                 // guidance | explore
    revealed: false,
    resSeg: 'all',
    decision: null,            // roll | refine | stop
  };
  window.__state = state; // exposed for testing/debugging

  const STEP_DEFS = [
    { key: 'diagnose', n: 1, t: 'Diagnose', s: 'Where do trials stall?' },
    { key: 'test', n: 2, t: 'Test', s: 'Pick a hypothesis' },
    { key: 'decide', n: 3, t: 'Decide', s: 'Read results, choose' },
  ];
  const order = ['diagnose', 'test', 'decide'];

  /* ---------- helpers ---------- */
  const segClass = { all: 'all', small: 'small', larger: 'larger' };
  const segChip = (k) => k === 'small' ? 'small-c' : k === 'larger' ? 'larger-c' : 'neutral';

  function drops(f) {
    return f.map((v, i) => i === 0 ? null : { lost: f[i - 1] - v, pct: 1 - v / f[i - 1] });
  }
  function biggest(f) {
    const d = drops(f); let b = 1;
    for (let i = 2; i < d.length; i++) if (d[i].pct > d[b].pct) b = i;
    return b;
  }
  function pVal(p) { return p < 0.001 ? '< 0.001' : p.toFixed(3); }

  /* ---------- stepper ---------- */
  function renderStepper() {
    $('#stepper').innerHTML = STEP_DEFS.map((s) => {
      const idx = order.indexOf(s.key), cur = order.indexOf(state.step);
      const disabled = s.key === 'decide' && !state.exp;
      const cls = ['step', s.key === state.step ? 'current' : '', idx < cur ? 'done' : ''].join(' ');
      return `<button class="${cls}" data-go="${s.key}" data-fk="step-${s.key}" ${disabled ? 'disabled title="Choose an experiment in Test first"' : ''} ${s.key === state.step ? 'aria-current="step"' : ''}>
        <span class="dot">${idx < cur ? '✓' : s.n}</span>
        <span><span class="t">${s.t}</span><br><span class="s">${s.s}</span></span></button>`;
    }).join('');
  }

  /* ---------- DIAGNOSE ---------- */
  function funnelRowsSingle(seg) {
    const f = D.FUNNEL[seg], d = drops(f), big = biggest(f);
    return D.STEPS.map((st, i) => {
      const w = (f[i] / f[0]) * 100;
      let html = `<div class="f-row"><div class="f-label">${st.label}<small>${st.hint}</small></div>
        <div class="f-bar-wrap"><div class="f-track"><div class="f-bar ${segClass[seg]}" style="width:${w}%">${pct(f[i] / f[0], 0)}</div></div>
        <div class="f-count"><b class="num">${num(f[i])}</b> trials</div></div></div>`;
      if (i < D.STEPS.length - 1) {
        const n = d[i + 1], isBig = i + 1 === big;
        html += `<div class="f-conn"><span></span><div><span class="chip ${isBig ? 'big' : ''}" data-drop="${i + 1}" ${isBig ? 'data-biggest="true"' : ''}>
          ${isBig ? '▼ Biggest drop-off: ' : '▼ '}−${pct(n.pct, 0)} lost <span class="num">(${num(n.lost)})</span></span></div></div>`;
      }
      return html;
    }).join('');
  }

  function funnelRowsCompare() {
    const segs = ['small', 'larger'];
    const info = segs.map((s) => ({ s, f: D.FUNNEL[s], d: drops(D.FUNNEL[s]), big: biggest(D.FUNNEL[s]) }));
    return D.STEPS.map((st, i) => {
      let html = `<div class="f-row"><div class="f-label">${st.label}<small>${st.hint}</small></div><div class="f-bars">` +
        info.map(({ s, f }) => `<div class="f-bar-wrap"><div class="f-track"><div class="f-bar ${s}" style="width:${(f[i] / f[0]) * 100}%">${pct(f[i] / f[0], 0)}</div></div>
          <div class="f-count"><b class="num">${num(f[i])}</b> <span class="muted">${s === 'small' ? 'small' : 'larger'}</span></div></div>`).join('') +
        `</div></div>`;
      if (i < D.STEPS.length - 1) {
        html += `<div class="f-conn"><span></span><div>` + info.map(({ s, d, big }) => {
          const n = d[i + 1], isBig = i + 1 === big;
          return `<span class="chip ${isBig ? 'big' : segChip(s)}" data-seg="${s}" data-drop="${i + 1}" ${isBig ? 'data-biggest="true"' : ''}>${isBig ? '▼ Biggest: ' : '▼ '}${s === 'small' ? 'Small' : 'Larger'} −${pct(n.pct, 0)}</span>`;
        }).join('') + `</div></div>`;
      }
      return html;
    }).join('');
  }

  function insightPanel() {
    const segs = state.segment === 'compare' ? ['small', 'larger'] : [state.segment];
    const act = (s) => D.FUNNEL[s][3] / D.FUNNEL[s][0];
    const blocks = segs.map((s) => {
      const f = D.FUNNEL[s], b = biggest(f), d = drops(f)[b];
      return `<div class="row" data-insight="${s}">
        ${segs.length > 1 ? `<span class="chip ${segChip(s)}">${D.SEGMENTS[s].label} · ${D.SEGMENTS[s].desc}</span>` : ''}
        <div class="small muted" style="margin-top:8px">Biggest drop-off</div>
        <div class="big-num num">−${pct(d.pct, 0)}</div>
        <div style="font-weight:650;margin:2px 0 8px">${D.STEPS[b - 1].label} → ${D.STEPS[b].label}</div>
        <div class="stat-line"><span class="muted">Trials lost at this step</span><b>${num(d.lost)}</b></div>
        <div class="stat-line"><span class="muted">Activation (7 days)</span><b>${pct(act(s))}</b></div>
      </div>`;
    }).join('');
    const all = act('all');
    return `<section class="card insight" aria-live="polite"><h2>What the funnel says</h2>
      <div style="margin-top:8px">${blocks}</div>
      <div class="callout"><b>${Math.round((1 - all) * 100)} of every 100</b> trials never run a first workflow. Buying more sign-ups at this rate buys mostly non-activated trials.</div>
    </section>`;
  }

  function commentsSection() {
    const list = D.COMMENTS.filter((c) => state.segment === 'all' || state.segment === 'compare' || c.seg === state.segment);
    return `<section class="card section-gap"><div class="card-head"><div><h2>What trial users said</h2>
      <p class="muted small">Fictional comments from exit surveys. They suggest explanations; they don’t prove any of them.</p></div>
      <span class="chip neutral" id="quote-count">${list.length} of ${D.COMMENTS.length} shown</span></div>
      <div class="quotes">${list.map((c) => `<figure class="quote" style="margin:0" data-seg="${c.seg}"><div class="tags">
        <span class="chip ${segChip(c.seg)}">${D.SEGMENTS[c.seg].label}</span><span class="chip neutral">${c.theme}</span></div>
        <p>“${c.text}”</p><footer><b>${c.who}</b> · ${c.role}</footer></figure>`).join('')}</div></section>`;
  }

  function viewDiagnose() {
    const segBtn = (k, l) => `<button data-seg="${k}" data-fk="seg-${k}" aria-pressed="${state.segment === k}">${l}</button>`;
    const compare = state.segment === 'compare';
    return `
    <div class="intro"><div class="eyebrow">Step 1 · Diagnose</div>
      <h1>Trial sign-ups look healthy. Too few teams activate.</h1>
      <p class="lede">Loomwork’s trial sign-ups are up, but most teams never run a first workflow. Before spending more to acquire users, where should marketing look first?</p></div>
    <div class="grid-2">
      <section class="card"><div class="card-head"><div><h2>Trial funnel, last 8 weeks</h2>
        <p class="muted small">Share of each group’s sign-ups reaching each step. Simulated.</p></div>
        <div class="seg" role="group" aria-label="Team size">${segBtn('all', 'All teams')}${segBtn('small', 'Small (1–10)')}${segBtn('larger', 'Larger (11–200)')}${segBtn('compare', 'Compare')}</div></div>
        ${compare ? `<div class="legend" style="margin-bottom:8px"><span><i style="background:var(--small)"></i>Small teams (1–10 seats)</span><span><i style="background:var(--larger)"></i>Larger teams (11–200 seats)</span></div>` : ''}
        <div class="funnel ${compare ? 'compare' : ''}" id="funnel">${compare ? funnelRowsCompare() : funnelRowsSingle(state.segment)}</div>
        <p class="note" id="funnel-note"><b>How to read this:</b> Each bar shows the share of sign-ups in that group. Drop-off shows the share lost from the previous step.</p>
        <p class="note plain">In today’s onboarding, teammate invitation comes before the first workflow, so the steps are sequential. Small and larger teams stall in different places, which is why the next step offers two different tests.</p>
      </section>
      ${insightPanel()}
    </div>
    ${commentsSection()}
    <div class="actions"><button class="btn primary" data-go="test" data-fk="to-test">Next: choose a test →</button>
      <span class="hint">Biggest drop-offs differ by team size. Plausible causes include unclear setup, invite hesitation, approvals and timing.</span></div>`;
  }

  /* ---------- TEST ---------- */
  function designPanel(e) {
    if (!e) return `<div class="empty" id="design-empty">Choose a hypothesis above to see the audience, control, variant and success criteria.</div>`;
    return `<section class="card design" id="design" data-exp="${e.id}"><div class="card-head"><div><h2>Experiment design: ${e.name}</h2>
      <p class="muted small">${e.window} · 50/50 randomised · simulated</p></div><span class="chip neutral">Pre-registered</span></div>
      <div class="design-grid">
        <div class="block"><h4>Audience</h4><p>${e.audience}</p></div>
        <div class="block"><h4>Control</h4><p>${e.control}</p></div>
        <div class="block variant"><h4>Variant</h4><p>${e.variant}</p></div>
        <div class="block"><h4>Success criteria</h4><ul>${e.success.map((s) => `<li>${s}</li>`).join('')}</ul></div>
        <div class="block"><h4>Guardrail</h4><p><b>${e.guardrail.name}.</b> ${e.guardrail.rule}</p></div>
        <div class="block"><h4>Also watched</h4><p><b>${e.secondary.name}.</b> ${e.secondary.rule}</p></div>
        <div class="span-2 callout"><b>Activation, defined once for both groups.</b> ${D.ACTIVATION_DEF}</div>
      </div></section>`;
  }

  function viewTest() {
    const cards = Object.values(D.EXPERIMENTS).map((e, i) => `
      <button class="choice" data-exp="${e.id}" data-fk="exp-${e.id}" aria-pressed="${state.exp === e.id}">
        <span class="letter">${'AB'[i]}</span>
        <span class="chip neutral" style="align-self:flex-start">${e.linkedTo}</span>
        <h3>${e.hypothesisShort}</h3>
        <p class="hyp">${e.hypothesis}</p>
        <span class="small" style="color:var(--brand);font-weight:650">${state.exp === e.id ? '✓ Selected' : 'Select this hypothesis'}</span>
      </button>`).join('');
    return `
    <div class="intro"><div class="eyebrow">Step 2 · Test</div>
      <h1>Two plausible explanations. Which one do you test first?</h1>
      <p class="lede">Customer comments point in several directions. Pick the hypothesis you’d back with a four-week experiment; each has its own audience, variant and success criteria.</p></div>
    <div class="choices" role="group" aria-label="Hypotheses">${cards}</div>
    ${designPanel(state.exp ? D.EXPERIMENTS[state.exp] : null)}
    <div class="actions"><button class="btn" data-go="diagnose" data-fk="back-diag">← Back to funnel</button>
      <button class="btn primary" data-go="decide" data-fk="to-decide" ${state.exp ? '' : 'disabled'}>Run test and see results →</button>
      ${state.exp ? '' : '<span class="hint">Choose a hypothesis to continue.</span>'}</div>`;
  }

  /* ---------- DECIDE ---------- */
  function resCard(R, key) {
    const r = R[key], t = r.verdict;
    const cls = t === 'clear' || t === 'promising' || t === 'small' ? 'pos' : t === 'negative' ? 'neg' : 'neu';
    const chip = t === 'inconclusive' ? 'neutral' : t === 'negative' ? 'bad' : 'good';
    return `<button class="res" data-rseg="${key}" data-fk="rseg-${key}" aria-pressed="${state.resSeg === key}">
      <div class="name"><span>${D.SEGMENTS[key].label}</span><small>${D.SEGMENTS[key].desc}</small></div>
      <div class="lift ${cls} num" data-field="lift">${pp(r.act.diff)}</div>
      <div class="ci num" data-field="ci">95% CI ${ciPP(r.act)}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="chip ${chip}">${A.VERDICT_TEXT[t]}</span>${r.limited ? '<span class="chip warn">Limited evidence</span>' : ''}</div>
      <div class="rates num"><div><span>Control</span><b data-field="rc">${pct(r.act.p1)}</b><span>${num(r.c.x)} / ${num(r.c.n)}</span></div>
        <div><span>Variant</span><b data-field="rv">${pct(r.act.p2)}</b><span>${num(r.v.x)} / ${num(r.v.n)}</span></div></div>
    </button>`;
  }

  function forest(R) {
    const keys = ['all', 'small', 'larger'];
    const lo = Math.min(-6, Math.floor(Math.min(...keys.map((k) => R[k].act.lo * 100))) - 1);
    const hi = Math.max(8, Math.ceil(Math.max(...keys.map((k) => R[k].act.hi * 100))) + 1);
    const W = 700, left = 130, right = 24, rowH = 44, top = 14, H = top + rowH * 3 + 40;
    const x = (v) => left + ((v - lo) / (hi - lo)) * (W - left - right);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Forest plot of activation lift with 95% confidence intervals for all teams, small teams and larger teams">`;
    for (let v = Math.ceil(lo / 2) * 2; v <= hi; v += 2) {
      s += `<line x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${top + rowH * 3}" stroke="${v === 0 ? '#121a2e' : '#e1e5ee'}" stroke-width="${v === 0 ? 1.6 : 1}"/>`;
      s += `<text x="${x(v)}" y="${top + rowH * 3 + 18}" text-anchor="middle" font-size="12" fill="#5a6478">${v > 0 ? '+' : ''}${v}</text>`;
    }
    s += `<text x="${(left + W - right) / 2}" y="${H - 4}" text-anchor="middle" font-size="12" fill="#5a6478">Activation lift, percentage points (variant − control)</text>`;
    keys.forEach((k, i) => {
      const r = R[k], y = top + rowH * i + rowH / 2;
      const col = r.verdict === 'inconclusive' ? '#6b7385' : r.verdict === 'negative' ? '#a31d1d' : '#176b3a';
      s += `<text x="0" y="${y + 4}" font-size="13.5" font-weight="650" fill="#121a2e">${D.SEGMENTS[k].label}</text>`;
      s += `<line x1="${x(r.act.lo * 100)}" x2="${x(r.act.hi * 100)}" y1="${y}" y2="${y}" stroke="${col}" stroke-width="3" stroke-linecap="round" data-ci="${k}"/>`;
      s += `<line x1="${x(r.act.lo * 100)}" x2="${x(r.act.lo * 100)}" y1="${y - 6}" y2="${y + 6}" stroke="${col}" stroke-width="2"/>`;
      s += `<line x1="${x(r.act.hi * 100)}" x2="${x(r.act.hi * 100)}" y1="${y - 6}" y2="${y + 6}" stroke="${col}" stroke-width="2"/>`;
      s += `<circle cx="${x(r.act.diff * 100)}" cy="${y}" r="${k === 'all' ? 7 : 6}" fill="${col}" stroke="#fff" stroke-width="2"/>`;
    });
    return s + '</svg>';
  }

  const STATUS = {
    pass: ['good', 'Pass'], watch: ['warn', 'Watch'], breach: ['bad', 'Breached'],
    stable: ['good', 'Stable'], decline: ['bad', 'Declined'],
  };
  function tradeoff(e, R) {
    const r = R[state.resSeg], tk = STATUS[r.tkStatus], inv = STATUS[r.invStatus], t = r.verdict;
    const chip = t === 'inconclusive' ? 'neutral' : t === 'negative' ? 'bad' : 'good';
    return `<section class="card section-gap" id="tradeoff"><div class="card-head"><div><h2>Trade-off at a glance · ${D.SEGMENTS[state.resSeg].label}</h2>
      <p class="muted small">Read the activation gain and the support-ticket guardrail together before you choose. Full statistics are in the panel below.</p></div></div>
      <div class="guard three" data-seg="${state.resSeg}">
        <div class="g-card lift-tile" data-guard="lift"><h4>Activation lift <span class="chip ${chip}">${A.VERDICT_TEXT[t]}</span></h4>
          <div class="vals" data-field="lift-vals">${pp(r.act.diff)}</div>
          <div class="small muted num">${pct(r.act.p1)} → ${pct(r.act.p2)} · 95% CI ${ciPP(r.act)}</div>
          <div class="small muted num">${num(r.nArm)} trials per arm${r.limited ? ' · limited evidence' : ''}</div></div>
        <div class="g-card" data-guard="tickets"><h4>${e.guardrail.name} <span class="chip ${tk[0]}" data-field="tk-status">${tk[1]}</span></h4>
          <div class="vals" data-field="tk-vals">${r.tk.r1.toFixed(1)} → ${r.tk.r2.toFixed(1)}</div>
          <div class="small muted num">Change ${signed(r.tk.diff, 1)} per 100 (95% CI ${signed(r.tk.lo, 1)} to ${signed(r.tk.hi, 1)}). Limit: +${e.guardrail.limit.toFixed(1)}.</div>
          <div class="small muted num">${num(r.tickets.c.x)} tickets / ${num(r.tickets.c.n)} control trials · ${num(r.tickets.v.x)} / ${num(r.tickets.v.n)} variant</div></div>
        <div class="g-card" data-guard="invites"><h4>${e.secondary.name} <span class="chip ${inv[0]}" data-field="inv-status">${inv[1]}</span></h4>
          <div class="vals" data-field="inv-vals">${pct(r.inv.p1)} → ${pct(r.inv.p2)}</div>
          <div class="small muted num">Change ${pp(r.inv.diff)} (95% CI ${ciPP(r.inv)}). Concern if the drop exceeds 3 points.</div>
          <div class="small muted">Not part of the activation definition; shown to check collaboration isn’t quietly suffering.</div></div></div></section>`;
  }

  function limitsBox(R) {
    const items = [];
    for (const k of ['small', 'larger']) {
      const r = R[k];
      if (r.limited) items.push(`<li><b>${D.SEGMENTS[k].label}:</b> ${num(r.nArm)} trials per arm and a ${((r.act.hi - r.act.lo) * 100).toFixed(1)}-point-wide interval. Detecting a ${pp(A.MIN_LIFT)} lift reliably would take about ${num(r.needed)} per arm.</li>`);
    }
    items.push('<li>Subgroups were planned in advance, but splitting the sample reduces power and raises the chance of a misleading result. Treat segment findings as directional.</li>');
    return `<div class="limits" id="limits"><b>Where evidence is limited</b><ul>${items.join('')}</ul></div>`;
  }

  function statsDetails(R) {
    const segs = ['all', 'small', 'larger'];
    const rows = segs.map((k) => {
      const r = R[k], a = r.act;
      return `<tr data-seg="${k}"><td>${D.SEGMENTS[k].label}</td><td>${num(r.c.n)} / ${num(r.v.n)}</td><td>${num(r.c.x)} / ${num(r.v.x)}</td><td>${(a.p1 * 100).toFixed(2)}% / ${(a.p2 * 100).toFixed(2)}%</td>
        <td>${pp(a.diff, 2)}</td><td>${(a.se * 100).toFixed(2)}</td><td>${ciPP(a)}</td><td>${a.z.toFixed(2)}</td><td>${pVal(a.pValue)}</td></tr>`;
    }).join('');
    const invRows = segs.map((k) => {
      const r = R[k], i = r.inv;
      return `<tr data-seg="${k}"><td>${D.SEGMENTS[k].label}</td><td>${num(r.invites.c.x)} of ${num(r.invites.c.n)}</td><td>${num(r.invites.v.x)} of ${num(r.invites.v.n)}</td>
        <td>${(i.p1 * 100).toFixed(2)}% / ${(i.p2 * 100).toFixed(2)}%</td><td>${pp(i.diff, 2)}</td><td>${ciPP(i)}</td></tr>`;
    }).join('');
    const sizeRows = segs.map((k) => {
      const r = R[k], p1 = r.act.p1;
      return `<tr data-seg="${k}"><td>${D.SEGMENTS[k].label}</td><td>${p1.toFixed(6)}</td><td>${(p1 + A.MIN_LIFT).toFixed(6)}</td><td>${num(r.needed)}</td><td>${num(r.nArm)}</td></tr>`;
    }).join('');
    const ix = R.interaction;
    return `<details class="stats" id="stats"><summary>Statistical details</summary><div class="stats-body">
      <h4 class="sub">Activation (first core workflow within 7 days)</h4>
      <div style="overflow-x:auto"><table><thead><tr><th>Segment</th><th>n (ctrl / var)</th><th>Activated (ctrl / var)</th><th>Rate (ctrl / var)</th><th>Lift</th><th>SE (pp)</th><th>95% CI</th><th>z</th><th>p</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h4 class="sub">Do the segments differ? Small-team lift minus larger-team lift</h4>
      <div style="overflow-x:auto"><table id="ix-table"><thead><tr><th>Comparison</th><th>Difference</th><th>SE (pp)</th><th>95% CI</th><th>z</th><th>p</th></tr></thead>
        <tbody><tr><td>Small − larger</td><td>${pp(ix.diff, 2)}</td><td>${(ix.se * 100).toFixed(2)}</td><td>${ciPP(ix)}</td><td>${ix.z.toFixed(2)}</td><td>${pVal(ix.pValue)}</td></tr></tbody></table></div>
      <h4 class="sub">Teammate invited within 14 days (counts and rates)</h4>
      <div style="overflow-x:auto"><table id="invite-table"><thead><tr><th>Segment</th><th>Control invited</th><th>Variant invited</th><th>Rate (ctrl / var)</th><th>Change</th><th>95% CI</th></tr></thead><tbody>${invRows}</tbody></table></div>
      <h4 class="sub">Sample size needed to detect a ${pp(A.MIN_LIFT)} lift (95% confidence, 80% power)</h4>
      <div style="overflow-x:auto"><table id="size-table"><thead><tr><th>Segment</th><th>Baseline rate</th><th>Target rate</th><th>Needed per arm</th><th>Collected per arm</th></tr></thead><tbody>${sizeRows}</tbody></table></div>
      <ul class="method">
        <li>Difference in activation rates: <code>p₂ − p₁</code>. The 95% CI is <code>diff ± 1.96 × √(p₁(1−p₁)/n₁ + p₂(1−p₂)/n₂)</code>.</li>
        <li>The z-test uses the pooled rate for its standard error; p-values are two-sided. No correction for multiple comparisons across segments.</li>
        <li>The segment gap is the difference of the two independent lifts, with <code>SE = √(SE₁² + SE₂²)</code>.</li>
        <li>Ticket rates are events per 100 trials with a Poisson approximation: <code>SE = 100 × √(t₁/n₁² + t₂/n₂²)</code>.</li>
        <li>Sample size per arm: <code>(1.96 + 0.84)² × [p₁(1−p₁) + p₂(1−p₂)] / δ²</code>, with δ = ${pp(A.MIN_LIFT)}. <b>This displayed formula rounds the z-values to 1.96 and 0.84 and the rates to the table’s digits.</b> The calculation itself uses full-precision values (z = 1.959964 and 0.841621, and the unrounded baseline rate), so a hand calculation from the rounded figures can differ by a few trials.</li>
        <li>Unit of analysis is the trial account. Results are simulated and rounded for illustration.</li>
      </ul></div></details>`;
  }

  const DECISIONS = [
    { k: 'roll', t: 'Roll out', d: 'Ship the variant to the audience where the evidence supports it.' },
    { k: 'refine', t: 'Refine', d: 'Adjust the variant, fix the side effects, and test again.' },
    { k: 'stop', t: 'Stop', d: 'Keep the current experience and drop this idea.' },
  ];

  function briefView(e, R) {
    if (!state.decision) return '';
    const b = A.buildBrief(e.id, state.decision, R);
    const label = DECISIONS.find((d) => d.k === state.decision).t;
    return `<section class="card brief fit-${b.fit}" id="brief" aria-live="polite">
      <div class="meta"><span class="chip neutral">Executive brief · simulated</span><span class="chip neutral">Experiment: ${e.name}</span>
        <span class="chip ${b.fit === 'well' ? 'good' : b.fit === 'partly' ? 'warn' : 'bad'}" data-field="fit">Your call: ${label} · ${b.fitText}</span></div>
      <h2 data-field="brief-title">${b.title}</h2><p class="lead">${b.lead}</p>
      <div class="brief-cols">
        <div><h4>What the evidence supports</h4><ul>${b.supports.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        <div><h4>What it doesn’t show</h4><ul>${b.limits.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        <div><h4>Check next</h4><ul>${b.next.map((x) => `<li>${x}</li>`).join('')}</ul></div>
      </div>
      <div class="actions"><button class="btn" data-copy="1" data-fk="copy">Copy brief</button>
        <button class="btn" data-other="1" data-fk="other">Try the other experiment</button><button class="btn" data-restart="1" data-fk="restart">Start over</button></div>
    </section>`;
  }

  function viewDecide() {
    const e = D.EXPERIMENTS[state.exp];
    const head = `<div class="intro"><div class="eyebrow">Step 3 · Decide</div>
      <h1>${state.revealed ? 'The results are in. What would you do?' : 'Ready to see how “' + e.name + '” performed?'}</h1>
      <p class="lede">${state.revealed ? 'Simulated A/B results for the “' + e.name + '” test. Read the lift and the guardrail together, then make the call.'
        : 'The test ran for four simulated weeks. Results stay hidden until you reveal them.'}</p></div>`;
    if (!state.revealed) {
      return head + `<section class="card"><h2>${e.name}</h2><p class="muted" style="margin-top:6px">${e.variant}</p>
        <div class="actions"><button class="btn" data-go="test" data-fk="back-test">← Change experiment</button>
        <button class="btn primary" data-reveal="1" data-fk="reveal">Reveal simulated results</button></div></section>`;
    }
    const R = A.analyse(e);
    return head + `
      <div class="res-cards" id="res-cards" role="group" aria-label="Segment results">${['all', 'small', 'larger'].map((k) => resCard(R, k)).join('')}</div>
      <p class="small muted" style="margin-top:10px">Select a segment to update the trade-off below. Activation = first core workflow within 7 days, with or without a teammate invited.</p>
      ${tradeoff(e, R)}
      <section class="card section-gap"><div class="card-head"><div><h2>Lift in activation, with 95% confidence intervals</h2>
        <p class="muted small">An interval that crosses zero means the data are consistent with no change.</p></div></div>
        <div class="forest-wrap">${forest(R)}</div></section>
      <div class="section-gap">${limitsBox(R)}</div>
      ${statsDetails(R)}
      <section class="card section-gap"><div class="card-head"><div><h2>Your decision</h2>
        <p class="muted small">There’s no hidden right answer to click through; the brief explains how well the evidence backs your choice.</p></div></div>
        <div class="decisions" role="group" aria-label="Decision">${DECISIONS.map((d) => `
          <button class="dec" data-dec="${d.k}" data-fk="dec-${d.k}" aria-pressed="${state.decision === d.k}"><h3>${d.t}</h3><p>${d.d}</p></button>`).join('')}</div></section>
      <div class="section-gap">${briefView(e, R)}</div>`;
  }

  /* ---------- render ---------- */
  function render(opts = {}) {
    const fk = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk : null;
    const open = $('#stats') ? $('#stats').open : false;
    renderStepper();
    const v = $('#view');
    v.innerHTML = state.step === 'diagnose' ? viewDiagnose() : state.step === 'test' ? viewTest() : viewDecide();
    if (open && $('#stats')) $('#stats').open = true;
    if (opts.scrollTop) { window.scrollTo({ top: 0 }); }
    if (fk) { const el = document.querySelector(`[data-fk="${fk}"]`); if (el && !el.disabled) el.focus({ preventScroll: true }); }
    document.body.dataset.step = state.step;
  }

  function briefText() {
    const e = D.EXPERIMENTS[state.exp], R = A.analyse(e), b = A.buildBrief(e.id, state.decision, R);
    return [`EXECUTIVE BRIEF (SIMULATED DATA): ${e.name}`, `Decision: ${DECISIONS.find((d) => d.k === state.decision).t} (${b.fitText})`, b.title, b.lead, '',
      'What the evidence supports:', ...b.supports.map((s) => '- ' + s), '', 'What it does not show:', ...b.limits.map((s) => '- ' + s), '', 'Check next:', ...b.next.map((s) => '- ' + s)].join('\n');
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.go) { state.step = t.dataset.go; render({ scrollTop: true }); return; }
    if (t.dataset.seg && t.closest('.seg')) { state.segment = t.dataset.seg; render(); return; }
    if (t.dataset.exp) {
      if (state.exp !== t.dataset.exp) { state.exp = t.dataset.exp; state.revealed = false; state.decision = null; state.resSeg = 'all'; }
      render(); return;
    }
    if (t.dataset.reveal) { state.revealed = true; render(); return; }
    if (t.dataset.rseg) { state.resSeg = t.dataset.rseg; render(); return; }
    if (t.dataset.dec) {
      state.decision = t.dataset.dec; render();
      const b = $('#brief'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (t.dataset.other) {
      state.exp = state.exp === 'guidance' ? 'explore' : 'guidance'; state.revealed = false; state.decision = null; state.resSeg = 'all';
      state.step = 'test'; render({ scrollTop: true }); return;
    }
    if (t.dataset.restart) {
      Object.assign(state, { step: 'diagnose', segment: 'all', exp: null, revealed: false, resSeg: 'all', decision: null });
      render({ scrollTop: true }); return;
    }
    if (t.dataset.copy) {
      const txt = briefText();
      const done = () => { t.textContent = 'Copied'; setTimeout(() => { t.textContent = 'Copy brief'; }, 1500); };
      try { navigator.clipboard.writeText(txt).then(done, () => { t.textContent = 'Copy unavailable'; }); } catch (_) { t.textContent = 'Copy unavailable'; }
    }
  });

  render();
})();
