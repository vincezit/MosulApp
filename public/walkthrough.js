/**
 * StrengthOpti — Interactive Architecture & System Walkthrough Controller
 * Strict CSP Compliant: Zero inline scripts/styles, zero eval, zero innerHTML with untrusted text.
 */
(function () {
  'use strict';

  /* ==========================================================================
     1. TOUR METADATA, STATIC INSPECTOR DEFINITIONS & TAB REGISTRY
     ========================================================================== */

  const TABS = [
    {
      id: 'workout',
      step: 1,
      stepTitle: 'Coupled Autoregulation',
      modulePill: 'MODULE 01 / 06',
      archTag: 'BIJECTIVE SOLVER',
      kicker: 'DAY 14 • HYBRID BUILD',
      heading: "Today's Session",
      island: 'SQLITE • BIJECTIVE SOLVER',
      title: 'Coupled Autoregulation & Biological Pool Solver',
      thesis:
        'Every completed working set recalibrates fresh-equivalent 1eRM weighted by sports-science RIR confidence while advancing 7-compartment physiological reserves across actual inter-set rest.',
      callouts: [
        {
          title: 'C¹ Intensity & Exact Inverse',
          text: 'Splices Brzycki (r_eff <= 12) smoothly into an exponential tail (r_eff > 12) matching both value and slope at r_eff = 12 so high-rep targets never collapse or explode.'
        },
        {
          title: 'Anti-Double-Discounting',
          text: 'Completed set e1RM is divided by pre-set biological capacity discount D_i to recover fresh-equivalent capacity before updating runningSession1RM.'
        },
        {
          title: 'Direct Set-1 Downregulation',
          text: 'Underperforming the first working set snaps runningSession1RM directly downward so sets 2–4 prescribe realistic weights immediately.'
        },
        {
          title: 'Monotonic Working-Set Guardrail',
          text: 'Subsequent sets at equal/higher reps cannot prescribe heavier load than the prior completed set unless rest recovery or an upward PR justifies it.'
        }
      ],
      sources: [
        'src/utils/helpers.js',
        'src/components/ExerciseCard.jsx',
        'src/utils/fatigue/biologicalBudgets.js'
      ],
      hotspots: {
        1: {
          title: 'RPE Signal-Fidelity & Running 1eRM',
          body: 'Each logged set computes RIR = 10 - RPE, yielding confidence C_RPE = max(0.25, 1 - 0.10*RIR - 0.015*RIR^2) multiplied by rep-range SNR weight W_rep. Overperformance scales up by min(1, 0.85 * W_obs) capped at +15% / +10 kg.'
        },
        2: {
          title: 'C¹ Brzycki–Exponential Curve & Monotonic Guardrail',
          body: 'With K = 36, splice anchor I_12 = 1 - 11/36 = 0.6944 and tau = 25.0. Weights snap to 2.5 kg increments while enforcing monotonic load/rep ceilings across consecutive working sets.'
        },
        3: {
          title: 'Biological Pool Discount & Acidosis Semigroup',
          body: 'Before each set, 7-pool deficits (PCr, intracellular acidosis H+/Pi, excitability, structural EIMD, CNS, axial) project into pre-set multiplier D_i in [0.55, 1.0] via a smooth hyperbolic tangent floor.'
        }
      }
    },
    {
      id: 'fatigue',
      step: 2,
      stepTitle: 'Fatigue & MHE Engine',
      modulePill: 'MODULE 02 / 06',
      archTag: '7-POOL SEMIGROUP + MHE',
      kicker: 'BIOLOGICAL BUDGETS • 21 MUSCLES',
      heading: 'Fatigue & Recovery Lab',
      island: '7-POOL ODE • MHE',
      title: 'Biological Fatigue Budgets & Moving-Horizon Estimator',
      thesis:
        'Seven physiological reserve compartments evolve via an exact analytical semigroup integral for acidosis-modulated PCr clearance, paired with a Huber-regularized Levenberg–Marquardt MHE asymptote tracker.',
      callouts: [
        {
          title: 'Exact Semigroup Integral',
          text: 'Acidosis slows PCr recovery via dt_eff = dt + tau_meta * ln((1 + k*exp(-dt/tau_meta))/(1 + k)), guaranteeing zero Euler drift across arbitrary rest splits.'
        },
        {
          title: '62% / 38% Prime-Mover Bottleneck',
          text: 'Blends footprint-weighted mean deficit (62%) with worst prime-mover deficit (38%) so fresh stabilizers never mask an exhausted primary mover.'
        },
        {
          title: 'Dual-Pipeline MHE Asymptote',
          text: 'Transitions from Linear to Exponential MHE once velocity slows below threshold and residual certainty R_cert >= 0.40, bounded by IPF demographic priors.'
        },
        {
          title: 'Two-Timescale Trait Annealing',
          text: 'Conditioning (workCapacity, tauFastMult) adapts continuously while innate biomechanical leverage (liftEta) locks after 18 updates.'
        }
      ],
      sources: [
        'src/utils/fatigue/biologicalBudgets.js',
        'src/utils/mhe/mheProgression.js',
        'src/utils/mhe/lmSolver.js',
        'src/utils/mhe/scalars.js'
      ],
      hotspots: {
        1: {
          title: '7-Compartment Physiological Reserve Kinetics',
          body: 'Tracks per-muscle excitability (13s), PCr (44s lower / 76s upper), metabolic H+ (465s), structural glycogen/EIMD (17.3h), plus systemic CNS acute (445s), CNS chronic (12.65h), and spinal axial (26.2h).'
        },
        2: {
          title: 'Prime-Normalized Muscle Distribution',
          body: 'Each exercise distributes fractional strain across 21 muscles weighted by prime-mover dominance, while spinal axial strain scales with absolute barbell load (W_kg / 100)^0.62.'
        },
        3: {
          title: 'Moving Horizon Estimator (MHE) & Certainty Gate',
          body: 'Pipeline 2 anchors genetic ceiling S_max,glob toward IPF demographic priors (lambda = 0.2), while Pipeline 1 tracks local 15-session trajectory and gates overload increments by residual certainty R_cert.'
        }
      }
    },
    {
      id: 'gym',
      step: 3,
      stepTitle: '3D Physique & Gym',
      modulePill: 'MODULE 03 / 06',
      archTag: 'SPARSE CSR MORPHS',
      kicker: 'HYPERTROPHY • WEBGL PIPELINE',
      heading: 'My 3D Gym & Champion',
      island: 'SPARSE MORPHS • 110B G2:',
      title: 'Continuous 3D Physique Morphing & Procedural Gym',
      thesis:
        'A 21-muscle volume-landmark model drives sparse CSR mesh deformations, screen-derivative Peak muscle-fibre shaders, and 110-byte bit-packed g2: cloud tokens while keeping gym weights strictly tied to proven logged maxes.',
      callouts: [
        {
          title: 'Sparse CSR Morph Compaction',
          text: 'Compacts non-zero glTF morph vertices into WeakMap CSR arrays and frees dense GPU morphTextures so multi-visitor gyms stay inside mobile VRAM.'
        },
        {
          title: 'Peak Edition Surface Shader',
          text: 'Applies smoothstep(0.36) fibre striation lift and smoothstep(0.56) * cond^2 vascularity veins using screen-space derivatives (dFdx/dFdy).'
        },
        {
          title: 'Proven-Max Equipment Rule',
          text: 'Barbell plates and dumbbells on the 3D rack reflect strictly verified logged sets (completed !== false), never inflated 1eRM projections.'
        },
        {
          title: '110-Byte Bit-Packed g2: Wire Token',
          text: 'Serializes body/face morphs, 28 face details, proven maxes at 0.5 kg resolution, and 21 muscle scores/condition into a compact URL-safe token.'
        }
      ],
      sources: [
        'src/avatar/championBody.js',
        'src/avatar/peakSurface.js',
        'src/utils/avatar/adaptivePhysique.js',
        'src/utils/avatar/avatarStore.js'
      ],
      hotspots: {
        1: {
          title: 'Continuous glTF Morph Targets & Cavity Occlusion',
          body: '21 muscle scores map through saturating weekly volume landmarks W(s, d) with a 7-day detraining grace window and myonuclear memory rebound, computing per-vertex cavity sulcus depth.'
        },
        2: {
          title: 'Peak Surface Fibre & Vascularity Shader',
          body: 'Custom onBeforeCompile fragment injection transforms tangent-space fibre and vessel normals into view space, revealing crisp striations and subsurface vein sheen at high conditioning.'
        },
        3: {
          title: 'Rank Badge Evolution & Read-Only Barbell Proofs',
          body: 'Relative strength and verified SBD totals evolve the lifter rank badge across 180 prestige tiers while syncing avatar + proven hardware state inside a 110-byte g2: payload.'
        }
      }
    },
    {
      id: 'run',
      step: 4,
      stepTitle: 'GPS Privacy & Ghost',
      modulePill: 'MODULE 04 / 06',
      archTag: 'KALMAN + DOUGLAS-PEUCKER',
      kicker: 'ENDURANCE • ALSTER LOOP',
      heading: 'GPS Run & Privacy Lab',
      island: '2D KALMAN • 250M TRIM',
      title: 'GPS Endurance Engine, Privacy-Zone Trimming & Ghost Pacer',
      thesis:
        'A 2D kinematic Kalman filter and offline DEM elevation engine clean raw sensor noise on-device, while randomized 200–400m loop-safe trimming and iterative Douglas–Peucker reduce shared routes by ~97%.',
      callouts: [
        {
          title: 'Loop Re-Entry Privacy Defense',
          text: 'Scans every interior point against direct geodesic distance to both raw endpoints, keeping only the longest continuous sub-stretch outside both buffers.'
        },
        {
          title: 'Post-Quantization Verification',
          text: 'Decodes the 1e5-rounded, DP-simplified Google Polyline before upload and aborts if ANY chord shortcut breaches the home/finish privacy radius.'
        },
        {
          title: 'Iterative Douglas–Peucker',
          text: 'Explicit stack + Uint8Array retention bitmap avoids call-stack overflow on 50,000+ point tracks, adapting epsilon from 2.5m up to 20.0m.'
        },
        {
          title: '35m Off-Route & Minetti GAP',
          text: '25m start/finish gates arm Course Records only at >=85% route distance, while 35m/10s hysteresis pauses CR timing and Minetti 5th-order polynomial normalizes hill pace.'
        }
      ],
      sources: [
        'src/utils/routeCompression.js',
        'src/utils/gpsEngine.js',
        'src/utils/elevationService.js',
        'src/components/RunTracker.jsx'
      ],
      hotspots: {
        1: {
          title: '200–400m Home Privacy Zone Trimmer',
          body: 'Draws independent randomized buffers B_start, B_end ~ Uniform[200m, 400m] (+1m quantization safety margin) and strips both endpoints plus any mid-run loop passes near home.'
        },
        2: {
          title: 'Iterative Douglas–Peucker & Google Polyline',
          body: 'Reduces 1,240 raw 1 Hz fixes down to ~35–48 structural vertices at epsilon = 2.5m and delta-encodes at 1e-5 deg (~1.1m precision) with a 32,768-char / 5,000-point decode DoS cap.'
        },
        3: {
          title: 'CR Virtual Ghost Pacer & 35m Off-Route Gate',
          body: 'Projects the Course Record pacer along the polyline by moving time and tracks live meter/second deltas while gating deviations > 35.0m for >= 10s.'
        }
      }
    },
    {
      id: 'community',
      step: 5,
      stepTitle: 'Zero-Trust & Peer Jury',
      modulePill: 'MODULE 05 / 06',
      archTag: 'POSTGRESQL RLS + RPC',
      kicker: 'ZERO-TRUST SOCIAL GRAPH',
      heading: 'Community & Peer Jury',
      island: 'ZERO-TRUST • RLS ACTIVE',
      title: 'Zero-Trust Cloud Sync, Claim-Secret Auth & Peer Jury Consensus',
      thesis:
        'Anonymous pubkey identities bind via salted SHA-256 claim secrets in a revoked private schema, masking strangers via SECURITY DEFINER RPCs and resisting leaderboard inflation with a 3-peer median jury.',
      callouts: [
        {
          title: 'Private Credential Isolation',
          text: 'SHA-256(claim_secret || ":" || pubkey) lives solely in private.profile_credentials with REVOKE ALL from anon/authenticated; is_pubkey_owner verifies ownership even after auth.uid() rotation.'
        },
        {
          title: 'Deadlock-Free Friend Graph',
          text: 'lock_social_profiles acquires FOR KEY SHARE locks in lexicographical pubkey order while triggers enforce receiver-only pending->accepted transitions.'
        },
        {
          title: 'Privilege-Separated Jury GUC',
          text: 'Direct SQL updates to community_exercises status or votes fail unless both app.jury_rpc="on" and current_user matches the SECURITY DEFINER RPC owner.'
        },
        {
          title: 'Outlier-Proof Median Calibration',
          text: 'PostgreSQL percentile_cont(0.5) computes exact per-parameter medians across approving peers so one troll calibration cannot inflate CNS/axial scores.'
        }
      ],
      sources: [
        'scripts/harden_security_prelaunch.sql',
        'src/utils/supabase.js',
        'scripts/test_security_postgres.js'
      ],
      hotspots: {
        1: {
          title: 'Anonymous Lifter Masking & Bilateral RLS',
          body: 'search_masked_profiles and get_masked_league_standings return "Anonymous Lifter" and zeroed stale scores until a bilateral friend handshake completes or both users opt into the same gym_id.'
        },
        2: {
          title: '3-Peer >=75% Supermajority & Median Jury',
          body: 'Requires approvals >= 3 and approvals / (approvals + rejections) >= 0.75 to certify, locking row FOR UPDATE and solving percentile_cont(0.5) over CNS, axial, scalar, and muscle vectors.'
        },
        3: {
          title: 'SECURITY DEFINER & Trigger Rejections',
          body: 'Every client tamper attempt—direct SQL UPDATE on status, author self-voting, or raw profile scraping—is blocked deterministically at the PostgreSQL trigger & RLS boundary.'
        }
      }
    },
    {
      id: 'vault',
      step: 6,
      stepTitle: 'AI Coach & AES Vault',
      modulePill: 'MODULE 06 / 06',
      archTag: 'BYO-LLM + AES-256-GCM',
      kicker: 'PRIVACY • CRYPTOGRAPHY',
      heading: 'AI Coach & Encrypted Vault',
      island: 'ZERO-SERVER • AES-256-GCM',
      title: 'Deterministic AI Coach Compiler & AES-256-GCM Transfer Vault',
      thesis:
        'A two-stage token-bounded prompt compiler lets users consult any external LLM without leaking PII or raw logs, paired with WebCrypto PBKDF2-SHA256 + AES-256-GCM encrypted account transfers.',
      callouts: [
        {
          title: 'Opt-In Demographic Redaction',
          text: 'Age, sex, and bodyweight default to OFF in Stage 1 prompt synthesis; raw SQLite logs and notes are never serialized into the LLM context.'
        },
        {
          title: 'Prototype Pollution & Depth Guard',
          text: 'Both backupRestore and aiCoachExport recursively strip __proto__/constructor/prototype, cap depth (< 12 / <= 20), and enforce byte/cardinality limits.'
        },
        {
          title: 'Credential-Scrubbed Plain Backups',
          text: 'Plain JSON exports whitelist training settings and strip claim_secret, supabaseSession, nostrKeys, and silent consent flags.'
        },
        {
          title: 'PBKDF2 310k + AES-256-GCM Vault',
          text: 'Passphrase-encrypted transfers derive 256-bit keys via 310,000 PBKDF2-SHA256 iterations with CSPRNG 16B salt + 12B IV and atomic 2-phase commit restore.'
        }
      ],
      sources: [
        'src/utils/aiCoachExport.js',
        'src/utils/programLoader.js',
        'src/utils/backupSecurity.js',
        'src/utils/backupRestore.js'
      ],
      hotspots: {
        1: {
          title: 'Privacy-Gated Two-Stage AI Coach Compiler',
          body: 'Compresses active schedule (<=14d), 28d exercise frequency, MHE 1eRM deltas, and biological pool deficits into ~200–300 tokens while forbidding premature JSON in Reply 1.'
        },
        2: {
          title: 'Credential & Prototype-Pollution Stripping',
          body: 'Portable JSON exports strip cryptographicIdentity, supabaseSession, and consent flags while clamping weights [-500, 1500] kg and 1RMs [0, 600] kg on import.'
        },
        3: {
          title: 'WebCrypto PBKDF2-SHA256 & AES-256-GCM Envelope',
          body: 'Runs live in your browser via window.crypto.subtle: derives an AES-256-GCM key with 310,000 PBKDF2-SHA256 rounds to seal your 64-hex pubkey + 32-hex claim_secret.'
        }
      }
    }
  ];

  /* ==========================================================================
     2. SHARED MATH HELPERS (PORTED DIRECTLY FROM PRODUCTION SOLVERS)
     ========================================================================== */

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function roundTo(v, step) {
    return Math.round(v / step) * step;
  }

  function getBlendedIntensity(effReps, K) {
    const kVal = Math.max(20, K);
    if (effReps <= 1) return 1.0;
    if (effReps <= 12) {
      return Math.max(0.05, 1 - Math.min(0.95, (effReps - 1) / kVal));
    }
    const i12 = Math.max(0.15, 1 - 11 / kVal);
    const tau = Math.max(6, kVal * i12);
    return Math.max(0.05, i12 * Math.exp(-(effReps - 12) / tau));
  }

  function getEffectiveRepsFromRatio(ratio, K) {
    const kVal = Math.max(20, K);
    const rho = clamp(ratio, 0.05, 1.0);
    const i12 = Math.max(0.15, 1 - 11 / kVal);
    if (rho >= i12) {
      return 1 + kVal * (1 - rho);
    }
    const tau = Math.max(6, kVal * i12);
    return 12 + tau * Math.log(i12 / rho);
  }

  function calculateE1RM(weight, reps, rpe, K) {
    const effReps = reps + Math.max(0, 10 - rpe);
    const intensity = Math.max(0.05, getBlendedIntensity(effReps, K));
    return weight / intensity;
  }

  function calculateLoadFrom1RM(e1rmEff, reps, rpe, K, snapStep) {
    const effReps = reps + Math.max(0, 10 - rpe);
    const intensity = Math.max(0.1, getBlendedIntensity(effReps, K));
    return Math.max(20, roundTo(e1rmEff * intensity, snapStep || 2.5));
  }

  function calculateRPEFrom1RM(e1rmEff, weight, reps, K) {
    const ratio = weight / Math.max(1, e1rmEff);
    const effReps = getEffectiveRepsFromRatio(ratio, K);
    const rpeRaw = 10 - (effReps - reps);
    return clamp(Math.round(rpeRaw * 2) / 2, 5.0, 10.0);
  }

  function calculateRPEConfidence(rpe, reps) {
    const rpeClean = clamp(rpe, 5.0, 10.0);
    const rir = 10.0 - rpeClean;
    const cRpe = Math.max(0.25, 1.0 - 0.10 * rir - 0.015 * rir * rir);
    let wRep = 1.0;
    if (reps === 1 && rpeClean < 9.5) {
      wRep = 0.80;
    } else if (reps > 6) {
      wRep = Math.max(0.40, 1.0 - 0.05 * (reps - 6));
    }
    return {
      rir,
      cRpe,
      wRep,
      wObs: Math.round(cRpe * wRep * 10000) / 10000
    };
  }

  // Exact semigroup recovery for acidosis-modulated PCr/excitability
  function advanceAcidosisModulatedPool(deficit0, dtSec, tau0, alpha, dMeta0, tauMeta) {
    if (dtSec <= 0) return deficit0;
    const k = alpha * dMeta0;
    const dtEff = dtSec + tauMeta * Math.log((1 + k * Math.exp(-dtSec / tauMeta)) / (1 + k));
    return clamp(deficit0 * Math.exp(-dtEff / tau0), 0, 0.99);
  }

  function computeBenchPoolDiscount(dPcr, dMeta, dExc, dStruct, dCnsAcute, dCnsChronic, dAxial) {
    const dLocal =
      0.125 * dPcr +
      0.19 * dPcr * dPcr +
      0.04 * dMeta +
      0.14 * (Math.pow(dMeta, 2.5) / (Math.pow(dMeta, 2.5) + Math.pow(0.1, 2.5))) +
      0.56 * dMeta * dPcr +
      0.50 * dStruct;
    const dCns = 0.18 * dCnsAcute + 0.34 * dCnsChronic;
    const dAx = 0.12 * dAxial;
    const raw = dLocal + dCns + dAx;
    const base = 1 - 0.45 * Math.tanh(raw / 0.45);
    return clamp(base * (1 - 0.26 * dExc), 0.55, 1.0);
  }

  /* ==========================================================================
     3. GLOBAL APP & INSPECTOR STATE
     ========================================================================== */

  const state = {
    activeTab: 'workout',
    activeHotspot: 1,

    // Tab 1: Workout
    workout: {
      base1RM: 115.0,
      K: 36,
      restSec: 180,
      preset: 'normal',
      rivalScore: 1420,
      basePowerScore: 1406,
      sets: []
    },

    // Tab 2: Fatigue & MHE
    fatigue: {
      preset: 'sbd',
      hours: 12,
      sets: 6,
      selectedMuscle: 'chest'
    },

    // Tab 3: My Gym
    gym: {
      mode: 'body',
      upper: 0.72,
      back: 0.68,
      lower: 0.75,
      peak: 0.80,
      jaw: 35,
      cheek: 40,
      chin: 25
    },

    // Tab 4: GPS Run
    run: {
      trim: true,
      dp: true,
      detour: false,
      scrubPct: 55
    },

    // Tab 5: Community
    community: {
      friendState: 'stranger', // 'stranger' | 'pending' | 'friends'
      voters: [
        { id: 'v1', name: 'Peer #1 (Elena)', cns: 0.35, axial: 0.10, scalar: 0.42, vote: 'approve', locked: true },
        { id: 'v2', name: 'Peer #2 (Marcus)', cns: 0.38, axial: 0.12, scalar: 0.44, vote: 'none', locked: false },
        { id: 'v3', name: 'Peer #3 (Kenji)', cns: 0.32, axial: 0.10, scalar: 0.40, vote: 'none', locked: false },
        { id: 'v4', name: 'Peer #4 (Outlier Troll)', cns: 0.95, axial: 0.90, scalar: 2.80, vote: 'none', locked: false }
      ],
      auditMsg: 'Tap any peer vote or attacker exploit vector above to inspect live PostgreSQL trigger & RLS enforcement.',
      auditKind: 'neutral'
    },

    // Tab 6: AI & Vault
    vault: {
      includePlan: true,
      includeFatigue: true,
      includeDemo: false,
      mode: 'encrypted',
      passphrase: 'correct-horse-iron-plate',
      lastCipherEnvelope: null
    }
  };

  /* ==========================================================================
     4. DOM REFERENCES
     ========================================================================== */

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const dom = {
    tourPrev: $('#tour-prev-btn'),
    tourNext: $('#tour-next-btn'),
    tourBadge: $('#tour-step-badge'),
    tourTitle: $('#tour-step-title'),
    tourFill: $('#tour-progress-fill'),
    islandTele: $('#island-telemetry'),
    phoneKicker: $('#phone-screen-kicker'),
    phoneHeading: $('#phone-screen-heading'),
    phoneReset: $('#phone-reset-btn'),
    phoneViewport: $('#phone-viewport'),
    navTabs: $$('.tab-item[data-nav-tab]'),
    screens: $$('.phone-screen[data-tab]'),

    // Inspector
    inspModulePill: $('#insp-module-pill'),
    inspArchTag: $('#insp-arch-tag'),
    inspTitle: $('#insp-title'),
    inspThesis: $('#insp-thesis'),
    inspHsBadge: $('#insp-hs-badge'),
    inspHsTitle: $('#insp-hs-title'),
    inspHsBody: $('#insp-hs-body'),
    inspTermTitle: $('#insp-term-title'),
    inspFormula: $('#insp-formula-code'),
    inspCallouts: $('#insp-callouts'),
    inspSources: $('#insp-sources'),
    inspHsPills: $$('.hs-pill[data-insp-hs]'),
    hotspotBtns: $$('.hotspot-btn[data-tab][data-hotspot]')
  };

  /* ==========================================================================
     5. TAB 1: WORKOUT AUTOREGULATION SOLVER
     ========================================================================== */

  function initWorkoutState(preset) {
    state.workout.preset = preset || 'normal';
    if (preset === 'grinder') {
      state.workout.restSec = 120;
      state.workout.sets = [
        { weight: 90, reps: 8, rpe: 9.5, completed: true, userEditedWeight: true },
        { weight: 82.5, reps: 8, rpe: 8.0, completed: false, userEditedWeight: false },
        { weight: 82.5, reps: 8, rpe: 8.0, completed: false, userEditedWeight: false },
        { weight: 82.5, reps: 8, rpe: 8.0, completed: false, userEditedWeight: false }
      ];
    } else if (preset === 'pr') {
      state.workout.restSec = 180;
      state.workout.sets = [
        { weight: 95, reps: 9, rpe: 8.0, completed: true, userEditedWeight: true },
        { weight: 95, reps: 8, rpe: 8.0, completed: false, userEditedWeight: false },
        { weight: 95, reps: 8, rpe: 8.0, completed: false, userEditedWeight: false },
        { weight: 92.5, reps: 8, rpe: 8.0, completed: false, userEditedWeight: false }
      ];
    } else {
      state.workout.restSec = 180;
      state.workout.sets = [
        { weight: 87.5, reps: 8, rpe: 8.0, completed: false, userEditedWeight: false },
        { weight: 87.5, reps: 8, rpe: 8.0, completed: false, userEditedWeight: false },
        { weight: 87.5, reps: 8, rpe: 8.0, completed: false, userEditedWeight: false },
        { weight: 87.5, reps: 8, rpe: 8.0, completed: false, userEditedWeight: false }
      ];
    }
  }

  function solveWorkoutSession() {
    const wo = state.workout;
    const K = wo.K;
    let running1RM = wo.base1RM;
    let hasCalibratedWorkingSet = false;

    // Initial 7-compartment deficits at start of Bench Press
    let dPcr = 0.0;
    let dMeta = 0.0;
    let dExc = 0.0;
    let dStruct = 0.0;
    let dCnsAcute = 0.02;
    let dCnsChronic = 0.04;
    let dAxial = 0.02;

    const trace = [];
    let lastCompletedWeight = null;
    let lastCompletedReps = null;
    let lastCompletedRpe = null;
    let lastDiscount = 1.0;

    for (let i = 0; i < wo.sets.length; i++) {
      const s = wo.sets[i];

      // Advance pools over actual inter-set rest for sets i > 0
      if (i > 0) {
        const dt = wo.restSec;
        const dMetaBefore = dMeta;
        dMeta = clamp(dMeta * Math.exp(-dt / 465), 0, 0.99);
        dPcr = advanceAcidosisModulatedPool(dPcr, dt, 76, 3.10, dMetaBefore, 465);
        dExc = advanceAcidosisModulatedPool(dExc, dt, 13, 0.90, dMetaBefore, 465);
        dCnsAcute = clamp(dCnsAcute * Math.exp(-dt / 445), 0, 0.99);
        dStruct = clamp(dStruct * Math.exp(-dt / 62316), 0, 0.99);
        dCnsChronic = clamp(dCnsChronic * Math.exp(-dt / 45540), 0, 0.99);
        dAxial = clamp(dAxial * Math.exp(-dt / 94320), 0, 0.99);
      }

      const discount = computeBenchPoolDiscount(dPcr, dMeta, dExc, dStruct, dCnsAcute, dCnsChronic, dAxial);
      const effCapacity = running1RM * discount;
      const targetReps = 8;
      const targetRpe = 8.0;

      let sugWeight = calculateLoadFrom1RM(effCapacity, targetReps, targetRpe, K, 2.5);
      let sugReps = targetReps;
      let sugRpe = targetRpe;

      // Monotonic working-set load ceiling
      let clampedByMonotonic = false;
      if (
        i > 0 &&
        lastCompletedWeight !== null &&
        targetReps >= lastCompletedReps &&
        running1RM <= wo.base1RM + 0.05 &&
        discount <= lastDiscount + 0.005 &&
        lastCompletedRpe >= 7.5 &&
        sugWeight > lastCompletedWeight
      ) {
        sugWeight = lastCompletedWeight;
        clampedByMonotonic = true;
      }

      if (!s.completed) {
        if (s.userEditedWeight && s.weight > 0) {
          sugRpe = calculateRPEFrom1RM(effCapacity, s.weight, s.reps || targetReps, K);
          s.rpe = sugRpe;
        } else {
          s.weight = sugWeight;
          s.reps = sugReps;
          s.rpe = sugRpe;
        }
      }

      const activeWeight = clamp(Number(s.weight) || sugWeight, 20, 400);
      const activeReps = clamp(Math.round(Number(s.reps) || targetReps), 1, 30);
      const activeRpe = clamp(Number(s.rpe) || targetRpe, 5.0, 10.0);

      const rawE1RM = calculateE1RM(activeWeight, activeReps, activeRpe, K);
      const deDiscounted1RM = rawE1RM / discount;
      const conf = calculateRPEConfidence(activeRpe, activeReps);

      let delta1RM = deDiscounted1RM - running1RM;
      let branch = 'prescribed';

      if (s.completed) {
        const isPerfectMatch =
          Math.abs(activeWeight - sugWeight) < 0.1 &&
          Math.abs(activeReps - targetReps) < 0.1 &&
          Math.abs(activeRpe - targetRpe) <= 0.5;

        if (isPerfectMatch) {
          branch = 'exact_match (hold)';
        } else if (delta1RM > 0.5) {
          const gUp = Math.min(1.0, 0.85 * conf.wObs);
          const ceil = Math.max(1.15 * running1RM, running1RM + 10.0);
          running1RM = Math.max(running1RM, Math.min(ceil, running1RM + gUp * delta1RM));
          branch = `overperform (+${(gUp * 100).toFixed(0)}% gain)`;
        } else if (delta1RM <= 0.5) {
          if (!hasCalibratedWorkingSet && (activeRpe >= 7.5 || activeWeight < sugWeight - 0.1)) {
            running1RM = Math.max(30, deDiscounted1RM);
            branch = 'set1_direct_downreg';
          } else {
            const gDown = clamp(0.85 * conf.wObs, 0.45, 0.85);
            running1RM = Math.max(30, running1RM + gDown * delta1RM);
            branch = `damped_dip (${(gDown * 100).toFixed(0)}%)`;
          }
        }
        hasCalibratedWorkingSet = true;
        lastCompletedWeight = activeWeight;
        lastCompletedReps = activeReps;
        lastCompletedRpe = activeRpe;
        lastDiscount = discount;
      }

      trace.push({
        setNum: i + 1,
        discount,
        effCapacity,
        sugWeight,
        clampedByMonotonic,
        weight: activeWeight,
        reps: activeReps,
        rpe: activeRpe,
        completed: s.completed,
        rawE1RM,
        deDiscounted1RM,
        conf,
        runningAfter: running1RM,
        branch
      });

      // Deplete pools after set execution (completed or projected)
      const uRpe = clamp((activeRpe - 3.5) / 6.5, 0.04, 1.05);
      const intensityRatio = clamp(activeWeight / Math.max(40, running1RM), 0.35, 1.05);
      dPcr = clamp(dPcr + 0.24 * uRpe * Math.pow(activeReps / 8, 0.45), 0, 0.92);
      dMeta = clamp(dMeta + 0.14 * Math.pow(uRpe, 1.4) * Math.pow(activeReps / 8, 0.7), 0, 0.88);
      dExc = clamp(dExc + 0.11 * uRpe * intensityRatio, 0, 0.75);
      dStruct = clamp(dStruct + 0.032 * Math.pow(uRpe, 1.85) * Math.pow(activeReps / 8, 0.85), 0, 0.65);
      dCnsAcute = clamp(dCnsAcute + 0.065 * Math.pow(intensityRatio, 1.85) * uRpe, 0, 0.85);
      dCnsChronic = clamp(dCnsChronic + 0.015 * Math.pow(intensityRatio, 2.0) * uRpe, 0, 0.55);
      dAxial = clamp(dAxial + 0.012 * Math.pow(clamp(activeWeight, 20, 400) / 100, 0.62) * uRpe, 0, 0.55);
    }

    return {
      running1RM,
      trace,
      lastDiscount: trace[trace.length - 1].discount,
      cnsReadyPct: Math.round((1 - (0.35 * dCnsAcute + 0.65 * dCnsChronic)) * 100),
      axialReadyPct: Math.round((1 - dAxial) * 100)
    };
  }

  function renderWorkout() {
    const res = solveWorkoutSession();
    const wo = state.workout;

    // Rest pills
    $$('.rest-pill[data-rest-sec]').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.restSec) === wo.restSec);
    });

    // Preset chips
    $$('.chip-btn[data-wo-preset]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.woPreset === wo.preset);
    });

    // Telemetry strip
    const delta = res.running1RM - wo.base1RM;
    const deltaSign = delta >= 0 ? '+' : '';
    $('#wo-live-1erm').textContent = `${res.running1RM.toFixed(1)} kg`;
    $('#wo-1erm-delta').textContent =
      Math.abs(delta) < 0.05 ? `Grounded K=${wo.K}.0` : `${deltaSign}${delta.toFixed(1)} kg vs base`;

    const nextPending = res.trace.find((t) => !t.completed) || res.trace[res.trace.length - 1];
    $('#wo-pool-disc').textContent = `${(nextPending.discount * 100).toFixed(1)}%`;
    $('#wo-rest-note').textContent = `${wo.restSec}s Rest Kin.`;

    const cnsBar = $('#wo-cns-bar');
    const axialBar = $('#wo-axial-bar');
    cnsBar.setAttribute('width', String(clamp(res.cnsReadyPct, 6, 100)));
    axialBar.setAttribute('width', String(clamp(res.axialReadyPct, 6, 100)));

    // Rival score overtake calculation
    const completedCount = res.trace.filter((t) => t.completed).length;
    const prBonus = Math.max(0, Math.round((res.running1RM - wo.base1RM) * 3.5));
    const userScore = wo.basePowerScore + completedCount * 8 + prBonus;
    $('#workout-power-score').textContent = userScore.toLocaleString('en-US');

    const overtaken = userScore >= wo.rivalScore;
    $('#rival-banner').classList.toggle('is-overtaken', overtaken);
    $('#rival-status-pill').textContent = overtaken ? 'OVERTAKEN!' : 'CHASING';

    // Render 4 set rows
    const container = $('#wo-sets-container');
    container.replaceChildren();

    res.trace.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = item.completed ? 'set-row is-completed' : 'set-row';

      const numCell = document.createElement('div');
      numCell.className = 'set-num-cell';
      const idxSpan = document.createElement('span');
      idxSpan.className = 'set-idx';
      idxSpan.textContent = `#${item.setNum}`;
      const discSpan = document.createElement('span');
      discSpan.className = 'set-disc-tag';
      discSpan.textContent = `${(item.discount * 100).toFixed(0)}%`;
      numCell.append(idxSpan, discSpan);

      const wInput = document.createElement('input');
      wInput.type = 'number';
      wInput.step = '2.5';
      wInput.min = '20';
      wInput.max = '400';
      wInput.value = String(item.weight);
      wInput.setAttribute('aria-label', `Set ${item.setNum} weight kg`);
      wInput.className = item.completed ? 'set-input' : 'set-input is-suggested';
      wInput.addEventListener('change', () => {
        const val = clamp(Number(wInput.value) || 20, 20, 400);
        wo.sets[idx].weight = val;
        wo.sets[idx].userEditedWeight = true;
        wo.preset = 'custom';
        updateAll();
      });

      const rInput = document.createElement('input');
      rInput.type = 'number';
      rInput.step = '1';
      rInput.min = '1';
      rInput.max = '30';
      rInput.value = String(item.reps);
      rInput.setAttribute('aria-label', `Set ${item.setNum} reps`);
      rInput.className = item.completed ? 'set-input' : 'set-input is-suggested';
      rInput.addEventListener('change', () => {
        wo.sets[idx].reps = clamp(Math.round(Number(rInput.value) || 1), 1, 30);
        wo.preset = 'custom';
        updateAll();
      });

      const rpeInput = document.createElement('input');
      rpeInput.type = 'number';
      rpeInput.step = '0.5';
      rpeInput.min = '5';
      rpeInput.max = '10';
      rpeInput.value = item.rpe.toFixed(1);
      rpeInput.setAttribute('aria-label', `Set ${item.setNum} RPE`);
      rpeInput.className = item.completed ? 'set-input' : 'set-input is-suggested';
      rpeInput.addEventListener('change', () => {
        wo.sets[idx].rpe = clamp(Number(rpeInput.value) || 8.0, 5.0, 10.0);
        wo.preset = 'custom';
        updateAll();
      });

      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'set-done-btn';
      doneBtn.textContent = item.completed ? '✓ Done' : 'Done';
      doneBtn.addEventListener('click', () => {
        wo.sets[idx].completed = !wo.sets[idx].completed;
        updateAll();
      });

      row.append(numCell, wInput, rInput, rpeInput, doneBtn);
      container.appendChild(row);
    });

    // Update solver banner
    const banner = $('#wo-solver-banner');
    const lastDone = [...res.trace].reverse().find((t) => t.completed);
    if (!lastDone) {
      banner.textContent =
        'All sets uncompleted: 2.5 kg quantized prescriptions incorporate progressive inter-set pool discounts D_i.';
    } else {
      banner.textContent = `Set ${lastDone.setNum} (${lastDone.weight}kg x ${lastDone.reps} @ RPE ${lastDone.rpe.toFixed(
        1
      )}) -> de-discounted 1eRM ${lastDone.deDiscounted1RM.toFixed(1)} kg [${lastDone.branch}] -> running1RM = ${res.running1RM.toFixed(
        1
      )} kg.`;
    }

    return res;
  }

  /* ==========================================================================
     6. TAB 2: FATIGUE & MHE ANATOMICAL HEATMAP
     ========================================================================== */

  const FATIGUE_PRESETS = {
    sbd: {
      label: 'Heavy SBD',
      weights: {
        quads: 1.0, glutes: 0.95, hamstrings: 0.85, axial_back: 1.0,
        chest: 0.90, delts: 0.65, triceps: 0.70, traps: 0.75, lats: 0.55,
        core: 0.65, biceps: 0.25, calves: 0.35
      },
      cnsLoad: 0.42,
      axialLoad: 0.52,
      mheBase: 142.5,
      mheCeil: 148.0
    },
    upper: {
      label: 'Upper Push/Pull',
      weights: {
        chest: 1.0, lats: 0.95, delts: 0.88, triceps: 0.82, biceps: 0.78,
        traps: 0.65, core: 0.35, axial_back: 0.22, quads: 0.05, glutes: 0.05,
        hamstrings: 0.05, calves: 0.05
      },
      cnsLoad: 0.30,
      axialLoad: 0.20,
      mheBase: 115.0,
      mheCeil: 121.5
    },
    legs: {
      label: 'Posterior & Quads',
      weights: {
        quads: 1.0, hamstrings: 0.98, glutes: 0.95, axial_back: 0.88,
        calves: 0.70, core: 0.58, traps: 0.45, lats: 0.30, biceps: 0.15,
        chest: 0.05, delts: 0.10, triceps: 0.05
      },
      cnsLoad: 0.46,
      axialLoad: 0.58,
      mheBase: 185.0,
      mheCeil: 194.2
    }
  };

  function computeFatigueSnapshot() {
    const f = state.fatigue;
    const preset = FATIGUE_PRESETS[f.preset] || FATIGUE_PRESETS.sbd;
    const dtSec = f.hours * 3600;
    const volScale = clamp(f.sets / 6, 0.25, 2.0);

    const readiness = {};
    Object.entries(preset.weights).forEach(([muscle, w]) => {
      const initStructDef = clamp(0.46 * w * volScale, 0, 0.88);
      const initMetaDef = clamp(0.55 * w * volScale, 0, 0.92);
      const structDef = initStructDef * Math.exp(-dtSec / 62316);
      const metaDef = initMetaDef * Math.exp(-dtSec / 465);
      const combined = clamp(1 - (0.85 * structDef + 0.15 * metaDef), 0.12, 1.0);
      readiness[muscle] = Math.round(combined * 100);
    });

    const cnsChronDef = clamp(preset.cnsLoad * volScale * Math.exp(-dtSec / 45540), 0, 0.85);
    const cnsAcuteDef = clamp(0.35 * volScale * Math.exp(-dtSec / 445), 0, 0.85);
    const cnsPct = Math.round((1 - (0.82 * cnsChronDef + 0.18 * cnsAcuteDef)) * 100);
    const axialPct = Math.round((1 - clamp(preset.axialLoad * volScale * Math.exp(-dtSec / 94320), 0, 0.88)) * 100);

    return {
      preset,
      readiness,
      cnsPct,
      axialPct,
      mheCeil: preset.mheCeil
    };
  }

  function readinessFillColor(pct) {
    if (pct >= 85) return '#10b981';
    if (pct >= 65) return '#f59e0b';
    return '#f43f5e';
  }

  function renderFatigue() {
    const snap = computeFatigueSnapshot();
    const f = state.fatigue;

    $$('.chip-btn[data-fat-preset]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.fatPreset === f.preset);
    });

    $('#fat-hours-val').textContent = `${f.hours} hrs`;
    $('#fat-vol-val').textContent = `${f.sets} ${f.sets === 1 ? 'set' : 'sets'}`;
    $('#fat-cns-pct').textContent = `${snap.cnsPct}%`;
    $('#fat-axial-pct').textContent = `${snap.axialPct}%`;
    $('#fat-mhe-ceil').textContent = `${snap.mheCeil.toFixed(1)} kg`;

    // Color SVG anatomy muscles via presentation attribute (zero inline style)
    $$('#anatomy-svg .muscle-region').forEach((path) => {
      const m = path.dataset.muscle;
      const pct = snap.readiness[m] ?? 95;
      path.setAttribute('fill', readinessFillColor(pct));
      path.classList.toggle('is-picked', m === f.selectedMuscle);
    });

    const pickedPct = snap.readiness[f.selectedMuscle] ?? 95;
    const prettyName = f.selectedMuscle.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    $('#selected-muscle-readout').textContent = `${prettyName}: ${pickedPct}%`;

    // Draw 0-72h Multi-Compartment Decay & MHE Asymptote Chart
    const canvas = $('#fatigue-canvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Background grid
    ctx.fillStyle = '#070b13';
    ctx.fillRect(0, 0, W, H);

    const padL = 34;
    const padR = 14;
    const padT = 16;
    const padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75, 1.0].forEach((frac) => {
      const y = padT + (1 - frac) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
    });

    const volScale = clamp(f.sets / 6, 0.25, 2.0);
    const selWeight = snap.preset.weights[f.selectedMuscle] ?? 0.6;
    const initStruct = clamp(0.46 * selWeight * volScale, 0, 0.88);
    const initCns = clamp(snap.preset.cnsLoad * volScale, 0, 0.85);
    const initAxial = clamp(snap.preset.axialLoad * volScale, 0, 0.88);

    const curves = [
      {
        label: 'Muscle Struct',
        color: '#34d399',
        fn: (hr) => 1 - initStruct * Math.exp((-hr * 3600) / 62316)
      },
      {
        label: 'CNS Chronic',
        color: '#38bdf8',
        fn: (hr) => 1 - initCns * Math.exp((-hr * 3600) / 45540)
      },
      {
        label: 'Spinal Axial',
        color: '#fbbf24',
        fn: (hr) => 1 - initAxial * Math.exp((-hr * 3600) / 94320)
      }
    ];

    curves.forEach((c) => {
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let hr = 0; hr <= 72; hr += 2) {
        const x = padL + (hr / 72) * plotW;
        const y = padT + (1 - clamp(c.fn(hr), 0.1, 1.0)) * plotH;
        if (hr === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });

    // Current elapsed time vertical cursor
    const curX = padL + (f.hours / 72) * plotW;
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.7)';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(curX, padT);
    ctx.lineTo(curX, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    // Axis labels
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.fillText('100%', 4, padT + 6);
    ctx.fillText('50%', 8, padT + plotH * 0.5 + 3);
    [0, 24, 48, 72].forEach((hr) => {
      const x = padL + (hr / 72) * plotW;
      ctx.fillText(`${hr}h`, x - 7, H - 7);
    });

    // Legend top-right
    ctx.fillStyle = '#34d399';
    ctx.fillText('Struct', padL + 6, 11);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('CNS', padL + 56, 11);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('Axial', padL + 92, 11);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(`@${f.hours}h`, Math.min(W - 36, curX + 4), padT + 11);

    return snap;
  }

  /* ==========================================================================
     7. TAB 3: MY GYM (3D PHYSIQUE, PEAK SHADER & FACE BUILDER)
     ========================================================================== */

  const RANK_TIERS = [
    { minSbd: 0, id: 12, tier: 'PRESTIGE 1 • IRON', name: 'Iron Initiate' },
    { minSbd: 300, id: 34, tier: 'PRESTIGE 2 • BRONZE', name: 'Bronze Contender' },
    { minSbd: 380, id: 72, tier: 'PRESTIGE 3 • STEEL', name: 'Steel Vanguard' },
    { minSbd: 440, id: 110, tier: 'PRESTIGE 4 • GOLD', name: 'Apex Centurion' },
    { minSbd: 500, id: 150, tier: 'PRESTIGE 5 • RADIANT', name: 'Spartan Warlord' },
    { minSbd: 560, id: 178, tier: 'PRESTIGE 6 • MYTHIC', name: 'Olympian Titan' }
  ];

  function renderGym() {
    const g = state.gym;

    $$('.chip-btn[data-gym-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.gymMode === g.mode);
    });
    $('#gym-body-controls').classList.toggle('is-hidden', g.mode !== 'body');
    $('#gym-face-controls').classList.toggle('is-hidden', g.mode !== 'face');

    $('#gym-upper-val').textContent = g.upper.toFixed(2);
    $('#gym-back-val').textContent = g.back.toFixed(2);
    $('#gym-lower-val').textContent = g.lower.toFixed(2);
    $('#gym-peak-val').textContent = g.peak.toFixed(2);

    $('#gym-jaw-val').textContent = `${g.jaw >= 0 ? '+' : ''}${g.jaw}%`;
    $('#gym-cheek-val').textContent = `${g.cheek >= 0 ? '+' : ''}${g.cheek}%`;
    $('#gym-chin-val').textContent = `${g.chin >= 0 ? '+' : ''}${g.chin}%`;

    const avgMorph = (g.upper + g.back + g.lower) / 3;
    const sbd = Math.round(230 + avgMorph * 380 + g.peak * 35);
    const relBw = (sbd / 80.2).toFixed(2);
    let chosenRank = RANK_TIERS[0];
    RANK_TIERS.forEach((r) => {
      if (sbd >= r.minSbd) chosenRank = r;
    });

    const rankImg = $('#gym-rank-img');
    const nextSrc = `./ranks/${chosenRank.id}.webp`;
    if (rankImg.getAttribute('src') !== nextSrc) {
      rankImg.setAttribute('src', nextSrc);
    }
    $('#gym-rank-tier').textContent = chosenRank.tier;
    $('#gym-rank-name').textContent = chosenRank.name;
    $('#gym-dots-readout').textContent = `Rel. Strength: ${relBw}x BW • SBD ${sbd} kg`;

    // Render procedural anatomical wireframe + Peak shader preview on #gym-canvas
    const canvas = $('#gym-canvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Studio spotlight backdrop
    const grad = ctx.createRadialGradient(W * 0.5, H * 0.35, 16, W * 0.5, H * 0.48, 175);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.65, '#0b1120');
    grad.addColorStop(1, '#05080f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    if (g.mode === 'body') {
      drawChampionBodyCanvas(ctx, W, H, g);
    } else {
      drawFaceBuilderCanvas(ctx, W, H, g);
    }

    return { sbd, relBw, chosenRank };
  }

  function drawChampionBodyCanvas(ctx, W, H, g) {
    const cx = W * 0.5;
    const shoulderW = 46 + g.upper * 22 + g.back * 14;
    const latFlare = 34 + g.back * 22;
    const waistW = 24 + g.lower * 4;
    const armThick = 10 + g.upper * 9;
    const quadW = 14 + g.lower * 14;
    const calfW = 8 + g.lower * 6;

    // Barbell platform ellipse
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx, H - 18, 95, 11, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Base metallic bronze/graphite silhouette fill
    const bodyGrad = ctx.createLinearGradient(cx - shoulderW, 30, cx + shoulderW, H - 20);
    bodyGrad.addColorStop(0, '#334155');
    bodyGrad.addColorStop(0.45, '#1e293b');
    bodyGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.2;

    // Head
    ctx.beginPath();
    ctx.arc(cx, 31, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Torso (traps -> delts -> lats -> waist)
    ctx.beginPath();
    ctx.moveTo(cx - 12 - g.back * 8, 44);
    ctx.lineTo(cx + 12 + g.back * 8, 44);
    ctx.quadraticCurveTo(cx + shoulderW, 52, cx + shoulderW + 6, 70);
    ctx.quadraticCurveTo(cx + latFlare, 94, cx + waistW, 122);
    ctx.lineTo(cx - waistW, 122);
    ctx.quadraticCurveTo(cx - latFlare, 94, cx - shoulderW - 6, 70);
    ctx.quadraticCurveTo(cx - shoulderW, 52, cx - 12 - g.back * 8, 44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Arms (left & right)
    [-1, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.moveTo(cx + dir * (shoulderW - 2), 58);
      ctx.quadraticCurveTo(
        cx + dir * (shoulderW + armThick + 6),
        82,
        cx + dir * (shoulderW + armThick - 1),
        118
      );
      ctx.lineTo(cx + dir * (shoulderW - 7), 118);
      ctx.quadraticCurveTo(cx + dir * (shoulderW - 4), 88, cx + dir * (shoulderW - 10), 72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });

    // Legs (quads -> knees -> calves)
    [-1, 1].forEach((dir) => {
      const hipX = cx + dir * 13;
      ctx.beginPath();
      ctx.moveTo(cx + dir * 3, 122);
      ctx.lineTo(cx + dir * waistW, 122);
      ctx.quadraticCurveTo(hipX + dir * quadW, 148, hipX + dir * 9, 174);
      ctx.quadraticCurveTo(hipX + dir * calfW, 194, hipX + dir * 5, 212);
      ctx.lineTo(hipX - dir * 5, 212);
      ctx.quadraticCurveTo(hipX - dir * 7, 192, hipX - dir * 6, 174);
      ctx.quadraticCurveTo(cx + dir * 3, 150, cx + dir * 3, 122);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });

    // Cavity Occlusion & Peak Muscle-Fibre Striations
    const fibreAlpha = clamp((g.peak - 0.36) / 0.64, 0, 1);
    const vascAlpha = clamp((g.peak - 0.56) / 0.44, 0, 1) * clamp(g.upper, 0.2, 1);

    // Pecs & Abs cavity lines
    ctx.strokeStyle = `rgba(16, 185, 129, ${0.28 + fibreAlpha * 0.55})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, 54);
    ctx.lineTo(cx, 118);
    ctx.moveTo(cx - shoulderW * 0.55, 76);
    ctx.quadraticCurveTo(cx - 8, 82, cx, 73);
    ctx.quadraticCurveTo(cx + 8, 82, cx + shoulderW * 0.55, 76);
    ctx.stroke();

    // Six-pack / serratus contour
    for (let row = 0; row < 3; row++) {
      const y = 86 + row * 10;
      ctx.beginPath();
      ctx.moveTo(cx - 12, y);
      ctx.lineTo(cx + 12, y);
      ctx.stroke();
    }

    // Peak Striations on chest/delts/quads
    if (fibreAlpha > 0.05) {
      ctx.strokeStyle = `rgba(52, 211, 153, ${fibreAlpha * 0.55})`;
      ctx.lineWidth = 0.9;
      for (let i = 0; i < 5; i++) {
        const yOff = 56 + i * 4;
        ctx.beginPath();
        ctx.moveTo(cx - 4, yOff);
        ctx.lineTo(cx - shoulderW * 0.58, yOff + 5);
        ctx.moveTo(cx + 4, yOff);
        ctx.lineTo(cx + shoulderW * 0.58, yOff + 5);
        ctx.stroke();
      }
      // Quad feathering
      for (let i = 0; i < 4; i++) {
        const qy = 136 + i * 8;
        ctx.beginPath();
        ctx.moveTo(cx - 10, qy);
        ctx.lineTo(cx - 18 - g.lower * 6, qy + 4);
        ctx.moveTo(cx + 10, qy);
        ctx.lineTo(cx + 18 + g.lower * 6, qy + 4);
        ctx.stroke();
      }
    }

    // Peak Vascularity Veins (subsurface blue-cyan sheen)
    if (vascAlpha > 0.04) {
      ctx.strokeStyle = `rgba(125, 211, 252, ${vascAlpha * 0.85})`;
      ctx.lineWidth = 1.25;
      [-1, 1].forEach((dir) => {
        const vx = cx + dir * (shoulderW + 1);
        ctx.beginPath();
        ctx.moveTo(vx, 64);
        ctx.bezierCurveTo(vx + dir * 5, 78, vx - dir * 2, 92, vx + dir * 3, 110);
        ctx.stroke();
      });
    }

    // Shader telemetry badge inside canvas
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.fillText(`CSR MORPHS: 21 ACTIVE`, 10, 16);
    ctx.fillStyle = fibreAlpha > 0.1 ? '#34d399' : '#64748b';
    ctx.fillText(`PEAK FIBRES: ${(fibreAlpha * 100).toFixed(0)}%`, 10, 29);
    ctx.fillStyle = vascAlpha > 0.1 ? '#38bdf8' : '#64748b';
    ctx.fillText(`VASCULARITY: ${(vascAlpha * 100).toFixed(0)}%`, W - 122, 16);
  }

  function drawFaceBuilderCanvas(ctx, W, H, g) {
    const cx = W * 0.5;
    const cy = H * 0.5;
    const jawDelta = (g.jaw / 100) * 18;
    const cheekDelta = (g.cheek / 100) * 14;
    const chinDelta = (g.chin / 100) * 12;

    // Head cranium & parametric jawline polygon
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.8;

    ctx.beginPath();
    ctx.moveTo(cx, cy - 78);
    ctx.bezierCurveTo(cx + 56, cy - 78, cx + 60 + cheekDelta * 0.4, cy - 22, cx + 52 + cheekDelta, cy + 4);
    ctx.lineTo(cx + 42 + jawDelta, cy + 44);
    ctx.quadraticCurveTo(cx + 22 + jawDelta * 0.5, cy + 74 + chinDelta, cx, cy + 76 + chinDelta);
    ctx.quadraticCurveTo(cx - 22 - jawDelta * 0.5, cy + 74 + chinDelta, cx - 42 - jawDelta, cy + 44);
    ctx.lineTo(cx - 52 - cheekDelta, cy + 4);
    ctx.bezierCurveTo(cx - 60 - cheekDelta * 0.4, cy - 22, cx - 56, cy - 78, cx, cy - 78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wireframe topology lines
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 78);
    ctx.lineTo(cx, cy + 76 + chinDelta);
    ctx.moveTo(cx - 52 - cheekDelta, cy + 4);
    ctx.lineTo(cx + 52 + cheekDelta, cy + 4);
    ctx.moveTo(cx - 42 - jawDelta, cy + 44);
    ctx.lineTo(cx + 42 + jawDelta, cy + 44);
    ctx.stroke();

    // Eyes with limbal ring + softbox corneal glints (gym-eyes-v1)
    [-22, 22].forEach((ox) => {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy - 14, 10, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx + ox, cy - 14, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + ox - 1.5, cy - 15.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Brow ridge & nose bridge
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 35, cy - 26 - cheekDelta * 0.2);
    ctx.lineTo(cx - 10, cy - 24);
    ctx.moveTo(cx + 10, cy - 24);
    ctx.lineTo(cx + 35, cy - 26 - cheekDelta * 0.2);
    ctx.moveTo(cx, cy - 22);
    ctx.lineTo(cx - 5, cy + 16);
    ctx.lineTo(cx + 5, cy + 16);
    ctx.stroke();

    // Mouth & chin shadow
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy + 36);
    ctx.quadraticCurveTo(cx, cy + 39, cx + 16, cy + 36);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.fillText('HEAD_BASE.GLB • 14 MORPHS + 28 DETAILS', 10, 16);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('DRACO WASM POOL: 2 WORKERS', 10, H - 10);
  }

  /* ==========================================================================
     8. TAB 4: GPS RUN (PRIVACY TRIMMER, DOUGLAS-PEUCKER & GHOST PACER)
     ========================================================================== */

  // Synthetic 4.2 km loop in canvas coordinates (representing 1,240 raw 1Hz fixes)
  const RAW_LOOP_PTS = [
    { x: 48, y: 174, home: true },
    { x: 56, y: 156, home: true },
    { x: 70, y: 138, home: true },
    { x: 88, y: 118, home: false },
    { x: 105, y: 90, home: false },
    { x: 126, y: 62, home: false },
    { x: 154, y: 42, home: false },
    { x: 192, y: 34, home: false },
    { x: 235, y: 40, home: false },
    { x: 274, y: 60, home: false },
    { x: 298, y: 92, home: false },
    { x: 295, y: 130, home: false },
    { x: 268, y: 158, home: false },
    { x: 224, y: 174, home: false },
    { x: 174, y: 178, home: false },
    { x: 126, y: 176, home: false },
    { x: 88, y: 172, home: true },
    { x: 64, y: 174, home: true },
    { x: 50, y: 175, home: true }
  ];

  function interpolatePath(pts, tNorm) {
    const t = clamp(tNorm, 0, 1);
    const segCount = pts.length - 1;
    const scaled = t * segCount;
    const idx = Math.min(segCount - 1, Math.floor(scaled));
    const localT = scaled - idx;
    const a = pts[idx];
    const b = pts[idx + 1];
    return {
      x: a.x + (b.x - a.x) * localT,
      y: a.y + (b.y - a.y) * localT
    };
  }

  function renderRun() {
    const r = state.run;
    const canvas = $('#run-map-canvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Tactical dark map grid
    ctx.fillStyle = '#060a12';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 20; x < W; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 20; y < H; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Lake Alster decorative water body
    ctx.fillStyle = 'rgba(14, 116, 144, 0.16)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.ellipse(184, 108, 72, 42, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 250m Home Privacy Zone around Start/Finish (x: 48, y: 174)
    ctx.fillStyle = r.trim ? 'rgba(244, 63, 94, 0.15)' : 'rgba(244, 63, 94, 0.06)';
    ctx.strokeStyle = r.trim ? 'rgba(244, 63, 94, 0.78)' : 'rgba(244, 63, 94, 0.35)';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(52, 173, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#fda4af';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.fillText('250m HOME PRIVACY ZONE', 12, 206);

    // Draw raw full track (dimmed red inside privacy zone if trimmed)
    ctx.strokeStyle = r.trim ? 'rgba(244, 63, 94, 0.45)' : 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = r.trim ? 2 : 3;
    ctx.beginPath();
    RAW_LOOP_PTS.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    // Draw safe trimmed public polyline
    const safePts = RAW_LOOP_PTS.filter((p) => !p.home);
    if (r.trim) {
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 3;
      ctx.beginPath();
      safePts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    // Highlight DP vertices if DP simplification is active
    const vertexSet = r.trim ? safePts : RAW_LOOP_PTS;
    if (r.dp) {
      ctx.fillStyle = '#38bdf8';
      vertexSet.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.7, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Detour bulge & off-route computation between 45% and 68%
    const scrub = r.scrubPct / 100;
    const isDetourWindow = r.detour && r.scrubPct >= 45 && r.scrubPct <= 68;
    const devMeters = isDetourWindow
      ? Math.round(36 + 12 * Math.sin(((r.scrubPct - 45) / 23) * Math.PI))
      : 4;

    if (r.detour) {
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(274, 60);
      ctx.quadraticCurveTo(324, 96, 295, 130);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // CR Ghost Position (slightly slower/ahead depending on scrub)
    const ghostPos = interpolatePath(RAW_LOOP_PTS, clamp(scrub - 0.025, 0, 1));
    let runnerPos = interpolatePath(RAW_LOOP_PTS, scrub);
    if (isDetourWindow) {
      runnerPos = { x: runnerPos.x + 26, y: runnerPos.y - 6 };
    }

    // Ghost Dot
    ctx.fillStyle = '#c084fc';
    ctx.beginPath();
    ctx.arc(ghostPos.x, ghostPos.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e9d5ff';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.fillText('CR GHOST', ghostPos.x - 18, ghostPos.y - 9);

    // Runner Dot
    ctx.fillStyle = isDetourWindow ? '#f43f5e' : '#34d399';
    ctx.beginPath();
    ctx.arc(runnerPos.x, runnerPos.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('YOU', runnerPos.x + 8, runnerPos.y + 3);

    // HUD & Off-route Banner
    $('#run-offroute-banner').classList.toggle('is-hidden', !isDetourWindow);
    $('#run-dev-meters').textContent = `+${devMeters}m`;

    const ptsCount = r.dp ? (r.trim ? 38 : 46) : r.trim ? 1020 : 1240;
    const kbVal = r.dp ? (r.trim ? '0.18 KB' : '0.22 KB') : r.trim ? '5.10 KB' : '6.20 KB';
    $('#run-pts-val').textContent = `${ptsCount} / 1,240`;
    $('#run-kb-val').textContent = kbVal;
    $('#run-ghost-delta').textContent = isDetourWindow ? 'CR PAUSED' : '+4.2s AHEAD';

    const distKm = (4.2 * scrub).toFixed(2);
    $('#run-scrub-val').textContent = `${r.scrubPct}% (${distKm} km)`;

    return { ptsCount, kbVal, isDetourWindow, devMeters, distKm };
  }

  /* ==========================================================================
     9. TAB 5: COMMUNITY (ZERO-TRUST RLS & 3-PEER MEDIAN JURY)
     ========================================================================== */

  function computeMedian(arr) {
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) return sorted[mid];
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function renderCommunity() {
    const c = state.community;

    // Bilateral Friend State
    const bobName = $('#comm-bob-name');
    const bobStats = $('#comm-bob-stats');
    const friendBtn = $('#comm-friend-btn');

    if (c.friendState === 'stranger') {
      bobName.textContent = 'Anonymous Lifter';
      bobStats.textContent = 'pk: 9f4b…c82e • Stats Masked by RLS';
      friendBtn.textContent = '+ Add Friend';
    } else if (c.friendState === 'pending') {
      bobName.textContent = 'Anonymous Lifter';
      bobStats.textContent = 'Pending Mutual Handshake • Stats Masked';
      friendBtn.textContent = 'Accept (as Bob)';
    } else {
      bobName.textContent = 'Bob "IronOx" Lindqvist';
      bobStats.textContent = 'pk: 9f4b…c82e • Gold Tier • 1,420 pts • Bench 135 kg';
      friendBtn.textContent = '✓ Friends (Remove)';
    }

    // Jury Consensus Computation
    const approvers = c.voters.filter((v) => v.vote === 'approve');
    const rejectors = c.voters.filter((v) => v.vote === 'reject');
    const approvals = approvers.length;
    const rejections = rejectors.length;
    const total = approvals + rejections;
    const ratio = total > 0 ? approvals / total : 0;

    let status = 'PENDING';
    let tagClass = 'status-tag tag-amber';
    if (approvals >= 3 && ratio >= 0.75) {
      status = 'CERTIFIED';
      tagClass = 'status-tag tag-emerald';
    } else if (rejections >= 3 && rejections / total > 0.5) {
      status = 'REJECTED';
      tagClass = 'status-tag tag-rose';
    }

    const badge = $('#jury-status-badge');
    badge.textContent = `${status} (${approvals}/3)`;
    badge.className = tagClass;
    $('#jury-ratio-text').textContent = `${Math.round(ratio * 100)}% Approval • Need ≥3`;

    const cnsMed = approvers.length ? computeMedian(approvers.map((v) => v.cns)) : 0.35;
    const axialMed = approvers.length ? computeMedian(approvers.map((v) => v.axial)) : 0.10;
    const scalarMed = approvers.length ? computeMedian(approvers.map((v) => v.scalar)) : 0.42;

    $('#jury-med-cns').textContent = cnsMed.toFixed(2);
    $('#jury-med-axial').textContent = axialMed.toFixed(2);
    $('#jury-med-scalar').textContent = scalarMed.toFixed(2);

    // Render voter rows
    const list = $('#jury-voters-list');
    list.replaceChildren();
    c.voters.forEach((v) => {
      const item = document.createElement('div');
      item.className = 'voter-item';

      const meta = document.createElement('div');
      meta.className = 'voter-meta';
      const vName = document.createElement('span');
      vName.className = 'voter-name';
      vName.textContent = v.name;
      const vCalib = document.createElement('span');
      vCalib.className = 'voter-calib';
      vCalib.textContent = `cns=${v.cns.toFixed(2)} axial=${v.axial.toFixed(2)} scalar=${v.scalar.toFixed(2)}`;
      meta.append(vName, vCalib);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = v.vote === 'approve' ? 'voter-btn is-voted' : 'voter-btn';
      btn.textContent =
        v.locked ? '✓ Approved' : v.vote === 'approve' ? '✓ Approved' : v.vote === 'reject' ? '✕ Rejected' : 'Vote Approve';
      if (!v.locked) {
        btn.addEventListener('click', () => {
          v.vote = v.vote === 'none' ? 'approve' : v.vote === 'approve' ? 'reject' : 'none';
          c.auditKind = 'ok';
          c.auditMsg = `RPC cast_exercise_jury_vote('${v.id}', '${v.vote}') -> percentile_cont(0.5) recomputed: cns=${computeMedian(
            c.voters.filter((x) => x.vote === 'approve').map((x) => x.cns)
          ).toFixed(2)}.`;
          updateAll();
        });
      }

      item.append(meta, btn);
      list.appendChild(item);
    });

    const auditBox = $('#comm-audit-log');
    auditBox.textContent = c.auditMsg;
    auditBox.className =
      c.auditKind === 'rejected'
        ? 'audit-log-box is-rejected'
        : c.auditKind === 'ok'
        ? 'audit-log-box is-ok'
        : 'audit-log-box';

    return { status, approvals, rejections, ratio, cnsMed, axialMed, scalarMed };
  }

  /* ==========================================================================
     10. TAB 6: AI COACH COMPILER & AES-256-GCM VAULT
     ========================================================================== */

  function buildAiPromptText() {
    const v = state.vault;
    const lines = [
      'ROLE: StrengthOpti Evidence-Based Hybrid Coach',
      'GUARDRAIL: Reply 1 = Audit + Intake Questions ONLY. DO NOT output JSON.'
    ];

    if (v.includeDemo) {
      lines.push('ATHLETE: Male | Age 29 | BW 80.2 kg');
    } else {
      lines.push('ATHLETE: [REDACTED: age, sex, bodyweight omitted]');
    }

    if (v.includePlan) {
      lines.push('PROGRAM (14d cap): d1(Upper): Bench Press 4x8@8; Row 4x10@8 | d2(Lower): Squat 4x5@8; RDL 3x8@8');
      lines.push('28D VOLUME & MHE: Bench Press 16 sets (e1rm=115.0 +2.5); Squat 14 sets (e1rm=160.0 +5.0)');
    }

    if (v.includeFatigue) {
      lines.push('BIO RESERVES: CNS=84% | Axial=78% | Top Deficits: Chest(72%), Quads(68%), Traps(81%)');
    }

    lines.push('RECENT LOGS (redacted notes): 2026-12-24 Squat 135x5@8; 2026-12-26 Bench 87.5x8@8');
    return lines.join('\n');
  }

  async function encryptLiveEnvelope(passphrase) {
    const samplePayload = JSON.stringify({
      version: 4,
      cryptographicIdentity: {
        pubkey: '7a9e3f10c4b28d1e...4f21a9',
        claim_secret: 'c8f1a09b32e74d551092ab34ef8102c9'
      },
      user1RM: { 'Barbell Bench Press': 115, 'Barbell Squat': 160 }
    });

    if (window.crypto && window.crypto.subtle && passphrase.length >= 12) {
      const enc = new TextEncoder();
      const salt = window.crypto.getRandomValues(new Uint8Array(16));
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const keyMat = await window.crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, [
        'deriveKey'
      ]);
      const aesKey = await window.crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' },
        keyMat,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt']
      );
      const cipherBuf = await window.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        aesKey,
        enc.encode(samplePayload)
      );
      const toHex = (buf) =>
        Array.from(new Uint8Array(buf))
          .slice(0, 12)
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('') + '…';

      state.vault.lastCipherEnvelope = {
        format: 'StrengthOpti-AES256GCM-v1',
        kdf: 'PBKDF2-SHA256',
        iterations: 310000,
        saltHex: toHex(salt),
        ivHex: toHex(iv),
        ciphertextBytes: cipherBuf.byteLength,
        ciphertextPreview: toHex(cipherBuf)
      };
    } else {
      state.vault.lastCipherEnvelope = {
        error: 'Passphrase must be >= 12 chars (or WebCrypto requires HTTPS/localhost).'
      };
    }
    updateAll();
  }

  function renderVault() {
    const v = state.vault;
    const promptText = buildAiPromptText();
    const tokens = Math.ceil(promptText.length / 4);

    $('#ai-prompt-preview').textContent = promptText;
    $('#ai-token-badge').textContent = `~${tokens} tok`;

    $$('.chip-btn[data-vault-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.vaultMode === v.mode);
    });
    $('#vault-pass-row').classList.toggle('is-hidden', v.mode !== 'encrypted');

    const preview = $('#vault-envelope-preview');
    if (v.mode === 'plain') {
      preview.textContent = JSON.stringify(
        {
          schema: 'portable_plaintext_v4',
          strippedPrivateKeys: ['cryptographicIdentity', 'claim_secret', 'supabaseSession', 'nostrKeys', 'dbConsent'],
          userName: 'Athlete',
          user1RM: { 'Barbell Bench Press': 115, 'Barbell Squat': 160 }
        },
        null,
        2
      );
    } else if (v.lastCipherEnvelope) {
      preview.textContent = JSON.stringify(v.lastCipherEnvelope, null, 2);
    } else {
      preview.textContent = JSON.stringify(
        {
          format: 'StrengthOpti-AES256GCM-v1',
          kdf: 'PBKDF2-SHA256',
          iterations: 310000,
          containsClaimSecret: true,
          status: 'Click "Encrypt Live" to run real WebCrypto PBKDF2 + AES-GCM'
        },
        null,
        2
      );
    }

    return { tokens, mode: v.mode };
  }

  /* ==========================================================================
     11. SYNCHRONIZED RIGHT-PANE INSPECTOR
     ========================================================================== */

  function buildFormulaReadout(tabId, context) {
    if (tabId === 'workout') {
      const t = context.trace[0];
      const next = context.trace.find((x) => !x.completed) || context.trace[context.trace.length - 1];
      return [
        `// Live Coupled Autoregulation State (K = ${state.workout.K})`,
        `runningSession1RM = ${context.running1RM.toFixed(2)} kg   (base = ${state.workout.base1RM.toFixed(1)} kg)`,
        `Set #1 RPE Conf   = C_RPE(${t.conf.rir.toFixed(1)} RIR) * W_rep(${t.conf.wRep.toFixed(2)}) = ${t.conf.wObs.toFixed(4)}`,
        `Next Pool Disc D  = ${(next.discount * 100).toFixed(2)}%   (rest = ${state.workout.restSec}s)`,
        `Effective Cap     = ${next.effCapacity.toFixed(2)} kg -> Snap 2.5 => ${next.sugWeight.toFixed(1)} kg`,
        `C1 Splice Anchor  = I_12 = ${(1 - 11 / 36).toFixed(4)}, tau = ${(36 * (1 - 11 / 36)).toFixed(1)}`
      ].join('\n');
    }

    if (tabId === 'fatigue') {
      const dt = state.fatigue.hours * 3600;
      const k = 3.1 * 0.45;
      const dtEff = dt + 465 * Math.log((1 + k * Math.exp(-dt / 465)) / (1 + k));
      return [
        `// 7-Pool Semigroup & MHE Asymptote (t = ${state.fatigue.hours}h, sets = ${state.fatigue.sets})`,
        `dt_eff(PCr)   = ${dtEff.toFixed(1)} s   (wall dt = ${dt} s, alpha_pcr = 3.10)`,
        `Selected Muscle (${state.fatigue.selectedMuscle}) = ${context.readiness[state.fatigue.selectedMuscle]}% Ready`,
        `Systemic CNS  = ${context.cnsPct}%   |   Spinal Axial = ${context.axialPct}%`,
        `MHE Ceiling   = ${context.mheCeil.toFixed(1)} kg   (Huber delta = 0.045, lambda_reg = 0.20)`
      ].join('\n');
    }

    if (tabId === 'gym') {
      const g = state.gym;
      const def = clamp((g.peak - 0.36) / 0.64, 0, 1);
      const vasc = clamp((g.peak - 0.56) / 0.44, 0, 1);
      return [
        `// Continuous 3D Physique & g2: Wire Encoder`,
        `Morph Targets : chest=${g.upper.toFixed(2)} | back=${g.back.toFixed(2)} | legs=${g.lower.toFixed(2)}`,
        `Peak Shader   : def_v = S(${g.peak.toFixed(2)}, 0.36) = ${def.toFixed(3)} | vasc_v = ${vasc.toFixed(3)}`,
        `Face Deltas   : jaw=${g.jaw}% | cheek=${g.cheek}% | chin=${g.chin}%`,
        `Proven SBD    : ${context.sbd} kg (${context.relBw}x BW) -> Rank #${context.chosenRank.id} (${context.chosenRank.name})`,
        `Wire Token    : g2:v2_36B_header + 44B_muscle + 30B_face = 110 bytes max`
      ].join('\n');
    }

    if (tabId === 'run') {
      const r = state.run;
      return [
        `// Geospatial Privacy & CR Ghost Telemetry`,
        `Privacy Trim  : ${r.trim ? 'ACTIVE (B_start, B_end ~ U[200,400]m + loop check)' : 'OFF (Raw endpoints exposed!)'}`,
        `DP Simplifier : ${r.dp ? 'ACTIVE (epsilon = 2.5m, 1e5 Google Polyline)' : 'OFF (Dense 1 Hz stream)'}`,
        `Payload Size  : ${context.ptsCount} vertices -> ${context.kbVal}`,
        `Off-Route Gate: dev = +${context.devMeters}m (Threshold > 35.0m for >= 10s => ${context.isDetourWindow ? 'PAUSED' : 'TRACKING'})`
      ].join('\n');
    }

    if (tabId === 'community') {
      return [
        `// Zero-Trust RLS & Peer Jury Consensus State`,
        `Friend Gate   : state='${state.community.friendState}' -> visible_handle = '${
          state.community.friendState === 'friends' ? 'Bob "IronOx"' : 'Anonymous Lifter'
        }'`,
        `Jury Tally    : approvals=${context.approvals}, rejections=${context.rejections}, ratio=${(context.ratio * 100).toFixed(1)}% -> ${context.status}`,
        `percentile_cont(0.5): cns=${context.cnsMed.toFixed(2)} | axial=${context.axialMed.toFixed(2)} | scalar=${context.scalarMed.toFixed(2)}`,
        `Trigger Guard : app.jury_rpc='on' AND current_user == proowner`
      ].join('\n');
    }

    return [
      `// Stage-1 AI Coach Compiler & AES-256-GCM Vault`,
      `Demographics  : ${state.vault.includeDemo ? 'OPTED-IN' : 'REDACTED (default false)'}`,
      `Prompt Size   : ~${context.tokens} tokens (ceil(chars / 4))`,
      `Export Mode   : ${context.mode === 'encrypted' ? 'AES-256-GCM (PBKDF2-SHA256 x 310,000)' : 'Portable Plaintext (secrets stripped)'}`
    ].join('\n');
  }

  function renderInspector(liveContext) {
    const tabMeta = TABS.find((t) => t.id === state.activeTab) || TABS[0];
    const hsNum = state.activeHotspot;
    const hsMeta = tabMeta.hotspots[hsNum] || tabMeta.hotspots[1];

    // Stepper & phone header
    dom.tourBadge.textContent = `Step ${tabMeta.step} / 6`;
    dom.tourTitle.textContent = tabMeta.stepTitle;
    dom.tourFill.setAttribute('width', String((tabMeta.step / 6) * 180));
    dom.islandTele.textContent = tabMeta.island;
    dom.phoneKicker.textContent = tabMeta.kicker;
    dom.phoneHeading.textContent = tabMeta.heading;

    // Nav tabs & active screen
    dom.navTabs.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.navTab === tabMeta.id);
    });
    dom.screens.forEach((scr) => {
      scr.classList.toggle('is-active', scr.dataset.tab === tabMeta.id);
    });

    // Inspector header & hotspot body
    dom.inspModulePill.textContent = tabMeta.modulePill;
    dom.inspArchTag.textContent = tabMeta.archTag;
    dom.inspTitle.textContent = tabMeta.title;
    dom.inspThesis.textContent = tabMeta.thesis;
    dom.inspHsBadge.textContent = String(hsNum);
    dom.inspHsTitle.textContent = hsMeta.title;
    dom.inspHsBody.textContent = hsMeta.body;

    dom.inspHsPills.forEach((pill) => {
      pill.classList.toggle('is-selected', Number(pill.dataset.inspHs) === hsNum);
    });

    dom.hotspotBtns.forEach((btn) => {
      const match = btn.dataset.tab === tabMeta.id && Number(btn.dataset.hotspot) === hsNum;
      btn.classList.toggle('is-selected', match);
    });

    dom.inspFormula.textContent = buildFormulaReadout(tabMeta.id, liveContext);

    // Callouts
    dom.inspCallouts.replaceChildren();
    tabMeta.callouts.forEach((c) => {
      const card = document.createElement('div');
      card.className = 'callout-card';
      const h4 = document.createElement('h4');
      h4.className = 'callout-title';
      h4.textContent = c.title;
      const p = document.createElement('p');
      p.className = 'callout-text';
      p.textContent = c.text;
      card.append(h4, p);
      dom.inspCallouts.appendChild(card);
    });

    // Sources
    dom.inspSources.replaceChildren();
    tabMeta.sources.forEach((src) => {
      const chip = document.createElement('span');
      chip.className = 'source-chip';
      chip.textContent = src;
      dom.inspSources.appendChild(chip);
    });
  }

  function updateAll() {
    const workoutCtx = renderWorkout();
    const fatigueCtx = renderFatigue();
    const gymCtx = renderGym();
    const runCtx = renderRun();
    const communityCtx = renderCommunity();
    const vaultCtx = renderVault();

    const contextMap = {
      workout: workoutCtx,
      fatigue: fatigueCtx,
      gym: gymCtx,
      run: runCtx,
      community: communityCtx,
      vault: vaultCtx
    };

    renderInspector(contextMap[state.activeTab]);
  }

  function switchTab(tabId, hotspotNum) {
    if (TABS.some((t) => t.id === tabId)) {
      state.activeTab = tabId;
      state.activeHotspot = hotspotNum || 1;
      dom.phoneViewport.scrollTop = 0;
      updateAll();
    }
  }

  function resetCurrentTab() {
    if (state.activeTab === 'workout') {
      initWorkoutState('normal');
    } else if (state.activeTab === 'fatigue') {
      state.fatigue = { preset: 'sbd', hours: 12, sets: 6, selectedMuscle: 'chest' };
      $('#fat-hours-slider').value = '12';
      $('#fat-vol-slider').value = '6';
    } else if (state.activeTab === 'gym') {
      state.gym = { mode: 'body', upper: 0.72, back: 0.68, lower: 0.75, peak: 0.80, jaw: 35, cheek: 40, chin: 25 };
      $('#gym-upper-slider').value = '72';
      $('#gym-back-slider').value = '68';
      $('#gym-lower-slider').value = '75';
      $('#gym-peak-slider').value = '80';
      $('#gym-jaw-slider').value = '35';
      $('#gym-cheek-slider').value = '40';
      $('#gym-chin-slider').value = '25';
    } else if (state.activeTab === 'run') {
      state.run = { trim: true, dp: true, detour: false, scrubPct: 55 };
      $('#run-trim-toggle').checked = true;
      $('#run-dp-toggle').checked = true;
      $('#run-detour-toggle').checked = false;
      $('#run-scrub-slider').value = '55';
    } else if (state.activeTab === 'community') {
      state.community.friendState = 'stranger';
      state.community.voters.forEach((v) => {
        if (!v.locked) v.vote = 'none';
      });
      state.community.auditKind = 'neutral';
      state.community.auditMsg =
        'Tap any peer vote or attacker exploit vector above to inspect live PostgreSQL trigger & RLS enforcement.';
    } else if (state.activeTab === 'vault') {
      state.vault = {
        includePlan: true,
        includeFatigue: true,
        includeDemo: false,
        mode: 'encrypted',
        passphrase: 'correct-horse-iron-plate',
        lastCipherEnvelope: null
      };
      $('#ai-tog-plan').checked = true;
      $('#ai-tog-fatigue').checked = true;
      $('#ai-tog-demo').checked = false;
      $('#vault-passphrase').value = 'correct-horse-iron-plate';
    }
    updateAll();
  }

  /* ==========================================================================
     12. EVENT BINDINGS
     ========================================================================== */

  function bindEvents() {
    // Guided Tour Stepper
    dom.tourPrev.addEventListener('click', () => {
      const idx = TABS.findIndex((t) => t.id === state.activeTab);
      const prevIdx = (idx - 1 + TABS.length) % TABS.length;
      switchTab(TABS[prevIdx].id, 1);
    });

    dom.tourNext.addEventListener('click', () => {
      const idx = TABS.findIndex((t) => t.id === state.activeTab);
      const nextIdx = (idx + 1) % TABS.length;
      switchTab(TABS[nextIdx].id, 1);
    });

    // Bottom phone nav
    dom.navTabs.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.navTab, 1));
    });

    // Phone Reset
    dom.phoneReset.addEventListener('click', resetCurrentTab);

    // Hotspot buttons inside phone & right inspector
    dom.hotspotBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.dataset.tab, Number(btn.dataset.hotspot));
      });
    });

    dom.inspHsPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.activeHotspot = Number(pill.dataset.inspHs);
        updateAll();
      });
    });

    // Tab 1: Workout controls
    $$('.chip-btn[data-wo-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        initWorkoutState(btn.dataset.woPreset);
        updateAll();
      });
    });

    $$('.rest-pill[data-rest-sec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.workout.restSec = Number(btn.dataset.restSec);
        updateAll();
      });
    });

    // Tab 2: Fatigue controls
    $$('.chip-btn[data-fat-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.fatigue.preset = btn.dataset.fatPreset;
        updateAll();
      });
    });

    $$('#anatomy-svg .muscle-region').forEach((path) => {
      path.addEventListener('click', () => {
        state.fatigue.selectedMuscle = path.dataset.muscle;
        updateAll();
      });
    });

    $('#fat-hours-slider').addEventListener('input', (e) => {
      state.fatigue.hours = Number(e.target.value);
      updateAll();
    });

    $('#fat-vol-slider').addEventListener('input', (e) => {
      state.fatigue.sets = Number(e.target.value);
      updateAll();
    });

    // Tab 3: My Gym controls
    $$('.chip-btn[data-gym-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.gym.mode = btn.dataset.gymMode;
        updateAll();
      });
    });

    $('#gym-upper-slider').addEventListener('input', (e) => {
      state.gym.upper = Number(e.target.value) / 100;
      updateAll();
    });
    $('#gym-back-slider').addEventListener('input', (e) => {
      state.gym.back = Number(e.target.value) / 100;
      updateAll();
    });
    $('#gym-lower-slider').addEventListener('input', (e) => {
      state.gym.lower = Number(e.target.value) / 100;
      updateAll();
    });
    $('#gym-peak-slider').addEventListener('input', (e) => {
      state.gym.peak = Number(e.target.value) / 100;
      updateAll();
    });
    $('#gym-jaw-slider').addEventListener('input', (e) => {
      state.gym.jaw = Number(e.target.value);
      updateAll();
    });
    $('#gym-cheek-slider').addEventListener('input', (e) => {
      state.gym.cheek = Number(e.target.value);
      updateAll();
    });
    $('#gym-chin-slider').addEventListener('input', (e) => {
      state.gym.chin = Number(e.target.value);
      updateAll();
    });

    // Tab 4: GPS Run controls
    $('#run-trim-toggle').addEventListener('change', (e) => {
      state.run.trim = e.target.checked;
      updateAll();
    });
    $('#run-dp-toggle').addEventListener('change', (e) => {
      state.run.dp = e.target.checked;
      updateAll();
    });
    $('#run-detour-toggle').addEventListener('change', (e) => {
      state.run.detour = e.target.checked;
      updateAll();
    });
    $('#run-scrub-slider').addEventListener('input', (e) => {
      state.run.scrubPct = Number(e.target.value);
      updateAll();
    });

    // Tab 5: Community controls
    $('#comm-friend-btn').addEventListener('click', () => {
      const c = state.community;
      if (c.friendState === 'stranger') {
        c.friendState = 'pending';
        c.auditKind = 'ok';
        c.auditMsg =
          'INSERT friend_requests(status="pending") accepted: is_pubkey_owner(sender) verified; profile remains masked until receiver accepts.';
      } else if (c.friendState === 'pending') {
        c.friendState = 'friends';
        c.auditKind = 'ok';
        c.auditMsg =
          'UPDATE friend_requests SET status="accepted" by receiver_pubkey ONLY: bilateral RLS now unmasks Bob\'s profile & bench stats.';
      } else {
        c.friendState = 'stranger';
        c.auditKind = 'neutral';
        c.auditMsg = 'DELETE friend_requests (removeFriendship): mutual read access revoked immediately.';
      }
      updateAll();
    });

    $$('.tamper-btn[data-tamper]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.tamper;
        const c = state.community;
        c.auditKind = 'rejected';
        if (mode === 'direct_sql') {
          c.auditMsg =
            'BLOCKED [42501]: guard_community_exercise_update() rejected direct UPDATE status="certified" — current_setting("app.jury_rpc", true) != "on".';
        } else if (mode === 'self_vote') {
          c.auditMsg =
            'BLOCKED [P0001]: cast_exercise_jury_vote() rejected vote — author pubkey matches submitted_by (self-calibration prohibited).';
        } else {
          c.auditMsg =
            'BLOCKED [RLS]: SELECT * FROM profiles WHERE pubkey="9f4b…c82e" returned 0 rows — private.can_read_profile() requires mutual accepted friendship.';
        }
        updateAll();
      });
    });

    // Tab 6: AI & Vault controls
    $('#ai-tog-plan').addEventListener('change', (e) => {
      state.vault.includePlan = e.target.checked;
      updateAll();
    });
    $('#ai-tog-fatigue').addEventListener('change', (e) => {
      state.vault.includeFatigue = e.target.checked;
      updateAll();
    });
    $('#ai-tog-demo').addEventListener('change', (e) => {
      state.vault.includeDemo = e.target.checked;
      updateAll();
    });

    $$('.chip-btn[data-vault-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.vault.mode = btn.dataset.vaultMode;
        updateAll();
      });
    });

    $('#vault-passphrase').addEventListener('input', (e) => {
      state.vault.passphrase = e.target.value;
    });

    $('#vault-encrypt-btn').addEventListener('click', () => {
      encryptLiveEnvelope($('#vault-passphrase').value);
    });
  }

  /* ==========================================================================
     13. BOOTSTRAP
     ========================================================================== */

  function boot() {
    initWorkoutState('normal');
    bindEvents();
    updateAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
