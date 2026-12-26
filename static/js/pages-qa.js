/* ==========================================================================
   智能问答 · 墨韵
   对话式知识问答：知识图谱 + 原著知识库，支持追问、复制、历史回看与清空。
   ========================================================================== */
(function () {
  'use strict';

  var MY = window.MY;
  var esc = MY.esc;
  var icon = MY.icon;
  var MAX_LEN = 500;
  var PROMPT_COUNT = 6;

  var PROMPTS = [
    { tag: '人物档案', icon: 'user', q: '莺儿是谁？' },
    { tag: '关系推理', icon: 'share-2', q: '贾宝玉的父亲是谁？' },
    { tag: '关系探索', icon: 'share-2', q: '林黛玉和薛宝钗是什么关系？' },
    { tag: '文学比较', icon: 'layers', q: '比较林黛玉和薛宝钗' },
    { tag: '名著导读', icon: 'book-open', q: '《西游记》主要讲了什么？' },
    { tag: '人物档案', icon: 'user', q: '武松是谁？' },
    { tag: '关系探索', icon: 'share-2', q: '诸葛亮和刘备是什么关系？' },
    { tag: '关系探索', icon: 'share-2', q: '孙悟空和唐僧是什么关系？' }
  ];

  var ASIDE_QS = [
    '贾宝玉的父亲是谁？',
    '林黛玉和贾宝玉是什么关系？',
    '莺儿是谁？',
    '比较林黛玉和薛宝钗',
    '《西游记》主要讲了什么？'
  ];

  var ASIDE_TIPS = [
    { icon: 'compass', text: '可以问“谁是谁的什么人”，例如：贾宝玉的父亲是谁？' },
    { icon: 'share-2', text: '人物关系优先依据知识图谱作答，并附上图谱依据。' },
    { icon: 'feather', text: '没有把握的内容，墨韵会坦然说明，并建议回到原著。' }
  ];

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function nowLocal() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  function promptGridHtml(expanded) {
    var list = expanded ? PROMPTS : PROMPTS.slice(0, PROMPT_COUNT);
    var cards = list.map(function (p) {
      return '<button type="button" class="prompt-card" data-ask="' + esc(p.q) + '">' +
        '<span class="p-ico">' + icon(p.icon, 16) + '</span>' +
        '<span class="p-body"><span class="p-tag">' + esc(p.tag) + '</span><span class="p-q">' + esc(p.q) + '</span></span>' +
        '</button>';
    }).join('');
    var toggle = '<button type="button" class="prompt-card more" id="prompt-toggle" data-prompts-toggle aria-expanded="' + (expanded ? 'true' : 'false') + '">' +
      icon(expanded ? 'chevron-up' : 'chevron-down', 14) + '<span>' + (expanded ? '收起示例' : '展开更多示例') + '</span></button>';
    return '<div class="prompt-grid" id="prompt-grid">' + cards + toggle + '</div>';
  }

  function emptyHtml(expanded) {
    return '<div class="chat-empty">' +
      '<div class="chat-empty-seal" aria-hidden="true">墨</div>' +
      '<h2>今天，想读哪一段？</h2>' +
      '<p class="greet">见字如面，我是墨韵。我熟悉四部名著里的人物与关系，也记得书里的故事与诗句。你可以让我查一个人、理一条关系，或者只是聊聊读后的一点感想。</p>' +
      promptGridHtml(expanded) +
      '</div>';
  }

  function layoutHtml() {
    var asideQs = ASIDE_QS.map(function (q, i) {
      return '<button type="button" class="aside-q" data-ask="' + esc(q) + '"><span class="q-no">' + (i + 1) + '</span><span>' + esc(q) + '</span></button>';
    }).join('');
    var tips = ASIDE_TIPS.map(function (t) {
      return '<div class="aside-tip"><span class="t-ico">' + icon(t.icon, 12) + '</span><span>' + esc(t.text) + '</span></div>';
    }).join('');

    return '<div class="qa-layout">' +
      '<section class="chat-shell" aria-label="墨韵智能问答">' +
      '<div class="chat-head">' +
      '<span class="chat-head-seal" aria-hidden="true">墨</span>' +
      '<div class="chat-head-info"><strong>墨韵 · 智能问答</strong><span><span class="online-dot"></span>在线 · 图谱与原文双引擎</span></div>' +
      '<div class="chat-head-actions">' +
      '<button type="button" class="btn btn-ghost btn-sm" id="qa-new" title="开始一段新对话">' + icon('plus', 15) + '<span>新对话</span></button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="qa-clear" title="清空历史问答记录">' + icon('trash-2', 14) + '<span>清空</span></button>' +
      '</div>' +
      '</div>' +
      '<div class="chat-body" id="chat-body" role="log" aria-live="polite" aria-label="对话内容"></div>' +
      '<div class="chat-input-area">' +
      '<form class="chat-composer" id="chat-form" autocomplete="off">' +
      '<textarea id="chat-input" rows="1" maxlength="' + MAX_LEN + '" placeholder="输入您的问题…" aria-label="输入你的问题" spellcheck="false"></textarea>' +
      '<button class="chat-send" type="submit" id="chat-send" aria-label="发送问题" title="发送">' + icon('send', 18) + '</button>' +
      '</form>' +
      '<div class="composer-hint"><span><kbd>Enter</kbd> 发送 <span style="opacity:.5">·</span> <kbd>Shift</kbd> + <kbd>Enter</kbd> 换行</span><span class="hint-long">回答优先依据人物图谱与原著知识库</span></div>' +
      '</div>' +
      '</section>' +
      '<aside class="qa-aside" aria-label="问答助手侧栏">' +
      '<div class="aside-card dark">' +
      '<div class="aside-kicker">' + icon('sparkles', 12) + '墨韵 · 阅读助手</div>' +
      '<h3>读原著，也读人物背后的世情。</h3>' +
      '<p>我熟悉四部名著的人物与关系。查一个人、理一条关系，或聊聊书里的悲欢，都可以问我。</p>' +
      '<div class="aside-sign">墨韵 · 你的古典文学共读者</div>' +
      '</div>' +
      '<div class="aside-card">' +
      '<div class="aside-title-row"><h4>不妨这样问</h4><span>点一下，直接问</span></div>' +
      '<div class="aside-q-list">' + asideQs + '</div>' +
      '<div class="aside-tips">' + tips + '</div>' +
      '</div>' +
      '<div class="aside-card">' +
      '<div class="aside-title-row"><h4>最近问答</h4><span id="history-count">读取中…</span></div>' +
      '<div class="aside-history" id="aside-history"><p style="font-size:12px;color:var(--muted);line-height:1.7;margin:4px 0 2px">正在翻找你的旧问题…</p></div>' +
      '</div>' +
      '</aside>' +
      '</div>';
  }

  function answerHtml(data, mid, ts) {
    var intent = data.intent || 'general';
    var source = data.source || 'local';
    var isLlm = source === 'deepseek' || source === 'hybrid';
    var book = data.book_key && MY.BOOKS ? MY.BOOKS[data.book_key] : null;
    var refs = Array.isArray(data.refs) ? data.refs : [];
    var suggestions = MY.ui.normalizeSuggestions(data.suggestions || []).filter(function (s) {
      return s && s !== data.question;
    }).slice(0, 4);
    var entities = Array.isArray(data.entities) ? data.entities : [];
    var answer = String(data.answer || '');
    var tsText = ts || data.created_at || '';

    var refHtml = '';
    if (refs.length) {
      refHtml = '<span class="sep">·</span><span>依据</span>' + refs.slice(0, 3).map(function (r) {
        var kind = r && r.kind;
        var ic = kind === 'graph' ? 'share-2' : (kind === 'book' ? 'book' : 'file-text');
        return '<span class="badge badge-outline" title="回答依据" style="white-space:normal;line-height:1.45">' + icon(ic, 10) + '<span>' + esc((r && r.label) || '知识依据') + '</span></span>';
      }).join('');
    }

    var followups = '';
    if (suggestions.length) {
      followups = '<div class="followups"><span class="followups-label">继续追问</span>' + suggestions.map(function (s) {
        return '<button type="button" class="followup-btn" data-ask="' + esc(s) + '">' + esc(s) + '</button>';
      }).join('') + '</div>';
    }

    var graphLink = '';
    if (book) {
      var focus = entities.length && typeof entities[0] === 'string' ? entities[0] : '';
      var href = '#/graph?book=' + encodeURIComponent(book.key) + (focus ? '&focus=' + encodeURIComponent(focus) : '');
      graphLink = '<a class="msg-action" href="' + esc(href) + '">' + icon('share-2', 13) + '<span>去图谱看看</span>' + icon('arrow-right', 11) + '</a>';
    }

    return '<div class="chat-msg bot-message">' +
      '<div class="msg-avatar bot" aria-hidden="true">墨</div>' +
      '<div class="msg-main">' +
      '<div class="msg-bubble">' +
      '<div class="answer-head">' +
      '<span class="badge badge-red">' + icon(MY.ui.intentIcon(intent), 11) + esc(MY.ui.intentLabel(intent)) + '</span>' +
      '<span class="msg-source' + (isLlm ? ' llm' : '') + '">' + icon('sparkles', 10) + esc(MY.ui.sourceLabel(source)) + '</span>' +
      (book ? '<span class="badge badge-outline">' + icon('book-open', 10) + esc(book.name) + '</span>' : '') +
      '</div>' +
      '<div class="md">' + MY.md(answer) + '</div>' +
      '</div>' +
      '<div class="msg-meta">' +
      '<span>' + icon('clock', 11) + ' ' + esc(MY.timeAgo(tsText) || '刚刚') + '</span>' + refHtml +
      '</div>' +
      '<div class="msg-actions">' +
      '<button type="button" class="msg-action" data-copy-answer="' + esc(mid) + '" aria-label="复制回答">' + icon('copy', 13) + '<span>复制回答</span></button>' +
      graphLink +
      '</div>' +
      followups +
      '</div>' +
      '</div>';
  }

  function htmlToNode(html) {
    var tpl = document.createElement('template');
    tpl.innerHTML = String(html || '').trim();
    return tpl.content.firstElementChild;
  }

  function copyText(text) {
    function legacy() {
      return new Promise(function (resolve, reject) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          var ok = document.execCommand('copy');
          document.body.removeChild(ta);
          if (ok) resolve(); else reject(new Error('copy failed'));
        } catch (e) {
          if (ta.parentNode) ta.parentNode.removeChild(ta);
          reject(e);
        }
      });
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacy(); });
    }
    return legacy();
  }

  MY.views.qa = async function (query) {
    var S = {
      alive: true,
      busy: false,
      expanded: false,
      history: [],
      histSeq: 0,
      answers: {},
      retries: {},
      timers: [],
      nextMid: 1
    };

    var initialQ = query && query.q ? String(query.q).trim() : '';
    if (initialQ.length > MAX_LEN) initialQ = initialQ.slice(0, MAX_LEN);

    MY.shell('qa', layoutHtml(), { pageClass: 'qa-page' });
    document.title = '智能问答 · 墨韵';

    var rootEl = document.querySelector('.qa-layout');
    var chatBody = document.getElementById('chat-body');
    var form = document.getElementById('chat-form');
    var input = document.getElementById('chat-input');
    var sendBtn = document.getElementById('chat-send');
    var newBtn = document.getElementById('qa-new');
    var clearBtn = document.getElementById('qa-clear');
    var histEl = document.getElementById('aside-history');
    var histCount = document.getElementById('history-count');

    chatBody.innerHTML = emptyHtml(false);

    function later(fn, ms) {
      var t = setTimeout(function () {
        if (!S.alive) return;
        try { fn(); } catch (e) { /* 页面已离开或局部渲染失败，不阻断对话 */ }
      }, ms);
      S.timers.push(t);
      return t;
    }

    function clearTimers() {
      S.timers.forEach(function (t) { clearTimeout(t); });
      S.timers = [];
    }

    function autoGrow() {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight || 38, 110) + 'px';
    }

    function syncSend() {
      sendBtn.disabled = S.busy || !input.value.trim();
      input.setAttribute('aria-busy', S.busy ? 'true' : 'false');
    }

    function scrollBottom() {
      requestAnimationFrame(function () {
        if (!S.alive) return;
        try { chatBody.scrollTop = chatBody.scrollHeight; } catch (e) { /* ignore */ }
      });
    }

    /* 长回答优先停在其开头，方便从标题读起；短回答自然回到底部。 */
    function scrollAnswerTop(node) {
      requestAnimationFrame(function () {
        if (!S.alive || !node) return;
        try {
          var bodyRect = chatBody.getBoundingClientRect();
          var nodeRect = node.getBoundingClientRect();
          var target = chatBody.scrollTop + (nodeRect.top - bodyRect.top) - 14;
          var max = Math.max(0, chatBody.scrollHeight - chatBody.clientHeight);
          chatBody.scrollTop = Math.max(0, Math.min(target, max));
        } catch (e) { /* ignore */ }
      });
    }

    function appendUser(text, ts) {
      var node = htmlToNode('<div class="chat-msg user">' +
        '<div class="msg-avatar human"><img src="' + esc(MY.avatar(MY.state.user)) + '" alt="我的头像"></div>' +
        '<div class="msg-main"><div class="msg-bubble">' + esc(text).replace(/\r?\n/g, '<br>') + '</div>' +
        '<div class="msg-meta"><span>' + esc(MY.timeAgo(ts) || '刚刚') + '</span></div></div>' +
        '</div>');
      chatBody.appendChild(node);
      return node;
    }

    function appendAnswer(data, ts) {
      var mid = 'a' + (S.nextMid++);
      S.answers[mid] = data;
      var node = htmlToNode(answerHtml(data, mid, ts));
      chatBody.appendChild(node);
      return node;
    }

    function appendThinking() {
      var node = htmlToNode('<div class="chat-msg" id="qa-thinking" aria-label="墨韵正在思考">' +
        '<div class="msg-avatar bot" aria-hidden="true">墨</div>' +
        '<div class="msg-main"><div class="msg-bubble thinking"><span>正在翻检图谱与原文</span><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></div></div>' +
        '</div>');
      chatBody.appendChild(node);
      return node;
    }

    function removeNode(node) {
      if (node && node.parentNode) node.parentNode.removeChild(node);
    }

    function appendError(text, message, errId) {
      S.retries[errId] = text;
      var node = htmlToNode('<div class="chat-msg" data-error-id="' + esc(errId) + '">' +
        '<div class="msg-avatar bot" aria-hidden="true">墨</div>' +
        '<div class="msg-main"><div class="msg-error">' + icon('alert-triangle', 16) +
        '<span>回答没有成功送达：' + esc(message || '请稍后重试') + '</span>' +
        '<button type="button" class="btn btn-outline btn-sm" data-retry-id="' + esc(errId) + '">' + icon('rotate-cw', 12) + '重试</button>' +
        '</div></div></div>');
      chatBody.appendChild(node);
      return node;
    }

    function renderHistory(total) {
      var count = typeof total === 'number' ? total : S.history.length;
      histCount.textContent = count ? ('共 ' + count + ' 条') : '暂无记录';
      if (!S.history.length) {
        histEl.innerHTML = '<p style="font-size:12px;color:var(--muted);line-height:1.7;margin:4px 0 2px">还没有对话记录。你的每次提问都会保存在这里，方便回看。</p>';
        return;
      }
      histEl.innerHTML = S.history.map(function (item) {
        return '<button type="button" class="aside-hist-item" data-hist-id="' + esc(String(item.id)) + '" title="点击回看这条问答">' +
          '<span class="q-dot" aria-hidden="true"></span><span>' + esc(item.question || '') + '</span></button>';
      }).join('');
    }

    async function loadHistory() {
      var seq = ++S.histSeq;
      try {
        var res = await MY.api('/api/qa/history?limit=8');
        if (!S.alive || seq !== S.histSeq) return;
        S.history = Array.isArray(res.items) ? res.items : [];
        renderHistory(res.total || S.history.length);
      } catch (err) {
        if (!S.alive || seq !== S.histSeq) return;
        histEl.innerHTML = '<p style="font-size:12px;color:var(--muted);line-height:1.7;margin:4px 0 2px">历史记录暂时加载失败，不影响继续提问。<button type="button" class="msg-action" data-hist-retry style="display:inline-flex;padding:2px 5px">重试</button></p>';
      }
    }

    function focusInput() {
      if (window.innerWidth > 900) {
        try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
      }
    }

    function resetConversation() {
      if (S.busy) { MY.toast('墨韵正在思考，请稍候再开启新对话', 'info'); return; }
      chatBody.innerHTML = emptyHtml(S.expanded);
      chatBody.scrollTop = 0;
      S.answers = {};
      S.retries = {};
      input.value = '';
      autoGrow();
      syncSend();
      focusInput();
    }

    function restoreConversation(item) {
      if (!item) return;
      chatBody.innerHTML = '';
      S.answers = {};
      S.retries = {};
      appendUser(item.question || '', item.created_at);
      appendAnswer(item, item.created_at);
      scrollBottom();
    }

    function ask(text, opts) {
      opts = opts || {};
      text = String(text == null ? '' : text).trim();
      if (!text) { focusInput(); return; }
      if (text.length > MAX_LEN) { MY.toast('问题请控制在 ' + MAX_LEN + ' 字以内', 'error'); return; }
      if (S.busy) { MY.toast('墨韵正在思考，请稍候再问', 'info'); return; }

      if (opts.removeError) {
        var oldError = chatBody.querySelector('[data-error-id="' + opts.removeError + '"]');
        if (oldError) oldError.parentNode.removeChild(oldError);
      }
      if (opts.appendUser !== false) {
        var emptyEl = chatBody.querySelector('.chat-empty');
        if (emptyEl) emptyEl.parentNode.removeChild(emptyEl);
        appendUser(text, nowLocal());
      }

      S.busy = true;
      input.value = '';
      autoGrow();
      syncSend();
      var thinking = appendThinking();
      scrollBottom();

      MY.api('/api/qa', { method: 'POST', body: { question: text } }).then(function (res) {
        if (!S.alive) return;
        removeNode(thinking);
        if (!res || res.ok === false || typeof res.answer !== 'string' || !res.answer.trim()) {
          throw new Error((res && (res.error || res.message)) || '墨韵没有给出有效回答，请稍后再试');
        }
        res.question = res.question || text;
        var answerNode = appendAnswer(res, res.created_at || nowLocal());
        S.busy = false;
        syncSend();
        scrollAnswerTop(answerNode);
        loadHistory();
        focusInput();
      }).catch(function (err) {
        if (!S.alive) return;
        removeNode(thinking);
        S.busy = false;
        syncSend();
        var errId = 'e' + (S.nextMid++);
        appendError(text, MY.safeError(err, '回答失败，请稍后重试'), errId);
        scrollBottom();
      });
    }

    async function clearHistory() {
      if (S.busy) { MY.toast('墨韵正在思考，请稍候再清空记录', 'info'); return; }
      var ok = await MY.confirmDialog({
        title: '清空问答记录？',
        message: '这会清空你在墨韵留下的全部问答记录，也会清空当前屏幕上的对话，且无法恢复。知识图谱与人物资料不会受影响。',
        confirmText: '确认清空',
        cancelText: '再想想',
        danger: true,
        icon: 'trash-2'
      });
      if (!ok || !S.alive) return;
      try {
        await MY.api('/api/qa/history', { method: 'DELETE' });
        if (!S.alive) return;
        S.histSeq++;
        S.history = [];
        renderHistory(0);
        chatBody.innerHTML = emptyHtml(S.expanded);
        chatBody.scrollTop = 0;
        S.answers = {};
        S.retries = {};
        input.value = '';
        autoGrow();
        syncSend();
        focusInput();
        MY.toast('问答记录已清空', 'success');
      } catch (err) {
        if (S.alive) MY.toast(MY.safeError(err, '清空失败，请稍后重试'), 'error');
      }
    }

    rootEl.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || !target.closest) return;

      var toggle = target.closest('[data-prompts-toggle]');
      if (toggle) {
        S.expanded = !S.expanded;
        var grid = document.getElementById('prompt-grid');
        if (grid) {
          grid.outerHTML = promptGridHtml(S.expanded);
          var newToggle = document.getElementById('prompt-toggle');
          if (newToggle) { try { newToggle.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
        }
        return;
      }

      var histRetry = target.closest('[data-hist-retry]');
      if (histRetry) { loadHistory(); return; }

      var askBtn = target.closest('[data-ask]');
      if (askBtn) {
        ask(askBtn.getAttribute('data-ask'));
        return;
      }

      var copyBtn = target.closest('[data-copy-answer]');
      if (copyBtn) {
        var mid = copyBtn.getAttribute('data-copy-answer');
        var data = S.answers[mid];
        if (!data) return;
        copyText(String(data.answer || '')).then(function () {
          if (!S.alive || !copyBtn.isConnected) return;
          copyBtn.classList.add('done');
          copyBtn.innerHTML = icon('check', 13) + '<span>已复制</span>';
          later(function () {
            if (!copyBtn.isConnected) return;
            copyBtn.classList.remove('done');
            copyBtn.innerHTML = icon('copy', 13) + '<span>复制回答</span>';
          }, 1800);
          MY.toast('回答已复制到剪贴板', 'success');
        }).catch(function () {
          if (S.alive) MY.toast('复制失败，请手动选择文字复制', 'error');
        });
        return;
      }

      var retryBtn = target.closest('[data-retry-id]');
      if (retryBtn) {
        var errId = retryBtn.getAttribute('data-retry-id');
        var text = S.retries[errId];
        if (text) ask(text, { appendUser: false, removeError: errId });
        return;
      }

      var histBtn = target.closest('[data-hist-id]');
      if (histBtn) {
        if (S.busy) { MY.toast('墨韵正在思考，请稍候再回看记录', 'info'); return; }
        var hid = histBtn.getAttribute('data-hist-id');
        var item = null;
        for (var i = 0; i < S.history.length; i++) {
          if (String(S.history[i].id) === String(hid)) { item = S.history[i]; break; }
        }
        if (item) restoreConversation(item);
      }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (S.busy) return;
      ask(input.value);
    });

    input.addEventListener('input', function () {
      autoGrow();
      syncSend();
    });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        if (!S.busy) ask(input.value);
      }
    });

    newBtn.addEventListener('click', resetConversation);
    clearBtn.addEventListener('click', clearHistory);

    MY.onCleanup(function () {
      S.alive = false;
      clearTimers();
    });

    syncSend();
    if (initialQ) {
      try { history.replaceState(null, '', '#/qa'); } catch (e) { /* ignore */ }
      ask(initialQ);
    } else {
      later(focusInput, 120);
    }
    loadHistory();
  };
})();
