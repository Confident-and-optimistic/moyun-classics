/* ==========================================================================
   数据大屏 · 墨韵
   三元组、人物、作品与读者行为的总览。所有数字来自 /api/dashboard/overview。
   ========================================================================== */
(function () {
  'use strict';

  var MY = window.MY;
  var esc = MY.esc;
  var icon = MY.icon;
  var REDUCED = !!window.MY_REDUCED_MOTION;

  var SANS = '"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
  var SONG = '"Songti SC","STSong","SimSun","Noto Serif SC",serif';
  var AXIS_COLOR = '#8c8273';
  var INK_COLOR = '#6b6256';
  var GRID_LINE = 'rgba(58,45,28,.085)';
  var BAR_TRACK = 'rgba(128,100,62,.065)';

  var REGION_COLORS = ['#5964a8', '#7767b1', '#9e8bc1', '#d28a5d', '#c96972', '#4d9889', '#5d89bd', '#b39a6c'];
  var AGE_COLORS = ['#a33a31', '#b37a2e', '#3d7d61', '#3e5c8a', '#8a8071'];
  var GENDER_COLORS = { '女': '#bd6570', '男': '#4e7e89', '未填写': '#c2b59f' };

  var STAT_CARDS = [
    { key: 'triples', label: '三元组数', unit: '条', foot: '图谱原始三元组记录', cls: 'stat-indigo', ico: 'layers' },
    { key: 'nodes', label: '实体数', unit: '位', foot: '跨四部名著的人物节点', cls: 'stat-violet', ico: 'users' },
    { key: 'relations', label: '关系数', unit: '条', foot: '去重后的知识关系', cls: 'stat-rose', ico: 'share-2' },
    { key: 'users', label: '用户数', unit: '人', foot: '已注册的读者', cls: 'stat-jade', ico: 'user-check' }
  ];

  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }

  function sumBy(list, key) {
    return (list || []).reduce(function (s, it) { return s + num(it && it[key]); }, 0);
  }

  function pct(part, total) {
    if (!total) return 0;
    return Math.round((part / total) * 1000) / 10;
  }

  function pctText(part, total) {
    var p = pct(part, total);
    return p % 1 === 0 ? String(p) : p.toFixed(1);
  }

  function dayLong(label) {
    var parts = String(label || '').split(/[-/]/);
    if (parts.length >= 2) {
      var m = parseInt(parts[parts.length - 2], 10);
      var d = parseInt(parts[parts.length - 1], 10);
      if (isFinite(m) && isFinite(d)) return m + ' 月 ' + d + ' 日';
    }
    return String(label || '');
  }

  function shortAge(name) {
    return String(name || '').replace(/\s*岁$/, '').replace('岁以上', '+').replace('未填写', '未填');
  }

  function pref(v) {
    return '<span style="color:' + AXIS_COLOR + '">' + esc(v) + '</span>';
  }

  function emptyBox(text) {
    return '<div style="height:100%;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:12px;line-height:1.8;text-align:center;padding:0 16px">' + esc(text) + '</div>';
  }

  function headHtml(updatedAt) {
    var time = updatedAt ? MY.fmtDateTime(updatedAt) : '';
    return '<div class="page-head">' +
      '<div>' +
      '<div class="eyebrow">' + icon('bar-chart-2', 12) + ' DATA OBSERVATORY · 数据洞察</div>' +
      '<h1 class="page-title">数据大屏</h1>' +
      '<p class="page-sub">从知识图谱的经络，到读者的目光与发问，一张屏读懂这部数字人文平台的温度与脉络。</p>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
      '<div class="dash-topline"><span class="live" aria-hidden="true"></span><span>数据本地汇总</span>' + (time ? '<span>·</span><span>更新于 ' + esc(time) + '</span>' : '') + '</div>' +
      '<button type="button" class="btn btn-outline btn-sm" onclick="MY.reload()" aria-label="刷新数据大屏">' + icon('rotate-cw', 13) + '<span>刷新</span></button>' +
      '</div>' +
      '</div>';
  }

  function loadingHtml() {
    return headHtml('') +
      '<div class="stat-grid" aria-hidden="true">' +
      ['stat-indigo', 'stat-violet', 'stat-rose', 'stat-jade'].map(function (c) {
        return '<div class="stat-card ' + c + '" style="opacity:.62"><div class="stat-label">正在汇总数据</div><div class="stat-value">· · ·</div><div class="stat-foot">请稍候</div></div>';
      }).join('') +
      '</div>' +
      '<div class="card" style="padding:56px 20px;text-align:center;color:var(--muted);font-size:13px">' + icon('loader', 18) + '<span style="margin-left:7px">正在整理图谱与读者数据…</span></div>';
  }

  function errorHtml(err) {
    return headHtml('') +
      '<div class="card empty-state" style="margin-top:24px;padding:58px 20px">' +
      '<div class="empty-ico">' + icon('alert-triangle', 24) + '</div>' +
      '<strong>数据大屏暂时无法打开</strong>' +
      '<p>' + esc(MY.safeError(err, '请稍后重试')) + '</p>' +
      '<button type="button" class="btn btn-primary" style="margin-top:14px" onclick="MY.reload()">' + icon('rotate-cw', 15) + '重新加载</button>' +
      '</div>';
  }

  function statGridHtml(stats, fallbackUsers) {
    return '<div class="stat-grid">' + STAT_CARDS.map(function (c) {
      var value = c.key === 'users' && stats.users === undefined ? fallbackUsers : stats[c.key];
      return '<div class="stat-card ' + c.cls + '">' +
        '<div class="stat-label">' + esc(c.label) + '</div>' +
        '<div class="stat-value">' + esc(num(value)) + '<small>' + esc(c.unit) + '</small></div>' +
        '<div class="stat-foot">' + esc(c.foot) + '</div>' +
        '<div class="stat-ico" aria-hidden="true">' + icon(c.ico, 19) + '</div>' +
        '</div>';
    }).join('') + '</div>';
  }

  function readerSideHtml(ages, total) {
    var ageRows = ages.length ? ages.slice() : [];
    var ageMax = Math.max.apply(null, ageRows.map(function (a) { return num(a.value); }).concat([1]));
    var rows = ageRows.map(function (a, i) {
      var v = num(a.value);
      var width = Math.max(v > 0 ? 4 : 0, Math.round(v / ageMax * 100));
      var color = AGE_COLORS[i % AGE_COLORS.length];
      return '<div class="gender-row">' +
        '<span style="flex:0 0 46px;color:' + INK_COLOR + ';font-size:10.5px;white-space:nowrap">' + esc(shortAge(a.name)) + '</span>' +
        '<div class="gender-bar" aria-hidden="true"><i style="width:' + width + '%;background:' + color + '"></i></div>' +
        '<b>' + esc(v) + '</b>' +
        '</div>';
    }).join('');

    var female = 0; var male = 0;
    // genders are handled separately for the donut; the note only relies on ages + the caller's note.
    var topAge = ageRows.slice().sort(function (a, b) { return num(b.value) - num(a.value); })[0];
    var note = '';
    if (topAge && num(topAge.value) > 0) {
      note = '各年龄段中，' + esc(shortAge(topAge.name)) + ' 岁读者最多，共 ' + esc(num(topAge.value)) + ' 位' + (total ? '（占 ' + pctText(num(topAge.value), total) + '%）' : '') + '。';
    }
    return '<h5>年龄分布（岁）</h5>' + (rows || '<div style="font-size:11px;color:var(--muted);padding:8px 0">暂无年龄数据</div>') +
      '<div class="reader-note">' + note + '</div>';
  }

  function readerCardHtml(ages, genders, users) {
    var total = sumBy(genders, 'value') || users || 0;
    return '<section class="dash-card span-4" aria-labelledby="dc-reader-title">' +
      '<div class="dash-card-head">' +
      '<div><div class="dash-title" id="dc-reader-title"><span class="d-dot" style="background:var(--jade)" aria-hidden="true"></span>读者画像</div><div class="dash-sub">年龄结构与性别构成</div></div>' +
      '<span class="dash-badge">' + esc(total) + ' 位读者</span>' +
      '</div>' +
      '<div class="reader-profile">' +
      '<div class="reader-donut" id="dc-gender" role="img" aria-label="读者性别构成环形图"></div>' +
      '<div class="reader-side" aria-label="年龄分布">' + readerSideHtml(ages, total) + '</div>' +
      '</div>' +
      '</section>';
  }

  function recentHtml(items) {
    if (!items.length) {
      return '<div class="recent-empty"><div class="r-ico">' + icon('message-square', 20) + '</div><div>还没有读者提问<br>去问出第一个问题吧</div></div>';
    }
    return items.map(function (q) {
      var nick = String(q.nickname || '读者');
      var chars = Array.from ? Array.from(nick) : nick.split('');
      var initial = chars[0] || '读';
      var bookMeta = q.book ? MY.bookByName(q.book) : null;
      var accent = bookMeta ? MY.ui.bookAccent(bookMeta.key) : '#8a6c4f';
      var intent = q.intent ? MY.ui.intentLabel(q.intent) : '';
      var meta = '';
      if (intent) meta += '<span class="badge">' + esc(intent) + '</span>';
      if (q.book) meta += '<span>《' + esc(q.book) + '》</span>';
      meta += '<span>' + esc(nick) + '</span>';
      return '<button type="button" class="recent-item" data-recent-q="' + esc(q.question || '') + '" title="点击查看「' + esc(q.question || '') + '」">' +
        '<span class="recent-avatar" style="background:' + accent + ';color:#fff8ed" aria-hidden="true">' + esc(initial) + '</span>' +
        '<span class="recent-main">' +
        '<span class="recent-q" style="display:block">' + esc(q.question || '（未记录问题）') + '</span>' +
        '<span class="recent-meta">' + meta + '</span>' +
        '</span>' +
        '<span class="recent-time" title="' + esc(MY.fmtDateTime(q.created_at || '') || '—') + '">' + esc(MY.timeAgo(q.created_at || '') || '刚刚') + '</span>' +
        '</button>';
    }).join('');
  }

  function chartCardOpen(span, title, sub, badge, dotColor) {
    return '<section class="dash-card span-' + span + '">' +
      '<div class="dash-card-head">' +
      '<div><div class="dash-title"><span class="d-dot"' + (dotColor ? ' style="background:' + dotColor + '"' : '') + ' aria-hidden="true"></span>' + esc(title) + '</div><div class="dash-sub">' + esc(sub) + '</div></div>' +
      '<span class="dash-badge">' + esc(badge) + '</span>' +
      '</div>';
  }

  function pageHtml(data) {
    var st = data.stats || {};
    var heat = data.system_heat || { labels: [], values: [] };
    var heatLabels = heat.labels || [];
    var heatValues = (heat.values || []).map(num);
    var regions = (data.regions || []).slice().sort(function (a, b) { return num(b.value) - num(a.value); });
    var jobs = (data.jobs || []).slice().sort(function (a, b) { return num(b.value) - num(a.value); });
    var ages = data.age_groups || [];
    var genders = data.genders || [];
    var works = (data.work_heat || []).slice().sort(function (a, b) { return num(b.value) - num(a.value); });
    var roles = (data.role_heat || []).slice().sort(function (a, b) { return num(b.value) - num(a.value); });
    var recent = (data.recent_questions || []).slice();
    var totalUsers = num(st.users) || sumBy(genders, 'value');
    var heatTotal = heatValues.reduce(function (s, v) { return s + v; }, 0);

    var html = headHtml(data.updated_at) + statGridHtml(st, totalUsers) + '<div class="dash-grid">';

    // 1. 系统热度
    html += chartCardOpen(7, '系统热度分析', '近 7 日登录与提问的加权热度', '近 7 日 · 合计 ' + heatTotal, '') +
      '<div class="dash-chart" id="dc-heat" role="img" aria-label="近 7 日系统热度折线图"></div></section>';

    // 2. 用户地域
    html += chartCardOpen(5, '用户地域分析', '读者填写的常住地区分布', '覆盖 ' + regions.length + ' 个地区', 'var(--jade)') +
      '<div class="dash-chart" id="dc-regions" role="img" aria-label="用户地域分布条形图"></div></section>';

    // 3. 职业
    html += chartCardOpen(4, '职业分布', '读者职业构成', jobs.length + ' 类职业', 'var(--gold)') +
      '<div class="dash-chart short" id="dc-jobs" role="img" aria-label="读者职业分布环形图"></div></section>';

    // 4. 作品热度
    html += chartCardOpen(4, '作品热度排名', '四部名著的累计提问热度', '共 ' + sumBy(works, 'value') + ' 次', 'var(--jade)') +
      '<div class="dash-chart short" id="dc-work" role="img" aria-label="四部名著作品热度柱状图"></div></section>';

    // 5. 读者画像
    html += readerCardHtml(ages, genders, totalUsers);

    // 6. 角色热度
    html += chartCardOpen(8, '角色热度排名', '最受读者关注的人物 · 点击人物可进入知识图谱', 'Top ' + roles.length, 'var(--gold)') +
      '<div class="dash-chart tall" id="dc-role" role="img" aria-label="角色热度排名条形图"></div></section>';

    // 7. 最近提问
    html += chartCardOpen(4, '最近提问', '读者正在关心什么', '最新 ' + recent.length + ' 条', '') +
      '<div class="recent-list" id="dc-recent">' + recentHtml(recent) + '</div></section>';

    html += '</div>' +
      '<p style="text-align:center;color:var(--muted);font-size:10.5px;line-height:1.8;margin:16px 0 0">数据来源：本平台知识图谱、读者问答与账号资料 · 点击最近提问可直接回到问答页继续追问</p>';
    return html;
  }

  MY.views.dashboard = async function () {
    document.title = '数据大屏 · 墨韵';
    MY.shell('dashboard', loadingHtml(), { pageClass: 'dash-page' });

    var state = { alive: true, charts: [], data: null };

    function chartInit(id) {
      var el = document.getElementById(id);
      if (!el) return null;
      if (!window.echarts || typeof window.echarts.init !== 'function') {
        el.innerHTML = emptyBox('图表组件未能加载，暂时无法展示图表');
        return null;
      }
      try {
        var c = window.echarts.init(el, null, { renderer: 'canvas' });
        state.charts.push(c);
        return c;
      } catch (e) {
        el.innerHTML = emptyBox('图表初始化失败，请刷新重试');
        return null;
      }
    }

    function emptyChart(id, text) {
      var el = document.getElementById(id);
      if (el) el.innerHTML = emptyBox(text);
    }

    function disposeCharts() {
      state.charts.forEach(function (c) { try { c.dispose(); } catch (e) { /* ignore */ } });
      state.charts = [];
    }

    function drawHeat(heat) {
      var labels = (heat && heat.labels) || [];
      var vals = (heat && heat.values || []).map(num);
      if (!labels.length || !vals.length) { emptyChart('dc-heat', '暂无系统热度数据'); return; }
      var c = chartInit('dc-heat');
      if (!c) return;
      var last = vals.length - 1;
      c.setOption({
        animation: !REDUCED,
        tooltip: MY.ui.tooltip({
          trigger: 'axis',
          axisPointer: { type: 'line', lineStyle: { color: 'rgba(163,58,49,.35)', width: 1, type: 'dashed' } },
          formatter: function (ps) {
            var p = ps && ps[0];
            if (!p) return '';
            var v = p.value;
            if (v && typeof v === 'object') v = v.value;
            return '<span style="color:' + AXIS_COLOR + '">' + esc(dayLong(p.axisValue)) + '</span><br>' +
              '<b style="font-family:' + SONG + ';font-size:16px;color:#7b251f">' + esc(num(v)) + '</b> <span style="color:#6b6256">热度（登录 + 提问 × 2）</span>';
          }
        }),
        grid: { left: 38, right: 18, top: 22, bottom: 26 },
        xAxis: {
          type: 'category', boundaryGap: false, data: labels,
          axisTick: { show: false },
          axisLine: { lineStyle: { color: 'rgba(58,45,28,.16)' } },
          axisLabel: { color: AXIS_COLOR, fontSize: 10, fontFamily: SANS, margin: 11, interval: 0, formatter: function (v) { return String(v).replace('-', '.'); } }
        },
        yAxis: {
          type: 'value', min: 0, minInterval: 1,
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: AXIS_COLOR, fontSize: 10, fontFamily: SANS },
          splitLine: { lineStyle: { color: GRID_LINE, type: 'dashed' } }
        },
        series: [{
          type: 'line',
          smooth: 0.35,
          symbol: 'circle',
          symbolSize: 6,
          data: vals.map(function (v, i) {
            if (i === last) {
              return {
                value: v, symbolSize: 8,
                itemStyle: { color: '#b37a2e', borderColor: '#fffaf0', borderWidth: 2 },
                label: { show: true, position: 'top', formatter: '{c} 热度', color: '#9a672b', fontSize: 10, fontWeight: 600, fontFamily: SANS }
              };
            }
            return v;
          }),
          itemStyle: { color: '#a33a31', borderColor: '#fffaf0', borderWidth: 2 },
          lineStyle: { color: '#a33a31', width: 2.4 },
          areaStyle: {
            color: new window.echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(163,58,49,.28)' },
              { offset: 1, color: 'rgba(163,58,49,.015)' }
            ])
          },
          label: { show: false }
        }]
      }, true);
    }

    function drawRegions(regions) {
      if (!regions.length) { emptyChart('dc-regions', '暂无地域分布数据'); return; }
      var items = regions.slice().sort(function (a, b) { return num(b.value) - num(a.value); });
      var c = chartInit('dc-regions');
      if (!c) return;
      var max = Math.max.apply(null, items.map(function (it) { return num(it.value); }).concat([1]));
      c.setOption({
        animation: !REDUCED,
        tooltip: MY.ui.tooltip({
          trigger: 'item',
          formatter: function (p) {
            var it = items[p.dataIndex] || {};
            var total = sumBy(items, 'value');
            return '<b style="font-family:' + SONG + ';font-size:14px">' + esc(it.name || p.name) + '</b><br>' +
              '<b style="color:#3e5c8a">' + esc(num(it.value)) + '</b> 位读者' + (total ? '（占 ' + pctText(num(it.value), total) + '%）' : '');
          }
        }),
        grid: { left: 48, right: 36, top: 8, bottom: 8 },
        xAxis: { type: 'value', show: false, max: max * 1.22 },
        yAxis: {
          type: 'category', inverse: true, data: items.map(function (it) { return it.name; }),
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: INK_COLOR, fontSize: 10.5, fontFamily: SANS, margin: 9 }
        },
        series: [{
          type: 'bar', barWidth: 9, showBackground: true,
          backgroundStyle: { color: BAR_TRACK, barBorderRadius: 5 },
          data: items.map(function (it, i) {
            var col = REGION_COLORS[i % REGION_COLORS.length];
            return {
              value: num(it.value),
              itemStyle: {
                barBorderRadius: 5,
                color: new window.echarts.graphic.LinearGradient(0, 0, 1, 0, [
                  { offset: 0, color: MY.ui.rgba(col, 0.38) },
                  { offset: 1, color: col }
                ])
              },
              label: { show: true, position: 'right', formatter: String(num(it.value)), color: INK_COLOR, fontSize: 10, fontFamily: SANS, distance: 7 }
            };
          })
        }]
      }, true);
    }

    function drawJobs(jobs) {
      if (!jobs.length) { emptyChart('dc-jobs', '暂无职业分布数据'); return; }
      var items = jobs.slice().sort(function (a, b) { return num(b.value) - num(a.value); });
      var c = chartInit('dc-jobs');
      if (!c) return;
      var lookup = {};
      items.forEach(function (it) { lookup[it.name] = it; });
      c.setOption({
        animation: !REDUCED,
        color: ['#3e5c8a', '#b37a2e', '#3d7d61', '#a33a31', '#72608f', '#c47b5c', '#3c7b83', '#8a6c4f'],
        tooltip: MY.ui.tooltip({
          trigger: 'item',
          formatter: function (p) {
            return '<b style="font-family:' + SONG + ';font-size:14px">' + esc(p.name) + '</b><br>' +
              '<b>' + esc(num(p.value)) + '</b> 位读者（' + esc(p.percent) + '%）';
          }
        }),
        legend: {
          orient: 'vertical', right: 3, top: 'middle',
          icon: 'circle', itemWidth: 8, itemHeight: 8, itemGap: 7,
          textStyle: { color: INK_COLOR, fontSize: 10.5, fontFamily: SANS },
          formatter: function (name) { var it = lookup[name]; return name + '  ' + (it ? num(it.value) : 0); }
        },
        series: [{
          type: 'pie', radius: ['48%', '70%'], center: ['33%', '52%'],
          avoidLabelOverlap: true,
          label: { show: false }, labelLine: { show: false },
          emphasis: { scale: true, scaleSize: 4, label: { show: false } },
          itemStyle: { borderColor: '#fbf8f0', borderWidth: 2 },
          data: items.map(function (it) { return { name: it.name, value: num(it.value) }; })
        }]
      }, true);
    }

    function drawWorks(works) {
      if (!works.length) { emptyChart('dc-work', '暂无作品热度数据'); return; }
      var items = works.slice().sort(function (a, b) { return num(b.value) - num(a.value); });
      var c = chartInit('dc-work');
      if (!c) return;
      var total = sumBy(items, 'value');
      c.setOption({
        animation: !REDUCED,
        tooltip: MY.ui.tooltip({
          trigger: 'item',
          formatter: function (p) {
            var it = items[p.dataIndex] || {};
            return '<b style="font-family:' + SONG + ';font-size:14px">《' + esc(it.name || p.name) + '》</b><br>' +
              '<b>' + esc(num(p.value)) + '</b> 次提问' + (total ? '（占 ' + pctText(num(it.value), total) + '%）' : '');
          }
        }),
        grid: { left: 36, right: 8, top: 23, bottom: 22 },
        xAxis: {
          type: 'category', data: items.map(function (it) { return it.name; }),
          axisTick: { show: false },
          axisLine: { lineStyle: { color: 'rgba(58,45,28,.16)' } },
          axisLabel: { color: INK_COLOR, fontSize: 10.5, fontFamily: SONG, interval: 0, margin: 9 }
        },
        yAxis: {
          type: 'value', min: 0, minInterval: 1, splitNumber: 3,
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: AXIS_COLOR, fontSize: 9, fontFamily: SANS },
          splitLine: { lineStyle: { color: GRID_LINE, type: 'dashed' } }
        },
        series: [{
          type: 'bar', barWidth: '36%',
          data: items.map(function (it) {
            var accent = MY.ui.bookAccent(it.key) || '#8a6c4f';
            return {
              value: num(it.value),
              itemStyle: {
                barBorderRadius: [6, 6, 2, 2],
                color: new window.echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: accent },
                  { offset: 1, color: MY.ui.rgba(accent, 0.48) }
                ])
              }
            };
          }),
          label: { show: true, position: 'top', color: '#463f35', fontSize: 10, fontWeight: 600, fontFamily: SANS, distance: 4 },
          emphasis: { itemStyle: { opacity: 0.9 } }
        }]
      }, true);
    }

    function drawGender(genders) {
      if (!genders.length) { emptyChart('dc-gender', '暂无性别数据'); return; }
      var items = genders.slice();
      var total = sumBy(items, 'value');
      var c = chartInit('dc-gender');
      if (!c) return;
      var lookup = {};
      items.forEach(function (it) { lookup[it.name] = it; });
      c.setOption({
        animation: !REDUCED,
        color: items.map(function (it, i) { return GENDER_COLORS[it.name] || ['#a33a31', '#3e5c8a', '#3d7d61', '#b37a2e'][i % 4]; }),
        tooltip: MY.ui.tooltip({
          trigger: 'item',
          formatter: function (p) {
            return '<b>' + esc(p.name) + '</b><br><b>' + esc(num(p.value)) + '</b> 位读者（' + esc(p.percent) + '%）';
          }
        }),
        legend: {
          bottom: 0, left: 'center',
          icon: 'circle', itemWidth: 7, itemHeight: 7, itemGap: 8,
          textStyle: { color: INK_COLOR, fontSize: 9.5, fontFamily: SANS },
          formatter: function (name) { var it = lookup[name]; return name + ' ' + (it ? num(it.value) : 0); }
        },
        series: [{
          type: 'pie', radius: ['52%', '72%'], center: ['50%', '42%'],
          avoidLabelOverlap: true,
          label: { show: false }, labelLine: { show: false },
          emphasis: { scale: true, scaleSize: 4, label: { show: false } },
          itemStyle: { borderColor: '#fbf8f0', borderWidth: 2 },
          data: items.map(function (it) { return { name: it.name, value: num(it.value) }; })
        }]
      }, true);
    }

    function drawRoles(roles) {
      if (!roles.length) { emptyChart('dc-role', '暂无角色热度数据'); return; }
      var items = roles.slice().sort(function (a, b) { return num(b.value) - num(a.value); }).slice(0, 14);
      var c = chartInit('dc-role');
      if (!c) return;
      var max = Math.max.apply(null, items.map(function (it) { return num(it.value); }).concat([1]));
      var total = sumBy(items, 'value');
      c.setOption({
        animation: !REDUCED,
        tooltip: MY.ui.tooltip({
          trigger: 'item',
          formatter: function (p) {
            var it = items[p.dataIndex] || {};
            var book = it.book ? '《' + esc(it.book) + '》' : '';
            return '<b style="font-family:' + SONG + ';font-size:14px">' + esc(it.name || p.name) + '</b><br>' +
              (book ? '<span style="color:' + AXIS_COLOR + '">' + book + '</span><br>' : '') +
              '<b>' + esc(num(it.value)) + '</b> 次提问' + (total ? '（占 Top ' + esc(items.length) + ' 的 ' + pctText(num(it.value), total) + '%）' : '');
          }
        }),
        grid: { left: 58, right: 40, top: 8, bottom: 6 },
        xAxis: { type: 'value', show: false, max: max * 1.24 },
        yAxis: {
          type: 'category', inverse: true, data: items.map(function (it) { return it.name; }),
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: INK_COLOR, fontSize: 10, fontFamily: SANS, margin: 8 }
        },
        series: [{
          type: 'bar', barWidth: 9, showBackground: true,
          backgroundStyle: { color: BAR_TRACK, barBorderRadius: 5 },
          data: items.map(function (it) {
            var accent = (it.book_key && MY.ui.bookAccent(it.book_key)) || '#8a6c4f';
            return {
              value: num(it.value),
              itemStyle: {
                barBorderRadius: 5,
                color: new window.echarts.graphic.LinearGradient(0, 0, 1, 0, [
                  { offset: 0, color: MY.ui.rgba(accent, 0.45) },
                  { offset: 1, color: accent }
                ])
              },
              label: { show: true, position: 'right', formatter: String(num(it.value)), color: INK_COLOR, fontSize: 10, fontFamily: SANS, distance: 7 }
            };
          })
        }]
      }, true);
      c.on('click', function (p) {
        var it = items[p.dataIndex];
        if (it && it.book_key) MY.navigate('/graph', { book: it.book_key, focus: it.name });
      });
    }

    var resizeTimer = null;
    function onResize() {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resizeTimer = null;
        state.charts.forEach(function (c) { try { c.resize(); } catch (e) { /* ignore */ } });
      }, 140);
    }

    MY.onCleanup(function () {
      state.alive = false;
      if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = null; }
      window.removeEventListener('resize', onResize);
      disposeCharts();
    });

    var data;
    try {
      data = await MY.api('/api/dashboard/overview');
    } catch (err) {
      if (!state.alive) return;
      MY.shell('dashboard', errorHtml(err), { pageClass: 'dash-page' });
      return;
    }
    if (!state.alive) return;

    state.data = data;
    MY.shell('dashboard', pageHtml(data || {}), { pageClass: 'dash-page' });

    var root = document.querySelector('.dash-page');
    if (root) {
      root.addEventListener('click', function (e) {
        if (!state.alive || !e.target.closest) return;
        var recentBtn = e.target.closest('[data-recent-q]');
        if (recentBtn) {
          var q = recentBtn.getAttribute('data-recent-q') || '';
          if (q) MY.navigate('/qa', { q: q });
        }
      });
    }

    window.addEventListener('resize', onResize);

    var heat = data.system_heat || {};
    var regions = (data.regions || []).slice().sort(function (a, b) { return num(b.value) - num(a.value); });
    var jobs = (data.jobs || []).slice().sort(function (a, b) { return num(b.value) - num(a.value); });
    var works = (data.work_heat || []).slice().sort(function (a, b) { return num(b.value) - num(a.value); });
    var roles = (data.role_heat || []).slice().sort(function (a, b) { return num(b.value) - num(a.value); });

    drawHeat(heat);
    drawRegions(regions);
    drawJobs(jobs);
    drawWorks(works);
    drawGender(data.genders || []);
    drawRoles(roles);
  };
})();
