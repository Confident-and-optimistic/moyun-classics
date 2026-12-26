/* 公网部署的真实浏览器验收（桌面 + 手机视口）。
 * 运行：<node> scripts/cloud_browser_check.js [baseUrl]
 * 说明：通过本机代理 127.0.0.1:7897 访问 Render 公网地址；管理员密码从 run/cloud_admin_password.txt 读取，不输出。
 * 本脚本会新增若干公网问答记录（作为线上演示数据），不会输出密码或 token。
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('C:/Users/17298/.dsh/profiles/desktop/node_modules/playwright-core');

const BASE = (process.argv[2] || 'https://moyun-classics.onrender.com').replace(/\/$/, '');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots', 'cloud');
const CHROME = 'C:/Users/17298/AppData/Local/Google/Chrome/Application/chrome.exe';
const PROXY = process.env.MOYUN_BROWSER_PROXY || 'http://127.0.0.1:7897';
const adminPw = fs.readFileSync(path.join(ROOT, 'run', 'cloud_admin_password.txt'), 'utf8').trim();
const results = [];
const issues = [];

function check(name, cond, note) {
  results.push({ name, ok: !!cond, note: note || '' });
  console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (note ? ' — ' + note : ''));
}
function attach(page, tag) {
  page.on('pageerror', e => issues.push('[' + tag + ' pageerror] ' + e.message));
  page.on('console', m => { if (m.type() === 'error') issues.push('[' + tag + ' console] ' + m.text()); });
  page.on('requestfailed', r => { const f = r.failure() || {}; issues.push('[' + tag + ' requestfailed] ' + r.url() + ' ' + (f.errorText || '')); });
  page.on('response', r => { if (r.status() >= 400) issues.push('[' + tag + ' HTTP ' + r.status() + '] ' + r.url()); });
}
async function removeToasts(page) {
  await page.evaluate(() => { document.querySelectorAll('.toast').forEach(n => n.remove()); });
}
async function shot(page, name, fullPage) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: !!fullPage });
  console.log('  shot -> docs/screenshots/cloud/' + name + (fullPage ? ' [full]' : ''));
}
async function loginAdmin(page) {
  await page.waitForSelector('#auth-form', { timeout: 30000 });
  await page.fill('#login-username', 'admin');
  await page.fill('#login-password', adminPw);
  await page.click('#auth-submit');
  await page.waitForFunction(() => location.hash.startsWith('#/home') && !!document.querySelector('.hero'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await removeToasts(page);
  await page.waitForTimeout(300);
}

(async () => {
  const browser = await chromium.launch({
    headless: true, executablePath: CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--proxy-server=' + PROXY, '--ignore-certificate-errors']
  });
  let ok = true;
  try {
    /* ============================ 桌面端 ============================ */
    console.log('desktop: public login + home');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
    const page = await ctx.newPage();
    attach(page, 'desktop');
    await page.goto(BASE + '/#/login', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForSelector('#auth-form', { timeout: 30000 });
    await page.waitForTimeout(900);
    const publicAuth = await page.evaluate(() => ({
      adminQuick: !!document.querySelector('.demo-btn[data-demo-user="admin"]'),
      readerQuick: !!document.querySelector('.demo-btn[data-demo-user="demo"]'),
      note: (document.querySelector('.auth-note') || {}).textContent || '',
    }));
    check('公网登录页（真实浏览器）：只展示读者体验入口，不暴露管理员默认密码',
      (await page.title()).includes('墨韵') && !publicAuth.adminQuick && publicAuth.readerQuick && !publicAuth.note.includes('Admin@123456'),
      JSON.stringify(publicAuth));
    await shot(page, '01-login.png');

    await loginAdmin(page);
    check('管理员凭独立云密码登录成功', (await page.$eval('.user-chip-name', el => el.textContent)).trim() === '墨韵主人');
    check('首页展示四部名著卡片', (await page.$$eval('.book-card', els => els.length)) === 4);
    await page.waitForTimeout(900);
    await shot(page, '02-home.png');

    console.log('desktop: DeepSeek QA');
    await page.evaluate(() => { location.hash = '#/qa'; });
    await page.waitForSelector('#chat-input', { timeout: 15000 });
    await page.fill('#chat-input', '为什么经典作品总能跨越时代打动读者？');
    await page.click('#chat-send');
    await page.waitForFunction(() => {
      const nodes = [...document.querySelectorAll('.chat-msg .md')];
      return nodes.some(n => n.textContent.trim().length > 200);
    }, null, { timeout: 120000 });
    await page.waitForTimeout(1000);
    const qaInfo = await page.evaluate(() => {
      const msgs = [...document.querySelectorAll('.chat-msg')];
      const last = msgs[msgs.length - 1];
      const src = last ? (last.querySelector('.msg-source') || {}).innerText || '' : '';
      const md = last ? (last.querySelector('.md') || {}).innerText || '' : '';
      return { src: src.trim(), len: md.trim().length };
    });
    check('公网问答：DeepSeek 回答已渲染', /DeepSeek/i.test(qaInfo.src) && qaInfo.len > 200, 'source=' + qaInfo.src + ' · text_len=' + qaInfo.len);
    await removeToasts(page);
    await shot(page, '03-qa-deepseek.png');

    console.log('desktop: graph');
    await page.evaluate(() => { location.hash = '#/graph'; });
    await page.waitForSelector('#graph-canvas', { timeout: 15000 });
    await page.waitForFunction(() => {
      const i = document.querySelector('#graph-info');
      return i && /398/.test(i.innerText) && /791/.test(i.innerText) && document.querySelectorAll('.legend-chip').length === 4;
    }, null, { timeout: 45000 });
    await page.waitForTimeout(1300);
    check('公网图谱：全量 398 人 / 791 条关系', true, (await page.$eval('#graph-info', el => el.innerText)).replace(/\s+/g, ' ').trim());
    await shot(page, '04-graph.png');

    console.log('desktop: wordcloud');
    await page.evaluate(() => { location.hash = '#/wordcloud'; });
    await page.waitForSelector('.wc-card .wc-chart canvas', { timeout: 25000 });
    await page.waitForTimeout(1500);
    check('公网词云：四张词云渲染', (await page.$$eval('.wc-card', els => els.length)) === 4, 'cards=' + (await page.$$eval('.wc-card', els => els.length)));
    await shot(page, '05-wordcloud.png', true);

    console.log('desktop: dashboard');
    await page.evaluate(() => { location.hash = '#/dashboard'; });
    await page.waitForSelector('.stat-grid', { timeout: 20000 });
    await page.waitForTimeout(2200);
    const statVals = await page.$$eval('.stat-value', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
    check('公网大屏：794 / 398 / 791 / 41 四项指标', statVals.join('|').includes('794') && statVals.join('|').includes('398') && statVals.join('|').includes('791') && statVals.join('|').includes('41'), statVals.join(' | '));
    check('公网大屏：图表已渲染', (await page.$$eval('.dash-chart canvas', els => els.length)) >= 5, 'canvas=' + (await page.$$eval('.dash-chart canvas', els => els.length)));
    await removeToasts(page);
    await shot(page, '06-dashboard.png', true);

    /* ============================ 手机视口 ============================ */
    console.log('mobile: public login + home + QA + dashboard');
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
    const m = await mctx.newPage();
    attach(m, 'mobile');
    await m.goto(BASE + '/#/login', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await m.waitForSelector('#auth-form', { timeout: 30000 });
    await m.waitForTimeout(700);
    await shot(m, '07-mobile-login.png');
    await loginAdmin(m);
    await m.waitForTimeout(700);
    check('手机视口首页可用（无横向溢出）', await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'scrollWidth=' + (await m.evaluate(() => document.documentElement.scrollWidth)));
    await shot(m, '08-mobile-home.png');

    await m.evaluate(() => { location.hash = '#/qa'; });
    await m.waitForSelector('#chat-input', { timeout: 15000 });
    await m.fill('#chat-input', '贾宝玉的父亲是谁？');
    await m.click('#chat-send');
    await m.waitForFunction(() => {
      const md = document.querySelector('.chat-msg .md');
      return md && md.textContent.includes('贾政');
    }, null, { timeout: 60000 });
    await m.waitForTimeout(800);
    check('手机视口问答：贾宝玉的父亲 → 贾政', true);
    check('手机视口问答页（无横向溢出）', await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'scrollWidth=' + (await m.evaluate(() => document.documentElement.scrollWidth)));
    await removeToasts(m);
    await shot(m, '09-mobile-qa.png');

    await m.evaluate(() => { location.hash = '#/dashboard'; });
    await m.waitForSelector('.stat-grid', { timeout: 20000 });
    await m.waitForTimeout(1800);
    check('手机视口数据大屏（无横向溢出）', await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'scrollWidth=' + (await m.evaluate(() => document.documentElement.scrollWidth)));
    await removeToasts(m);
    await shot(m, '10-mobile-dashboard.png');

    await mctx.close();
    await ctx.close();
  } catch (e) {
    ok = false;
    console.log('EXCEPTION  ' + (e && e.message ? e.message : String(e)));
    issues.push('exception: ' + (e && e.message ? e.message : String(e)));
  }
  await browser.close();

  const failed = results.filter(r => !r.ok);
  console.log('-'.repeat(64));
  console.log('公网浏览器验收：' + (results.length - failed.length) + '/' + results.length + ' 通过');
  console.log('控制台/请求问题：' + (issues.length ? issues.length + ' 条' : '0 条'));
  issues.slice(0, 20).forEach(x => console.log('  issue: ' + x));
  if (ok && failed.length === 0 && issues.length === 0) console.log('CLOUD_BROWSER_OK');
  else console.log('CLOUD_BROWSER_FAILED');
  process.exit(ok && failed.length === 0 && issues.length === 0 ? 0 : 1);
})();
