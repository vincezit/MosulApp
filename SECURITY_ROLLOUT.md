# Mosul security rollout

## Community approval

29 December 2026

1. Follow the backup and staging steps below. Run the entire updated [migration](scripts/harden_security_prelaunch.sql) as project owner. It adds manual review for all real accounts, including yours. Existing profiles, relationships and workout records are preserved. Reruns preserve decisions. Older clients will lose community access until approved and cannot show the waiting screen.
2. Run the [read-only diagnostic](scripts/check_mosul_deployment.sql). Expect 13 MATCH rows. On staging, verify a pending account cannot sync, approve it and confirm sync resumes. Suspend it and confirm access stops. Check deletion for a pending test account. The diagnostic only checks metadata.
3. Deploy the matching web client and distribute the updated Android build. Coordinate with your friends before switching production. Without the migration, this client cannot confirm membership. The previous database still has its original access rules.
4. Open Social. Have each friend send the full public ID from their waiting screen through a channel where you already know them. Never request recovery keys, tokens or backups.
5. In Supabase Table Editor open **public.community_memberships**. Filter **pubkey** by the exact ID. Edit only **status** and save. Approve your own ID the same way. Leave unfamiliar IDs pending. The app checks each minute while visible, on focus, on reconnect and on **Check status**.

| Status | Effect |
| --- | --- |
| pending | Awaiting review |
| approved | Community access and automatic sync enabled while opted in |
| rejected | Request declined until an administrator changes the decision |
| suspended | Access revoked until an administrator restores it |

Status changes do not erase data or retract downloaded copies. Members can withdraw and request account deletion in Settings in every state. Deletion removes the membership row. New identities always require approval. This gate controls Social access. It does not prevent anonymous Auth registrations or pending requests.

## Previous release

27 December 2026

The [December review](SECURITY_REVIEW_2026-12-26.md) describes the earlier working tree. This release pairs a database migration with changes to the web and Android clients. The local verification used synthetic accounts and locations. No hosted database changes are part of that verification.

## Checks completed on 27 December

| Check | Local result |
| --- | --- |
| Clean dependency install and production web build | Passed on Node 22.22.3. The npm audit returned zero advisories. |
| Security command | Eight suites passed. Browser checks included real Settings exports and a failed wipe followed by reload. |
| Additional regressions | Ten suites passed across GPS, friend sync, exercise matching, the jury, monthly rankings, persistence and the older compliance checks. |
| Database | Fresh install, legacy upgrade, rerun, rejection of inconsistent records, visibility by role and deletion rollback passed in PGlite 0.6.4. |
| Android | The debug APK built and included the credential plugin, both XML policies and the latest web index. Release lint found zero errors, zero security findings and 16 other warnings. |

## Release order

1. Include the new files in the release revision, especially the SQL migration, backup restore module, Android credential plugin, XML resources, tests and lockfile. Verify the release revision from a clean checkout.
2. Take a restorable snapshot of the deployed Auth, public and private records. Rehearse on an isolated staging copy with equivalent grants, triggers, publications and Auth settings. Check for other applications that depend on the public schema or the profile and standings Realtime feeds.
3. Run [scripts/harden_security_prelaunch.sql](scripts/harden_security_prelaunch.sql) in full as the database owner, in one session. It creates or upgrades the schema inside a transaction, copies legacy recovery verifiers before updating profiles, and refreshes the API schema cache. The six previous installation and sync scripts now issue notices only.
4. If the transaction stops, review the reported duplicate identities, missing bindings, orphaned records, inconsistent jury data or unexpected policies against the source records. Resolve ownership with evidence before rerunning the whole migration. Avoid deleting records solely to pass a check.
5. Test the matching client on staging, then schedule the database change and client release together. Older clients can lose discovery, gym updates and live rankings under the new grants. Older clients also lack the new route and export protections. Plan for cached PWAs and installed Android versions.
6. If rollout fails, pause community publishing while reconciling the database and client versions. Preserve intervening deletion requests when restoring any snapshot.

## If the jury check stops the upgrade

