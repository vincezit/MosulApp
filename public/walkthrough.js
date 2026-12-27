/**
 * MosulApp (StrengthOpti) — Live Architecture Walkthrough Controller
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
      shortName: 'Coupled RPE',
      stepTitle: 'Home & Coupled RPE Autoregulation',
      archTag: 'C¹ BIJECTIVE SOLVER + O(1) ROLLING STATE',
      view: 'dashboard',
      thesis:
        'Every logged set recalibrates fresh-equivalent 1eRM weighted by sports-science RIR confidence, while decoupling Set-1 slope learning (K) from intra-session fatigue sensitivity (η) in O(1) rolling state.',
      tryLive:
        'In Bench Press Set 1 on the left, enter 120 kg × 1 rep @ RPE 8 and tap Done — watch Set 2 recalculate down to ~105.0 kg live!',
      diagram: [
        '                     Workout Session Data',
        '                              │',
        '           ┌──────────────────┴──────────────────┐',
        '           │                                     │',
        '           ▼                                     ▼',
        '   Set 1 (Fatigue = 0)                   Sets 2+ (Fatigue > 0)',
        '   • Invert I(e, K) -> K_obs             • Fresh load L_fresh from Set 1',
        '   • Update K_pers ∈ [22, 55]            • Update η ∈ [0.005, 0.050]',
        '           │                                     │',
        '           └──────────────────┬──────────────────┘',
        '                              ▼',
        '             Persisted in mheStates[liftKey] (O(1))',
        '         • Downward Δ <= 0.5 -> direct ground to implied1eRM',
        '         • Monotonic guardrail -> Load_{i+1} <= Load_i^eff'
      ].join('\n'),
      mathTitle: 'C¹ Intensity Curve, RPE Confidence & Worked Bench Trace',
      equations: [
        'effectiveReps = reps + (10 - RPE) = reps + RIR',
        '',
        'I(e, K) = 1 - (e - 1) / K                       for e <= 12  (Brzycki)',
        '        = I_12 * exp(-(e - 12) / tau)           for e > 12   (tau = max(6, K * I_12))',
        '',
        'C_RPE(RPE) = max(0.25, 1.0 - 0.10 * RIR - 0.015 * RIR^2)'
      ].join('\n'),
      traceTitle: 'Worked Numerical Trace — Bench Press (Demo Seed: E_prior = 139.8 kg, K = 34)',
      trace: [
        'Set 1 Logged : 120.0 kg × 1 rep @ RPE 8.0   (RIR = 2.0, effectiveReps e = 3)',
        'Intensity    : I(3, 34) = 1 - (3 - 1)/34 = 32/34 ≈ 0.9412',
        'Implied 1eRM : 120.0 / 0.9412 = 127.5 kg    (Δ = 127.5 - 139.8 = -12.3 kg)',
        'Signal Weight: C_RPE(8.0) = 0.74 (74%), W_reps(1 rep) = 0.80 => W_obs = 0.592',
        'Grounding    : Downward adaptation snaps runningSession1RM -> 127.5 kg',
        'Set 2 Target : 5 reps @ RPE 9.0 (e = 6) => I(6, 34) = 29/34 ≈ 0.8529',
        'Fresh Load   : 127.5 * 0.8529 = 108.7 kg  --[× 0.96 acute discount]--> 105.0 kg'
      ].join('\n'),
      tableHeaders: ['RPE', 'RIR', 'C_RPE Confidence', 'Engine Role'],
      tableRows: [
        ['10.0', '0.0', '100% (1.00)', 'Direct empirical failure boundary; max Bayesian weight'],
        ['9.0', '1.0', '89% (0.89)', 'Sharp working-set signal (±0.4 RIR)'],
        ['8.0', '2.0', '74% (0.74)', 'Primary working-set benchmark (~98% 1eRM signal accuracy)'],
        ['7.0', '3.0', '57% (0.57)', 'Working-set floor for K learning'],
        ['<= 5.0', '>= 5.0', '25% (0.25)', 'Submaximal warmup / exploratory noise floor']
      ],
      points: [
        {
          title: 'Bijective C¹ Splice',
          body: 'Brzycki for e <= 12 splices into slope-matched exponential decay for e > 12, preventing hyperbolic Epley blowups.'
        },
        {
          title: 'Direct Downregulation',
          body: 'Underperforming Set 1 grounds runningSession1RM immediately instead of forcing unattainable weights on Sets 2–4.'
        },
        {
          title: 'Perfect Match Preservation',
          body: 'Hitting prescribed fatigued targets preserves intentE1RM without penalizing the lifter for accumulated set fatigue.'
        },
        {
          title: 'Monotonic Set Ceilings',
          body: 'Resolved working-set state prevents higher prescribed loads or reps on later sets under equal or lower target RPE.'
        }
      ],
      sources: [
        'src/utils/helpers.js',
        'src/components/ExerciseCard.jsx',
        'src/utils/demoSeed.js'
      ]
    },
    {
      step: 2,
      shortName: '7-Pool Fatigue',
      stepTitle: '7-Pool Biological Fatigue & Stats',
      archTag: 'ACIDOSIS SEMIGROUP + TIME-CONSISTENT REPLAY',
      view: 'analytics',
      thesis:
        'Seven physiological reserve compartments evolve via an analytical acidosis-modulated semigroup integral across exact inter-set timestamps, eliminating Euler step drift across arbitrary rest intervals.',
      tryLive:
        'Inspect the Analytics (Stats) tab on the left — review readiness gauges, 21-muscle recovery distribution, and post-Deadlift 42h fatigue curves.',
      diagram: [
        '  Completed Set (W_kg, reps, RPE, restSec)',
        '         │',
        '         ├──► Peripheral (21 muscles):',
        '         │      ├── Excitability   (τ = 13 s)    ──┐',
        '         │      ├── PCr Stores     (τ = 44–76 s) ──┼─► Acidosis slows PCr &',
        '         │      ├── Metabolic H+   (τ = 465 s)   ──┘   excitability clearance',
        '         │      └── Structural     (τ = 17.3 h)      via analytical dt_eff',
        '         │',
        '         └──► Systemic Pools:',
        '                ├── CNS Acute      (τ = 445 s)',
        '                ├── CNS Chronic    (τ = 12.65 h)',
        '                └── Spinal Axial   (τ = 26.2 h, scales ~(W_kg/100)^0.62)'
      ].join('\n'),
      mathTitle: 'Acidosis-Modulated Semigroup & Prime-Mover Bottleneck',
      equations: [
        'dt_eff = dt + tau_meta * ln((1 + k * exp(-dt / tau_meta)) / (1 + k))',
        '',
        'Deficit_eff = 0.62 * WeightedMean(muscleDeficits) + 0.38 * MaxPrimeDeficit',
        'D_i = max(0.55, 1.0 - penalty(Deficit_eff, CNS, Axial))   // Pre-set capacity [0.55, 1.0]'
      ].join('\n'),
      traceTitle: 'Demo Seed State — 42 Hours Post-Deadlift Replay',
      trace: [
        'Demo Event   : 3 × 4 Deadlift @ 185–190 kg logged 48h/42h prior',
        'Fast Pools   : Excitability (13s), PCr (44–76s), Metabolic (465s) -> ~100% cleared',
        'CNS Chronic  : exp(-42h / 12.65h) = 3.6% residual deficit',
        'Structural   : exp(-42h / 17.31h) = 8.8% residual microtrauma/glycogen deficit',
        'Spinal Axial : exp(-42h / 26.20h) = 20.1% residual paraspinal load (slowest pool)'
      ].join('\n'),
      tableHeaders: ['Compartment', 'Scope', 'Time Constant (τ)', 'Physiological Mechanism'],
      tableRows: [
        ['Excitability', 'Per-muscle', '13.0 s', 'Sarcolemmal Na+/K+ membrane excitability transient'],
        ['PCr Stores', 'Per-muscle', '44 s (low) / 76 s (up)', 'Phosphocreatine resynthesis slowed by intracellular H+'],
        ['Metabolic H+', 'Per-muscle', '465 s (~7.8 min)', 'Glycolytic acidosis & Pi accumulation'],
        ['Structural', 'Per-muscle', '62,316 s (17.3 h)', 'Glycogen depletion & myofibrillar EIMD remodeling'],
        ['CNS Acute', 'Systemic', '445 s (~7.4 min)', 'Motor-unit firing & acute arousal transient'],
        ['CNS Chronic', 'Systemic', '45,540 s (12.65 h)', 'Autonomic & central drive recovery'],
        ['Spinal Axial', 'Systemic', '94,320 s (26.2 h)', 'Paraspinal & disc compression tolerance']
      ],
      points: [
        {
          title: 'Zero-Drift Replay',
          body: 'Analytical semigroup advancement produces identical pool states whether advanced in 10s ticks or one 42h jump.'
        },
        {
          title: '62% / 38% Bottleneck',
          body: 'Blends footprint-weighted mean deficit with worst prime-mover deficit so fresh stabilizers never mask an exhausted agonist.'
        },
        {
          title: 'Anti-Double-Discounting',
          body: 'Observed set 1eRM divides out pre-set discount D_i before feeding Bayesian 1eRM calibration.'
        },
        {
          title: 'MHE Long-Term Ceiling',
          body: 'Levenberg–Marquardt regression anchors progression toward IPF demographic priors across a 15-session horizon.'
        }
      ],
      sources: [
        'src/utils/fatigue/biologicalBudgets.js',
        'src/utils/timeConsistentReplay.js',
        'src/utils/mhe/mheProgression.js'
      ]
    },
    {
      step: 3,
      shortName: '3D Physique',
      stepTitle: 'Continuous 3D Physique & My Gym',
      archTag: 'GLTF MORPHS + PEAK SHADER + DRACO',
      view: 'gym',
      thesis:
        'Proven logged maxes and 21-muscle hypertrophy scores drive continuous glTF body morphs, Peak screen-derivative fibre shaders, 14 facial morph sliders, and shared Draco WASM decoding.',
      tryLive:
        'Orbit the 3D Gym on the left! Drag to rotate, inspect the loaded barbell and rack plates (driven strictly by proven logged maxes), and inspect your champion.',
      diagram: [
        '  Proven Logs (completed !== false) & 21-Muscle Volume Landmarks',
        '         │',
        '         ├──► 21-Muscle Hypertrophy Vector ──► Continuous glTF Morph Targets',
        '         │                                   + Peak Surface Shader (dFdx/dFdy)',
        '         │',
        '         ├──► Head Builder (head_base.glb) ──► 14 glTF Facial Morph Sliders',
        '         │                                   + 28-Control Fine Tuning',
        '         │',
        '         ├──► Shared Singleton DRACOLoader ──► Worker Pool WASM Decompression',
        '         │',
        '         └──► Verified SBD Maxes ────────────► Procedural Barbell & Rack Plates'
      ].join('\n'),
      mathTitle: 'Peak Fibre Shader & Proven-Max Rack Invariant',
      equations: [
        'striationLift = smoothstep(0.36, 0.90, muscleScore)     // Screen-space dFdx/dFdy normals',
        'vascularSheen = smoothstep(0.56, 0.95, muscleScore) * cond^2',
        '',
        'rackLoad(lift) = max(weight in logs where set.completed !== false)   // Never projected 1eRM'
      ].join('\n'),
      traceTitle: 'Demo Champion 3D Hardware & Avatar State',
      trace: [
        'Verified Bench : 115.0 kg × 5 logged -> Procedural Bench plates reflect proven load',
        'Verified Squat : 150.0 kg × 5 logged -> Squat rack plates calibrated from history',
        'Verified Pull  : 190.0 kg × 4 logged -> Deadlift station loaded from proven sets',
        'Wire Sync      : Full body + 14 head morphs + 21 muscle scores pack into ~110-byte g2: token'
      ].join('\n'),
      tableHeaders: ['Pipeline Stage', 'Implementation', 'Engineering Constraint'],
      tableRows: [
        ['Body Mesh', 'Continuous glTF morph targets + WeakMap sparse CSR', 'Frees dense GPU morphTextures to fit mobile VRAM'],
        ['Peak Surface', 'onBeforeCompile fragment normal injection', 'Computes tangent-to-view fibre striations via dFdx/dFdy'],
        ['Head & Face', 'head_base.glb with 14 glTF morph sliders', 'Unified male/female anchor offsets + shared hair materials'],
        ['Mesh Decode', 'getSharedDracoLoader() singleton WASM pool', 'Prevents duplicate WASM worker instantiation per visitor'],
        ['Gym Equipment', 'Procedural iron/knurling/plate generator', 'Strict proven-max invariant (never displays unlogged 1eRM)']
      ],
      points: [
        {
          title: 'Sparse CSR Compaction',
          body: 'Only non-zero morph vertices stay resident in WeakMap CSR buffers so multi-avatar gyms stay smooth on mobile.'
        },
        {
          title: 'Peak Muscle Fibres',
          body: 'Conditioning and per-muscle scores modulate surface striation lift and subcutaneous vascular sheen in real time.'
        },
        {
          title: 'Shared Draco Pool',
          body: 'Body, head, and gym visitor loaders share one DRACOLoader instance to avoid spawning redundant WASM workers.'
        },
        {
          title: 'Proven-Max Rack Rule',
          body: 'Barbells and dumbbells reflect verified logged sets only — unattempted 1eRM projections never inflate gym hardware.'
        }
      ],
      sources: [
        'src/avatar/championBody.js',
        'src/avatar/peakSurface.js',
        'src/avatar/headBuilderLoader.js',
        'src/avatar/sharedDracoLoader.js'
      ]
    },
    {
      step: 4,
      shortName: 'Program Engine',
      stepTitle: 'Hybrid Periodization & Program Engine',
      archTag: 'CYCLIC SCHEDULER + TAPER + SCHEMA GUARD',
      view: 'program',
      thesis:
        'A deterministic cyclic scheduler combines strength and endurance blocks, applies event-countdown volume tapering within 14 days of a peak date, and sanitizes imported JSON programs against strict schemas.',
      tryLive:
        'Browse the Program tab on the left — inspect the 4-day Hybrid Upper/Lower/Run/Deadlift split, edit target sets/reps/RPE, or explore bundled plans.',
      diagram: [
        '  Program JSON (Bundled / User / AI Coach Import)',
        '         │',
        '         ▼',
        '  validateAndParseProgramJson()',
        '  • Strip __proto__ / constructor / prototype keys',
        '  • Filter non-training placeholders (type === "rest" | "skip")',
        '  • Normalize sets, reps, RPE, restSec, run targets',
        '         │',
        '         ▼',
        '  Cyclic Day Resolver (dayIndex = ((currentDay - 1) % N) + 1)',
        '         │',
        '         ├── daysOut > 14 (or unset) ──► Full Prescribed Volume',
        '         └── 0 <= daysOut <= 14      ──► applyTaper(dayData, daysOut, peakType)'
      ].join('\n'),
      mathTitle: 'Event-Countdown Taper & Cyclic Resolution',
      equations: [
        'activeDayKey = cycleKeys[(currentDay - 1) % cycleKeys.length]',
        '',
        'Strength Taper (daysOut <= 14):',
        '  8..14d out : Core lifts -> 70% sets | Accessories -> 50% sets',
        '  4..7d  out : Core lifts -> 50% sets, 60% reps | Accessories -> removed (null)',
        '  2..3d  out : Core lifts -> 2 sets × 3 reps @ RPE 6 primer',
        '  0..1d  out : Full rest before meet day'
      ].join('\n'),
      traceTitle: 'Demo Program Cycle — Current Day 9 Resolution',
      trace: [
        'Cycle Length : 4 active days (Day 1 Upper, Day 2 Lower, Day 3 Tempo Run, Day 4 Pull Peak)',
        'Current Day  : currentDay = 9 => ((9 - 1) % 4) + 1 = Day 1 ("Upper Power & Hypertrophy")',
        'Today First  : Bench Press — 4 sets × 5 reps @ RPE 8.0, 180s rest',
        'Validation   : Rest-day placeholders stripped so phantom sets never render in ExerciseCard'
      ].join('\n'),
      tableHeaders: ['Taper Window', 'Core Lifts (S/B/D)', 'Accessories', 'Endurance Runs'],
      tableRows: [
        ['> 14 days out', '100% volume & intensity', '100% volume', '100% prescribed distance'],
        ['8–14 days out', '70% sets (intensity kept)', '50% sets', '80% distance'],
        ['4–7 days out', '50% sets, 60% reps', 'Removed', '60% distance'],
        ['2–3 days out', '2 × 3 @ RPE 6 primer', 'Removed', '30% shakeout'],
        ['0–1 days out', 'Rest (meet readiness)', 'Removed', 'Rest / strides']
      ],
      points: [
        {
          title: 'Hybrid Strength + Run',
          body: 'Strength days track sets/reps/RPE/rest while endurance days prescribe distance and target pace in one unified cycle.'
        },
        {
          title: 'Intensity-Preserving Taper',
          body: 'Drops accessory fatigue first and trims core volume while keeping primer neural touch sharp into meet week.'
        },
        {
          title: 'Prototype-Safe JSON Guard',
          body: 'Imported or AI-generated JSON programs strip dangerous keys and clamp set/rep bounds before entering local state.'
        },
        {
          title: 'Canonical Lift Identity',
          body: 'getLiftKey() separates variants (e.g., Cable Fly vs Pec Deck vs Rear Delt Fly) so logs never cross-contaminate.'
        }
      ],
      sources: [
        'src/utils/programLoader.js',
        'src/utils/aiCoachExport.js',
        'src/utils/helpers.js',
        'src/components/ProgramView.jsx'
      ]
    },
    {
      step: 5,
      shortName: 'Zero-Trust & Jury',
      stepTitle: 'Zero-Trust P2P Social, RLS & 3-Peer Median Jury',
      archTag: 'POSTGRESQL RLS + SHA-256 + JURY CONSENSUS',
      view: 'community',
      thesis:
        'Anonymous pubkey identities bind via salted SHA-256 claim secrets in a revoked private schema, masking strangers via SECURITY DEFINER RPCs and resisting calibration inflation with a 3-peer median jury.',
      tryLive:
        'Open the Social tab on the left — explore the Rival & League divisions, leaderboard isolation, and community features (cloud sync stays opt-in in demo mode).',
      diagram: [
        '  Client (auth.uid() + user_metadata.claim_secret)',
        '         │',
        '         ▼  RPC / RLS Gate: is_pubkey_owner()',
        '  private.profile_credentials (REVOKE ALL from anon, authenticated)',
        '  └─► SHA-256(claim_secret || ":" || pubkey) matches even if auth.uid rotates',
        '',
        '  Discovery & Clans ──► Strangers masked ("Anonymous Lifter")',
        '                    ──► Bilateral friend acceptance unmasks profile',
        '                    ──► Same-gym clan RLS + server anti-DoS quotas',
        '',
        '  3-Peer Exercise Jury (SECURITY DEFINER + SET LOCAL app.jury_rpc="on")',
        '  Peer 1, Peer 2, Peer 3 votes ──► percentile_cont(0.5) ──► Approved Parameter Median'
      ].join('\n'),
      mathTitle: 'Salted Claim-Secret Verification & Outlier-Proof Median Consensus',
      equations: [
        'credential_digest = encode(digest(claim_secret || ":" || lower(trim(pubkey)), "sha256"), "hex")',
        '',
        'Direct SQL UPDATE on community_exercises -> REJECTED unless:',
        '  current_setting("app.jury_rpc", true) = "on"  AND  current_user = rpc_definer_owner',
        '',
        'Jury Parameter Consensus = percentile_cont(0.5) WITHIN GROUP (ORDER BY peer_vote)'
      ].join('\n'),
      traceTitle: 'Attack-Surface Mitigations Verified in Harden Script',
      trace: [
        'Credential Leak   : Legacy md5 hashes migrated & claim_secret_hash nulled on public.profiles',
        'UUID Rotation     : Re-attaching a new anon auth.uid re-verifies via private.profile_credentials',
        'Deadlock-Free Graph: lock_social_profiles acquires FOR KEY SHARE locks in lexicographical order',
        'Troll Calibration : 3-peer votes [0.30, 0.35, 9.99] -> percentile_cont(0.5) resolves to 0.35'
      ].join('\n'),
      tableHeaders: ['Security Layer', 'Mechanism', 'Threat Mitigated'],
      tableRows: [
        ['Identity Auth', 'SHA-256(secret || ":" || pubkey) in private schema', 'Prevents public table scraping of credential hashes'],
        ['Masked Discovery', 'SECURITY DEFINER RPCs + bilateral friendship check', 'Strangers see "Anonymous Lifter"; blocks unsolicited PII leak'],
        ['Gym Clan Isolation', 'Scoped gym_id RLS + membership triggers', 'Prevents cross-gym data snooping and forged joins'],
        ['3-Peer Median Jury', 'GUC app.jury_rpc + percentile_cont(0.5)', 'Blocks direct vote tampering and single-peer inflation'],
        ['Anti-DoS Quotas', 'Server-side per-pubkey rate & row limits', 'Caps route, community exercise, and social spam floods']
      ],
      points: [
        {
          title: 'Private Schema Isolation',
          body: 'REVOKE ALL on private.profile_credentials ensures neither anon nor authenticated roles can SELECT stored digests.'
        },
        {
          title: 'Receiver-Only Acceptance',
          body: 'Database triggers enforce that only the target recipient can transition a friend request from pending to accepted.'
        },
        {
          title: 'GUC-Protected Jury',
          body: 'Privilege-separated SECURITY DEFINER RPCs set app.jury_rpc locally so clients cannot bypass 3-peer consensus.'
        },
        {
          title: 'Opt-In Cloud Sync',
          body: 'Exact age, sex, bodyweight, and raw GPS tracks remain on device; cloud sync activates only after explicit consent.'
        }
      ],
      sources: [
        'scripts/harden_security_prelaunch.sql',
        'src/utils/supabase.js',
        'src/components/Community/RivalCard.jsx'
      ]
    },
    {
      step: 6,
      shortName: 'Storage & Vault',
      stepTitle: 'Local-First Storage, GPS Privacy & AI Coach Vault',
      archTag: 'SQLITE/DEXIE + 200–400M TRIM + AES-256-GCM',
      view: 'settings',
      thesis:
        'All training state persists locally via SQLite/Dexie IndexedDB, GPS exports randomize 200–400m home buffers with ~97% Douglas–Peucker compression, and portable backups seal credentials with PBKDF2 (310k) + AES-256-GCM.',
      tryLive:
        'Check the Settings tab on the left — inspect the AI Coach Redacted Export, JSON/Encrypted Account Transfer backup controls, and GDPR Art. 17 erasure workflow.',
      diagram: [
        '  Local Persistence: Capacitor SQLite (iOS) / Dexie IndexedDB (Web)',
        '         │',
        '         ├──► GPS Privacy Pipeline (before optional route share):',
        '         │      Raw 1Hz GPS ──► Strip Uniform[200m, 400m] start/end buffers',
        '         │                  ──► Loop re-entry scan (drop any pass inside radius)',
        '         │                  ──► Iterative Douglas-Peucker (~97% reduction)',
        '         │                  ──► Post-1e5 quantization check (abort on breach)',
        '         │',
        '         ├──► AI Coach Export: Training overview with demographics OFF by default',
        '         │',
        '         └──► Encrypted Transfer & GDPR Erasure:',
        '                Passphrase ──► PBKDF2-SHA256 (310,000 iter) ──► AES-256-GCM',
        '                Delete Account ──► Confirm cloud wipe first, then wipe local DB'
      ].join('\n'),
      mathTitle: 'Cryptographic Key Derivation & Route Privacy Invariants',
      equations: [
        'KDF    = PBKDF2-SHA256(passphrase, random_salt, iterations = 310000)',
        'Cipher = AES-256-GCM(key = KDF, iv = 96-bit random)   // kdf: "PBKDF2-SHA256-310000"',
        '',
        'Privacy Buffer: B_start, B_end ~ Uniform[200m, 400m] + 1m quantization safety margin',
        'Loop Guard    : Keep only longest continuous stretch strictly outside BOTH buffers'
      ].join('\n'),
      traceTitle: 'GPS Compression & Redacted AI Prompt Telemetry',
      trace: [
        'Raw Track     : 1,240 GPS points @ 1 Hz -> Iterative DP (ε = 2.5m) -> ~38 vertices (~97% smaller)',
        'Polyline Check: Decodes 1e-5 rounded Google Polyline locally; aborts if any chord enters buffer',
        'AI Coach      : Compacts 28-day logs + 1RMs + pools into prompt; age/sex/bw excluded by default',
        'GDPR Art. 17  : Keeps local recovery keys intact if cloud deletion fails so user can safely retry'
      ].join('\n'),
      tableHeaders: ['Subsystem', 'Specification', 'Guarantee'],
      tableRows: [
        ['Local DB', 'SQLite (native) / Dexie IndexedDB (web)', '100% offline workout logging & zero-latency read/write'],
        ['GPS Privacy', '200–400m randomized start/end + loop scan', 'Prevents home address triangulation even on out-and-backs'],
        ['Route Codec', 'Iterative Douglas–Peucker + 1e5 Polyline', '~97% compression; stack-safe on 50,000+ GPS points'],
        ['AI Coach Export', 'Compact token-budgeted overview', 'Redacts exact demographics unless user explicitly opts in'],
        ['Account Vault', 'PBKDF2-SHA256 (310,000 iter) + AES-256-GCM', 'Authenticated encrypted transfer of pubkey & claim_secret']
      ],
      points: [
        {
          title: 'Loop Re-Entry Defense',
          body: 'Scanning interior points against both endpoint buffers stops mid-run passes near home from leaking street intersections.'
        },
        {
          title: 'Stack-Safe Simplification',
          body: 'Explicit stack + Uint8Array retention bitmap compresses 50,000+ point tracks without risking call-stack overflow.'
        },
        {
          title: 'Zero-Credential JSON',
          body: 'Standard Export JSON saves training data only; portable recovery keys require passphrase-derived AES-256-GCM.'
        },
        {
          title: 'Fail-Safe GDPR Erasure',
          body: 'Deletes cloud profile first and retains local keys if cloud confirmation fails, preventing orphaned un-deletable accounts.'
        }
      ],
      sources: [
        'src/utils/backupSecurity.js',
        'src/utils/routeCompression.js',
        'src/components/AICoachSection.jsx',
        'src/components/SettingsView.jsx'
      ]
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
    badges.appendChild(el('span', 'badge-arch', stepObj.archTag));
    header.appendChild(badges);
    header.appendChild(el('h1', 'guide-title', stepObj.stepTitle));
    header.appendChild(el('p', 'guide-thesis', stepObj.thesis));
    frag.appendChild(header);

    // Highlighted Try It Live Box
    const tryBox = el('div', 'try-live-box');
    const tryTop = el('div', 'try-live-top');
    tryTop.appendChild(el('span', 'try-live-tag', 'Try It Live in the App ←'));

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

    // Architecture ASCII Diagram
    const diagBlock = el('section', 'section-block');
    diagBlock.appendChild(el('h2', 'section-label', 'Architecture & Data Flow'));
    diagBlock.appendChild(el('pre', 'ascii-diagram', stepObj.diagram));
    frag.appendChild(diagBlock);

    // Equations & Numerical Trace
    const mathBlock = el('section', 'section-block');
    mathBlock.appendChild(el('h2', 'section-label', stepObj.mathTitle));
    mathBlock.appendChild(el('pre', 'eq-block', stepObj.equations));
    mathBlock.appendChild(el('h2', 'section-label', stepObj.traceTitle));
    mathBlock.appendChild(el('pre', 'trace-block', stepObj.trace));
    frag.appendChild(mathBlock);

    // Specification Table
    const tableBlock = el('section', 'section-block');
    tableBlock.appendChild(el('h2', 'section-label', 'Module Specification'));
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

    // Engineering Highlights
    const pointsBlock = el('section', 'section-block');
    pointsBlock.appendChild(el('h2', 'section-label', 'Key Engineering Invariants'));
    const list = el('ul', 'points-list');
    stepObj.points.forEach((pt) => {
      const li = el('li', 'point-item');
      li.appendChild(el('span', 'point-title', pt.title));
      li.appendChild(el('span', 'point-body', pt.body));
      list.appendChild(li);
    });
    pointsBlock.appendChild(list);
    frag.appendChild(pointsBlock);

    // Source Files Strip
    const srcStrip = el('div', 'sources-strip');
    srcStrip.appendChild(el('span', 'sources-label', 'Verified Sources:'));
    stepObj.sources.forEach((src) => {
      srcStrip.appendChild(el('span', 'source-pill', src));
    });
    frag.appendChild(srcStrip);

    els.guideCard.replaceChildren(frag);
  }

  function updateChrome() {
    const stepObj = STEPS[state.stepIndex];
    const total = STEPS.length;

    els.stepBadge.textContent = 'Step ' + stepObj.step + ' / ' + total;
    els.stepTitle.textContent = stepObj.shortName;
    els.footerHint.textContent = 'Step ' + stepObj.step + ' of ' + total + ' • ' + (VIEW_LABELS[stepObj.view] || stepObj.view);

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
