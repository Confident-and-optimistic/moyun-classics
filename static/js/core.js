/* ==========================================================================
   墨韵 · 前端核心：工具 / 图标 / API / 路由 / 认证 / 外壳 / 弹窗 / 提示
   ========================================================================== */
(function () {
  'use strict';

  const MY = window.MY = window.MY || {};
  const state = MY.state = {
    token: '',
    user: null,
    booted: false,
    route: { path: '/home', query: {} },
    toastSeq: 0
  };
  const TOKEN_KEY = 'moyun_token';
  const REMEMBER_KEY = 'moyun_username';
  const app = () => document.getElementById('app');
  const modalRoot = () => document.getElementById('modal-root');
  const toastRoot = () => document.getElementById('toast-root');

  MY.BOOKS = {
    hongloumeng: { key: 'hongloumeng', name: '红楼梦', short: '红楼', accent: '#a33a31', soft: '#f3e4de', index: '壹', cover: '/static/assets/books/hongloumeng.webp', author: '曹雪芹', dynasty: '清代' },
    sanguoyanyi: { key: 'sanguoyanyi', name: '三国演义', short: '三国', accent: '#385086', soft: '#e7ebf5', index: '贰', cover: '/static/assets/books/sanguoyanyi.webp', author: '罗贯中', dynasty: '元末明初' },
    shuihuzhuan: { key: 'shuihuzhuan', name: '水浒传', short: '水浒', accent: '#2f6e49', soft: '#e4efe6', index: '叁', cover: '/static/assets/books/shuihuzhuan.webp', author: '施耐庵', dynasty: '元末明初' },
    xiyouji: { key: 'xiyouji', name: '西游记', short: '西游', accent: '#b8772e', soft: '#f6ecdf', index: '肆', cover: '/static/assets/books/xiyouji.webp', author: '吴承恩', dynasty: '明代' }
  };
  MY.BOOK_KEYS = ['hongloumeng', 'sanguoyanyi', 'shuihuzhuan', 'xiyouji'];
  MY.ROLE_LABEL = { admin: '管理员', user: '普通读者' };
  MY.AVATAR_FALLBACK = '/static/assets/avatars/avatar1.png';

  /* ------------------------------ 图标 ------------------------------ */
  const ICONS = {
    'home': '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6.5h5V21"/>',
    'book-open': '<path d="M2 4.5A2.5 2.5 0 0 1 4.5 2H11v18H4.5A2.5 2.5 0 0 0 2 22V4.5Z"/><path d="M22 4.5A2.5 2.5 0 0 0 19.5 2H13v18h6.5A2.5 2.5 0 0 1 22 22V4.5Z"/>',
    'book': '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
    'message-square': '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>',
    'message-circle': '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>',
    'share-2': '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4"/><path d="m15.4 6.5-6.8 4"/>',
    'cloud': '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a5 5 0 1 1 0 10Z"/>',
    'bar-chart-2': '<path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/>',
    'user': '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    'users': '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6"/><path d="M23 11h-6"/>',
    'user-check': '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="m17 11 2 2 4-4"/>',
    'sliders': '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    'log-in': '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
    'menu': '<path d="M4 6h16M4 12h16M4 18h16"/>',
    'x': '<path d="M18 6 6 18M6 6l12 12"/>',
    'search': '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    'send': '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    'sparkles': '<path d="m12 3-1.9 4.8a2 2 0 0 1-1.2 1.2L4 11l4.9 1.9a2 2 0 0 1 1.2 1.2L12 19l1.9-4.9a2 2 0 0 1 1.2-1.2L20 11l-4.9-2a2 2 0 0 1-1.2-1.2Z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/>',
    'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    'arrow-left': '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    'arrow-up-right': '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
    'arrow-up': '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
    'arrow-down': '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-up': '<path d="m18 15-6-6-6 6"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'plus': '<path d="M12 5v14M5 12h14"/>',
    'minus': '<path d="M5 12h14"/>',
    'edit-3': '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    'trash-2': '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6M14 11v6"/>',
    'copy': '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'rotate-cw': '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
    'rotate-ccw': '<path d="M3 12a9 9 0 1 0 2.6-6.4"/><path d="M3 3v6h6"/>',
    'eye': '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12Z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M17.9 17.9A10.8 10.8 0 0 1 12 20c-7 0-11-8-11-8a20.3 20.3 0 0 1 5.1-6.1"/><path d="M9.9 4.2A10.6 10.6 0 0 1 12 4c7 0 11 8 11 8a20.4 20.4 0 0 1-3.2 4.2"/><path d="M14.1 14.1a3 3 0 0 1-4.2-4.2"/><path d="m1 1 22 22"/>',
    'lock': '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    'key': '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.5 12.5 9-9"/><path d="m17 6 2 2"/><path d="m14 9 2 2"/>',
    'mail': '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    'phone': '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z"/>',
    'map-pin': '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    'briefcase': '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    'calendar': '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    'upload': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    'link-2': '<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><path d="M8 12h8"/>',
    'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    'alert-triangle': '<path d="m10.3 3.9-8.1 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3l-8-14a2 2 0 0 0-3.5 0Z"/><path d="M12 9v4M12 17h.01"/>',
    'shield': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
    'clock': '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    'history': '<path d="M3 3v5h5"/><path d="M3.1 13a9 9 0 1 0 2.1-7.7L3 8"/><path d="M12 7v5l4 2"/>',
    'star': '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z"/>',
    'feather': '<path d="M20.2 12.2a6 6 0 0 0-8.5-8.5L5 10.5V19h8.5Z"/><path d="M16 8 2 22"/><path d="M17.5 15H9"/>',
    'quote': '<path d="M3 21c3 0 7-1 7-8V5c0-1.5-1.5-3-3-3S4 3.5 4 5s1.5 3 3 3c0 2-1 4-4 5Z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.5-1.5-3-3-3s-3 1.5-3 3 1.5 3 3 3c0 2-1 4-4 5Z"/>',
    'layers': '<path d="m12 2 10 5-10 5L2 7Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    'compass': '<circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3Z"/>',
    'database': '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
    'activity': '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    'pie-chart': '<path d="M21.2 15.9A10 10 0 1 1 8 2.8"/><path d="M22 12A10 10 0 0 0 12 2v10Z"/>',
    'file-text': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
    'image': '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    'save': '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    'filter': '<path d="M22 3H2l8 9.5V19l4 2v-8.5Z"/>',
    'external-link': '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/>',
    'check-circle': '<path d="M22 11.1V12a10 10 0 1 1-5.9-9.1"/><path d="m9 11 3 3L22 4"/>',
    'x-circle': '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
    'loader': '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>',
    'lightbulb': '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2Z"/>',
    'smile': '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01M15 9h.01"/>',
    'more-horizontal': '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    'maximize': '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    'circle': '<circle cx="12" cy="12" r="9"/>',
    'grid': '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    'list': '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'
  };

  function icon(name, size, className) {
    const body = ICONS[name] || ICONS.circle;
    const s = size || 16;
    return '<svg class="ico ' + (className || '') + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }
  MY.icon = icon;

  /* ------------------------------ 基础工具 ------------------------------ */
  function esc(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function attr(value) { return esc(value); }
  const pad = n => String(n).padStart(2, '0');
  function fmtDateTime(value) {
    if (!value) return '—';
    const s = String(value);
    return s.length >= 16 ? s.slice(0, 16).replace('T', ' ') : s;
  }
  function fmtDate(value) {
    if (!value) return '—';
    return String(value).slice(0, 10);
  }
  function timeAgo(value) {
    if (!value) return '';
    const t = new Date(String(value).replace(' ', 'T')).getTime();
    if (!isFinite(t)) return String(value);
    const diff = Math.max(0, Date.now() - t);
    const min = Math.floor(diff / 60000);
    if (min < 1) return '刚刚';
    if (min < 60) return min + ' 分钟前';
    const h = Math.floor(min / 60);
    if (h < 24) return h + ' 小时前';
    const d = Math.floor(h / 24);
    if (d < 7) return d + ' 天前';
    return fmtDate(value);
  }
  function debounce(fn, wait) {
    let timer = null;
    return function () {
      const args = arguments, ctx = this;
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(ctx, args), wait || 200);
    };
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function avatar(user) {
    if (!user) return MY.AVATAR_FALLBACK;
    return user.avatar || MY.AVATAR_FALLBACK;
  }
  function bookMeta(key) { return MY.BOOKS[key] || { key: key, name: key || '未知', short: '', accent: '#8b6b4a', soft: '#f1e8db', index: '', cover: '', author: '', dynasty: '' }; }
  function bookByName(name) {
    for (const k of MY.BOOK_KEYS) { if (MY.BOOKS[k].name === name || MY.BOOKS[k].key === name) return MY.BOOKS[k]; }
    return null;
  }
  function safeError(err, fallback) {
    if (err && err.message) return err.message;
    return fallback || '操作失败，请稍后重试';
  }
  MY.esc = esc;
  MY.attr = attr;
  MY.fmtDateTime = fmtDateTime;
  MY.fmtDate = fmtDate;
  MY.timeAgo = timeAgo;
  MY.debounce = debounce;
  MY.$ = $;
  MY.$$ = $$;
  MY.avatar = avatar;
  MY.bookMeta = bookMeta;
  MY.bookByName = bookByName;
  MY.safeError = safeError;

  Object.assign(MY, {
    extract: function (data) {
      if (data && data.data && typeof data.data === 'object') return data.data;
      return data;
    }
  });

  /* ------------------------------ Toast ------------------------------ */
  function toast(message, type, ms) {
    type = type || 'info';
    const root = toastRoot();
    if (!root) return;
    const ico = type === 'success' ? 'check-circle' : type === 'error' ? 'alert-triangle' : 'info';
    const node = document.createElement('div');
    node.className = 'toast ' + type;
    node.setAttribute('role', 'status');
    node.innerHTML = '<span class="toast-ico">' + icon(ico, 17) + '</span><span class="toast-text">' + esc(message) + '</span><button type="button" class="toast-close" aria-label="关闭提示">&times;</button>';
    root.appendChild(node);
    const remove = () => {
      if (!node.isConnected) return;
      node.classList.add('out');
      setTimeout(() => node.remove(), 240);
    };
    node.querySelector('.toast-close').addEventListener('click', remove);
    setTimeout(remove, ms || 3800);
    while (root.children.length > 4) root.firstElementChild.remove();
  }
  MY.toast = toast;

  /* ------------------------------ API ------------------------------ */
  function readToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }
  function writeToken(token) {
    state.token = token || '';
    try { token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ }
  }
  function setSession(token, user) {
    writeToken(token);
    state.user = user || null;
  }
  let expiredNotified = false;
  function handleExpired() {
    if (expiredNotified) return;
    expiredNotified = true;
    setSession('', null);
    toast('登录状态已失效，请重新登录', 'error');
    if (parseHash().path !== '/login') redirect('/login');
    setTimeout(() => { expiredNotified = false; }, 1500);
  }
  async function api(path, options) {
    options = options || {};
    const headers = Object.assign({ 'Accept': 'application/json' }, options.headers || {});
    let body;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    const token = state.token || readToken();
    if (token && !options.noAuth) headers['Authorization'] = 'Bearer ' + token;
    let res;
    try {
      res = await fetch(path, { method: options.method || 'GET', headers: headers, body: body, cache: 'no-store' });
    } catch (networkErr) {
      const e = new Error('无法连接服务，请确认平台服务已启动后重试');
      e.status = 0;
      throw e;
    }
    let data = null;
    const ct = res.headers.get('content-type') || '';
    if (ct.indexOf('application/json') >= 0) {
      try { data = await res.json(); } catch (parseErr) { data = null; }
    }
    if (!res.ok || (data && data.ok === false)) {
      const err = new Error((data && (data.error || data.message)) || ('请求失败（' + res.status + '）'));
      err.status = res.status;
      if (res.status === 401 && !options.noAuth) handleExpired();
      throw err;
    }
    return data || {};
  }
  MY.api = api;

  /* ------------------------------ 模态框 / 确认框 ------------------------------ */
  let lastFocus = null;
  let modalOnClose = null;
  function closeModal() {
    const root = modalRoot();
    if (!root || !root.firstElementChild) return;
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus && typeof lastFocus.focus === 'function') { try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    lastFocus = null;
    const fn = modalOnClose; modalOnClose = null;
    if (fn) { try { fn(); } catch (e) { /* ignore */ } }
  }
  function openModal(html, opts) {
    opts = opts || {};
    const root = modalRoot();
    lastFocus = document.activeElement;
    root.innerHTML = html;
    document.body.style.overflow = 'hidden';
    modalOnClose = opts.onClose || null;
    const card = root.querySelector('.modal-card');
    if (typeof opts.onMount === 'function') opts.onMount(card || root, root);
    if (card && !card.contains(document.activeElement)) {
      const target = card.querySelector('[autofocus], input:not([type=hidden]):not([disabled]), textarea, select');
      if (target) setTimeout(() => { try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 40);
    }
    return card;
  }
  function confirmDialog(opts) {
    opts = opts || {};
    const danger = !!opts.danger;
    const ico = opts.icon || (danger ? 'alert-triangle' : 'info');
    return new Promise(resolve => {
      let settled = false;
      const finish = val => {
        if (settled) return;
        settled = true;
        closeModal();
        resolve(val);
      };
      const html = '<div class="modal-backdrop" data-modal-backdrop>' +
        '<div class="modal-card narrow" role="dialog" aria-modal="true" aria-labelledby="confirm-title">' +
        '<div class="modal-head"><span class="modal-icon ' + (danger ? '' : 'jade') + '">' + icon(ico, 21) + '</span><div><h3 id="confirm-title">' + esc(opts.title || '请确认') + '</h3></div></div>' +
        '<div class="modal-body"><p style="font-size:13.5px;line-height:1.85;color:var(--ink-2);margin:2px 0 6px">' + (opts.html || esc(opts.message || '确认执行此操作吗？')) + '</p></div>' +
        '<div class="modal-foot"><button type="button" class="btn btn-outline" data-confirm-cancel>' + esc(opts.cancelText || '取消') + '</button><button type="button" class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-confirm-ok>' + esc(opts.confirmText || '确认') + '</button></div>' +
        '</div></div>';
      openModal(html, {
        onMount: function (card) {
          card.querySelector('[data-confirm-ok]').addEventListener('click', () => finish(true));
          card.querySelector('[data-confirm-cancel]').addEventListener('click', () => finish(false));
        },
        onClose: function () { if (!settled) { settled = true; resolve(false); } }
      });
    });
  }
  MY.openModal = openModal;
  MY.closeModal = closeModal;
  MY.confirmDialog = confirmDialog;

  function setButtonLoading(btn, loading, loadingText) {
    if (!btn) return;
    if (loading) {
      if (!btn.dataset.originalHtml) btn.dataset.originalHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spin" style="display:inline-flex">' + icon('loader', 16) + '</span><span>' + esc(loadingText || '请稍候…') + '</span>';
    } else {
      btn.disabled = false;
      if (btn.dataset.originalHtml) { btn.innerHTML = btn.dataset.originalHtml; delete btn.dataset.originalHtml; }
    }
  }
  MY.btnLoading = setButtonLoading;

  /* ------------------------------ Markdown 渲染（安全） ------------------------------ */
  function mdInline(input) {
    let s = esc(input);
    const codes = [];
    s = s.replace(/`([^`\n]+)`/g, function (m, code) { codes.push('<code>' + code + '</code>'); return '\u0000CODE' + (codes.length - 1) + '\u0000'; });
    s = s.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_\n]+?)__/g, '<strong>$1</strong>');
    s = s.replace(/~~([^~\n]+?)~~/g, '<del>$1</del>');
    s = s.replace(/\u0000CODE(\d+)\u0000/g, function (m, n) { return codes[Number(n)] || ''; });
    return s;
  }
  const RE_LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  function mdList(items, startIdx) {
    let idx = startIdx;
    function build(baseIndent, baseNum) {
      let html = '';
      let openType = null;
      while (idx < items.length) {
        const it = items[idx];
        if (it.indent < baseIndent) break;
        if (it.indent > baseIndent) { idx++; continue; }
        const type = it.ordered ? 'ol' : 'ul';
        if (openType !== type) {
          if (openType) html += '</' + openType + '>';
          let start = '';
          if (type === 'ol' && it.num && it.num !== 1) start = ' start="' + it.num + '"';
          html += '<' + type + start + '>';
          openType = type;
        }
        idx++;
        let li = '<li>' + mdInline(it.text);
        if (idx < items.length && items[idx].indent > it.indent) {
          li += build(items[idx].indent);
        }
        li += '</li>';
        html += li;
      }
      if (openType) html += '</' + openType + '>';
      return html;
    }
    return { html: build(items[0].indent), next: idx };
  }
  function md(text) {
    if (text === undefined || text === null) return '';
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const raw = lines[i];
      const line = raw.trim();
      if (!line) { i++; continue; }
      if (/^```/.test(line)) {
        i++;
        const buf = [];
        while (i < lines.length && !/^```/.test(lines[i].trim())) { buf.push(esc(lines[i])); i++; }
        if (i < lines.length) i++;
        out.push('<pre><code>' + buf.join('\n') + '</code></pre>');
        continue;
      }
      let m = line.match(/^(#{1,4})\s+(.*)$/);
      if (m) {
        const lv = Math.min(4, Math.max(2, m[1].length + 1));
        out.push('<h' + lv + '>' + mdInline(m[2]) + '</h' + lv + '>');
        i++; continue;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) { out.push('<hr>'); i++; continue; }
      if (/^>\s?/.test(line)) {
        const buf = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) { buf.push(lines[i].trim().replace(/^>\s?/, '')); i++; }
        out.push('<blockquote>' + buf.map(mdInline).join('<br>') + '</blockquote>');
        continue;
      }
      if (RE_LIST.test(raw)) {
        const items = [];
        while (i < lines.length) {
          const mm = lines[i].match(RE_LIST);
          if (!mm) break;
          items.push({ indent: mm[1].replace(/\t/g, '    ').length, ordered: /\d/.test(mm[2]), num: /\d/.test(mm[2]) ? parseInt(mm[2], 10) : null, text: mm[3] });
          i++;
        }
        const res = mdList(items, 0);
        out.push(res.html);
        continue;
      }
      if (/^\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(lines[i + 1].trim())) {
        const head = line.replace(/^\||\|$/g, '').split('|').map(s => s.trim());
        i += 2;
        const rows = [];
        while (i < lines.length && /^\|.*\|\s*$/.test(lines[i].trim())) {
          rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map(s => s.trim()));
          i++;
        }
        let html = '<div class="table-wrap"><table><thead><tr>' + head.map(h => '<th>' + mdInline(h) + '</th>').join('') + '</tr></thead><tbody>';
        rows.forEach(r => { html += '<tr>' + r.map(c => '<td>' + mdInline(c) + '</td>').join('') + '</tr>'; });
        out.push(html + '</tbody></table></div>');
        continue;
      }
      const para = [];
      while (i < lines.length) {
        const l = lines[i];
        const lt = l.trim();
        if (!lt || /^```/.test(lt) || /^(#{1,4})\s+/.test(lt) || /^>\s?/.test(lt) || RE_LIST.test(l) || /^(-{3,}|\*{3,}|_{3,})$/.test(lt)) break;
        para.push(mdInline(lt));
        i++;
      }
      if (para.length) out.push('<p>' + para.join('<br>') + '</p>');
      else i++;
    }
    return out.join('\n');
  }
  MY.md = md;

  /* ------------------------------ 路由 ------------------------------ */
  MY.views = MY.views || {};
  function buildHash(path, query) {
    let out = '#' + path;
    if (query) {
      const parts = [];
      Object.keys(query).forEach(k => {
        const v = query[k];
        if (v !== undefined && v !== null && v !== '') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
      });
      if (parts.length) out += '?' + parts.join('&');
    }
    return out;
  }
  function parseHash() {
    let raw = location.hash || '';
    raw = raw.replace(/^#/, '');
    if (!raw) raw = '/home';
    if (raw.charAt(0) !== '/') raw = '/' + raw;
    const qi = raw.indexOf('?');
    let path = qi >= 0 ? raw.slice(0, qi) : raw;
    const query = {};
    if (qi >= 0) {
      const sp = new URLSearchParams(raw.slice(qi + 1));
      sp.forEach((v, k) => { query[k] = v; });
    }
    path = path.replace(/\/+$/, '') || '/home';
    if (path === '/index.html') path = '/home';
    return { path: path, query: query };
  }
  function navigate(path, query) {
    const h = buildHash(path, query);
    if (location.hash === h) { handleRoute(); } else { location.hash = h; }
  }
  function redirect(path, query) {
    const h = buildHash(path, query);
    if (location.hash === h) { handleRoute(); } else { location.replace(h); }
  }
  let routeSeq = 0;
  async function handleRoute() {
    if (MY.runCleanups) MY.runCleanups();
    const seq = ++routeSeq;
    const parsed = parseHash();
    state.route = parsed;
    const path = parsed.path;
    if (path === '/') { redirect('/home'); return; }
    if (path === '/login' || path === '/register') {
      if (state.user) { redirect('/home'); return; }
      if (seq === routeSeq) renderAuth(path === '/register' ? 'register' : 'login');
      return;
    }
    if (!state.user) { redirect('/login'); return; }
    if (path.indexOf('/admin') === 0 && state.user.role !== 'admin') {
      toast('此页面仅管理员可访问', 'error');
      redirect('/home');
      return;
    }
    let key;
    if (path === '/admin' || path.indexOf('/admin/') === 0) key = 'admin';
    else if (path === '/profile') key = 'profile';
    else key = path.replace(/^\//, '');
    const view = MY.views[key];
    if (!view) { renderNotFound(); return; }
    try {
      await view(parsed.query);
    } catch (err) {
      if (seq !== routeSeq) return;
      if (err && err.status === 401) return;
      renderErrorPage(err);
    }
  }
  MY.navigate = navigate;
  MY.reload = function () { return handleRoute(); };
  MY.parseHash = parseHash;

  function renderErrorPage(err) {
    app().innerHTML = '<div class="app-main"><div class="page"><div class="card empty-state" style="margin-top:40px;padding:64px 20px">' +
      '<div class="empty-ico">' + icon('alert-triangle', 24) + '</div><strong>页面暂时无法打开</strong><p>' + esc(safeError(err, '加载失败，请稍后重试')) + '</p>' +
      '<div style="margin-top:18px;display:flex;gap:8px;justify-content:center"><button type="button" class="btn btn-primary" onclick="location.reload()">' + icon('rotate-cw', 15) + '重新加载</button><a class="btn btn-outline" href="#/home">回到首页</a></div></div></div></div>';
  }
  function renderNotFound() {
    document.title = '未找到页面 · 墨韵';
    app().innerHTML = '<div class="app-main"><div class="page"><div class="card empty-state" style="margin-top:40px;padding:72px 20px">' +
      '<div class="empty-ico">' + icon('compass', 25) + '</div><strong>这一页，似乎不在书里</strong><p>你访问的页面不存在或已被移走。</p>' +
      '<div style="margin-top:18px"><a class="btn btn-primary" href="#/home">' + icon('home', 15) + '回到首页</a></div></div></div></div>';
  }

  /* ------------------------------ 顶部外壳 ------------------------------ */
  function navConfig() {
    const items = [
      { key: 'home', href: '#/home', label: '首页', icon: 'home' },
      { key: 'qa', href: '#/qa', label: '智能问答', icon: 'message-square' },
      { key: 'graph', href: '#/graph', label: '知识图谱', icon: 'share-2' },
      { key: 'wordcloud', href: '#/wordcloud', label: '人物词云', icon: 'cloud' },
      { key: 'dashboard', href: '#/dashboard', label: '数据大屏', icon: 'bar-chart-2' }
    ];
    if (state.user && state.user.role === 'admin') items.push({ key: 'admin', href: '#/admin', label: '后台管理', icon: 'sliders' });
    return items;
  }
  function topbarHtml(active) {
    const u = state.user || {};
    const items = navConfig();
    const nav = items.map(it => '<a class="nav-link' + (active === it.key ? ' active' : '') + '" href="' + it.href + '">' + icon(it.icon, 16, 'nav-ico') + '<span>' + it.label + '</span></a>').join('');
    const mob = items.map(it => '<a class="' + (active === it.key ? 'active' : '') + '" href="' + it.href + '">' + icon(it.icon, 18) + '<span>' + it.label + '</span></a>').join('');
    const adminLink = u.role === 'admin' ? '<a class="dropdown-item" href="#/admin">' + icon('sliders', 16) + '后台管理</a>' : '';
    return '<header class="topbar"><div class="topbar-inner">' +
      '<a class="brand" href="#/home" aria-label="墨韵首页"><span class="brand-seal">墨</span><span class="brand-text"><span class="brand-name">墨韵</span><span class="brand-sub">MOYUN · CLASSICS</span></span></a>' +
      '<nav class="main-nav" aria-label="主导航">' + nav + '</nav>' +
      '<div class="topbar-right">' +
      '<button type="button" class="mobile-toggle" id="mobile-toggle" aria-label="打开导航" aria-expanded="false">' + icon('menu', 19) + '</button>' +
      '<div class="user-menu" id="user-menu">' +
      '<button type="button" class="user-chip" id="user-chip" aria-haspopup="true" aria-expanded="false"><img class="user-chip-avatar" src="' + attr(avatar(u)) + '" alt="头像"><span class="user-chip-info"><span class="user-chip-name">' + esc(u.nickname || '读者') + '</span><span class="user-chip-role">' + esc(MY.ROLE_LABEL[u.role] || '读者') + '</span></span>' + icon('chevron-down', 14, 'chev') + '</button>' +
      '<div class="user-dropdown hidden" id="user-dropdown" role="menu">' +
      '<div class="dropdown-head"><strong>' + esc(u.nickname || '读者') + '</strong><span>' + esc(MY.ROLE_LABEL[u.role] || '读者') + ' · @' + esc(u.username || '') + '</span></div>' +
      '<a class="dropdown-item" href="#/profile" role="menuitem">' + icon('user', 16) + '个人中心</a>' + adminLink +
      '<div class="dropdown-sep"></div>' +
      '<button type="button" class="dropdown-item danger" id="logout-btn" role="menuitem">' + icon('log-out', 16) + '退出登录</button>' +
      '</div></div></div></div></header>' +
      '<div class="mobile-nav" id="mobile-nav">' + mob + '<div class="mobile-sep"></div><a href="#/profile">' + icon('user', 18) + '<span>个人中心</span></a><button type="button" class="dropdown-item danger" id="mobile-logout-btn" style="padding:14px">' + icon('log-out', 18) + '<span>退出登录</span></button></div>';
  }
  function footerHtml() {
    return '<footer class="site-footer">墨韵 · 四大名著智能问答与分析平台<span class="sep">·</span>以图谱见人物，以问答入经典<span class="sep">·</span>Python · SQLite · ECharts</footer>';
  }
  function bindShell() {
    const chip = $('#user-chip');
    const menu = $('#user-dropdown');
    if (chip && menu) {
      chip.addEventListener('click', function (e) {
        e.stopPropagation();
        const open = menu.classList.toggle('hidden') === false;
        chip.classList.toggle('open', open);
        chip.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
    const mobileBtn = $('#mobile-toggle');
    const mobileNav = $('#mobile-nav');
    if (mobileBtn && mobileNav) {
      mobileBtn.addEventListener('click', function () {
        const open = mobileNav.classList.toggle('open');
        mobileBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        mobileBtn.innerHTML = icon(open ? 'x' : 'menu', 19);
      });
      $$('a', mobileNav).forEach(a => a.addEventListener('click', () => { mobileNav.classList.remove('open'); mobileBtn.setAttribute('aria-expanded', 'false'); mobileBtn.innerHTML = icon('menu', 19); }));
    }
    const logoutBtns = [$('#logout-btn'), $('#mobile-logout-btn')];
    logoutBtns.forEach(btn => { if (btn) btn.addEventListener('click', logout); });
  }
  function closeMenus() {
    const menu = $('#user-dropdown'); const chip = $('#user-chip');
    if (menu) menu.classList.add('hidden');
    if (chip) { chip.classList.remove('open'); chip.setAttribute('aria-expanded', 'false'); }
  }
  function shell(active, content, opts) {
    opts = opts || {};
    const pageCls = opts.pageClass ? ' ' + opts.pageClass : '';
    app().innerHTML = '<div class="app-main">' + topbarHtml(active) + '<main class="page' + pageCls + '">' + content + '</main>' + footerHtml() + '</div>' + (topbarHtml(active).match(/<div class="mobile-nav"[\s\S]*$/) || [''])[0];
    // The line above embeds mobile nav via the second rendered copy; normalize to a single topbar.
    // Rebuild cleanly: topbar contains its own mobile nav (it is a sibling inside topbarHtml before close).
    // topbarHtml() returns header + mobile-nav, so only one block is needed.
    const navMatch = app().querySelector('.mobile-nav');
    return navMatch;
  }
  function cleanShell(active, content, opts) {
    opts = opts || {};
    const pageCls = opts.pageClass ? ' ' + opts.pageClass : '';
    // topbarHtml returns header followed by mobile nav; page content sits between header and footer in layout.
    const top = topbarHtml(active);
    const idx = top.indexOf('<div class="mobile-nav"');
    const header = top.slice(0, idx);
    const mobile = top.slice(idx);
    app().innerHTML = '<div class="app-main">' + header + '<main class="page' + pageCls + '">' + content + '</main>' + footerHtml() + '</div>' + mobile;
    bindShell();
    window.scrollTo(0, 0);
  }
  MY.shell = cleanShell;
  state.shell = cleanShell;

  /* ------------------------------ 退出登录 ------------------------------ */
  async function logout() {
    closeMenus();
    try { await api('/api/auth/logout', { method: 'POST' }); } catch (e) { /* 忽略网络错误，本地同样退出 */ }
    setSession('', null);
    toast('已安全退出，期待再会', 'success');
    navigate('/login');
  }
  MY.logout = logout;

  /* ------------------------------ 登录 / 注册 ------------------------------ */
  const AUTH_ART = '/static/assets/img/banner-honglou-plum.jpg';
  function authArtHtml() {
    return '<section class="auth-art" aria-hidden="true"><div class="auth-art-bg" style="background-image:url(\'' + AUTH_ART + '\')"></div>' +
      '<div class="auth-art-inner">' +
      '<span class="auth-brand"><span class="brand-seal">墨</span><span class="brand-text"><span class="brand-name">墨韵</span><span class="brand-sub">MOYUN · CLASSICS</span></span></span>' +
      '<span class="auth-art-stamp">开卷有益</span>' +
      '<div class="auth-art-copy"><div class="auth-art-kicker">四大名著 · 数字人文阅读</div>' +
      '<h1>在字里行间<br>与经典<em>重逢</em></h1>' +
      '<p>墨韵以知识图谱为骨、原著文本为魂。让每一次提问，都成为与古人的重逢；让每一段关系，都在眼前徐徐展开。</p>' +
      '<div class="auth-art-quote">「满纸荒唐言，一把辛酸泪。<br>都云作者痴，谁解其中味？」<br><span style="display:inline-block;margin-top:6px;font-family:var(--sans);font-size:11px;letter-spacing:.08em;opacity:.75">—— 曹雪芹《红楼梦》第一回</span></div>' +
      '<div class="auth-art-foot"><span>墨韵 · 数字人文阅读</span><span class="line"></span><span>EST. 2026</span></div>' +
      '</div></div></section>';
  }
  function passwordField(id, name, label, placeholder, autocomplete) {
    return '<div class="field"><label for="' + id + '">' + label + '</label><div class="input-wrap"><span class="in-ico">' + icon('lock', 17) + '</span><input class="input" id="' + id + '" name="' + name + '" type="password" placeholder="' + attr(placeholder) + '" autocomplete="' + attr(autocomplete) + '" required><button type="button" class="in-right" data-toggle-password="' + id + '" aria-label="显示密码" tabindex="-1">' + icon('eye', 17) + '</button></div></div>';
  }
  function renderAuth(mode) {
    const isRegister = mode === 'register';
    /* 本机演示环境保留“管理员/读者”两个一键入口；公网等远端访问只保留公开的读者体验账号，
       不在页面上展示本机默认管理员密码（云端管理员使用单独设置的密码）。 */
    const localDemo = (function () {
      try { return location.protocol === 'file:' || ['localhost', '127.0.0.1', '::1', '[::1]'].indexOf(location.hostname) !== -1; } catch (e) { return true; }
    })();
    document.title = (isRegister ? '注册' : '登录') + ' · 墨韵';
    document.body.style.overflow = '';
    const remembered = (function () { try { return localStorage.getItem(REMEMBER_KEY) || ''; } catch (e) { return ''; } })();
    const head = isRegister ? '<div class="auth-card-head"><div class="auth-eyebrow">' + icon('feather', 13) + '初识 · 请多指教</div><h2>落笔，署名</h2><p>创建一个属于你的墨韵账号，收藏每一次与经典的对话。</p></div>' : '<div class="auth-card-head"><div class="auth-eyebrow">' + icon('feather', 13) + '欢迎回来 · WELCOME BACK</div><h2>展卷，入梦</h2><p>登录墨韵，继续你的四大名著探索之旅。</p></div>';
    let form;
    if (isRegister) {
      form = '<form class="auth-form" id="auth-form" novalidate autocomplete="off">' +
        '<div class="form-error hidden" id="auth-error" role="alert">' + icon('alert-triangle', 15) + '<span></span></div>' +
        '<div class="field"><label for="reg-nickname">昵称</label><div class="input-wrap"><span class="in-ico">' + icon('smile', 17) + '</span><input class="input" id="reg-nickname" name="nickname" maxlength="20" placeholder="你希望被怎样称呼？" autocomplete="nickname" required></div></div>' +
        '<div class="field"><label for="reg-username">用户名</label><div class="input-wrap"><span class="in-ico">' + icon('user', 17) + '</span><input class="input" id="reg-username" name="username" maxlength="20" placeholder="3–20 位字母、数字或下划线" autocomplete="username" required></div></div>' +
        passwordField('reg-password', 'password', '密码', '请设置 6–32 位登录密码', 'new-password') +
        passwordField('reg-confirm', 'confirm', '确认密码', '请再次输入密码', 'new-password') +
        '<div class="agreement-row"><input type="checkbox" id="agree" name="agreement" style="accent-color:var(--red);width:15px;height:15px;margin:4px 2px 0 0"><label for="agree" style="flex:1;cursor:pointer">我已阅读并同意 <button type="button" class="link" data-action="open-agreement">《用户协议》</button></label></div>' +
        '<button class="btn btn-primary btn-block auth-submit" id="auth-submit" type="submit">' + icon('log-in', 17) + '<span>落笔入卷</span></button>' +
        '</form>' +
        '<div class="auth-switch">已有账号？<a class="link" href="#/login">返回登录</a></div>' +
        '<div class="auth-note">' + (localDemo ? '墨韵是为你而设的本地数字人文阅读空间。' : '欢迎加入墨韵的数字人文阅读空间。') + '<br>注册即表示你愿意以善意与求知之心使用它。</div>';
    } else {
      const adminQuickBtn = '<button type="button" class="demo-btn admin" data-demo-user="admin" data-demo-pass="Admin@123456"><span class="demo-ico">' + icon('shield', 16) + '</span><span><strong>管理员 · admin</strong><span>后台管理与数据维护</span></span></button>';
      const readerQuickBtn = '<button type="button" class="demo-btn" data-demo-user="demo" data-demo-pass="Demo@123456"><span class="demo-ico">' + icon('book-open', 16) + '</span><span><strong>读者 · demo</strong><span>即刻体验问答与图谱</span></span></button>';
      form = '<form class="auth-form" id="auth-form" novalidate>' +
        '<div class="form-error hidden" id="auth-error" role="alert">' + icon('alert-triangle', 15) + '<span></span></div>' +
        '<div class="field"><label for="login-username">用户名</label><div class="input-wrap"><span class="in-ico">' + icon('user', 17) + '</span><input class="input" id="login-username" name="username" value="' + attr(remembered) + '" placeholder="请输入用户名" autocomplete="username" required autofocus></div></div>' +
        passwordField('login-password', 'password', '密码', '请输入登录密码', 'current-password') +
        '<div class="auth-options"><label class="check-item"><input type="checkbox" id="remember"' + (remembered ? ' checked' : '') + '><span>记住用户名</span></label><span style="font-size:11.5px;color:var(--muted)">' + (localDemo ? '本地演示环境' : '云端演示环境 · HTTPS') + '</span></div>' +
        '<button class="btn btn-primary btn-block auth-submit" id="auth-submit" type="submit">' + icon('log-in', 17) + '<span>展卷入梦</span></button>' +
        '</form>' +
        '<div class="auth-divider"><span>' + (localDemo ? '或使用演示账号一键进入' : '或使用读者体验账号一键进入') + '</span></div>' +
        '<div class="demo-buttons"' + (localDemo ? '' : ' style="grid-template-columns:1fr"') + '>' +
        (localDemo ? adminQuickBtn : '') + readerQuickBtn +
        '</div>' +
        '<div class="auth-switch">还没有账号？<a class="link" href="#/register">立刻注册一个</a></div>' +
        '<div class="auth-note">' + (localDemo
          ? '演示账号：admin / Admin@123456（管理员）· demo / Demo@123456（读者）<br>所有数据存储于本机，不上传云端。'
          : '读者体验：demo / Demo@123456 · 管理员密码由部署者单独保管<br>数据存储于云端演示实例，请勿填写真实个人敏感信息。') + '</div>';
    }
    app().innerHTML = '<div class="auth-page">' + authArtHtml() + '<section class="auth-panel"><div class="auth-card">' +
      '<div class="auth-brand-mobile"><span class="brand-seal">墨</span><span class="brand-text"><span class="brand-name">墨韵</span><span class="brand-sub">MOYUN · CLASSICS</span></span></div>' +
      head + form + '</div></section></div>';
    window.scrollTo(0, 0);
    bindAuth(isRegister);
  }
  function setAuthError(msg) {
    const box = $('#auth-error');
    if (!box) return;
    if (!msg) { box.classList.add('hidden'); return; }
    box.querySelector('span').textContent = msg;
    box.classList.remove('hidden');
  }
  function rememberUsername(username) {
    try { const v = (localStorage.getItem(REMEMBER_KEY) || '').trim(); if (v === username) return; } catch (e) { return; }
    try { localStorage.setItem(REMEMBER_KEY, username); } catch (e) { /* ignore */ }
  }
  async function finishLogin(payload, btn, message) {
    setButtonLoading(btn, true, '正在入卷…');
    try {
      const r = await api('/api/auth/login', { method: 'POST', body: payload, noAuth: true });
      setSession(r.token, r.user);
      finishLogin._busy = false;
      toast(message || ('欢迎回来，' + (r.user.nickname || r.user.username)), 'success');
      navigate('/home');
      return true;
    } catch (err) {
      setAuthError(safeError(err, '登录失败，请稍后重试'));
      setButtonLoading(btn, false);
      return false;
    }
  }
  function bindAuth(isRegister) {
    const form = $('#auth-form');
    if (!form) return;
    $$('[data-toggle-password]').forEach(btn => {
      btn.addEventListener('click', function () {
        const input = document.getElementById(btn.getAttribute('data-toggle-password'));
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.innerHTML = icon(show ? 'eye-off' : 'eye', 17);
        btn.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
        try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
      });
    });
    $$('.demo-btn').forEach(btn => {
      btn.addEventListener('click', async function () {
        if (finishLogin._busy) return;
        finishLogin._busy = true;
        const u = btn.getAttribute('data-demo-user'), p = btn.getAttribute('data-demo-pass');
        const un = $('#login-username'), pw = $('#login-password');
        if (un) un.value = u; if (pw) pw.value = p;
        setAuthError('');
        await finishLogin({ username: u, password: p }, btn, '已以演示账号登录，欢迎回来');
        finishLogin._busy = false;
      });
    });
    const agreeBtn = form.querySelector('[data-action="open-agreement"]');
    if (agreeBtn) agreeBtn.addEventListener('click', openAgreement);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (finishLogin._busy) return;
      setAuthError('');
      const submit = $('#auth-submit');
      const data = {};
      new FormData(form).forEach((v, k) => { data[k] = v; });
      if (isRegister) {
        const nickname = String(data.nickname || '').trim();
        const username = String(data.username || '').trim();
        const password = String(data.password || '');
        const confirm = String(data.confirm || '');
        const agree = $('#agree') && $('#agree').checked;
        if (!nickname) return setAuthError('请先填写昵称');
        if (nickname.length > 20) return setAuthError('昵称不能超过 20 个字符');
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return setAuthError('用户名需为 3–20 位字母、数字或下划线');
        if (password.length < 6 || password.length > 32) return setAuthError('密码长度需为 6–32 位');
        if (password !== confirm) return setAuthError('两次输入的密码不一致，请重新确认');
        if (!agree) return setAuthError('请先阅读并勾选同意《用户协议》');
        finishLogin._busy = true;
        setButtonLoading(submit, true, '正在为你落笔…');
        try {
          const r = await api('/api/auth/register', { method: 'POST', body: { nickname: nickname, username: username, password: password, agreement: true }, noAuth: true });
          setSession(r.token, r.user);
          toast('欢迎加入墨韵，' + (r.user.nickname || r.user.username), 'success');
          navigate('/home');
        } catch (err) {
          setAuthError(safeError(err, '注册失败，请稍后重试'));
          setButtonLoading(submit, false);
        } finally {
          finishLogin._busy = false;
        }
        return;
      }
      const username = String(data.username || '').trim();
      const password = String(data.password || '');
      if (!username) return setAuthError('请输入用户名');
      if (!password) return setAuthError('请输入密码');
      finishLogin._busy = true;
      const remember = $('#remember') && $('#remember').checked;
      try {
        if (remember) { try { localStorage.setItem(REMEMBER_KEY, username); } catch (e) { /* ignore */ } } else { try { localStorage.removeItem(REMEMBER_KEY); } catch (e) { /* ignore */ } }
        await finishLogin({ username: username, password: password }, submit, '欢迎回来，' + username);
      } finally {
        finishLogin._busy = false;
      }
    });
  }
  function openAgreement() {
    const html = '<div class="modal-backdrop" data-modal-backdrop><div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="agree-title">' +
      '<div class="modal-head"><span class="modal-icon jade">' + icon('file-text', 21) + '</span><div><h3 id="agree-title">墨韵 · 用户协议</h3><div class="modal-sub">最后更新：2026 年 12 月</div></div><button type="button" class="btn-icon modal-close" data-close-modal aria-label="关闭">' + icon('x', 18) + '</button></div>' +
      '<div class="modal-body prose-agreement">' +
      '<p>欢迎使用「墨韵 · 四大名著智能问答与分析平台」。在注册或使用本平台前，请阅读以下约定：</p>' +
      '<h4>一、平台性质</h4><p>墨韵是一个面向古典文学爱好者与学习者的本地数字人文阅读工具。平台内容基于公开的四大名著人物关系数据、作品常识与内置知识图谱生成，供学习、研究与交流使用，不构成任何学术定论。</p>' +
      '<h4>二、使用规范</h4><p>请以善意、求知的态度使用问答与数据管理功能。不利用平台发布违法、侵权或误导性内容；不以脚本等方式恶意请求、批量抓取或干扰服务；不冒用他人身份或擅自修改不属于自己的账号资料。</p>' +
      '<h4>三、知识与引用</h4><p>平台问答会优先依据内置知识图谱作答，并标注“需查证”的内容。涉及具体回目、版本异文或学术争议时，请以原著权威版本及专业研究为准。你若使用外部大模型能力，请自行核对生成的答案。</p>' +
      '<h4>四、数据与隐私</h4><p>本平台默认运行于本地环境，账号、问答记录与资料保存于本机数据库，不会主动上传云端。管理员可在后台管理用户角色与账号状态；请妥善保管你的密码，修改密码后其他设备会话将自动失效。</p>' +
      '<h4>五、内容维护</h4><p>管理员可对人物节点、关系与用户进行管理。知识图谱数据以公开整理的人物关系为基础，已做同义去重与规范化处理；如发现错漏，欢迎在后台修订。</p>' +
      '<p style="margin-top:14px;color:var(--muted);font-size:12px">继续注册或使用，即视为你已阅读并同意以上约定。</p>' +
      '</div><div class="modal-foot"><button type="button" class="btn btn-primary" data-close-modal>我已知晓</button></div></div></div>';
    openModal(html);
  }

  /* ------------------------------ 全局事件 ------------------------------ */
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('.user-menu')) closeMenus();
    const backdrop = e.target.closest && e.target.closest('[data-modal-backdrop]');
    if (backdrop && e.target === backdrop) closeModal();
    const closer = e.target.closest && e.target.closest('[data-close-modal]');
    if (closer) closeModal();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (modalRoot() && modalRoot().firstElementChild) closeModal();
      else closeMenus();
    }
  });

  /* ------------------------------ 启动 ------------------------------ */
  async function boot() {
    writeToken(readToken());
    if (state.token) {
      try {
        const r = await api('/api/auth/me', { noAuth: true });
        state.user = r.user || null;
      } catch (err) {
        state.user = null; writeToken('');
      }
    }
    state.booted = true;
    if (!location.hash) {
      try { history.replaceState(null, '', '#/home'); } catch (e) { location.hash = '#/home'; }
    }
    await handleRoute();
    state.shell = cleanShell;
  }
  window.addEventListener('hashchange', function () { if (state.booted) handleRoute(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);

  MY.version = '1.0.0';
})();
