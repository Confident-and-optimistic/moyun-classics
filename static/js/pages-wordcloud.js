/* ==========================================================================
   人物词云 · 墨韵
   四部名著的人物关系度 / 提问热度交织成云。字号随权重变化，点击可入图谱。
   ========================================================================== */
(function () {
  'use strict';

  var MY = window.MY;
  var esc = MY.esc;
  var icon = MY.icon;

  var SERIF_FONT = '"STKaiti","KaiTi","Kaiti SC","STSong","Songti SC","SimSun",serif';

  var BOOK_META = {
    hongloumeng: { pinyin: 'HONG LOU MENG', stamp: '梦', accent: '#a33a31', soft: '#f3e4de', aliases: ['红楼', '红楼梦'] },
    sanguoyanyi: { pinyin: 'SAN GUO YAN YI', stamp: '谋', accent: '#385086', soft: '#e7ebf3', aliases: ['三国', '三国演义'] },
    shuihuzhuan: { pinyin: 'SHUI HU ZHUAN', stamp: '义', accent: '#2f6e49', soft: '#e4efe8', aliases: ['水浒', '水浒传'] },
    xiyouji: { pinyin: 'XI YOU JI', stamp: '悟', accent: '#b8772e', soft: '#f5ead8', aliases: ['西游', '西游记'] }
  };

  /* 每部书一组由深到浅的朱砂 / 靛青 / 松绿 / 藤黄，保留水墨层次感。 */
  var PALETTES = {
    hongloumeng: ['#7b251f', '#9c322b', '#b24539', '#bd5b4b', '#a65045', '#954237'],
    sanguoyanyi: ['#273b69', '#364f83', '#486195', '#5974a6', '#4b6493', '#3a517f'],
    shuihuzhuan: ['#1f5037', '#2e6b47', '#3a7d59', '#4d9270', '#3c7557', '#2c5c43'],
    xiyouji: ['#83501b', '#ae6f28', '#c68842', '#c47e37', '#ac6a25', '#b07c41']
  };

  var WEIGHT_MODES = {
    all: {
      label: '综合热度',
      note: '综合热度：字号 = 关系度 × 2 + 提问热度 × 2 + 5',
      short: '综合热度'
    },
    degree: {
      label: '关系度',
      note: '关系度：字号随人物在图谱中的直接关系数量增大',
      short: '关系度'
    },
    demand: {
      label: '提问热度',
      note: '提问热度：字号随读者历史提问次数增大',
      short: '提问热度'
    }
  };

  function bookMeta(key, fallback) {
    var m = BOOK_META[key] || {};
    fallback = fallback || {};
    return {
      key: key,
      name: fallback.name || m.name || key,
      accent: m.accent || fallback.accent || '#8a6c4f',
      soft: m.soft || MY.ui.bookSoft(key) || '#efe8da',
      pinyin: m.pinyin || '',
      stamp: m.stamp || '阅'
    };
  }

  function weightOf(item, mode) {
    var degree = Number(item.degree) || 0;
    var demand = Number(item.demand) || 0;
    if (mode === 'degree') return 5 + degree * 2;
    if (mode === 'demand') return 5 + demand * 2;
    return 5 + degree * 2 + demand * 2;
  }

  function sortedItems(book, mode) {
    return (book.items || []).map(function (it) {
      return {
        name: it.name,
        degree: Number(it.degree) || 0,
        demand: Number(it.demand) || 0,
        category: it.category || '',
        weight: weightOf(it, mode)
      };
    }).sort(function (a, b) {
      return b.weight - a.weight || b.degree - a.degree || a.name.localeCompare(b.name, 'zh-Hans-CN');
    });
  }

  function colorFor(key, index, total) {
    var pal = PALETTES[key] || ['#7b251f', '#9c322b', '#b24539', '#bd5b4b', '#a65045', '#954237'];
    if (total <= 40) {
      if (index === 0) return pal[0];
      if (index < 4) return pal[1];
      if (index < 10) return pal[2];
      if (index < 20) return pal[3];
      return pal[4];
    }
    if (index === 0) return pal[0];
    if (index < 4) return pal[1];
    if (index < 14) return pal[2];
    if (index < 36) return pal[3];
    if (index < 65) return pal[4];
    return pal[5];
  }

  function headHtml() {
    return '<div class="page-head">' +
      '<div>' +
      '<div class="eyebrow">' + icon('cloud', 12) + ' CLOUD · 人物词云</div>' +
      '<h1 class="page-title">人物词云</h1>' +
      '<p class="page-sub">一字一影，读出众生。词云以人物关系度与问答热度为权重，名字越大，故事越多。</p>' +
      '</div>' +
      '</div>';
  }

  function toolbarHtml() {
    return '<div class="wc-toolbar">' +
      '<div class="wc-note" id="wc-note"><span class="n-ico">' + icon('info', 13) + '</span><span class="n-txt">' + esc(WEIGHT_MODES.all.note) + '</span></div>' +
      '<div class="segmented wc-toolbar-inline" role="group" aria-label="词云权重">' +
      '<button type="button" class="seg-btn active" data-wc-mode="all" aria-pressed="true">综合热度</button>' +
      '<button type="button" class="seg-btn" data-wc-mode="degree" aria-pressed="false">关系度</button>' +
      '<button type="button" class="seg-btn" data-wc-mode="demand" aria-pressed="false">提问热度</button>' +
      '</div>' +
      '</div>';
  }

  function cardHtml(book, mode) {
    var items = book.items || [];
    var meta = bookMeta(book.key, book);
    var total = Number(book.total) || items.length;
    var shown = items.length;
    var sub = meta.pinyin + ' · ' + total + ' 位人物' + (shown < total ? ' · 展示 ' + shown + ' 位' : '');
    return '<article class="wc-card" data-wc-book="' + esc(book.key) + '" style="--accent:' + esc(meta.accent) + ';--accent-soft:' + esc(meta.soft) + '">' +
      '<div class="wc-card-top"></div>' +
      '<div class="wc-card-head">' +
      '<div><div class="wc-title">' + esc(book.name || meta.name) + '</div><div class="wc-sub">' + esc(sub) + '</div></div>' +
      '<div class="wc-stamp" aria-hidden="true">' + esc(meta.stamp) + '</div>' +
      '</div>' +
      '<div class="wc-chart" id="wc-chart-' + esc(book.key) + '" role="img" aria-label="' + esc((book.name || meta.name) + '人物词云') + '"></div>' +
      '<div class="wc-foot" data-wc-foot="' + esc(book.key) + '">' + footHtml(book, mode) + '</div>' +
      '</article>';
  }

  function footHtml(book, mode) {
    var list = sortedItems(book, mode);
    var top = list.slice(0, 4);
    var chips = top.map(function (it) {
      return '<button type="button" class="wc-chip" data-wc-book="' + esc(book.key) + '" data-wc-name="' + esc(it.name) + '" title="查看「' + esc(it.name) + '」的人物关系">' + esc(it.name) + '</button>';
    }).join('');
    return '<span class="wc-foot-label">' + esc(WEIGHT_MODES[mode].short) + '前四</span>' + chips +
      '<button type="button" class="wc-explore" data-wc-explore="' + esc(book.key) + '">探索人物关系 ' + icon('arrow-right', 12) + '</button>';
  }

  function pageHtml(books, mode) {
    var cards = books.map(function (book) { return cardHtml(book, mode); }).join('');
    return headHtml() + toolbarHtml() +
      '<div id="wc-root"><div class="wc-grid">' + cards + '</div>' +
      '<p style="text-align:center;color:var(--muted);font-size:11px;line-height:1.8;margin:15px 0 0">点击云中任意人物，或点击底部人物签，即可进入知识图谱查看其关系档案。<br>也可在右上角切换权重，观察同一群人如何以不同方式浮出水面。</p></div>';
  }

  function errorHtml(err) {
    return headHtml() +
      '<div class="card empty-state" style="margin-top:24px;padding:58px 20px">' +
      '<div class="empty-ico">' + icon('alert-triangle', 24) + '</div>' +
      '<strong>词云暂时无法生成</strong>' +
      '<p>' + esc(MY.safeError(err, '请稍后重试')) + '</p>' +
      '<button type="button" class="btn btn-primary" style="margin-top:14px" onclick="MY.reload()">' + icon('rotate-cw', 15) + '重新加载</button>' +
      '</div>';
  }

  function emptyHtml() {
    return headHtml() + '<div class="card empty-state" style="margin-top:24px;padding:58px 20px">' + icon('cloud', 24) + '<strong>词云还是空的</strong><p>请先在后台添加知识节点，或稍后再来看看。</p></div>';
  }

  function loadingHtml() {
    return headHtml() +
      '<div id="wc-root"><div class="wc-grid">' +
      [0, 1, 2, 3].map(function (i) {
        return '<div class="wc-card" aria-hidden="true"><div class="wc-card-top"></div><div class="wc-card-head"><div><div class="wc-title" style="opacity:.35">词云</div><div class="wc-sub">正在铺开纸墨…</div></div></div><div class="wc-chart"><div class="wc-empty-cloud">' + icon('loader', 16) + '<span style="margin-left:6px">正在生成…</span></div></div></div>';
      }).join('') +
      '</div></div>';
  }

  MY.views.wordcloud = async function () {
    document.title = '人物词云 · 墨韵';
    MY.shell('wordcloud', loadingHtml(), { pageClass: 'wordcloud-page' });

    var state = {
      alive: true,
      data: null,
      mode: 'all',
      charts: {}
    };

    function disposeCharts() {
      Object.keys(state.charts).forEach(function (k) {
        try { state.charts[k].dispose(); } catch (e) { /* ignore */ }
        delete state.charts[k];
      });
    }

    function setEmptyOverlay(el, text) {
      if (!el) return;
      el.innerHTML = '<div class="wc-empty-cloud">' + esc(text) + '</div>';
    }

    function buildOption(book, sorted) {
      var meta = bookMeta(book.key, book);
      var count = sorted.length;
      var maxWeight = sorted[0] ? sorted[0].weight : 1;
      var minWeight = sorted.length ? sorted[sorted.length - 1].weight : 1;
      var sizeRange = count > 80 ? [10, 45] : (count > 45 ? [12, 52] : [15, 62]);
      var lookup = {};
      sorted.forEach(function (it) { lookup[it.name] = it; });

      var data = sorted.map(function (it, i) {
        var c = colorFor(book.key, i, count);
        return {
          name: it.name,
          value: it.weight,
          textStyle: {
            normal: { color: c },
            emphasis: { color: c, shadowBlur: 9, shadowColor: 'rgba(74, 46, 22, .28)' }
          }
        };
      });

      return {
        animation: !window.MY_REDUCED_MOTION,
        tooltip: MY.ui.tooltip({
          trigger: 'item',
          confine: true,
          formatter: function (p) {
            var it = lookup[p.name];
            if (!it) return esc(p.name || '');
            return '<b style="font-family:var(--serif);font-size:14px">' + esc(it.name) + '</b>' +
              '<br><span style="color:#6b6256">人物类别：</span>' + esc(it.category || '未分类') +
              '<br><span style="color:#6b6256">关系度：</span>' + it.degree + '　<span style="color:#6b6256">提问热度：</span>' + it.demand +
              '<br><span style="color:#8c8273;font-size:10px">点击进入知识图谱</span>';
          }
        }),
        series: [{
          type: 'wordCloud',
          shape: 'circle',
          left: 'center',
          top: 'center',
          width: '95%',
          height: '93%',
          sizeRange: sizeRange,
          rotationRange: [-52, 52],
          rotationStep: 13,
          gridSize: 6,
          drawOutOfBound: false,
          shrinkToFit: true,
          textStyle: {
            normal: {
              fontFamily: SERIF_FONT,
              fontWeight: '600',
              color: function () { return meta.accent; }
            },
            emphasis: {
              shadowBlur: 9,
              shadowColor: 'rgba(74, 46, 22, .28)'
            }
          },
          data: data
        }]
      };
    }

    function renderChart(book) {
      var el = document.getElementById('wc-chart-' + book.key);
      if (!el) return;
      el.innerHTML = '';
      if (!window.echarts || typeof window.echarts.init !== 'function') {
        setEmptyOverlay(el, '图表库未能加载，暂时无法绘制词云');
        return;
      }
      var sorted = sortedItems(book, state.mode);
      if (!sorted.length) {
        setEmptyOverlay(el, '这部名著暂无可绘制的人物');
        return;
      }
      var chart;
      try {
        chart = window.echarts.init(el, null, { renderer: 'canvas' });
        chart.setOption(buildOption(book, sorted), true);
      } catch (err) {
        try { if (chart) chart.dispose(); } catch (e2) { /* ignore */ }
        setEmptyOverlay(el, '词云绘制失败：' + MY.safeError(err, '请刷新重试'));
        return;
      }
      state.charts[book.key] = chart;
      chart.on('click', function (params) {
        if (params && params.name) {
          MY.navigate('/graph', { book: book.key, focus: params.name });
        }
      });
    }

    function refreshFoots() {
      var books = (state.data && state.data.books) || [];
      books.forEach(function (book) {
        var foot = document.querySelector('[data-wc-foot="' + book.key + '"]');
        if (foot) foot.innerHTML = footHtml(book, state.mode);
      });
    }

    function renderAllCharts() {
      disposeCharts();
      var books = (state.data && state.data.books) || [];
      books.forEach(function (book) {
        var el = document.getElementById('wc-chart-' + book.key);
        if (el) el.innerHTML = '';
        renderChart(book);
      });
    }

    function syncModeUi() {
      var note = document.querySelector('#wc-note .n-txt');
      if (note) note.textContent = WEIGHT_MODES[state.mode].note;
      var btns = document.querySelectorAll('[data-wc-mode]');
      Array.prototype.forEach.call(btns, function (btn) {
        var on = btn.getAttribute('data-wc-mode') === state.mode;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }

    function setMode(mode) {
      if (!WEIGHT_MODES[mode] || mode === state.mode) return;
      state.mode = mode;
      syncModeUi();
      renderAllCharts();
      refreshFoots();
    }

    var onResize = MY.ui.debounce(function () {
      Object.keys(state.charts).forEach(function (k) {
        try { state.charts[k].resize(); } catch (e) { /* ignore */ }
      });
    }, 160);
    window.addEventListener('resize', onResize);

    MY.onCleanup(function () {
      state.alive = false;
      try { onResize.cancel(); } catch (e) { /* ignore */ }
      window.removeEventListener('resize', onResize);
      disposeCharts();
    });

    var data;
    try {
      data = await MY.api('/api/wordcloud');
    } catch (err) {
      if (!state.alive) return;
      MY.shell('wordcloud', errorHtml(err), { pageClass: 'wordcloud-page' });
      return;
    }
    if (!state.alive) return;

    var books = (data && data.books) || [];
    if (!books.length) {
      MY.shell('wordcloud', emptyHtml(), { pageClass: 'wordcloud-page' });
      return;
    }

    state.data = data;
    state.mode = 'all';
    MY.shell('wordcloud', pageHtml(books, state.mode), { pageClass: 'wordcloud-page' });

    var root = document.querySelector('.wordcloud-page');
    if (root) {
      root.addEventListener('click', function (e) {
        if (!state.alive) return;
        if (!e.target.closest) return;
        var modeBtn = e.target.closest('[data-wc-mode]');
        if (modeBtn) {
          setMode(modeBtn.getAttribute('data-wc-mode'));
          return;
        }
        var chip = e.target.closest('[data-wc-name]');
        if (chip) {
          MY.navigate('/graph', {
            book: chip.getAttribute('data-wc-book') || '',
            focus: chip.getAttribute('data-wc-name') || ''
          });
          return;
        }
        var ex = e.target.closest('[data-wc-explore]');
        if (ex) {
          MY.navigate('/graph', { book: ex.getAttribute('data-wc-explore') || '' });
        }
      });
    }

    /* 等一帧，避免刚写入 DOM 时容器尺寸尚未稳定。 */
    await new Promise(function (resolve) { setTimeout(resolve, 30); });
    if (!state.alive) return;
    renderAllCharts();
    refreshFoots();
  };
})();
