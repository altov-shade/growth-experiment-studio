/* All data below is FICTIONAL and SIMULATED. Loomwork is not a real company. */
(function (root) {
  const SEGMENTS = {
    all: { key: 'all', label: 'All teams', short: 'All teams', desc: 'Every self-serve trial' },
    small: { key: 'small', label: 'Small teams', short: 'Small', desc: '1–10 seats' },
    larger: { key: 'larger', label: 'Larger teams', short: 'Larger', desc: '11–200 seats' },
  };

  const STEPS = [
    { key: 'signup', label: 'Trial sign-up', hint: 'Created a trial account' },
    { key: 'setup', label: 'Workspace set up', hint: 'Named the workspace and added a first project' },
    { key: 'invite', label: 'Teammate invited', hint: 'Sent at least one teammate invitation' },
    { key: 'use', label: 'First workflow run', hint: 'Built and ran a first workflow (activation)' },
  ];

  // Trial counts reaching each step, last 8 weeks (simulated).
  const FUNNEL = {
    small: [9200, 4600, 3220, 1932],
    larger: [3800, 3040, 1520, 1064],
  };
  FUNNEL.all = FUNNEL.small.map((v, i) => v + FUNNEL.larger[i]);

  const COMMENTS = [
    { id: 'c1', seg: 'small', theme: 'Setup was unclear', who: 'Maya R.', role: 'Founder, 6-person agency',
      text: 'I opened the workspace and just stared at it. I couldn’t tell whether to start from a template or from scratch, so I closed the tab.' },
    { id: 'c2', seg: 'small', theme: 'Wanted to try it first', who: 'Dev P.', role: 'Ops lead, 4-person studio',
      text: 'It asked me to invite my team straight away. I wanted to see if it was worth it before dragging anyone else in.' },
    { id: 'c3', seg: 'small', theme: 'Guidance hard to find', who: 'Lena K.', role: 'Co-owner, 8-person firm',
      text: 'The setup guide in your help centre was great, but I only found it after I had already given up.' },
    { id: 'c4', seg: 'larger', theme: 'Needs approval', who: 'Priya S.', role: 'Director, 60-person company',
      text: 'Interesting product, but I need IT sign-off before adding colleagues, and that takes about a week.' },
    { id: 'c5', seg: 'larger', theme: 'Competing priorities', who: 'Tom W.', role: 'Programme manager, 35 people',
      text: 'We were comparing three tools the same week. Loomwork was fine, but I never found time to build a real workflow.' },
    { id: 'c6', seg: 'larger', theme: 'Value unclear', who: 'Ana G.', role: 'Head of delivery, 120 people',
      text: 'I couldn’t tell what a “workflow” would do for us until I saw one running with real data.' },
  ];

  const ACTIVATION_DEF =
    'Activation = the account completes its first core workflow (builds and runs a workflow end to end) within 7 days of sign-up. ' +
    'It is measured the same way in both groups, whether or not a teammate was invited.';

  // Experiments. Counts are {n: trials in arm, x: activated within 7 days}.
  const EXPERIMENTS = {
    guidance: {
      id: 'guidance',
      name: 'Guided setup',
      hypothesisShort: 'Clearer setup guidance',
      hypothesis: 'Trials stall early because people don’t know how to set up their workspace. Clearer, role-based setup guidance will raise activation.',
      linkedTo: 'Biggest drop-off for small teams: sign-up → workspace set up',
      audience: 'New self-serve trials, 1–200 seats, English-language. Sales-assisted trials excluded. Randomised 50/50 at sign-up.',
      control: 'Current onboarding: an empty workspace with a generic tips panel.',
      variant: 'Guided setup: a 3-step checklist with starter templates picked by role, plus an in-product example workflow.',
      success: [
        'Primary: activation (first core workflow within 7 days) is higher in the variant; the 95% CI for the difference is above 0.',
        'Minimum meaningful lift: +2.0 percentage points.',
        'Subgroups (small vs larger teams) were planned in advance but are treated as directional.',
      ],
      guardrail: { name: 'Support tickets per 100 trials', rule: 'Must not rise by more than 1.0 per 100 trials.', limit: 1.0 },
      secondary: { name: 'Teammate invited within 14 days', rule: 'Watch only; a drop of more than 3 points would be a concern.' },
      window: '4 weeks, simulated (Sep 14 – Oct 11)',
      arms: {
        small:  { c: { n: 2400, x: 504 }, v: { n: 2400, x: 586 } },
        larger: { c: { n: 900, x: 252 },  v: { n: 900, x: 270 } },
      },
      tickets: {
        small:  { c: { n: 2400, x: 150 }, v: { n: 2400, x: 130 } },
        larger: { c: { n: 900, x: 51 },   v: { n: 900, x: 48 } },
      },
      invites: {
        small:  { c: { n: 2400, x: 1056 }, v: { n: 2400, x: 1085 } },
        larger: { c: { n: 900, x: 405 },   v: { n: 900, x: 410 } },
      },
    },
    explore: {
      id: 'explore',
      name: 'Explore before inviting',
      hypothesisShort: 'Try the product before inviting a teammate',
      hypothesis: 'People hesitate to bring colleagues into a tool they haven’t tried. Letting them experience the product first will raise activation.',
      linkedTo: 'Biggest drop-off for larger teams: workspace set up → teammate invited',
      audience: 'New self-serve trials, 1–200 seats, English-language. Sales-assisted trials excluded. Randomised 50/50 at sign-up.',
      control: 'Current onboarding: the invite-teammates prompt appears right after workspace setup, before the first workflow.',
      variant: 'Explore first: a sample project opens after setup, and the invite prompt is deferred until the first workflow has run.',
      success: [
        'Primary: activation (first core workflow within 7 days) is higher in the variant; the 95% CI for the difference is above 0.',
        'Minimum meaningful lift: +2.0 percentage points.',
        'Activation is counted the same way in both groups, whether or not a teammate was invited.',
      ],
      guardrail: { name: 'Support tickets per 100 trials', rule: 'Must not rise by more than 1.0 per 100 trials.', limit: 1.0 },
      secondary: { name: 'Teammate invited within 14 days', rule: 'Watch only; a drop of more than 3 points would be a concern.' },
      window: '4 weeks, simulated (Sep 14 – Oct 11)',
      arms: {
        small:  { c: { n: 2300, x: 483 }, v: { n: 2300, x: 575 } },
        larger: { c: { n: 850, x: 238 },  v: { n: 850, x: 229 } },
      },
      tickets: {
        small:  { c: { n: 2300, x: 140 }, v: { n: 2300, x: 161 } },
        larger: { c: { n: 850, x: 50 },   v: { n: 850, x: 70 } },
      },
      invites: {
        small:  { c: { n: 2300, x: 1012 }, v: { n: 2300, x: 897 } },
        larger: { c: { n: 850, x: 383 },   v: { n: 850, x: 331 } },
      },
    },
  };

  const api = { SEGMENTS, STEPS, FUNNEL, COMMENTS, EXPERIMENTS, ACTIVATION_DEF };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Data = api;
})(typeof window !== 'undefined' ? window : globalThis);
