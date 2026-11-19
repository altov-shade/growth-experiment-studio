# Growth Experiment Studio

Interactive portfolio demo: **Diagnose → Test → Decide**, built around one fictional company (Loomwork) and one problem: trial sign-ups look healthy, but too few teams activate. **All data, quotes and results are simulated.**

**Live demo:** https://altov-shade.github.io/growth-experiment-studio/

## Run

```bash
python3 -m http.server 4391 --bind 127.0.0.1
# open http://localhost:4391
```

No build step or dependencies. Any static file server works.

## Test

```bash
node --test tests/stats.test.js
```

Covers the statistics (two-proportion difference, 95% CI, z/p, per-100 rates, sample size), funnel integrity, segment roll-ups and every experiment × decision brief. Reference values were cross-checked independently in Python.

## Layout

- `js/stats.js` statistics helpers (Node + browser)
- `js/data.js` all simulated data
- `js/analysis.js` results, verdict labels, guardrail status, executive briefs
- `js/app.js` UI state and views
