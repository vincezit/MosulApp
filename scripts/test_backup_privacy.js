import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';
import puppeteer from 'puppeteer';
import { NativeSqliteService } from '../src/services/db.js';
import { createBackupJSON, encryptBackupPayload, readBackupJSON } from '../src/utils/backupSecurity.js';
import { recoverInterruptedRestore, restoreBackup } from '../src/utils/backupRestore.js';

const passphrase = 'synthetic passphrase for tests';
const pk = '1'.repeat(64);
const password = 'a'.repeat(32);
const stored = {
    nostrKeys: { pk, sk: 'migrated_to_supabase' },
    supabaseKeys: { password },
    supabaseSession: { access_token: 'synthetic-session' }
};
const snapshot = {
    userName: 'New lifter', program: { day1: [] }, onboardingStep: 0,
    logs: [{ exercise: 'Row', timestamp: 1234, sets: [{ reps: 6, weight: 20 }] }],
    customDbExercises: [{ name: 'Test lift', data: JSON.stringify({ password, category: 'test' }) }],
    ...stored, friends: [{ pubkey: '2'.repeat(64), name: 'Private contact' }], dbConsent: true, drafts: { access_token: 'synthetic-session' }
};

const plain = await createBackupJSON(snapshot);
assert.doesNotMatch(plain, /synthetic-session|password|supabase|nostr|dbConsent|cryptographicIdentity/);
assert.ok(!plain.includes(password));
assert.ok(!plain.includes('Private contact'));
const portable = await readBackupJSON(plain);
assert.equal(portable.identity, null);
assert.equal(portable.settings.onboardingStep, 0);
assert.equal(portable.exercises[0].name, 'Test lift');
const legacy = await readBackupJSON(JSON.stringify({ ...snapshot, cryptographicIdentity: { ...stored, pubkey: pk } }));
assert.equal(legacy.identity, null);
assert.equal(legacy.settings.dbConsent, undefined);
assert.equal(legacy.settings.friends, undefined);
assert.equal(legacy.settings.drafts.access_token, undefined);
await assert.rejects(readBackupJSON('{}'));
await assert.rejects(readBackupJSON(JSON.stringify({ logs: [null] })));

const encrypted = await createBackupJSON(snapshot, { passphrase, stored });
assert.ok(!encrypted.includes(password));
assert.ok(!encrypted.includes(pk));
const transfer = await readBackupJSON(encrypted, passphrase);
assert.equal(transfer.identity.supabaseKeys.password, password);
assert.equal(transfer.identity.supabaseSession, undefined);
await assert.rejects(readBackupJSON(encrypted, 'wrong passphrase'));
const modified = JSON.parse(encrypted);
modified.ciphertext = (modified.ciphertext[0] === 'A' ? 'B' : 'A') + modified.ciphertext.slice(1);
await assert.rejects(readBackupJSON(JSON.stringify(modified), passphrase));
for (const identity of [
    { pubkey: pk, nostrKeys: { pk } },
    { pubkey: pk, nostrKeys: { pk }, supabaseKeys: { pk: '2'.repeat(64), password } }
]) {
    const payload = JSON.stringify({ logs: [], cryptographicIdentity: identity });
    const envelope = await encryptBackupPayload(payload, passphrase);
    await assert.rejects(readBackupJSON(JSON.stringify(envelope), passphrase));
}
console.log('PASS plain export, legacy import, authenticated transfer and invalid identities');

function testServices() {
    const values = new Map();
    const local = new Map([['pwa_logs_backup', 'old history'], ['pwa_gym_removal_pending', 'true']]);
    let keys = { nostrKeys: { pk: '2'.repeat(64) }, supabaseKeys: { password: 'b'.repeat(32) } };
    let written = false;
    let settings = { dbConsent: true };
    return {
        preferences: {
            get: async ({ key }) => ({ value: values.get(key) }),
            set: async ({ key, value }) => values.set(key, value),
            remove: async ({ key }) => values.delete(key)
        },
        local: {
            getItem: key => local.get(key) ?? null,
            setItem: (key, value) => local.set(key, value),
            removeItem: key => local.delete(key)
        },
        storage: {
            get: async () => keys,
            set: async data => { keys = data; }
        },
        prepareIdentityRestore: async () => {},
        db: {
            getSetting: async key => settings[key],
            replaceTrainingData: async data => {
                settings = data.settings;
                written = true;
            }
        },
        written: () => written
    };
}

