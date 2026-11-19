/* Statistics helpers. Works in the browser (window.Stats) and in Node (module.exports). */
(function (root) {
  const Z95 = 1.959964; // two-sided 95%
  const Z80 = 0.841621; // 80% power

  // Standard normal CDF (Abramowitz & Stegun 7.1.26 erf approximation, |err| < 1.5e-7)
  function normCdf(x) {
    const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t *
      Math.exp(-(x * x) / 2);
    return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
  }

  /** Two-proportion comparison. c = control {x, n}, v = variant {x, n}. Differences are fractions (0.034 = 3.4pp). */
  function twoProportion(c, v) {
    const p1 = c.x / c.n, p2 = v.x / v.n, diff = p2 - p1;
    const se = Math.sqrt(p1 * (1 - p1) / c.n + p2 * (1 - p2) / v.n); // unpooled, for the CI
    const pooled = (c.x + v.x) / (c.n + v.n);
    const sePooled = Math.sqrt(pooled * (1 - pooled) * (1 / c.n + 1 / v.n)); // pooled, for the z-test
    const z = diff / sePooled;
    return {
      p1, p2, diff, se,
      lo: diff - Z95 * se, hi: diff + Z95 * se,
      z, pValue: 2 * (1 - normCdf(Math.abs(z))),
      relLift: diff / p1,
    };
  }

  /** Difference in event rates per 100 trials (Poisson approximation). c, v = {x: events, n: trials}. Values are per 100. */
  function ratePer100(c, v) {
    const r1 = 100 * c.x / c.n, r2 = 100 * v.x / v.n, diff = r2 - r1;
    const se = 100 * Math.sqrt(c.x / (c.n * c.n) + v.x / (v.n * v.n));
    return { r1, r2, diff, se, lo: diff - Z95 * se, hi: diff + Z95 * se };
  }

  /** Per-arm sample size to detect an absolute lift `delta` from baseline p at 95% confidence and 80% power. */
  function sampleSizePerArm(p, delta) {
    const p2 = p + delta;
    const n = Math.pow(Z95 + Z80, 2) * (p * (1 - p) + p2 * (1 - p2)) / (delta * delta);
    return Math.ceil(n);
  }

  function addArms(a, b) { return { x: a.x + b.x, n: a.n + b.n }; }

  /** Difference between two independent lifts (a − b), e.g. small-team lift minus larger-team lift. a, b = twoProportion results. */
  function diffOfLifts(a, b) {
    const diff = a.diff - b.diff;
    const se = Math.sqrt(a.se * a.se + b.se * b.se);
    const z = diff / se;
    return { diff, se, lo: diff - Z95 * se, hi: diff + Z95 * se, z, pValue: 2 * (1 - normCdf(Math.abs(z))) };
  }

  const api = { Z95, Z80, normCdf, twoProportion, ratePer100, sampleSizePerArm, addArms, diffOfLifts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Stats = api;
})(typeof window !== 'undefined' ? window : globalThis);
