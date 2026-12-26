/* 生成 README / 交付用截图（桌面 1440×1000 + 手机 390×844）。
 * 运行：<node> scripts/capture_screenshots.js [baseUrl]
 * 前置：墨韵服务已启动，使用全新种子数据库更佳；脚本会重新创建 docs/screenshots 目录。
 * 依赖：本机已安装的 playwright-core 与 Chrome（不额外下载浏览器）。
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('C:/Users/17298/.dsh/profiles/desktop/node_modules/playwright-core');

const BASE = (process.argv[2] || 'http://127.0.0.1:8000').replace(/\/$/, '');
const SHOTS = path.resolve(__dirname, '..', 'docs', 'screenshots');
const CHROME = 'C:/Users/17298/AppData/Local/Google/Chrome/Application/chrome.exe';
const issues = [];

function attach(page, tag) {
  page.on('pageerror', err => issues.push('[' + tag + ' pageerror] ' + err.message));
  page.on('console', msg => {
    if (msg.type() === 'error' || msg.type() === 'warning') issues.push('[' + tag + ' console.' + msg.type() + '] ' + msg.text());
  });
  page.on('requestfailed', req => issues.push('[' + tag + ' requestfailed] ' + req.url() + ' :: ' + (req.failure() ? req.failure().errorText : '')));
  page.on('response', res => {
    if (res.status() >= 400) issues.push('[' + tag + ' HTTP ' + res.status() + '] ' + res.url());
  });
}

async function shot(page, name, fullPage) {
  const file = path.join(SHOTS, name);
  await page.screenshot({ path: file, fullPage: !!fullPage });
  console.log('  shot -> ' + name + (fullPage ? ' [full]' : ''));
}

async function go(page, hash, waitMs) {
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.waitForTimeout(waitMs == null ? 900 : waitMs);
}

async function clearToasts(page) {
  try {
    await page.waitForSelector('.toast', { timeout: 3500 });
    await page.evaluate(() => { document.querySelectorAll('.toast-close').forEach(b => b.click()); });
    await page.waitForTimeout(360);
    await page.evaluate(() => { document.querySelectorAll('.toast').forEach(n => n.remove()); });
  } catch (e) { /* 没有 toast 也可以继续 */ }
}

