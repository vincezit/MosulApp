# StrengthOpti

**Local-First Hybrid Strength & Endurance Platform — Deterministic Biometric Solvers, Continuous 3D Physique Morphing, Privacy-First GPS Telemetry & Zero-Trust Cloud Sync**

[![Deploy to GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Live%20Showcase-10b981?style=for-the-badge&logo=github)](https://vincezit.github.io/MosulApp/walkthrough.html)
[![Security Hardening](https://img.shields.io/badge/Security-Zero--Trust%20RLS%20%2B%20AES--256--GCM-38bdf8?style=for-the-badge)](./SECURITY_ROLLOUT.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-a855f7?style=for-the-badge)](./LICENSE)

> ### 🚀 Interactive Showcase & Live App
> - **[Interactive Architecture & UI Walkthrough (`walkthrough.html`)](https://vincezit.github.io/MosulApp/walkthrough.html)** — Explore a synchronized split-screen clone of the mobile UI alongside live mathematical formula readouts, 7-pool recovery curves, 3D morph controls, GPS privacy-zone trimming, PostgreSQL RLS tamper simulations, and live WebCrypto `AES-256-GCM` encryption.
> - **[Live Web App / PWA (`index.html`)](https://vincezit.github.io/MosulApp/)** — Run the full offline-capable React 19 + Vite application directly in the browser (powered by Dexie/IndexedDB).
> - **[Full Engineering Specification (`docs/ARCHITECTURE_AND_MECHANISMS.md`)](./docs/ARCHITECTURE_AND_MECHANISMS.md)** — Complete mathematical derivations, ODE proofs, wire formats, and database schemas.

---

## System Architecture

StrengthOpti executes **100% of its physiological, numerical, 3D WebGL, and geospatial pipelines on-device** over a parity-tested SQLite (Android/iOS Capacitor) and Dexie/IndexedDB (Web PWA) dual storage engine. Optional social leaderboards, bilateral friendships, and peer-calibrated exercise definitions cross a **zero-trust PostgreSQL/Supabase boundary** where raw health logs, demographics, and home GPS coordinates never leave the client.

```mermaid
flowchart TB
    subgraph Client["On-Device Local-First Runtime (Capacitor Native + Web PWA)"]
        DB["Dual Storage Engine (Native SQLite / Web Dexie)"]
        KS["Hardware Keystore Queue (CredentialStorage + Session Mirror)"]
        TCR["Time-Consistent Chronological Replay (14d Bio Pools + 1eRM + CS + XP)"]
        AR["Coupled Autoregulation & MHE Solver (C1 Brzycki-Exp + Levenberg-Marquardt)"]
        BIO["7-Pool Biological Fatigue Engine (Exact Acidosis Semigroup + Huber LM Fit)"]
        AV["Continuous 3D Physique & Gym Engine (Sparse CSR Morphs + Peak Fibres + Draco)"]
        GPS["Precision GPS & Hybrid DEM Engine (2D Kalman + Loop Privacy Trim + Minetti GAP)"]
        AIC["Deterministic AI Coach Compiler (2-Stage Token Synthesis + Schema Guard)"]
    end

    subgraph Cloud["Zero-Trust Cloud Boundary (PostgreSQL / Supabase + RLS)"]
        AUTH["Anonymous Auth + SHA-256 claim_secret (private.profile_credentials)"]
        RPC["Masked Discovery & Standings RPCs (search_masked_profiles / visible_handle)"]
        FR["Friend Graph State Machine (FOR KEY SHARE + Receiver-Only Accept)"]
        JURY["Peer Exercise Jury Consensus (>=3 Votes, >=75% Ratio, percentile_cont 0.5)"]
        GDPR["Atomic Account Erasure RPC (delete_my_cloud_account)"]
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

## 7 Core Engineering Mechanisms

1. **[Local-First Dual-Engine Storage & Time-Consistent Replay](./docs/ARCHITECTURE_AND_MECHANISMS.md#2-local-first-dual-engine-storage--time-consistent-replay)**
   <details>
   <summary>Walkthrough preview: SQLite/Dexie parity, serialized Keystore migration, order-independent exercise fingerprinting & 5-pass replay</summary>

   - **Storage Parity:** Identical async contract across `@capacitor-community/sqlite` (native) and `Dexie` IndexedDB (web) over `sets`, `logs`, `user_stats`, `settings`, and `exercises`, stripping `__proto__`/`constructor`/`prototype` during JSON parsing.
   - **Serialized Credential Migration:** Chains `CredentialStorage` reads/writes/deletes onto a Promise queue with read-back verification before purging legacy storage.
   - **Order-Independent Fingerprinting:** Normalizes `"DB Incline Presses"` and `"Incline Dumbbell Press"` into `"dumbbell_incline_press"` via synonym mapping and lexicographical token sorting.
   - **5-Pass Chronological Replay:** Reconstructs 14-day biological pools, RPE-stratified asymmetric 1eRM EMAs, Riegel 5K / Critical Speed endurance profiles, and anti-farming XP caps whenever historical sessions are edited or backdated.
   </details>

2. **[Coupled Autoregulation Solver, RPE Confidence Curve & 1eRM Engine](./docs/ARCHITECTURE_AND_MECHANISMS.md#3-coupled-autoregulation-solver-rpe-confidence-curve--1erm-engine)**
   <details>
   <summary>Walkthrough preview: C¹ Brzycki–Exponential curve, exact algebraic inverse, RIR signal fidelity & empirical-Bayes K calibration</summary>

   - **$C^1$-Smooth Intensity & Inverse:** Splices Brzycki ($r_{\text{eff}} \le 12$) smoothly into an exponential tail ($r_{\text{eff}} > 12$) matching both value and first derivative at $r_{\text{eff}} = 12$ for bijective load, rep, and $0.5\text{-RPE}$ solving.
   - **Sports-Science RPE Confidence:** Weights sets via $C_{\text{RPE}}(\text{RIR}) = \max(0.25, 1 - 0.10\cdot\text{RIR} - 0.015\cdot\text{RIR}^2)$ times rep-range SNR $W_{\text{rep}}$.
   - **Empirical-Bayes $K_{\text{pers}}$:** Isolates unfatigued first working sets over 60 days and shrinks toward $K_{\text{default}}$ with a $\pm 2.0$ plate-quantization deadband after 6 calibrated sessions.
   - **Intra-Session `runningSession1RM`:** Divides completed e1RM by pre-set biological pool discount $D_i$ to prevent double-discounting, snaps directly downward on Set-1 underperformance, and enforces monotonic working-set load/rep ceilings.
   </details>

3. **[Biological Fatigue Budgets & Moving-Horizon Progression Engine (MHE)](./docs/ARCHITECTURE_AND_MECHANISMS.md#4-biological-fatigue-budgets--moving-horizon-progression-engine-mhe)**
   <details>
   <summary>Walkthrough preview: 7-compartment physiological reserves, exact acidosis semigroup, Huber-LM identification & IPF-bounded MHE</summary>

   - **7-Pool Kinetics:** Models per-muscle `excitability` ($13\text{ s}$), `pcr` ($44\text{ s}$ lower / $76\text{ s}$ upper), `metabolic` ($465\text{ s}$), `structural` ($17.31\text{ h}$), plus systemic `cnsAcute` ($445\text{ s}$), `cnsChronic` ($12.65\text{ h}$), and `axial` ($26.20\text{ h}$).
   - **Exact Semigroup Integral:** Evaluates $\Delta t_{\text{eff}} = \Delta t + \tau_{\text{meta}}\ln\!\big(\frac{1 + k e^{-\Delta t/\tau_{\text{meta}}}}{1 + k}\big)$ so acidosis-modulated PCr recovery has zero Euler integration drift across arbitrary rest splits.
   - **Active-Set Box-Constrained LM Solver:** Fits `workCapacity`, rest-contrast-gated `tauFastMult`, and innate `liftEta` using root-Huber residuals ($\delta = 0.045$) and two-timescale trait annealing.
   - **Dual-Pipeline MHE:** Transitions from Linear to Exponential asymptote fitting bounded by IPF demographic priors once velocity decelerates and residual certainty $R_{\text{cert}} \ge 0.40$.
   </details>

4. **[Continuous 3D Physique Morphing & Procedural Gym Pipeline](./docs/ARCHITECTURE_AND_MECHANISMS.md#5-continuous-3d-physique-morphing--procedural-gym-pipeline)**
   <details>
   <summary>Walkthrough preview: 21-muscle volume landmarks, sparse CSR morphs, Peak surface shaders, Draco pooling & 110B g2: tokens</summary>

   - **Proven-Max Hardware Integrity:** 3D barbell plates and dumbbells reflect strictly verified logged sets (`completed !== false`), never estimated 1eRM projections.
   - **Sparse CSR Morph Compaction:** Compacts non-zero glTF morph deltas into `WeakMap` CSR arrays and frees dense GPU morph textures, cutting mobile VRAM usage while welding UV-seam normals.
   - **Peak Edition Surface Shader:** Displaces muscle-fibre striations and subsurface vascularity veins via `smoothstep` anatomical gating and view-space screen derivatives (`dFdx`/`dFdy`).
   - **110-Byte `g2:` Wire Token:** Bit-packs gender, 12 head morphs, 28 face details, 4 proven maxes ($0.5\text{ kg}$ precision), rank badge ID, and 21 muscle scores/condition into a URL-safe payload.
   </details>

5. **[GPS Endurance Engine, Privacy-Zone Trimming & Hybrid DEM Elevation](./docs/ARCHITECTURE_AND_MECHANISMS.md#6-gps-endurance-engine-privacy-zone-trimming--hybrid-dem-elevation)**
   <details>
   <summary>Walkthrough preview: 2D Kalman filter, loop-safe 200–400m privacy trimming, iterative Douglas–Peucker, Ghost Pacer & Minetti GAP</summary>

   - **Randomized Loop-Safe Privacy Trimming:** Draws independent $B_{\text{start}}, B_{\text{end}} \sim \text{Uniform}[200\text{ m}, 400\text{ m}]$ buffers, rejects any mid-run loop passes re-entering either endpoint radius, and re-verifies the `1e5`-quantized decoded polyline before upload.
   - **Iterative Douglas–Peucker:** Explicit stack + `Uint8Array` bitmap shrinks $50{,}000+$ point tracks by ~97% (~$1.5\text{ KB}$ Google Polylines) with a `32,768`-char / `5,000`-point decode DoS cap.
   - **Ghost Pacer & Off-Route Gate:** Arms Course Records within $25\text{ m}$ gates at $\ge 85\%$ distance and pauses CR timing on $>35\text{ m}$ deviations lasting $\ge 10\text{ s}$.
   - **Hybrid Offline DEM & Minetti GAP:** Evaluates bundled city DEM bilinear grids offline, clamps $28\%$ grade / $2.5\text{ m}$ Schmitt triggers, and normalizes pace via Minetti's 5th-order polynomial.
   </details>

6. **[Zero-Trust Cloud Sync, Cryptographic Claim-Secret Ownership & Peer Jury Consensus](./docs/ARCHITECTURE_AND_MECHANISMS.md#7-zero-trust-cloud-sync-cryptographic-claim-secret-ownership--peer-jury-consensus)**
   <details>
   <summary>Walkthrough preview: Salted SHA-256 private.profile_credentials, masked RPCs, 3-peer median jury & atomic GDPR erasure</summary>

   - **Claim-Secret Ownership:** Stores salted `SHA-256(claim_secret || ":" || pubkey)` exclusively in `private.profile_credentials` (`REVOKE ALL` from `anon`/`authenticated`), preserving ownership even across Supabase anonymous `auth.uid()` rotations.
   - **Masked Discovery & Bilateral RLS:** `search_masked_profiles` and `get_masked_league_standings` return `"Anonymous Lifter"` until mutual friendship acceptance (`FOR KEY SHARE` deadlock-free locking + receiver-only `pending -> accepted` trigger).
   - **3-Peer $\ge 75\%$ Median Jury:** `cast_exercise_jury_vote` uses `app.jury_rpc = 'on'` GUC + `proowner` checks and computes exact `percentile_cont(0.5)` medians across CNS, axial, scalar, and muscle vectors to defeat troll calibration inflation.
   - **Atomic GDPR Erasure:** `delete_my_cloud_account` wipes owned social/route data, anonymizes certified jury attributions, deletes historical bound `auth.users` rows, and asserts zero remaining social records.
   </details>

7. **[Deterministic AI Coach Context Compiler & Schema-Guarded Program Importer](./docs/ARCHITECTURE_AND_MECHANISMS.md#8-deterministic-ai-coach-context-compiler--schema-guarded-program-importer)**
   <details>
   <summary>Walkthrough preview: Opt-in demographic redaction, two-stage BYO-LLM synthesis & prototype-pollution/depth-guarded importer</summary>

   - **Zero-Server BYO-LLM Protocol:** Stage 1 compresses active schedules ($\le 14\text{ d}$), 28-day exercise volume/MHE deltas, and biological deficits into compact tokens while redacting `age`, `sex`, and `bodyweight` by default (`includeDemographics = false`).
   - **Defense-in-Depth Program Importer:** Caps inputs at `256 KiB`, enforces AST depth $< 12$, strips `__proto__`/`constructor`/`prototype`, bounds schedule size ($\le 52\text{ wk}$, $\le 366\text{ d}$, $\le 10{,}000\text{ sets}$), and hydrates primer/working `setScheme` objects deterministically.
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
