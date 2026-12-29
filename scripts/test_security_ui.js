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
let membership = null;
const communityCalls = [];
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
            if (membership && url.hostname.endsWith('.supabase.co')) {
                const headers = { 'Access-Control-Allow-Origin': origin,
                    'Access-Control-Allow-Headers': request.headers()['access-control-request-headers'] || '*',
                    'Access-Control-Allow-Methods': 'POST, GET, PATCH, OPTIONS' };
                const respond = data => request.respond({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(data) });
                if (request.method() === 'OPTIONS') return respond({});
                communityCalls.push(url.pathname);
                if (url.pathname === '/auth/v1/signup') return respond({
                    access_token: 'fixture', refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600,
                    user: { id: '10000000-0000-0000-0000-000000000001', user_metadata: { pubkey: pk, claim_secret: password } }
                });
                if (url.pathname.endsWith('/rpc/request_community_membership')) {
                    assert.deepEqual(JSON.parse(request.postData()), { p_pubkey: pk });
                    return respond(membership);
                }
                return respond([]);
            }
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
    membership = 'pending';
    await page.click('#nav-tab-social');
    await click('I Agree, Connect Me');
    const waitForText = text => page.waitForFunction(t => document.body.textContent.includes(t), {}, text);
    await waitForText('Awaiting approval');
    await waitForText(pk);
    membership = 'rejected';
    await click('Check status');
    await waitForText('Request declined');
    assert.ok(communityCalls.every(path => path.endsWith('/signup') || path.endsWith('/request_community_membership')));
    membership = 'approved';
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForFunction(() => !document.body.textContent.includes('Request declined'));
    await settings();
    await page.waitForFunction(() => [...document.querySelectorAll('span')].some(s => s.textContent === 'Active'));
    membership = 'suspended';
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.click('#nav-tab-social');
    await waitForText('Access suspended');
    console.log('PASS membership request, decline, automatic approval refresh and suspension');
    membership = null;
    await settings();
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
