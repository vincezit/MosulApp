# StrengthOpti: Architecture, Mathematical Models & Engineering Specification

This document specifies the mathematical models, physiological kinetics, 3D rendering pipeline, geospatial privacy algorithms, zero-trust database controls, and local-first storage architecture powering **StrengthOpti**. All equations are presented in both clean monospace text and standard LaTeX math, with worked numerical traces verified directly against the production codebase.

---

## 1. System Overview

StrengthOpti is a **local-first, deterministic hybrid strength & endurance platform** running natively on Android/iOS (Capacitor) and in the browser (React 19 + Vite PWA). Every training solver, biological fatigue model, 3D WebGL morphing pass, GPS filter, and AI context compiler executes **100% on-device** with zero mandatory network dependency. Optional social discovery, leaderboards, community routes, and peer-calibrated exercises cross a **zero-trust Supabase/PostgreSQL boundary** where raw logs, notes, and home coordinates never leave the client.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                 ON-DEVICE LOCAL-FIRST RUNTIME (Capacitor / PWA)              │
│                                                                              │
│  ┌───────────────────────────────────────┐   ┌────────────────────────────┐  │
│  │       Dual Persistence Engine         │   │  Hardware Keystore Queue   │  │
│  │  Native SQLite  <===>  Web Dexie      │   │  CredentialStorage + Lock  │  │
│  │  (5 canonical tables, __proto__ strip)│   │  (Read-back verified)      │  │
│  └───────────────────┬───────────────────┘   └─────────────┬──────────────┘  │
│                      │                                     │                 │
│                      ▼                                     │                 │
│  ┌───────────────────────────────────────┐                 │                 │
│  │   5-Pass Chronological Replay Engine  │                 │                 │
│  │   (14d Bio Pools + 1eRM + CS + XP)    │                 │                 │
│  └──────┬────────────────────────┬───────┘                 │                 │
│         │                        │                         │                 │
│         ▼                        ▼                         │                 │
│  ┌─────────────────────┐  ┌─────────────────────┐          │                 │
│  │ Coupled Autoreg &   │  │ 7-Pool Biological   │          │                 │
│  │ MHE Solver          │◄─┤ Fatigue Engine      │          │                 │
│  │ (Brzycki-Exp + LM)  │  │ (Acidosis Semigroup)│          │                 │
│  └──────┬──────────────┘  └─────────────────────┘          │                 │
│         │                                                  │                 │
│         ├──► Continuous 3D Physique & Gym (CSR Morphs + Peak Fibres + Draco) │
│         ├──► GPS Endurance Engine (2D Kalman + 200-400m Trim + Offline DEM)  │
│         └──► Deterministic AI Coach Compiler (2-Stage Token Prompt + Guard)  │
└────────────────────────────────────────────────────────────┬─────────────────┘
                                                             │ Opt-In Consent
                                                             │ Only (HTTPS/JWT)
                                                             ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│              ZERO-TRUST CLOUD BOUNDARY (Supabase / PostgreSQL + RLS)         │
│                                                                              │
│  ┌─────────────────────────┐  ┌───────────────────────┐  ┌────────────────┐  │
│  │ SHA-256 claim_secret    │  │ Masked Discovery RPCs │  │ 3-Peer Median  │  │
│  │ private.profile_creds   │─►│ search_masked_profiles│  │ Exercise Jury  │  │
│  │ (is_pubkey_owner RLS)   │  │ (FOR KEY SHARE graph) │  │ (pct_cont 0.5) │  │
│  └─────────────────────────┘  └───────────────────────┘  └────────────────┘  │
│  ┌─────────────────────────┐  ┌───────────────────────┐                      │
│  │ Anti-DoS Rate & Byte    │  │ Atomic GDPR Erasure   │                      │
│  │ Quotas (DB Triggers)    │  │ delete_my_cloud_acct  │                      │
│  └─────────────────────────┘  └───────────────────────┘                      │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Personalized Physiological & Solver Parameters

| Parameter | Symbol | Typical Range | Prior / Default | Learning Mechanism |
| :--- | :---: | :---: | :---: | :--- |
| **Rep-Endurance Slope** | $K_{\text{pers}}$ | `20` to `60` | `36` (`33` isolations) | $O(1)$ empirical-Bayes shrinkage over unfatigued Set 1 ($\pm 2.0$ deadband after 6 sessions) |
| **Lift Fatigue Sensitivity** | `liftEta[k]` | `0.65` to `1.55` | `1.00` | Active-set Huber Levenberg–Marquardt fit over Sets 2+, annealed post-update 18 |
| **Work Capacity Scale** | `workCapacity` | `0.65` to `1.60` | `1.00` | Joint Huber-LM optimization over 24-session multi-set rolling buffer |
| **Fast Kinetics Multiplier** | `tauFastMult` | `0.55` to `1.75` | `1.00` | Rest-contrast-gated Huber-LM fit ($\Delta t_{\text{rest}} \ge 45\text{ s}$, $\min t_{\text{rest}} \le 120\text{ s}$) |
| **Long-Term Ceiling** | $S_{\max}$ | `1.1x`–`2.2x` 1RM | IPF Demographic Prior | Dual-pipeline Moving-Horizon LM regression over 15-session FIFO window |
| **RPE Signal Fidelity** | $C_{\text{RPE}}$ | `0.25` to `1.00` | `1.00` @ RPE 10 | Linear-quadratic RIR decay penalized by rep-count SNR $W_{\text{rep}}$ |

---

## 2. Coupled Autoregulation Solver, Blended Intensity Curve and O(1) Decoupled Learning

**Sources:** [`src/utils/helpers.js`](../src/utils/helpers.js), [`src/components/ExerciseCard.jsx`](../src/components/ExerciseCard.jsx), [`src/utils/mhe/mheProgression.js`](../src/utils/mhe/mheProgression.js), [`src/utils/mhe/scalars.js`](../src/utils/mhe/scalars.js)

### 2.1 $C^1$-Smooth Blended Intensity Curve $I(e, K)$ and Exact Inverse

Effective repetitions to concentric failure are defined as `effectiveReps = reps + max(0, 10 - RPE)`. To prevent linear Brzycki from collapsing to zero at high reps while avoiding Epley's hyperbolic rep explosions above 12 reps, [`getBlendedIntensity`](../src/utils/helpers.js#L1224-L1236) splices linear Brzycki ($e \le 12$) into a $C^1$-smooth slope-matched exponential tail ($e > 12$) with $K = \max(20, K_{\text{val}})$ (default `36`, capped at $\min(33, K_{\text{base}})$ for low-CNS/axial isolations):

```
For e <= 1:        I(e, K) = 1.0
For 1 < e <= 12:   I(e, K) = max(0.05, 1 - min(0.95, (e - 1) / K))
For e > 12:        I_12    = max(0.15, 1 - 11 / K)
                   tau     = max(6, K * I_12)
                   I(e, K) = max(0.05, I_12 * exp(-(e - 12) / tau))
```

