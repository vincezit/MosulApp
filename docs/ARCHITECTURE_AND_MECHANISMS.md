# StrengthOpti: Architecture, Mathematical Models & Systems Engineering

> **Engineering Deep-Dive** — Definitive specification of the storage engines, numerical solvers, physiological ODE/semigroup models, real-time 3D WebGL morphing pipeline, geospatial privacy algorithms, zero-trust Supabase/PostgreSQL security model, and schema-guarded AI compilation pipeline powering **StrengthOpti**.

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Local-First Dual-Engine Storage & Time-Consistent Replay](#2-local-first-dual-engine-storage--time-consistent-replay)
   - [Dual-Engine Persistence Parity (SQLite + Dexie/IndexedDB)](#21-dual-engine-persistence-parity-sqlite--dexieindexeddb)
   - [Serialized Keystore Credential Migration](#22-serialized-keystore-credential-migration)
   - [Order-Independent Exercise Fingerprinting & Idempotent Deduplication](#23-order-independent-exercise-fingerprinting--idempotent-deduplication)
   - [Two-Phase Crash-Recoverable Account & Backup Transactions](#24-two-phase-crash-recoverable-account--backup-transactions)
   - [Retroactive Session Anchoring & Deterministic Chronological Replay](#25-retroactive-session-anchoring--deterministic-chronological-replay)
3. [Coupled Autoregulation Solver, RPE Confidence Curve & 1eRM Engine](#3-coupled-autoregulation-solver-rpe-confidence-curve--1erm-engine)
   - [C¹-Smooth Brzycki–Exponential Intensity Curve & Exact Algebraic Inverse](#31-c1-smooth-brzyckiexponential-intensity-curve--exact-algebraic-inverse)
   - [Tri-Directional Coupled Set Prescription Solver](#32-tri-directional-coupled-set-prescription-solver)
   - [Sports-Science RPE Signal-Fidelity & Rep-Reliability Model](#33-sports-science-rpe-signal-fidelity--rep-reliability-model)
   - [Empirical-Bayes Personalized Rep-Endurance Calibration ($K_{\text{pers}}$)](#34-empirical-bayes-personalized-rep-endurance-calibration-k_textpers)
   - [Intra-Session `runningSession1RM` Adaptation & Monotonic Working-Set Ceilings](#35-intra-session-runningsession1rm-adaptation--monotonic-working-set-ceilings)
4. [Biological Fatigue Budgets & Moving-Horizon Progression Engine (MHE)](#4-biological-fatigue-budgets--moving-horizon-progression-engine-mhe)
   - [Seven-Compartment Physiological Reserve Kinetics](#41-seven-compartment-physiological-reserve-kinetics)
   - [Exact Semigroup Acidosis-Modulated PCr & Excitability Recovery](#42-exact-semigroup-acidosis-modulated-pcr--excitability-recovery)
   - [Multiplicative Multi-Pathway Depletion & Pre-Set Capacity Discount](#43-multiplicative-multi-pathway-depletion--pre-set-capacity-discount)
   - [Tracking-Failure-Resilient Rest Gating & Huber-Regularized Levenberg–Marquardt Identification](#44-tracking-failure-resilient-rest-gating--huber-regularized-levenbergmarquardt-identification)
   - [PCSA Biomechanical Scalar Matrix & Dual-Pipeline Moving-Horizon Estimator](#45-pcsa-biomechanical-scalar-matrix--dual-pipeline-moving-horizon-estimator)
5. [Continuous 3D Physique Morphing & Procedural Gym Pipeline](#5-continuous-3d-physique-morphing--procedural-gym-pipeline)
   - [Proven-Max Hardware Integrity & 21-Muscle Volume-Landmark Hypertrophy Engine](#51-proven-max-hardware-integrity--21-muscle-volume-landmark-hypertrophy-engine)
   - [Sparse CSR Morph Evaluation, Cavity Occlusion & Seam Normal Welding](#52-sparse-csr-morph-evaluation-cavity-occlusion--seam-normal-welding)
   - [Peak Edition Muscle-Fibre & Vascularity Surface Displacement](#53-peak-edition-muscle-fibre--vascularity-surface-displacement)
   - [Parametric Facial Morphing, Singleton Draco WASM Pooling & Bit-Packed `g2:` Wire Tokens](#54-parametric-facial-morphing-singleton-draco-wasm-pooling--bit-packed-g2-wire-tokens)
   - [Mass-Conserving Procedural PBR Gym Equipment & World-Matrix GPU Instancing](#55-mass-conserving-procedural-pbr-gym-equipment--world-matrix-gpu-instancing)
6. [GPS Endurance Engine, Privacy-Zone Trimming & Hybrid DEM Elevation](#6-gps-endurance-engine-privacy-zone-trimming--hybrid-dem-elevation)
   - [Quality Gate, 2D Kinematic Kalman Filter & Asymmetric Auto-Pause State Machine](#61-quality-gate-2d-kinematic-kalman-filter--asymmetric-auto-pause-state-machine)
   - [Randomized 200–400m Privacy-Zone Trimming with Loop Re-Entry Defense](#62-randomized-200400m-privacy-zone-trimming-with-loop-re-entry-defense)
   - [Iterative Stack-Based Douglas–Peucker Simplification & Google Polyline Compression](#63-iterative-stack-based-douglaspeucker-simplification--google-polyline-compression)
   - [Virtual Ghost Pacer, 25m Start/Finish Gates & 35m Off-Route Hysteresis](#64-virtual-ghost-pacer-25m-startfinish-gates--35m-off-route-hysteresis)
   - [Hybrid Offline-First DEM Bilinear Interpolation, Zero-Leakage Open-Meteo Fallback & Minetti GAP](#65-hybrid-offline-first-dem-bilinear-interpolation-zero-leakage-open-meteo-fallback--minetti-gap)
7. [Zero-Trust Cloud Sync, Cryptographic Claim-Secret Ownership & Peer Jury Consensus](#7-zero-trust-cloud-sync-cryptographic-claim-secret-ownership--peer-jury-consensus)
   - [Strict Consent Gating & SHA-256 `claim_secret` Ownership Across Session Rotations](#71-strict-consent-gating--sha-256-claim_secret-ownership-across-session-rotations)
   - [Masked Discovery RPCs, Column-Level Grants & Friend Request State Machine](#72-masked-discovery-rpcs-column-level-grants--friend-request-state-machine)
   - [3-Peer $\ge 75\%$ Supermajority & Per-Parameter Median (`percentile_cont(0.5)`) Exercise Jury](#73-3-peer-ge-75-supermajority--per-parameter-median-percentile_cont05-exercise-jury)
   - [PBKDF2-SHA256 + AES-256-GCM Encrypted Account Transfers & Atomic GDPR Erasure](#74-pbkdf2-sha256--aes-256-gcm-encrypted-account-transfers--atomic-gdpr-erasure)
8. [Deterministic AI Coach Context Compiler & Schema-Guarded Program Importer](#8-deterministic-ai-coach-context-compiler--schema-guarded-program-importer)
   - [Privacy-Gated Two-Stage Prompt Compilation](#81-privacy-gated-two-stage-prompt-compilation)
   - [Prototype-Pollution/Depth Guards & Deterministic Internal Schedule Adaptation](#82-prototype-pollutiondepth-guards--deterministic-internal-schedule-adaptation)

---

## 1. System Overview

StrengthOpti is engineered as a **local-first, deterministic hybrid strength & endurance platform** running natively via Capacitor (Android/iOS) and in the browser as a Progressive Web App (PWA). Every core subsystem—from intra-workout load autoregulation and multi-compartment metabolic recovery to 3D anatomical mesh deformation and geospatial route sharing—executes completely on-device with zero mandatory cloud dependency. Optional social, leaderboard, and peer-jury features synchronize over a zero-trust PostgreSQL/Supabase boundary where raw personal health telemetry never leaves the device.

```mermaid
flowchart TB
    subgraph Client["On-Device Local-First Runtime (Capacitor Native + Web PWA)"]
        DB["Dual Storage Engine<br/>(Native SQLite / Web Dexie)"]
        KS["Hardware Keystore Queue<br/>(Android CredentialStorage + Session Mirror)"]
        TCR["Time-Consistent Chronological Replay<br/>(14d Bio Pools + 1eRM + CS + Anti-Farm XP)"]
        AR["Coupled Autoregulation & MHE Solver<br/>(C1 Brzycki-Exp + Levenberg-Marquardt)"]
        BIO["7-Pool Biological Fatigue Engine<br/>(Exact Acidosis Semigroup + Huber LM Fit)"]
        AV["Continuous 3D Physique & Gym Engine<br/>(Sparse Morphs + Peak Fibres + Draco Pool)"]
        GPS["Precision GPS & Hybrid DEM Engine<br/>(2D Kalman + Loop Privacy Trim + Minetti GAP)"]
        AIC["Deterministic AI Coach Compiler<br/>(2-Stage Token Synthesis + Schema Guard)"]
    end

    subgraph Cloud["Zero-Trust Cloud Boundary (PostgreSQL / Supabase + RLS)"]
        AUTH["Anonymous Auth + SHA-256 claim_secret<br/>(private.profile_credentials)"]
        RPC["Masked Discovery & Standings RPCs<br/>(search_masked_profiles / visible_handle)"]
        FR["Friend Graph State Machine<br/>(FOR KEY SHARE + Receiver-Only Accept)"]
        JURY["Peer Exercise Jury Consensus<br/>(>=3 Votes, >=75% Ratio, percentile_cont(0.5))"]
        GDPR["Atomic Account Erasure RPC<br/>(delete_my_cloud_account)"]
    end

    DB <--> TCR
    TCR --> AR
    TCR --> BIO
    BIO <--> AR
    DB --> AV
    GPS --> DB
    DB <--> AIC
    KS --> AUTH
    AUTH --> RPC
    AUTH --> FR
    AUTH --> JURY
    AUTH --> GDPR
```

---

## 2. Local-First Dual-Engine Storage & Time-Consistent Replay

**Primary Sources:**
- [`src/services/db.js`](../src/services/db.js)
- [`src/utils/storage.js`](../src/utils/storage.js)
- [`src/utils/backupRestore.js`](../src/utils/backupRestore.js)
- [`src/utils/timeConsistentReplay.js`](../src/utils/timeConsistentReplay.js)
- [`src/utils/scheduleTimeUtils.js`](../src/utils/scheduleTimeUtils.js)

### 2.1 Dual-Engine Persistence Parity (SQLite + Dexie/IndexedDB)

At module initialization, [`dbService`](../src/services/db.js) dynamically selects its persistence backend via `Capacitor.getPlatform() === 'web' ? new WebDexieService() : new NativeSqliteService()`. Both engines expose an identical asynchronous contract over five canonical tables (`TRAINING_TABLES = ['sets', 'logs', 'user_stats', 'settings', 'exercises']`) inside database `strength_opti_db`:

| Table / Store | Native SQLite Schema (`@capacitor-community/sqlite`) | Web Dexie v1 Index Spec (`IndexedDB`) | Purpose |
| :--- | :--- | :--- | :--- |
| `logs` | `id INTEGER PRIMARY KEY AUTOINCREMENT, exercise TEXT, programDay INTEGER, sessionId TEXT, timestamp INTEGER NOT NULL, sets TEXT, weight REAL, reps INTEGER, notes TEXT, type TEXT DEFAULT 'lift', superSetId TEXT, status TEXT DEFAULT 'committed', isExcluded INTEGER DEFAULT 0` | `++id, exercise, timestamp, programDay, sessionId, type, status, superSetId` | Canonical workout & endurance session records |
| `sets` | `id INTEGER PRIMARY KEY AUTOINCREMENT, log_id INTEGER REFERENCES logs(id) ON DELETE CASCADE, exercise TEXT, weight REAL, reps INTEGER, rpe REAL, timestamp INTEGER` | `++id, log_id, exercise, timestamp` | Normalized set rows linked to parent `logs` |
| `user_stats` | `id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT, last_updated INTEGER` | `id` | Singleton (`id = 1`) aggregated lifter stats snapshot |
| `settings` | `key TEXT PRIMARY KEY, value TEXT` | `key` | Key-value JSON document store (`user1RM`, `mheStates`, `program`, `biologicalParams`, etc.) |
| `exercises` | `name TEXT PRIMARY KEY, category TEXT, bodyPart TEXT, data TEXT` | `name` | Custom & user-calibrated exercise definitions |

All JSON deserialization across both engines routes through `safeParseJSON` (and custom `JSON.parse` revivers in `getSetting` / `getAllSettings`), which strips `__proto__`, `constructor`, and `prototype` keys during parsing so corrupted or imported payloads cannot trigger prototype pollution.

### 2.2 Serialized Keystore Credential Migration

Cryptographic account credentials (`nostrKeys`, `supabaseKeys`, and mirrored `supabaseSession` tokens under key `hybrid_app_data_v4`) are strictly segregated from training tables in [`src/utils/storage.js`](../src/utils/storage.js). On Android, `createProtectedStore(native, legacy)` wraps the native `CredentialStorage` Keystore plugin and legacy `Capacitor.Preferences` / `window.localStorage` inside a **serialized Promise queue**:

1. Every `getItem`, `setItem`, and `removeItem` operation chains onto `queue` so token refreshes, sign-outs, and first-boot migrations never race.
2. On `getItem(key)`, if plaintext exists in `legacy` while `native` is empty, the store writes the secret to `native`, **reads it back immediately** (`saved.value !== old` throws `'Credential migration failed.'`), and only then purges `legacy`.
3. Native Keystore read errors propagate rather than falling back to plaintext or silently generating a new identity.

### 2.3 Order-Independent Exercise Fingerprinting & Idempotent Deduplication

Legacy logs and user-entered custom exercises frequently contain spelling variants, abbreviations, or reordered modifiers (e.g., `"Incline DB Presses"` vs. `"Dumbbell Incline Press"`). On startup, both storage engines execute an idempotent migration [`migrateLegacyExerciseDatabase`](../src/services/db.js) gated by setting `DEDUP_MIGRATION_KEY = 'exercise_db_dedup_v1'`:

1. **Order-Independent Canonical Hash (`getExerciseFingerprint` in [`src/utils/helpers.js`](../src/utils/helpers.js)):**
   - Strips punctuation `[()[\]{},./\-]`, splits whitespace, removes stopwords (`with`, `on`, `the`, `and`, `a`, `an`, `to`, `of`, `for`), maps abbreviations and plurals through `TOKEN_SYNONYM_MAP` (`db`/`dumbells` $\to$ `dumbbell`, `bb` $\to$ `barbell`, `extention` $\to$ `extension`, `flyes` $\to$ `fly`, `dips` $\to$ `dip`), deduplicates tokens, and **sorts tokens lexicographically**:
     $$\text{fingerprint}(\text{"DB Incline Presses"}) = \text{fingerprint}(\text{"Incline Dumbbell Press"}) = \texttt{"dumbbell\_incline\_press"}$$
2. **Lossless Map Consolidation:**
   - `consolidateNumericExerciseMap` merges `user1RM` entries under the canonical resolved name while preserving $\max(\text{1RM})$.
   - `consolidateLifetimeStats` merges PR records (`e1rm`, `best1RM`, `maxWeight`) via $\max$ while summing cumulative counters (`totalSets`, `totalVolume`) and chronologically merging `history` arrays.
   - `consolidateCustomExercises` scores competing custom metadata objects via `scoreConfigQuality` (`+10` for valid non-`unknown` muscle map, `+5` for `community`/`core` source, `+2` for custom `cns != 0.5`, `+2` for non-zero `axial`, `+1` for explicit `scalar`) so user-calibrated physiological vectors are never overwritten by stub entries.

### 2.4 Two-Phase Crash-Recoverable Account & Backup Transactions

Database replacement (`replaceTrainingData`) executes inside a single atomic transaction: `this.db.executeSet(statements, true)` on Native SQLite and `this.transaction('rw', tables, ...)` on Web Dexie. When restoring an encrypted account-transfer backup containing live cloud credentials, [`restoreBackup`](../src/utils/backupRestore.js) and [`recoverInterruptedRestore`](../src/utils/backupRestore.js) coordinate a **two-phase commit** across `Preferences`, `CredentialStorage`, `localStorage` mirrors, and SQLite/Dexie:

```mermaid
sequenceDiagram
    participant App as Restore Coordinator
    participant Pref as Preferences Flags
    participant Sec as Protected CredentialStore
    participant DB as SQLite / Dexie Transaction

    App->>Pref: Assert cloud_deletion_pending != 'true' & backup_restore_pending != 'true'
    App->>App: prepareIdentityRestore() (drain queues, local signOut)
    App->>Pref: Set raid_sharing_consent = 'false'
    App->>App: Generate 16-byte CSPRNG commit ID
    App->>Pref: Set backup_restore_pending = 'true'
    App->>Sec: Stage { ...previous, backupRestore: { id, identity, hadKeys } } & verify read-back
    App->>DB: Atomic replaceTrainingData({ settings: { ..., backup_restore_commit: id }, logs, exercises })
    alt DB Transaction Commits
        App->>DB: Confirm getSetting('backup_restore_commit') == id
        App->>App: Purge DATA_MIRRORS & COMMUNITY_MIRRORS
        App->>Sec: Promote staged identity & verify read-back
        App->>Pref: Remove backup_restore_pending
    else Crash or Exception Before DB Commit
        App->>Sec: Roll back staged journal (restore previous keys or remove)
        App->>Pref: Remove backup_restore_pending
    end
```

### 2.5 Retroactive Session Anchoring & Deterministic Chronological Replay

Users can log backdated sessions, edit historical sets weeks in the past, delete logs, or swap cycle days (`swapCycleDays` in [`src/utils/scheduleTimeUtils.js`](../src/utils/scheduleTimeUtils.js), which materializes session overrides `s<dayA>` and `s<dayB>` without mutating numeric template cycle keys `1..N`).

- **Calendar-Safe Timestamp Anchoring (`scheduleTimeUtils.js`):**
  - `toLocalDateStr` and `formatDisplayDate` normalize local dates while correcting Buddhist Era calendar offsets (`rawYear > 2400 ? rawYear - 543 : rawYear`) and constructing local midnight/noon `Date(year, month - 1, day, 12, 0, 0, 0)` objects to eliminate UTC timezone day-shift bugs.
  - `resolveHistoricalDateForDay` anchors `targetDay < trueDay` to existing committed workout logs within 45 days, or projects backward from the nearest logged upper historical `programDay` ($t_{\text{day}} < d < \text{trueDay}$) so rest/gap days never collide onto dates owned by adjacent sessions.
  - `prepareBackdatedSessionCommit` converts active drafts, commits pending logs onto `targetTimestamp`, sanitizes prior XP against `previousLogs.length * 2000 + 1000`, and automatically backfills intermediate scheduled rest days (`id: rest-YYYY-MM-DD-...`) up to `min(diffCalendarDays, cycleLength)`.

Whenever historical logs are added, edited, excluded, or deleted, [`replayAllTimeDependentState`](../src/utils/timeConsistentReplay.js) deterministically reconstructs the entire physiological, strength, endurance, and gamification state from committed logs:

```mermaid
flowchart LR
    Logs["Committed Logs<br/>(sorted by timestamp ASC, index)"] --> P1["Pass 1: Initial Biological Pool Replay<br/>(14-day window -> per-set discounts D_i)"]
    P1 --> Enrich["Enrich Historical Sets<br/>(attach missing pre-set discount D_i)"]
    Enrich --> P2["Pass 2: Exercise Progression Replay<br/>(Rolling K_pers + 1eRM EMA + Brzycki PR + MHE)"]
    Enrich --> P3["Pass 3: Endurance Profile Replay<br/>(7-day Vol + Riegel 5K & CS EMA)"]
    P2 --> P4["Pass 4: Grounded Biological Pool Replay<br/>(re-run with updated user1RM & runProfile)"]
    P3 --> P4
    P2 --> P5["Pass 5: Anti-Farming XP Reconciliation<br/>(day_YYYY-MM-DD dedup + Peak XP Cap)"]
```

Key mathematical rules in [`timeConsistentReplay.js`](../src/utils/timeConsistentReplay.js):
1. **Intra- vs. Inter-Session Pool Stepping (`replayBiologicalPools`):** Consecutive logs on the same local date within $3\text{ hours}$ ($3 \times 3600 \times 1000\text{ ms}$) are treated as the same session, enforcing a minimum $240\text{ s}$ inter-exercise recovery step whenever `pools.sessionWorkLoad > 0`. Multi-session gaps advance pools continuously by exact $\Delta t$ and reset `sessionWorkLoad = 0`. Daily readiness penalties (`applyReadinessToPools`) are applied only during logs matching `readinessDateStr` and factored back out afterward so temporary sleep/stress penalties never permanently mutate subsequent days.
2. **Chronological 1eRM EMA & Detraining Reset (`replayExerciseProgression`):**
   - Evaluates working sets ($w > 0$, $1 \le r \le 20$, $\text{RPE} \ge 7.0$ or `isPerfectMatch`, excluding `warmup`, `drop`, `myo`, `partial`).
   - Snaps directly to $E_{\text{best}}$ on cold start (`preLog1RM === 0`), first empirical session, detrained return ($\Delta t \ge 14\text{ days}$), or $>15\%$ capacity drop (`preLog1RM > bestE1RM * 1.15`).
   - Otherwise updates working 1RM via an RPE-stratified asymmetric EMA that never lags upward breakthroughs:
     $$E_t = \max\!\Big(E_{\text{best}},\; \alpha(\text{RPE}) \cdot E_{\text{best}} + \big(1 - \alpha(\text{RPE})\big) E_{t-1}\Big), \quad \alpha(\text{RPE}) = \begin{cases} 0.35 & \text{RPE} \ge 8.5 \\ 0.25 & 7.0 \le \text{RPE} < 8.5 \\ 0.10 & 5.0 \le \text{RPE} < 7.0 \\ 0.05 & \text{RPE} < 5.0 \end{cases}$$
3. **Endurance 5K & Critical Speed Replay (`replayEnduranceProfile`):**
   - Sums trailing 7-day endurance distance into `weeklyVol`.
   - For run sessions ($d \ge 1\text{ km}$, $T_{\text{min}} > 0$), estimates equivalent 5K time via Riegel's fatigue exponent ($1.06$):
     $$\hat{T}_{5\text{K}} = T_{\text{min}} \cdot \left(\frac{5}{d}\right)^{1.06}$$
   - Updates `fiveKTime` (clamped to $[12, 60]\text{ min}$) when $\hat{T}_{5\text{K}} < T_{5\text{K}}$ or $\text{RPE}_{\text{session}} \ge 7.5$ using $\alpha = 0.25$ ($\text{RPE} \ge 8.5$) or $\alpha = 0.15$ ($\text{RPE} < 8.5$), deriving Critical Speed ($\text{m/s}$) at $93\%$ of mean 5K velocity:
     $$\text{CS} = 0.93 \cdot \frac{5000}{60 \cdot T_{5\text{K}}}$$
4. **Anti-Farming XP Deduplication (`reconcileRetroactiveXP`):** Unifies `sessionId` per calendar date (`day_YYYY-MM-DD`), keeping only the highest-scoring log (`scoreWorkoutLogForDedup`: $\sum (\mathbb{I}_{\text{RPE} \ge 7} \cdot 50 + w \cdot r)$) per `(date, liftKey)` and deduplicating identical endurance signatures. Preserves historical `previousPeakXP` only within the anti-spoofing plausibility envelope $\max(1.5 \cdot \text{XP}_{\text{groundTruth}} + 3000,\; 2000 \cdot N_{\text{cleanLogs}} + 1000)$.

---

## 3. Coupled Autoregulation Solver, RPE Confidence Curve & 1eRM Engine

**Primary Sources:**
- [`src/utils/helpers.js`](../src/utils/helpers.js)
- [`src/components/ExerciseCard.jsx`](../src/components/ExerciseCard.jsx)

### 3.1 $C^1$-Smooth Brzycki–Exponential Intensity Curve & Exact Algebraic Inverse

Classical linear Brzycki ($1 - \frac{r-1}{36}$) collapses to zero/negative intensity at high reps, whereas hyperbolic Epley ($\frac{1}{1 + r/30}$) causes explosive rep-target jumps on small load reductions above 12 reps. StrengthOpti implements a **$C^1$-continuous piecewise Brzycki–Exponential intensity curve** [`getBlendedIntensity(effectiveReps, K)`](../src/utils/helpers.js) over effective reps-to-failure $r_{\text{eff}} = r + \max(0, 10 - \text{RPE})$ with $K = \max(20, K_{\text{val}})$ (default $K = 36$ for compounds, $\min(33, K_{\text{base}})$ for low-CNS/axial isolations where $\text{CNS} \le 0.4 \land \text{Axial} \le 0.2$):

$$I(r_{\text{eff}}, K) = \begin{cases} 1.0 & r_{\text{eff}} \le 1 \\[6pt] \max\!\left(0.05,\; 1 - \min\!\left(0.95,\; \dfrac{r_{\text{eff}} - 1}{K}\right)\right) & 1 < r_{\text{eff}} \le 12 \\[10pt] \max\!\left(0.05,\; I_{12} \cdot \exp\!\left(-\dfrac{r_{\text{eff}} - 12}{\tau}\right)\right) & r_{\text{eff}} > 12 \end{cases}$$

where the splice anchor $I_{12}$ and decay constant $\tau$ are chosen to match both value ($C^0$) and first derivative ($C^1$, $\frac{\partial I}{\partial r_{\text{eff}}} = -\frac{1}{K}$) at $r_{\text{eff}} = 12$:

$$I_{12} = \max\!\left(0.15,\; 1 - \frac{11}{K}\right), \qquad \tau = \max\!\big(6,\; K \cdot I_{12}\big)$$

Its exact closed-form algebraic inverse [`getEffectiveRepsFromRatio(loadRatio, K)`](../src/utils/helpers.js) for load ratio $\rho \in (0.05, 1.0)$ is:

$$I^{-1}(\rho, K) = \begin{cases} 1 + K(1 - \rho) & \rho \ge I_{12} \\[6pt] 12 + \tau \ln\!\left(\dfrac{I_{12}}{\rho}\right) & \rho < I_{12} \end{cases}$$

### 3.2 Tri-Directional Coupled Set Prescription Solver

Given running fresh-equivalent session 1eRM $E_{\text{run}}$, pre-set biological pool capacity discount $D_i \in [0.55, 1.0]$, personalized endurance constant $K$, and plate increment $\Delta w$ (default $2.5\text{ kg}$), [`helpers.js`](../src/utils/helpers.js) and [`ExerciseCard.jsx`](../src/components/ExerciseCard.jsx) form a strictly bijective solver triad over effective set capacity $E_{\text{eff},i} = E_{\text{run}} \cdot D_i$:

1. **Demonstrated 1eRM (`calculateE1RM`):**
   $$\text{e1RM}(w, r, \text{RPE}, K) = \frac{w}{\max\!\big(0.05,\; I(r + \max(0, 10 - \text{RPE}), K)\big)}$$
2. **Forward Load Prescription (`calculateLoadFrom1RM`):**
   $$w_{\text{raw}} = E_{\text{eff},i} \cdot \max\!\big(0.1,\; I(r + \max(0, 10 - \text{RPE}), K)\big), \qquad w_{\text{load}} = \Delta w \cdot \text{round}\!\left(\frac{w_{\text{raw}}}{\Delta w}\right)$$
3. **Inverse Rep Prescription (`calculateRepsFrom1RM`, locked $w$ and $\text{RPE}$):**
   $$r_{\text{sug}} = \text{clamp}_{[1, 30]}\!\Big(\text{round}\!\big(I^{-1}(w / E_{\text{eff},i},\, K) - \max(0, 10 - \text{RPE})\big)\Big)$$
4. **Inverse RPE Prescription (`calculateRPEFrom1RM`, locked $w$ and $r$, quantized to $0.5\text{ RPE}$):**
   $$\text{RPE}_{\text{sug}} = \text{clamp}_{[5.0, 10.0]}\!\left(\frac{1}{2}\,\text{round}\!\Big(2 \cdot \big(10 - (I^{-1}(w / E_{\text{eff},i},\, K) - r)\big)\Big)\right)$$

In [`ExerciseCard.jsx`](../src/components/ExerciseCard.jsx), when a user edits only `weight` on a working set (within outlier bounds $[0.25 \cdot E_{\text{anchor}}, 1.50 \cdot E_{\text{anchor}}]$, relaxed to $0.12 \cdot E_{\text{anchor}}$ on detrained return) while leaving both `reps` and `rpe` blank, the **coupled multi-variable branch** first solves `sugReps` around `programTargetRPE` and then re-solves `sugRPE` at that integer `sugReps` so integer rep rounding is reflected in the displayed RPE target.

**Competitive vs. Optimization 1eRM Separation:**
- **Social / Leaderboard PRs (`calculateCompetitive1RM`):** Uses strict RPE-agnostic Brzycki $w \cdot \frac{36}{37 - r}$ ($r < 37$), preventing "fake RPE 10" or sandbagged RIR inflation on community leaderboards.
- **Longitudinal Engine 1eRM (`calculateOptimization1RM`):** Snaps to `targetE1RM` when `isPerfectMatch` holds on low-rep top sets ($r \le 5$ and $\frac{|\text{rawE1RM} - \text{targetE1RM}|}{\text{targetE1RM}} \le 0.04$) to eliminate plate-quantization jitter, and applies bounded pre-exercise fatigue preservation $\min\!\big(E_{\text{preSessionBase}},\, \text{rawE1RM} / \max(0.75, D_{\text{set }1})\big)$ so accessories performed after heavy compounds do not spiral downward.

### 3.3 Sports-Science RPE Signal-Fidelity & Rep-Reliability Model

Grounded in RIR estimation error studies (Zourdos et al. 2016; Helms et al. 2016; Hackett et al.), [`calculateRPEConfidence(rpe, reps)`](../src/utils/helpers.js) weights every logged set by both proximity-to-failure fidelity and rep-range structural signal-to-noise ratio. Clamping $\text{RPE}_{\text{clean}} \in [5.0, 10.0]$ and $\text{RIR} = 10.0 - \text{RPE}_{\text{clean}}$:

$$C_{\text{RPE}}(\text{RIR}) = \max\!\big(0.25,\; 1.0 - 0.10 \cdot \text{RIR} - 0.015 \cdot \text{RIR}^2\big)$$

$$W_{\text{rep}}(r, \text{RPE}_{\text{clean}}) = \begin{cases} 0.80 & r = 1 \land \text{RPE}_{\text{clean}} < 9.5 \\ 1.00 & 2 \le r \le 6 \;\lor\; (r = 1 \land \text{RPE}_{\text{clean}} \ge 9.5) \\ \max\!\big(0.40,\; 1.0 - 0.05(r - 6)\big) & r > 6 \end{cases}$$

$$W_{\text{obs}} = \text{round}_4\!\big(C_{\text{RPE}}(\text{RIR}) \cdot W_{\text{rep}}(r, \text{RPE}_{\text{clean}})\big)$$

| Logged RPE | Implied RIR | $C_{\text{RPE}}$ Signal Fidelity | Physiological Interpretation |
| :---: | :---: | :---: | :--- |
| **10.0** | $0.0$ | **1.0000** (100%) | Absolute concentric failure boundary |
| **9.5** | $0.5$ | **0.9463** (~95%) | Near-maximal top set |
| **9.0** | $1.0$ | **0.8850** (~89%) | Heavy top-set benchmark |
| **8.5** | $1.5$ | **0.8163** (~82%) | High-fidelity working set |
| **8.0** | $2.0$ | **0.7400** (74%) | Primary working-set benchmark (default fallback when RPE omitted) |
| **7.5** | $2.5$ | **0.6563** (~66%) | Moderate working effort |
| **7.0** | $3.0$ | **0.5650** (~57%) | Minimum autoregulation working-set threshold |
| **6.0** | $4.0$ | **0.3600** (36%) | Low-effort / speed work |
| **$\le$ 5.0** | $\ge 5.0$ | **0.2500** (25%) | Clamped warm-up / feeler floor |

### 3.4 Empirical-Bayes Personalized Rep-Endurance Calibration ($K_{\text{pers}}$)

Individual muscle-fiber typology and limb leverage shift a lifter's multi-rep decay constant $K$. StrengthOpti isolates intrinsic rep endurance from acute intra-session fatigue via two paired estimators (`K_MODEL_VERSION = 2` in [`src/utils/helpers.js`](../src/utils/helpers.js)):

1. **Dual-K Isolation & Exact Implied-$K$ Inversion (`solveImpliedKFromObservation`):**
   - Samples **strictly the first unfatigued hard working set** of each session ($r \ge 3$, $\text{RPE} \ge 7.0$, $r_{\text{eff}} \in [4.5, 16.0]$, load ratio $\rho \in (0.50, 0.93)$), dividing out pre-set fatigue discount ($E_{\text{base,eff}} = E_{\text{base}} \cdot D_1$).
   - For $r_{\text{eff}} \le 12$, inverts $I(r_{\text{eff}}, K)$ analytically: $K_{\text{implied}} = \frac{r_{\text{eff}} - 1}{1 - \rho}$. For $r_{\text{eff}} > 12$, executes 14-iteration bisection over $K \in [20, 60]$ where $I(r_{\text{eff}}, K)$ is strictly monotonic.
2. **60-Day Batch Empirical-Bayes Shrinkage (`calculatePersonalizedK`):**
   - Anchors $\max\text{e1RM}$ solely on low-rep sets ($r \le 6$) over the trailing 60 days, computes confidence-weighted mean $\bar{K}$ clamped to $[24, 36]$ (isolation) or $[24, 46]$ (compound), and shrinks toward `defaultK` using prior variance $\sigma_{\text{prior}}^2 = 25.0$ and sample variance $s^2$ (floored at $4.0$):
     $$W_{\text{Bayes}} = \text{clamp}_{[0.05, 0.85]}\!\left(\frac{N \sigma_{\text{prior}}^2}{N \sigma_{\text{prior}}^2 + \max(4.0, s^2)}\right), \qquad K_{\text{final}} = \text{round}\!\big(W_{\text{Bayes}} \bar{K} + (1 - W_{\text{Bayes}}) K_{\text{default}}\big)$$
3. **$O(1)$ Recursive Trait Regime Lock (`updateRollingK`):**
   - Shrinks each single-session observation (`shrunkImpliedK` $= 0.80 K_{\text{implied}} + 0.20 K_{\text{default}}$) and transitions after 6 calibrated sessions into a quasi-static regime with a **$\pm 2.0$ plate-quantization deadband** (`Math.abs(shrunkImpliedK - prevK) <= 2.0` $\implies$ zero drift) and an annealed gain $\gamma$:
     $$\gamma = \begin{cases} \text{clamp}_{[0.06, 0.32]}\!\left(\dfrac{W_{\text{obs}}}{N_{\text{prev}} + 2.5}\right) & N_{\text{prev}} < 6 \\[10pt] \text{clamp}_{[0.008, 0.03]}\!\left(\dfrac{0.25 \, W_{\text{obs}}}{N_{\text{prev}} + 12.0}\right) & N_{\text{prev}} \ge 6 \end{cases}$$

### 3.5 Intra-Session `runningSession1RM` Adaptation & Monotonic Working-Set Ceilings

Inside [`ExerciseCard.jsx`](../src/components/ExerciseCard.jsx), sets $i = 0 \dots M-1$ are resolved sequentially in a coupled forward pass starting from $E_{\text{run}}^{(0)} = E_{\text{base}} + \Delta E_{\text{MHE}}$:

1. **Fresh-Equivalent De-Discounting:** When set $i$ is completed ($1 \le r_i \le 20$, $\text{RPE}_i \ge 7.0$ or uncalibrated cold start), its raw implied 1eRM is divided by the pre-set pool discount $D_i$ so subsequent sets are never double-discounted:
   $$E_{\text{implied},i} = \frac{\text{e1RM}(w_i, r_i, \text{RPE}_i, K)}{D_i}, \qquad \Delta_i = E_{\text{implied},i} - E_{\text{run}}^{(i)}$$
2. **Asymmetric Intra-Session `runningSession1RM` Update:**
   - **Uncalibrated Cold Start (`!hasEmpiricalHistory && !isColdStartCalibrated`):** Snaps directly to $E_{\text{implied},i} \in [2.5, 800]\text{ kg}$.
   - **Exact Prescription Match (`isPerfectMatch`: $|w_i - w_{\text{sug}}| < 0.1$, $|r_i - r_{\text{prog}}| < 0.1$, $|\text{RPE}_i - \text{RPE}_{\text{prog}}| \le 0.5$):** Holds $E_{\text{run}}^{(i+1)} = E_{\text{run}}^{(i)}$ steady.
   - **Overperformance ($\Delta_i > 0.5\text{ kg}$):** Scales upward by confidence $g_{\uparrow} = \min(1.0, 0.85 \cdot W_{\text{obs}})$, bounded by single-set jump ceiling $E_{\text{ceil}} = \max(1.15 E_{\text{run}}^{(i)}, E_{\text{run}}^{(i)} + 10.0)$:
     $$E_{\text{run}}^{(i+1)} = \max\!\Big(E_{\text{run}}^{(i)},\; \min\!\big(E_{\text{ceil}},\; E_{\text{run}}^{(i)} + g_{\uparrow} \Delta_i\big)\Big)$$
   - **Direct First-Set Downregulation vs. Damped Subsequent Dips ($\Delta_i \le 0.5\text{ kg}$):** If the very first working set underperforms (`!hasCalibratedWorkingSet && (userRPE >= 7.5 || isDetrainedReturn || userWeight < suggestion.load - 0.1)`), `runningSession1RM` **snaps directly downward** to $\max(E_{\text{floor}}, E_{\text{implied},i})$ so sets $2\dots M$ immediately prescribe realistic loads instead of clinging to a stale peak. On already-calibrated subsequent sets ($i > 0$), dips are damped via $g_{\downarrow} = \min(0.85, \max(0.45, 0.85 W_{\text{obs}}))$ (further capped to $\min(0.55, 0.65 W_{\text{obs}})$ if inter-set rest was unmeasured):
     $$E_{\text{run}}^{(i+1)} = \max\!\big(E_{\text{floor}},\; E_{\text{run}}^{(i)} + g_{\downarrow} \Delta_i\big)$$
3. **Monotonic Working-Set Load & Rep Guardrails:**
   - **Load Ceiling:** For consecutive non-modifier working sets ($i > 0$), if $r_{\text{calc},i} \ge r_{\text{eff},i-1}$ and no feeler/progression exemption applies ($\text{RPE}_{i-1} < 7.5$, $E_{\text{run}}$ calibrated upward by $>0.05\text{ kg}$, $\text{RPE}_{\text{calc},i} > \text{RPE}_{i-1} + 0.05$, or longer rest recovered $D_i > D_{i-1} + 0.005$), suggested load is capped: $w_{\text{sug},i} \le w_{\text{eff},i-1}$.
   - **Rep Ceiling:** At equal or heavier load ($w_{\text{active},i} \ge w_{\text{eff},i-1} - 0.1$) and equal or lower effort ($\text{RPE}_{\text{eff},i} \le \text{RPE}_{\text{eff},i-1} + 0.1$), suggested reps cannot exceed the prior set ($r_{\text{sug},i} \le r_{\text{eff},i-1}$); if clamped and RPE was not manually locked, `sugRPE` is re-solved at the capped rep count.

---

## 4. Biological Fatigue Budgets & Moving-Horizon Progression Engine (MHE)

**Primary Sources:**
- [`src/utils/fatigue/biologicalBudgets.js`](../src/utils/fatigue/biologicalBudgets.js)
- [`src/utils/mhe/mheProgression.js`](../src/utils/mhe/mheProgression.js)
- [`src/utils/mhe/lmSolver.js`](../src/utils/mhe/lmSolver.js)
- [`src/utils/mhe/scalars.js`](../src/utils/mhe/scalars.js)
- [`src/utils/mhe/scalarMatrix.js`](../src/utils/mhe/scalarMatrix.js)
- [`src/utils/mhe/demographicPriors.js`](../src/utils/mhe/demographicPriors.js)

### 4.1 Seven-Compartment Physiological Reserve Kinetics

[`biologicalBudgets.js`](../src/utils/fatigue/biologicalBudgets.js) (`MODEL_VERSION = 2`) models neuromuscular readiness as seven continuous reserve pools $R \in [0.01, 1.0]$ (four local per-muscle maps across 21 anatomical muscles + three systemic scalars), grounded in $^{31}\text{P}$-MRS phosphocreatine resynthesis and resistance-training recovery literature (Harris et al. 1976; Bogdanis et al. 1995/1996; Moran-Navarro et al. 2017):

| Compartment | Scope | Constant (`BIOLOGICAL_CONSTANTS`) | Base $\tau_0$ | Time Multiplier | Physiological Mechanism |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `excitability[m]` | Per-Muscle | `TAU_EXCITABILITY_SEC` | $13.0\text{ s}$ | $0.5 + 0.5\,\tau_{\text{fastMult}}$ | Sarcolemmal $\text{Na}^+/\text{K}^+$ pump & acute ATP transient ($\alpha_{\text{exc}} = 0.90$) |
| `pcr[m]` (Lower) | Per-Muscle | `TAU_PCR_LOWER_SEC` | $44\text{ s}$ | $\tau_{\text{fastMult}} / A_{\text{aero}}$ | Lower-body phosphocreatine resynthesis ($\alpha_{\text{pcr}} = 3.10$) |
| `pcr[m]` (Upper) | Per-Muscle | `TAU_PCR_UPPER_SEC` | $76\text{ s}$ | $\tau_{\text{fastMult}} / A_{\text{aero}}$ | Upper-body phosphocreatine resynthesis ($\alpha_{\text{pcr}} = 3.10$) |
| `metabolic[m]` | Per-Muscle | `TAU_METABOLIC_SEC` | $465\text{ s}$ ($7.75\text{ m}$) | $0.5\,\tau_{\text{slowMult}} + 0.5\,\tau_{\text{fastMult}}$ | Intracellular $\text{H}^+ / \text{P}_{\text{i}} / \text{Ca}^{2+}$ E-C coupling clearance |
| `structural[m]` | Per-Muscle | `TAU_STRUCTURAL_SEC` | $62{,}316\text{ s}$ ($17.31\text{ h}$) | $\tau_{\text{slowMult}}$ | Glycogen resynthesis & myofibrillar EIMD (~25% deficit remaining @ 24h) |
| `cnsAcute` | Systemic | `TAU_CNS_ACUTE_SEC` | $445\text{ s}$ ($7.42\text{ m}$) | $\tau_{\text{fastMult}}$ | Acute motor-unit firing rate & group III/IV afferent transient |
| `cnsChronic` | Systemic | `TAU_CNS_CHRONIC_SEC` | $45{,}540\text{ s}$ ($12.65\text{ h}$) | $\tau_{\text{slowMult}}$ | Autonomic / supraspinal central fatigue (~15% remaining @ 24h) |
| `axial` | Systemic | `TAU_AXIAL_SEC` | $94{,}320\text{ s}$ ($26.20\text{ h}$) | $\tau_{\text{slowMult}}$ | Spinal disc compression & paraspinal bracing (~40% remaining @ 24h) |

Higher aerobic Critical Speed ($\text{CS}$, $\text{m/s}$) accelerates mitochondrial oxidative PCr resynthesis via $A_{\text{aero}} = \text{clamp}_{[0.85, 1.25]}(0.85 + 0.05 \cdot \text{CS})$.

### 4.2 Exact Semigroup Acidosis-Modulated PCr & Excitability Recovery

Intracellular acidosis ($d_{\text{meta}}(t) = 1 - R_{\text{meta}}(t) = d_{\text{meta},0} e^{-t/\tau_{\text{meta}}}$) slows instantaneous PCr and excitability recovery rates according to the non-autonomous ODE:

$$\frac{d D(t)}{dt} = -\frac{D(t)}{\tau_0 \big(1 + \alpha \, d_{\text{meta},0} \, e^{-t / \tau_{\text{meta}}}\big)}$$

Rather than taking Euler approximations that drift across irregular rest splits, [`advancePools`](../src/utils/fatigue/biologicalBudgets.js) evaluates the **exact closed-form analytical integral** over any $\Delta t \ge 0$ (with $k = \alpha \, d_{\text{meta},0}$, where $\alpha_{\text{pcr}} = 3.10$ and $\alpha_{\text{exc}} = 0.90$):

$$\Delta t_{\text{eff}}(\Delta t) = \Delta t + \tau_{\text{meta}} \ln\!\left(\frac{1 + k \, e^{-\Delta t / \tau_{\text{meta}}}}{1 + k}\right), \qquad R(\Delta t) = \text{clamp}_{[0.01, 1.0]}\!\Big(1 - D_0 \exp\!\big(-\Delta t_{\text{eff}}(\Delta t) / \tau_0\big)\Big)$$

Because $\Delta t_{\text{eff}}$ is the exact antiderivative of the time-varying hazard rate, `advancePools` satisfies the **exact semigroup invariant** $\text{advance}(\text{advance}(S, t_1), t_2) \equiv \text{advance}(S, t_1 + t_2)$ to floating-point machine precision across arbitrary rest-timer ticks or multi-day gaps.

### 4.3 Multiplicative Multi-Pathway Depletion & Pre-Set Capacity Discount

On set completion, [`depletePoolsFromSet`](../src/utils/fatigue/biologicalBudgets.js) computes normalized failure proximity $u_{\text{rpe}} = \text{clamp}_{[0.04, 1.05]}\!\left(\frac{\text{RPE} - 3.5}{6.5}\right)$, global trainee scaling $G = \frac{M_{\text{exp}} \cdot \eta_{\text{lift}}}{W_{\text{cap}}}$ (`EXP_MOD_MAP`: `beg`/`nov` $1.15$, `int` $1.00$, `adv` $0.88$, `elite` $0.82$), and central recruitment feedback $A_{\text{central}} = 1 + 0.45(1 - R_{\text{cnsChronic}}) + 0.50(1 - R_{\text{cnsAcute}})$:

- **Local Dual-Pathway Structural & Metabolic Depletion:** Combines metabolic volume EIMD ($0.0185 \, u_{\text{rpe}}^{1.85} (r/8)^{0.85} I^{0.50}$) with high-force IIx sarcomeric strain ($0.0145 \, I_{\text{strain}}^{6.5} u_{\text{rpe}}^{3.5}$, smoothly saturated above $I = 1.0$ via $1 + 0.025\tanh(\frac{I - 1}{0.025})$), amplified locally by pre-existing acidosis/glycogen deficit ($1 + 1.45(1 - R_{\text{meta},m}) + 0.85(1 - R_{\text{struct},m})$).
- **Henneman High-Threshold Motor-Unit CNS Gate:** Supraspinal `cnsAcute` drain scales with rate-coding tension $I_{\text{strain}}^{1.85}$ multiplied by a normalized zero-anchored sigmoid surge over $h = I_{\text{strain}}^{6.4} u_{\text{rpe}}^{3.6}$ (`firingRateSurge` $= 1 + 0.60 h + 7.30 \, \text{htGate}(h)$) plus Group III/IV metabolic afferent feedback.
- **Absolute Barbell Load Axial Compression (`AXIAL_KG_EXPONENT = 0.62`):** Spinal bracing drain scales with actual external/system mass anchored at $100\text{ kg}$:
  $$S_{\text{axial}}(W_{\text{kg}}) = \left(\frac{\text{clamp}_{[20, 400]}(W_{\text{kg}})}{100}\right)^{0.62}$$

Before each set, [`computePoolDiscount`](../src/utils/fatigue/biologicalBudgets.js) maps current deficits $d_c = 1 - R_c$ into the capacity multiplier $D \in [0.55, 1.0]$ (`DISCOUNT_FLOOR = 0.55`):

1. **Per-Muscle Buffered PCr + Hill Acidosis + Synergism Deficit:**
   $$\delta_{\text{local},m} = \underbrace{0.125\,d_{\text{pcr},m} + 0.19\,d_{\text{pcr},m}^2}_{\text{buffered PCr}} + \underbrace{0.040\,d_{\text{meta},m} + 0.140\,\frac{d_{\text{meta},m}^{2.5}}{d_{\text{meta},m}^{2.5} + 0.10^{2.5}} + 0.56\,d_{\text{meta},m}d_{\text{pcr},m}}_{\text{Hill }\text{H}^+/\text{P}_{\text{i}}\text{ saturation + PCr}\times\text{H}^+\text{ synergism}} + 0.50\,d_{\text{struct},m}$$
2. **Prime-Mover Bottleneck Blend ($62\%/38\%$):** Blends footprint-weighted mean $\bar{\delta}_{\text{local}}$ with peak prime-mover deficit $\max_m \delta_{\text{local},m}$ so minor synergists never dilute primary mover exhaustion:
   $$\delta_{\text{local,eff}} = 0.62\,\bar{\delta}_{\text{local}} + 0.38\,\max_m \delta_{\text{local},m}, \qquad \delta_{\text{exc,eff}} = 0.62\,\bar{d}_{\text{exc}} + 0.38\,\max_m d_{\text{exc},m}$$
3. **Smooth Hyperbolic Tangent Floor Saturation:**
   $$\delta_{\text{raw}} = \big(\delta_{\text{local,eff}} + \delta_{\text{cns}} + \delta_{\text{axial}}\big)\cdot \eta_{\text{lift}}^{0.55}, \qquad D_{\text{base}} = 1 - 0.45\tanh\!\left(\frac{\delta_{\text{raw}}}{0.45}\right)$$
   $$D = \text{clamp}_{[0.55, 1.0]}\!\Big(D_{\text{base}} \cdot \big(1 - 0.26\,\delta_{\text{exc,eff}}\,\eta_{\text{lift}}^{0.35}\big)\Big)$$

To preserve backward compatibility with 2D dashboard heatmaps, `projectPoolsToLegacyFatigue` projects pool deficits onto legacy coordinates: $\text{peripheral}[m] = 58\,d_{\text{struct},m} + 6.5\,d_{\text{meta},m} + 1.2\,d_{\text{pcr},m}$, $\text{cns} = 28\,d_{\text{cnsChronic}} + 3.5\,d_{\text{cnsAcute}}$, and $\text{axial} = 24\,d_{\text{axial}}$.

### 4.4 Tracking-Failure-Resilient Rest Gating & Huber-Regularized Levenberg–Marquardt Identification

Real-world gym rest timers suffer from accidental double-taps and forgotten running clocks. [`resolveEffectiveRest`](../src/utils/fatigue/biologicalBudgets.js) sanitizes every rest interval before pool advancement and parameter fitting:
- Never infers rest from passive wall-clock keystroke timestamps.
- Rejects accidental short taps ($< 10\text{ s}$ on working sets; $< 5\text{ s}$ on `drop`/`myo`/`rest_pause` sets), falling back to deterministic `targetRestSec` (`reliableForTauFit: false`).
- Clamps forgotten timers $> 900\text{ s}$ (`REST_MAX_SANE_SEC`) to $900\text{ s}$ physiological recovery credit while flagging `restSource: 'clamped_outlier'` and `reliableForTauFit: false`.

Across a rolling buffer of 24 committed multi-set session traces (`extractSessionCalibrationTrace`), [`updateBiologicalParams`](../src/utils/fatigue/biologicalBudgets.js) jointly identifies `workCapacity` $\in [0.65, 1.60]$, `tauFastMult` $\in [0.55, 1.75]$, and per-lift `liftEta[k]` $\in [0.65, 1.55]$ using the custom zero-dependency **Active-Set Box-Constrained Levenberg–Marquardt solver** ([`solveLM` in `src/utils/mhe/lmSolver.js`](../src/utils/mhe/lmSolver.js)):

- **Quantization SNR & Huber Residuals:** Each set $i \ge 1$ observation ratio $y_i = \text{clamp}_{[0.45, 1.25]}(\text{e1RM}_i / E_{\text{anchor},1})$ is weighted by $w_i = W_{\text{obs},i} \cdot \left(1 + \left(\frac{4\,\Delta w}{w_{\text{kg},i}}\right)^2\right)^{-1}$ and exponential trace recency $e^{-0.06(N_{\text{buf}} - 1 - t)}$, passed through a root-Huber loss (`huberScale` with $\delta = 0.045$) and Tikhonov priors (`0.072` on `workCapacity`, `0.032` on `tauFastMult`, `0.145` Huber prior + zero-mean centering penalty on `liftEta`).
- **Strict Identifiability Gate for `tauFastMult`:** `tauFastMult` is unlocked in the LM parameter vector **only** when cumulative verified timer weight $\ge 1.5$, at least two distinct $15\text{ s}$-bucketed rest durations exist with $(\max t_{\text{rest}} - \min t_{\text{rest}}) \ge 45\text{ s}$ and $\min t_{\text{rest}} \le 120\text{ s}$, and—when multiple `liftEta` scales are active—within-lift rest contrast holds so between-lift schedule differences cannot masquerade as PCr kinetic shifts.
- **Two-Timescale Trait Stabilization:** After the initial 18 calibration updates ($s = \max(0, N_{\text{upd}} - 17)$), trainable conditioning (`workCapacity`, `tauFastMult`) retains a chronic mesocycle learning rate $\beta_{\text{wc}} = \max(0.10, \frac{\beta_0}{1 + 0.15 s})$, while innate biomechanical leverage (`liftEta[k]`) anneals into a quasi-static regime $\beta_{\eta} = \max(0.02, \frac{\beta_0}{1 + 0.45 s})$ with a $\pm 0.03$ deadband for $s \ge 4$.

### 4.5 PCSA Biomechanical Scalar Matrix & Dual-Pipeline Moving-Horizon Estimator

To cold-start accessory 1RMs and bound genetic asymptotes across 100+ movements, [`scalars.js`](../src/utils/mhe/scalars.js) maps canonical lifts via `SCALAR_MATRIX` (e.g., `front_squat: 0.85`, `leg_press: 1.73`, `rdl: 0.98`, `incline_bench: 0.82`, `ohp: 0.65`, `lateral_raise: 0.192` relative to parent `squat`, `deadlift`, or `bench`). For any unrecognized or community-created exercise, [`deriveMuscleVectorScalar(muscles, cns)`](../src/utils/mhe/scalars.js) dynamically computes a bounded capacity scalar $C_m \in [0.15, 2.0]$ from physiological cross-sectional area baselines (`MUSCLE_PCSA_CAPACITIES`) modulated by CNS compound vs. isolation kinematics:

$$C_m = \text{clamp}_{[0.15, 2.0]}\!\left(\frac{\sum_{k} \text{Cap}_{\text{kinematic}}(k, \text{CNS}) \cdot \text{pct}_k}{\sum_{k} \text{pct}_k}\right)$$

Longitudinal between-session strength progression is governed by [`processSession` in `src/utils/mhe/mheProgression.js`](../src/utils/mhe/mheProgression.js) over a Moving-Horizon FIFO window of $N = 15$ sessions:

```mermaid
stateDiagram-v2
    [*] --> Linear: Cold Start (N < 3) or Initial Phase
    Linear --> Exponential: N_clean >= 3, 0 <= slope < velocityThreshold,<br/>latestZ > 20kg, residualCertainty >= 0.40
    Exponential --> Linear: Regressed < 93% of Window Peak<br/>OR (Detrained >= 14d & trueVelocity <= 0)
    Linear --> Linear: Detrained Re-Anchor (>= 14d & < 92% Median)<br/>Clears FIFO & resets startingStrength
```

1. **IPF Population Priors & Physiological Box Bounds (`calculatePhysiologicalSmaxBounds`):** Queries consolidated IPF powerlifting demographic percentiles (`getBaselinePriors` / `DEMO_TABLE` by sex, age, bodyweight/BMI) scaled by $C_m$ to establish $S_{\text{prior}}$, lower bound $S_{\text{lower}} = \max(S_{\text{curr}}, S_0) + 0.1$, and upper bound $S_{\text{upper}}$ capped by $1.15\,S_{\text{prior}}$ (or $1.20\,S_{\text{curr}}$ for lifters already exceeding $S_{\text{prior}}$).
2. **Residual Standard Error & Certainty Metric:** Over $N_{\text{clean}} \ge 3$ median-filtered window points $(t_i, z_i)$, OLS slope $m$ and residual standard error $\text{RSE} = \sqrt{\frac{\sum (z_i - \hat{z}_i)^2}{\max(1, N_{\text{clean}} - 2)}}$ yield observation certainty against target noise $\sigma_{\text{target}} = \max(2.0,\; 0.02\,\bar{z})$:
   $$R_{\text{cert}} = \text{clamp}_{[0.05, 1.0]}\!\left(\frac{1}{1 + (\text{RSE} / \sigma_{\text{target}})^2}\right)$$
3. **Dual Coupled Levenberg–Marquardt Asymptotic Pipelines:** Once slope decelerates below `VELOCITY_THRESHOLDS` (`squat: 0.40`, `deadlift: 0.35`, `bench: 0.25`, `ohp: 0.15`, `other: 0.20` kg/session) with $R_{\text{cert}} \ge 0.40$:
   - **Pipeline 2 (Global Genetic Asymptote):** Fits $S_{\text{glob}}(t) = S_{\max,\text{glob}} - (S_{\max,\text{glob}} - S_{\text{trans}})e^{-k_{\text{glob}}(t - t_{\text{trans}})}$ regularized toward demographic prior $S_{\text{prior}}$ with Tikhonov weight $\lambda_{\text{reg}} = 0.2$.
   - **Pipeline 1 (Local Autoregulated Trajectory):** Fits $S_{\text{loc}}(t) = S_{\max,\text{loc}} - (S_{\max,\text{loc}} - S_{\text{start}})e^{-k_{\text{loc}}(t - t_0)}$ soft-coupled to Pipeline 2's anchor $S_{\max,\text{glob}}$ with $\lambda_{\text{loc}} = 0.01$, projecting $t_{\text{next}} = t_{\text{last}} + 1$.
4. **Certainty-Gated Session Overload (`calculateOverloadIncrement`):** Shrinks raw MHE delta $\Delta_{\text{raw}} = \hat{S}_{\text{next}} - E_{\text{base}}$ toward conservative micro-progression $g_{\text{cons}} = \max(0.5,\; 0.01 E_{\text{base}})$ by certainty $R_{\text{cert}}$ ($\Delta_{\text{gated}} = R_{\text{cert}}\Delta_{\text{raw}} + (1 - R_{\text{cert}})g_{\text{cons}}$), strictly bounded to $[-5\%, +5\%]$ of $E_{\text{base}}$.

---

## 5. Continuous 3D Physique Morphing & Procedural Gym Pipeline

**Primary Sources:**
- [`src/utils/avatar/gymStatsEngine.js`](../src/utils/avatar/gymStatsEngine.js)
- [`src/utils/avatar/adaptivePhysique.js`](../src/utils/avatar/adaptivePhysique.js)
- [`src/utils/avatar/muscleScores.js`](../src/utils/avatar/muscleScores.js)
- [`src/utils/avatar/avatarStore.js`](../src/utils/avatar/avatarStore.js)
- [`src/avatar/continuousAvatarLoader.js`](../src/avatar/continuousAvatarLoader.js)
- [`src/avatar/championBody.js`](../src/avatar/championBody.js)
- [`src/avatar/peakSurface.js`](../src/avatar/peakSurface.js)
- [`src/avatar/headBuilderLoader.js`](../src/avatar/headBuilderLoader.js)
- [`src/avatar/faceShapes.js`](../src/avatar/faceShapes.js)
- [`src/avatar/portrait.js`](../src/avatar/portrait.js)
- [`src/avatar/sharedDracoLoader.js`](../src/avatar/sharedDracoLoader.js)
- [`src/avatar/gym_asset_pipeline.js`](../src/avatar/gym_asset_pipeline.js)
- [`src/avatar/batchEquipment.js`](../src/avatar/batchEquipment.js)

### 5.1 Proven-Max Hardware Integrity & 21-Muscle Volume-Landmark Hypertrophy Engine

The 3D Gym strictly separates **physical equipment plates** from **anatomical hypertrophy**:

- **Proven-Max Rule (`computeProvenMaxes` in [`gymStatsEngine.js`](../src/utils/avatar/gymStatsEngine.js)):** Barbell racks and dumbbells in the 3D gym never use estimated 1eRM projections. They scan committed, non-excluded lift logs for strictly verified barbell Squat ($\le 600\text{ kg}$), barbell Bench Press ($\le 450\text{ kg}$), barbell Deadlift ($\le 600\text{ kg}$), and single-Dumbbell ($\le 200\text{ kg}$) sets where `completed !== false`, `weight > 0`, and `reps >= 1`.
- **21-Muscle Volume-Landmark & Myonuclear Memory Model ([`adaptivePhysique.js`](../src/utils/avatar/adaptivePhysique.js), [`muscleScores.js`](../src/utils/avatar/muscleScores.js)):**
  Every valid working set ($1 \le r \le 45$, $\text{RPE} \ge 5$ when logged, non-warmup) credits fractional anatomical stimulus doses across the frozen 21-muscle vector `MUSCLES`:
  `['chest', 'front_delt', 'side_delt', 'rear_delt', 'traps', 'sternocleidomastoid', 'biceps', 'triceps', 'forearms', 'lats', 'rhomboids', 'erectors', 'core', 'obliques', 'glutes', 'quads', 'hamstrings', 'adductors', 'calves', 'abductors', 'hip_flexors']`.
  - **Saturating Weekly Effective Dose & Frequency Bonus:** Within each 7-day training week (`weekOf(day) = floor((day - 4) / 7)`), cumulative fractional sets $s$ across $d$ distinct training days follow diminishing volume-landmark returns normalized to 8 sets/week with up to $+28\%$ multi-day frequency distribution credit:
    $$W(s, d) = \frac{1 - e^{-s / 6}}{1 - e^{-8 / 6}} \cdot \Big(1 + 0.14\,\min\!\big(2,\, \max(0, d - 1)\big)\Big)$$
  - **7-Day Free Detraining Buffer & Myonuclear Muscle Memory:** Idle gaps $\le 7\text{ days}$ incur zero decay; longer layoffs decay readiness via $\text{decay}(\Delta t_{\text{idle}}) = (2/7)^{\max(0, \Delta t_{\text{idle}} - 7)/23}$ (retaining exactly $50\%$ visual size at 30 idle days via $0.3 + 0.7 \cdot \text{decay}(30) = 0.5$). Cumulative lifetime units $U$ build permanent myonuclear memory $M = 1 - e^{-U/58}$ that accelerates readiness rebound ($R \leftarrow 1 - (1 - R)e^{-\Delta u(1 + M)/5.5}$) without inflating $U$.
  - **Chronic Size vs. Acute Condition & Single-Pass Donor Floors:**
    $$H = 1 - e^{-U / 58}, \quad F = 1 - e^{-U / 5.5}, \quad P = \min\!\big(100,\; 60H + 40F + 0.5\max(0, 60H + 40F - 90)\big)$$
    $$\text{Size}_m = \min\!\left(100,\; P + \frac{3\,B_m}{100}\min(1, U/12)\right)(0.3 + 0.7 R)(0.3 + 0.7\,\text{idle}), \qquad \text{Condition}_m = 100 \, R \cdot F \cdot \text{idle}$$
    A single pass over earned scores applies a $25\%$ regional floor (`upper`, `trunk`, `lower`) and anatomical stabilizer links (`links`, e.g., `forearms` $\ge 0.60\,\text{mean}(\text{biceps}, \text{lats})$, `adductors` $\ge 0.65\,\text{mean}(\text{quads}, \text{glutes})$) without recursive growth amplification. Regional averages map to discrete 1..10 steps (`scoreToStep`) and physique balance badges (`Skip-Leg-Day Alert` at $\Delta \ge +3$, `Leg Specialist` at $\Delta \le -3$, `Balanced Physique` within $\pm 1$).

### 5.2 Sparse CSR Morph Evaluation, Cavity Occlusion & Seam Normal Welding

Standard WebGL/Three.js GPU morph target textures allocate a dense full-mesh layer for every morph target (which would require a 33+ layer 3D float texture per avatar in a multi-visitor gym). [`championBody.js`](../src/avatar/championBody.js) replaces dense GPU morphs with a **sparse CPU CSR morph evaluator**:

1. **Sparse Compaction (`compact`):** On first load (`prepareChampion`), each glTF `morphAttributes.position` buffer is scanned once to extract only non-zero vertex displacements into compact `{ offsets: Uint32Array, vectors: Float32Array }` arrays stored in a `WeakMap` keyed by immutable source geometry, after which `g.morphAttributes = {}` frees all dense GPU morph buffers.
2. **Normalized Per-Vertex Cavity Occlusion (`_cavity`):** Precomputes Euclidean morph displacement magnitude $\|\mathbf{v}_{k,j}\|_2$ per muscle target, normalized across overlapping muscles at shared vertices so `poseChampion` dynamically deepens inter-muscular sulci (`cavity.array[i / 3] -= w * amount[j]`), modulating PBR roughness (`mix(0.84, 0.57, smoothstep(0.032, 0.10, vColor.r))`) and diffuse occlusion in `champion-skin-v2`.
3. **Partial Head/Body Snapshot Caching & UV-Seam Normal Welding:** Since welded head vertices sit at the tail of the GLB (`start` index), `poseChampion` caches the posed neck/head rest slice `state.rest` so facial slider or expression edits skip re-evaluating all 21 body muscle morphs. After `computeVertexNormals()`, duplicated UV-boundary vertices identified via `_sourceid` pairs (`seams`) sum and re-normalize their shared normals so zero UV-seam lighting discontinuities appear under studio spotlights.

### 5.3 Peak Edition Muscle-Fibre & Vascularity Surface Displacement

On the `edition = 'peak'` continuous sculpt, [`peakSurface.js`](../src/avatar/peakSurface.js) streams a compact binary study (`male.bin` / `female.bin`, header `[version=1, vertices, stride=31, count]`) plus dual $1024 \times 1536$ surface maps (`vesselMap` relief/vein atlas + `fibreMap` striation grain):

- **Per-Vertex Anatomical Gating:** For each studied vertex $v$ with 21-muscle regional weights $W_{v,k}$ (`records[j + 10 + k]`), local development $d_v = \sum_{k=0}^{20} m_k W_{v,k}$ and conditioning $c_v = \sum_{k=0}^{20} \tilde{c}_k W_{v,k}$ pass through cubic Hermite smoothsteps $\mathcal{S}(x, x_0) = t^2(3 - 2t)$ where $t = \text{clamp}_{[0,1]}\!\left(\frac{x - x_0}{1 - x_0}\right)$:
  $$\text{def}_v = \mathcal{S}(d_v, 0.36)\cdot(0.45 + 0.55\,c_v), \qquad \text{vasc}_v = S_{\text{vasc}} \cdot \mathcal{S}(d_v, 0.56) \cdot c_v^2$$
- **Geometric Lift & View-Space Screen-Derivative Normal Perturbation:** Displaces vertex position along its stored anatomical crest normal by $\text{lift}_v = \text{def}_v \cdot h_{\text{def},v} + \text{vasc}_v \cdot h_{\text{vasc},v}$ and passes `(u, v, vasc_v * mask, def_v * mask)` via `attribute vec4 detail` to `champion-peak-v1`. In the fragment shader, projected crest and fibre slopes are transformed into view-space surface gradients using screen-space partial derivatives (`dFdx(-vViewPosition)`, `dFdy(-vViewPosition)`, `dFdx(mm)`, `dFdy(mm)`), preserving crisp muscle striations and subsurface blue-tinted vein sheen (`vec3(0.79, 0.90, 0.96)`) through arbitrary mesh deformations.

### 5.4 Parametric Facial Morphing, Singleton Draco WASM Pooling & Bit-Packed `g2:` Wire Tokens

- **Multi-Tier Facial & Expression Rig ([`headBuilderLoader.js`](../src/avatar/headBuilderLoader.js), [`faceShapes.js`](../src/avatar/faceShapes.js), [`portrait.js`](../src/avatar/portrait.js)):**
  - The parametric MPFB2/MakeHuman head (`head_base.glb`) exposes **14 glTF morph targets**—12 user-adjustable `HEAD_MORPH_SLIDERS` (`masculine`, `feminine`, `head_square`, `head_round`, `jaw_wide`, `chin_strong`, `cheekbones`, `nose_wide`, `nose_long`, `eye_size`, `mouth_wide`, `lips_full` over $[-0.4, 1.0]$ or $[0, 1.0]$) plus automatic throat-socket adaptation targets (`neck_thick` / `neck_width_x`, `neck_depth_z`, `neck_back_trap` driven by `neck_anchors.json`) and 11 swappable 3D hairstyles (`HAIR_STYLES_3D`).
  - Continuous Champion avatars extend those 12 primary sliders with **28 bilateral/unilateral fine facial sculpt controls** (`FACE_DETAILS` in [`faceControls.json`](../src/utils/avatar/faceControls.json), decoded from quantized `Int8Array` sparse binary banks with `0 < step < 0.00016`) and **4 portrait expressions** (`EXPRESSIONS = ['neutral', 'smile', 'smirk', 'focused']` encoded in $0.1\text{ mm}$ `Int8Array` deltas alongside 4-channel `_faceblend` cheek warmth, lip pigment, and skin sheen).
  - Custom `onBeforeCompile` shaders render neutral-sclera eyes with a dark limbal ring and dual-island softbox corneal glints (`gym-eyes-v1`) and luminance-preserving hair/brow strand tinting (`gym-hair-v1`).
- **App-Wide Singleton Draco WASM Decoder Pool ([`sharedDracoLoader.js`](../src/avatar/sharedDracoLoader.js)):** `getSharedDracoLoader('/draco/gltf/')` enforces a single preloaded `DRACOLoader` instance capped at `setWorkerLimit(2)` across body, head, and visitor controllers so multi-avatar scenes never spawn redundant WASM worker pools on mobile memory budgets.
- **Bit-Packed `g2:` Cloud Sync Token ([`encodeGymAvatarToken` in `avatarStore.js`](../src/utils/avatar/avatarStore.js)):** Serializes the entire 3D avatar and gym hardware state into a URL-safe Base64 string (`g2:<base64url>`):
  - **Bytes `0..35` (36-byte Core Header):** Version `2`, bit-packed gender + head-enabled + 4-bit hairstyle + 2-bit expression, 4-bit hair/eye palette indices, 8-bit skin tone, 12 quantized primary face morph bytes, packed 4-bit `upperStep`/`lowerStep`, four big-endian `uint16` half-kilogram ($0.5\text{ kg}$ precision) proven maxes (`squatKg`, `benchKg`, `deadliftKg`, `maxDumbbellKg`), rank badge ID (`1..255`), league tier & standing, and 8-byte upper/lower hypertrophy breakdown.
  - **Optional Extensions:** `0x4d` (`'M'`) version `1` (+23 bytes for 21 `muscleScores`) or version `2` (+44 bytes adding 21 `muscleCondition` bytes), plus `0x46` (`'F'`) face-detail suffix (+30 bytes encoding all 28 `FACE_DETAILS` sliders at $0.01$ resolution)—totalling at most **110 raw bytes** (~150 ASCII chars).

### 5.5 Mass-Conserving Procedural PBR Gym Equipment & World-Matrix GPU Instancing

[`gym_asset_pipeline.js`](../src/avatar/gym_asset_pipeline.js) procedurally synthesizes physically accurate 3D gym stations driven by the lifter's `provenMaxes`:
- **Mass–Volume Conserving Parametric Dumbbells (`createParametricDumbbell`):** Keeps ergonomic knurled chrome handle dimensions invariant ($130\text{ mm}$ length, $32\text{ mm}$ diameter, $1.1\text{ kg}$ mass) while solving single-head volume $V_{\text{head}} = \frac{\max(0.5, (W - 1.1)/2)}{\rho_{\text{eff}}}$ at composite steel/urethane density $\rho_{\text{eff}} = 5800\text{ kg/m}^3$, clamping radius $R \in [45\text{ mm}, 115\text{ mm}]$ via $0.042 + 0.026\,m_{\text{head}}^{0.36}$ and deriving exact axial width $L = \max(0.024,\; \frac{V_{\text{head}}}{\pi R^2})$.
- **Greedy IWF Olympic Plate Decomposition (`decomposeBarbellLoad`):** Solves exact per-sleeve plate stacks from $(W_{\text{total}} - 20)/2$ across `[25, 20, 15, 10, 5, 2.5, 1.25]` kg IWF specs with procedural $512 \times 512$ embossed diffuse + bump typography caps (`ProceduralMaterialRegistry`, deterministic LCG seed `1337`) and $1.5\text{ mm}$ axial collar spacing.
- **Spline-Swept Powerlifting Belt & Rigid GPU Instancing (`batchEquipment.js`):** Extrudes a $13\text{ mm} \times 100\text{ mm}$ IPF-spec leather cross-section along a 64-segment closed elliptical `CatmullRomCurve3` with overlapping buckle tongue. Static station meshes sharing `(geometry.uuid, material.uuid, castShadow, receiveShadow)` are automatically collapsed into `THREE.InstancedMesh` batches via relative world-matrix transforms $\mathbf{M}_{\text{root}}^{-1}\mathbf{M}_{\text{node}}$ in [`batchEquipment`](../src/avatar/batchEquipment.js).

---

## 6. GPS Endurance Engine, Privacy-Zone Trimming & Hybrid DEM Elevation

**Primary Sources:**
- [`src/utils/gpsEngine.js`](../src/utils/gpsEngine.js)
- [`src/utils/routeCompression.js`](../src/utils/routeCompression.js)
- [`src/utils/elevationService.js`](../src/utils/elevationService.js)
- [`src/components/RunTracker.jsx`](../src/components/RunTracker.jsx)

### 6.1 Quality Gate, 2D Kinematic Kalman Filter & Asymmetric Auto-Pause State Machine

Raw mobile GNSS streams route through a three-stage real-time pipeline in [`src/utils/gpsEngine.js`](../src/utils/gpsEngine.js):

1. **Physical Plausibility & Teleport Gate (`GpsQualityGate`):**
   - Rejects fixes exceeding horizontal accuracy thresholds ($25.0\text{ m}$ for the first 3 native cold-lock fixes, tightening to $20.0\text{ m}$ thereafter; $150.0\text{ m}$ in desktop browser dev mode).
   - Rejects non-positive timestamp deltas ($\Delta t \le 0$) and multipath teleport spikes where Haversine implied velocity exceeds `SPORT_CONFIGS[sport].maxSpeedMs`:

| Modality | `maxSpeedMs` | `pauseSpeedMs` | `resumeSpeedMs` | `pausePaceThreshold` | `defaultSplitKm` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Run** | $12.0\text{ m/s}$ ($43.2\text{ km/h}$) | $0.35\text{ m/s}$ | $0.55\text{ m/s}$ | $22.0\text{ min/km}$ | $1.0\text{ km}$ |
| **Walk** | $3.5\text{ m/s}$ ($12.6\text{ km/h}$) | $0.60\text{ m/s}$ | $0.85\text{ m/s}$ | $22.0\text{ min/km}$ | $1.0\text{ km}$ |
| **Cycle** | $32.0\text{ m/s}$ ($115.2\text{ km/h}$) | $1.40\text{ m/s}$ | $1.80\text{ m/s}$ | — | $5.0\text{ km}$ |
| **Hike** | $4.5\text{ m/s}$ ($16.2\text{ km/h}$) | $0.45\text{ m/s}$ | $0.70\text{ m/s}$ | $25.0\text{ min/km}$ | $1.0\text{ km}$ |
| **Row** | $7.5\text{ m/s}$ ($27.0\text{ km/h}$) | $0.50\text{ m/s}$ | $0.70\text{ m/s}$ | $20.0\text{ min/km}$ | $1.0\text{ km}$ |
| **Swim** | $3.0\text{ m/s}$ ($10.8\text{ km/h}$) | $0.30\text{ m/s}$ | $0.50\text{ m/s}$ | $30.0\text{ min/km}$ | $0.5\text{ km}$ |

2. **2D Kinematic Kalman Filter (`GpsKalmanFilter`):**
   Maintains scalar isotropic position variance $P_t$ with measurement noise $R_t = \max(\text{accuracy}_t, 1.0)^2$ and state-dependent process noise $q = 2.5\text{ m}^2/\text{s}$ when moving vs. $q = 0.05\text{ m}^2/\text{s}$ when stationary (eliminating traffic-light coordinate wander):
   $$P_t^{-} = P_{t-1} + \max(\Delta t, 0.1)\cdot q, \qquad K_t = \frac{P_t^{-}}{P_t^{-} + R_t}$$
   $$(\hat{\phi}_t, \hat{\lambda}_t) = (\hat{\phi}_{t-1}, \hat{\lambda}_{t-1}) + K_t\big((\phi_t, \lambda_t) - (\hat{\phi}_{t-1}, \hat{\lambda}_{t-1})\big), \qquad P_t = (1 - K_t)P_t^{-}$$_
3. **Asymmetric Auto-Pause State Machine (`AutoPauseTracker`):**
   Triggers auto-pause after `pauseDebounceTicks = 2` consecutive ticks where $v < v_{\text{pause}}$, $P_{\text{pace}} \ge P_{\text{pauseThreshold}}$, or sudden traffic-stop pace surge ($\Delta P \ge +6.0\text{ min/km} \land P \ge 16.0\text{ min/km}$), rolling back $2\text{ s}$ of stationary debounce from `movingTime`. Resumes **instantly** on `resumeDebounceTicks = 1` tick at $v \ge v_{\text{resume}}$ (crediting $+2\text{ s}$ startup moving time) and reconciles screen-lock/pocket OS suspension gaps via `reconcileBackgroundGap(gapSeconds, impliedSpeedMs)`.

### 6.2 Randomized 200–400m Privacy-Zone Trimming with Loop Re-Entry Defense

Before any GPS route can be shared to `community_routes`, [`trimRoutePrivacyZones`](../src/utils/routeCompression.js) and [`prepareCommunityRoute`](../src/utils/routeCompression.js) strip residential/workplace endpoints with multi-layer geometric verification:

```mermaid
flowchart TD
    Raw["Raw 1Hz GPS Track (N >= 4)"] --> Rand["Draw Independent Buffers<br/>B_start, B_end ~ Uniform[200m, 400m]<br/>(+1m quantization safety margin)"]
    Rand --> Ends["Trim Cumulative Head (< B_start+1)<br/>& Tail (< B_end+1); Require >= 150m"]
    Ends --> Loop["Loop & Switchback Re-Entry Scan:<br/>Reject ANY interior point within (B_start+1) of P_0<br/>or (B_end+1) of P_{N-1}; keep longest continuous span"]
    Loop --> Check1{"Longest Span >= 150m?"}
    Check1 -- No --> Abort["Throw Safe-Share Error<br/>(Zero Coordinates Transmitted)"]
    Check1 -- Yes --> DP["Adaptive Douglas-Peucker + 1e5 Polyline Encode"]
    DP --> Verify["Decode Actual Transmitted Polyline:<br/>Verify ALL vertices & ALL line segments<br/>keep pointToPolylineDistance >= B_start, B_end"]
    Verify -- Breach --> Abort
    Verify -- Safe --> Out["Emit Safe Public Route Payload"]
```

Crucially, **naive head/tail path-distance trimming fails on multi-lap loops or out-and-back switchbacks** that pass past the runner's front door mid-run. `trimRoutePrivacyZones` scans every candidate interior point $p_i$ ($i \in [\text{startIdx}, \text{endIdx}]$) against direct geodesic distance to both raw endpoints $p_0$ and $p_{N-1}$, resetting `currentStart = i + 1` whenever a re-entry occurs and returning **only the single longest continuous non-breaching sub-stretch** (never stitching across a deleted privacy zone). Finally, `prepareCommunityRoute` decodes the `1e5`-quantized, Douglas–Peucker-simplified string and verifies that **neither rounded vertices nor simplified chord shortcuts** pass within $B_{\text{start}}$ of $p_0$ or $B_{\text{end}}$ of $p_{N-1}$.

### 6.3 Iterative Stack-Based Douglas–Peucker Simplification & Google Polyline Compression

- **Zero-Recursion Iterative Simplifier (`douglasPeucker` in [`routeCompression.js`](../src/utils/routeCompression.js)):** Uses an explicit array stack `[[0, n - 1]]` and a `Uint8Array(n)` retention bitmap (safe for $50{,}000+$ points without call-stack overflow), evaluating perpendicular segment distance in local equirectangular meters ($111{,}132.95\text{ m/deg}$ latitude, $111{,}412.84\cos\bar{\phi}\text{ m/deg}$ longitude).
- **Adaptive Tolerance Relaxation (`compressRoute`):** Starts at $\varepsilon_0 = 2.5\text{ m}$ and iteratively relaxes $\varepsilon \leftarrow \min(20.0,\; 1.5\,\varepsilon)$ for up to 8 passes whenever vertex count exceeds `maxPoints = 500` (targeting ~300–500 points), then delta-encodes coordinates at $10^{-5}\text{ deg}$ (~$1.1\text{ m}$) resolution via the Google Encoded Polyline algorithm (`encodePolyline`), achieving **~97% payload reduction** (~$1.5\text{ KB}$ per route; `decodePolyline` enforces a hard `32,768`-char / `5,000`-point DoS cap).

### 6.4 Virtual Ghost Pacer, 25m Start/Finish Gates & 35m Off-Route Hysteresis

During guided route navigation in [`src/components/RunTracker.jsx`](../src/components/RunTracker.jsx):
- **Start & Finish Gate Activation (`isWithinGate`):** Start timing arms within a **$25.0\text{ m}$ radius** of `(start_lat, start_lng)`; finish completion arms within **$25.0\text{ m}$** of `(end_lat, end_lng)` only after accumulated distance reaches **$\ge 85\%$** of `route.distance_meters` (preventing premature finish triggers on loops where start and finish are nearby).
- **35m / 10s Off-Route Hysteresis:** Computes perpendicular cross-track distance $d_{\perp} = \text{pointToPolylineDistance}(p_{\text{user}}, \mathcal{P})$. `isOffRoute` activates only when $d_{\perp} > 35.0\text{ m}$ continuously for $\ge 10{,}000\text{ ms}$, clearing immediately once $d_{\perp} \le 35.0\text{ m}$.
- **Virtual Ghost Pacer & Split Interpolation:** Projects the pacer along the polyline at $d_{\text{ghost}}(t) = t_{\text{moving}} \cdot \frac{1000}{60 \cdot P_{\text{ghost}}}$ via `interpolatePositionAtDistance`, reporting live meter delta $\Delta d = \text{round}(1000\,d_{\text{runner}} - d_{\text{ghost}})$, while `interpolateSplit` linearly interpolates exact split timestamps and altitudes across integer kilometer crossings.

### 6.5 Hybrid Offline-First DEM Bilinear Interpolation, Zero-Leakage Open-Meteo Fallback & Minetti GAP

Mobile GPS altitude suffers $\pm 15\text{–}30\text{ m}$ vertical multipath drift. [`elevationService.js`](../src/utils/elevationService.js) and [`gpsEngine.js`](../src/utils/gpsEngine.js) resolve terrain grade and elevation gain via a three-tier hierarchy:

1. **Bundled Offline City DEM Bilinear Grids (`CityDemGrid`):** High-resolution offline `/dem/{city}.json` grids for `REGIONAL_ZONES` (**Tokyo** $40\text{ m}$, **Hamburg** $12\text{ m}$, **Munich** $520\text{ m}$, **Varna** $35\text{ m}$) evaluate elevation completely offline via 2D bilinear interpolation over grid cell $(r_0, c_0)$ with fractional offsets $(f_r, f_c)$:
   $$z(\phi, \lambda) = (1 - f_r)\big((1 - f_c)v_{00} + f_c v_{01}\big) + f_r\big((1 - f_c)v_{10} + f_c v_{11}\big)$$
2. **Zero-Endpoint-Leakage Open-Meteo Fallback (`alignTrackElevation`):**
   - Strictly opt-in (`onlineElevation === true`); defaults to offline recorded altitude.
   - Downsamples tracks to $\ge 80\text{ m}$ spacing ($\le 100$ points), **quantizes coordinates to 3 decimal places (`0.001°` $\approx 111\text{ m}$) first**, and **excludes any sample within $400\text{ m}$ of either raw start or raw end coordinate (including mid-run loop passes)** before querying IndexedDB `elevation_cache_db` (50,000-entry cap, 30-day TTL) or batch-POSTing misses to `api.open-meteo.com/v1/elevation`. Home/endpoint coordinates are never sent over the network.
3. **Slope-Clamped Schmitt-Trigger Elevation Filter (`PeakTroughElevationFilter`):**
   - **Physical Slope & Glitch Limiter:** Clamps per-fix vertical delta to human locomotion trail grade ($28\%$: $\Delta h_{\max} = \min(2.5, \max(0.4, 0.28\,\Delta d))$), clamping extreme $>5.0\text{ m}$ single-fix GPS/underpass glitches to $1.5\text{ m}$ (strictly below the Schmitt barrier).
   - **Directional Schmitt Trigger:** Enforces a **$2.5\text{ m}$ prominence reversal barrier** (`thresholdMeters = 2.5`) across `'flat' | 'ascending' | 'descending'` states so flat coastal promenades register $0.0\text{ m}$ phantom gain while banking 100% of sustained climbs.
4. **Minetti (2002) 5th-Order Grade Adjusted Pace (`calculateMinettiGAP`):** Over a rolling $20\text{–}40\text{ m}$ baseline ($\ge 8\text{ m}$ minimum chord), clamps decimal slope $i \in [-0.30, +0.30]$ and evaluates metabolic running cost ($\text{J}\cdot\text{kg}^{-1}\cdot\text{m}^{-1}$) relative to flat ground $C_r(0) = 3.6$:
   $$C_r(i) = 155.4\,i^5 - 30.4\,i^4 - 43.3\,i^3 + 46.3\,i^2 + 19.5\,i + 3.6, \qquad \text{GAP} = \frac{P_{\text{actual}}}{\text{clamp}_{[0.5, 2.5]}\!\big(C_r(i) / 3.6\big)}$$

---

## 7. Zero-Trust Cloud Sync, Cryptographic Claim-Secret Ownership & Peer Jury Consensus

**Primary Sources:**
- [`src/utils/supabase.js`](../src/utils/supabase.js)
- [`src/utils/backupSecurity.js`](../src/utils/backupSecurity.js)
- [`scripts/harden_security_prelaunch.sql`](../scripts/harden_security_prelaunch.sql)

### 7.1 Strict Consent Gating & SHA-256 `claim_secret` Ownership Across Session Rotations

StrengthOpti uses **passwordless anonymous identities** without email/OAuth PII while remaining completely resilient to mobile WebView `localStorage` eviction or Supabase anonymous JWT subject (`auth.uid()`) rotation:

1. **Zero-Network Opt-In Gate (`hasSocialConsent`):** Until the user explicitly grants `raid_sharing_consent === 'true'` (and neither `cloud_deletion_pending` nor `backup_restore_pending` is active), `getIdentity()` returns the local 64-hex-char CSPRNG `pubkey` without initializing a Supabase Auth session or transmitting a single packet.
2. **Cryptographic Claim-Secret Binding (`private.profile_credentials` & `public.is_pubkey_owner`):**
   - On opt-in, the client generates a persistent 128-bit (32-hex-char) `claim_secret` stored in Android Keystore (`CredentialStorage`) alongside `pubkey`, embedding `{ pubkey, claim_secret }` into Supabase `auth.users.raw_user_meta_data` and mirroring `{ access_token, refresh_token }` into `storage` to self-heal WebView cache clears.
   - Transient offline errors never call `signOut()`; re-authentication occurs only on explicit `401/403` `user_not_found` / `session_not_found` / `bad_jwt` server responses.
   - On first profile registration, the `SECURITY DEFINER` trigger [`bind_profile_claim_secret()`](../scripts/harden_security_prelaunch.sql) clears `NEW.claim_secret_hash := NULL` on `public.profiles`, records `(auth.uid(), pubkey)` in `private.profile_auth_subjects`, and stores the salted verifier inside `private.profile_credentials` (where `REVOKE ALL` blocks `PUBLIC`, `anon`, and `authenticated`):
     $$H_{\text{verifier}} = \text{encode}\!\Big(\text{SHA-256}\big(\texttt{claim\_secret} \mathbin{\|} \texttt{":"} \mathbin{\|} \texttt{pubkey}\big),\; \texttt{'hex'}\Big)$$
   - Every RLS write/read policy delegates ownership verification to `public.is_pubkey_owner(target_pubkey)`, which succeeds if **either** `p.id = auth.uid()` **or** the caller's live JWT `user_metadata` presents the matching `(pubkey, claim_secret)` hashing to `private.profile_credentials.secret_hash` (while rejecting any `auth.uid()` previously bound to a different `pubkey` in `private.profile_auth_subjects`).

### 7.2 Masked Discovery RPCs, Column-Level Grants & Friend Request State Machine

- **Zero Raw Table Enumeration:**
  - `REVOKE ALL` strips default table, column, and `TRUNCATE` privileges across all public tables; `profiles` and `league_standings` are explicitly removed from `supabase_realtime` publications so raw row changes cannot leak via WebSocket broadcasts.
  - Direct `SELECT` on `public.profiles` is restricted by RLS (`"Owners and friends read profiles"`) and explicit column-level grants (omitting `claim_secret_hash`, `gym_id`, `gym_name` from general reads) to the owner or accepted, non-blocked mutual friends (`private.can_read_profile`).
  - Global leaderboards, search, and gym clans query `SECURITY DEFINER` RPCs (`search_masked_profiles`, `get_masked_profiles`, `get_masked_league_standings`), which mask handles via `private.visible_handle` (returning `'Anonymous Lifter'` unless the target is self, opted into `is_gym_visible`, an accepted friend, or an inbound pending requester), reveal `gym_id`/`gym_name` **only** when both viewer and target have `is_gym_visible = true` at the identical `gym_id`, zero out stale prior-month `power_score` values, and project a minimal JSONB summary.
  - Both client (`sanitizeStatsPayload`) and database triggers (`sync_profile_rival_columns`, `guard_league_standings_write`) strip PII (`age`, `sex`, `bodyweight`, `logs`, `notes`), cap `stats_payload <= 32,768 bytes`, clamp `power_score` $\in [0, 250{,}000]$ and `level` $\in [1, 500]$, enforce current-UTC-month writes (`YYYY-MM`), and block multi-tier league spoofing (`abs(new_tier_idx - old_tier_idx) <= 1`).
- **Deadlock-Free Friend Request State Machine (`enforce_friend_request_transitions`):**
  - Before any social write, `private.lock_social_profiles()` acquires `FOR KEY SHARE` locks on referenced `public.profiles` rows in deterministic lexicographical `pubkey` order, serializing cleanly against `FOR UPDATE` locks during account deletion.

```mermaid
stateDiagram-v2
    [*] --> pending: INSERT by sender_pubkey<br/>(is_pubkey_owner(sender) & !pair_blocked)
    pending --> accepted: UPDATE by receiver_pubkey ONLY<br/>(or auto-accept on reciprocal request)
    pending --> [*]: DELETE on Decline by receiver_pubkey<br/>(purges dead row immediately)
    pending --> declined: UPDATE by receiver_pubkey
    declined --> pending: UPDATE by sender_pubkey ONLY<br/>(!pair_blocked)
    accepted --> [*]: DELETE by sender OR receiver<br/>(removeFriendship)
```

### 7.3 3-Peer $\ge 75\%$ Supermajority & Per-Parameter Median (`percentile_cont(0.5)`) Exercise Jury

Community custom exercises prevent leaderboard exploit inflation (e.g., submitting `"Machine Lateral Raise"` with `scalar: 0.05` or `axial: 2.0`) through an immutable PostgreSQL peer-jury state machine ([`cast_exercise_jury_vote` in `scripts/harden_security_prelaunch.sql`](../scripts/harden_security_prelaunch.sql) and [`voteCommunityExercise` in `src/utils/supabase.js`](../src/utils/supabase.js)):

1. **Anti-Duplicate Vote Consolidation:** Submissions are checked against built-in `isCoreExercise` and fuzzy-matched via `getExerciseFingerprint`. Submitting an already-pending exercise consolidates into an `'approve'` vote rather than creating a duplicate row.
2. **Privilege-Separated Trigger Guard (`guard_community_exercise_update`):** Blocks direct `UPDATE` mutations to `status`, `approvals`, `rejections`, `voters`, `voter_calibrations`, or `submitted_by` unless both the transaction-local GUC `current_setting('app.jury_rpc', true) = 'on'` **and** `current_user` matches the `proowner` of `cast_exercise_jury_vote` or `delete_my_cloud_account`. Once `status != 'pending'`, rows become permanently immutable.
3. **Outlier-Proof Continuous Median Calibration (`percentile_cont(0.5)`):**
   - Each approving peer $v$ appends a bounded calibration tuple $\big(\text{cns}_v \in [0.1, 1.0],\; \text{axial}_v \in [0.0, 1.0],\; \text{scalar}_v \in [0.2, 3.0],\; \mathbf{m}_v\big)$ to `voter_calibrations` (`FOR UPDATE` row-locked; authors and repeat voters are rejected).
   - Both SQL (`percentile_cont(0.5) WITHIN GROUP (ORDER BY ...)`) and client (`calculateMedianExerciseParams`, which peak-normalizes each reviewer's muscle vector to $100$ and rejects muscle keys with median $< 5$ or peak ratio $< 10\%$) recompute the exact running median across all approving calibrators:
     $$\hat{\theta}_{\text{consensus}} = \operatorname{median}_{v \in \mathcal{V}_{\text{approve}}}\!\big(\theta_v\big), \quad \theta \in \{\text{cns}, \text{axial}, \text{scalar}, \text{muscles}[k]\}$$
4. **Supermajority Certification & Rejection Thresholds:** Let $A = \text{approvals}$, $R = \text{rejections}$, and $T = A + R$:
   $$\text{status} = \begin{cases} \texttt{'certified'} & A \ge 3 \;\land\; \dfrac{A}{T} \ge 0.75 \\[10pt] \texttt{'rejected'} & R \ge 3 \;\land\; \dfrac{R}{T} > 0.50 \\[6pt] \texttt{'pending'} & \text{otherwise} \end{cases}$$

### 7.4 PBKDF2-SHA256 + AES-256-GCM Encrypted Account Transfers & Atomic GDPR Erasure

- **Two-Tier Backup Security ([`src/utils/backupSecurity.js`](../src/utils/backupSecurity.js)):**
  - **Portable Plaintext Backups (`createBackupJSON(source)`):** Whitelists `TRAINING_SETTINGS`, strips all `PRIVATE_FIELD` keys (`cryptographicIdentity`, `nostrKeys`, `supabaseKeys`, `supabaseSession`, `claim_secret`, tokens, consent flags) and prototype-pollution keys (`depth <= 20`, `MAX_BACKUP_BYTES = 50 MiB`), and clamps every imported set and demographic value to physiological bounds (`weight` $\in [-500, 1500]\text{ kg}$, `1RM` $\in [0, 600]\text{ kg}$).
  - **Authenticated Encrypted Account Transfers (`encryptBackupPayload` / `decryptBackupPayload`):** Requires a $\ge 12$-character passphrase, embeds `cryptographicIdentity` (`64-hex pubkey` + `32-hex claim_secret`), derives a 256-bit key via WebCrypto **`PBKDF2-SHA256` with $310{,}000$ iterations** and a 16-byte CSPRNG salt, and encrypts the payload under **`AES-256-GCM`** with a 12-byte CSPRNG IV.
- **Atomic GDPR Right-to-Erasure (`delete_my_cloud_account` & `deleteCloudAccount`):**
  - Client sets `cloud_deletion_pending = 'true'` and `raid_sharing_consent = 'false'` **before** network calls so background syncs halt immediately and interrupted deletions resume cleanly on retry.
  - Server-side `delete_my_cloud_account(p_pubkey)` locks `auth.users` and `public.profiles` `FOR UPDATE`, deletes all owned rows across `route_efforts`, `community_routes`, `league_standings`, `friend_requests`, `user_blocks`, and pending `community_exercises`, **anonymizes certified peer-jury contributions** (`submitted_by = 'anonymous'`, removing `pk` from `voters` and stripping the `'voter'` key from `voter_calibrations` elements while preserving aggregate exercise physics), deletes `private.profile_credentials`, `private.profile_auth_subjects`, `public.profiles`, and **all historical bound `auth.users` UUIDs**, and asserts `NOT private.has_social_records(pk)` before committing.

---

## 8. Deterministic AI Coach Context Compiler & Schema-Guarded Program Importer

**Primary Sources:**
- [`src/utils/aiCoachExport.js`](../src/utils/aiCoachExport.js)
- [`src/utils/programLoader.js`](../src/utils/programLoader.js)

### 8.1 Privacy-Gated Two-Stage Prompt Compilation

Rather than streaming raw SQLite tables or unredacted JSON dumps to external LLMs, [`aiCoachExport.js`](../src/utils/aiCoachExport.js) compiles a deterministic, token-minimized two-stage coaching protocol (`estimateTokens(text) = ceil(length / 4)`):

1. **Stage 1 — Privacy-Gated Audit & Intake Prompt (`buildTrainingOverview` + `buildCoachSystemPrompt`):**
   - **Opt-In Demographic Redaction:** `includeDemographics` defaults to **`false`**—`sex`, `age`, and `bodyweight` are omitted unless explicitly toggled on by the user.
   - **Token-Bounded Compression:** Deduplicates `logs` + `historicalLogs`, caps active schedule serialization (`formatCompactProgram`) at 14 days (`d1(Upper): Bench Press 4x5@8; ...`), computes trailing window frequency (`windowDays = 28` default, clamped $[1, 365]$), summarizes the top 16 exercises by working-set volume with MHE 1eRM deltas (`e1rm=142.5(+5)`), aggregates endurance mileage/pace/RPE, formats current biological fatigue deficits (`cns`, `axial`, top 5 fatigued muscles, daily readiness), and lists up to the 10 most recent training days.
   - **Multi-Turn Coaching Guardrail:** Instructs the LLM to deliver a candid biomechanical/fatigue audit and ask intake questions in Reply 1, present a human-readable program in Reply 2, and **strictly forbids outputting JSON** until the user pastes the Stage 2 schema prompt (keeping initial context lean and preventing premature cookie-cutter JSON dumps).
2. **Stage 2 — Canonical Exercise-Linked JSON Schema Prompt (`buildProgramJsonPrompt`):**
   - Ranks the lifter's logged and scheduled exercises by empirical frequency (`+1.0` per logged session, `+0.5` per scheduled template slot), merging with `CORE_EXERCISE_NAMES` up to `maxExerciseHints = 30` so the LLM emits exact canonical exercise titles that link cleanly to existing `user1RM` and `mheStates` keys.

### 8.2 Prototype-Pollution/Depth Guards & Deterministic Internal Schedule Adaptation

When the user pastes the chatbot's reply, [`validateAndParseProgramJson`](../src/utils/aiCoachExport.js) and [`adaptProgramToInternal`](../src/utils/programLoader.js) enforce a defense-in-depth validation pipeline before mutating application state:

| Guard Layer | Enforced Bound / Invariant | Security / Engineering Purpose |
| :--- | :--- | :--- |
| **Byte Size Cap** | `MAX_COACH_INPUT = 256 KiB` (`262,144` UTF-8 bytes) | Prevents main-thread JSON parser DoS |
| **Fence Extraction** | `extractJsonFromText` (` ```json ... ``` ` or outer `{...}`) | Tolerates conversational wrapper prose |
| **AST Nesting Depth** | `isWithinDepth(parsed)` (`depth < 12`) | Blocks stack-overflow deeply nested payloads |
| **Prototype Stripper** | Recursive removal of `__proto__`, `constructor`, `prototype` | Eliminates prototype pollution gadgets |
| **Schedule Dimensions** | $\le 52\text{ weeks}$, $\le 7\text{ unique days/wk}$ (`1..7`), $\le 366\text{ total days}$ | Prevents unbounded calendar expansion |
| **Volume & Cardinality** | $\le 32\text{ exercises/day}$, $\le 50\text{ sets/exercise}$, $\le 1{,}000\text{ exercises}$, $\le 10{,}000\text{ sets}$ | Prevents memory exhaustion during set hydration |
| **Field & Scheme Guard** | Rejects raw `setScheme` arrays; `reps`/`rpe` comma-list length must equal `1` or `sets`; `rest_sec` $\in [10, 900]$ | Enforces canonical hydration through `adaptProgramToInternal` |

Once validated, [`adaptProgramToInternal`](../src/utils/programLoader.js) expands scalar or comma-separated `reps` and `rpe` strings (e.g., `"sets": 4, "reps": "1,3,3,3", "rpe": "8,8.5,8.5,8.5"`) into typed `setScheme` objects, automatically classifies lead-in singles (`i === 0 && r === 1 && repsArray.length > 1`) as `'primer'` sets vs. `'work'` sets, pre-populates $2.5\text{ kg}$-rounded target weights from `user1RM` where available, and fills unscheduled gap days `1..maxDay` with explicit `"Rest Day"` entries (`exercises: []`).
