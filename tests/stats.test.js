const assert = require('node:assert/strict');
const test = require('node:test');
const S = require('../js/stats.js');
const D = require('../js/data.js');
const A = require('../js/analysis.js');

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b}, got ${a}`);

test('normal CDF reference values', () => {
  close(S.normCdf(0), 0.5, 1e-7);
  close(S.normCdf(1.959964), 0.975, 1e-6);
  close(S.normCdf(-1.959964), 0.025, 1e-6);
});

test('two-proportion: hand-checked example (Guided setup, small teams)', () => {
  const r = S.twoProportion({ n: 2400, x: 504 }, { n: 2400, x: 586 });
  close(r.p1, 0.21, 1e-12); close(r.p2, 586 / 2400, 1e-12);
  close(r.diff, 0.034167, 1e-5);
  close(r.se, 0.012075, 1e-5);
  // cross-checked independently in Python
  close(r.lo, 0.01048, 1e-4); close(r.hi, 0.05785, 1e-4);
  close(r.z, 2.8251, 1e-3); close(r.pValue, 0.00473, 1e-4);
});

test('CI is symmetric around the difference and uses 1.96 * SE', () => {
  const r = S.twoProportion({ n: 900, x: 252 }, { n: 900, x: 270 });
  close(r.hi - r.diff, r.diff - r.lo, 1e-12);
  close(r.hi - r.diff, 1.959964 * r.se, 1e-9);
});

test('identical arms give zero lift and p = 1', () => {
  const r = S.twoProportion({ n: 1000, x: 200 }, { n: 1000, x: 200 });
  assert.equal(r.diff, 0); close(r.pValue, 1, 1e-6);
});

test('rate per 100 tickets', () => {
  const r = S.ratePer100({ n: 3300, x: 201 }, { n: 3300, x: 178 });
  close(r.r1, 6.0909, 1e-3); close(r.r2, 5.3939, 1e-3); close(r.diff, -0.697, 1e-3);
  close(r.se, 0.5901, 2e-3);
});

test('sample size per arm (21% baseline, +2pp)', () => {
  const n = S.sampleSizePerArm(0.21, 0.02);
  // (1.96+0.8416)^2 * (.21*.79 + .23*.77) / .02^2 = 6731
  assert.equal(n, 6731);
});

test('funnel is monotone and totals add up', () => {
  for (const k of ['small', 'larger', 'all']) {
    const f = D.FUNNEL[k];
    for (let i = 1; i < f.length; i++) assert.ok(f[i] < f[i - 1], `${k} step ${i}`);
  }
  D.FUNNEL.all.forEach((v, i) => assert.equal(v, D.FUNNEL.small[i] + D.FUNNEL.larger[i]));
});

test('biggest relative drop-off: setup for small, invite for larger', () => {
  const biggest = (f) => { let b = 1, w = 0; for (let i = 1; i < f.length; i++) { const l = 1 - f[i] / f[i - 1]; if (l > w) { w = l; b = i; } } return b; };
  assert.equal(biggest(D.FUNNEL.small), 1);
  assert.equal(biggest(D.FUNNEL.larger), 2);
  assert.equal(biggest(D.FUNNEL.all), 1);
});

test('funnel end-point equals experiment control baseline', () => {
  // activation baseline in the funnel should match control arms (21% small, 28% larger)
  close(D.FUNNEL.small[3] / D.FUNNEL.small[0], 0.21, 1e-9);
  close(D.FUNNEL.larger[3] / D.FUNNEL.larger[0], 0.28, 1e-9);
});

test('Guided setup: small clear, larger inconclusive, guardrail passes', () => {
  const R = A.analyse(D.EXPERIMENTS.guidance);
  assert.equal(R.small.verdict, 'promising'); // lower bound > 0 but < 2pp, lift >= 2pp
  assert.ok(R.small.act.lo > 0);
  assert.equal(R.larger.verdict, 'inconclusive');
  assert.ok(R.larger.act.lo < 0 && R.larger.act.hi > 0);
  assert.ok(R.larger.limited && R.larger.nArm < A.THIN_ARM);
  assert.ok(R.all.act.lo > 0);
  assert.equal(R.all.tkStatus, 'pass');
  assert.equal(R.all.nArm, 3300);
});

test('Explore first: small gain, larger inconclusive/negative, guardrail breached, invites decline', () => {
  const R = A.analyse(D.EXPERIMENTS.explore);
  assert.ok(R.small.act.lo > 0);
  assert.equal(R.larger.verdict, 'inconclusive');
  assert.ok(R.larger.act.diff < 0);
  assert.equal(R.all.tkStatus, 'breach');
  assert.equal(R.larger.tkStatus, 'breach');
  assert.equal(R.all.invStatus, 'decline');
  assert.equal(R.all.nArm, 3150);
});

test('overall arms are the sum of segments', () => {
  for (const e of Object.values(D.EXPERIMENTS)) {
    const R = A.analyse(e);
    assert.equal(R.all.c.n, e.arms.small.c.n + e.arms.larger.c.n);
    assert.equal(R.all.v.x, e.arms.small.v.x + e.arms.larger.v.x);
    assert.equal(R.all.tickets.v.x, e.tickets.small.v.x + e.tickets.larger.v.x);
  }
});

test('every experiment x decision produces a complete brief', () => {
  for (const e of Object.keys(D.EXPERIMENTS)) {
    const R = A.analyse(D.EXPERIMENTS[e]);
    for (const d of ['roll', 'refine', 'stop']) {
      const b = A.buildBrief(e, d, R);
      assert.ok(b.title && b.lead && b.fitText);
      assert.ok(b.supports.length && b.limits.length && b.next.length);
      assert.ok(![...b.supports, ...b.limits, ...b.next].join(' ').match(/undefined|NaN/));
    }
  }
});

test('best-supported decision per experiment', () => {
  const g = A.analyse(D.EXPERIMENTS.guidance), x = A.analyse(D.EXPERIMENTS.explore);
  assert.equal(A.buildBrief('guidance', 'roll', g).fit, 'well');
  assert.equal(A.buildBrief('guidance', 'stop', g).fit, 'weak');
  assert.equal(A.buildBrief('explore', 'refine', x).fit, 'well');
  assert.equal(A.buildBrief('explore', 'roll', x).fit, 'weak');
});

/* ---- Independent recomputation from raw counts (does not use js/stats.js) ---- */
function erf(x) { // high-precision series/continued fraction via numeric integration (Simpson)
  const n = 2000, h = x / n; let s = 0;
  for (let i = 0; i <= n; i++) { const w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2; s += w * Math.exp(-((i * h) ** 2)); }
  return (2 / Math.sqrt(Math.PI)) * (s * h / 3);
}
const cdf = (z) => 0.5 * (1 + (z < 0 ? -1 : 1) * erf(Math.abs(z) / Math.SQRT2));
function indep(c, v) {
  const p1 = c.x / c.n, p2 = v.x / v.n, se = Math.sqrt(p1 * (1 - p1) / c.n + p2 * (1 - p2) / v.n);
  const pp = (c.x + v.x) / (c.n + v.n), z = (p2 - p1) / Math.sqrt(pp * (1 - pp) * (1 / c.n + 1 / v.n));
  return { p1, p2, diff: p2 - p1, se, lo: p2 - p1 - 1.959964 * se, hi: p2 - p1 + 1.959964 * se, z, p: 2 * (1 - cdf(Math.abs(z))) };
}

test('every reported number matches an independent recomputation from raw counts', () => {
  for (const e of Object.values(D.EXPERIMENTS)) {
    const R = A.analyse(e);
    const sum = (a, b) => ({ n: a.n + b.n, x: a.x + b.x });
    const raw = {
      small: e.arms.small, larger: e.arms.larger,
      all: { c: sum(e.arms.small.c, e.arms.larger.c), v: sum(e.arms.small.v, e.arms.larger.v) },
    };
    const rawInv = {
      small: e.invites.small, larger: e.invites.larger,
      all: { c: sum(e.invites.small.c, e.invites.larger.c), v: sum(e.invites.small.v, e.invites.larger.v) },
    };
    for (const k of ['all', 'small', 'larger']) {
      const i = indep(raw[k].c, raw[k].v), r = R[k].act;
      for (const f of ['p1', 'p2', 'diff', 'se', 'lo', 'hi']) close(r[f], i[f], 1e-12, `${e.id}/${k}/${f}`);
      close(r.z, i.z, 1e-9, `${e.id}/${k}/z`); close(r.pValue, i.p, 2e-7, `${e.id}/${k}/p`);
      // invites
      const iv = indep(rawInv[k].c, rawInv[k].v), rv = R[k].inv;
      close(rv.diff, iv.diff, 1e-12); close(rv.lo, iv.lo, 1e-12); close(rv.hi, iv.hi, 1e-12);
      assert.equal(R[k].invites.c.x, rawInv[k].c.x); assert.equal(R[k].invites.v.n, rawInv[k].v.n);
      // sanity: counts can't exceed trials; arms are equal-sized
      assert.ok(raw[k].c.x <= raw[k].c.n && raw[k].v.x <= raw[k].v.n);
      assert.equal(raw[k].c.n, raw[k].v.n);
    }
    // tickets per 100
    const t = { c: { n: e.tickets.small.c.n + e.tickets.larger.c.n, x: e.tickets.small.c.x + e.tickets.larger.c.x },
      v: { n: e.tickets.small.v.n + e.tickets.larger.v.n, x: e.tickets.small.v.x + e.tickets.larger.v.x } };
    const d = 100 * (t.v.x / t.v.n - t.c.x / t.c.n);
    close(R.all.tk.diff, d, 1e-12);
    close(R.all.tk.se, 100 * Math.sqrt(t.c.x / t.c.n ** 2 + t.v.x / t.v.n ** 2), 1e-12);
    // segment gap
    const ixSe = Math.sqrt(R.small.act.se ** 2 + R.larger.act.se ** 2);
    close(R.interaction.diff, R.small.act.diff - R.larger.act.diff, 1e-12);
    close(R.interaction.se, ixSe, 1e-12);
    close(R.interaction.pValue, 2 * (1 - cdf(Math.abs(R.interaction.diff / ixSe))), 2e-7);
  }
});

test('expected headline numbers for both experiments (raw-count check)', () => {
  const G = A.analyse(D.EXPERIMENTS.guidance), X = A.analyse(D.EXPERIMENTS.explore);
  close(G.small.act.diff * 100, 3.417, 1e-3); close(G.larger.act.diff * 100, 2.0, 1e-9); close(G.all.act.diff * 100, 3.030, 1e-3);
  close(X.small.act.diff * 100, 4.0, 1e-9); close(X.larger.act.diff * 100, -1.059, 1e-3); close(X.all.act.diff * 100, 2.635, 1e-3);
  close(G.all.tk.diff, -0.697, 1e-3); close(X.all.tk.diff, 1.301, 1e-3);
  // segment gap: guided is inconclusive; explore is borderline and unadjusted
  assert.ok(G.interaction.lo < 0 && G.interaction.hi > 0); close(G.interaction.pValue, 0.56, 0.01);
  close(X.interaction.pValue, 0.042, 0.005);
});

test('Guided setup briefs avoid claiming segments differ and explain the rationale', () => {
  const R = A.analyse(D.EXPERIMENTS.guidance);
  const roll = A.buildBrief('guidance', 'roll', R), all = JSON.stringify(roll);
  assert.match(all, /reasonable first step/);
  assert.match(all, /Why small teams first/);
  assert.match(all, /Why larger teams remain inconclusive/);
  assert.match(all, /not built to show that small and larger teams respond differently/);
  assert.doesNotMatch(all, /prove[sd]? (that )?(the )?(segments|small|larger)/i);
  for (const d of ['refine', 'stop']) assert.match(JSON.stringify(A.buildBrief('guidance', d, R)), /not built to show/);
});

test('Explore first briefs explain why the ticket increase matters despite the activation gain', () => {
  const R = A.analyse(D.EXPERIMENTS.explore);
  for (const d of ['roll', 'refine', 'stop']) {
    const s = JSON.stringify(A.buildBrief('explore', d, R));
    assert.match(s, /Tickets matter even though activation improved/);
    assert.match(s, /\+1\.3 per 100/);
    assert.match(s, /roughly 130 more tickets alongside roughly 260 more activated accounts/);
  }
});
