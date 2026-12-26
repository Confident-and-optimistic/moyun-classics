/* 墨韵 · 浏览器交互回归（管理员视角）
   覆盖：首页轮播/图书弹窗/推荐问题、图谱搜索/图例/深度/侧栏/聚焦/重置、
   词云权重/点词/人物 chip/探索入口、大屏最近提问/角色条、后台检索与增删改查弹窗、
   个人中心问答展开与改密校验。运行：
   node scripts/browser_interactions.js http://127.0.0.1:8000
*/
const { chromium } = require('C:/Users/17298/.dsh/profiles/desktop/node_modules/playwright-core');
const BASE = (process.argv[2] || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const CHROME = 'C:/Users/17298/AppData/Local/Google/Chrome/Application/chrome.exe';
const SHOTS = 'docs/screenshots';

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : '  —  ' + detail));
}
function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
function hashDecoded() { return decodeURIComponent(location.hash); }

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' });
  const page = await ctx.newPage();
  const issues = [];
  page.on('pageerror', e => issues.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') issues.push('console: ' + m.text()); });
  page.on('requestfailed', r => issues.push('requestfailed: ' + r.url() + ' ' + ((r.failure() || {}).errorText || '')));
  page.on('response', r => { if (r.status() >= 400) issues.push('HTTP ' + r.status() + ' ' + r.url()); });

  try {
    /* ============================ 登录 / 首页 ============================ */
    await page.goto(BASE + '/#/login', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#auth-form');
    await page.click('.demo-btn.admin');
    await page.waitForFunction(() => location.hash.startsWith('#/home') && !!document.querySelector('.hero'), null, { timeout: 15000 });
    await page.waitForTimeout(1600);
    check('管理员经登录页一键登录进入首页', norm(await page.$eval('.user-chip-name', el => el.textContent)) === '墨韵主人', norm(await page.$eval('.user-chip-name', el => el.textContent)));

    const dots = await page.$$eval('.hero-dot', els => els.length);
    check('首页轮播 4 个切换点', dots === 4, 'count=' + dots);
    await page.click('[data-hero-dot="2"]');
    await page.waitForTimeout(450);
    const activeSlide = await page.$eval('.hero-slide.active', el => el.getAttribute('data-hero-slide'));
    const heroIndex = norm(await page.$eval('#hero-index', el => el.textContent));
    check('首页轮播切换至第三部（水浒传）', activeSlide === '2' && heroIndex === '叁', 'slide=' + activeSlide + ' index=' + heroIndex);

    await page.click('.book-card[data-book="sanguoyanyi"] .book-cover-wrap');
    await page.waitForSelector('.modal-card');
    const bookModalText = norm(await page.$eval('.modal-card', el => el.innerText));
    check('首页图书卡片打开详情弹窗', bookModalText.includes('三国演义') && bookModalText.includes('热门人物') && bookModalText.includes('探索人物图谱'), bookModalText.slice(0, 42));
    await page.screenshot({ path: SHOTS + '/13-book-modal.png' });
    await page.locator('.modal-card [data-close-modal]').first().click();
    await page.waitForFunction(() => !document.querySelector('.modal-card'));

    /* 推荐问题 → 问答（自动发送） */
    await page.locator('.ask-chip').first().click();
    await page.waitForFunction(() => location.hash.startsWith('#/qa'), null, { timeout: 6000 });
    await page.waitForSelector('.chat-msg.user', { timeout: 8000 });
    await page.waitForSelector('.answer-head', { timeout: 15000 });
    await page.waitForTimeout(500);
    check('首页推荐问题跳转问答并自动作答', (await page.$eval('.chat-msg .answer-head + .md, .answer-head ~ .md', el => el.textContent).catch(() => '')).includes('贾政') || norm(await page.$eval('.chat-body', el => el.innerText)).includes('贾政'));
    const followCount = await page.$$eval('.followup-btn', els => els.length);
    check('问答回答带推荐追问', followCount >= 2, 'followups=' + followCount);
    await page.waitForFunction(() => document.querySelectorAll('.aside-hist-item').length > 0, null, { timeout: 8000 }).catch(() => {});
    check('问答侧栏同步最近问答', (await page.$$eval('.aside-hist-item', els => els.length)) >= 1);

    /* ============================ 知识图谱 ============================ */
    await page.evaluate(() => { location.hash = '#/graph'; });
    await page.waitForSelector('#graph-canvas');
    await page.waitForFunction(() => /398/.test((document.querySelector('#graph-info') || {}).innerText || '') && document.querySelectorAll('.legend-chip').length === 4, null, { timeout: 25000 });
    await page.waitForTimeout(1000);
    const infoAll = norm(await page.$eval('#graph-info', el => el.innerText));
    check('全图展示 398 人 / 791 条关系', /398/.test(infoAll) && /791/.test(infoAll), infoAll);
    check('全图图例 4 部作品', (await page.$$eval('.legend-chip', els => els.length)) === 4);

    await page.click('.legend-chip[data-group="水浒传"]');
    await page.waitForFunction(() => { const c = document.querySelector('.legend-chip[data-group="水浒传"]'); const t = document.querySelector('#graph-info').innerText; return c && c.classList.contains('off') && !/398\s*人/.test(t.replace(/\s+/g, ' ')); }, null, { timeout: 8000 });
    await page.waitForTimeout(500);
    const infoHidden = norm(await page.$eval('#graph-info', el => el.innerText));
    check('点击图例可隐藏整组人物', /260/.test(infoHidden) && !/398/.test(infoHidden), infoHidden);
    await page.click('.legend-chip[data-group="水浒传"]');
    await page.waitForFunction(() => /398/.test(document.querySelector('#graph-info').innerText.replace(/\s+/g, ' ')), null, { timeout: 10000 });
    await page.waitForTimeout(300);
    check('再次点击图例恢复全部人物', /398/.test(norm(await page.$eval('#graph-info', el => el.innerText))));

    await page.click('#graph-book-seg [data-book="xiyouji"]');
    await page.waitForFunction(() => { const t = document.querySelector('#graph-info').innerText.replace(/\s+/g, ' '); return /33\s*人/.test(t) && /156\s*条关系/.test(t); }, null, { timeout: 15000 });
    await page.waitForTimeout(1200);
    check('切换作品筛选《西游记》', norm(await page.$eval('#graph-info', el => el.innerText)).includes('33') && decodeURIComponent(await page.evaluate(() => location.hash)).includes('book=xiyouji'), norm(await page.$eval('#graph-info', el => el.innerText)));

    await page.fill('#graph-search', '孙悟');
    await page.waitForSelector('#graph-suggest:not([hidden]) button[data-si]', { timeout: 10000 });
    const sugText = norm(await page.$eval('#graph-suggest', el => el.innerText));
    check('图谱搜索下拉建议命中孙悟空', sugText.includes('孙悟空'), sugText.slice(0, 45));
    await page.click('#graph-suggest button[data-si]');
    await page.waitForFunction(() => decodeURIComponent(location.hash).includes('focus=孙悟空') && document.querySelector('#graph-info') && /当前视野/.test(document.querySelector('#graph-info').innerText) && !/当前视野\s*33\s*人/.test(document.querySelector('#graph-info').innerText.replace(/\s+/g, ' ')), null, { timeout: 15000 });
    await page.waitForTimeout(2600);
    const infoFocus1 = norm(await page.$eval('#graph-info', el => el.innerText));
    const nodes1 = Number((infoFocus1.match(/(\d+)\s*人/) || [])[1]);
    check('搜索选择人物后以 TA 为中心聚焦', decodeURIComponent(await page.evaluate(() => location.hash)).includes('focus=孙悟空') && nodes1 > 0 && nodes1 < 33, infoFocus1);
    check('聚焦后出现一阶/二阶切换', await page.$eval('#graph-depth-seg', el => !el.hidden));

    await page.click('#graph-depth-seg [data-depth="2"]');
    await page.waitForFunction(prev => { const h = decodeURIComponent(location.hash); const t = document.querySelector('#graph-info') ? document.querySelector('#graph-info').innerText.replace(/\s+/g, ' ') : ''; const m = t.match(/(\d+)\s*人/); return h.includes('depth=2') && m && Number(m[1]) !== prev; }, nodes1, { timeout: 15000 });
    await page.waitForTimeout(2700);
    const infoFocus2 = norm(await page.$eval('#graph-info', el => el.innerText));
    const nodes2 = Number((infoFocus2.match(/(\d+)\s*人/) || [])[1]);
    check('切换到二阶关系后人物增多', nodes2 > nodes1, '一阶 ' + nodes1 + ' 人 → 二阶 ' + nodes2 + ' 人');
    await page.screenshot({ path: SHOTS + '/14-graph-depth2.png' });

    /* 通过 ECharts 布局坐标真实点击一个节点，验证侧栏与人物切换 */
    const cand = await page.evaluate(() => {
      const dom = document.getElementById('graph-canvas');
      const chart = window.echarts.getInstanceByDom(dom);
      const data = chart.getModel().getSeriesByIndex(0).getData();
      const r = dom.getBoundingClientRect();
      const list = [];
      for (let i = 0; i < data.count(); i++) {
        const nm = data.getName(i);
        const l = data.getItemLayout(i);
        if (!nm || !l) continue;
        const lx = (l[0] !== undefined ? l[0] : l.x), ly = (l[1] !== undefined ? l[1] : l.y);
        if (lx == null || ly == null) continue;
        const px = r.left + lx, py = r.top + ly;
        const safe = px > r.left + 110 && px < r.right - 360 && py > r.top + 85 && py < Math.min(r.bottom - 55, window.innerHeight - 30);
        list.push({ i, name: nm, x: px, y: py, safe });
      }
      const safe = list.filter(n => n.safe && n.name !== '孙悟空');
      const prefer = safe.filter(n => ['猪八戒', '唐僧', '沙僧', '观音菩萨', '白龙马'].indexOf(n.name) >= 0);
      return { pick: prefer[0] || safe[0] || list[0] || null, total: list.length, safeCount: safe.length };
    });
    check('聚焦视图存在可点击节点', !!cand.pick, JSON.stringify(cand.pick));
    if (cand.pick) {
      await page.mouse.click(cand.pick.x, cand.pick.y);
      await page.waitForSelector('.graph-side h3', { timeout: 8000 });
      const sideName = norm(await page.$eval('.graph-side h3', el => el.textContent));
      check('点击图谱节点打开人物侧栏', sideName === cand.pick.name, sideName);
      const sideText = norm(await page.$eval('.graph-side', el => el.innerText));
      check('侧栏展示小传与人物关系', sideText.includes('人物小传') && sideText.includes('人物关系'), sideText.slice(0, 70));
      await page.screenshot({ path: SHOTS + '/15-graph-side.png' });

      const relBtn = page.locator('.graph-side [data-rel-id]').first();
      check('侧栏关系人物可点击', (await relBtn.count()) > 0);
      if ((await relBtn.count()) > 0) {
        await relBtn.click();
        await page.waitForFunction(prev => { const h = document.querySelector('.graph-side h3'); return h && h.textContent.trim() !== prev; }, sideName, { timeout: 6000 });
        const sideName2 = norm(await page.$eval('.graph-side h3', el => el.textContent));
        check('点击侧栏关系人物可切换档案', sideName2 !== sideName, sideName + ' → ' + sideName2);
        await page.locator('.graph-side [data-side-focus]').click();
        await page.waitForFunction(nm => decodeURIComponent(location.hash).includes('focus=' + nm), sideName2, { timeout: 10000 });
        await page.waitForFunction(() => !document.querySelector('.graph-side'), null, { timeout: 8000 });
        await page.waitForTimeout(1800);
        const infoFocus3 = norm(await page.$eval('#graph-info', el => el.innerText));
        check('“以 TA 为中心”重新聚焦并收起侧栏', decodeURIComponent(await page.evaluate(() => location.hash)).includes('focus=' + sideName2) && !infoFocus3.includes(String(nodes2) + ' 人'), sideName2 + ' · ' + infoFocus3);
      }
    }

    await page.click('#graph-reset');
    await page.waitForFunction(() => { const h = decodeURIComponent(location.hash); const t = document.querySelector('#graph-info').innerText.replace(/\s+/g, ' '); return !h.includes('focus=') && /33\s*人/.test(t) && /156\s*条关系/.test(t); }, null, { timeout: 12000 });
    await page.waitForTimeout(600);
    check('重置视野回到《西游记》全量 33 人 / 156 条关系', !decodeURIComponent(await page.evaluate(() => location.hash)).includes('focus=') && /33/.test(norm(await page.$eval('#graph-info', el => el.innerText))) && await page.$eval('#graph-depth-seg', el => el.hidden));

    /* ============================ 人物词云 ============================ */
    await page.evaluate(() => { location.hash = '#/wordcloud'; });
    await page.waitForFunction(() => document.querySelectorAll('.wc-card').length === 4 && document.querySelectorAll('.wc-chart canvas').length === 4, null, { timeout: 18000 });
    await page.waitForTimeout(1100);
    check('词云四部作品卡片与图表齐全', (await page.$$eval('.wc-card', els => els.length)) === 4 && (await page.$$eval('.wc-chart canvas', els => els.length)) === 4);
    const footAll = norm(await page.$eval('[data-wc-foot="hongloumeng"]', el => el.innerText));
    await page.click('[data-wc-mode="degree"]');
    await page.waitForTimeout(900);
    const degreeNote = norm(await page.$eval('#wc-note', el => el.innerText));
    const degreeActive = await page.$eval('[data-wc-mode="degree"]', el => el.classList.contains('active'));
    const footDegree = norm(await page.$eval('[data-wc-foot="hongloumeng"]', el => el.innerText));
    check('词云切换到“关系度”权重', degreeActive && degreeNote.includes('关系度') && footDegree !== footAll, degreeNote);

    await page.click('[data-wc-mode="demand"]');
    await page.waitForTimeout(900);
    const demandNote = norm(await page.$eval('#wc-note', el => el.innerText));
    const demandActive = await page.$eval('[data-wc-mode="demand"]', el => el.classList.contains('active'));
    const footDemand = norm(await page.$eval('[data-wc-foot="hongloumeng"]', el => el.innerText));
    check('词云切换到“提问热度”且榜单随权重变化', demandActive && demandNote.includes('提问热度') && footDemand !== footDegree && footDemand.includes('薛宝琴'), footDemand.slice(0, 60));
    await page.screenshot({ path: SHOTS + '/16-wordcloud-demand.png' });

    await page.click('[data-wc-mode="all"]');
    await page.waitForTimeout(800);
    check('词云切回“综合热度”', await page.$eval('[data-wc-mode="all"]', el => el.classList.contains('active')));

    /* 真实点击云中词（孙悟空）→ 图谱聚焦 */
    await page.locator('#wc-chart-xiyouji').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const wordPos = await page.evaluate(() => {
      const dom = document.getElementById('wc-chart-xiyouji');
      const chart = window.echarts.getInstanceByDom(dom);
      if (!chart) return { error: 'no chart' };
      const list = chart.getZr().storage.getDisplayList();
      const el = list.filter(e => e.style && e.style.text === '孙悟空')[0];
      if (!el || !el.transform) return { error: 'no word', count: list.length };
      const r = dom.getBoundingClientRect();
      return { x: r.left + el.transform[4], y: r.top + el.transform[5], w: r.width, h: r.height };
    });
    check('词云图中找到“孙悟空”词元', !wordPos.error, JSON.stringify(wordPos));
    if (!wordPos.error) {
      await page.mouse.click(wordPos.x, wordPos.y);
      await page.waitForFunction(() => decodeURIComponent(location.hash).includes('book=xiyouji') && decodeURIComponent(location.hash).includes('focus=孙悟空'), null, { timeout: 10000 });
      await page.waitForSelector('#graph-canvas');
      await page.waitForFunction(() => /当前视野/.test((document.querySelector('#graph-info') || {}).innerText || ''), null, { timeout: 15000 });
      check('点击词云中的词跳转知识图谱聚焦', decodeURIComponent(await page.evaluate(() => location.hash)).includes('focus=孙悟空'));
    }

    await page.evaluate(() => { location.hash = '#/wordcloud'; });
    await page.waitForFunction(() => document.querySelectorAll('.wc-chart canvas').length === 4, null, { timeout: 18000 });
    await page.waitForTimeout(700);
    await page.locator('[data-wc-foot="sanguoyanyi"] [data-wc-name]').first().click();
    await page.waitForFunction(() => decodeURIComponent(location.hash).includes('book=sanguoyanyi') && decodeURIComponent(location.hash).includes('focus='), null, { timeout: 10000 });
    await page.waitForSelector('#graph-canvas');
    check('词云底部人物 chip 跳转图谱', decodeURIComponent(await page.evaluate(() => location.hash)).includes('book=sanguoyanyi'), decodeURIComponent(await page.evaluate(() => location.hash)));

    await page.evaluate(() => { location.hash = '#/wordcloud'; });
    await page.waitForFunction(() => document.querySelectorAll('.wc-chart canvas').length === 4, null, { timeout: 18000 });
    await page.waitForTimeout(600);
    await page.locator('[data-wc-explore="hongloumeng"]').click();
    await page.waitForFunction(() => decodeURIComponent(location.hash).includes('book=hongloumeng') && !decodeURIComponent(location.hash).includes('focus='), null, { timeout: 10000 });
    await page.waitForFunction(() => /105/.test(document.querySelector('#graph-info').innerText) && /187/.test(document.querySelector('#graph-info').innerText), null, { timeout: 15000 });
    check('词云“探索人物关系”进入《红楼梦》全图 105 / 187', decodeURIComponent(await page.evaluate(() => location.hash)).includes('book=hongloumeng'));

    /* ============================ 数据大屏 ============================ */
    await page.evaluate(() => { location.hash = '#/dashboard'; });
    await page.waitForFunction(() => document.querySelectorAll('.stat-card').length === 4 && document.querySelectorAll('.dash-chart canvas, .reader-donut canvas').length >= 6, null, { timeout: 18000 });
    await page.waitForTimeout(1200);
    const statText = norm(await page.$eval('.stat-grid', el => el.innerText));
    check('数据大屏四张核心指标卡', (await page.$$eval('.stat-card', els => els.length)) === 4 && statText.includes('794') && statText.includes('398') && statText.includes('791') && statText.includes('41'), statText.slice(0, 90));
    check('数据大屏 6 张图表 + 最近提问列表', (await page.$$eval('.dash-chart canvas, .reader-donut canvas', els => els.length)) >= 6 && (await page.$('#dc-recent')) !== null);

    const recentBtn = page.locator('[data-recent-q]').first();
    const recentQ = await recentBtn.getAttribute('data-recent-q');
    await recentBtn.click();
    await page.waitForFunction(() => location.hash.startsWith('#/qa'), null, { timeout: 8000 });
    await page.waitForSelector('.chat-msg.user');
    await page.waitForSelector('.answer-head', { timeout: 15000 });
    check('最近提问点击可直接回到问答并带出问题', (await page.$eval('.chat-msg.user', el => el.innerText)).indexOf(recentQ) >= 0, recentQ);

    await page.evaluate(() => { location.hash = '#/dashboard'; });
    await page.waitForFunction(() => document.querySelectorAll('.stat-card').length === 4 && document.querySelectorAll('.dash-chart canvas, .reader-donut canvas').length >= 6, null, { timeout: 18000 });
    await page.waitForTimeout(1300);
    await page.locator('#dc-role').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const roleInfo = await page.evaluate(() => {
      const dom = document.getElementById('dc-role');
      const chart = window.echarts.getInstanceByDom(dom);
      if (!chart) return { error: 'no chart' };
      const d = chart.getModel().getSeriesByIndex(0).getData();
      let it = null;
      try { it = d.getItemLayout(0); } catch (e) { it = null; }
      const r = dom.getBoundingClientRect();
      const opt = chart.getOption();
      const name = opt.yAxis && opt.yAxis[0] && opt.yAxis[0].data ? opt.yAxis[0].data[0] : '';
      if (!it) return { error: 'no layout', name };
      let x, y;
      if (it.x !== undefined && it.width !== undefined) { x = it.x + it.width / 2; y = it.y + it.height / 2; }
      else { x = it[0]; y = it[1]; }
      return { name, x: r.left + x, y: r.top + y, layout: { x: it.x, y: it.y, width: it.width, height: it.height } };
    });
    check('角色热度图首个柱条可定位', !roleInfo.error && !!roleInfo.name, JSON.stringify(roleInfo));
    if (!roleInfo.error && roleInfo.name) {
      await page.mouse.click(roleInfo.x, roleInfo.y);
      await page.waitForFunction(() => location.hash.startsWith('#/graph'), null, { timeout: 8000 }).catch(() => {});
      const h = decodeURIComponent(await page.evaluate(() => location.hash));
      check('点击角色热度柱条跳转人物图谱', h.startsWith('#/graph') && h.includes('focus=' + roleInfo.name), h);
    }
    await page.screenshot({ path: SHOTS + '/17-dashboard-interactions.png' }).catch(() => {});

    /* ============================ 后台管理 ============================ */
    await page.evaluate(() => { location.hash = '#/admin?tab=nodes'; });
    await page.waitForSelector('.admin-tab');
    await page.waitForFunction(() => document.querySelectorAll('#admin-content .data-table tbody tr').length === 10, null, { timeout: 12000 });
    check('后台人物节点表格与三个 tab 就绪', (await page.$$eval('.admin-tab', els => els.length)) === 3 && (await page.$$eval('#admin-content tbody tr', els => els.length)) === 10);

    // 检索
    await page.fill('#admin-content input[name="search"]', '宝玉');
    await page.locator('#admin-content button[type="submit"]').click();
    await page.waitForFunction(() => { const t = document.querySelector('#admin-content .tb-count'); return t && !/398/.test(t.innerText) && document.querySelector('#admin-content tbody tr') && /贾宝玉/.test(document.querySelector('#admin-content tbody').innerText); }, null, { timeout: 8000 });
    check('后台人物检索“宝玉”命中', /贾宝玉/.test(await page.$eval('#admin-content tbody', el => el.innerText)));
    await page.screenshot({ path: SHOTS + '/18-admin-nodes-search.png' });

    // 编辑弹窗（已有人物：作品锁定）
    await page.locator('#admin-content tbody tr').filter({ hasText: '贾宝玉' }).locator('[data-action="node-edit"]').click();
    await page.waitForSelector('#node-form');
    const editName = await page.$eval('#node-name', el => el.value);
    const editBookDisabled = await page.$eval('#node-book', el => el.disabled);
    check('编辑节点弹窗回填名称且锁定所属作品', editName === '贾宝玉' && editBookDisabled === true, editName + ' / disabled=' + editBookDisabled);
    await page.locator('.modal-card .modal-close').click();
    await page.waitForFunction(() => !document.querySelector('.modal-card'));

    // 清空检索后新增临时人物 → 删除
    await page.fill('#admin-content input[name="search"]', '');
    await page.locator('#admin-content button[type="submit"]').click();
    await page.waitForFunction(() => /398/.test((document.querySelector('#admin-content .tb-count') || {}).innerText || ''), null, { timeout: 8000 });
    await page.click('[data-action="node-add"]');
    await page.waitForSelector('#node-form');
    await page.fill('#node-name', '验收临时人物');
    await page.selectOption('#node-book', 'hongloumeng');
    await page.waitForTimeout(250);
    await page.selectOption('#node-category', '其他').catch(() => {});
    await page.fill('#node-summary', '自动化验收用临时人物，验收后即删除。');
    check('新增人物弹窗可填写且作品-类别联动', (await page.$eval('#node-category', el => el.options.length)) >= 2, norm(await page.$eval('#node-category', el => el.innerText)));
    await page.click('#node-save');
    await page.waitForFunction(() => !document.querySelector('#node-form'), null, { timeout: 8000 });
    await page.waitForFunction(() => { const t = document.querySelector('#admin-content .tb-count'); const c = document.querySelector('#tab-count-nodes'); return t && /399/.test(t.innerText) && c && c.textContent.trim() === '399'; }, null, { timeout: 10000 });
    check('新增人物后列表与 tab 计数更新为 399', /399/.test(await page.$eval('#tab-count-nodes', el => el.textContent)));

    await page.fill('#admin-content input[name="search"]', '验收临时人物');
    await page.locator('#admin-content button[type="submit"]').click();
    await page.waitForFunction(() => { const t = document.querySelector('#admin-content tbody'); return t && /验收临时人物/.test(t.innerText); }, null, { timeout: 8000 });
    const tempRow = page.locator('#admin-content tbody tr').filter({ hasText: '验收临时人物' });
    check('检索到刚新增的临时人物', (await tempRow.count()) === 1);
    await tempRow.locator('[data-action="node-delete"]').click();
    await page.waitForSelector('[data-confirm-ok]');
    check('删除人物弹出确认对话框', norm(await page.$eval('.modal-card', el => el.innerText)).includes('删除人物'));
    await page.click('[data-confirm-ok]');
    await page.waitForFunction(() => { const t = document.querySelector('#admin-content tbody'); return t && !/验收临时人物/.test(t.innerText); }, null, { timeout: 10000 });
    await page.fill('#admin-content input[name="search"]', '');
    await page.locator('#admin-content button[type="submit"]').click();
    await page.waitForFunction(() => /398/.test((document.querySelector('#admin-content .tb-count') || {}).innerText || '') && /398/.test((document.querySelector('#tab-count-nodes') || {}).textContent || ''), null, { timeout: 10000 });
    check('删除临时人物后计数恢复 398', /398/.test(await page.$eval('#tab-count-nodes', el => el.textContent)));

    // 关系管理
    await page.click('.admin-tab[href="#/admin?tab=relations"]');
    await page.waitForFunction(() => location.hash.includes('tab=relations') && document.querySelectorAll('#admin-content .data-table tbody tr .rel-badge').length === 10, null, { timeout: 12000 });
    check('关系管理表格渲染', (await page.$$eval('#admin-content tbody tr', els => els.length)) === 10 && (await page.$$eval('#admin-content tbody tr .rel-badge', els => els.length)) === 10);
    await page.screenshot({ path: SHOTS + '/18b-admin-relations.png' });
    await page.click('[data-action="relation-add"]');
    await page.waitForSelector('#rel-form');
    await page.selectOption('#rel-book', 'hongloumeng');
    await page.waitForTimeout(300);
    const relNodeVals = await page.$$eval('#rel-source option', els => els.map(o => o.value));
    if (relNodeVals.length > 1) {
      await page.selectOption('#rel-source', relNodeVals[0]);
      await page.selectOption('#rel-target', relNodeVals[1]);
    }
    await page.fill('#rel-name', '验收关系');
    await page.waitForTimeout(200);
    const preview = norm(await page.$eval('#rel-preview', el => el.innerText));
    check('新增关系弹窗实时语义预览', preview.includes('验收关系') && preview.includes('是'), preview);
    await page.locator('.modal-card .modal-close').click();
    await page.waitForFunction(() => !document.querySelector('.modal-card'));

    await page.fill('#admin-content input[name="search"]', '贾宝玉');
    await page.locator('#admin-content button[type="submit"]').click();
    await page.waitForFunction(() => { const t = document.querySelector('#admin-content tbody'); return t && /贾宝玉/.test(t.innerText) && !/筛选结果\s*791/.test((document.querySelector('#admin-content .tb-count') || {}).innerText || ''); }, null, { timeout: 8000 });
    check('关系检索“贾宝玉”命中', /贾宝玉/.test(await page.$eval('#admin-content tbody', el => el.innerText)));
    await page.locator('#admin-content tbody tr').first().locator('[data-action="relation-edit"]').click();
    await page.waitForSelector('#rel-form');
    const relEditName = await page.$eval('#rel-name', el => el.value);
    check('编辑关系弹窗回填关系名', relEditName.length > 0, relEditName);
    await page.locator('.modal-card .modal-close').click();
    await page.waitForFunction(() => !document.querySelector('.modal-card'));

    // 用户管理
    await page.click('.admin-tab[href="#/admin?tab=users"]');
    await page.waitForFunction(() => location.hash.includes('tab=users') && document.querySelectorAll('#admin-content .summary-chip').length === 4 && document.querySelectorAll('#admin-content tbody tr[data-user-id]').length === 10, null, { timeout: 12000 });
    const chips = norm(await page.$eval('#admin-content .summary-chips', el => el.innerText));
    check('用户管理摘要（全部/管理员/启用/停用）', chips.includes('全部用户') && chips.includes('41') && chips.includes('管理员'), chips);
    check('当前管理员行的角色下拉被禁用', await page.evaluate(() => { const row = Array.from(document.querySelectorAll('#admin-content tbody tr[data-user-id]')).find(tr => /@admin|admin/.test(tr.innerText) && /墨韵主人/.test(tr.innerText)); const s = row && row.querySelector('[data-user-role]'); return !!(s && s.disabled); }));
    await page.screenshot({ path: SHOTS + '/19-admin-users.png' });
    await page.fill('#admin-content input[name="search"]', 'demo');
    await page.locator('#admin-content button[type="submit"]').click();
    await page.waitForFunction(() => { const t = document.querySelector('#admin-content tbody'); return t && /听雨书生/.test(t.innerText) && document.querySelectorAll('#admin-content tbody tr[data-user-id]').length === 1; }, null, { timeout: 8000 });
    check('用户检索“demo”命中听雨书生', /听雨书生/.test(await page.$eval('#admin-content tbody', el => el.innerText)));
    await page.selectOption('#admin-content tbody tr[data-user-id] [data-user-role]', 'admin');
    await page.waitForSelector('[data-confirm-cancel]');
    check('调整用户角色触发确认对话框', norm(await page.$eval('.modal-card', el => el.innerText)).includes('调整用户角色'));
    await page.click('[data-confirm-cancel]');
    await page.waitForFunction(() => !document.querySelector('.modal-card'));
    await page.waitForTimeout(250);
    check('取消角色调整后下拉恢复原值', await page.$eval('#admin-content tbody tr[data-user-id] [data-user-role]', el => el.value) === 'user');

    /* ============================ 个人中心 ============================ */
    await page.evaluate(() => { location.hash = '#/profile?tab=history'; });
    await page.waitForSelector('.history-item', { timeout: 12000 });
    const histCount = await page.$$eval('.history-item', els => els.length);
    check('个人中心问答记录列表渲染', histCount >= 1, 'items=' + histCount);
    await page.locator('.history-q').first().click();
    await page.waitForSelector('.history-item.open');
    const openText = norm(await page.$eval('.history-item.open .history-a', el => el.innerText));
    check('点击问答记录可展开完整答案', openText.length > 20 && (await page.$eval('.history-item.open .history-q', el => el.getAttribute('aria-expanded'))) === 'true', openText.slice(0, 48));
    await page.screenshot({ path: SHOTS + '/20-profile-history.png' });

    await page.evaluate(() => { location.hash = '#/profile?tab=security'; });
    await page.waitForSelector('#password-form', { timeout: 8000 });
    await page.fill('#pw-old', 'Admin@123456');
    await page.fill('#pw-new', 'Abcd@12345');
    await page.fill('#pw-confirm', 'Abcd@12346');
    await page.click('#password-save');
    await page.waitForFunction(() => { const e = document.querySelector('#password-error'); return e && !e.classList.contains('hidden'); }, null, { timeout: 7000 });
    check('修改密码前端校验两次输入不一致', /不一致|不同/.test(norm(await page.$eval('#password-error', el => el.innerText))), norm(await page.$eval('#password-error', el => el.innerText)));

    await page.evaluate(() => { location.hash = '#/profile?tab=profile'; });
    await page.waitForSelector('#profile-form');
    const profileFields = await page.$$eval('#profile-form input, #profile-form select, #profile-form textarea', els => els.length);
    check('个人资料表单字段完整（含头像）', profileFields >= 10 && (await page.$('#avatar-file')) !== null, 'fields=' + profileFields);
    await page.click('#profile-save');
    await page.waitForFunction(() => document.querySelector('.toast') && /保存/.test(document.querySelector('.toast').innerText), null, { timeout: 8000 }).catch(() => {});
    check('保存个人资料成功提示', /保存/.test(await page.evaluate(() => { const t = document.querySelector('.toast'); return t ? t.innerText : ''; })));

  } catch (err) {
    console.log('SCRIPT ERROR: ' + (err && err.stack ? err.stack : err));
    results.push({ name: '脚本异常中断', ok: false });
    await page.screenshot({ path: SHOTS + '/_interaction_error.png' }).catch(() => {});
  } finally {
    const failed = results.filter(r => !r.ok);
    console.log('\n===== 汇总：' + (results.length - failed.length) + ' / ' + results.length + ' 通过 =====');
    if (failed.length) console.log('未通过：' + failed.map(f => f.name).join('；'));
    console.log('浏览器 console/page/network 问题数：' + issues.length);
    issues.slice(0, 20).forEach(i => console.log('  ! ' + i));
    await browser.close();
  }
})();
