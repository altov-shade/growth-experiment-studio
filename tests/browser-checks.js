/* Browser checks for Growth Experiment Studio. Runs against the app in an iframe (see tests/browser.html).
   Exposes window.runBrowserChecks(frame) -> {pass, total, fails[]} */
window.runBrowserChecks = async function (frame) {
  const doc = frame.contentDocument, win = frame.contentWindow;
  const results = [];
  const ok = (name, cond, detail = '') => results.push({ name, pass: !!cond, detail: cond ? '' : String(detail) });
  const q = (s) => doc.querySelector(s), qa = (s) => [...doc.querySelectorAll(s)];
  const click = (s) => { const el = typeof s === 'string' ? q(s) : s; if (!el) throw new Error('missing element ' + s); el.click(); };
  const txt = (s) => ((q(s) || {}).textContent || '').replace(/\s+/g, ' ').trim();
  const cells = (sel) => qa(sel).map((r) => [...r.children].map((c) => c.textContent.trim()));
  const card = (k) => q(`[data-rseg="${k}"]`).textContent.replace(/\s+/g, ' ');
  const step = () => doc.body.dataset.step;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const J = JSON.stringify;

  try {
    /* ---------- Diagnose ---------- */
    ok('starts on Diagnose', step() === 'diagnose');
    ok('Decide step locked before choosing an experiment', q('[data-go="decide"].step').disabled);
    ok('Simulated badge present', txt('.sim-badge') === 'Simulated data');
    const NOTE = 'How to read this: Each bar shows the share of sign-ups in that group. Drop-off shows the share lost from the previous step.';
    ok('funnel note has the exact required text', txt('#funnel-note') === NOTE, txt('#funnel-note'));
    ok('funnel note sits below the funnel', !!(q('#funnel').compareDocumentPosition(q('#funnel-note')) & 4));
    ok('old wording is gone', !/percentage of all trial sign-ups/.test(doc.body.innerText));
    ok('All: biggest drop-off is set-up (−41%)', q('[data-biggest]').dataset.drop === '1' && txt('[data-biggest]').includes('41%'), txt('[data-biggest]'));

    click('[data-fk="seg-small"]');
    ok('Small: pressed', q('[data-fk="seg-small"]').getAttribute('aria-pressed') === 'true');
    ok('Small: 9,200 sign-ups', txt('#funnel').includes('9,200'));
    ok('Small: biggest drop-off set-up −50%', q('[data-biggest]').dataset.drop === '1' && txt('[data-biggest]').includes('50%'), txt('[data-biggest]'));
    ok('Small: activation 21.0%', txt('.insight').includes('21.0%'));
    ok('Small: 3 quotes, all small', qa('.quote').length === 3 && qa('.quote').every((e) => e.dataset.seg === 'small'));
    ok('note persists (Small)', !!q('#funnel-note'));
    click('[data-fk="seg-larger"]');
    ok('Larger: biggest drop-off is invite −50%', q('[data-biggest]').dataset.drop === '2' && txt('[data-biggest]').includes('50%'), txt('[data-biggest]'));
    ok('Larger: 3,040 reach set-up', txt('#funnel').includes('3,040'));
    ok('Larger: activation 28.0%', txt('.insight').includes('28.0%'));
    ok('Larger: 3 quotes, all larger', qa('.quote').length === 3 && qa('.quote').every((e) => e.dataset.seg === 'larger'));
    ok('note persists (Larger)', !!q('#funnel-note'));
    click('[data-fk="seg-compare"]');
    ok('Compare: 8 bars', qa('.f-bar').length === 8, qa('.f-bar').length);
    ok('Compare: two insight blocks', qa('[data-insight]').length === 2);
    const bc = qa('[data-biggest]').map((e) => e.dataset.seg + '@' + e.dataset.drop).join();
    ok('Compare: biggest chips small@1,larger@2', bc === 'small@1,larger@2', bc);
    ok('Compare: 6 quotes', qa('.quote').length === 6);
    ok('note persists (Compare)', !!q('#funnel-note'));
    click('[data-fk="seg-all"]');
    ok('All: 6 of 6 quotes', qa('.quote').length === 6 && txt('#quote-count').includes('6 of 6'));

    /* ---------- Test ---------- */
    click('[data-fk="to-test"]');
    ok('on Test step', step() === 'test');
    ok('no design before selection', !!q('#design-empty') && !q('#design'));
    ok('Run-test button disabled before selection', q('[data-fk="to-decide"]').disabled);
    click('[data-fk="exp-guidance"]');
    ok('Guided setup design shown', q('#design') && q('#design').dataset.exp === 'guidance' && txt('#design').includes('Guided setup'));
    const d = txt('#design');
    ok('design lists audience, control, variant, success criteria, guardrail, 7-day definition',
      ['Audience', 'Control', 'Variant', 'Success criteria', 'Guardrail', 'Support tickets per 100 trials', '7 days'].every((w) => d.includes(w)), d);
    click('[data-fk="exp-explore"]');
    ok('Explore first design shown', q('#design') && q('#design').dataset.exp === 'explore' && txt('#design').includes('sample project'));
    ok('activation defined regardless of invite', txt('#design').includes('whether or not a teammate was invited'));
    ok('only one hypothesis selected', qa('.choice[aria-pressed="true"]').length === 1);
    click('[data-fk="exp-guidance"]');
    ok('Decide unlocked after choosing', !q('[data-fk="to-decide"]').disabled && !q('[data-go="decide"].step').disabled);

    /* ---------- Decide: Guided setup ---------- */
    click('[data-fk="to-decide"]');
    ok('results hidden until revealed', step() === 'decide' && !q('#res-cards') && !!q('[data-reveal]'));
    click('[data-reveal]');
    ok('3 segment cards', qa('.res').length === 3);
    ok('Guided small: +3.4 pp, CI +1.0 to +5.8', card('small').includes('+3.4 pp') && card('small').includes('+1.0 to +5.8 pp'), card('small'));
    ok('Guided small: rates and counts', ['21.0%', '24.4%', '504 / 2,400', '586 / 2,400'].every((w) => card('small').includes(w)));
    ok('Guided larger: +2.0 pp, CI −2.2 to +6.2, Inconclusive, Limited evidence',
      ['+2.0 pp', '−2.2 to +6.2 pp', 'Inconclusive', 'Limited evidence'].every((w) => card('larger').includes(w)), card('larger'));
    ok('Guided all: +3.0 pp, CI +1.0 to +5.1', card('all').includes('+3.0 pp') && card('all').includes('+1.0 to +5.1 pp'), card('all'));
    ok('Guided all: 756/3,300 vs 856/3,300', card('all').includes('756 / 3,300') && card('all').includes('856 / 3,300'));
    ok('forest plot has 3 intervals', qa('svg [data-ci]').length === 3);

    // lift + CI + guardrail shown together, once
    ok('exactly one trade-off panel', qa('#tradeoff').length === 1);
    ok('exactly one lift tile and one ticket tile', qa('[data-guard="lift"]').length === 1 && qa('[data-guard="tickets"]').length === 1);
    ok('lift tile and ticket tile are adjacent siblings', q('[data-guard="lift"]').nextElementSibling === q('[data-guard="tickets"]'));
    ok('duplicate summary above decision buttons is removed', !q('#decision-snap') && !qa('.snap').length);
    ok('decision section contains no activation/ticket summary', !/Activation \+|Tickets [+−]/.test(txt('.decisions') + ' ' + (q('.decisions').previousElementSibling ? q('.decisions').previousElementSibling.textContent : '')));
    ok('trade-off panel comes before the stats panel and the decision buttons',
      !!(q('#tradeoff').compareDocumentPosition(q('#stats')) & 4) && !!(q('#tradeoff').compareDocumentPosition(q('.decisions')) & 4));
    const t0 = txt('#tradeoff');
    ok('Guided all: lift +3.0 pp, CI, tickets 6.1 → 5.4, Pass',
      txt('[data-guard="lift"]').includes('+3.0 pp') && txt('[data-guard="lift"]').includes('95% CI +1.0 to +5.1 pp') && txt('[data-guard="tickets"]').includes('6.1 → 5.4') && txt('[data-guard="tickets"]').includes('Pass'), t0);
    ok('guardrail rule text preserved (limit +1.0)', txt('[data-guard="tickets"]').includes('Limit: +1.0.') && txt('[data-guard="tickets"]').includes('Support tickets per 100 trials'));
    click('[data-rseg="larger"]');
    ok('Guided larger: tile +2.0, CI −2.2 to +6.2, Inconclusive; tickets 5.7 → 5.3',
      txt('[data-guard="lift"]').includes('+2.0 pp') && txt('[data-guard="lift"]').includes('−2.2 to +6.2 pp') && txt('[data-guard="lift"]').includes('Inconclusive') && txt('[data-guard="tickets"]').includes('5.7 → 5.3'), txt('#tradeoff'));
    ok('limits box names larger teams and n=900', txt('#limits').includes('900') && txt('#limits').includes('Larger teams'), txt('#limits'));
    click('[data-rseg="small"]');
    ok('Guided small: tile +3.4, tickets 6.3 → 5.4', txt('[data-guard="lift"]').includes('+3.4 pp') && txt('[data-guard="tickets"]').includes('6.3 → 5.4'), txt('#tradeoff'));

    // statistical details
    ok('stats details collapsed by default', q('#stats').open === false);
    q('#stats summary').click(); await wait(30);
    ok('stats details open', q('#stats').open);
    const act = cells('#stats table:first-of-type tbody tr');
    ok('activation table shows raw activated counts', act[0][2] === '756 / 856' && act[1][2] === '504 / 586' && act[2][2] === '252 / 270', J(act.map((r) => r[2])));
    const inv = cells('#invite-table tbody tr');
    ok('Guided invite counts match raw', J(inv.map((r) => [r[1], r[2], r[3]])) === J([['1,461 of 3,300', '1,495 of 3,300', '44.27% / 45.30%'], ['1,056 of 2,400', '1,085 of 2,400', '44.00% / 45.21%'], ['405 of 900', '410 of 900', '45.00% / 45.56%']]), J(inv));
    ok('segment-gap table uses one-decimal CI (+1.42 pp, −3.4 to +6.2 pp, p 0.564)',
      ['+1.42 pp', '−3.4 to +6.2 pp', '0.564'].every((w) => txt('#ix-table').includes(w)), txt('#ix-table'));
    const sz = cells('#size-table tbody tr');
    ok('sample-size table shows full-precision rates', sz[1][1] === '0.210000' && sz[2][1] === '0.280000' && sz[2][2] === '0.300000', J(sz));
    ok('sample-size clarification present', ['rounds the z-values to 1.96 and 0.84', 'full-precision values', '1.959964'].every((w) => txt('#stats').includes(w)));

    // decisions + briefs
    ok('no brief before choosing', !q('#brief'));
    click('[data-dec="roll"]');
    let b = txt('#brief');
    ok('Guided/Roll: well supported, small-teams title', txt('[data-field="fit"]').includes('Well supported') && txt('[data-field="brief-title"]').includes('small teams'), txt('[data-field="fit"]'));
    ok('Guided/Roll: reasonable first step, why small first, why larger inconclusive',
      ['reasonable first step', 'Why small teams first', 'Why larger teams remain inconclusive'].every((w) => b.includes(w)));
    ok('Guided/Roll: does not claim segments differ (gap +1.4 pp, p = 0.56)',
      b.includes('not built to show that small and larger teams respond differently') && b.includes('+1.4 pp') && b.includes('p = 0.56'), b);
    ok('Guided: no proof language', !/proved|proves|demonstrat/i.test(b));
    ok('stats panel stays open after choosing', q('#stats').open);
    click('[data-dec="stop"]'); ok('Guided/Stop: weak', txt('[data-field="fit"]').includes('Weakly'), txt('[data-field="fit"]'));
    ok('Guided/Stop: gap caveat', txt('#brief').includes('not built to show'));
    click('[data-dec="refine"]'); ok('Guided/Refine: partly supported', txt('[data-field="fit"]').includes('Partly'));
    ok('Guided/Refine: gap caveat', txt('#brief').includes('not built to show'));
    ok('brief has 3 sections', qa('#brief h4').length === 3);
    ok('only one decision pressed', qa('.dec[aria-pressed="true"]').length === 1);

    /* ---------- Decide: Explore first ---------- */
    click('[data-other]');
    ok('switch → Test step with Explore first selected', step() === 'test' && q('#design').dataset.exp === 'explore');
    click('[data-fk="to-decide"]');
    ok('results hidden again after switching', !q('#res-cards'));
    click('[data-reveal]');
    ok('decision reset after switching', !q('#brief') && qa('.dec[aria-pressed="true"]').length === 0);
    ok('Explore small: +4.0 pp, CI +1.6 to +6.4', card('small').includes('+4.0 pp') && card('small').includes('+1.6 to +6.4 pp'), card('small'));
    ok('Explore larger: −1.1 pp, CI −5.3 to +3.2, Inconclusive', ['−1.1 pp', '−5.3 to +3.2 pp', 'Inconclusive'].every((w) => card('larger').includes(w)), card('larger'));
    ok('Explore all: +2.6 pp, CI +0.5 to +4.7', card('all').includes('+2.6 pp') && card('all').includes('+0.5 to +4.7 pp'), card('all'));
    ok('Explore all: lift tile, CI and tickets 6.0 → 7.3 Breached together',
      txt('[data-guard="lift"]').includes('+2.6 pp') && txt('[data-guard="lift"]').includes('95% CI +0.5 to +4.7 pp') && txt('[data-guard="tickets"]').includes('6.0 → 7.3') && txt('[data-guard="tickets"]').includes('Breached'), txt('#tradeoff'));
    ok('Explore all: invites Declined', txt('[data-guard="invites"]').includes('Declined'), txt('[data-guard="invites"]'));
    ok('Explore: one lift tile, one ticket tile, no decision strip', qa('[data-guard="lift"]').length === 1 && qa('[data-guard="tickets"]').length === 1 && !q('#decision-snap'));
    click('[data-rseg="larger"]');
    ok('Explore larger: tile −1.1, tickets 5.9 → 8.2 Breached', txt('[data-guard="lift"]').includes('−1.1 pp') && txt('[data-guard="tickets"]').includes('5.9 → 8.2') && txt('[data-guard="tickets"]').includes('Breached'), txt('#tradeoff'));
    click('[data-rseg="small"]');
    ok('Explore small: tickets 6.1 → 7.0 Watch', txt('[data-guard="tickets"]').includes('6.1 → 7.0') && txt('[data-guard="tickets"]').includes('Watch'), txt('[data-guard="tickets"]'));
    q('#stats summary').click(); await wait(30);
    const act2 = cells('#stats table:first-of-type tbody tr');
    ok('Explore activated counts match raw', act2[0][2] === '721 / 804' && act2[1][2] === '483 / 575' && act2[2][2] === '238 / 229', J(act2.map((r) => r[2])));
    const inv2 = cells('#invite-table tbody tr');
    ok('Explore invite counts match raw', J(inv2.map((r) => [r[1], r[2], r[3]])) === J([['1,395 of 3,150', '1,228 of 3,150', '44.29% / 38.98%'], ['1,012 of 2,300', '897 of 2,300', '44.00% / 39.00%'], ['383 of 850', '331 of 850', '45.06% / 38.94%']]), J(inv2));
    for (const dd of ['roll', 'refine', 'stop']) {
      click(`[data-dec="${dd}"]`);
      const t = txt('#brief');
      ok(`Explore/${dd}: tickets matter even though activation improved`,
        ['Tickets matter even though activation improved', '+1.3 per 100', 'roughly 130 more tickets alongside roughly 260 more activated accounts'].every((w) => t.includes(w)), t.slice(0, 500));
    }
    click('[data-dec="refine"]'); ok('Explore/Refine: well supported', txt('[data-field="fit"]').includes('Well supported'));
    click('[data-dec="roll"]'); ok('Explore/Roll: weakly supported', txt('[data-field="fit"]').includes('Weakly'));
    click('[data-dec="stop"]'); ok('Explore/Stop: partly supported', txt('[data-field="fit"]').includes('Partly'));

    ok('no NaN / undefined anywhere', !/NaN|undefined/.test(doc.body.innerText));
    click('[data-restart]');
    ok('Start over resets', step() === 'diagnose' && !win.__state.exp && win.__state.segment === 'all');
  } catch (e) {
    ok('no exception during run', false, e.message);
  }
  const fails = results.filter((r) => !r.pass);
  return { pass: results.length - fails.length, total: results.length, fails };
};
