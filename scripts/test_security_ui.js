import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import puppeteer from 'puppeteer';
import { readBackupJSON } from '../src/utils/backupSecurity.js';

// Exercise the production React controls in a fresh profile. Intercept every
// request, including the deliberate failed account deletion. No live project.
const root = resolve('dist');
const origin = 'http://127.0.0.1';
const browser = await puppeteer.launch({ headless: true, args: ['--disable-background-networking'] });
const page = await browser.newPage();
const errors = [];
const requests = [];
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', json: 'application/json' };
try {
    page.setDefaultTimeout(12000);
    page.on('pageerror', err => errors.push(err.message));
    await page.setBypassServiceWorker(true);
    await page.setRequestInterception(true);
    page.on('request', async request => {
        const url = new URL(request.url());
        if (url.origin !== origin) {
            requests.push(url.hostname);
            return request.respond({ status: 403, contentType: 'application/json',
                headers: { 'Access-Control-Allow-Origin': origin }, body: '{"message":"Offline fixture"}' });
        }
        const file = resolve(root, url.pathname === '/' ? 'index.html' : '.' + url.pathname);
        if (!file.startsWith(root + sep)) return request.abort();
        const body = await readFile(file).catch(() => null);
        return request.respond({ status: body ? 200 : 404, contentType: mime[file.split('.').at(-1)], body: body || '' });
    });
    const key = 'CapacitorStorage.hybrid_app_data_v4';
    const pk = '1'.repeat(64);
    const password = 'b'.repeat(32);
    await page.evaluateOnNewDocument((key, pk, password) => {
        if (!sessionStorage.getItem('seeded')) {
            localStorage.setItem('pwa_onboarding_step', '0');
            localStorage.setItem('CapacitorStorage.disable_daily_checkin', 'true');
            localStorage.setItem(key, JSON.stringify({ nostrKeys: { pk }, supabaseKeys: { password } }));
            sessionStorage.setItem('seeded', 'true');
        }
        delete Navigator.prototype.serviceWorker;
        window.downloads = [];
        const original = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {
            if (!this.download) return original.call(this);
            fetch(this.href).then(res => res.text()).then(text => window.downloads.push(text));
        };
    }, key, pk, password);
    const click = async label => {
        const button = await page.waitForFunction(text =>
            [...document.querySelectorAll('button')].find(el => el.textContent.trim() === text && !el.disabled), {}, label);
        await button.evaluate(el => el.click());
    };
    const settings = async () => {
        await page.waitForSelector('button[aria-label="Settings"]');
        await page.$eval('button[aria-label="Settings"]', el => el.click());
    };
    await page.goto(origin);
    await settings();
    await click('Export JSON');
    await page.waitForFunction(() => window.downloads.length === 1);
    const training = await page.evaluate(() => window.downloads[0]);
    assert.ok(Array.isArray(JSON.parse(training).logs));
    assert.ok(!training.includes(password));
    assert.doesNotMatch(training, /supabaseKeys|nostrKeys|supabaseSession|cryptographicIdentity/);
    await click('OK');
    await click('Encrypted Account Transfer');
    const phrase = 'test backup passphrase';
    await page.type('[aria-label="Transfer passphrase"]', phrase);
    await page.type('[aria-label="Confirm transfer passphrase"]', phrase);
    await click('Encrypt and export');
    await page.waitForFunction(() => window.downloads.length === 2);
    const transfer = await page.evaluate(() => window.downloads[1]);
    assert.ok(!transfer.includes(password));
    assert.equal((await readBackupJSON(transfer, phrase)).identity.supabaseKeys.password, password);
    await click('OK');
    assert.ok(!requests.some(host => host.endsWith('.supabase.co')));
    await click('Delete Account & Wipe All Data');
    await click('WIPE & DELETE ALL');
    await page.waitForFunction(() => document.body.textContent.includes('Retry account deletion'));
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).supabaseKeys.password, key), password);
    assert.ok(requests.some(host => host.endsWith('.supabase.co')));
    await page.reload();
    await settings();
    await page.waitForFunction(() => document.body.textContent.includes('Retry account deletion'));
    assert.equal(await page.evaluate(() => localStorage.getItem('CapacitorStorage.raid_sharing_consent')), 'false');
    assert.deepEqual(errors, []);
    console.log('PASS production Settings export, encrypted account transfer, failed wipe and restart');
} catch (error) {
    console.error('Browser errors:', errors);
    console.error('Screen:', await page.evaluate(() => document.body.innerText.slice(0, 360)));
    console.error('Visible controls:', await page.$$eval('button', buttons => buttons.map(b => b.textContent.trim()).filter(Boolean).slice(-20)));
    throw error;
} finally {
    await browser.close();
}
