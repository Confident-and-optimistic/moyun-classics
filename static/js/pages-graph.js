/* ==========================================================================
   知识图谱 · 墨韵
   人物关系网络：筛选作品、搜索人物、力导向图、图例开关与人物档案侧栏。
   ========================================================================== */
(function () {
  'use strict';

  var MY = window.MY;
  var esc = MY.esc;
  var icon = MY.icon;
  var SERIF = '"Noto Serif SC", "Songti SC", STSong, SimSun, serif';

  /* 分类色：四部书的人物大类各有不同的叙事气质。 */
  var CATEGORY_COLORS = {
    /* 红楼梦 */
    '贾家荣国府': '#a33a31', '贾家宁国府': '#c46a52', '薛家': '#3e5c8a', '王家': '#b37a2e',
    '史家': '#3d7d61', '林家': '#6d7b4f', '其他': '#8a7f70',
    /* 三国演义 */
    '魏国': '#3e5c8a', '蜀国': '#a33a31', '吴国': '#3d7d61', '群雄': '#b37a2e',
    /* 水浒传 */
    '天罡': '#a33a31', '地煞': '#3e5c8a', '朝廷': '#72608f', '祝家庄': '#3d7d61',
    '大名府': '#b37a2e', '曾头市': '#a25b44',
    /* 西游记 */
    '取经团队': '#b37a2e', '神仙': '#3e5c8a', '妖精': '#a33a31', '凡人': '#3d7d61'
  };

  var RETRY_LABEL = '重新梳理';

  function pageHtml(initial) {
    var books = MY.BOOK_KEYS.map(function (key) {
      var b = MY.bookMeta(key);
      var on = initial.book === key;
      return '<button type="button" class="seg-btn' + (on ? ' active' : '') + '" data-book="' + esc(key) + '" title="' + esc(b.name) + '">' +
        '<span class="seg-dot" style="background:' + esc(MY.ui.bookAccent(key)) + '"></span>' + esc(b.short || b.name) + '</button>';
    }).join('');

    return '' +
      '<div class="page-head">' +
        '<div>' +
          '<div class="eyebrow">' + icon('share-2', 12) + ' KNOWLEDGE GRAPH · 知识图谱</div>' +
          '<h1 class="page-title">知识图谱</h1>' +
          '<p class="page-sub">以人为节点，以关系为线索，在四部名著的众生命运之间自由漫游。</p>' +
        '</div>' +
        '<span class="wc-note"><span class="n-ico">' + icon('layers', 13) + '</span><span id="graph-total-note">四大名著 · 人物关系全景</span></span>' +
      '</div>' +
      '<div class="graph-toolbar" role="group" aria-label="图谱筛选">' +
        '<div class="segmented" id="graph-book-seg" role="group" aria-label="选择作品">' +
          '<button type="button" class="seg-btn' + (!initial.book ? ' active' : '') + '" data-book="">全部</button>' + books +
        '</div>' +
        '<span class="toolbar-sep" aria-hidden="true"></span>' +
        '<div class="graph-search-wrap">' +
          '<span class="g-search-ico" aria-hidden="true">' + icon('search', 15) + '</span>' +
          '<input type="text" class="input" id="graph-search" placeholder="搜索人物，如 林黛玉、孙悟空" autocomplete="off" spellcheck="false" role="combobox" aria-label="搜索人物" aria-autocomplete="list" aria-controls="graph-suggest" aria-expanded="false">' +
          '<button type="button" class="graph-search-clear" id="graph-search-clear" aria-label="清空搜索" hidden>' + icon('x', 13) + '</button>' +
          '<div class="search-suggest" id="graph-suggest" role="listbox" aria-label="人物搜索建议" hidden></div>' +
        '</div>' +
        '<span class="toolbar-sep" aria-hidden="true"></span>' +
        '<label class="toolbar-check" title="显示或隐藏人物姓名标签"><input type="checkbox" id="graph-labels" checked><span>人物标签</span></label>' +
        '<div class="segmented" id="graph-depth-seg" role="group" aria-label="关系范围" hidden>' +
          '<button type="button" class="seg-btn" data-depth="1" title="只看与中心人物直接相连的人">一阶关系</button>' +
          '<button type="button" class="seg-btn" data-depth="2" title="把朋友的朋友也纳入图谱">二阶关系</button>' +
        '</div>' +
      '</div>' +
      '<div class="graph-stage" id="graph-stage">' +
        '<div class="graph-canvas" id="graph-canvas"></div>' +
        '<div class="graph-legend" id="graph-legend" aria-label="人物分类图例"></div>' +
        '<div class="graph-info-strip" id="graph-info"></div>' +
        '<div class="graph-tip">' +
          '<span>' + icon('compass', 11) + '拖拽节点 · 滚轮缩放</span>' +
          '<span>' + icon('user', 11) + '点击人物查看档案</span>' +
        '</div>' +
        '<button type="button" class="btn btn-outline btn-sm graph-reset" id="graph-reset">' + icon('rotate-ccw', 13) + '重置视野</button>' +
      '</div>';
  }

  MY.views.graph = async function (query) {
    document.title = '知识图谱 · 墨韵';
    var q = query || {};
    var initialBook = (q.book && MY.BOOKS[q.book]) ? q.book : '';
    var initialFocus = String(q.focus || '').trim().slice(0, 30);
    var initialDepth = String(q.depth) === '2' ? 2 : 1;
    var reduced = !!window.MY_REDUCED_MOTION;

    MY.shell('graph', pageHtml({ book: initialBook }), { pageClass: 'graph-page' });

    var stage = document.getElementById('graph-stage');
    var canvasEl = document.getElementById('graph-canvas');
    var legendEl = document.getElementById('graph-legend');
    var infoEl = document.getElementById('graph-info');
    var bookSeg = document.getElementById('graph-book-seg');
    var depthSeg = document.getElementById('graph-depth-seg');
    var labelsBox = document.getElementById('graph-labels');
    var resetBtn = document.getElementById('graph-reset');
    var searchInput = document.getElementById('graph-search');
    var clearBtn = document.getElementById('graph-search-clear');
    var suggestEl = document.getElementById('graph-suggest');
    var searchWrap = searchInput ? searchInput.parentNode : null;
    var totalNote = document.getElementById('graph-total-note');

    if (!stage || !canvasEl || !searchInput) return;

    var state = {
      book: initialBook,
      focus: initialFocus,
      depth: initialDepth,
      showLabels: true,
      hidden: {},
      data: null
    };

    var alive = true;
    var requestSeq = 0;
    var searchSeq = 0;
    var searchTimer = null;
    var chart = null;
    var currentSideId = null;
    var highlightedId = null;
    var visibleIndexById = {};
    var suggestions = [];
    var suggestIndex = -1;
    var indexPromise = null;
    var indexCache = null;
    var docClickBound = false;

    /* ------------------------------ 覆盖层 ------------------------------ */
    var loadingEl = document.createElement('div');
    loadingEl.className = 'graph-loading';
    loadingEl.style.display = 'none';
    loadingEl.innerHTML = '<div class="loading-box"><div class="loading-ring"></div><span>正在梳理人物关系…</span></div>';
    stage.appendChild(loadingEl);

    var emptyEl = document.createElement('div');
    emptyEl.className = 'graph-empty';
    emptyEl.style.display = 'none';
    stage.appendChild(emptyEl);

    function setOverlay(kind, msg) {
      loadingEl.style.display = kind === 'loading' ? 'flex' : 'none';
      if (kind === 'empty') {
        emptyEl.innerHTML = '<div class="graph-empty-ico">' + icon('eye-off', 22) + '</div>' +
          '<strong>图谱暂时空了一角</strong><span>' + esc(msg || '当前分类已全部隐藏，点击上方图例即可重新显示。') + '</span>';
        emptyEl.style.display = 'flex';
      } else if (kind === 'error') {
        emptyEl.innerHTML = '<div class="graph-empty-ico">' + icon('alert-triangle', 22) + '</div>' +
          '<strong>图谱暂时走散了</strong><p>' + esc(msg || '请稍后再试') + '</p>' +
          '<button type="button" class="btn btn-primary btn-sm" data-graph-retry style="margin-top:8px">' + icon('rotate-cw', 13) + esc(RETRY_LABEL) + '</button>';
        emptyEl.style.display = 'flex';
      } else {
        emptyEl.style.display = 'none';
        emptyEl.innerHTML = '';
      }
    }

    /* ------------------------------ 颜色与索引 ------------------------------ */
    function colorForGroup(name) {
      if (state.data && state.data.group_mode === 'book') {
        var bm = MY.bookByName(name);
        if (bm && bm.accent) return bm.accent;
      }
      if (CATEGORY_COLORS[name]) return CATEGORY_COLORS[name];
      var cats = (state.data && state.data.categories) || [];
      for (var i = 0; i < cats.length; i++) {
        if (cats[i].name === name) return MY.ui.palette[i % MY.ui.palette.length];
      }
      return '#8a6c4f';
    }

    function colorForNode(node) {
      return colorForGroup(node.group);
    }

    function nodeById(id) {
      if (!state.data) return null;
      var list = state.data.nodes || [];
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id || String(list[i].id) === String(id)) return list[i];
      }
      return null;
    }

    /* ------------------------------ 图表与图例 ------------------------------ */
    function ensureChart() {
      if (chart) return chart;
      if (!window.echarts) return null;
      chart = window.echarts.init(canvasEl, null, { renderer: 'canvas' });
      chart.on('click', onChartClick);
      return chart;
    }

    function applyHighlight(id) {
      var prev = highlightedId;
      try {
        if (chart && prev != null && visibleIndexById[prev] != null) {
          chart.dispatchAction({ type: 'downplay', seriesIndex: 0, dataIndex: visibleIndexById[prev] });
        }
        if (chart && id != null && visibleIndexById[id] != null) {
          chart.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: visibleIndexById[id] });
        }
      } catch (e) { /* 图表尚未就绪时忽略 */ }
      highlightedId = id;
    }

    function onChartClick(params) {
      if (!params || !params.data) return;
      var d = params.data;
      if (d.__edge || d.edgeId != null) return;
      var node = d.__node || (d.nodeId != null ? nodeById(d.nodeId) : null);
      if (node) openSide(node);
    }

    function closeSide() {
      var old = stage.querySelector('.graph-side');
      if (old && old.parentNode) old.parentNode.removeChild(old);
      if (currentSideId != null) {
        currentSideId = null;
        applyHighlight(null);
      }
    }

    function buildRelationGroups(node, edges) {
      var groups = {};
      (edges || []).forEach(function (e) {
        var dir, otherId, otherName;
        if (Number(e.source) === node.id) {
          dir = 'out'; otherId = Number(e.target); otherName = e.target_name;
        } else if (Number(e.target) === node.id) {
          dir = 'in'; otherId = Number(e.source); otherName = e.source_name;
        } else {
          return;
        }
        if (otherId === node.id) return;
        var key = dir + '|' + e.relation;
        if (!groups[key]) groups[key] = { dir: dir, relation: e.relation, people: [], seen: {}, count: 0 };
        if (!groups[key].seen[otherId]) {
          groups[key].seen[otherId] = true;
          groups[key].people.push({ id: otherId, name: otherName });
        }
        groups[key].count += 1;
      });
      var list = Object.keys(groups).map(function (k) { return groups[k]; });
      list.sort(function (a, b) {
        if (b.people.length !== a.people.length) return b.people.length - a.people.length;
        if (a.dir !== b.dir) return a.dir === 'out' ? -1 : 1;
        return String(a.relation).localeCompare(String(b.relation), 'zh-Hans-CN');
      });
      return list;
    }

    function sideHtml(node) {
      var color = colorForNode(node);
      var accent = MY.ui.bookAccent(node.book_key);
      var soft = MY.ui.rgba(accent, 0.12);

      var badges = '<span class="badge" style="background:' + soft + ';color:' + accent + '">' + esc(node.book_name || '') + '</span>';
      if (node.category) badges += '<span class="badge badge-outline">' + esc(node.category) + '</span>';
      if (node.epithet) badges += '<span class="badge badge-outline">' + esc(node.epithet) + '</span>';
      if (node.is_focus) badges += '<span class="badge badge-gold">图谱中心</span>';

      var bio = node.summary || ('《' + (node.book_name || '四大名著') + '》中人，归入「' + (node.category || '其他') + '」一类。图谱共收录其 ' + (node.value || 0) + ' 条人物关系，关系脉络已在上方图谱中展开。');

      var relGroups = buildRelationGroups(node, (state.data && state.data.edges) || []);
      var relationEdges = 0;
      var relationPeople = {};
      ((state.data && state.data.edges) || []).forEach(function (e) {
        if (Number(e.source) === node.id) {
          relationEdges += 1;
          relationPeople[Number(e.target)] = true;
        } else if (Number(e.target) === node.id) {
          relationEdges += 1;
          relationPeople[Number(e.source)] = true;
        }
      });
      var relationPeopleCount = Object.keys(relationPeople).length;
      var relHtml;
      if (!relGroups.length) {
        relHtml = '<p>暂未收录与「' + esc(node.name) + '」相关的人物关系。</p>';
      } else {
        var rows = relGroups.map(function (g) {
          var people = g.people.map(function (p) {
            return '<button type="button" class="rel-node-btn" data-rel-id="' + esc(p.id) + '">' + esc(p.name) + '</button>';
          }).join('<span class="g-rel-arrow">、</span>');
          var self = '<span class="g-rel-self">' + esc(node.name) + '</span>';
          var from = g.dir === 'out' ? self : people;
          var to = g.dir === 'out' ? people : self;
          return '<div class="g-rel-row">' +
            '<span class="g-rel-name">' + esc(g.relation) + '</span>' +
            '<span class="g-rel-people">' + from + ' <span class="g-rel-arrow" aria-hidden="true">→</span> ' + to + '</span>' +
            '</div>';
        }).join('');
        relHtml = '<div class="g-rel-guide">读法：A → B 表示 A 是 B 的「关系」</div><div class="graph-side-rels">' + rows + '</div>';
      }

      var eventsHtml = '';
      if (node.events && node.events.length) {
        eventsHtml = '<details class="graph-events"><summary>' + icon('book-open', 11) + '<span>生平关键情节（' + node.events.length + '）</span></summary>' +
          '<ol>' + node.events.map(function (ev) { return '<li>' + esc(ev) + '</li>'; }).join('') + '</ol></details>';
      }

      var traitsHtml = node.traits ? '<div class="graph-side-section"><h5>' + icon('feather', 11) + '性格关键词</h5><p>' + esc(node.traits) + '</p></div>' : '';
      var fateHtml = node.fate ? '<div class="graph-side-section"><h5>' + icon('compass', 11) + '结局与归宿</h5><p>' + esc(node.fate) + '</p></div>' : '';

      var actions = '';
      if (node.is_focus) {
        actions += '<button type="button" class="btn btn-outline btn-sm" data-side-reset="1">' + icon('rotate-ccw', 13) + '返回全景</button>';
      } else {
        actions += '<button type="button" class="btn btn-primary btn-sm" data-side-focus="' + esc(node.id) + '">' + icon('share-2', 13) + '以 TA 为中心</button>';
      }
      actions += '<a class="btn btn-outline btn-sm" href="#/qa?q=' + encodeURIComponent('介绍一下' + node.name) + '">' + icon('message-square', 13) + '问问墨韵</a>';

      return '<button type="button" class="btn-icon graph-side-close" data-side-close="1" aria-label="关闭人物档案">' + icon('x', 16) + '</button>' +
        '<div class="graph-side-top">' +
          '<span class="graph-side-avatar" style="background:linear-gradient(145deg,' + color + ',' + MY.ui.rgba(color, 0.76) + ')">' + esc(node.name.charAt(0)) + '</span>' +
          '<div><h3>' + esc(node.name) + '</h3><div class="graph-side-badges">' + badges + '</div></div>' +
        '</div>' +
        '<div class="graph-side-section"><h5>' + icon('feather', 11) + '人物小传</h5><p>' + esc(bio) + '</p>' + eventsHtml + '</div>' +
        '<div class="graph-side-section"><h5>' + icon('share-2', 11) + '人物关系 <span style="opacity:.65;letter-spacing:0">· ' + relationPeopleCount + ' 人 / ' + relationEdges + ' 条</span></h5>' + relHtml + '</div>' +
        traitsHtml + fateHtml +
        '<div class="graph-side-actions">' + actions + '</div>';
    }

    function openSide(node) {
      if (!node || !alive) return;
      currentSideId = node.id;
      var old = stage.querySelector('.graph-side');
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var el = document.createElement('div');
      el.className = 'graph-side';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', node.name + ' 的人物档案');
      el.innerHTML = sideHtml(node);
      stage.appendChild(el);
      el.scrollTop = 0;
      applyHighlight(node.id);
    }

    function renderLegend() {
      if (!legendEl) return;
      if (!state.data) { legendEl.innerHTML = ''; return; }
      var cats = state.data.categories || [];
      legendEl.innerHTML = cats.map(function (c) {
        var off = !!state.hidden[c.name];
        return '<button type="button" class="legend-chip' + (off ? ' off' : '') + '" data-group="' + esc(c.name) + '" aria-pressed="' + (off ? 'false' : 'true') + '" title="点击' + (off ? '显示' : '隐藏') + '「' + esc(c.name) + '」">' +
          '<span class="lg-dot" style="background:' + colorForGroup(c.name) + '"></span>' + esc(c.name) +
          '<span class="lg-count">' + c.count + '</span></button>';
      }).join('');
    }

    function updateInfo(visibleNodes, visibleEdges) {
      if (!infoEl) return;
      var html = '<span class="graph-pill">当前视野 <b>' + visibleNodes + '</b> 人</span>' +
        '<span class="graph-pill"><b>' + visibleEdges + '</b> 条关系</span>';
      if (state.data && state.data.truncated && state.data.nodes.length) {
        html += '<span class="graph-pill" title="二度关系较多，仅展示关系最紧密的核心人物">已聚焦核心</span>';
      }
      infoEl.innerHTML = html;
    }

    function buildOption(visibleNodes, visibleEdges) {
      var focusMode = !!state.focus;
      var isAll = state.data.group_mode === 'book';
      var count = visibleNodes.length;
      var narrow = typeof window !== 'undefined' && window.innerWidth < 700;
      var minSize = focusMode ? 13 : (isAll ? 8 : 10);
      var maxExtra = focusMode ? 22 : (isAll ? 14 : 17);
      var mult = focusMode ? 3.15 : (isAll ? 2.25 : 2.4);

      /* 标签只显示核心人物，避免 398 人的全景被文字淹没；悬停仍会显示任意人物姓名。 */
      var labelLimit = isAll ? 68 : 58;
      if (count <= 74) labelLimit = count;
      var labelIds = {};
      visibleNodes.slice().sort(function (a, b) { return (b.value || 0) - (a.value || 0); })
        .slice(0, labelLimit).forEach(function (n) { labelIds[n.id] = true; });

      var nodesData = visibleNodes.map(function (n) {
        var color = colorForNode(n);
        var size = minSize + Math.min(maxExtra, Math.sqrt((n.value || 0) + 1) * mult);
        if (n.is_focus) size = Math.max(size, focusMode ? 37 : 27);
        var showLabel = state.showLabels && (!!labelIds[n.id] || !!n.is_focus);
        return {
          name: n.name,
          nodeId: n.id,
          value: n.value || 0,
          symbolSize: Math.round(size * 10) / 10,
          __node: n,
          itemStyle: {
            color: color,
            borderColor: n.is_focus ? '#fff7e9' : '#fdf9f1',
            borderWidth: n.is_focus ? 2.6 : 1.4,
            shadowBlur: n.is_focus ? 24 : 10,
            shadowColor: MY.ui.rgba(color, n.is_focus ? 0.42 : 0.24)
          },
          label: {
            show: showLabel,
            position: n.is_focus ? 'bottom' : 'right',
            distance: n.is_focus ? 8 : 4,
            fontSize: n.is_focus ? 15 : (isAll ? 10.5 : 12),
            fontWeight: n.is_focus ? 700 : 400,
            color: n.is_focus ? '#54201b' : '#3e3529',
            fontFamily: SERIF,
            textBorderColor: 'rgba(253, 250, 243, .94)',
            textBorderWidth: 3
          }
        };
      });

      var linksData = visibleEdges.map(function (e) {
        var src = visibleIndexById[e.source];
        var tgt = visibleIndexById[e.target];
        var sn = nodeById(e.source);
        var c = sn ? colorForNode(sn) : '#b5a58c';
        return {
          source: src,
          target: tgt,
          relation: e.relation,
          edgeId: e.id,
          __edge: e,
          lineStyle: {
            color: c,
            width: focusMode ? 1.35 : 0.95,
            opacity: focusMode ? 0.5 : (isAll ? 0.24 : 0.36),
            curveness: focusMode ? 0.1 : 0.07
          }
        };
      });

      var force;
      if (focusMode) {
        if (state.depth >= 2) {
          force = narrow
            ? { repulsion: 105, edgeLength: [30, 68], gravity: 0.12, friction: 0.18 }
            : { repulsion: 150, edgeLength: [42, 95], gravity: 0.09, friction: 0.18 };
        } else {
          force = narrow
            ? { repulsion: 240, edgeLength: [48, 88], gravity: 0.12, friction: 0.18 }
            : { repulsion: 430, edgeLength: [78, 140], gravity: 0.075, friction: 0.18 };
        }
      } else if (isAll) {
        force = narrow
          ? { repulsion: 42, edgeLength: [16, 40], gravity: 0.2, friction: 0.18 }
          : { repulsion: 66, edgeLength: [24, 62], gravity: 0.13, friction: 0.18 };
      } else {
        force = narrow
          ? { repulsion: 78, edgeLength: [28, 62], gravity: 0.14, friction: 0.18 }
          : { repulsion: 125, edgeLength: [42, 96], gravity: 0.085, friction: 0.18 };
      }
      force.layoutAnimation = !reduced;

      var tooltip = MY.ui.tooltip({
        trigger: 'item',
        confine: true,
        formatter: function (p) {
          var d = p && p.data;
          if (!d) return '';
          if (d.edgeId != null) {
            var e = d.__edge || null;
            var sn = e ? e.source_name : '';
            var tn = e ? e.target_name : '';
            var rel = e ? e.relation : (d.relation || '');
            if (!e && sn === '' && d.source != null) {
              var sNode = visibleNodes[d.source];
              var tNode = visibleNodes[d.target];
              sn = sNode ? sNode.name : '';
              tn = tNode ? tNode.name : '';
            }
            return '<div style="font-size:12.5px;line-height:1.6"><b style="color:#8f2b25">' + esc(rel) + '</b>' +
              '<div style="margin-top:2px">' + esc(sn) + ' <span style="color:#b2a28d">→</span> ' + esc(tn) + '</div>' +
              '<div style="font-size:10px;color:#968671;margin-top:2px">即“' + esc(sn) + '是' + esc(tn) + '的' + esc(rel) + '”</div></div>';
          }
          var n = d.__node || (d.nodeId != null ? nodeById(d.nodeId) : null);
          if (!n) return esc(p.name || '');
          var col = colorForNode(n);
          var lines = '<div style="display:flex;align-items:center;gap:6px;min-width:132px;max-width:230px">' +
            '<span style="width:8px;height:8px;border-radius:50%;background:' + col + ';flex-shrink:0"></span>' +
            '<b style="font-family:' + SERIF.replace(/"/g, '') + ';font-size:15px;color:#3a3025">' + esc(n.name) + '</b>' +
            '<span style="margin-left:auto;font-size:10px;color:#948470">' + esc(n.book_name || '') + '</span></div>' +
            '<div style="font-size:11px;color:#776856;margin-top:4px">' + esc(n.category || '人物') + ' · ' + (n.value || 0) + ' 条人物关系</div>';
          if (n.epithet) lines += '<div style="font-size:11px;color:#8a7862;margin-top:2px">' + esc(n.epithet) + '</div>';
          lines += '<div style="font-size:10px;color:#9e8e79;margin-top:5px;border-top:1px dashed #e4dac9;padding-top:5px">点击查看人物档案</div>';
          return lines;
        }
      });

      return {
        backgroundColor: 'transparent',
        animationDuration: reduced ? 0 : 650,
        animationDurationUpdate: reduced ? 0 : 320,
        tooltip: tooltip,
        series: [{
          type: 'graph',
          layout: 'force',
          data: nodesData,
          links: linksData,
          roam: true,
          draggable: true,
          zoom: 1,
          scaleLimit: { min: 0.35, max: 4 },
          force: force,
          edgeSymbol: ['none', 'none'],
          label: {
            show: false,
            position: 'right',
            fontFamily: SERIF,
            fontSize: isAll ? 10.5 : 12,
            color: '#3e3529'
          },
          edgeLabel: {
            show: false,
            formatter: function (p) { return (p && p.data && p.data.relation) || ''; },
            fontFamily: 'Microsoft YaHei, PingFang SC, sans-serif',
            fontSize: 10,
            color: '#5b4c3a',
            backgroundColor: '#fbf6ea',
            padding: [2, 4],
            borderRadius: 4
          },
          itemStyle: {
            borderColor: '#fdf9f1',
            borderWidth: 1.4
          },
          lineStyle: { color: '#b5a58c', width: 1, opacity: 0.36, curveness: 0.08 },
          emphasis: {
            focus: 'adjacency',
            label: { show: true, fontWeight: 700, fontSize: isAll ? 12 : 13 },
            edgeLabel: { show: true, fontWeight: 500 },
            lineStyle: { opacity: 0.85, width: 1.9 },
            itemStyle: { shadowBlur: 20, shadowColor: 'rgba(80,50,25,.35)' }
          },
          blur: {
            label: { show: false },
            itemStyle: { opacity: 0.22 },
            lineStyle: { opacity: 0.06 }
          }
        }]
      };
    }

    function rebuildGraph() {
      if (!state.data) return;
      var d = state.data;
      var visibleNodes = [];
      var seen = {};
      (d.nodes || []).forEach(function (n) {
        if (!state.hidden[n.group]) { visibleNodes.push(n); seen[n.id] = true; }
      });
      var visibleEdges = (d.edges || []).filter(function (e) {
        return seen[e.source] && seen[e.target];
      });
      visibleIndexById = {};
      visibleNodes.forEach(function (n, i) { visibleIndexById[n.id] = i; });

      if (currentSideId != null && visibleIndexById[currentSideId] == null) closeSide();
      updateInfo(visibleNodes.length, visibleEdges.length);

      if (!visibleNodes.length) {
        if (chart) { try { chart.clear(); } catch (e) { /* ignore */ } }
        setOverlay('empty');
        return;
      }
      setOverlay('none');

      var c = ensureChart();
      if (!c) {
        setOverlay('error', '图表引擎加载失败，请刷新页面后再试。');
        return;
      }
      var option = buildOption(visibleNodes, visibleEdges);
      try {
        c.setOption(option, true);
      } catch (err) {
        setOverlay('error', '图谱绘制遇到了一点问题，请重试。');
        return;
      }
      if (currentSideId != null) applyHighlight(currentSideId);
    }

    function renderError(message) {
      closeSide();
      if (chart) { try { chart.clear(); } catch (e) { /* ignore */ } }
      if (legendEl) legendEl.innerHTML = '';
      if (infoEl) infoEl.innerHTML = '';
      setOverlay('error', message || '请稍后再试。');
    }

    /* ------------------------------ 加载图谱 ------------------------------ */
    function syncUrl() {
      var parts = [];
      if (state.book) parts.push('book=' + encodeURIComponent(state.book));
      if (state.focus) parts.push('focus=' + encodeURIComponent(state.focus));
      if (state.depth === 2) parts.push('depth=2');
      var hash = '#/graph' + (parts.length ? '?' + parts.join('&') : '');
      try {
        if (location.hash !== hash) history.replaceState(null, '', hash);
      } catch (e) { /* 某些内嵌环境可能禁止改地址，不影响图谱使用 */ }
    }

    function syncControls() {
      if (bookSeg) {
        Array.prototype.forEach.call(bookSeg.querySelectorAll('.seg-btn'), function (btn) {
          btn.classList.toggle('active', (btn.getAttribute('data-book') || '') === (state.book || ''));
        });
      }
      if (depthSeg) {
        depthSeg.hidden = !state.focus;
        Array.prototype.forEach.call(depthSeg.querySelectorAll('.seg-btn'), function (btn) {
          btn.classList.toggle('active', Number(btn.getAttribute('data-depth')) === state.depth);
        });
      }
      if (labelsBox) labelsBox.checked = !!state.showLabels;
      if (resetBtn) resetBtn.title = state.focus ? '回到当前作品的完整图谱' : '恢复标签与全部类别，重新布局';
    }

    function loadGraph() {
      var seq = ++requestSeq;
      closeSide();
      closeSuggest();
      syncUrl();
      syncControls();
      setOverlay('loading');

      var parts = [];
      if (state.book) parts.push('book=' + encodeURIComponent(state.book));
      if (state.focus) parts.push('focus=' + encodeURIComponent(state.focus));
      if (state.depth === 2) parts.push('depth=2');
      var url = '/api/graph' + (parts.length ? '?' + parts.join('&') : '');

      MY.api(url).then(function (res) {
        if (!alive || seq !== requestSeq) return;
        state.data = res || {};
        state.book = state.data.book || '';
        state.focus = state.data.focus ? state.data.focus.name : '';
        state.depth = state.data.depth === 2 ? 2 : 1;
        if (!state.book) state.hidden = {};
        syncUrl();
        syncControls();
        if (totalNote && state.data.total) {
          totalNote.textContent = '共 ' + state.data.total.nodes + ' 位人物 · ' + state.data.total.edges + ' 条关系';
        }
        renderLegend();
        rebuildGraph();
      }).catch(function (err) {
        if (!alive || seq !== requestSeq) return;
        if (err && err.status === 404 && state.focus) {
          var missing = state.focus;
          state.focus = '';
          state.depth = 1;
          syncUrl();
          syncControls();
          MY.toast('图谱中暂未收录「' + missing + '」，已为你展示当前作品全景', 'info');
          loadGraph();
          return;
        }
        renderError(MY.safeError(err, '请检查网络后再试。'));
      });
    }

    /* ------------------------------ 人物搜索 ------------------------------ */
    function ensureIndex() {
      if (state.data && state.data.group_mode === 'book') return Promise.resolve(state.data.nodes || []);
      if (indexCache) return Promise.resolve(indexCache);
      if (!indexPromise) {
        indexPromise = MY.api('/api/graph').then(function (res) {
          indexCache = (res && res.nodes) || [];
          indexPromise = null;
          return indexCache;
        }).catch(function (err) {
          indexPromise = null;
          throw err;
        });
      }
      return indexPromise;
    }

    function closeSuggest() {
      if (suggestEl) suggestEl.hidden = true;
      if (searchInput) searchInput.setAttribute('aria-expanded', 'false');
      suggestIndex = -1;
    }

    function setSuggestActive(idx) {
      var btns = suggestEl ? suggestEl.querySelectorAll('button[data-si]') : [];
      if (!btns.length) return;
      if (idx < 0) idx = 0;
      if (idx >= btns.length) idx = btns.length - 1;
      suggestIndex = idx;
      Array.prototype.forEach.call(btns, function (b, i) {
        b.classList.toggle('active', i === idx);
        b.setAttribute('aria-selected', i === idx ? 'true' : 'false');
      });
      try { btns[idx].scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
    }

    function renderSuggestions(list, keyword) {
      suggestions = list;
      suggestIndex = -1;
      if (!suggestEl) return;
      if (!list.length) {
        suggestEl.innerHTML = '<div class="suggest-empty">没有找到匹配「' + esc(keyword) + '」的人物，换个名字试试。</div>';
      } else {
        suggestEl.innerHTML = list.map(function (n, i) {
          var c = colorForBookKey(n.book_key);
          return '<button type="button" role="option" aria-selected="false" data-si="' + i + '">' +
            '<span class="s-dot" style="background:' + c + '"></span>' +
            '<span class="s-name">' + esc(n.name) + '</span>' +
            '<span class="s-cat">' + esc(n.category || '') + '</span>' +
            '<span class="s-book">' + esc(n.book_name || '') + '</span>' +
            '</button>';
        }).join('');
      }
      suggestEl.hidden = false;
      if (searchInput) searchInput.setAttribute('aria-expanded', 'true');
    }

    function colorForBookKey(key) {
      return MY.ui.bookAccent(key);
    }

    function doSearch(keyword) {
      var kw = String(keyword || '').trim();
      if (!kw) { closeSuggest(); return; }
      var seq = ++searchSeq;
      if (suggestEl) {
        suggestEl.innerHTML = '<div class="suggest-empty">正在检索人物…</div>';
        suggestEl.hidden = false;
        searchInput.setAttribute('aria-expanded', 'true');
      }
      ensureIndex().then(function (all) {
        if (!alive || seq !== searchSeq) return;
        if (searchInput.value.trim() !== kw) return;
        var needle = kw.toLowerCase();
        var exact = [], prefix = [], contains = [];
        (all || []).forEach(function (n) {
          var name = String(n.name || '');
          var low = name.toLowerCase();
          if (low === needle) exact.push(n);
          else if (low.indexOf(needle) === 0) prefix.push(n);
          else if (low.indexOf(needle) > -1) contains.push(n);
        });
        var byValue = function (a, b) { return (b.value || 0) - (a.value || 0); };
        exact.sort(byValue); prefix.sort(byValue); contains.sort(byValue);
        renderSuggestions(exact.concat(prefix, contains).slice(0, 8), kw);
      }).catch(function () {
        if (!alive || seq !== searchSeq) return;
        suggestions = [];
        suggestEl.innerHTML = '<div class="suggest-empty">人物索引加载失败，请检查网络后重试。</div>';
        suggestEl.hidden = false;
      });
    }

    function scheduleSearch() {
      var kw = searchInput.value.trim();
      clearBtn.hidden = !searchInput.value;
      if (searchTimer) clearTimeout(searchTimer);
      if (!kw) { closeSuggest(); return; }
      searchTimer = setTimeout(function () {
        searchTimer = null;
        doSearch(kw);
      }, 180);
    }

    function chooseSuggestion(node) {
      if (!node) return;
      clearTimeout(searchTimer);
      searchTimer = null;
      searchSeq++;
      searchInput.value = '';
      clearBtn.hidden = true;
      closeSuggest();
      searchInput.blur();
      state.book = node.book_key || state.book;
      state.focus = node.name;
      state.depth = 1;
      state.hidden = {};
      state.showLabels = true;
      loadGraph();
    }

    function onSearchInput() {
      scheduleSearch();
    }

    function onSearchKeyDown(ev) {
      var key = ev.key;
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        if (suggestEl && !suggestEl.hidden && suggestions.length) {
          ev.preventDefault();
          if (suggestIndex < 0) suggestIndex = 0;
          else suggestIndex += (key === 'ArrowDown' ? 1 : -1);
          if (suggestIndex < 0) suggestIndex = suggestions.length - 1;
          if (suggestIndex >= suggestions.length) suggestIndex = 0;
          setSuggestActive(suggestIndex);
        }
        return;
      }
      if (key === 'Enter') {
        ev.preventDefault();
        if (suggestEl && !suggestEl.hidden && suggestions.length) {
          var idx = suggestIndex >= 0 ? suggestIndex : 0;
          chooseSuggestion(suggestions[idx]);
        } else if (searchInput.value.trim()) {
          if (searchTimer) clearTimeout(searchTimer);
          doSearch(searchInput.value.trim());
        }
        return;
      }
      if (key === 'Escape') {
        closeSuggest();
        searchInput.blur();
      }
    }

    function onDocClick(ev) {
      if (searchWrap && !searchWrap.contains(ev.target)) closeSuggest();
    }

    /* ------------------------------ 视图操作 ------------------------------ */
    function resetView() {
      state.focus = '';
      state.depth = 1;
      state.hidden = {};
      state.showLabels = true;
      loadGraph();
    }

    function toggleGroup(name) {
      if (!state.data) return;
      if (state.hidden[name]) delete state.hidden[name];
      else state.hidden[name] = true;
      renderLegend();
      rebuildGraph();
    }

    function focusNode(node) {
      if (!node) return;
      state.book = node.book_key || state.book;
      state.focus = node.name;
      state.depth = 1;
      state.hidden = {};
      state.showLabels = true;
      loadGraph();
    }

    function onStageClick(ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      if (t.closest('#graph-reset')) { resetView(); return; }
      var retry = t.closest('[data-graph-retry]');
      if (retry) { loadGraph(); return; }
      var chip = t.closest('.legend-chip');
      if (chip) { toggleGroup(chip.getAttribute('data-group')); return; }
      var close = t.closest('[data-side-close]');
      if (close) { closeSide(); return; }
      var resetSide = t.closest('[data-side-reset]');
      if (resetSide) { resetView(); return; }
      var focusBtn = t.closest('[data-side-focus]');
      if (focusBtn) {
        var fn = nodeById(focusBtn.getAttribute('data-side-focus'));
        if (fn) focusNode(fn);
        return;
      }
      var relBtn = t.closest('[data-rel-id]');
      if (relBtn) {
        var rn = nodeById(relBtn.getAttribute('data-rel-id'));
        if (rn) openSide(rn);
        return;
      }
    }

    function onBookClick(ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-book]') : null;
      if (!btn) return;
      var b = btn.getAttribute('data-book') || '';
      if (b === state.book && !state.focus) return;
      state.book = b;
      state.focus = '';
      state.depth = 1;
      state.hidden = {};
      loadGraph();
    }

    function onDepthClick(ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-depth]') : null;
      if (!btn) return;
      var d = Number(btn.getAttribute('data-depth')) === 2 ? 2 : 1;
      if (d === state.depth) return;
      state.depth = d;
      loadGraph();
    }

    function onLabelsChange() {
      state.showLabels = !!labelsBox.checked;
      if (state.data) rebuildGraph();
    }

    function onClearSearch() {
      clearTimeout(searchTimer);
      searchTimer = null;
      searchSeq++;
      searchInput.value = '';
      clearBtn.hidden = true;
      closeSuggest();
      searchInput.focus();
    }

    function onResize() {
      if (chart) { try { chart.resize(); } catch (e) { /* ignore */ } }
    }

    /* ------------------------------ 事件绑定 ------------------------------ */
    stage.addEventListener('click', onStageClick);
    bookSeg.addEventListener('click', onBookClick);
    depthSeg.addEventListener('click', onDepthClick);
    labelsBox.addEventListener('change', onLabelsChange);
    searchInput.addEventListener('input', onSearchInput);
    searchInput.addEventListener('keydown', onSearchKeyDown);
    searchInput.addEventListener('focus', function () {
      if (searchInput.value.trim() && suggestEl && suggestEl.hidden) scheduleSearch();
    });
    clearBtn.addEventListener('click', onClearSearch);
    suggestEl.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-si]') : null;
      if (!btn) return;
      var n = suggestions[Number(btn.getAttribute('data-si'))];
      if (n) chooseSuggestion(n);
    });
    suggestEl.addEventListener('mousemove', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-si]') : null;
      if (!btn) return;
      var idx = Number(btn.getAttribute('data-si'));
      if (idx !== suggestIndex) setSuggestActive(idx);
    });
    window.addEventListener('resize', onResize);
    document.addEventListener('click', onDocClick);
    docClickBound = true;

    MY.onCleanup(function () {
      alive = false;
      requestSeq++;
      searchSeq++;
      if (searchTimer) { clearTimeout(searchTimer); searchTimer = null; }
      window.removeEventListener('resize', onResize);
      if (docClickBound) document.removeEventListener('click', onDocClick);
      if (chart) {
        try { chart.dispose(); } catch (e) { /* ignore */ }
        chart = null;
      }
    });

    /* 初始把上一次浏览遗留在模块内的状态（不存在）清理干净，然后加载。 */
    if (!window.echarts) {
      setOverlay('error', '图表引擎加载失败，请刷新页面后再试。');
      return;
    }
    loadGraph();
  };
})();
