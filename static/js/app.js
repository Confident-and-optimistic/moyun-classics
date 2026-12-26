/* ==========================================================================
   墨韵 · 前端公共设施与视图辅助
   —— 在 core.js 之后、各页面视图之前加载。
   ========================================================================== */
(function () {
  'use strict';

  var MY = window.MY;
  var cleanups = [];

  /** 注册当前页面离开时需要执行的清理（图表销毁、定时器、resize 监听等）。 */
  MY.onCleanup = function (fn) {
    if (typeof fn === 'function') cleanups.push(fn);
  };

  /** 执行并清空全部清理函数（路由切换前由 core.js 调用）。 */
  MY.runCleanups = function () {
    var list = cleanups;
    cleanups = [];
    for (var i = list.length - 1; i >= 0; i--) {
      try { list[i](); } catch (e) { /* 清理失败不应影响路由 */ }
    }
    try {
      if (window.MY && MY.closeModal && document.getElementById('modal-root') && document.getElementById('modal-root').firstElementChild) {
        MY.closeModal();
      }
    } catch (e2) { /* ignore */ }
  };

  var rawReload = MY.reload;
  MY.reload = function () {
    MY.runCleanups();
    return rawReload();
  };

  /* ------------------------------ 视觉常量 ------------------------------ */
  var PALETTE = ['#a33a31', '#3e5c8a', '#b37a2e', '#3d7d61', '#72608f', '#a25b44', '#3c7b83', '#8a6c4f', '#8e8a4f', '#b05b72'];

  var INTENT_LABELS = {
    identity: '助手介绍', greeting: '问候', help: '使用帮助', faq: '知识卡片',
    relation: '关系推理', relation_path: '关系路径', neighbor: '人物关系网',
    ranking: '榜单查询', character: '人物档案', compare: '文学比较',
    book_info: '名著档案', book: '名著导读', overview: '名著导读', author: '作者考据',
    deepseek: '大模型回答', general: '综合解答'
  };

  var INTENT_ICONS = {
    relation: 'share-2', relation_path: 'share-2', neighbor: 'share-2', ranking: 'bar-chart-2',
    character: 'user', compare: 'layers', book_info: 'book', book: 'book-open', overview: 'book-open', author: 'feather',
    faq: 'lightbulb', deepseek: 'sparkles', general: 'sparkles', identity: 'smile', help: 'info', greeting: 'smile'
  };

  var BOOK_ACCENT = {
    hongloumeng: '#a33a31',
    sanguoyanyi: '#3e5c8a',
    shuihuzhuan: '#3d7d61',
    xiyouji: '#b37a2e'
  };

  var BOOK_SOFT = {
    hongloumeng: '#f3e4de',
    sanguoyanyi: '#e7ebf3',
    shuihuzhuan: '#e4efe8',
    xiyouji: '#f5ead8'
  };

  MY.ui = {
    palette: PALETTE,
    bookAccent: function (key) {
      var meta = MY.bookMeta(key);
      return BOOK_ACCENT[key] || meta.accent || '#8a6c4f';
    },
    bookSoft: function (key) {
      var meta = MY.bookMeta(key);
      return BOOK_SOFT[key] || meta.soft || '#f1e8db';
    },
    intentLabel: function (intent) {
      return INTENT_LABELS[intent] || '综合解答';
    },
    intentIcon: function (intent) {
      return INTENT_ICONS[intent] || 'sparkles';
    },
    sourceLabel: function (source) {
      if (source === 'deepseek') return 'DeepSeek 大模型';
      if (source === 'hybrid') return '图谱 + 大模型';
      return '墨韵知识库 · 图谱与原文';
    },
    /** 把字符串或 {label} 对象的推荐问题统一成字符串数组。 */
    normalizeSuggestions: function (list) {
      if (!Array.isArray(list)) return [];
      var out = [];
      list.forEach(function (item) {
        var text = '';
        if (typeof item === 'string') text = item;
        else if (item && typeof item === 'object') text = item.label || item.question || item.q || item.text || '';
        text = String(text || '').replace(/\s+/g, ' ').trim();
        if (text && out.indexOf(text) === -1) out.push(text);
      });
      return out;
    },
    /** ECharts 通用 tooltip 外观。 */
    tooltip: function (extra) {
      var base = {
        backgroundColor: 'rgba(255, 253, 248, 0.97)',
        borderColor: '#e5dccb',
        borderWidth: 1,
        padding: [9, 12],
        textStyle: { color: '#3d3328', fontSize: 12, fontFamily: 'Microsoft YaHei, PingFang SC, sans-serif' },
        extraCssText: 'border-radius:10px;box-shadow:0 14px 34px -18px rgba(45,30,12,.5);'
      };
      if (extra) Object.keys(extra).forEach(function (k) { base[k] = extra[k]; });
      return base;
    },
    /** 从十六进制颜色生成带透明度的 rgba。 */
    rgba: function (hex, alpha) {
      var h = String(hex || '#8a6c4f').replace('#', '');
      if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
      var num = parseInt(h, 16);
      if (isNaN(num)) return 'rgba(138,108,79,' + alpha + ')';
      return 'rgba(' + ((num >> 16) & 255) + ',' + ((num >> 8) & 255) + ',' + (num & 255) + ',' + alpha + ')';
    },
    /** 短时间防抖包装，已绑定到当前页清理。 */
    debounce: function (fn, delay) {
      var timer = null;
      var wrapped = function () {
        var args = arguments, self = this;
        if (timer) clearTimeout(timer);
        timer = setTimeout(function () { timer = null; fn.apply(self, args); }, delay || 180);
      };
      wrapped.cancel = function () { if (timer) clearTimeout(timer); timer = null; };
      return wrapped;
    }
  };

  /* ------------------------------ 全局减少动效 ------------------------------ */
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.MY_REDUCED_MOTION = true;
  }
})();
