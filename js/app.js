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
  let animateReveal = false; // one authored motion moment: results drawing in after reveal

  const STEP_DEFS = [
    { key: 'diagnose', n: 1, t: 'Diagnose', s: 'Where do trials stall?' },
    { key: 'test', n: 2, t: 'Test', s: 'Pick a hypothesis' },
    { key: 'decide', n: 3, t: 'Decide', s: 'Read results, choose' },
  ];
  const order = ['diagnose', 'test', 'decide'];

  /* ---------- icons (one stroke family, 1.75 on a 20 grid) ---------- */
  const ICON_PATHS = {
    check: '<path d="M4.5 10.5l3.5 3.5 7.5-8"/>',
    arrowRight: '<path d="M4 10h12M11 5l5 5-5 5"/>',
    arrowLeft: '<path d="M16 10H4M9 5l-5 5 5 5"/>',
    arrowDown: '<path d="M10 4v12M5 11l5 5 5-5"/>',
    chevron: '<path d="M6 8l4 4 4-4"/>',
    eye: '<path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.5"/>',
    copy: '<rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path d="M13 4.5H5.5a1 1 0 0 0-1 1V13"/>',
    swap: '<path d="M4 7h11M12 4l3 3-3 3M16 13H5M8 10l-3 3 3 3"/>',
    restart: '<path d="M4 10a6 6 0 1 0 1.8-4.3"/><path d="M4 4v4h4"/>',
    info: '<circle cx="10" cy="10" r="7.25"/><path d="M10 9v4.5M10 6.5v.1"/>',
    alert: '<path d="M10 3.5l7 12.5H3z"/><path d="M10 8.5v3.5M10 14.3v.1"/>',
    ship: '<path d="M5 15L15 5M8 5h7v7"/>',
    refine: '<path d="M4 6h7M15 6h1M4 14h1M9 14h7"/><circle cx="13" cy="6" r="2"/><circle cx="7" cy="14" r="2"/>',
    stop: '<rect x="4.5" y="4.5" width="11" height="11" rx="2.5"/><path d="M8 8l4 4M12 8l-4 4"/>',
    users: '<circle cx="8" cy="7" r="2.75"/><path d="M3 16c.6-2.8 2.6-4.3 5-4.3s4.4 1.5 5 4.3"/><path d="M13.5 4.6a2.6 2.6 0 0 1 0 5M15 11.9c1.3.6 2.1 1.9 2.5 3.6"/>',
    flask: '<path d="M8 3.5h4M8.75 3.5v4.2L4.6 14.6a1.3 1.3 0 0 0 1.1 1.9h8.6a1.3 1.3 0 0 0 1.1-1.9l-4.15-6.9V3.5"/><path d="M6.6 12h6.8"/>',
    target: '<circle cx="10" cy="10" r="6.75"/><circle cx="10" cy="10" r="3"/><path d="M10 10h.01"/>',
    shield: '<path d="M10 3l6 2.3v4.4c0 3.6-2.5 6.3-6 7.3-3.5-1-6-3.7-6-7.3V5.3z"/>',
    funnel: '<path d="M3.5 4.5h13l-5 6.2V16l-3-1.5v-3.8z"/>',
    scale: '<path d="M10 3.5v13M5.5 16.5h9M4 6.5h12M6 6.5L3.5 12a2.6 2.6 0 0 0 5 0zM14 6.5L11.5 12a2.6 2.6 0 0 0 5 0z"/>',
    spark: '<path d="M3.5 14.5l4-4.5 3 2.5 6-7"/><path d="M12.5 5.5h4v4"/>',
    quote: '<path d="M8 6.5C5.8 7.3 4.5 9 4.5 11.5V14H8v-3.5H6.2M15.5 6.5c-2.2.8-3.5 2.5-3.5 5V14h3.5v-3.5h-1.8"/>',
  };
  const icon = (name, size = 16) =>
    `<svg class="ico" viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`;

  /* ---------- helpers ---------- */
  const segClass = { all: 'all', small: 'small', larger: 'larger' };
  const segChip = (k) => k === 'small' ? 'small-c' : k === 'larger' ? 'larger-c' : 'neutral';
  const segDot = (k) => `<i class="dot dot-${k}" aria-hidden="true"></i>`;

  function drops(f) {
    return f.map((v, i) => i === 0 ? null : { lost: f[i - 1] - v, pct: 1 - v / f[i - 1] });
  }
  function biggest(f) {
    const d = drops(f); let b = 1;
    for (let i = 2; i < d.length; i++) if (d[i].pct > d[b].pct) b = i;
    return b;
  }
  function pVal(p) { return p < 0.001 ? '< 0.001' : p.toFixed(3); }
  const verdictTone = (t) => t === 'inconclusive' ? 'neutral' : t === 'negative' ? 'bad' : 'good';

  function pageHead(title, lede, aside = '') {
    return `<div class="page-head"><div class="page-title"><h1>${title}</h1><p class="lede">${lede}</p></div>${aside ? `<div class="page-aside">${aside}</div>` : ''}</div>`;
  }

  /* ---------- stepper (sidebar nav) ---------- */
  const STEP_ICON = { diagnose: 'funnel', test: 'flask', decide: 'scale' };
  function renderStepper() {
    $('#stepper').innerHTML = `<ol class="steps">` + STEP_DEFS.map((s) => {
      const idx = order.indexOf(s.key), cur = order.indexOf(state.step);
      const disabled = s.key === 'decide' && !state.exp;
      const cls = ['step', s.key === state.step ? 'current' : '', idx < cur ? 'done' : ''].join(' ');
      return `<li><button class="${cls}" data-go="${s.key}" data-fk="step-${s.key}" ${disabled ? 'disabled title="Choose an experiment in Test first"' : ''} ${s.key === state.step ? 'aria-current="step"' : ''}>
        <span class="step-ico">${icon(STEP_ICON[s.key], 18)}</span>
        <span class="step-text"><span class="t">${s.n}. ${s.t}</span><span class="s">${s.s}</span></span>
        <span class="step-state">${idx < cur ? icon('check', 14) : disabled ? '<span class="lock">Locked</span>' : ''}</span></button></li>`;
    }).join('') + `</ol>`;
    const step = STEP_DEFS.find((d) => d.key === state.step);
    $('#crumbs').innerHTML = `<span>Loomwork</span><span class="sep" aria-hidden="true">/</span><span>Trial activation review</span><span class="sep" aria-hidden="true">/</span><b>${step.t}</b>`;
  }

  /* ---------- DIAGNOSE ---------- */
  function kpiRow(s, showSeg) {
    const f = D.FUNNEL[s], b = biggest(f), d = drops(f)[b];
    const act = f[3] / f[0], notAct = f[0] - f[3];
    return `<div class="kpi-row" data-insight="${s}">
      ${showSeg ? `<div class="kpi-seg">${segDot(s)}<b>${D.SEGMENTS[s].label}</b><span>${D.SEGMENTS[s].desc}</span></div>` : ''}
      <div class="kpi"><span class="kpi-label">Trial sign-ups</span><span class="kpi-val num">${num(f[0])}</span><span class="kpi-sub">Last 8 weeks</span></div>
      <div class="kpi"><span class="kpi-label">Activation (7 days)</span><span class="kpi-val num">${pct(act)}</span><span class="kpi-sub num">${num(f[3])} ran a first workflow</span></div>
      <div class="kpi loss"><span class="kpi-label">Not activated</span><span class="kpi-val num">${num(notAct)}</span><span class="kpi-sub num">${Math.round((1 - act) * 100)} of every 100 trials</span></div>
      <div class="kpi loss"><span class="kpi-label">Biggest leak</span><span class="kpi-val num">−${pct(d.pct, 0)}</span><span class="kpi-sub">${D.STEPS[b - 1].label} → ${D.STEPS[b].label} · <span class="num">${num(d.lost)}</span> lost</span></div>
      <div class="kpi gain"><span class="kpi-label">Each +1 pt of activation</span><span class="kpi-val num">+${num(Math.round(f[0] / 100))}</span><span class="kpi-sub">more activated trials per 8 weeks</span></div>
    </div>`;
  }

  function insightPanel() {
    const segs = state.segment === 'compare' ? ['small', 'larger'] : [state.segment];
    const all = D.FUNNEL.all[3] / D.FUNNEL.all[0];
    return `<section class="panel kpis insight ${segs.length > 1 ? 'two' : ''}" aria-live="polite">
      ${segs.map((s) => kpiRow(s, segs.length > 1)).join('')}
      <p class="kpi-note">${icon('alert', 15)}<span><b>${Math.round((1 - all) * 100)} of every 100</b> trials never run a first workflow. Buying more sign-ups at this rate buys mostly non-activated trials.</span><span class="kpi-note-aside">Opportunity figures are simple arithmetic on simulated volumes.</span></p>
    </section>`;
  }

  function funnelChart() {
    const compare = state.segment === 'compare';
    const segs = compare ? ['small', 'larger'] : [state.segment];
    const cols = D.STEPS.map((st, i) => {
      const bars = segs.map((s) => {
        const f = D.FUNNEL[s], cur = f[i] / f[0], prev = i === 0 ? cur : f[i - 1] / f[0];
        const isBig = i > 0 && i === biggest(f);
        return `<div class="fn-bar-wrap">
          ${i > 0 ? `<div class="fn-ghost ${isBig ? 'big' : ''}" style="bottom:${cur * 100}%;height:${(prev - cur) * 100}%">${isBig && !compare ? `<span class="leak-tag">Biggest leak</span>` : ''}</div>` : ''}
          <div class="f-bar ${segClass[s]}" style="height:${cur * 100}%"></div>
          <span class="fn-val num" style="bottom:calc(${cur * 100}% + 4px)">${pct(cur, 0)}</span></div>`;
      }).join('');
      const counts = segs.map((s) => `<span class="num">${compare ? segDot(s) : ''}${num(D.FUNNEL[s][i])}</span>`).join('');
      const dropsHtml = i === 0 ? '<span class="fn-start">Start of funnel</span>' : segs.map((s) => dropChip(s, i, compare)).join('');
      return `<div class="fn-col">
        <div class="fn-plot">${bars}</div>
        <div class="fn-meta"><span class="fn-step">${st.label}</span><span class="fn-hint">${st.hint}</span>
          <span class="fn-counts">${counts}</span><span class="fn-drops">${dropsHtml}</span></div></div>`;
    }).join('');
    return `<div class="fn-axis" aria-hidden="true"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div><div class="fn-cols">${cols}</div>`;
  }

  function dropChip(seg, i, compare) {
    const f = D.FUNNEL[seg], n = drops(f)[i], isBig = i === biggest(f);
    const segAttr = compare ? ` data-seg="${seg}"` : '';
    return `<span class="drop ${isBig ? 'big' : ''}"${segAttr} data-drop="${i}" ${isBig ? 'data-biggest="true"' : ''}>
      ${compare ? segDot(seg) + `<span class="sr">${seg === 'small' ? 'Small teams' : 'Larger teams'}</span>` : icon('arrowDown', 12)}<b>−${pct(n.pct, 0)}</b><span class="drop-n num">${num(n.lost)}</span>${isBig ? '<span class="sr">Biggest drop-off</span>' : ''}</span>`;
  }

  function commentsSection() {
    const list = D.COMMENTS.filter((c) => state.segment === 'all' || state.segment === 'compare' || c.seg === state.segment);
    return `<section class="panel rail">
      <div class="panel-head"><div><h2>What trial users said</h2>
        <p class="sub">Fictional exit-survey comments. They suggest explanations; they don’t prove any of them.</p></div>
        <span class="count-pill" id="quote-count">${list.length} of ${D.COMMENTS.length} shown</span></div>
      <div class="quotes">${list.map((c) => `<figure class="quote" data-seg="${c.seg}">
        <figcaption class="quote-meta">${segDot(c.seg)}<span>${D.SEGMENTS[c.seg].label}</span><span class="theme">${c.theme}</span></figcaption>
        <blockquote>${c.text}</blockquote>
        <p class="quote-who"><b>${c.who}</b>, ${c.role}</p></figure>`).join('')}</div></section>`;
  }

  function viewDiagnose() {
    const segBtn = (k, l) => `<button data-seg="${k}" data-fk="seg-${k}" aria-pressed="${state.segment === k}">${l}</button>`;
    const compare = state.segment === 'compare';
    return `
    ${pageHead('Trial sign-ups look healthy. Too few teams activate.',
      'Loomwork’s trial sign-ups are up, but most teams never run a first workflow. Before spending more to acquire users, where should marketing look first?',
      `<div class="seg" role="group" aria-label="Team size">${segBtn('all', 'All teams')}${segBtn('small', 'Small (1–10)')}${segBtn('larger', 'Larger (11–200)')}${segBtn('compare', 'Compare')}</div>`)}
    ${insightPanel()}
    <div class="grid-main">
      <section class="panel funnel-panel">
        <div class="panel-head"><div><h2>Trial funnel</h2>
          <p class="sub">Share of each group’s sign-ups reaching each step. Coral shows trials lost at that step. Simulated.</p></div>
          ${compare ? `<div class="legend"><span>${segDot('small')}Small (1–10 seats)</span><span>${segDot('larger')}Larger (11–200 seats)</span><span><i class="lg-leak" aria-hidden="true"></i>Lost at step</span></div>`
            : `<div class="legend"><span>${segDot(state.segment)}Reached step</span><span><i class="lg-leak" aria-hidden="true"></i>Lost at step</span></div>`}</div>
        <div class="funnel ${compare ? 'compare' : ''}" id="funnel">${funnelChart()}</div>
        <div class="notes">
          <p class="note" id="funnel-note"><b>How to read this:</b> Each bar shows the share of sign-ups in that group. Drop-off shows the share lost from the previous step.</p>
          <p class="note plain">In today’s onboarding, teammate invitation comes before the first workflow, so the steps are sequential. Small and larger teams stall in different places, which is why the next step offers two different tests.</p>
        </div>
      </section>
      ${commentsSection()}
    </div>
    <div class="actions"><button class="btn primary" data-go="test" data-fk="to-test">Next: choose a test ${icon('arrowRight')}</button>
      <span class="hint">Biggest drop-offs differ by team size. Plausible causes include unclear setup, invite hesitation, approvals and timing.</span></div>`;
  }

  /* ---------- TEST ---------- */
  function designPanel(e) {
    if (!e) return `<div class="empty" id="design-empty">${icon('flask', 20)}<p>Choose a hypothesis above to see the audience, control, variant and success criteria.</p></div>`;
    return `<section class="panel design" id="design" data-exp="${e.id}">
      <div class="panel-head"><div><h2>Experiment design: ${e.name}</h2>
        <p class="sub">${e.window} · 50/50 randomised · simulated</p></div><span class="count-pill">${icon('check', 12)}Pre-registered</span></div>
      <dl class="spec">
        <div class="spec-row"><dt>${icon('users')}Audience</dt><dd>${e.audience}</dd></div>
        <div class="spec-row"><dt>${icon('swap')}Arms</dt><dd><div class="arms">
          <div class="arm"><h4>Control</h4><p>${e.control}</p></div>
          <div class="arm variant"><h4>Variant</h4><p>${e.variant}</p></div></div></dd></div>
        <div class="spec-row"><dt>${icon('target')}Primary metric</dt><dd><p><b>Activation, defined once for both groups.</b> ${D.ACTIVATION_DEF}</p></dd></div>
        <div class="spec-row"><dt>${icon('check')}Success criteria</dt><dd><ul>${e.success.map((s) => `<li>${s}</li>`).join('')}</ul></dd></div>
        <div class="spec-row"><dt>${icon('shield')}Guardrail</dt><dd><p><b>${e.guardrail.name}.</b> ${e.guardrail.rule}</p></dd></div>
        <div class="spec-row"><dt>${icon('eye')}Also watched</dt><dd><p><b>${e.secondary.name}.</b> ${e.secondary.rule}</p></dd></div>
      </dl></section>`;
  }

  function viewTest() {
    const cards = Object.values(D.EXPERIMENTS).map((e, i) => `
      <button class="choice" data-exp="${e.id}" data-fk="exp-${e.id}" aria-pressed="${state.exp === e.id}">
        <span class="choice-top"><span class="choice-tag">Hypothesis ${'AB'[i]}</span><span class="radio" aria-hidden="true">${icon('check', 12)}</span></span>
        <span class="choice-title">${e.hypothesisShort}</span>
        <span class="hyp">${e.hypothesis}</span>
        <span class="linked">${segDot(e.id === 'guidance' ? 'small' : 'larger')}${e.linkedTo}</span>
        <span class="choice-cta">${state.exp === e.id ? 'Selected' : 'Select this hypothesis'}</span>
      </button>`).join('');
    return `
    ${pageHead('Two plausible explanations. Which one do you test first?',
      'Customer comments point in several directions. Pick the hypothesis you’d back with a four-week experiment; each has its own audience, variant and success criteria.')}
    <div class="choices" role="group" aria-label="Hypotheses">${cards}</div>
    ${designPanel(state.exp ? D.EXPERIMENTS[state.exp] : null)}
    <div class="actions"><button class="btn" data-go="diagnose" data-fk="back-diag">${icon('arrowLeft')}Back to funnel</button>
      <button class="btn primary" data-go="decide" data-fk="to-decide" ${state.exp ? '' : 'disabled'}>Run test and see results ${icon('arrowRight')}</button>
      ${state.exp ? '' : '<span class="hint">Choose a hypothesis to continue.</span>'}</div>`;
  }

  /* ---------- DECIDE ---------- */
  function scale(R) {
    const keys = ['all', 'small', 'larger'];
    const lo = Math.min(-6, Math.floor(Math.min(...keys.map((k) => R[k].act.lo * 100))) - 1);
    const hi = Math.max(8, Math.ceil(Math.max(...keys.map((k) => R[k].act.hi * 100))) + 1);
    const W = 280, pad = 10;
    return { lo, hi, W, x: (v) => pad + ((v - lo) / (hi - lo)) * (W - pad * 2) };
  }

  function intervalSvg(R, key, sc) {
    const r = R[key], H = 34, y = H / 2, mde = A.MIN_LIFT * 100;
    const tone = r.verdict === 'inconclusive' ? 'neutral' : r.verdict === 'negative' ? 'bad' : 'good';
    const xs = sc.x(r.act.lo * 100), xe = sc.x(r.act.hi * 100), xp = sc.x(r.act.diff * 100);
    return `<svg class="iv" viewBox="0 0 ${sc.W} ${H}" width="100%" aria-hidden="true">
      <rect class="iv-band" x="${sc.x(mde)}" y="2" width="${sc.x(sc.hi) - sc.x(mde)}" height="${H - 4}" rx="3"/>
      <line class="iv-zero" x1="${sc.x(0)}" x2="${sc.x(0)}" y1="2" y2="${H - 2}"/>
      <g class="iv-row iv-${tone}"><line class="iv-ci" x1="${xs}" x2="${xe}" y1="${y}" y2="${y}" data-ci="${key}"/>
      <line class="iv-cap" x1="${xs}" x2="${xs}" y1="${y - 5}" y2="${y + 5}"/><line class="iv-cap" x1="${xe}" x2="${xe}" y1="${y - 5}" y2="${y + 5}"/>
      ${key === 'all' ? `<rect class="iv-pt" x="${xp - 5.5}" y="${y - 5.5}" width="11" height="11" transform="rotate(45 ${xp} ${y})"/>` : `<circle class="iv-pt" cx="${xp}" cy="${y}" r="5"/>`}</g></svg>`;
  }

  function axisSvg(sc) {
    let s = `<svg class="iv-axis" viewBox="0 0 ${sc.W} 26" width="100%" aria-hidden="true">`;
    for (let v = Math.ceil(sc.lo / 2) * 2; v <= sc.hi; v += 2) s += `<text x="${sc.x(v)}" y="11" text-anchor="middle" class="${v === 0 ? 'z' : ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}</text>`;
    s += `<text x="${sc.x(A.MIN_LIFT * 100) + 3}" y="23" class="band-l">meaningful ≥ ${pp(A.MIN_LIFT)}</text>`;
    return s + '</svg>';
  }

  function resRow(R, key, sc) {
    const r = R[key], t = r.verdict;
    const cls = t === 'clear' || t === 'promising' || t === 'small' ? 'pos' : t === 'negative' ? 'neg' : 'neu';
    return `<button class="res" data-rseg="${key}" data-fk="rseg-${key}" aria-pressed="${state.resSeg === key}">
      <span class="rc rc-seg"><span class="radio" aria-hidden="true">${icon('check', 11)}</span><span class="res-name">${segDot(key)}<span><b>${D.SEGMENTS[key].label}</b><small>${D.SEGMENTS[key].desc}</small></span></span></span>
      <span class="rc num"><b data-field="rc">${pct(r.act.p1)}</b><small>${num(r.c.x)} / ${num(r.c.n)}</small></span>
      <span class="rc num"><b data-field="rv">${pct(r.act.p2)}</b><small>${num(r.v.x)} / ${num(r.v.n)}</small></span>
      <span class="rc rc-lift"><span class="lift ${cls} num" data-field="lift">${pp(r.act.diff)}</span><small class="ci num" data-field="ci">95% CI ${ciPP(r.act)}</small></span>
      <span class="rc rc-iv">${intervalSvg(R, key, sc)}</span>
      <span class="rc rc-verdict"><span class="chip ${verdictTone(t)}">${A.VERDICT_TEXT[t]}</span>${r.limited ? '<span class="chip warn">Limited evidence</span>' : ''}</span>
    </button>`;
  }

  function resultsTable(R) {
    const sc = scale(R);
    return `<section class="panel section-gap results ${animateReveal ? 'animate' : ''}">
      <div class="panel-head"><div><h2>Results by segment</h2>
        <p class="sub">Select a row to update the scorecard. An interval that crosses zero means the data are consistent with no change.</p></div>
        <div class="legend"><span><i class="lg-diamond" aria-hidden="true"></i>All teams</span><span><i class="lg-dot" aria-hidden="true"></i>Segment</span><span><i class="lg-band" aria-hidden="true"></i>Meaningful lift</span></div></div>
      <div class="rtable" role="group" aria-label="Segment results">
        <div class="rhead" aria-hidden="true"><span>Segment</span><span>Control</span><span>Variant</span><span>Lift (variant − control)</span><span class="rh-axis">${axisSvg(sc)}</span><span>Verdict</span></div>
        <div id="res-cards">${['all', 'small', 'larger'].map((k) => resRow(R, k, sc)).join('')}</div>
      </div>
      <p class="hint-line">Activation = first core workflow within 7 days, with or without a teammate invited. Control and variant show activated / trials per arm.</p>
    </section>`;
  }

  const STATUS = {
    pass: ['good', 'Pass'], watch: ['warn', 'Watch'], breach: ['bad', 'Breached'],
    stable: ['good', 'Stable'], decline: ['bad', 'Declined'],
  };
  function tradeoff(e, R) {
    const r = R[state.resSeg], tk = STATUS[r.tkStatus], inv = STATUS[r.invStatus], t = r.verdict;
    const tone = t === 'inconclusive' ? 'neu' : t === 'negative' ? 'neg' : 'pos';
    return `<section class="panel scorecard" id="tradeoff">
      <div class="panel-head"><div><h2>Trade-off at a glance · ${D.SEGMENTS[state.resSeg].label}</h2>
        <p class="sub">Read the activation gain and the support-ticket guardrail together before you choose. Full statistics are in the panel below.</p></div>
        <span class="count-pill">${segDot(state.resSeg)}${D.SEGMENTS[state.resSeg].desc} · ${num(r.nArm)} per arm</span></div>
      <div class="guard three" data-seg="${state.resSeg}">
        <div class="g-cell lift-tile" data-guard="lift"><h4><span class="g-role">Primary metric</span>Activation lift <span class="chip ${verdictTone(t)}">${A.VERDICT_TEXT[t]}</span></h4>
          <div class="vals num tone-${tone}" data-field="lift-vals">${pp(r.act.diff)}</div>
          <div class="g-line num">${pct(r.act.p1)} → ${pct(r.act.p2)} · 95% CI ${ciPP(r.act)}</div>
          <div class="g-line num">${num(r.nArm)} trials per arm${r.limited ? ' · limited evidence' : ''}</div></div>
        <div class="g-cell g-${tk[0]}" data-guard="tickets"><h4><span class="g-role">Guardrail</span>${e.guardrail.name} <span class="chip ${tk[0]}" data-field="tk-status">${tk[1]}</span></h4>
          <div class="vals num" data-field="tk-vals">${r.tk.r1.toFixed(1)} → ${r.tk.r2.toFixed(1)}</div>
          <div class="g-line num">Change ${signed(r.tk.diff, 1)} per 100 (95% CI ${signed(r.tk.lo, 1)} to ${signed(r.tk.hi, 1)}). Limit: +${e.guardrail.limit.toFixed(1)}.</div>
          <div class="g-line num">${num(r.tickets.c.x)} tickets / ${num(r.tickets.c.n)} control trials · ${num(r.tickets.v.x)} / ${num(r.tickets.v.n)} variant</div></div>
        <div class="g-cell g-${inv[0]}" data-guard="invites"><h4><span class="g-role">Also watched</span>${e.secondary.name} <span class="chip ${inv[0]}" data-field="inv-status">${inv[1]}</span></h4>
          <div class="vals num" data-field="inv-vals">${pct(r.inv.p1)} → ${pct(r.inv.p2)}</div>
          <div class="g-line num">Change ${pp(r.inv.diff)} (95% CI ${ciPP(r.inv)}). Concern if the drop exceeds 3 points.</div>
          <div class="g-line">Not part of the activation definition; shown to check collaboration isn’t quietly suffering.</div></div></div></section>`;
  }

  function limitsBox(R) {
    const items = [];
    for (const k of ['small', 'larger']) {
      const r = R[k];
      if (r.limited) items.push(`<li><b>${D.SEGMENTS[k].label}:</b> ${num(r.nArm)} trials per arm and a ${((r.act.hi - r.act.lo) * 100).toFixed(1)}-point-wide interval. Detecting a ${pp(A.MIN_LIFT)} lift reliably would take about ${num(r.needed)} per arm.</li>`);
    }
    items.push('<li>Subgroups were planned in advance, but splitting the sample reduces power and raises the chance of a misleading result. Treat segment findings as directional.</li>');
    return `<div class="limits" id="limits">${icon('alert', 18)}<div><b>Where evidence is limited</b><ul>${items.join('')}</ul></div></div>`;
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
    return `<details class="stats" id="stats"><summary><span class="sum-title">Statistical details</span><span class="sum-sub">Counts, standard errors, z-tests, segment gap, sample size and method</span><span class="sum-ico">${icon('chevron')}</span></summary><div class="stats-body">
      <h4 class="sub">Activation (first core workflow within 7 days)</h4>
      <div class="table-wrap"><table><thead><tr><th>Segment</th><th>n (ctrl / var)</th><th>Activated (ctrl / var)</th><th>Rate (ctrl / var)</th><th>Lift</th><th>SE (pp)</th><th>95% CI</th><th>z</th><th>p</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h4 class="sub">Do the segments differ? Small-team lift minus larger-team lift</h4>
      <div class="table-wrap"><table id="ix-table"><thead><tr><th>Comparison</th><th>Difference</th><th>SE (pp)</th><th>95% CI</th><th>z</th><th>p</th></tr></thead>
        <tbody><tr><td>Small − larger</td><td>${pp(ix.diff, 2)}</td><td>${(ix.se * 100).toFixed(2)}</td><td>${ciPP(ix)}</td><td>${ix.z.toFixed(2)}</td><td>${pVal(ix.pValue)}</td></tr></tbody></table></div>
      <h4 class="sub">Teammate invited within 14 days (counts and rates)</h4>
      <div class="table-wrap"><table id="invite-table"><thead><tr><th>Segment</th><th>Control invited</th><th>Variant invited</th><th>Rate (ctrl / var)</th><th>Change</th><th>95% CI</th></tr></thead><tbody>${invRows}</tbody></table></div>
      <h4 class="sub">Sample size needed to detect a ${pp(A.MIN_LIFT)} lift (95% confidence, 80% power)</h4>
      <div class="table-wrap"><table id="size-table"><thead><tr><th>Segment</th><th>Baseline rate</th><th>Target rate</th><th>Needed per arm</th><th>Collected per arm</th></tr></thead><tbody>${sizeRows}</tbody></table></div>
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
    { k: 'roll', t: 'Roll out', d: 'Ship the variant to the audience where the evidence supports it.', i: 'ship' },
    { k: 'refine', t: 'Refine', d: 'Adjust the variant, fix the side effects, and test again.', i: 'refine' },
    { k: 'stop', t: 'Stop', d: 'Keep the current experience and drop this idea.', i: 'stop' },
  ];

  function briefView(e, R) {
    if (!state.decision) return '';
    const b = A.buildBrief(e.id, state.decision, R);
    const label = DECISIONS.find((d) => d.k === state.decision).t;
    const tone = b.fit === 'well' ? 'good' : b.fit === 'partly' ? 'warn' : 'bad';
    return `<section class="panel brief fit-${b.fit}" id="brief" aria-live="polite">
      <div class="brief-band">
        <span class="brief-kind">Executive brief · simulated</span>
        <dl class="brief-meta"><div><dt>Experiment</dt><dd>${e.name}</dd></div><div><dt>Decision</dt><dd>${label}</dd></div></dl>
        <span class="chip ${tone}" data-field="fit">Your call: ${label} · ${b.fitText}</span>
      </div>
      <div class="brief-body">
        <h2 data-field="brief-title">${b.title}</h2><p class="lead">${b.lead}</p>
        <div class="brief-cols">
          <div><h4>What the evidence supports</h4><ul>${b.supports.map((x) => `<li>${x}</li>`).join('')}</ul></div>
          <div><h4>What it doesn’t show</h4><ul>${b.limits.map((x) => `<li>${x}</li>`).join('')}</ul></div>
          <div><h4>Check next</h4><ul>${b.next.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        </div>
        <div class="actions brief-actions"><button class="btn" data-copy="1" data-fk="copy">${icon('copy')}<span class="lbl">Copy brief</span></button>
          <button class="btn" data-other="1" data-fk="other">${icon('swap')}Try the other experiment</button><button class="btn ghost" data-restart="1" data-fk="restart">${icon('restart')}Start over</button></div>
      </div>
    </section>`;
  }

  function viewDecide() {
    const e = D.EXPERIMENTS[state.exp];
    const R0 = A.analyse(e);
    const aside = `<dl class="meta-list"><div><dt>Experiment</dt><dd>${e.name}</dd></div><div><dt>Trials</dt><dd class="num">${num(R0.all.c.n + R0.all.v.n)}</dd></div><div><dt>Split</dt><dd>50 / 50</dd></div></dl>`;
    const head = pageHead(state.revealed ? 'The results are in. What would you do?' : 'Ready to see how “' + e.name + '” performed?',
      state.revealed ? 'Simulated A/B results for the “' + e.name + '” test. Read the lift and the guardrail together, then make the call.'
        : 'The test ran for four simulated weeks. Results stay hidden until you reveal them.', aside);
    if (!state.revealed) {
      return head + `<section class="panel sealed">
        <div class="sealed-body"><div class="sealed-copy"><h2>${e.name}</h2><p>${e.variant}</p>
          <dl class="kv compact"><div><dt>Primary metric</dt><dd>Activation within 7 days</dd></div><div><dt>Guardrail</dt><dd>${e.guardrail.name}</dd></div><div><dt>Window</dt><dd>${e.window}</dd></div></dl></div>
          <div class="sealed-cta"><button class="btn primary lg" data-reveal="1" data-fk="reveal">${icon('eye')}Reveal simulated results</button>
            <button class="btn ghost" data-go="test" data-fk="back-test">${icon('arrowLeft')}Change experiment</button></div></div></section>`;
    }
    const R = R0;
    return head + `
      ${tradeoff(e, R)}
      ${resultsTable(R)}
      <div class="section-gap">${limitsBox(R)}</div>
      ${statsDetails(R)}
      <section class="panel section-gap decide-panel"><div class="panel-head"><div><h2>Your decision</h2>
        <p class="sub">There’s no hidden right answer to click through; the brief explains how well the evidence backs your choice.</p></div></div>
        <div class="decisions" role="group" aria-label="Decision">${DECISIONS.map((d) => `
          <button class="dec dec-${d.k}" data-dec="${d.k}" data-fk="dec-${d.k}" aria-pressed="${state.decision === d.k}"><span class="dec-ico">${icon(d.i, 18)}</span><span class="dec-text"><span class="dec-title">${d.t}</span><span class="dec-desc">${d.d}</span></span><span class="radio" aria-hidden="true">${icon('check', 12)}</span></button>`).join('')}</div></section>
      <div class="section-gap">${briefView(e, R)}</div>`;
  }

  /* ---------- render ---------- */
  function render(opts = {}) {
    const fk = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk : null;
    const open = $('#stats') ? $('#stats').open : false;
    renderStepper();
    const v = $('#view');
    v.innerHTML = state.step === 'diagnose' ? viewDiagnose() : state.step === 'test' ? viewTest() : viewDecide();
    animateReveal = false;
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
    if (t.dataset.reveal) { state.revealed = true; animateReveal = true; render(); return; }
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
      const lbl = t.querySelector('.lbl') || t;
      const txt = briefText();
      const done = () => { lbl.textContent = 'Copied'; t.classList.add('ok'); setTimeout(() => { lbl.textContent = 'Copy brief'; t.classList.remove('ok'); }, 1500); };
      try { navigator.clipboard.writeText(txt).then(done, () => { lbl.textContent = 'Copy unavailable'; }); } catch (_) { lbl.textContent = 'Copy unavailable'; }
    }
  });

  render();
})();
