/**
 * MosulApp — Interactive 7-Step User & Feature Tour
 * Strict CSP Compliant: Zero inline scripts/styles, zero eval, zero innerHTML.
 * Drives the embedded ./index.html?demo=1 iframe via same-origin postMessage.
 */
(function () {
  'use strict';

  const VIEW_LABELS = {
    dashboard: 'Home',
    analytics: 'Stats',
    gym: 'Gym',
    program: 'Program',
    community: 'Social',
    settings: 'Settings'
  };

  const STEPS = [
    {
      step: 1,
      shortName: 'Home & RPE',
      stepTitle: 'Home, Logging Sets & RPE',
      categoryTag: 'DAILY WORKOUTS & AUTOREGULATION',
      view: 'dashboard',
      intro:
        'Your Home screen is built for fast, distraction-free logging at the gym. Every set you complete automatically calibrates your session strength and dials in the smartest weight for your next set.',
      tryLive:
        'On the phone on the left, open Bench Press Set 1, enter a weight, reps, and RPE (for example 115 kg × 5 @ RPE 8), and tap Done — watch Set 2 recalculate its recommended weight automatically!',
      whereTitle: 'Where Everything Lives on Home',
      whereItems: [
        {
          badge: 'Top Card',
          desc: 'Rival Card — shows your active head-to-head challenge, current XP league, and weekly progress at a glance.'
        },
        {
          badge: 'Program Day Header',
          desc: 'Shows today’s workout (e.g. Day 1 Upper Power & Hypertrophy) with < and > arrows to jump between days.'
        },
        {
          badge: 'Backdate Session',
          desc: 'Forgot to log yesterday’s session? Use Backdate Session right under the day header to record it on the right date.'
        },
        {
          badge: 'Exercise Cards',
          desc: 'Log weight, reps, and RPE per set, start your rest timer, and switch progression focus with the W / R / E toggle.'
        }
      ],
      tableTitle: 'What is RPE? (Rate of Perceived Exertion)',
      tableHeaders: ['RPE', 'Reps Left in Tank', 'How It Feels', 'Best Used For'],
      tableRows: [
        ['RPE 10', '0 reps left', 'Absolute max effort — could not move one more rep', 'True 1RM tests or final amrap sets'],
        ['RPE 9', '1 rep left', 'Very heavy; maybe 1 more clean rep in reserve', 'Top heavy working sets & peaking'],
        ['RPE 8', '2 reps left', 'Challenging but crisp — bar speed stays strong', 'Ideal sweet spot for most strength & hypertrophy sets'],
        ['RPE 7', '3 reps left', 'Moderate, snappy reps with comfortable reserve', 'Warm-up working sets, speed work & deloads']
      ],
      featuresTitle: 'How Rest-Based Weight Recommendations Work',
      features: [
        {
          title: 'Set 1 Calibrates Your Day',
          body: 'Feeling unusually strong or tired today? Once you log Set 1, MosulApp measures how that weight felt at your chosen RPE and immediately updates your working target for Sets 2–4.'
        },
        {
          title: 'Your Rest Timer Adjusts Set 2',
          body: 'Short rest (like 60s) leaves less fast energy restored, so the next set’s suggested weight stays lighter. Resting a full 180s lets fast energy bounce back, bumping your recommendation higher in real time.'
        },
        {
          title: 'W / R / E Progression Toggle',
          body: 'Choose how you want to progress on any exercise card: push Weight (W) heavier, chase extra Reps (R), or keep the load steady for an Easier RPE (E) when building volume.'
        },
        {
          title: 'Zero Math Required',
          body: 'Just enter what you lifted and how hard it felt from 1–10. The app handles plate math, fatigue adjustments, and next-session targets behind the scenes.'
        }
      ],
      tipTitle: 'Quick Tip — Rest Shorter vs. Longer',
      tipBody:
        'Try starting the rest timer after Set 1 on Bench Press: notice how the next set’s target weight ticks upward as your fast energy recovers across 60s vs. 180s.'
    },
    {
      step: 2,
      shortName: 'Runs & GPS',
      stepTitle: 'Endurance & GPS Route Tracking',
      categoryTag: 'HYBRID STRENGTH + RUNNING',
      view: 'dashboard',
      intro:
        'MosulApp is a full hybrid strength and endurance tracker—not just a lifting log. Track outdoor runs with live GPS telemetry, race virtual Ghost Pacers, and share routes without ever exposing your home.',
      tryLive:
        'Tap the > arrow on the Program Day header in the phone on the left twice to jump straight to Day 3 ("Aerobic Threshold Run" — 6.0 km Tempo Run), or open Program to browse hybrid splits.',
      whereTitle: 'Where to Find Running & GPS Features',
      whereItems: [
        {
          badge: 'Home → > Arrow',
          desc: 'Cycle the Program Day header to Day 3 (Tempo Run) or any scheduled run day to open the Run Tracker.'
        },
        {
          badge: 'Program Tab',
          desc: 'Browse built-in Endurance and Hybrid templates that pair lifting days with threshold, tempo, or long runs.'
        },
        {
          badge: 'Community Routes',
          desc: 'Inside a run session, switch to Community Routes to discover nearby loops and load a local Course Record.'
        },
        {
          badge: 'Ghost Pacer',
          desc: 'Follow a live virtual pacer dot on your route map with real-time ahead/behind splits and off-route alerts.'
        }
      ],
      tableTitle: 'Hybrid Endurance Capabilities',
      tableHeaders: ['Feature', 'What It Does', 'Why It Helps'],
      tableRows: [
        ['Live GPS Tracking', 'Logs real-time pace, distance, elapsed time, and elevation gain', 'Gives accurate cardio training load alongside lifting'],
        ['Ghost Pacer', 'Races you against the Course Record or your own previous best', 'Shows live gap and warns you if you drift off-route'],
        ['250 m Privacy Trim', 'Automatically clips ~250 m around your start & finish before upload', 'Protects your home street & regular starting spot'],
        ['Unified Fatigue', 'Feeds run distance & effort into your lower-body recovery score', 'Stops heavy squats from sneaking up on tired legs']
      ],
      featuresTitle: 'Privacy-First Route Sharing',
      features: [
        {
          title: 'Automatic 250 m Home Privacy Zone',
          body: 'Whenever you publish a route to the community board, MosulApp automatically trims ~250 meters (randomized 200–400 m) off your start and finish—even if your loop passes back near home.'
        },
        {
          title: 'Race Local Course Records',
          body: 'Pick any nearby shared route, see the current Course Record pace, and chase the Ghost Pacer dot turn-by-turn with audio/visual off-route alerts.'
        }
      ],
      tipTitle: 'Quick Tip — Switching Between Lifting & Running',
      tipBody:
        'You don’t need two separate apps. Both your barbell PRs and your weekly run mileage live in the same program cycle, leaderboard, and recovery engine.'
    },
    {
      step: 3,
      shortName: 'Stats & Map',
      stepTitle: 'Stats, Recovery & Fatigue Map',
      categoryTag: 'READINESS & MUSCLE HEATMAP',
      view: 'analytics',
      intro:
        'Open Stats to see how ready your body is to train today, track your 1RM strength progress over time, and inspect an interactive front-and-back heatmap of every muscle group.',
      tryLive:
        'Scroll through the Stats tab on the left — tap between Anterior (front) and Posterior (back) on the Muscle Fatigue Map, and inspect your Readiness Score and 1RM trend charts.',
      whereTitle: 'What You Can Inspect in Stats',
      whereItems: [
        {
          badge: 'Recovery Score',
          desc: 'Top readiness gauge combining muscle freshness, nervous system recovery, and lower-back load into one clear percentage.'
        },
        {
          badge: 'Muscle Fatigue Map',
          desc: 'Interactive Anterior / Posterior body diagram highlighting which of your 21 muscles are fresh vs. still recovering.'
        },
        {
          badge: 'Weekly Volume Load',
          desc: 'Tracks your total weekly tonnage and hard sets per muscle group so you can spot under- or over-trained areas.'
        },
        {
          badge: '1RM Strength Trends',
          desc: 'Charts your estimated and proven 1-Rep Max progression for Squat, Bench, Deadlift, and accessory lifts over time.'
        }
      ],
      tableTitle: 'Fast vs. Slow Recovery (Plain-English Guide)',
      tableHeaders: ['Recovery Speed', 'Timeframe', 'What Is Recovering', 'How It Changes Your Workout'],
      tableRows: [
        ['Fast Recovery', 'Seconds to ~10 minutes', 'Quick cellular energy (PCr) & short-term burn between sets', 'Resting 3 min instead of 1 min lets you lift heavier on Set 2'],
        ['Medium Recovery', '~8–18 hours', 'Nervous system drive & muscle glycogen refuel', 'Determines how sharp you feel the very next morning'],
        ['Slow Recovery', '1 to 3 days', 'Deep muscle soreness & spinal/lower-back load', 'Heavy Deadlifts automatically lighten overlapping Squat or Row targets until recovered']
      ],
      featuresTitle: 'Why Multi-Speed Recovery Matters',
      features: [
        {
          title: 'Overlapping Lifts Auto-Adjust',
          body: 'Because the demo profile logged heavy 190 kg Deadlifts two days ago, your lower back and hamstrings still show mild residual fatigue—so today’s overlapping exercises adapt automatically.'
        },
        {
          title: '21-Muscle Granularity',
          body: 'Instead of one generic "tired" score, MosulApp tracks 21 muscles individually. Smoked calves or triceps never unnecessarily reduce your fresh chest or lat targets.'
        }
      ],
      tipTitle: 'Quick Tip — Reading the Colors',
      tipBody:
        'Tap any muscle or switch between Anterior and Posterior views on the body map to see which areas are primed for a PR and which could use an extra day.'
    },
    {
      step: 4,
      shortName: '3D My Gym',
      stepTitle: '3D My Gym & Parametric Body',
      categoryTag: 'REAL-TIME 3D AVATAR & GYM',
      view: 'gym',
      intro:
        'Welcome to your interactive 3D training space. Your avatar’s build and every plate loaded onto your gym equipment are driven directly by your real logged workouts—never fake numbers.',
      tryLive:
        'Drag to orbit around the 3D Gym on the left! Zoom in on the barbell stations to see plates matched to the demo lifter’s verified maxes, or tap the avatar/appearance controls.',
      whereTitle: 'Inside the 3D Gym Tab',
      whereItems: [
        {
          badge: '3D Viewport',
          desc: 'Drag to rotate, pinch/scroll to zoom around your champion and full barbell setup in real time.'
        },
        {
          badge: 'Avatar Editor',
          desc: 'Customize facial structure with detailed sliders, skin tone, and hairstyles so your lifter looks like you.'
        },
        {
          badge: 'Rack & Platforms',
          desc: 'Squat rack, bench press, and deadlift platform load authentic Olympic plates matching your proven maxes.'
        },
        {
          badge: 'Visit Friends',
          desc: 'From the Social tab, tap "Visit Gym" on any friend to step inside their 3D gym and compare builds and bar loads.'
        }
      ],
      tableTitle: 'How Your Training Shapes the 3D Scene',
      tableHeaders: ['3D Element', 'Driven By', 'Realism Rule'],
      tableRows: [
        ['21 Muscle Morphs', 'Your logged set volume & relative strength per muscle', 'Training chest, back, legs, or arms visibly grows those exact muscles'],
        ['Head & Hair', 'Interactive facial sliders & hairstyle selector', 'Fine-tune jawline, brow, cheekbones, and hair in the editor'],
        ['Barbell Plates', 'Only completed, actually lifted weights (never projections)', 'A 190 kg deadlift loads 190 kg on the floor—estimates never inflate the bar'],
        ['Friend Gyms', 'Shared lightweight profile snapshots (~110 bytes)', 'Visit friends’ gyms instantly without downloading heavy files']
      ],
      featuresTitle: 'Built for Authenticity',
      features: [
        {
          title: 'Sculpted by 21 Muscle Groups',
          body: 'Your parametric 3D physique isn’t a static skin. Every hard set contributes to 21 distinct muscle scores—from upper chest and rear delts to quads and calves.'
        },
        {
          title: 'Proven-Max Iron Guarantee',
          body: 'Estimated 1RM numbers are great for programming, but your 3D gym only loads weights you have actually lifted and checked off.'
        }
      ]
    },
    {
      step: 5,
      shortName: 'Social & Clans',
      stepTitle: 'Social: XP Ranks, Friends & Gym Clans',
      categoryTag: 'XP, LEAGUES, GYMS & JURY',
      view: 'community',
      intro:
        'Stay motivated with RPG-style rank progression, monthly Raid Bosses, private friend battles, and opt-in local Gym Clans—all designed with strict stranger privacy by default.',
      tryLive:
        'Browse the Social tab on the left to inspect Leagues, Raid Bosses, Friends, Gym Clans, and the Exercise Jury. (Demo mode keeps cloud sync off unless you opt in.)',
      whereTitle: 'Where Everything Lives in Social',
      whereItems: [
        {
          badge: 'Rank & Raid Boss',
          desc: 'See your XP Evolution Rank, current League tier, and how much damage your workouts dealt to this month’s Raid Boss.'
        },
        {
          badge: 'Friends & Versus',
          desc: 'Search lifters, share your public ID, accept mutual friend requests, and launch head-to-head Versus Battles.'
        },
        {
          badge: 'Social → Gym',
          desc: 'Opt-in check-in to your real-world gym to unlock your local Gym Clan leaderboard and meet training partners.'
        },
        {
          badge: 'Exercise Jury',
          desc: 'Submit custom exercises and vote with 3 peers to certify new movements into the shared community library.'
        }
      ],
      tableTitle: 'Social Features & Privacy Rules',
      tableHeaders: ['Feature', 'How It Works', 'Privacy Guarantee'],
      tableRows: [
        ['XP & 180+ Ranks', 'Earn XP from workouts, hard sets & runs; evolve from Bronze to Diamond tiers', 'You choose if and when to enable cloud social sync'],
        ['Monthly Raid Boss', 'Every logged workout deals damage alongside the community to defeat monthly bosses', 'Shares progress points only—never your personal notes or raw logs'],
        ['Mutual Friends', 'Share your public ID or send a request; only the receiver can accept', 'Strangers stay labeled "Anonymous Lifter" until both sides accept'],
        ['Gym Clans', 'Check into your physical gym inside Social → Gym', 'Your gym affiliation is visible ONLY to other opted-in members of that exact gym'],
        ['Exercise Jury', 'Community votes verify muscle targets & difficulty for new exercises', 'Requires 3-peer consensus so no single user can skew the library']
      ],
      featuresTitle: 'Compete Safely on Your Terms',
      features: [
        {
          title: '180+ Evolution Ranks & Leagues',
          body: 'Consistent lifting and running level up your badge across Bronze, Silver, Gold, Platinum, and Diamond prestige tiers while grouping you into monthly competitive Leagues.'
        },
        {
          title: 'Zero Unwanted Exposure',
          body: 'On public boards, strangers only see "Anonymous Lifter." Your display name, stats, and 3D gym only open up to people you mutually accept as friends—or fellow members who opted into the same Gym Clan.'
        }
      ]
    },
    {
      step: 6,
      shortName: 'Programs & AI',
      stepTitle: 'Programs & AI Coach',
      categoryTag: 'TEMPLATES, TAPER & AI IMPORT',
      view: 'program',
      intro:
        'Follow battle-tested Strength, Hypertrophy, Calisthenics, Kettlebell, or Hybrid templates—customize every day, schedule a meet or race Taper, or collaborate with any AI assistant.',
      tryLive:
        'Explore the Program tab on the left — check the 4-day Hybrid split, adjust target sets, reps, or RPE on any exercise, or open the template browser.',
      whereTitle: 'What You Can Do in Program',
      whereItems: [
        {
          badge: 'Template Library',
          desc: 'Switch between Strength, Hypertrophy, Calisthenics, Kettlebell, Endurance, and Hybrid programs in seconds.'
        },
        {
          badge: 'Custom Day Editor',
          desc: 'Add, reorder, or swap exercises, tweak target sets/reps/RPE, and set custom rest times for each day.'
        },
        {
          badge: 'Peak / Taper Date',
          desc: 'Set an upcoming powerlifting meet or race date—within 14 days out, MosulApp automatically tapers volume so you peak fresh.'
        },
        {
          badge: 'AI Coach Export',
          desc: 'Copy a compact summary of your training history & 1RMs, paste it into ChatGPT/Claude/Gemini, and import the JSON plan back.'
        }
      ],
      tableTitle: 'AI Coach 3-Step Workflow',
      tableHeaders: ['Step', 'Action in MosulApp', 'Result'],
      tableRows: [
        ['1. Export Summary', 'Tap Export in AI Coach (demographics like age/weight stay hidden by default)', 'Copies a clean, token-friendly prompt of your recent lifts & goals'],
        ['2. Ask Any AI', 'Paste into ChatGPT, Claude, or Gemini and ask for a custom 4–8 week block', 'The AI returns a structured JSON program tailored to your weak points'],
        ['3. One-Tap Import', 'Paste the JSON back into MosulApp’s Import box and apply', 'Validates every day & exercise safely and loads straight into Home']
      ],
      featuresTitle: 'Smart Periodization Built In',
      features: [
        {
          title: 'Automatic Peak & Taper',
          body: 'When you set a Peak Date in Settings/Program, the final 2 weeks before your event gradually trim accessory clutter and reduce fatigue while keeping heavy primer reps sharp.'
        },
        {
          title: 'Works With Any LLM',
          body: 'No subscription paywall for AI coaching—you bring your favorite assistant, keep personal info redacted by default, and import validated programs straight into your split.'
        }
      ]
    },
    {
      step: 7,
      shortName: 'Privacy & Vault',
      stepTitle: 'Settings, Privacy & Encrypted Vault',
      categoryTag: 'LOCAL-FIRST & PORTABLE BACKUPS',
      view: 'settings',
      intro:
        'Your training data belongs to you. MosulApp runs local-first on your device with no forced sign-ups, plus password-protected encrypted transfers and one-tap full erasure.',
      tryLive:
        'Scroll through Settings on the left — check your unit & rest preferences, Peak Date picker, AI Coach Export, JSON Backup, Encrypted Account Transfer, and Delete Account controls.',
      whereTitle: 'Key Controls in Settings',
      whereItems: [
        {
          badge: 'Local-First Storage',
          desc: 'Every set, run, and body metric lives directly on your phone/browser—works 100% offline with zero forced accounts.'
        },
        {
          badge: 'JSON Backup Export',
          desc: 'Save a plain JSON snapshot of your workout logs and custom programs anytime for safe keeping.'
        },
        {
          badge: 'Encrypted Transfer',
          desc: 'Create a password-protected vault file to safely move your account, friend links, and social identity to a new phone.'
        },
        {
          badge: 'Delete Account',
          desc: 'One-tap full erasure wipes both your optional cloud profile and all local device data cleanly.'
        }
      ],
      tableTitle: 'Privacy & Backup Options Compared',
      tableHeaders: ['Option', 'What It Saves / Does', 'Best Used For'],
      tableRows: [
        ['On-Device Storage', 'Stores all workouts locally (no tracking or forced cloud login)', 'Everyday offline gym & run logging'],
        ['Opt-In Social Sync', 'Disabled until you explicitly consent in Social', 'Joining Leagues, Friends & Gym Clans when ready'],
        ['JSON Backup Export', 'Exports training logs & programs (without private identity keys)', 'Quick local backups or moving training history'],
        ['Encrypted Account Transfer', 'Seals your identity & friend keys behind your chosen passphrase', 'Switching to a new phone without losing your Social account'],
        ['Delete Account & Wipe', 'Removes cloud social data first, then clears local storage', 'Starting completely fresh or permanent account removal']
      ],
      featuresTitle: 'You Control Every Byte',
      features: [
        {
          title: 'Private by Default',
          body: 'Exact age, sex, bodyweight, and raw GPS tracks never leave your device for social features. Even when sharing running routes, your home start/end zone is trimmed automatically.'
        },
        {
          title: 'Zero Lock-In',
          body: 'Export your workouts as standard JSON anytime, transfer your encrypted identity between devices with a passphrase, or wipe everything in one tap.'
        }
      ],
      tipTitle: 'Ready to Train?',
      tipBody:
        'Tap "Open Fullscreen →" in the top bar anytime to leave demo mode and start logging your own real workouts, runs, and 3D progression.'
    }
  ];

  const state = {
    stepIndex: 0,
    activeView: 'dashboard'
  };

  const els = {
    frame: document.getElementById('live-app-frame'),
    resetBtn: document.getElementById('reset-demo-btn'),
    prevBtn: document.getElementById('tour-prev-btn'),
    nextBtn: document.getElementById('tour-next-btn'),
    footerPrevBtn: document.getElementById('footer-prev-btn'),
    footerNextBtn: document.getElementById('footer-next-btn'),
    footerHint: document.getElementById('footer-step-hint'),
    stepBadge: document.getElementById('tour-step-badge'),
    stepTitle: document.getElementById('tour-step-title'),
    progressFill: document.getElementById('tour-progress-fill'),
    stepSelector: document.getElementById('step-selector'),
    guideCard: document.getElementById('guide-card'),
    viewPills: Array.from(document.querySelectorAll('.view-pill'))
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function navigateAppIframe(view) {
    state.activeView = view;
    updateViewPills(view);
    if (!els.frame || !els.frame.contentWindow) return;
    try {
      els.frame.contentWindow.postMessage(
        { type: 'WALKTHROUGH_NAV', view: view },
        window.location.origin
      );
    } catch {
      // Ignore cross-frame timing errors before initial iframe load
    }
  }

  function updateViewPills(activeView) {
    els.viewPills.forEach((pill) => {
      const isMatch = pill.dataset.view === activeView;
      pill.classList.toggle('is-active', isMatch);
      pill.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });
  }

  function renderStepSelector() {
    els.stepSelector.replaceChildren();
    STEPS.forEach((stepObj, idx) => {
      const btn = el('button', 'step-tab' + (idx === state.stepIndex ? ' is-active' : ''));
      btn.type = 'button';
      btn.dataset.stepIndex = String(idx);

      const num = el('span', 'step-tab-num', '0' + stepObj.step);
      const name = el('span', 'step-tab-name', stepObj.shortName);

      btn.appendChild(num);
      btn.appendChild(name);
      btn.addEventListener('click', function () {
        setStep(idx, true);
      });
      els.stepSelector.appendChild(btn);
    });
  }

  function renderGuideCard(stepObj) {
    const frag = document.createDocumentFragment();

    // Header
    const header = el('header', 'guide-header');
    const badges = el('div', 'guide-badges');
    badges.appendChild(el('span', 'badge-step', 'STEP 0' + stepObj.step + ' / 0' + STEPS.length));
    badges.appendChild(el('span', 'badge-arch', stepObj.categoryTag));
    header.appendChild(badges);
    header.appendChild(el('h1', 'guide-title', stepObj.stepTitle));
    header.appendChild(el('p', 'guide-thesis', stepObj.intro));
    frag.appendChild(header);

    // Highlighted Try It Live Box
    const tryBox = el('div', 'try-live-box');
    const tryTop = el('div', 'try-live-top');
    tryTop.appendChild(el('span', 'try-live-tag', 'Try It Live ←'));

    const viewName = VIEW_LABELS[stepObj.view] || stepObj.view;
    const jumpBtn = el('button', 'try-live-jump', 'Show ' + viewName + ' Tab');
    jumpBtn.type = 'button';
    jumpBtn.addEventListener('click', function () {
      navigateAppIframe(stepObj.view);
    });
    tryTop.appendChild(jumpBtn);

    tryBox.appendChild(tryTop);
    tryBox.appendChild(el('p', 'try-live-text', stepObj.tryLive));
    frag.appendChild(tryBox);

    // Where to Find It Grid
    if (Array.isArray(stepObj.whereItems) && stepObj.whereItems.length > 0) {
      const whereBlock = el('section', 'section-block');
      whereBlock.appendChild(el('h2', 'section-label', stepObj.whereTitle));
      const whereList = el('ul', 'where-list');
      stepObj.whereItems.forEach((item) => {
        const li = el('li', 'where-item');
        li.appendChild(el('span', 'where-badge', item.badge));
        li.appendChild(el('span', 'where-desc', item.desc));
        whereList.appendChild(li);
      });
      whereBlock.appendChild(whereList);
      frag.appendChild(whereBlock);
    }

    // Reference Table
    if (Array.isArray(stepObj.tableRows) && stepObj.tableRows.length > 0) {
      const tableBlock = el('section', 'section-block');
      tableBlock.appendChild(el('h2', 'section-label', stepObj.tableTitle));
      const tableWrap = el('div', 'spec-table-wrap');
      const table = el('table', 'spec-table');

      const thead = document.createElement('thead');
      const headRow = document.createElement('tr');
      stepObj.tableHeaders.forEach((h) => {
        headRow.appendChild(el('th', null, h));
      });
      thead.appendChild(headRow);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');
      stepObj.tableRows.forEach((row) => {
        const tr = document.createElement('tr');
        row.forEach((cell, cIdx) => {
          tr.appendChild(el('td', cIdx === 0 ? 'spec-cell-mono' : null, cell));
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);

      tableWrap.appendChild(table);
      tableBlock.appendChild(tableWrap);
      frag.appendChild(tableBlock);
    }

    // Feature Cards
    if (Array.isArray(stepObj.features) && stepObj.features.length > 0) {
      const featBlock = el('section', 'section-block');
      featBlock.appendChild(el('h2', 'section-label', stepObj.featuresTitle));
      const list = el('ul', 'points-list');
      stepObj.features.forEach((ft) => {
        const li = el('li', 'point-item');
        li.appendChild(el('span', 'point-title', ft.title));
        li.appendChild(el('span', 'point-body', ft.body));
        list.appendChild(li);
      });
      featBlock.appendChild(list);
      frag.appendChild(featBlock);
    }

    // Optional Friendly Tip Callout
    if (stepObj.tipTitle && stepObj.tipBody) {
      const tip = el('div', 'tip-callout');
      tip.appendChild(el('span', 'tip-callout-title', stepObj.tipTitle));
      tip.appendChild(el('p', 'tip-callout-body', stepObj.tipBody));
      frag.appendChild(tip);
    }

    els.guideCard.replaceChildren(frag);
  }

  function updateChrome() {
    const stepObj = STEPS[state.stepIndex];
    const total = STEPS.length;

    els.stepBadge.textContent = 'Step ' + stepObj.step + ' / ' + total;
    els.stepTitle.textContent = stepObj.shortName;
    els.footerHint.textContent =
      'Step ' + stepObj.step + ' of ' + total + ' • ' + (VIEW_LABELS[stepObj.view] || stepObj.view);

    const fillWidth = Math.round((stepObj.step / total) * 180);
    els.progressFill.setAttribute('width', String(fillWidth));

    const atStart = state.stepIndex === 0;
    const atEnd = state.stepIndex === total - 1;
    els.prevBtn.disabled = atStart;
    els.footerPrevBtn.disabled = atStart;
    els.nextBtn.disabled = atEnd;
    els.footerNextBtn.disabled = atEnd;
  }

  function setStep(nextIndex, syncIframe) {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, nextIndex));
    state.stepIndex = clamped;
    const stepObj = STEPS[clamped];

    renderStepSelector();
    renderGuideCard(stepObj);
    updateChrome();

    if (syncIframe) {
      navigateAppIframe(stepObj.view);
    }
  }

  function resetDemo() {
    if (!els.frame) return;
    const targetView = STEPS[state.stepIndex].view;
    const onReload = function () {
      els.frame.removeEventListener('load', onReload);
      navigateAppIframe(targetView);
    };
    els.frame.addEventListener('load', onReload);
    try {
      els.frame.contentWindow.location.reload();
    } catch {
      els.frame.src = './index.html?demo=1&r=' + Date.now();
    }
  }

  function bindEvents() {
    els.prevBtn.addEventListener('click', function () {
      setStep(state.stepIndex - 1, true);
    });
    els.nextBtn.addEventListener('click', function () {
      setStep(state.stepIndex + 1, true);
    });
    els.footerPrevBtn.addEventListener('click', function () {
      setStep(state.stepIndex - 1, true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    els.footerNextBtn.addEventListener('click', function () {
      setStep(state.stepIndex + 1, true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    els.resetBtn.addEventListener('click', resetDemo);

    els.viewPills.forEach((pill) => {
      pill.addEventListener('click', function () {
        const targetView = pill.dataset.view;
        if (targetView) {
          navigateAppIframe(targetView);
        }
      });
    });

    if (els.frame) {
      els.frame.addEventListener('load', function () {
        navigateAppIframe(STEPS[state.stepIndex].view);
      });
    }

    document.addEventListener('keydown', function (event) {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.key === 'ArrowRight') {
        setStep(state.stepIndex + 1, true);
      } else if (event.key === 'ArrowLeft') {
        setStep(state.stepIndex - 1, true);
      }
    });
  }

  function init() {
    bindEvents();
    setStep(0, true);
  }

  init();
})();
