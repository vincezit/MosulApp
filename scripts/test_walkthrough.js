import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { preview } from 'vite';
import puppeteer from 'puppeteer';

// Run after npm run build. Use --graph to refresh the GitHub illustration.
const { start_url } = JSON.parse(await readFile('dist/manifest.webmanifest'));
const server = await preview({ base: start_url, preview: { host: '127.0.0.1', port: 4191 } });
let browser;
try {
    browser = await puppeteer.launch();
    const page = await browser.newPage();
    const base = server.resolvedUrls.local[0];
    const errors = [];
    page.on('pageerror', e => { console.error(e); errors.push(e.message); });
    await page.setRequestInterception(true);
    page.on('request', req => {
        if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(req.url())) errors.push('External font request');
        if (req.url().includes('supabase.co')) errors.push('Unexpected cloud request');
        if (/^https?:/.test(req.url()) && !req.url().startsWith(base)) req.abort();
        else req.continue();
    });
    await page.goto(base + 'fatigue_sandbox.html');
    const svg = await page.evaluate(() => {
        const graph = document.querySelector('#causal-svg').cloneNode(true);
        graph.removeAttribute('class');
        graph.setAttribute('font-family', 'Arial, sans-serif');
        graph.insertAdjacentHTML('afterbegin', '<rect width="100%" height="100%" rx="12" fill="#0f172a"/>');
        for (const node of graph.querySelectorAll('#svg-nodes g')) {
            node.setAttribute('opacity', '1');
            const [box, stripe] = node.querySelectorAll('rect');
            box.setAttribute('stroke', stripe.getAttribute('fill'));
            box.setAttribute('stroke-width', '1.2');
        }
        for (const path of graph.querySelectorAll('#svg-edges path')) {
            path.setAttribute('stroke-opacity', '0.8');
            path.setAttribute('stroke-width', '1.6');
        }
        const styles = getComputedStyle(document.documentElement);
        return new XMLSerializer().serializeToString(graph)
            .replace(/var\((--[\w-]+)\)/g, (_, key) => styles.getPropertyValue(key).trim())
            .replaceAll('</g><g', '</g>\n<g').replaceAll('/><path', '/>\n<path');
    });
    assert.match(svg, /marker-end=/);
    if (process.argv.includes('--graph')) await writeFile('docs/fatigue_causal_graph.svg', svg + '\n');
    else assert.equal((await readFile('docs/fatigue_causal_graph.svg', 'utf8')).trim(), svg);
    await page.click('#tab-sim');
    const count = () => page.$$eval('#set-list > *', rows => rows.length);
    const before = await count();
    await page.click('#btn-add-set');
    assert.equal(await count(), before + 1);
    await page.evaluate(() => {
        localStorage.setItem('testProfile', 'existing');
        sessionStorage.setItem('testSession', 'existing');
    });
    await page.setViewport({ width: 1366, height: 768 });
    await page.goto(base + 'index.html?demo=1').catch(e => {
        if (!e.message.includes('ERR_ABORTED')) throw e;
    });
    await page.waitForSelector('.app-iframe');
    const frame = await (await page.$('.app-iframe')).contentFrame();
    await frame.waitForSelector('#nav-tab-social', { timeout: 10000 });
    assert.match(await frame.evaluate(() => document.body.innerText), /Bench Press\s+4 Sets\s+\/\s+5 Reps/i);
    assert.ok(await page.$eval('.phone-bezel', el => el.getBoundingClientRect().bottom <= innerHeight));
    await frame.evaluate(() => {
        if (localStorage.getItem('testProfile') || sessionStorage.getItem('testSession')) throw Error('Profile leak');
        localStorage.setItem('testProfile', 'demo');
        sessionStorage.clear();
    });
    const clickButton = async (label) => {
        await frame.waitForFunction(text => Array.from(document.querySelectorAll('button'))
            .some(button => button.textContent.trim() === text), { timeout: 5000 }, label);
        await frame.evaluate(text => Array.from(document.querySelectorAll('button'))
            .find(button => button.textContent.trim() === text).click(), label);
    };
    for (const [view, heading] of Object.entries({
        analytics: 'ANALYTICS & TRENDS', community: 'ENTER THE ARENA',
        settings: 'SETTINGS & PROFILE', program: 'PROGRAM SCHEDULE', dashboard: 'Bench Press'
    })) {
        await page.click('[data-view="' + view + '"]');
        await frame.waitForFunction(text => document.querySelector('main')?.innerText.includes(text),
            { timeout: 5000 }, heading);
        if (view === 'community' || view === 'settings') {
            await clickButton(view === 'community' ? 'I Agree, Connect Me' : 'Force Update Check');
            await frame.waitForFunction(() => document.body.innerText.includes('disabled in the interactive walkthrough preview'), { timeout: 5000 });
            await clickButton('OK');
        }
    }
    await page.click('#reset-demo-btn');
    await frame.waitForFunction(() => !localStorage.getItem('testProfile') && document.querySelector('#nav-tab-social'));
    assert.deepEqual(await page.evaluate(async () => [
        localStorage.getItem('testProfile'), sessionStorage.getItem('testSession'),
        await indexedDB.databases(), (await navigator.serviceWorker.getRegistrations()).length
    ]), ['existing', 'existing', [], 0]);
    await page.setViewport({ width: 390, height: 844 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const hint = await page.evaluate(() => {
        const el = document.querySelector('.mobile-hint');
        const rect = el.getBoundingClientRect();
        return {
            visible: rect.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight,
            aboveDemo: rect.bottom <= document.querySelector('.app-iframe').getBoundingClientRect().top,
            current: el.innerText === document.querySelector('.try-live-text').textContent
        };
    });
    assert.deepEqual(hint, { visible: true, aboveDemo: true, current: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth ? [] :
        [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth)
            .map(el => el.className).slice(0, 10));
    assert.deepEqual(overflow, []);
    await page.goto(base);
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration()), { timeout: 10000 });
    assert.equal(await page.evaluate(() => localStorage.getItem('testProfile')), 'existing');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.waitForFunction(async () => (await indexedDB.databases()).some(db => db.name === 'strength_opti_db'));
    // Put an existing profile in the normal app database, then revisit the tour under SW control.
    const profile = async (write) => {
        const db = await new Promise((resolve, reject) => {
            const req = indexedDB.open('strength_opti_db');
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
        const tx = db.transaction('settings', write ? 'readwrite' : 'readonly');
        const store = tx.objectStore('settings');
        if (write) store.put({ key: 'userName', value: JSON.stringify('Existing athlete') });
        const result = store.get('userName');
        await new Promise((resolve, reject) => {
            tx.oncomplete = resolve;
            tx.onabort = () => reject(tx.error);
        });
        db.close();
        return JSON.parse(result.result.value);
    };
    await page.goto(base + 'walkthrough.html');
    await page.evaluate(profile, true);
    await page.reload();
    await page.waitForSelector('.app-iframe');
    const installed = await (await page.$('.app-iframe')).contentFrame();
    await installed.waitForSelector('#nav-tab-social');
    await page.click('[data-view="settings"]');
    await installed.waitForFunction(() => Array.from(document.querySelectorAll('input'))
        .some(input => input.value === 'Alex (Demo)'), { timeout: 5000 });
    assert.equal(await page.evaluate(profile, false), 'Existing athlete');
    await page.goto(base + 'fatigue_sandbox.html');
    await page.waitForSelector('#causal-svg');
    assert.deepEqual(errors, []);
    console.log('Walkthrough and fatigue sandbox passed');
} finally {
    await browser?.close();
    await server.close();
}