const services = testServices();
const oldKeys = await services.storage.get();
await services.preferences.set({ key: 'cloud_deletion_pending', value: 'true' });
for (const backup of [portable, transfer]) await assert.rejects(restoreBackup(backup, services));
assert.equal(services.written(), false);
assert.deepEqual(await services.storage.get(), oldKeys);
await services.preferences.remove({ key: 'cloud_deletion_pending' });
services.prepareIdentityRestore = async () => { throw new Error('offline'); };
await assert.rejects(restoreBackup(transfer, services));
assert.equal(services.written(), false);
assert.deepEqual(await services.storage.get(), oldKeys);
services.prepareIdentityRestore = async () => {};
services.db.replaceTrainingData = async () => { throw new Error('database failure'); };
await assert.rejects(restoreBackup(portable, services));
assert.equal(services.local.getItem('pwa_logs_backup'), 'old history');
await assert.rejects(restoreBackup(transfer, services));
assert.deepEqual(await services.storage.get(), oldKeys);
assert.equal(services.local.getItem('pwa_logs_backup'), 'old history');
assert.equal((await services.preferences.get({ key: 'backup_restore_pending' })).value, undefined);
const successful = testServices();
await restoreBackup(portable, successful);
assert.equal(await successful.db.getSetting('dbConsent'), true);
assert.equal(successful.local.getItem('pwa_gym_removal_pending'), 'true');
assert.deepEqual(await successful.storage.get(), oldKeys);
assert.equal(successful.local.getItem('pwa_logs_backup'), null);
await restoreBackup(transfer, successful);
assert.equal(successful.local.getItem('pwa_gym_removal_pending'), null);
assert.equal(await successful.db.getSetting('dbConsent'), undefined);
assert.deepEqual(await successful.storage.get(), transfer.identity);
assert.equal((await successful.preferences.get({ key: 'raid_sharing_consent' })).value, 'false');
console.log('PASS deletion guard, offline transfer refusal, rollback and identity replacement');

const interrupted = testServices();
const save = interrupted.storage.set;
interrupted.storage.set = async data => {
    if (!data.backupRestore) throw new Error('Storage unavailable');
    await save(data);
};
await assert.rejects(restoreBackup(transfer, interrupted));
assert.deepEqual((await interrupted.storage.get()).supabaseKeys, oldKeys.supabaseKeys);
assert.equal((await interrupted.preferences.get({ key: 'backup_restore_pending' })).value, 'true');
interrupted.storage.set = save;
await recoverInterruptedRestore(interrupted);
assert.deepEqual(await interrupted.storage.get(), transfer.identity);
assert.equal((await interrupted.preferences.get({ key: 'backup_restore_pending' })).value, undefined);
console.log('PASS interrupted transfer recovery');

const sqlite = new DatabaseSync(':memory:');
const native = new NativeSqliteService();
native.db = {
    execute: async sql => sqlite.exec(sql),
    query: async (sql, args = []) => ({ values: sqlite.prepare(sql).all(...args) }),
    run: async (sql, args = []) => sqlite.prepare(sql).run(...args),
    executeSet: async (statements, transaction) => {
        assert.equal(transaction, true);
        sqlite.exec('BEGIN');
        try {
            for (const { statement, values } of statements) sqlite.prepare(statement).run(...values);
            sqlite.exec('COMMIT');
        } catch (error) {
            sqlite.exec('ROLLBACK');
            throw error;
        }
    }
};
await native.createTables();
await native.saveLog({ exercise: 'Old workout', timestamp: 123, sets: [] });
await native.saveSetting('userName', 'Old lifter');
sqlite.exec("CREATE TRIGGER reject_restore BEFORE INSERT ON exercises BEGIN SELECT RAISE(ABORT, 'fail'); END");
await assert.rejects(native.replaceTrainingData(portable));
assert.equal((await native.getAllLogs())[0].exercise, 'Old workout');
assert.equal(await native.getSetting('userName'), 'Old lifter');
sqlite.exec('DROP TRIGGER reject_restore');
await native.replaceTrainingData(portable);
assert.deepEqual((await native.getAllLogs()).map(log => log.exercise), ['Row']);
assert.equal(await native.getSetting('userName'), 'New lifter');
sqlite.exec("CREATE TRIGGER reject_wipe BEFORE DELETE ON logs BEGIN SELECT RAISE(ABORT, 'fail'); END");
await assert.rejects(native.resetDatabase());
assert.equal((await native.getAllLogs()).length, 1);
sqlite.close();
console.log('PASS SQLite rollback, history replacement and reset failure propagation');

// Use a fresh browser profile and an intercepted local page. No network or app credentials.
const bundle = await build({
    entryPoints: ['src/services/db.js'], bundle: true, write: false, format: 'iife', globalName: 'TrainingDB'
});
const browser = await puppeteer.launch({ headless: true });
try {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on('request', request => request.respond({ contentType: 'text/html', body: '<html></html>' }));
    await page.goto('http://127.0.0.1/');
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(async data => {
        const db = new TrainingDB.WebDexieService();
        await db.open();
        await db.saveLog({ exercise: 'Old workout', timestamp: 123, sets: [] });
        await db.saveSetting('userName', 'Old lifter');
        const fail = () => { throw new Error('fail'); };
        db.exercises.hook('creating', fail);
        let rejected = false;
        try {
            await db.replaceTrainingData(data);
        } catch {
            rejected = true;
        }
        const previous = [(await db.getAllLogs())[0].exercise, await db.getSetting('userName')];
        db.exercises.hook('creating').unsubscribe(fail);
        await db.replaceTrainingData(data);
        const replacement = [(await db.getAllLogs()).map(log => log.exercise), await db.getSetting('userName')];
        await db.delete();
        return { rejected, previous, replacement };
    }, portable);
    assert.deepEqual(result, {
        rejected: true, previous: ['Old workout', 'Old lifter'], replacement: [['Row'], 'New lifter']
    });
    console.log('PASS Dexie rollback and history replacement');
} finally {
    await browser.close();
}
