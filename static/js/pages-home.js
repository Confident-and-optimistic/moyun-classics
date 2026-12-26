/* ==========================================================================
   首页 · 墨韵
   数字人文阅读门户：四书轮播、推荐提问、名著卡片与详情。
   ========================================================================== */
(function () {
  'use strict';

  var MY = window.MY;
  var esc = MY.esc;
  var icon = MY.icon;

  var HERO_COPY = {
    hongloumeng: {
      title: '一梦入红楼',
      highlight: '字里见众生',
      lead: '大观园里的诗、花、眼泪与日常。循着人物关系，走进一场关于青春、家族与幻灭的长梦。',
      seal: '开卷有益'
    },
    sanguoyanyi: {
      title: '一壶浊酒喜相逢',
      highlight: '古今多少事',
      lead: '群雄逐鹿，智计交锋。从桃园结义到三分归晋，在人物的亲疏与阵营之间重读三国风云。',
      seal: '天下大势'
    },
    shuihuzhuan: {
      title: '替天行道聚义',
      highlight: '快意写江湖',
      lead: '一百单八将，各有来处与归途。由兄弟、师徒与仇敌织成的江湖，正在图谱里徐徐展开。',
      seal: '忠义千秋'
    },
    xiyouji: {
      title: '十万八千里路',
      highlight: '一念向西行',
      lead: '师徒四人，神魔精怪，八十一难。在磨难与关系之间，看见一场修心之旅的万千面相。',
      seal: '西天取经'
    }
  };

  var HERO_FALLBACK = {
    title: '展卷入梦', highlight: '与经典重逢', lead: '以知识图谱为骨，以原著文本为魂。', seal: '开卷有益'
  };

  function heroCopy(book) {
    return HERO_COPY[book.key] || HERO_FALLBACK;
  }

  function heroInnerHtml(book) {
    var c = heroCopy(book);
    return '<div class="hero-inner">' +
      '<div class="hero-kicker">' + esc(book.dynasty || '古典文学') + ' · ' + esc(book.genre || '中国古典名著') + '</div>' +
      '<h1>' + esc(c.title) + '<br><span>' + esc(c.highlight) + '</span></h1>' +
      '<p class="hero-lead">' + esc(c.lead) + '</p>' +
      '<div class="hero-caption"><span class="cap-book">' + icon('book-open', 12) + esc(book.name) + '</span><span class="cap-quote">「' + esc(book.tagline || '') + '」</span></div>' +
      '<div class="hero-actions">' +
      '<a class="btn btn-primary" href="#/qa">' + icon('message-square', 16) + '<span>与墨韵共读</span></a>' +
      '<a class="btn btn-ghost" href="#/graph?book=' + encodeURIComponent(book.key) + '">' + icon('share-2', 15) + '<span>走进' + esc(book.short || book.name) + '图谱</span>' + icon('arrow-up-right', 14) + '</a>' +
      '</div></div>';
  }

  function askChip(item) {
    var label = typeof item === 'string' ? item : (item && (item.label || item.question || ''));
    if (!label) return '';
    return '<button type="button" class="ask-chip" data-ask="' + esc(label) + '">' + esc(label) + '<span class="arr">' + icon('arrow-right', 11) + '</span></button>';
  }

  function bookCardHtml(book) {
    var idx = 0;
    return '<article class="book-card" data-book="' + esc(book.key) + '" tabindex="0" role="button" aria-label="查看《' + esc(book.name) + '》详情" style="--accent:' + esc(book.accent) + ';--accent-soft:' + esc(book.accent_soft || '#f1e8db') + '">' +
      '<div class="book-cover-wrap">' +
      '<img class="book-cover" src="' + esc(book.cover) + '" alt="《' + esc(book.name) + '》封面" loading="lazy">' +
      '<span class="book-num">' + esc(book.dynasty || '古典名著') + ' · ' + esc(book.author || '佚名') + '</span>' +
      '<span class="book-index-seal" aria-hidden="true">' + esc(book.index || '书') + '<small>卷</small></span>' +
      '</div>' +
      '<div class="book-body">' +
      '<div class="book-title-row"><h3 class="book-name">' + esc(book.name) + '</h3><span class="book-author">' + esc(book.author || '') + ' 著</span></div>' +
      '<p class="book-desc">' + esc(book.desc || book.summary || '') + '</p>' +
      '<div class="book-tags">' + (book.themes || []).slice(0, 2).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div>' +
      '<div class="book-card-foot">' +
      '<span class="book-stat">' + icon('users', 12) + '<b>' + esc(book.nodes) + '</b> 人物</span>' +
      '<span class="book-stat">' + icon('share-2', 12) + '<b>' + esc(book.relations) + '</b> 关系</span>' +
      '<button type="button" class="book-arrow" aria-label="查看' + esc(book.name) + '详情" data-book="' + esc(book.key) + '">' + icon('arrow-right', 15) + '</button>' +
      '</div></div></article>';
  }

  function featureStripHtml(stats) {
    var items = [
      { ico: 'message-square', title: '智能问答', sub: '循着图谱与原文，为你解疑' },
      { ico: 'share-2', title: '知识图谱', sub: '791 条人物关系，可查可探' },
      { ico: 'cloud', title: '人物词云', sub: '四部名著的众生面相' },
      { ico: 'bar-chart-2', title: '数据洞察', sub: '问答热度与读者画像' }
    ];
    return items.map(function (it) {
      return '<div class="feature-item"><span class="feature-ico">' + icon(it.ico, 19) + '</span><div><strong>' + esc(it.title) + '</strong><span>' + esc(it.sub) + '</span></div></div>';
    }).join('');
  }

  function skeletonHtml() {
    return '<div class="page"><div class="skeleton" style="height:500px;border-radius:26px;margin-bottom:18px"></div>' +
      '<div class="skeleton" style="height:46px;border-radius:15px;margin-bottom:34px"></div>' +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:20px">' +
      '<div class="skeleton" style="height:360px;border-radius:18px"></div>'.repeat(4) + '</div></div>';
  }

  function openBookModal(key) {
    MY.api('/api/books/' + encodeURIComponent(key)).then(function (res) {
      var b = res.book;
      var html = '<div class="modal-backdrop" data-modal-backdrop><div class="modal-card wide" role="dialog" aria-modal="true" aria-labelledby="book-modal-title">' +
        '<div class="modal-head"><span class="modal-icon" style="background:' + esc(b.accent_soft || '#f3e4de') + ';color:' + esc(b.accent || '#a33a31') + '">' + icon('book-open', 21) + '</span>' +
        '<div><h3 id="book-modal-title">《' + esc(b.name) + '》</h3><div class="modal-sub">' + esc(b.dynasty || '') + ' · ' + esc(b.author || '') + ' · ' + esc(b.genre || '') + '</div></div>' +
        '<button type="button" class="btn-icon modal-close" data-close-modal aria-label="关闭图书详情">' + icon('x', 18) + '</button></div>' +
        '<div class="modal-body"><div class="book-modal" style="--accent:' + esc(b.accent) + '">' +
        '<div><div class="book-modal-cover"><img src="' + esc(b.cover) + '" alt="《' + esc(b.name) + '》封面"></div>' +
        '<div class="book-modal-section" style="margin-top:14px"><h4>' + icon('star', 13) + ' 热门人物</h4><div>' + (b.top_people || []).slice(0, 8).map(function (p) { return '<span class="tag">' + esc(p.name) + ' <small style="opacity:.6">' + esc(p.degree) + '</small></span>'; }).join('') + '</div></div></div>' +
        '<div><div class="book-modal-meta"><span class="badge badge-red">' + esc(b.chapters || '章回体') + '</span><span class="badge">' + icon('users', 11) + ' ' + esc(b.nodes) + ' 位人物</span><span class="badge">' + icon('share-2', 11) + ' ' + esc(b.relations) + ' 条关系</span></div>' +
        '<div class="book-modal-quote">「' + esc(b.tagline || '') + '」<small>—— ' + esc(b.tagline_source || '') + '</small></div>' +
        '<div class="book-modal-section"><h4>' + icon('feather', 13) + ' 一书一世界</h4><p>' + esc(b.summary || '') + '</p></div>' +
        '<div class="book-modal-section"><h4>' + icon('lightbulb', 13) + ' 阅读主题</h4><div>' + (b.themes || []).map(function (t) { return '<span class="tag red">' + esc(t) + '</span>'; }).join('') + '</div></div>' +
        '<div class="book-modal-section"><h4>' + icon('compass', 13) + ' 经典情节</h4><div>' + (b.episodes || []).map(function (e) { return '<span class="tag">' + esc(e) + '</span>'; }).join('') + '</div></div>' +
        '<div class="book-modal-section"><h4>' + icon('book-open', 13) + ' 阅读建议</h4><p>' + esc(b.reading || '') + '</p></div>' +
        '<div class="modal-foot" style="padding:16px 0 0;justify-content:flex-start;flex-wrap:wrap">' +
        '<a class="btn btn-primary" href="#/graph?book=' + encodeURIComponent(b.key) + '" data-close-modal>' + icon('share-2', 15) + '探索人物图谱</a>' +
        '<a class="btn btn-outline" href="#/qa?q=' + encodeURIComponent('《' + b.name + '》主要讲了什么？') + '" data-close-modal>' + icon('message-square', 15) + '问问墨韵</a>' +
        '</div></div></div></div></div>';
      MY.openModal(html);
    }).catch(function (err) {
      MY.toast(MY.safeError(err, '图书详情加载失败'), 'error');
    });
  }

  MY.views.home = async function () {
    MY.shell('home', skeletonHtml(), { pageClass: 'home-page' });
    document.title = '墨韵 · 四大名著智能问答与分析平台';
    var res;
    try {
      res = await MY.api('/api/home');
    } catch (err) {
      MY.shell('home', '<div class="card empty-state" style="margin-top:30px;padding:64px 20px"><div class="empty-ico">' + icon('alert-triangle', 24) + '</div><strong>首页暂时无法打开</strong><p>' + esc(MY.safeError(err, '请稍后重试')) + '</p><button type="button" class="btn btn-primary" style="margin-top:14px" onclick="MY.reload()">' + icon('rotate-cw', 15) + '重新加载</button></div>');
      return;
    }
    var books = res.books || [];
    if (!books.length) {
      MY.shell('home', '<div class="card empty-state" style="margin-top:30px;padding:64px 20px"><strong>书架还是空的</strong><p>请先在后台添加名著与知识节点。</p></div>');
      return;
    }

    var suggested = MY.ui.normalizeSuggestions(res.suggestions || []);
    var slides = books.map(function (b, i) {
      return '<div class="hero-slide' + (i === 0 ? ' active' : '') + '" data-hero-slide="' + i + '" style="background-image:url(\'' + esc(b.banner) + '\')" aria-hidden="true"></div>';
    }).join('');
    var dots = books.map(function (b, i) {
      return '<button type="button" class="hero-dot' + (i === 0 ? ' active' : '') + '" data-hero-dot="' + i + '" aria-label="切换到《' + esc(b.name) + '》" aria-pressed="' + (i === 0 ? 'true' : 'false') + '"></button>';
    }).join('');

    var html =
      '<section class="hero" aria-label="四大名著轮播">' + slides +
      '<div class="hero-side"><span class="hero-seal" id="hero-seal" aria-hidden="true">' + esc(heroCopy(books[0]).seal) + '</span></div>' +
      '<div id="hero-inner-slot">' + heroInnerHtml(books[0]) + '</div>' +
      '<div class="hero-dots" role="group" aria-label="作品切换">' + dots + '</div>' +
      '<div class="hero-index" id="hero-index" aria-hidden="true">' + esc(books[0].index || '壹') + '</div>' +
      '</section>' +
      '<div class="ask-strip"><span class="ask-strip-label">' + icon('sparkles', 15) + '不妨这样问</span>' +
      suggested.map(askChip).join('') + '</div>' +
      '<div class="section-head"><div><div class="eyebrow">THE FOUR CLASSICS</div><h2 class="section-title"><span class="dot"></span>四大名著</h2><div class="section-sub">四部经典，近四百位人物，近八百条关系。选一本，推门而入。</div></div>' +
      '<a class="link" href="#/graph" style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px">一览全部人物图谱 ' + icon('arrow-right', 13) + '</a></div>' +
      '<div class="book-grid" id="book-grid">' + books.map(bookCardHtml).join('') + '</div>' +
      '<div class="section-head"><div><div class="eyebrow jade">HOW TO EXPLORE</div><h2 class="section-title"><span class="dot" style="background:var(--jade)"></span>四种方式，读懂一本书</h2></div></div>' +
      '<div class="feature-strip">' + featureStripHtml(res.stats || {}) + '</div>';

    MY.shell('home', html, { pageClass: 'home-page' });

    /* 轮播 */
    var current = 0;
    var timer = null;
    var paused = false;
    var root = document.querySelector('.hero');
    var innerSlot = document.getElementById('hero-inner-slot');
    var heroIndex = document.getElementById('hero-index');
    var heroSeal = document.getElementById('hero-seal');
    var dotsBox = document.querySelector('.hero-dots');

    function showSlide(index, manual) {
      if (index < 0) index = books.length - 1;
      if (index >= books.length) index = 0;
      current = index;
      var b = books[current];
      Array.prototype.forEach.call(document.querySelectorAll('[data-hero-slide]'), function (el) {
        el.classList.toggle('active', Number(el.getAttribute('data-hero-slide')) === current);
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-hero-dot]'), function (el) {
        var on = Number(el.getAttribute('data-hero-dot')) === current;
        el.classList.toggle('active', on);
        el.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (innerSlot) innerSlot.innerHTML = heroInnerHtml(b);
      if (heroIndex) heroIndex.textContent = b.index || '';
      if (heroSeal) heroSeal.textContent = heroCopy(b).seal;
      if (manual) restartTimer();
    }
    function restartTimer() {
      if (timer) clearInterval(timer);
      timer = null;
      if (window.MY_REDUCED_MOTION || books.length < 2) return;
      timer = setInterval(function () { if (!paused) showSlide(current + 1, false); }, 6500);
    }
    if (dotsBox) {
      dotsBox.addEventListener('click', function (e) {
        var dot = e.target.closest('[data-hero-dot]');
        if (dot) showSlide(Number(dot.getAttribute('data-hero-dot')), true);
      });
    }
    if (root) {
      root.addEventListener('mouseenter', function () { paused = true; });
      root.addEventListener('mouseleave', function () { paused = false; });
      root.addEventListener('focusin', function () { paused = true; });
      root.addEventListener('focusout', function () { paused = false; });
    }
    MY.onCleanup(function () { if (timer) clearInterval(timer); timer = null; });
    restartTimer();

    /* 推荐问题 */
    var askBox = document.querySelector('.ask-strip');
    if (askBox) {
      askBox.addEventListener('click', function (e) {
        var chip = e.target.closest('[data-ask]');
        if (chip) MY.navigate('/qa', { q: chip.getAttribute('data-ask') });
      });
    }

    /* 名著卡片 → 详情弹窗 */
    var grid = document.getElementById('book-grid');
    function activateCard(target) {
      if (!target) return;
      var key = target.getAttribute('data-book');
      if (key) openBookModal(key);
    }
    if (grid) {
      grid.addEventListener('click', function (e) {
        var t = e.target.closest('[data-book]');
        if (t) activateCard(t);
      });
      grid.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var card = e.target.closest('.book-card');
        if (card && e.target === card) { e.preventDefault(); activateCard(card); }
      });
    }
  };
})();
