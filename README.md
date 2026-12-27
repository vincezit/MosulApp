# StrengthOpti

**Local-First Hybrid Strength & Endurance Platform — Deterministic Biometric Solvers, Continuous 3D Physique Morphing, Privacy-First GPS Telemetry & Zero-Trust Cloud Sync**

[![Deploy to GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Live%20Showcase-10b981?style=for-the-badge&logo=github)](https://vincezit.github.io/MosulApp/walkthrough.html)
[![Security Hardening](https://img.shields.io/badge/Security-Zero--Trust%20RLS%20%2B%20AES--256--GCM-38bdf8?style=for-the-badge)](./SECURITY_ROLLOUT.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-a855f7?style=for-the-badge)](./LICENSE)

> ### 🚀 Interactive Showcase & Live App
> - **[Interactive app walkthrough](https://vincezit.github.io/MosulApp/walkthrough.html)** — Try sample workouts in the app, explore rest-based recommendations and the 3D gym, and learn how XP, social features and route tracking work. Demo changes are temporary.
> - **[Interactive Fatigue Causal Graph & Sandbox](https://vincezit.github.io/MosulApp/fatigue_sandbox.html)** — Explore the interactive pure-physiology 7-pool causal graph, acidosis-modulated recovery ODEs, and live metric sandbox.
> - **[Live Web App / PWA (`index.html`)](https://vincezit.github.io/MosulApp/)** — Run the full offline-capable React 19 + Vite application directly in the browser (powered by Dexie/IndexedDB).
> - **[Full Engineering Specification (`docs/ARCHITECTURE_AND_MECHANISMS.md`)](./docs/ARCHITECTURE_AND_MECHANISMS.md)** — Complete mathematical derivations, worked numerical traces, ODE proofs, wire formats, and database schemas.

---

## System Architecture

StrengthOpti executes **100% of its physiological, numerical, 3D WebGL, and geospatial pipelines on-device** over a parity-tested SQLite (Android/iOS Capacitor) and Dexie/IndexedDB (Web PWA) dual storage engine. Optional social leaderboards, bilateral friendships, and peer-calibrated exercise definitions cross a **zero-trust PostgreSQL/Supabase boundary** where raw health logs, demographics, and home GPS coordinates never leave the client.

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

---

## Core Engineering Mechanisms

1. **[Coupled Autoregulation Solver, Blended Intensity Curve & $O(1)$ Decoupled Learning](./docs/ARCHITECTURE_AND_MECHANISMS.md#2-coupled-autoregulation-solver-blended-intensity-curve-and-o1-decoupled-learning)**
   <details>
   <summary>Walkthrough preview: C¹ Brzycki–Exponential curve, exact inverse, RIR fidelity & O(1) K / η separation</summary>

   - **$C^1$-Smooth Intensity & Inverse:** Splices linear Brzycki ($e \le 12$) smoothly into a slope-matched exponential tail ($e > 12$) for bijective `(weight, reps, RPE)` solving (`0.5` RPE and `2.5 kg` quantization).
   - **Sports-Science RPE Confidence:** Weights sets via $C_{\text{RPE}}(\text{RIR}) = \max(0.25, 1 - 0.10\cdot\text{RIR} - 0.015\cdot\text{RIR}^2)$ times rep-range SNR $W_{\text{rep}}$.
   - **$O(1)$ Decoupled $K / \eta$ Learning:** Calibrates neuromuscular slope $K_{\text{pers}}$ strictly from unfatigued Set 1 observations ($\pm 2.0$ deadband after 6 sessions) while learning fatigue sensitivity $\eta$ from Sets 2+.
   - **Intra-Session `runningSession1RM` & MHE:** Grounds Set 1 underperformance immediately, enforces monotonic working-set load/rep ceilings, and projects career asymptotes via IPF-bounded Moving-Horizon Levenberg–Marquardt estimation.
   </details>

2. **[7-Pool Biological Fatigue Engine & Acidosis-Modulated Recovery Kinetics](./docs/ARCHITECTURE_AND_MECHANISMS.md#3-7-pool-biological-fatigue-engine-and-acidosis-modulated-recovery-kinetics)**

   ![Pure-Physiology Fatigue Causal Graph](./docs/fatigue_causal_graph.svg)

   **[Interactive Fatigue Causal Graph & Sandbox](https://vincezit.github.io/MosulApp/fatigue_sandbox.html)**

   <details>
   <summary>Walkthrough preview: 7-compartment reserves, FAST vs. SLOW physiology, exact acidosis semigroup & downstream impact</summary>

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

   - **7-Pool Kinetics (`BIOLOGICAL_CONSTANTS`):** Models per-muscle `excitability` (`13.0 s`), `pcr` (`44 s` lower / `76 s` upper), `metabolic` (`465 s`), `structural` (`62,316 s`), plus systemic `cnsAcute` (`445 s`), `cnsChronic` (`45,540 s`), and `axial` (`94,320 s`).
   - **Exact Semigroup Integral:** Evaluates $\Delta t_{\text{eff}} = \Delta t + \tau_{\text{meta}}\ln\!\big(\frac{1 + k e^{-\Delta t/\tau_{\text{meta}}}}{1 + k}\big)$ so acidosis-modulated PCr recovery has zero Euler integration drift across arbitrary rest splits.
   - **Active-Set Box-Constrained LM Solver:** Fits `workCapacity`, rest-contrast-gated `tauFastMult`, and innate `liftEta` using root-Huber residuals ($\delta = 0.045$) and timer-glitch filtering (`10 s`–`900 s`).
   </details>

3. **[Continuous 3D Physique Morphing & Peak Fibre Pipeline](./docs/ARCHITECTURE_AND_MECHANISMS.md#4-continuous-3d-physique-morphing-and-peak-fibre-pipeline)**
   <details>
   <summary>Walkthrough preview: Proven-max plates, 21-muscle hypertrophy, sparse CSR morphs, Peak shaders & 110B g2: tokens</summary>

   - **Proven-Max Hardware Integrity:** 3D barbell plates and dumbbells reflect strictly verified logged sets (`completed !== false`), never estimated 1eRM projections.
   - **Sparse CSR Morph Compaction:** Extracts non-zero glTF morph deltas into `WeakMap` CSR arrays and frees dense GPU morph textures while welding UV-seam normals.
   - **Peak Edition Surface Shader:** Displaces muscle-fibre striations and subsurface vascularity veins via `smoothstep` anatomical gating and view-space screen derivatives (`dFdx`/`dFdy`).
   - **Draco Pool & 110-Byte `g2:` Token:** Caps `DRACOLoader` at 2 workers and bit-packs 12 head morphs, 28 face details, 4 proven maxes (`0.5 kg` precision), and 21 muscle scores/condition into a URL-safe token.
   </details>

4. **[GPS Endurance Engine, 200–400m Privacy-Zone Trimming & Hybrid DEM Elevation](./docs/ARCHITECTURE_AND_MECHANISMS.md#5-gps-endurance-engine-200-400m-privacy-zone-trimming-and-hybrid-dem-elevation)**
   <details>
   <summary>Walkthrough preview: 2D Kalman filter, loop-safe 200–400m privacy trimming, iterative Douglas–Peucker & Minetti GAP</summary>

   - **Randomized Loop-Safe Privacy Trimming:** Draws independent `Uniform[200 m, 400 m]` buffers, rejects mid-run loop passes near endpoints, and re-verifies the `1e5`-quantized polyline before upload.
   - **Iterative Douglas–Peucker:** Explicit stack + `Uint8Array` bitmap shrinks $50{,}000+$ point tracks by ~97% (~`1.5 KB` Google Polylines) with a `32,768`-char / `5,000`-point decode DoS cap.
   - **Ghost Pacer & Off-Route Gate:** Arms Course Records within `25 m` gates at $\ge 85\%$ distance and pauses CR timing on $> 35\text{ m}$ deviations lasting $\ge 10\text{ s}$.
   - **Hybrid Offline DEM & Minetti GAP:** Evaluates bundled city DEM bilinear grids offline (`Tokyo`, `Hamburg`, `Munich`, `Varna`), clamps `28%` grade / `2.5 m` Schmitt triggers, and computes Minetti's 5th-order GAP.
   </details>

5. **[Zero-Trust Cloud Security, Cryptographic `claim_secret` Ownership, 3-Peer Median Jury & Anti-DoS Quotas](./docs/ARCHITECTURE_AND_MECHANISMS.md#6-zero-trust-cloud-security-cryptographic-claim_secret-ownership-3-peer-median-jury-and-anti-dos-quotas)**
   <details>
   <summary>Walkthrough preview: Salted SHA-256 private.profile_credentials, masked RPCs, 3-peer median jury, rate quotas & GDPR erasure</summary>

   - **Claim-Secret Ownership:** Stores salted `SHA-256(claim_secret || ":" || pubkey)` exclusively in `private.profile_credentials` (`REVOKE ALL` from `anon`/`authenticated`), surviving anonymous `auth.uid()` rotations.
   - **Masked Discovery & Bilateral RLS:** `search_masked_profiles` and `get_masked_league_standings` return `"Anonymous Lifter"` until mutual friendship acceptance (`FOR KEY SHARE` locking + receiver-only `pending -> accepted` trigger).
   - **3-Peer $\ge 75\%$ Median Jury:** `cast_exercise_jury_vote` uses `app.jury_rpc = 'on'` GUC + `proowner` checks and computes exact `percentile_cont(0.5)` medians across CNS, axial, scalar, and muscle vectors to defeat troll inflation.
   - **Anti-DoS Quotas & Encrypted Vault:** Enforces per-account hourly/lifetime write caps (`harden_anti_abuse_quotas.sql`) and encrypts account transfers via **`PBKDF2-SHA256` (310k iterations) + `AES-256-GCM`**.
   </details>

6. **[Local-First Dual Storage, Time-Consistent Replay & Deterministic AI Coach Compiler](./docs/ARCHITECTURE_AND_MECHANISMS.md#7-local-first-dual-storage-time-consistent-replay-and-deterministic-ai-coach-compiler)**
   <details>
   <summary>Walkthrough preview: SQLite/Dexie parity, Keystore queue, 5-pass replay, two-stage AI prompt & schema guards</summary>

   - **Storage Parity & Keystore Queue:** Identical async contract across `@capacitor-community/sqlite` and `Dexie` with `__proto__` stripping, serialized `CredentialStorage` migration, and two-phase crash-recoverable account restore.
   - **5-Pass Chronological Replay:** Reconstructs 14-day biological pools, RPE-stratified 1eRM EMAs, Riegel 5K / Critical Speed profiles, and anti-farming XP caps on any backdated edit.
   - **Defense-in-Depth AI Coach Compiler:** Redacts demographics by default (`includeDemographics = false`), caps JSON imports at `256 KiB` and `depth < 12`, and hydrates `primer`/`work` sets deterministically.
   </details>

---

## Local-First & Zero-Trust Security Guarantees

- **Strict Consent & Zero-Leakage Telemetry:** No network requests or anonymous Supabase Auth sessions initialize until explicit user opt-in (`raid_sharing_consent === 'true'`). Raw workout logs, notes, and demographics are stripped client-side (`sanitizeStatsPayload`) and rejected server-side by PostgreSQL triggers.
- **Strict Content Security Policy (CSP):** Both the walkthrough and production surfaces enforce strict CSP boundaries (`default-src 'self'; script-src 'self'; object-src 'none'`).
- **Two-Tier Backups:** Portable JSON exports strip all credentials and session tokens; encrypted account transfers embed `pubkey` + `claim_secret` inside WebCrypto **`PBKDF2-SHA256` (310,000 iterations) + `AES-256-GCM`** envelopes restored via a crash-recoverable two-phase commit.
- **Documentation:** See [`PRIVACY_POLICY.md`](./PRIVACY_POLICY.md) and [`SECURITY_ROLLOUT.md`](./SECURITY_ROLLOUT.md).

---

## Quick Start & Verification

```bash
# 1. Install dependencies deterministically
npm ci

# 2. Start local Vite development server
npm run dev

# 3. Run full security & hardening verification suite
#    (production build, SQL/RLS static + PGlite checks, GPS privacy, AES-256-GCM backups, UI hygiene, AI coach guards)
npm run test:security

# 4. Run live P2P / Supabase round-trip verification (requires configured .env Supabase target)
npm run test:p2p:live
```

### Android Native Build (Capacitor)

```bash
# Build web bundle and sync assets + plugins to Android project
npm run mobile-update

# Assemble debug APK or release AAB
npm run build:apk
npm run build:release
```

---

## License

Released under the [MIT License](./LICENSE) © 2026 Vincent Zitzelsberger (`vincezit`).
