# StrengthOpti security review

26 December 2026 · Independent review of the working tree at `443f192`, including local changes and untracked security files

**Recommendation — hold the release.** The app can share precise run endpoints, export an account recovery secret in plaintext, and report a successful deletion after the server refused it. The supplied database policies also allow broader reads than the masking code promises. These findings come from source review and local tests with synthetic data. They do not establish that production data was accessed or that the deployed database uses these policies.

## What changed since the previous check

I compared the October compliance and wipe reviews in `scratch/` with the December prelaunch migration, security tests and sync tests. I also reviewed the newer gym and AI Coach flows. The December tests pass, but several check individual helpers or the presence of SQL strings. They miss the effects of combining migrations, compressing a route before trimming it, or calling the actual export handler. See [the security suite](scripts/test_security_hardening.js#L63) and [sync assertions](scripts/test_online_sync_guardrails.js#L688).

**Release reproducibility matters here.** The hardening and sync migrations, their regression suites, and the Android network security XML were untracked. The manifest, web security headers, backup code, Supabase client and other SQL files also differed from the commit. A checkout of `443f192` alone omits protections reviewed here. Its community route and exercise scripts still contain permissive write policies. Package the reviewed changes together after correction, then verify the exact release revision in a clean checkout.

## High priority

| Area | Observed behavior | Required outcome before launch |
|---|---|---|
| Published routes | A straight 41-point route became two points. The mocked publish request retained both original endpoints and the full encoded line. | Trim the original samples before compression. Reject publication if both buffers cannot be guaranteed. |
| Private runs | With social sharing disabled, the elevation fallback prepared a request containing both exact endpoints. | Make online elevation a separate, explicit choice. Keep the offline path local. |
| Profile privacy | An unrelated account could read a display name hidden by the masking function. The masked result still included the lift and avatar fields. | Enforce the audience and a field allowlist in the database, including standings and subscriptions. |
| Backups | A normal JSON export included the test recovery secret twice. Restore could combine an imported key with an old session and history. | Separate portable data from encrypted account recovery. Replace identity and history together or keep the existing account intact. |
| Account deletion | The client reported success after every table write failed. The server could also report success with an Auth row or voter identifier remaining. | Confirm each required deletion, report partial failures and retain a safe retry path. |

### 1. Route publication can preserve home or work coordinates

[RunSummary](src/components/RunSummary.jsx#L430) compresses the track and [passes only the encoded line and endpoint fields](src/components/RunSummary.jsx#L493). [saveCommunityRoute](src/utils/supabase.js#L3766) skips trimming when fewer than four points survive. The stored record then uses the original fields. A curved control route was trimmed, and social opt-out stopped the community insert. The failure is specific to the publication path. The [route read policy](scripts/create_community_routes.sql#L59) permits public reads where grants allow them.

Derive the polyline and both endpoint columns from one sanitized track. Verify distance after simplification and reject sparse or invalid output. Include straight lines, switchbacks, loops that revisit the starting area, and very short tracks in regression tests. Review previously published routes for this condition without collecting additional raw tracks.

### 2. Finishing a private run invokes an external location service

[RunTracker](src/components/RunTracker.jsx#L970) requests terrain alignment on finish. Outside a bundled region, [sampling includes the first and last points](src/utils/elevationService.js#L500). Cache misses go to [Open-Meteo](src/utils/elevationService.js#L327). A synthetic cold-cache run with social consent off produced one intercepted request with 21 coordinate pairs, including both endpoints. No request reached the provider. The [policy](PRIVACY_POLICY.md#L53) describes this service as optional. I found no separate control in the finish path.

Use recorded altitude or local terrain by default. Offer a separate setting that describes which location data leaves the device. Minimize precision and exclude sensitive endpoints when enabled. Assert zero external elevation requests when disabled, including after a local terrain lookup fails.

### 3. Masking does not cover the underlying tables

[Sync SQL](scripts/fix_online_sync_rls.sql#L169) allows all profile rows to be read. [Standings](scripts/create_league_standings.sql#L187) also expose the display name linked to the public key. The client [searches profiles directly](src/utils/supabase.js#L1530) and [reads both sources for rankings](src/utils/supabase.js#L1772). The app has no call to the masked profile function. In the local database an unrelated authenticated user saw the name directly. With SELECT granted, the anonymous role saw all three synthetic profiles.

The [masked function](scripts/harden_security_prelaunch.sql#L952) removes a single JSON field for strangers, leaving other details. [Avatar sync](src/App.jsx#L1834) includes [appearance, lift estimates and muscle information](src/utils/avatar/avatarStore.js#L250) under general social consent. The [consent summary](src/components/Community/CommunityView.jsx#L672) omits this. The published [strength ratio and lift weight](src/utils/gamification.js#L50) together also allow approximate bodyweight to be inferred, even though the raw bodyweight field is stripped.

Decide which handle and scores should be discoverable. Restrict base-table grants, provide narrow server-side responses for search, standings, friend visits and Realtime, and test the actual returned fields for strangers, pending requests, friends, blocked users and owners. Check both table grants and policies as described in [Supabase’s API key guidance](https://supabase.com/docs/guides/getting-started/api-keys).

### 4. Export exposes the recovery secret and restore can mix accounts

[Export JSON](src/App.jsx#L3546) writes the stored Supabase keys at the top level and inside the identity object. [Session recovery](src/utils/supabase.js#L664) uses the password in those keys as the device claim secret. I ran the export handler with synthetic state and intercepted the download. Both copies were readable. Session tokens were absent. The [encryption helper](src/utils/backupSecurity.js#L181) passed its round trip but the export and import UI never call it.

[Validation accepts partial credentials](src/utils/backupSecurity.js#L150). [Restore merges them into the previous state](src/App.jsx#L3705) before sign-out is confirmed, then [saves incoming logs individually](src/App.jsx#L3752). In an isolated test using the restore sections, a failed sign-out and partial identity left the previous session and recovery material alongside the incoming key. An in-memory SQLite test using [the app’s save method](src/services/db.js#L294) retained both distinct workouts. The [web persistence path](src/services/db.js#L517) also deletes only matching records.

Exclude secrets from ordinary exports. Require authenticated encryption for identity backups and warn users to protect earlier full exports like account credentials. Validate a complete matching identity, pause sync, clear and verify old sessions, then replace the selected data transactionally. Test cancellation, offline restore and rollback. Keep any merge operation explicit.

### 5. Deletion can lose the ability to retry

[The client](src/utils/supabase.js#L2635) ignores several returned error objects, [clears recovery data](src/utils/supabase.js#L2762), and returns success. With a failed RPC and ten rejected fallback operations, it returned true and removed the local key. [Reset](src/App.jsx#L337) and [opt-out](src/App.jsx#L4990) ignore the result. [Native reset](src/services/db.js#L207) also suppresses database errors.

The [server deletion function](scripts/harden_security_prelaunch.sql#L1002) had three independently reproduced gaps in the local database.

- A simulated Auth deletion constraint left the Auth row intact while the function returned true.
- With no local public key, the profile disappeared but a private credential and a proposal author reference remained.
- Following a normal vote and successful deletion, the key disappeared from the voters array but remained in the publicly readable [calibration JSON](scripts/harden_security_prelaunch.sql#L704).

Resolve the bound identity on the server, remove nested identifiers, and require explicit confirmation from the Auth deletion step. Stop sharing immediately on withdrawal. Separate local wipe from pending cloud removal and provide a secure retry or recovery mechanism. Verify the final state after failures and repeated requests. [Supabase documents Auth deletion and session lifetime separately](https://supabase.com/docs/guides/auth/managing-user-data).

## Other actionable findings

| Priority | Evidence and scope | Recommended correction |
|---|---|---|
| High if orphaned social rows exist | [The ownership helper](scripts/harden_security_prelaunch.sql#L172) treats a missing profile as first registration based on editable account metadata. The same predicate authorizes existing friend, route and voting records. [Standalone profile deletion](scripts/harden_security_prelaunch.sql#L322) can leave related records. This is a conditional design risk. Existing bound profiles passed the ordinary owner and unrelated-user checks. | Separate registration from authorization. Require a persisted account binding for existing records and reconcile orphans before migration. [Supabase warns against authorizing from user metadata](https://supabase.com/docs/guides/database/postgres/row-level-security). |
| High during applicable legacy upgrades | In a legacy fixture, the [binding trigger](scripts/create_league_standings.sql#L66) followed by the [rival backfill](scripts/migrate_profiles_rival_points.sql#L31) cleared the old verifier before [the private migration](scripts/harden_security_prelaunch.sql#L34) could copy it. Recovery after a change of Auth ID can fail. The migration also ignores backfill errors and can skip uniqueness when duplicates exist. | Ship a single ordered upgrade. Copy and verify credentials before profile updates. Stop on duplicate identities, incomplete migration, missing RLS or unexpected policies. Test both a fresh install and an upgrade from the deployed schema. |
| Medium | [The block policy](scripts/harden_security_prelaunch.sql#L434) hides the recipient’s block from the sender’s [request check](scripts/harden_security_prelaunch.sql#L507). A blocked request was saved as pending. Unrelated requests remained invisible. No app UI for managing these block rows was found. | Use a restricted server check that can see the recipient’s block without exposing the block list. Cover first requests and retries. [PostgreSQL explains whose privileges apply](https://www.postgresql.org/docs/current/ddl-rowsecurity.html). |
| Medium | [Remove gym](src/components/Community/GymSelector.jsx#L106) updates the UI without checking success. The [publisher](src/utils/supabase.js#L882) removes local details and [later omits gym fields](src/utils/supabase.js#L982). A mocked failed removal followed by a successful stats sync left the old gym visible. | Persist a pending removal until the server confirms the fields are cleared. Show pending status and retry after restart. |
| Medium | [Proposal insertion](scripts/harden_security_prelaunch.sql#L595) accepts client-supplied calibration history. The [vote function](scripts/harden_security_prelaunch.sql#L683) includes it in the median. Initial vote counts are checked, but the history need not represent exactly one author. | Derive the first calibration on the server and append only verified votes. Verify the number and ownership of calibration records. |
| Medium | [AI Coach preview](src/components/AICoachSection.jsx#L114) parses pasted text during rendering. [Validation](src/utils/aiCoachExport.js#L594) lacks overall size, depth and schedule limits. [Program conversion](src/utils/programLoader.js#L175) fills all missing days. A single day numbered 10 produced ten entries. The maximum generated work is uncontrolled. | Bound total input and generated entries before conversion. Validate day numbers, set-list lengths and field types. Return an inline validation error without changing the saved plan. |
| Medium | [Android settings](android/app/src/main/AndroidManifest.xml#L4) disable backup and cleartext traffic. Release lint still flags missing data extraction rules. [Session material](src/utils/supabase.js#L758) is mirrored in preferences and [SQLite](src/services/db.js#L57) uses no application-level encryption. Device exposure depends on OS protections. | Explicitly exclude sensitive stores from backup and transfer. Use platform-protected credential storage. Verify device migration on Android 12 and later because [manufacturer behavior varies](https://developer.android.com/identity/data/autobackup). |
| Privacy improvement | AI Coach [includes age, sex and weight](src/utils/aiCoachExport.js#L264) even with both optional toggles off. The app copies only on user action. No direct chatbot upload was found. | Add a demographic opt-in and a short disclosure beside Copy. Keep preview available. |

## Verification record

| Check | Result |
|---|---|
| Fresh Vite production build | Passed. No source maps, app debug globals or prototype lab chunks were found. The build contained the script policy. Actual hosting headers remain unverified. |
| Seven primary suites | 188 passed, 0 failed. Security 7, sync 17, AI Coach 6, delta sync 18, GPS 45, route compression 50 and friends 45. |
| Additional persistence, community, median jury and rollover suites | 133 passed, 0 failed. |
| Older community and jury suites | 46 passed, 10 failed. Eight assertions expect rewritten exercise names, while [the current helper preserves titles](src/utils/helpers.js#L396). Two fixtures omit muscles and receive the [earlier validation error](src/utils/supabase.js#L2895). Both exercises were rejected as core when given valid muscles. |
| October compliance suite | Three checks passed before the fourth stopped at the old 500,000 cap. All six passed in a temporary copy with only that expectation changed to the current 250,000. The original suite remains unchanged. |
| Local PostgreSQL | PGlite 0.6.4 with pgcrypto, synthetic Auth functions, minimal existing profiles and friend tables, explicit role grants and three test accounts. Applied league, exercises, routes, rival, sync, masking and hardening SQL in that order. Reapplying hardening succeeded. All seven public tables had RLS enabled in this sequence. Private credential access was restricted, normal recovery worked, the receiver could accept and duplicate votes did not increment approvals. |
| Android | Offline release manifest merge and lint succeeded. Zero errors and 17 warnings, including one security warning above. The tracking service and file provider were non-exported. OSV returned no matches for 71 resolved public Maven coordinates. |
| JavaScript dependencies | npm audit flagged 15 package entries, 11 high and 4 moderate. Fourteen were development dependencies under Puppeteer and the PWA build chain. The one production entry was [es-toolkit 1.44.0](package-lock.json#L5332) via Recharts. The Vite module list included no affected template module. Update to at least [the patched 1.53.1 release](https://github.com/advisories/GHSA-mc5p-3gj7-h877) and refresh the development dependencies separately. |
| Secret and bundle review | A targeted pattern scan found no matching private keys, privileged API tokens, credentialed database URLs or hard-coded password literals in 430 working-tree text files, 55 release files and 1,149 historical text blobs. This scan cannot rule out every secret format. The Supabase publishable key is expected in a client. |

**Limits.** This review covered the web/PWA, Capacitor Android project, local SQL and client code. The repository contained no native iOS project. No live Supabase writes, real account tests, signed app installation or physical-device transfer tests were performed. The deployment’s actual grants, migration order, Auth configuration, hosting headers and backup retention are unknown. All synthetic location and account requests were intercepted locally. No application, database, test or dependency files were changed by the review.