Run [check_jury_upgrade.sql](scripts/check_jury_upgrade.sql) by itself in a fresh SQL Editor query. It reports grouped counts without voter IDs, exercise names or raw vote history. It also works when the legacy table lacks the calibration column.

Rows marked `auto_repair = true` qualify for automatic repair by the complete migration. Rejections add participants without adding calibrations. A single author approval can be recovered when the author is the first voter and the complete voter list agrees with the counts. The migration leaves the vote totals unchanged.

Use the updated preflight’s `migration_action` column. A `preserve_and_hold` group keeps its status, totals, voters, aggregate parameters and surviving calibration data. The migration sets `jury_history_incomplete` so further votes and edits cannot use incomplete records. Certified entries stay in the catalog. Pending entries leave the voting queue and authors can still withdraw them. After migration these groups show as `held`.

A `review` group requires investigation before proceeding. An aggregate median cannot establish the individual votes. Preserve the source data and avoid changing approval counts or assigning voters to make the check pass. Only release a hold after verifying and restoring the original individual calibrations. Other ownership and access checks still apply.

## If the identity check stops the upgrade

Run [check_community_identities.sql](scripts/check_community_identities.sql) in full in a fresh SQL Editor query as the database owner. The read-only transaction skips tables absent after rollback and reports only source columns, identifier formats and counts. Each voter array element counts as a reference. Distinct key counts are per group and can overlap across groups.

A format match alone does not establish ownership. Verify references against trusted historical records before restoring a binding. Never create an owner from editable metadata, drop a voter to clear the error, or disable this check. The failed migration has not committed any jury repairs. Rerun the whole migration after reconciliation.

## Decisions to verify

- Discovery uses the masked search, profile and standings RPCs. Members see public IDs, scores, level and rank. Accepted friends can read the shared training statistics and avatar. A pending request discloses the sender’s name. Gym visibility makes the handle searchable and exposes the gym only to the owner and visible members of that same gym.
- Profiles and standings refresh by polling and on focus. Friend requests retain Realtime. Verify actual delivery with separate owner, friend, stranger and blocked staging accounts.
- Test first registration, an Auth ID change, clearing gym visibility after reconnect, and deletion with and without a local public key. Verify both the application rows and Auth records independently in staging. An empty query after sign-out cannot confirm deletion. See [Supabase account deletion and session lifetime](https://supabase.com/docs/guides/auth/managing-user-data#deleting-users).
- Check previously published routes separately. Earlier uploads may still contain precise endpoints. Restrict affected routes pending owner review or republication without collecting original private tracks. Tell users to protect older complete JSON exports as credentials.
- Confirm the hosting headers, backup retention and recovery procedures against the deployed services before publishing privacy claims.

## Local verification

Use Node 22.22.3 or another compatible version with node:sqlite, a matching Chromium installation for Puppeteer, and the locked dependencies. Run these from the project directory.

```sh
npm ci
npm audit
npm run test:security
```

Set PUPPETEER_EXECUTABLE_PATH if using a preinstalled Chrome binary. The security command builds the app and runs eight suites, including PGlite role tests, SQLite and IndexedDB rollback, and the actual Settings export and failed-wipe controls. Browser requests are intercepted. The separate live sync scripts perform remote writes and are excluded.

The lockfile updates the production dependency es-toolkit and the browser and PWA toolchains. The glob and minimatch overrides cover transitive build dependencies. Recheck them when updating Workbox or rimraf.

## Android verification

Release compilation and lint cover the manifest and native plugin. On physical devices, install over a test build with an existing session, confirm the same account survives migration and restart, verify old plaintext copies are gone, and exercise token refresh, account transfer and deletion. Check both pre-12 and current Android backup and device transfer behavior. See [Android backup rules](https://developer.android.com/identity/data/autobackup) and [Android Keystore](https://developer.android.com/privacy-and-security/keystore).

Android protects the session and recovery credentials with a Keystore-backed key. The training database still relies on device protections. Web credentials use browser storage. This repository has no native iOS project.