$$
I(e, K) = \begin{cases}
1.0 & e \le 1 \\[6pt]
\max\!\left(0.05,\; 1 - \min\!\left(0.95,\; \dfrac{e - 1}{K}\right)\right) & 1 < e \le 12 \\[10pt]
\max\!\left(0.05,\; I_{12} \cdot \exp\!\left(-\dfrac{e - 12}{\tau}\right)\right) & e > 12
\end{cases}, \qquad I_{12} = \max\!\left(0.15,\; 1 - \frac{11}{K}\right), \quad \tau = \max(6, K \cdot I_{12})
$$

Its exact algebraic inverse [`getEffectiveRepsFromRatio`](../src/utils/helpers.js#L1241-L1251) maps any load ratio $\rho = w / E_{\text{eff}} \in (0.05, 1.0)$ back to $e$:

$$
I^{-1}(\rho, K) = \begin{cases}
1 + K(1 - \rho) & \rho \ge I_{12} \\[6pt]
12 + \tau \ln\!\left(\dfrac{I_{12}}{\rho}\right) & \rho < I_{12}
\end{cases}
$$

Together with `calculateE1RM`, `calculateLoadFrom1RM`, `calculateRepsFrom1RM`, and `calculateRPEFrom1RM` over effective set capacity $E_{\text{eff},i} = E_{\text{run}} \cdot D_i$ ($D_i \in [0.55, 1.0]$), any locked pair among `(weight, reps, RPE)` solves the third variable bijectively (rounding weight to `2.5 kg` and RPE to `0.5`). When editing only `weight` with both `reps` and `rpe` blank, [`ExerciseCard.jsx`](../src/components/ExerciseCard.jsx) solves `sugReps` around `programTargetRPE` and re-solves `sugRPE` at that integer rep count. Competitive leaderboards strictly use RPE-agnostic Brzycki (`calculateCompetitive1RM`: $w \cdot \frac{36}{37 - r}$) to prevent RIR sandbagging.

### 2.2 Sports-Science RPE Confidence Model ($C_{\text{RPE}}$)

Grounded in RIR accuracy studies (Zourdos et al. 2016; Helms et al. 2016; Hackett et al.), [`calculateRPEConfidence`](../src/utils/helpers.js#L1625-L1660) penalizes distance from failure ($\text{RIR} = \max(0, 10 - \operatorname{clamp}_{[5,10]}(\text{RPE}))$) and downweights submaximal singles and noisy high-rep endurance sets:

```
C_RPE = max(0.25, 1.0 - (0.10 * RIR) - (0.015 * RIR^2))
W_rep = 0.80 if (reps == 1 and RPE < 9.5) else max(0.40, 1.0 - 0.05 * max(0, reps - 6))
W_obs = round4(C_RPE * W_rep)
```

$$
C_{\text{RPE}}(\text{RIR}) = \max\!\big(0.25,\; 1.0 - 0.10 \cdot \text{RIR} - 0.015 \cdot \text{RIR}^2\big), \qquad W_{\text{obs}} = C_{\text{RPE}} \cdot W_{\text{rep}}
$$

| Logged RPE | RIR | $C_{\text{RPE}}$ | Signal Fidelity & Role |
| :---: | :---: | :---: | :--- |
| **10.0** | `0.0` | **1.0000 (100%)** | Concentric failure boundary; maximum confidence |
| **9.5** | `0.5` | **0.9463 (~95%)** | Near-failure top set |
| **9.0** | `1.0` | **0.8850 (~89%)** | Heavy top-set benchmark |
| **8.5** | `1.5` | **0.8163 (~82%)** | High-effort working set |
| **8.0** | `2.0` | **0.7400 (74%)** | **Primary working-set benchmark** (default when RPE omitted) |
| **7.5** | `2.5` | **0.6563 (~66%)** | Moderate working effort |
| **7.0** | `3.0` | **0.5650 (~57%)** | Minimum working-set threshold for $K$ / 1eRM learning |
| **6.0** | `4.0` | **0.3600 (36%)** | Submaximal / speed work |
| **$\le 5.0$** | $\ge 5.0$ | **0.2500 (25%)** | Warm-up / feeler noise floor |

### 2.3 $O(1)$ Decoupled $K / \eta$ Learning & Intra-Session Calibration

To eliminate parameter collinearity and avoid scanning 60-day history arrays per set, the engine splits learning cleanly across intra-session fatigue state and stores $O(1)$ rolling floats in `mheStates[liftKey]`:

```
                       Workout Session Data
                                │
             ┌──────────────────┴──────────────────┐
             │                                     │
   Set 1 (Fatigue = 0, Hard)             Sets 2+ (Fatigue > 0)
             │                                     │
             ▼                                     ▼
   Update K_pers[exercise]               Update liftEta / η
   (Pure Neuromuscular Slope)            (Acute Work-Capacity Decay)
             │                                     │
             └──────────────────┬──────────────────┘
                                │
                                ▼
                  Persisted in mheStates[liftKey]
                  & biologicalParams (O(1) state)
```

- **Exact Implied-$K$ Inversion (`solveImpliedKFromObservation`):** Samples Set 1 only ($r \ge 3$, $\text{RPE} \ge 7.0$, $e \in [4.5, 16.0]$, $\rho \in (0.50, 0.93)$) after dividing out pre-set discount $D_1$. For $e \le 12$, $K_{\text{implied}} = (e - 1)/(1 - \rho)$; for $e > 12$, 14-step bisection solves $I(e, K) = \rho$ over $K \in [20, 60]$. After 6 calibrated sessions (`updateRollingK`), $K_{\text{pers}}$ shrinks with $0.80 K_{\text{implied}} + 0.20 K_{\text{default}}$, enters a **$\pm 2.0$ plate-quantization deadband**, and updates with annealed gain:

$$
\gamma = \begin{cases}
\operatorname{clamp}_{[0.06,\, 0.32]}\!\left(\dfrac{W_{\text{obs}}}{N_{\text{prev}} + 2.5}\right) & N_{\text{prev}} < 6 \\[8pt]
\operatorname{clamp}_{[0.008,\, 0.03]}\!\left(\dfrac{0.25\,W_{\text{obs}}}{N_{\text{prev}} + 12.0}\right) & N_{\text{prev}} \ge 6
\end{cases}
$$

- **Asymmetric Intra-Session `runningSession1RM` & Monotonic Guardrails:**
  - **Cold Start:** Uncalibrated exercises snap directly to $\hat{E}_{\text{obs}} \in [2.5, 800]\text{ kg}$.
  - **Exact Match (`isPerfectMatch`):** Holds `runningSession1RM` steady when $|w - L_{\text{sugg}}| < 0.1$, $|r - r_{\text{prog}}| < 0.1$, and $|\text{RPE} - \text{RPE}_{\text{prog}}| \le 0.5$.
  - **Upward Breakthrough ($\Delta > 0.5$):** Scales by $\min(1.0, 0.85\,W_{\text{obs}})\cdot \Delta$ (capped at $\max(1.15 E, E + 10)$).
  - **First-Set Underperformance ($\Delta \le 0.5$):** Snaps directly down to $\max(E_{\text{floor}}, \hat{E}_{\text{obs}})$ so Set 2 immediately adapts to an off-day, ungreased machine, or deload; subsequent sets ($i > 0$) damp dips by $g_{\downarrow} \in [0.45, 0.85]$.
  - **Monotonic Working-Set Ceilings:** Non-modifier sets ($i > 0$) enforce $w_{\text{sug},i} \le w_{\text{eff},i-1}$ at equal/higher reps and $r_{\text{sug},i} \le r_{\text{eff},i-1}$ at equal/higher load unless exempted by an upward feeler calibration or longer rest recovery.

### 2.4 Worked Numerical Trace: The Bench Press Calibration Case

**Initial State:** Prior baseline $E_{\text{prior}} = \mathbf{139.8\text{ kg}}$, personalized slope $K = \mathbf{34}$.

**1. Set 1 — Lifter performs $120\text{ kg} \times 1 \text{ @ RPE } 8$:**

- Effective reps: $e_1 = 1 + (10 - 8) = \mathbf{3}$
- Intensity ($e_1 \le 12$):

$$
I(3, 34) = 1 - \frac{3 - 1}{34} = \frac{32}{34} \approx \mathbf{0.9412}
$$

- Implied 1eRM & deviation:

$$
\hat{E}_{\text{obs}} = \frac{120}{0.9412} = \mathbf{127.5\text{ kg}}, \qquad \Delta = 127.5 - 139.8 = \mathbf{-12.3\text{ kg}}
$$

- Signal fidelity ($\text{RIR} = 2$, $1\text{ rep}$):

$$
C_{\text{RPE}}(8.0) = 1 - 0.10(2) - 0.015(4) = \mathbf{0.74}, \qquad W_{\text{obs}} = 0.74 \times 0.80 = \mathbf{0.592}
$$

- Because Set 1 underperforms the stale prior ($127.5 < 139.8$), `runningSession1RM` grounds directly to $\mathbf{127.5\text{ kg}}$ rather than dragging the lifter toward an unattainable $139.8\text{ kg}$ target.

**2. Set 2 — Engine prescribes $5\text{ reps @ RPE } 9$ (with acute pre-set fatigue discount $D_2 = 0.96$):**

- Effective reps: $e_2 = 5 + (10 - 9) = \mathbf{6}$
- Intensity ($e_2 \le 12$):

$$
I(6, 34) = 1 - \frac{6 - 1}{34} = \frac{29}{34} \approx \mathbf{0.8529}
$$

- Fresh load & discounted target:

$$
L_{\text{fresh}} = 127.5 \times \frac{29}{34} = \mathbf{108.75\text{ kg}}, \qquad L_{\text{disc}} = 108.75 \times 0.96 = 104.4\text{ kg} \xrightarrow{\text{2.5 kg plate}} \mathbf{105.0\text{ kg}}
$$

### 2.5 PCSA Biomechanical Matrix & Moving-Horizon Progression (MHE)

To cold-start accessory lifts, [`scalars.js`](../src/utils/mhe/scalars.js) uses `SCALAR_MATRIX` (`front_squat: 0.85`, `incline_bench: 0.82`, `ohp: 0.65`, `lateral_raise: 0.192`) or computes PCSA-weighted capacity `deriveMuscleVectorScalar` $\in [0.15, 2.0]$. Across sessions, [`processSession`](../src/utils/mhe/mheProgression.js) operates a 15-session Moving-Horizon Estimator bounded by IPF demographic priors (`calculatePhysiologicalSmaxBounds`):

```
  ┌──────────┐  N_clean >= 3, 0 <= slope < v_thresh, R_cert >= 0.40   ┌──────────────┐
  │  Linear  │ ─────────────────────────────────────────────────────► │ Exponential  │
  │  (OLS)   │ ◄───────────────────────────────────────────────────── │ (Dual LM)    │
  └──────────┘  Regressed < 93% Peak OR (Detrained >= 14d & v <= 0)   └──────────────┘
```

- **Transition & Overload Gate:** Transitions when slope falls below `VELOCITY_THRESHOLDS` (`squat: 0.40`, `deadlift: 0.35`, `bench: 0.25`, `ohp: 0.15`, `other: 0.20` kg/session) and certainty $R_{\text{cert}} = \operatorname{clamp}_{[0.05, 1.0]}\big(1 / (1 + (\text{RSE}/\sigma_{\text{target}})^2)\big) \ge 0.40$. Pipeline 2 anchors global $S_{\max}$ to IPF priors ($\lambda_{\text{reg}} = 0.2$), Pipeline 1 fits local $S(t) = S_{\max} - (S_{\max} - S_0)e^{-kt}$ ($\lambda_{\text{loc}} = 0.01$), and `calculateOverloadIncrement` bounds recommendations to $[-5\%, +5\%]$.

---

## 3. 7-Pool Biological Fatigue Engine and Acidosis-Modulated Recovery Kinetics

**Sources:** [`src/utils/fatigue/biologicalBudgets.js`](../src/utils/fatigue/biologicalBudgets.js), [`src/utils/mhe/lmSolver.js`](../src/utils/mhe/lmSolver.js)

### 3.1 Seven-Compartment Reserve Architecture (`BIOLOGICAL_CONSTANTS`, `MODEL_VERSION = 2`)

![Pure-Physiology Fatigue Causal Graph](./fatigue_causal_graph.svg)

**[Open Interactive Fatigue Causal Graph & Metric Sandbox →](https://vincezit.github.io/MosulApp/fatigue_sandbox.html)**

Neuromuscular readiness is represented by 7 normalized reserves $R_c \in [0.01, 1.0]$ (4 per-muscle pools across 21 muscles + 3 systemic scalars) driven through a single non-Euler semigroup pipeline:

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                        INPUTS FLOWING INTO THE FATIGUE ENGINE                            │
├──────────────────────────────────────────────┬───────────────────────────────────────────┤
│ 1. Set Execution (depletePoolsFromSet)       │ 2. Exercise Biomechanics (Profile)        │
│    • weight, reps, RPE/RIR (failureDrive)    │    • 21-muscle footprint (primeNormalized)│
│    • setType: working / warmup / drop / myo  │    • CNS demand & Axial spinal factor     │
│                                              │    • (W_kg / 100)^0.62 spinal scaling     │
├──────────────────────────────────────────────┼───────────────────────────────────────────┤
│ 3. Rest & Recovery Clocks (advancePools)     │ 4. Daily Readiness Check-In               │
│    • Inter-set rest Δt (10-900 s gated)      │    • sleep, soreness, stress -> penalty   │
│    • Inter-exercise rest (default 240 s)     │    • applyReadinessToPools scales         │
│    • Inter-day Δt hours (exact semigroup)    │      cnsChronic & axial initial budgets   │
├──────────────────────────────────────────────┴───────────────────────────────────────────┤
│ 5. Learned Athlete Traits (Huber-LM over 24-session buffer)                              │
│    • workCapacity [0.65-1.60]  • tauFastMult [0.55-1.75]  • tauSlowMult  • liftEta[k]    │
└────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                             │
                                             ▼
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                     7-POOL BIOLOGICAL FATIGUE ENGINE (R_c ∈ [0.01, 1.0])                 │
│                                                                                          │
│  ┌────────────────────────────────────────────────────────────────────────────────────┐  │
│  │ FAST MECHANISMS (Seconds -> Minutes | Governs Inter-Set Rest & Drop-Sets)          │  │
│  │                                                                                    │  │
│  │  • Excitability [21m] (τ = 13 s, α = 0.90)  ──► Sarcolemmal Na+/K+ pump       ◄──┐ │  │
│  │  • PCr          [21m] (τ = 44s low / 76s up, α = 3.10) ──► Immediate ATP res. ◄──┤ │  │
│  │  • Metabolic    [21m] (τ = 465 s ≈ 7.75 min) ──► H+, Pi, Ca2+ EC-coupling ───────┘ │  │
│  │      └─► Actively slows PCr (α = 3.10) & Excitability (α = 0.90) clearance!        │  │
│  │  • CNS Acute    [Sys] (τ = 445 s ≈ 7.4 min)  ──► Acute motor-unit firing & arousal │  │
│  └────────────────────────────────────────────────────────────────────────────────────┘  │
│                                            │                                             │
│  ┌─────────────────────────────────────────┴──────────────────────────────────────────┐  │
│  │ SLOW MECHANISMS (Hours -> Days | Governs Multi-Day Readiness & Overtraining)       │  │
│  │                                                                                    │  │
│  │  • Structural   [21m] (τ = 17.3 h | ~25% @ 24h) ──► Glycogen & myofibrillar EIMD   │  │
│  │  • CNS Chronic  [Sys] (τ = 12.65h | ~15% @ 24h) ──► Autonomic & central recovery   │  │
│  │  • Axial/Spinal [Sys] (τ = 26.2 h | ~40% @ 24h) ──► Paraspinal & disc tolerance    │  │
│  └────────────────────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                             │
                                             ▼
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                       DOWNSTREAM SYSTEMS AFFECTED BY FATIGUE                             │
├──────────────────────────────────────────────────────────────────────────────────────────┤
│  ├─► Next-Set Load / Rep / RPE Prescription (computePoolDiscount)                        │
│  │     • 62% mean / 38% peak prime-mover bottleneck + tanh cap onto 0.55 safety floor    │
│  ├─► Rest-Timer Live Target Adjustment (computeLiveRecoveryClock)                        │
│  │     • Watches weight targets & e1RM capacity recover live as rest seconds tick up     │
│  ├─► Cross-Exercise Carryover                                                            │
│  │     • Heavy Squats/Deadlifts drain Axial + CNS + shared muscles for later lifts       │
│  ├─► Analytics Recovery Score & Anterior/Posterior Muscle Heatmap                        │
│  │     • projectPoolsToLegacyFatigue maps 7 pools to { peripheral[21m], cns, axial }     │
│  └─► Time-Consistent Retroactive Replay (5-Pass Replay Engine)                           │
│        • Backdated workout edits chronologically re-integrate all 7 pools over 14 days   │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

| Pool | Scope | Constant (`BIOLOGICAL_CONSTANTS`) | Base $\tau_0$ | Multiplier | Physiological Basis |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `excitability[m]` | Per-Muscle | `TAU_EXCITABILITY_SEC` | `13.0 s` | $0.5 + 0.5\,\tau_{\text{fastMult}}$ | Sarcolemmal $\text{Na}^+/\text{K}^+$ pump ($\alpha_{\text{exc}} = 0.90$) |
| `pcr[m]` (Lower) | Per-Muscle | `TAU_PCR_LOWER_SEC` | `44 s` | $\tau_{\text{fastMult}} / A_{\text{aero}}$ | Lower-body PCr resynthesis ($\alpha_{\text{pcr}} = 3.10$) |
| `pcr[m]` (Upper) | Per-Muscle | `TAU_PCR_UPPER_SEC` | `76 s` | $\tau_{\text{fastMult}} / A_{\text{aero}}$ | Upper-body PCr resynthesis ($\alpha_{\text{pcr}} = 3.10$) |
| `metabolic[m]` | Per-Muscle | `TAU_METABOLIC_SEC` | `465 s` (`7.75 m`) | $0.5\,\tau_{\text{slowMult}} + 0.5\,\tau_{\text{fastMult}}$ | $\text{H}^+ / \text{P}_{\text{i}} / \text{Ca}^{2+}$ E-C coupling clearance |
| `structural[m]` | Per-Muscle | `TAU_STRUCTURAL_SEC` | `62,316 s` (`17.31 h`) | $\tau_{\text{slowMult}}$ | Glycogen & myofibrillar EIMD (~25% deficit @ 24h) |
| `cnsAcute` | Systemic | `TAU_CNS_ACUTE_SEC` | `445 s` (`7.42 m`) | $\tau_{\text{fastMult}}$ | Motor-unit rate-coding & Group III/IV transient |
| `cnsChronic` | Systemic | `TAU_CNS_CHRONIC_SEC` | `45,540 s` (`12.65 h`) | $\tau_{\text{slowMult}}$ | Autonomic central fatigue (~15% deficit @ 24h) |
| `axial` | Systemic | `TAU_AXIAL_SEC` | `94,320 s` (`26.20 h`) | $\tau_{\text{slowMult}}$ | Spinal compression & bracing (~40% deficit @ 24h) |

### 3.2 Exact Acidosis-Modulated Semigroup Decay & Capacity Discount

Intracellular acidosis ($d_{\text{meta}}(t) = d_{\text{meta},0} e^{-t / \tau_{\text{meta}}}$) slows PCr ($\alpha_{\text{pcr}} = 3.10$) and excitability ($\alpha_{\text{exc}} = 0.90$) recovery via $\frac{dD}{dt} = -D / \big[\tau_0(1 + k e^{-t/\tau_{\text{meta}}})\big]$ where $k = \alpha \cdot d_{\text{meta},0}$. [`advancePools`](../src/utils/fatigue/biologicalBudgets.js#L259-L335) evaluates its **exact closed-form antiderivative** so `advance(advance(S, t1), t2) === advance(S, t1 + t2)` holds identically:

```
decayMeta = exp(-dt / tauMeta)
dt_eff    = dt + tauMeta * ln((1 + k * decayMeta) / (1 + k))
R(dt)     = clamp(1 - D0 * exp(-dt_eff / tau0), 0.01, 1.0)
```

$$
\Delta t_{\text{eff}}(\Delta t) = \Delta t + \tau_{\text{meta}} \ln\!\left(\frac{1 + k\,e^{-\Delta t / \tau_{\text{meta}}}}{1 + k}\right), \qquad R(\Delta t) = \operatorname{clamp}_{[0.01,\, 1.0]}\!\Big(1 - D_0 \exp\!\big(-\Delta t_{\text{eff}}(\Delta t)/\tau_0\big)\Big)
$$

On depletion ([`depletePoolsFromSet`](../src/utils/fatigue/biologicalBudgets.js#L480-L680)), normalized failure proximity $u_{\text{rpe}} = \operatorname{clamp}_{[0.04, 1.05]}((\text{RPE} - 3.5)/6.5)$ drives dual-pathway structural drain (metabolic volume + $I_{\text{strain}}^{6.5} u_{\text{rpe}}^{3.5}$ IIx sarcomeric strain), a zero-anchored Henneman high-threshold sigmoid surge on `cnsAcute`, and mass-anchored spinal drain $(W_{\text{kg}} / 100)^{0.62}$ (`AXIAL_KG_EXPONENT = 0.62`). Before the next set, [`computePoolDiscount`](../src/utils/fatigue/biologicalBudgets.js#L686-L756) blends mean local deficit and peak prime-mover bottleneck ($0.62\,\bar{\delta} + 0.38\,\max_m \delta_m$), including buffered PCr + Hill $\text{H}^+$ saturation ($\frac{d_{\text{meta}}^{2.5}}{d_{\text{meta}}^{2.5} + 0.10^{2.5}}$) + $0.56\,d_{\text{meta}} d_{\text{pcr}}$ synergism, saturated through $\tanh$ onto `DISCOUNT_FLOOR = 0.55`.

### 3.3 Worked Numerical Trace: 7-Pool Fatigue Decay (`180s` Rest vs `24h` Recovery)

**Scenario:** Intermediate lifter ($\eta_{\text{lift}} = 1.0$, $W_{\text{cap}} = 1.0$, default $\tau$ multipliers) performs **Squat $140\text{ kg} \times 5 \text{ @ RPE } 9$** against $E_{\text{1RM}} = 175\text{ kg}$ ($I = 0.80$, primary muscle `quads`). Evaluating `depletePoolsFromSet` followed by `advancePools` and `computePoolDiscount`:

| Time Elapsed | `quads.exc` | `quads.pcr` | `quads.meta` | `quads.struct` | `cnsAcute` | `cnsChronic` | `axial` | **Capacity $D$** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Baseline (Fresh)** | `1.0000` | `1.0000` | `1.0000` | `1.0000` | `1.0000` | `1.0000` | `1.0000` | **1.0000 (100.0%)** |
| **$t = 0\text{ s}$ (Post-Set)** | `0.2921` | `0.6903` | `0.9793` | `0.9900` | `0.9483` | `0.9888` | `0.9717` | **0.7779 (77.8%)** |
| **$t = 180\text{ s}$ (3m Rest)** | `1.0000` | `0.9936` | `0.9859` | `0.9900` | `0.9655` | `0.9888` | `0.9717` | **0.9826 (98.3%)** |
| **$t = 86{,}400\text{ s}$ (24h)** | `1.0000` | `1.0000` | `1.0000` | `0.9975` | `1.0000` | `0.9983` | `0.9887` | **0.9967 (99.7%)** |

> **Physiological Separation:** At $180\text{ s}$, fast `excitability` ($\tau_0 = 13\text{ s}$) and `pcr` ($\tau_0 = 44\text{ s}$) recover to $\ge 99.3\%$, lifting capacity from `77.8%` to `98.3%`, whereas `structural` ($\tau_0 = 62{,}316\text{ s}$), `cnsChronic` ($\tau_0 = 45{,}540\text{ s}$), and `axial` ($\tau_0 = 94{,}320\text{ s}$) still carry `25%`, `15%`, and `40%` of their post-set deficits at `24h`.

### 3.4 Rest Timer Gating & Huber-Regularized Levenberg–Marquardt Identification

[`resolveEffectiveRest`](../src/utils/fatigue/biologicalBudgets.js) rejects accidental short timer taps (`< 10 s` working, `< 5 s` drop/myo) and caps forgotten timers at `REST_MAX_SANE_SEC = 900 s` (`reliableForTauFit: false`). Over a rolling buffer of up to 24 committed multi-set traces, [`solveLM`](../src/utils/mhe/lmSolver.js) jointly fits bounded parameters (`BIOLOGICAL_PARAM_BOUNDS`) under root-Huber loss ($\delta = 0.045$) and Tikhonov priors—unlocking `tauFastMult` only when verified within-lift rest contrast exists ($\max t_{\text{rest}} - \min t_{\text{rest}} \ge 45\text{ s}$, $\min t_{\text{rest}} \le 120\text{ s}$):

| Parameter | Default | Bounds `[min, max]` | Prior $\sigma$ | Post-Update 18 Annealing |
| :--- | :---: | :---: | :---: | :--- |
| `workCapacity` | `1.0` | `[0.65, 1.60]` | `0.25` | $\beta_{\text{wc}} = \max(0.10, \beta_0 / (1 + 0.15s))$ |
| `tauFastMult` | `1.0` | `[0.55, 1.75]` | `0.25` | Unlocked only on verified rest contrast |
| `tauSlowMult` | `1.0` | `[0.60, 1.65]` | `0.25` | Longitudinal recovery scaling |
| `liftEta[k]` | `1.0` | `[0.65, 1.55]` | `0.20` | $\beta_{\eta} = \max(0.02, \beta_0 / (1 + 0.45s))$, $\pm 0.03$ deadband |

---

## 4. Continuous 3D Physique Morphing and Peak Fibre Pipeline

**Sources:** [`src/utils/avatar/adaptivePhysique.js`](../src/utils/avatar/adaptivePhysique.js), [`src/utils/avatar/gymStatsEngine.js`](../src/utils/avatar/gymStatsEngine.js), [`src/utils/avatar/avatarStore.js`](../src/utils/avatar/avatarStore.js), [`src/avatar/continuousAvatarLoader.js`](../src/avatar/continuousAvatarLoader.js), [`src/avatar/championBody.js`](../src/avatar/championBody.js), [`src/avatar/peakSurface.js`](../src/avatar/peakSurface.js), [`src/avatar/sharedDracoLoader.js`](../src/avatar/sharedDracoLoader.js), [`src/avatar/gym_asset_pipeline.js`](../src/avatar/gym_asset_pipeline.js)

```
  Committed Lift History
           │
           ├──► Proven-Max Filter (completed !== false; Squats/DL <= 600kg, Bench <= 450kg)
           │          └──► Procedural Barbell IWF Plates & Mass-Conserving Dumbbells
           │
           └──► 21-Muscle Volume-Landmark Engine (Size_m + Condition_m, 7d Free Buffer)
                      │
                      ├──► glTF Sparse CSR Morphs (CPU WeakMap + GPU buffer free + UV-Seam Weld)
                      ├──► Peak Surface Shader (male/female.bin + 1024x1536 fibre/vein maps + dFdx/dFdy)
                      ├──► Singleton Draco WASM Pool (getSharedDracoLoader, WorkerLimit = 2)
                      └──► Bit-Packed g2: Cloud Token (<= 110 raw bytes -> Base64URL)
```

### 4.1 Proven-Max Hardware & 21-Muscle Hypertrophy Model

- **Proven-Max Rule (`computeProvenMaxes`):** 3D gym plates and dumbbells depict strictly verified logged sets (`completed !== false`, `weight > 0`, `reps >= 1`), never projected 1eRMs.
- **21-Muscle Volume Landmarks (`MUSCLES`):** Valid working sets ($1 \le r \le 45$, $\text{RPE} \ge 5$) accumulate saturating weekly dose across $d$ distinct days:

$$
W(s, d) = \frac{1 - e^{-s/6}}{1 - e^{-8/6}} \cdot \Big(1 + 0.14\,\min\!\big(2,\, \max(0, d - 1)\big)\Big)
$$

A 7-day detraining grace buffer protects size; longer layoffs decay readiness via $(2/7)^{(\Delta t - 7)/23}$ while lifetime units $U$ build permanent myonuclear memory $M = 1 - e^{-U/58}$ that accelerates rebound without inflating $U$. Regional floors (`25%`) and stabilizer links (`forearms >= 0.60 * mean(biceps, lats)`) execute in a single non-recursive pass.

### 4.2 Sparse CSR Morphs, Peak Displacement, Draco Pooling & `g2:` Wire Tokens

1. **Sparse CSR Compaction (`championBody.js`):** On first load (`prepareChampion`), non-zero glTF `morphAttributes.position` deltas are extracted into `{ offsets: Uint32Array, vectors: Float32Array }` in a `WeakMap` and `g.morphAttributes = {}` frees dense 33-layer GPU float textures. Overlapping displacement norms drive `_cavity` sulcus occlusion, head rest slices are cached (`state.rest`), and `_sourceid` UV-seam normals are welded post-deformation.
2. **Peak Edition Surface Displacement (`peakSurface.js`):** Reads `male.bin`/`female.bin` (`stride = 31`, 21 regional muscle weights per vertex) plus dual $1024 \times 1536$ vein/fibre maps:

$$
\text{def}_v = \mathcal{S}(d_v, 0.36)\cdot(0.45 + 0.55\,c_v), \qquad \text{vasc}_v = S_{\text{vasc}} \cdot \mathcal{S}(d_v, 0.56) \cdot c_v^2
$$

displacing vertices along anatomical crest normals and perturbing lighting via view-space screen derivatives (`dFdx`/`dFdy`) in `champion-peak-v1`.
3. **Singleton Draco WASM & `g2:` Token:** [`sharedDracoLoader.js`](../src/avatar/sharedDracoLoader.js#L16) enforces a single `DRACOLoader('/draco/gltf/')` with `setWorkerLimit(2)`. [`encodeGymAvatarToken`](../src/utils/avatar/avatarStore.js#L257-L335) packs avatar state into a **$\le 110$-byte `g2:` Base64URL wire payload**:
   ```
   [ Bytes 0..35: Core Header ] ──► [ Optional 0x4D ('M') ] ──► [ Optional 0x46 ('F') ]
     gender, hair, expr, colors       +23B: 21 muscleScores      +30B: 28 FACE_DETAILS
     12 head morphs, 4x uint16 PRs    +44B: +21 muscleCond             (0.01 resolution)
   ```
4. **Procedural PBR Gym (`gym_asset_pipeline.js` & `batchEquipment.js`):** Solves exact urethane dumbbell head volume at $\rho_{\text{eff}} = 5800\text{ kg/m}^3$ around invariant $130\text{ mm} \times 32\text{ mm}$ chrome handles, greedily decomposes `[25, 20, 15, 10, 5, 2.5, 1.25]` kg IWF plates, and merges static meshes via $\mathbf{M}_{\text{root}}^{-1}\mathbf{M}_{\text{node}}$ `THREE.InstancedMesh` batching.

---

## 5. GPS Endurance Engine, 200-400m Privacy-Zone Trimming and Hybrid DEM Elevation

**Sources:** [`src/utils/gpsEngine.js`](../src/utils/gpsEngine.js), [`src/utils/routeCompression.js`](../src/utils/routeCompression.js), [`src/utils/elevationService.js`](../src/utils/elevationService.js), [`src/components/RunTracker.jsx`](../src/components/RunTracker.jsx)

```
  Raw 1Hz GNSS Stream
         │
         ▼
  [1] Quality Gate (<= 20-25m accuracy, maxSpeedMs) + 2D Kalman Filter (q = 2.5 vs 0.05)
         │
         ├──► Live Navigation: 25m Start/Finish Gates (>= 85% dist) + 35m/10s Off-Route Hysteresis
         │                     + Virtual Ghost Pacer + Minetti (2002) 5th-Order GAP
         │
         ├──► Hybrid Elevation: Bundled City DEM Bilinear Grid (Tokyo/Hamburg/Munich/Varna)
         │                      ──► Fallback: Opt-In Open-Meteo (0.001° quant, > 400m from endpoints)
         │                      ──► 28% Slope Clamp + 2.5m Schmitt Trigger
         │
         └──► Safe Public Share (`prepareCommunityRoute`):
               Uniform[200m, 400m] Head/Tail Trim ──► Loop Re-Entry Interior Scan
               ──► Iterative Stack Douglas-Peucker (~97% reduction, ~1.5 KB 1e5 Polyline)
               ──► Post-Decode Segment Verification (Zero endpoint leakage)
```

### 5.1 Kinematic Filtering, Privacy-Zone Trimming & ~97% Route Compression

- **Quality Gate & 2D Kalman Filter (`gpsEngine.js`):** Native cold-lock fixes accept $\le 25.0\text{ m}$ accuracy for the first 3 ticks, tightening to $\le 20.0\text{ m}$ (`150.0 m` in desktop browser dev mode), rejecting speed teleports above sport limits (`SPORT_CONFIGS`). Stationary process noise drops from $q = 2.5\text{ m}^2/\text{s}$ to $0.05\text{ m}^2/\text{s}$ to stop traffic-light drift; `AutoPauseTracker` debounces 2 pause ticks vs 1 instant resume tick.

| Modality | `maxSpeedMs` | `pauseSpeedMs` | `resumeSpeedMs` | `pausePaceThreshold` |
| :--- | :---: | :---: | :---: | :---: |
| **Run / Hike** | `12.0` / `4.5 m/s` | `0.35` / `0.45 m/s` | `0.55` / `0.70 m/s` | `22.0` / `25.0 min/km` |
| **Walk / Row** | `3.5` / `7.5 m/s` | `0.60` / `0.50 m/s` | `0.85` / `0.70 m/s` | `22.0` / `20.0 min/km` |
| **Cycle / Swim** | `32.0` / `3.0 m/s` | `1.40` / `0.30 m/s` | `1.80` / `0.50 m/s` | `—` / `30.0 min/km` |

- **Loop-Safe 200–400m Privacy Trimming (`trimRoutePrivacyZones` & `prepareCommunityRoute` in [`routeCompression.js`](../src/utils/routeCompression.js#L211-L310)):** Draws independent $B_{\text{start}}, B_{\text{end}} \sim \text{Uniform}[200, 400]\text{ m}$ (+1 m rounding buffer), scans every interior point $p_i$ to reject multi-lap loop passes near raw $p_0$ or $p_{N-1}$ (keeping only the longest unbroken span $\ge 150\text{ m}$), and re-decodes the final `1e5`-quantized polyline to assert zero vertex or chord shortcut breaches.
- **Iterative Douglas–Peucker (`douglasPeucker`):** Uses an explicit stack + `Uint8Array` bitmap (safe for $50{,}000+$ points) relaxing $\varepsilon$ from `2.5 m` up to `20.0 m` to target `300–500` points (~97% reduction, ~`1.5 KB` ASCII polyline); `decodePolyline` enforces a hard `32,768`-char / `5,000`-point DoS cap.
- **Ghost Pacer & Gates (`RunTracker.jsx`):** Start/finish gates trigger within `25.0 m` (finish armed only after $\ge 85\%$ distance); `isOffRoute` requires $> 35.0\text{ m}$ cross-track deviation for $\ge 10{,}000\text{ ms}$.

### 5.2 Offline City DEMs, Zero-Leakage Open-Meteo Fallback & Minetti GAP

1. **Bundled Offline City DEMs (`CityDemGrid` in [`elevationService.js`](../src/utils/elevationService.js#L52-L115)):** Evaluates regional `/dem/{city}.json` grids (**Tokyo** `40 m`, **Hamburg** `12 m`, **Munich** `520 m`, **Varna** `35 m`) offline via 2D bilinear interpolation:

$$
z(\phi, \lambda) = (1 - f_r)\big((1 - f_c)v_{00} + f_c v_{01}\big) + f_r\big((1 - f_c)v_{10} + f_c v_{11}\big)
$$

2. **Zero-Leakage Online Fallback:** Only when `onlineElevation === true`, samples at $\ge 80\text{ m}$ spacing ($\le 100$ pts), quantizes to `0.001°` (~$111\text{ m}$), and strips any sample within `400 m` of raw start/end before querying `elevation_cache_db` (IndexedDB, 50k cap, 30d TTL) or Open-Meteo.
3. **Schmitt Trigger & Minetti GAP:** `PeakTroughElevationFilter` clamps trail slopes to `28%` and enforces a `2.5 m` prominence reversal barrier. `calculateMinettiGAP` normalizes pace over $20\text{–}40\text{ m}$ chords ($i \in [-0.30, 0.30]$):

$$
C_r(i) = 155.4\,i^5 - 30.4\,i^4 - 43.3\,i^3 + 46.3\,i^2 + 19.5\,i + 3.6, \qquad \text{GAP} = \frac{P_{\text{actual}}}{\operatorname{clamp}_{[0.5,\, 2.5]}\!\big(C_r(i) / 3.6\big)}
$$

---

## 6. Zero-Trust Cloud Security, Cryptographic claim_secret Ownership, 3-Peer Median Jury and Anti-DoS Quotas

**Sources:** [`scripts/harden_security_prelaunch.sql`](../scripts/harden_security_prelaunch.sql), [`scripts/harden_anti_abuse_quotas.sql`](../scripts/harden_anti_abuse_quotas.sql), [`src/utils/supabase.js`](../src/utils/supabase.js), [`src/utils/backupSecurity.js`](../src/utils/backupSecurity.js)

```
  Client JWT (auth.uid + user_metadata { pubkey, claim_secret })
         │
         ▼
  public.is_pubkey_owner(target_pubkey)
         ├── Checks: p.id = auth.uid()  OR  SHA256(claim_secret || ":" || pubkey) == private.profile_credentials.secret_hash
         └── Rejects: any auth.uid() bound to another pubkey in private.profile_auth_subjects (REVOKE ALL from anon/auth)
         │
         ├──► Masked Discovery RPCs (search_masked_profiles, get_masked_league_standings)
         │     └── Returns "Anonymous Lifter" unless self, mutual friend, inbound requester, or matching gym_id
         ├──► Friend Graph (FOR KEY SHARE deadlock-free lock + receiver-only pending -> accepted trigger)
         ├──► Peer Jury RPC (cast_exercise_jury_vote + app.jury_rpc='on' + proowner check + percentile_cont(0.5))
         └──► Anti-DoS Triggers (enforce_social_write_quotas + sanitize_social_text_fields + byte CHECKs)
```

### 6.1 Cryptographic `claim_secret` Ownership, Friend Graph & Atomic GDPR Erasure

- **Consent & Salted Verifier:** Zero network calls execute until `raid_sharing_consent === 'true'`. On registration, `bind_profile_claim_secret()` clears `public.profiles.claim_secret_hash := NULL`, binds `(auth.uid(), pubkey)` in `private.profile_auth_subjects`, and stores `SHA-256(claim_secret || ":" || pubkey)` in `private.profile_credentials` (`REVOKE ALL` from `PUBLIC`, `anon`, `authenticated`). Ownership survives anonymous `auth.uid()` rotations via `is_pubkey_owner()`.
- **Friend Request State Machine (`FOR KEY SHARE` + Trigger):** Acquires lexicographically ordered `FOR KEY SHARE` locks on `public.profiles` (`lock_social_profiles`) to prevent deadlocks:
  ```
  [*] ──► pending (sender INSERT; !pair_blocked)
             ├──► accepted (receiver UPDATE ONLY, or reciprocal auto-accept) ──► [*] (DELETE by either)
             └──► declined (receiver UPDATE) ──► pending (sender retry ONLY)
  ```
- **Payload & League Hardening:** Client and DB triggers strip PII (`age`, `sex`, `bodyweight`, `logs`, `notes`), cap `stats_payload <= 32,768 bytes`, cap `gym_avatar_state <= 8,192 bytes`, bound `power_score` $\in [0, 250{,}000]$, and restrict `league_standings` writes to current UTC `YYYY-MM` with `abs(new_tier_idx - old_tier_idx) <= 1`.
- **Atomic GDPR Erasure (`delete_my_cloud_account`):** Locks `auth.users` and `public.profiles` `FOR UPDATE`, deletes owned social/route data, anonymizes certified jury entries (`submitted_by = 'anonymous'`, strips voter keys), deletes all bound `auth.users` rows, and asserts `NOT private.has_social_records(pk)`.

### 6.2 Worked Trace: 3-Peer Median Jury Consensus (`cast_exercise_jury_vote`)

To defeat calibration exploits, [`cast_exercise_jury_vote`](../scripts/harden_security_prelaunch.sql#L960-L1112) sets transaction-local `app.jury_rpc = 'on'` (verified alongside `proowner` by `guard_community_exercise_update`), locks the row `FOR UPDATE`, blocks authors and repeat voters, clamps each approver's calibration (`cns` $\in [0.1, 1.0]$, `axial` $\in [0.0, 1.0]$, `scalar` $\in [0.2, 3.0]$), computes exact **`percentile_cont(0.5)`** medians across `voter_calibrations`, and certifies at $A \ge 3 \land \frac{A}{A + R} \ge 0.75$ (rejects at $R \ge 3 \land \frac{R}{A + R} > 0.50$).

**Worked Numerical Trace (`"Cable Bayesian Curl"`):**

| Event | Voter Calibration (`cns`, `axial`, `scalar`, `biceps`, `forearms`) | Votes ($A / T$) | Running Median (`percentile_cont(0.5)`) | Status |
| :--- | :--- | :---: | :--- | :--- |
| **Submit** (Author) | `(0.35, 0.05, 0.45, 0.75, 0.25)` | `1 / 1` (`100%`) | `(0.35, 0.05, 0.45, 0.75, 0.25)` | `pending` |
| **Vote 1** (Peer 1) | `(0.30, 0.00, 0.40, 0.80, 0.20)` | `2 / 2` (`100%`) | `(0.325, 0.025, 0.425, 0.775, 0.225)` | `pending` ($A < 3$) |
| **Vote 2** (Troll Outlier) | `(1.00, 1.00, 3.00, 0.10, 0.90)` | `3 / 3` (`100%`) | **`(0.35, 0.05, 0.45, 0.75, 0.25)`** | **`certified`** ($A \ge 3, \ge 75\%$) |

Sorted lists at certification (`[0.30, 0.35, 1.00]` $\to 0.35$; `[0.40, 0.45, 3.00]` $\to 0.45$) completely neutralize the troll outlier's `scalar = 3.00` and `axial = 1.00` attempt.

### 6.3 Anti-DoS Rate Quotas & AES-256-GCM Encrypted Backups

| Resource (`harden_anti_abuse_quotas.sql`) | Hourly Rate Limit | Pending / Route Cap | Lifetime Account Quota |
| :--- | :---: | :---: | :---: |
| `community_routes` | `10 / hour` | — | `100 routes` |
| `route_efforts` | `15 / hour` | `30 / route` | `1,000 efforts` |
| `community_exercises` | `5 / hour` | `5 pending` | `50 submissions` |
| `friend_requests` | `20 / hour` | `30 pending` | `300 requests` |
| `user_blocks` | — | — | `300 blocks` |

- **Backup Vault ([`backupSecurity.js`](../src/utils/backupSecurity.js#L166-L199)):** Plaintext exports (`MAX_BACKUP_BYTES = 50 MiB`) strip `PRIVATE_FIELD` keys, `depth > 20`, and `__proto__`/`constructor`/`prototype`, clamping imported weights to `[-500, 1500] kg` and `1RM` to `[0, 600] kg`. Encrypted account transfers wrap `pubkey` + `claim_secret` in WebCrypto **`PBKDF2-SHA256` (`310,000` iterations, 16-byte salt) + `AES-256-GCM` (12-byte IV)**.

---

## 7. Local-First Dual Storage, Time-Consistent Replay and Deterministic AI Coach Compiler

**Sources:** [`src/services/db.js`](../src/services/db.js), [`src/utils/storage.js`](../src/utils/storage.js), [`src/utils/backupRestore.js`](../src/utils/backupRestore.js), [`src/utils/timeConsistentReplay.js`](../src/utils/timeConsistentReplay.js), [`src/utils/scheduleTimeUtils.js`](../src/utils/scheduleTimeUtils.js), [`src/utils/aiCoachExport.js`](../src/utils/aiCoachExport.js), [`src/utils/programLoader.js`](../src/utils/programLoader.js)

### 7.1 SQLite/Dexie Parity, Keystore Queue & Two-Phase Account Restore

`dbService` binds `@capacitor-community/sqlite` on native and `Dexie` IndexedDB on web across 5 identical tables (`strength_opti_db`), stripping `__proto__`/`constructor`/`prototype` in `safeParseJSON`:

| Table | Primary Key / Indexes | Role |
| :--- | :--- | :--- |
| `logs` | `id`, `exercise`, `timestamp`, `programDay`, `sessionId`, `type`, `status`, `superSetId` | Canonical workout & endurance session records |
| `sets` | `id`, `log_id` (`ON DELETE CASCADE`), `exercise`, `timestamp` | Normalized set rows linked to parent `logs` |
| `user_stats` | `id` (`CHECK (id = 1)`) | Singleton aggregated lifter stats snapshot |
| `settings` | `key` | JSON settings (`user1RM`, `mheStates`, `biologicalParams`, `program`) |
| `exercises` | `name`, `category`, `bodyPart` | Custom & community-calibrated exercise definitions |

- **Serialized Keystore & Fingerprint Deduplication:** `createProtectedStore` chains `CredentialStorage` operations onto a serialized Promise queue with read-back verification before legacy purge. `getExerciseFingerprint` normalizes aliases (`"DB Incline Presses"` $\equiv$ `"Incline Dumbbell Press"` $\to$ `"dumbbell_incline_press"`) via `TOKEN_SYNONYM_MAP` and lexicographical sorting.
- **Two-Phase Restore (`restoreBackup`):** Stages new credentials under a 16-byte CSPRNG `backup_restore_commit` ID, atomically runs `replaceTrainingData`, verifies the commit ID in DB, and only then promotes credentials (`recoverInterruptedRestore` rolls back or completes cleanly on crash).

### 7.2 5-Pass Time-Consistent Replay & Retroactive Anchoring

Whenever historical sessions are backdated (`scheduleTimeUtils.js`, handling Buddhist Era `rawYear > 2400` and noon local timestamps) or edited, `replayAllTimeDependentState` deterministically reconstructs all derived state in 5 passes:
1. **Pass 1:** 14-day biological pool simulation ($3\text{ h}$ same-session boundary, $240\text{ s}$ inter-exercise rest) attaching missing pre-set discounts $D_i$.
2. **Pass 2:** Exercise 1eRM replay with RPE-stratified asymmetric EMA ($\alpha \in \{0.35, 0.25, 0.10, 0.05\}$; snaps on cold start, $\ge 14\text{ d}$ detraining, or $> 15\%$ drop), $K_{\text{pers}}$, and MHE.
3. **Pass 3:** Riegel 5K ($T_{\text{min}}(5/d)^{1.06}$) and Critical Speed ($\text{CS} = 0.93 \cdot \frac{5000}{60\,T_{5\text{K}}}$) replay.
4. **Pass 4:** Grounded biological pool replay using updated `user1RM` and `runProfile`.
5. **Pass 5:** Anti-farming XP reconciliation (`day_YYYY-MM-DD` lift/endurance deduplication + plausibility cap).

### 7.3 Deterministic AI Coach Compiler & Schema-Guarded Importer

- **Privacy-Gated Two-Stage Protocol (`aiCoachExport.js`):** Stage 1 compresses active schedules ($\le 14\text{ d}$), 28-day top-16 exercise volume/MHE deltas, endurance metrics, and biological deficits (`estimateTokens = ceil(length / 4)`) while redacting `age`, `sex`, and `bodyweight` by default (`includeDemographics = false`). Stage 2 provides up to 30 ranked canonical exercise hints so LLM outputs link cleanly to `user1RM` and `mheStates`.

| Validation Guard | Enforced Bound / Invariant | Security / Engineering Purpose |
| :--- | :--- | :--- |
| **Byte & Depth Caps** | `MAX_COACH_INPUT = 256 KiB` (`262,144 B`), `depth < 12` | Prevents JSON parser & stack-overflow DoS |
| **Prototype Stripper** | Strips `__proto__`, `constructor`, `prototype` | Eliminates prototype pollution gadgets |
| **Calendar & Volume** | $\le 52\text{ wk}$, $\le 7\text{ d/wk}$, $\le 366\text{ d}$, $\le 32\text{ ex/d}$, $\le 50\text{ sets/ex}$, $\le 10{,}000\text{ sets}$ | Prevents memory exhaustion during hydration |
| **Scheme Integrity** | Rejects raw `setScheme`; `rest_sec` $\in [10, 900]$; hydrates `primer`/`work` + `"Rest Day"` gaps | Enforces canonical $2.5\text{ kg}$-rounded schedule state |
