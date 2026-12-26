/* 墨韵 · 注册/登录/退出/权限 + 移动端响应式回归
   运行：node scripts/browser_misc.js http://127.0.0.1:8000 */
const { chromium } = require('C:/Users/17298/.dsh/profiles/desktop/node_modules/playwright-core');
const BASE = (process.argv[2] || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const CHROME = 'C:/Users/17298/AppData/Local/Google/Chrome/Application/chrome.exe';
const SHOTS = 'docs/screenshots';
const results = [];
const issues = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : '  —  ' + detail));
}
function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
function attach(page, tag) {
  page.on('pageerror', e => issues.push(tag + ' pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') issues.push(tag + ' console: ' + m.text()); });
  page.on('requestfailed', r => issues.push(tag + ' requestfailed: ' + r.url()));
  page.on('response', r => { if (r.status() >= 400) issues.push(tag + ' HTTP ' + r.status() + ' ' + r.url()); });
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

  /* ============================ 桌面：注册 / 登录 / 退出 / 权限 ============================ */
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' });
    const page = await ctx.newPage();
    attach(page, 'desktop');

    const uname = 'tester_' + String(Date.now()).slice(-6);
    await page.goto(BASE + '/#/register', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#auth-form', { timeout: 12000 });
    check('注册页打开', await page.title() === '注册 · 墨韵' || (await page.title()).includes('注册'), await page.title());
    await page.fill('#reg-nickname', '验收读者');
    await page.fill('#reg-username', uname);
    await page.fill('#reg-password', 'Test@123456');
    await page.fill('#reg-confirm', 'Test@123456');
    await page.click('#auth-submit');
    await page.waitForFunction(() => { const e = document.querySelector('#auth-error'); return e && !e.classList.contains('hidden'); }, null, { timeout: 5000 });
    check('注册未勾选协议时前端拦截', /同意|协议/.test(norm(await page.$eval('#auth-error', el => el.innerText))), norm(await page.$eval('#auth-error', el => el.innerText)));

    await page.check('#agree');
    await page.click('#auth-submit');
    await page.waitForFunction(() => location.hash.startsWith('#/home') && !!document.querySelector('.hero') && !!document.querySelector('.user-chip-name'), null, { timeout: 15000 });
    await page.waitForTimeout(500);
    const nick = norm(await page.$eval('.user-chip-name', el => el.textContent));
    check('UI 注册成功并自动登录', nick === '验收读者', nick + ' / @' + uname);
    const navTexts = await page.$$eval('.main-nav .nav-link', els => els.map(e => e.innerText.trim()));
    check('普通用户导航不含后台管理', navTexts.length === 5 && !navTexts.some(t => t.includes('后台')), navTexts.join(' / '));

    await page.evaluate(() => { location.hash = '#/admin'; });
    await page.waitForFunction(() => location.hash === '#/home', null, { timeout: 6000 });
    await page.waitForSelector('.hero');
    const guardToast = await page.evaluate(() => Array.from(document.querySelectorAll('.toast')).map(t => t.innerText).join(' | '));
    check('普通用户访问后台被拦截并提示', /仅管理员/.test(guardToast), norm(guardToast).slice(0, 60));

    // 退出登录
    await page.click('#user-chip');
    await page.waitForSelector('#user-dropdown:not(.hidden)');
    check('顶栏用户菜单可展开', norm(await page.$eval('#user-dropdown', el => el.innerText)).includes('个人中心'));
    await page.click('#logout-btn');
    await page.waitForSelector('#auth-form', { timeout: 8000 });
    await page.waitForFunction(() => location.hash.startsWith('#/login'));
    check('退出登录回到登录页并清除会话', await page.evaluate(() => !localStorage.getItem('moyun_token')), 'token=' + (await page.evaluate(() => localStorage.getItem('moyun_token'))));

    // 用刚注册的账号表单登录
    await page.fill('#login-username', uname);
    await page.fill('#login-password', 'Test@123456');
    await page.click('#auth-submit');
    await page.waitForFunction(() => location.hash.startsWith('#/home') && !!document.querySelector('.user-chip-name') && document.querySelector('.user-chip-name').textContent.trim() === '验收读者', null, { timeout: 12000 });
    check('注册账号可用登录表单重新登录', norm(await page.$eval('.user-chip-name', el => el.textContent)) === '验收读者');

    // 再退出，使用 demo 演示读者
    await page.click('#user-chip'); await page.waitForSelector('#user-dropdown:not(.hidden)'); await page.click('#logout-btn'); await page.waitForSelector('#auth-form');
    await page.click('.demo-btn:not(.admin)');
    await page.waitForFunction(() => location.hash.startsWith('#/home') && !!document.querySelector('.user-chip-name'), null, { timeout: 12000 });
    await page.waitForTimeout(400);
    check('演示读者 demo 可一键登录', norm(await page.$eval('.user-chip-name', el => el.textContent)) === '听雨书生', norm(await page.$eval('.user-chip-name', el => el.textContent)));
    const navDemo = await page.$$eval('.main-nav .nav-link', els => els.map(e => e.innerText.trim()));
    check('读者账号看不到后台入口', !navDemo.some(t => t.includes('后台')), navDemo.join(' / '));

    await page.evaluate(() => { location.hash = '#/admin'; });
    await page.waitForFunction(() => location.hash === '#/home', null, { timeout: 6000 });
    await page.waitForTimeout(300);
    const guardToast2 = await page.evaluate(() => Array.from(document.querySelectorAll('.toast')).map(t => t.innerText).join(' | '));
    check('读者进入后台路由被拦截并提示', /此页面仅管理员可访问/.test(guardToast2), norm(guardToast2).slice(0, 60));

    // 再次退出，管理员通过表单登录（验证表单提交流程）
    await page.click('#user-chip'); await page.waitForSelector('#user-dropdown:not(.hidden)'); await page.click('#logout-btn'); await page.waitForSelector('#auth-form');
    await page.fill('#login-username', 'admin');
    await page.fill('#login-password', 'Admin@123456');
    await page.click('#auth-submit');
    await page.waitForFunction(() => location.hash.startsWith('#/home') && !!document.querySelector('.user-chip-name') && document.querySelector('.user-chip-name').textContent.trim() === '墨韵主人', null, { timeout: 12000 });
    const navAdmin = await page.$$eval('.main-nav .nav-link', els => els.map(e => e.innerText.trim()));
    check('管理员表单登录成功且导航含后台管理', navAdmin.some(t => t.includes('后台')), navAdmin.join(' / '));
    await ctx.close();
  } catch (err) {
    console.log('DESKTOP SCRIPT ERROR: ' + (err && err.stack ? err.stack : err));
    results.push({ name: '桌面注册登录流程异常中断', ok: false });
  }

  /* ============================ 移动端 390×844 ============================ */
  try {
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
    const m = await mctx.newPage();
    attach(m, 'mobile');
    const noOverflow = async () => m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

    await m.goto(BASE + '/#/login', { waitUntil: 'domcontentloaded' });
    await m.waitForSelector('#auth-form', { timeout: 12000 });
    await m.waitForTimeout(700);
    await m.screenshot({ path: SHOTS + '/mobile-01-login.png' });
    check('移动端登录页无横向溢出', await noOverflow(), 'scrollWidth=' + (await m.evaluate(() => document.documentElement.scrollWidth)));

    await m.click('.demo-btn.admin');
    await m.waitForFunction(() => location.hash.startsWith('#/home') && !!document.querySelector('.hero'), null, { timeout: 15000 });
    await m.waitForTimeout(4300); // 等登录 toast 淡出，便于截图
    check('移动端首页无横向溢出', await noOverflow(), 'scrollWidth=' + (await m.evaluate(() => document.documentElement.scrollWidth)));
    await m.screenshot({ path: SHOTS + '/mobile-02-home.png' });
    check('移动端显示汉堡按钮并隐藏桌面导航', await m.evaluate(() => { const t = document.querySelector('#mobile-toggle'); const n = document.querySelector('.main-nav'); const cs = getComputedStyle(n); return !!t && getComputedStyle(t).display !== 'none' && (cs.display === 'none' || cs.visibility === 'hidden'); }));

    await m.click('#mobile-toggle');
    await m.waitForSelector('#mobile-nav.open');
    await m.waitForTimeout(350);
    const mobNavText = norm(await m.$eval('#mobile-nav', el => el.innerText));
    check('移动端抽屉导航可展开并列出菜单', mobNavText.includes('首页') && mobNavText.includes('后台管理') && mobNavText.includes('退出登录'), mobNavText.slice(0, 70));
    await m.screenshot({ path: SHOTS + '/mobile-03-menu.png' });
    await m.click('#mobile-nav a[href="#/qa"]');
    await m.waitForSelector('.qa-layout', { timeout: 8000 });
    await m.waitForTimeout(1700);
    await m.screenshot({ path: SHOTS + '/mobile-04-qa.png' });
    check('移动端问答页无横向溢出', await noOverflow());
    await m.fill('#chat-input', '莺儿是谁？');
    await m.press('#chat-input', 'Enter');
    await m.waitForSelector('.chat-msg.user', { timeout: 8000 });
    await m.waitForSelector('.answer-head', { timeout: 15000 });
    await m.waitForTimeout(450);
    const ans = norm(await m.$eval('.chat-body', el => el.innerText));
    check('移动端可发送问题并得到回答', ans.includes('莺儿') && ans.includes('宝钗'), ans.slice(0, 80));
    await m.screenshot({ path: SHOTS + '/mobile-05-qa-answer.png' });
    check('移动端问答结果页无横向溢出', await noOverflow());

    await m.evaluate(() => { location.hash = '#/graph?book=hongloumeng&focus=贾宝玉'; });
    await m.waitForSelector('#graph-canvas');
    await m.waitForFunction(() => /当前视野/.test((document.querySelector('#graph-info') || {}).innerText || '') && document.querySelectorAll('.graph-legend .legend-chip').length >= 3, null, { timeout: 20000 });
    await m.waitForTimeout(2300);
    check('移动端图谱无横向溢出', await noOverflow(), 'scrollWidth=' + (await m.evaluate(() => document.documentElement.scrollWidth)));
    await m.screenshot({ path: SHOTS + '/mobile-06-graph.png' });

    await m.evaluate(() => { location.hash = '#/wordcloud'; });
    await m.waitForFunction(() => document.querySelectorAll('.wc-chart canvas').length === 4, null, { timeout: 20000 });
    await m.waitForTimeout(1200);
    check('移动端词云单列布局且无横向溢出', await noOverflow() && (await m.evaluate(() => getComputedStyle(document.querySelector('.wc-grid')).gridTemplateColumns.split(' ').length === 1)), 'cols=' + (await m.evaluate(() => getComputedStyle(document.querySelector('.wc-grid')).gridTemplateColumns)));
    await m.screenshot({ path: SHOTS + '/mobile-07-wordcloud.png' });

    await m.evaluate(() => { location.hash = '#/dashboard'; });
    await m.waitForFunction(() => document.querySelectorAll('.stat-card').length === 4 && document.querySelectorAll('.dash-chart canvas, .reader-donut canvas').length >= 6, null, { timeout: 20000 });
    await m.waitForTimeout(1200);
    check('移动端数据大屏无横向溢出', await noOverflow(), 'scrollWidth=' + (await m.evaluate(() => document.documentElement.scrollWidth)));
    await m.screenshot({ path: SHOTS + '/mobile-08-dashboard.png' });

    await m.evaluate(() => { location.hash = '#/admin?tab=nodes'; });
    await m.waitForFunction(() => document.querySelectorAll('#admin-content tbody tr').length >= 5, null, { timeout: 12000 });
    await m.waitForTimeout(650);
    const tableWrap = await m.evaluate(() => { const w = document.querySelector('#admin-content .table-wrap'); return w ? { client: w.clientWidth, scroll: w.scrollWidth } : null; });
    check('移动端后台表格在容器内横向滚动，不撑破页面', (await noOverflow()) && !!tableWrap && tableWrap.scroll >= tableWrap.client, JSON.stringify(tableWrap) + ' doc=' + (await m.evaluate(() => document.documentElement.scrollWidth)));
    await m.screenshot({ path: SHOTS + '/mobile-09-admin.png' });

    await m.evaluate(() => { location.hash = '#/profile?tab=profile'; });
    await m.waitForSelector('#profile-form', { timeout: 12000 });
    await m.waitForTimeout(650);
    check('移动端个人中心无横向溢出', await noOverflow(), 'scrollWidth=' + (await m.evaluate(() => document.documentElement.scrollWidth)));
    await m.screenshot({ path: SHOTS + '/mobile-10-profile.png' });

    await mctx.close();
  } catch (err) {
    console.log('MOBILE SCRIPT ERROR: ' + (err && err.stack ? err.stack : err));
    results.push({ name: '移动端流程异常中断', ok: false });
    try { const pages = browser.contexts()[browser.contexts().length - 1].pages(); if (pages[0]) await pages[0].screenshot({ path: SHOTS + '/_mobile_error.png' }); } catch (e) {}
  }

  await browser.close();
  const failed = results.filter(r => !r.ok);
  console.log('\n===== 汇总：' + (results.length - failed.length) + ' / ' + results.length + ' 通过 =====');
  if (failed.length) console.log('未通过：' + failed.map(f => f.name).join('；'));
  console.log('浏览器 console/page/network 问题数：' + issues.length);
  issues.slice(0, 20).forEach(i => console.log('  ! ' + i));
})();