async function shotDesktop(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  const page = await ctx.newPage();
  attach(page, 'desktop');

  console.log('desktop 1/16 login');
  await page.goto(BASE + '/#/login', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#auth-form', { timeout: 15000 });
  await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  await page.waitForTimeout(850);
  await shot(page, '01-login.png');

  console.log('desktop 2/16 home');
  await page.click('.demo-btn.admin');
  await page.waitForFunction(() => location.hash.indexOf('#/home') === 0 && !!document.querySelector('.hero'), null, { timeout: 20000 });
  await clearToasts(page);
  await page.waitForTimeout(700);
  await shot(page, '02-home.png');
  await shot(page, '02b-home-full.png', true);

  console.log('desktop 3/16 book modal');
  await page.click('.book-card[data-book="sanguoyanyi"] .book-cover-wrap');
  await page.waitForSelector('.book-modal', { timeout: 8000 });
  await page.waitForTimeout(650);
  await shot(page, '03-book-modal.png');
  await page.locator('.modal-close').click();
  await page.waitForFunction(() => !document.querySelector('.book-modal'), null, { timeout: 5000 });
  await page.waitForTimeout(250);

  console.log('desktop 4/16 QA empty');
  await go(page, '#/qa', 1000);
  await page.waitForSelector('.chat-empty', { timeout: 8000 });
  await page.waitForTimeout(700);
  await shot(page, '04-qa-empty.png');

  console.log('desktop 5/16 QA answer');
  await page.fill('#chat-input', '介绍一下林黛玉');
  await page.click('#chat-send');
  await page.waitForFunction(() => document.querySelectorAll('.chat-msg').length >= 2 && !document.querySelector('#qa-thinking') && document.querySelector('.chat-msg .md'), null, { timeout: 20000 });
  await page.waitForTimeout(700);
  await shot(page, '05-qa-answer.png');
  console.log('   answer length=' + await page.evaluate(() => { const els = document.querySelectorAll('.chat-msg .md'); return els.length ? els[els.length - 1].innerText.length : -1; }));

  console.log('desktop 6/16 graph all');
  await go(page, '#/graph', 900);
  await page.waitForSelector('#graph-canvas canvas', { timeout: 15000 });
  await page.waitForTimeout(3600);
  await shot(page, '06-graph-all.png', true);

  console.log('desktop 7/16 graph focus');
  await go(page, '#/graph?book=hongloumeng&focus=' + encodeURIComponent('贾宝玉') + '&depth=1', 900);
  await page.waitForSelector('#graph-canvas canvas', { timeout: 15000 });
  await page.waitForTimeout(2900);
  await shot(page, '07-graph-focus.png', true);

  console.log('desktop 8/16 graph side panel');
  const pos = await page.evaluate(() => {
    const dom = document.getElementById('graph-canvas');
    const chart = window.echarts.getInstanceByDom(dom);
    if (!chart) return null;
    const series = chart.getModel().getSeriesByIndex(0);
    const data = series.getData();
    const idx = data.indexOfName('王夫人');
    if (idx < 0) return null;
    const layout = data.getItemLayout(idx);
    const rect = dom.getBoundingClientRect();
    return { x: rect.x + layout[0], y: rect.y + layout[1], idx: idx };
  });
  if (!pos) throw new Error('未找到图谱节点：王夫人');
  await page.mouse.click(pos.x, pos.y);
  await page.waitForSelector('.graph-side h3', { timeout: 8000 });
  await page.mouse.move(700, 990);
  await page.waitForTimeout(650);
  const sideName = (await page.$eval('.graph-side h3', el => el.textContent)).trim();
  console.log('   side panel: ' + sideName);
  await shot(page, '08-graph-side.png', true);

  console.log('desktop 9/16 wordcloud');
  await go(page, '#/wordcloud', 500);
  await page.waitForSelector('.wc-card .wc-chart canvas', { timeout: 15000 });
  await page.waitForTimeout(2400);
  await shot(page, '09-wordcloud.png', true);

  console.log('desktop 10/16 dashboard');
  await go(page, '#/dashboard', 500);
  await page.waitForSelector('.stat-card', { timeout: 10000 });
  await page.waitForTimeout(2500);
  await shot(page, '10-dashboard.png', true);

  console.log('desktop 11-13/16 admin');
  await go(page, '#/admin', 500);
  await page.waitForSelector('.admin-tab', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll('#admin-content .data-table tbody tr').length === 10, null, { timeout: 12000 });
  await page.waitForTimeout(650);
  await shot(page, '11-admin-nodes.png', true);

  await page.click('.admin-tab[href="#/admin?tab=relations"]');
  await page.waitForFunction(() => location.hash.includes('tab=relations') && document.querySelectorAll('#admin-content .data-table tbody tr .rel-badge').length === 10, null, { timeout: 12000 });
  await page.waitForTimeout(650);
  await shot(page, '12-admin-relations.png', true);

  await page.click('.admin-tab[href="#/admin?tab=users"]');
  await page.waitForFunction(() => location.hash.includes('tab=users') && document.querySelectorAll('#admin-content .summary-chip').length === 4 && document.querySelectorAll('#admin-content tbody tr[data-user-id]').length === 10, null, { timeout: 12000 });
  await page.waitForTimeout(650);
  await shot(page, '13-admin-users.png', true);

  console.log('desktop 14/16 profile');
  await go(page, '#/profile', 500);
  await page.waitForSelector('.profile-body', { timeout: 10000 });
  await page.waitForTimeout(850);
  await shot(page, '14-profile.png', true);

  console.log('desktop 15-16/16 profile history');
  await go(page, '#/profile?tab=history', 500);
  await page.waitForSelector('.history-item', { timeout: 10000 });
  await page.locator('.history-q').first().click();
  await page.waitForSelector('.history-item.open', { timeout: 8000 });
  await page.waitForTimeout(700);
  await shot(page, '15-profile-history.png', true);

  await ctx.close();
}

async function shotMobile(browser) {
  console.log('mobile: login + home + menu');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  const page = await ctx.newPage();
  attach(page, 'mobile');
  await page.goto(BASE + '/#/login', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#auth-form', { timeout: 15000 });
  await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  await page.waitForTimeout(850);
  await shot(page, 'mobile-01-login.png');

  await page.click('.demo-btn.admin');
  await page.waitForFunction(() => location.hash.indexOf('#/home') === 0 && !!document.querySelector('.hero'), null, { timeout: 20000 });
  await clearToasts(page);
  await page.waitForTimeout(700);
  await shot(page, 'mobile-02-home.png');

  await page.click('#mobile-toggle');
  await page.waitForSelector('#mobile-nav.open', { timeout: 6000 });
  await page.waitForTimeout(500);
  await shot(page, 'mobile-03-menu.png');
  await page.click('#mobile-nav a[href="#/qa"]');
  await page.waitForSelector('#chat-input', { timeout: 8000 });
  await page.waitForTimeout(850);
  await shot(page, 'mobile-04-qa.png');

  console.log('mobile: QA answer');
  await page.fill('#chat-input', '林黛玉和贾宝玉是什么关系？');
  await page.click('#chat-send');
  await page.waitForFunction(() => document.querySelectorAll('.chat-msg').length >= 2 && !document.querySelector('#qa-thinking') && document.querySelector('.chat-msg .md'), null, { timeout: 20000 });
  await page.waitForTimeout(700);
  await shot(page, 'mobile-05-qa-answer.png');

  console.log('mobile: graph');
  await go(page, '#/graph?book=hongloumeng&focus=' + encodeURIComponent('贾宝玉') + '&depth=1', 600);
  await page.waitForSelector('#graph-canvas canvas', { timeout: 15000 });
  await page.waitForTimeout(2900);
  await shot(page, 'mobile-06-graph.png');

  console.log('mobile: wordcloud');
  await go(page, '#/wordcloud', 500);
  await page.waitForSelector('.wc-card .wc-chart canvas', { timeout: 15000 });
  await page.waitForTimeout(2400);
  await shot(page, 'mobile-07-wordcloud.png');

  console.log('mobile: dashboard');
  await go(page, '#/dashboard', 500);
  await page.waitForSelector('.stat-card', { timeout: 10000 });
  await page.waitForTimeout(2500);
  await shot(page, 'mobile-08-dashboard.png');

  console.log('mobile: admin');
  await go(page, '#/admin', 500);
  await page.waitForSelector('.admin-tab', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll('#admin-content .data-table tbody tr').length === 10, null, { timeout: 12000 });
  await page.waitForTimeout(650);
  await shot(page, 'mobile-09-admin.png');

  console.log('mobile: profile');
  await go(page, '#/profile', 500);
  await page.waitForSelector('.profile-body', { timeout: 10000 });
  await page.waitForTimeout(850);
  await shot(page, 'mobile-10-profile.png');

  await ctx.close();
}

(async () => {
  if (fs.existsSync(SHOTS)) fs.rmSync(SHOTS, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    await shotDesktop(browser);
    await shotMobile(browser);
  } finally {
    await browser.close();
  }
  console.log('\n=== console/page/network issues ===');
  console.log(JSON.stringify(issues.slice(0, 30), null, 2));
  if (issues.length) process.exitCode = 1;
  console.log('capture done; files=' + fs.readdirSync(SHOTS).length);
})().catch(err => {
  console.error('CAPTURE_FAILED: ' + (err && err.stack || err));
  console.log('issues=' + JSON.stringify(issues.slice(0, 20)));
  process.exit(1);
});
