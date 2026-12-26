/* ==========================================================================
   墨韵 · 个人中心 / 后台管理
   ========================================================================== */
(function () {
  'use strict';
  const MY = window.MY;
  const { api, esc, attr, icon, toast, md, openModal, closeModal, confirmDialog, btnLoading, state, shell } = MY;
  const $ = MY.$, $$ = MY.$$;

  const FALLBACK_REGIONS = ['北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '上海', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '重庆', '四川', '贵州', '云南', '西藏', '陕西', '甘肃', '青海', '宁夏', '新疆', '香港', '澳门', '台湾', '海外'];
  const FALLBACK_JOBS = ['学生', '教师', '公务员', '医生', 'IT工程师', '艺术家', '自由职业', '企业职员', '研究人员', '其他'];
  const A = MY._account = MY._account || { profileOptions: null, admin: null, adminOptions: null, adminData: {}, adminCounts: null };

  function roleLabel(role) { return role === 'admin' ? '管理员' : '普通读者'; }
  function genderLabel(g) { return g === 'M' ? '男' : g === 'F' ? '女' : '保密'; }
  function sourceLabel(s) {
    return { local: '本地知识库', deepseek: 'DeepSeek 增强', graph: '知识图谱', llm: '大模型增强', fallback: '知识库导览' }[s] || '知识库';
  }
  function showFormError(sel, msg) {
    const box = typeof sel === 'string' ? $(sel) : sel;
    if (!box) return;
    if (!msg) { box.classList.add('hidden'); return; }
    const span = box.querySelector('span');
    if (span) span.textContent = msg; else box.textContent = msg;
    box.classList.remove('hidden');
  }
  function setImageSrc(sel, src) {
    const img = typeof sel === 'string' ? $(sel) : sel;
    if (img) img.src = src || MY.AVATAR_FALLBACK;
  }
  function selectedAttr(a, b) { return String(a) === String(b) ? ' selected' : ''; }

  /* ======================================================================
     个人中心
     ====================================================================== */
  function profileSideHtml(u) {
    const role = roleLabel(u.role);
    const quote = (u.bio || '读一本好书，便多活一次人生。').slice(0, 80);
    return '<aside class="card profile-card">' +
      '<div class="profile-avatar-wrap"><img src="' + attr(MY.avatar(u)) + '" alt="' + attr(u.nickname || '读者') + ' 的头像"></div>' +
      '<div class="profile-nickname">' + esc(u.nickname || '读者') + '</div>' +
      '<div class="profile-username">@' + esc(u.username || '') + '</div>' +
      '<div class="profile-role"><span class="badge badge-red">' + icon('shield', 11) + role + '</span><span class="badge badge-jade">已启用</span></div>' +
      '<div class="profile-quote">「' + esc(quote) + '」</div>' +
      '<div class="profile-meta">' +
      '<div class="profile-meta-row"><span class="pm-ico">' + icon('mail', 13) + '</span>邮箱<b>' + esc(u.email || '未填写') + '</b></div>' +
      '<div class="profile-meta-row"><span class="pm-ico">' + icon('map-pin', 13) + '</span>所在地<b>' + esc(u.region || '未填写') + '</b></div>' +
      '<div class="profile-meta-row"><span class="pm-ico">' + icon('calendar', 13) + '</span>加入墨韵<b>' + esc(MY.fmtDate(u.created_at)) + '</b></div>' +
      '<div class="profile-meta-row"><span class="pm-ico">' + icon('clock', 13) + '</span>上次登录<b>' + esc(MY.fmtDateTime(u.last_login_at || u.created_at)) + '</b></div>' +
      '</div></aside>';
  }
  function profileTabsHtml(tab) {
    const tabs = [
      { key: 'profile', label: '基本资料', icon: 'user' },
      { key: 'history', label: '问答记录', icon: 'history' },
      { key: 'security', label: '修改密码', icon: 'lock' }
    ];
    return '<div class="profile-tabs" role="tablist">' + tabs.map(t => '<a class="profile-tab' + (tab === t.key ? ' active' : '') + '" role="tab" aria-selected="' + (tab === t.key ? 'true' : 'false') + '" href="#/profile?tab=' + t.key + '">' + icon(t.icon, 15) + t.label + '</a>').join('') + '</div>';
  }
  function profileBasicHtml(u, opts) {
    const regionList = (opts && opts.regions && opts.regions.length ? opts.regions : FALLBACK_REGIONS).slice();
    const jobList = (opts && opts.jobs && opts.jobs.length ? opts.jobs : FALLBACK_JOBS).slice();
    if (u.region && regionList.indexOf(u.region) < 0) regionList.push(u.region);
    if (u.job && jobList.indexOf(u.job) < 0) jobList.push(u.job);
    const gender = u.gender || 'U';
    return '<div class="profile-body">' +
      '<div class="profile-avatar-editor">' +
      '<div class="profile-avatar-preview"><img id="avatar-preview" src="' + attr(MY.avatar(u)) + '" alt="头像预览"></div>' +
      '<div class="profile-avatar-actions">' +
      '<label class="btn btn-outline btn-sm" for="avatar-file" style="cursor:pointer">' + icon('upload', 14) + '选择头像</label>' +
      '<input class="avatar-upload-input" type="file" id="avatar-file" accept="image/jpeg,image/png,image/gif,image/webp">' +
      '<button type="button" class="btn btn-ghost btn-sm" id="avatar-reset" title="恢复为已保存的头像">' + icon('rotate-ccw', 14) + '恢复原头像</button>' +
      '<div class="avatar-hint">支持 JPG / PNG / GIF / WebP，原图不超过 800KB；会自动裁切为 256×256 方形头像，保存资料后生效。</div>' +
      '</div></div>' +
      '<form id="profile-form" novalidate>' +
      '<div class="form-grid">' +
      '<div class="field"><label for="pf-nickname">昵称 <span class="req">*</span></label><input class="input" id="pf-nickname" name="nickname" maxlength="20" value="' + attr(u.nickname || '') + '" placeholder="你希望被怎样称呼？" autocomplete="nickname" required></div>' +
      '<div class="field"><label for="pf-realname">姓名</label><input class="input" id="pf-realname" name="realname" maxlength="20" value="' + attr(u.realname || '') + '" placeholder="真实姓名（选填）" autocomplete="name"></div>' +
      '<div class="field"><label for="pf-email">电子邮箱</label><input class="input" id="pf-email" name="email" type="email" maxlength="80" value="' + attr(u.email || '') + '" placeholder="name@example.com" autocomplete="email"></div>' +
      '<div class="field"><label for="pf-phone">手机号</label><input class="input" id="pf-phone" name="phone" maxlength="20" value="' + attr(u.phone || '') + '" placeholder="用于演示联系，选填" autocomplete="tel"></div>' +
      '<div class="field"><label for="pf-age">年龄</label><input class="input" id="pf-age" name="age" type="number" min="1" max="120" step="1" value="' + attr(u.age === null || u.age === undefined ? '' : u.age) + '" placeholder="选填，1–120"></div>' +
      '<div class="field"><label>性别</label><div class="radio-row" role="radiogroup" aria-label="性别">' +
      '<label class="check-item"><input type="radio" name="gender" value="M"' + (gender === 'M' ? ' checked' : '') + '><span>男</span></label>' +
      '<label class="check-item"><input type="radio" name="gender" value="F"' + (gender === 'F' ? ' checked' : '') + '><span>女</span></label>' +
      '<label class="check-item"><input type="radio" name="gender" value="U"' + (gender === 'U' ? ' checked' : '') + '><span>保密</span></label>' +
      '</div></div>' +
      '<div class="field"><label for="pf-region">所在地</label><select class="select" id="pf-region" name="region"><option value="">请选择所在地</option>' + regionList.map(r => '<option value="' + attr(r) + '"' + selectedAttr(r, u.region || '') + '>' + esc(r) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="pf-job">职业</label><select class="select" id="pf-job" name="job"><option value="">请选择职业</option>' + jobList.map(j => '<option value="' + attr(j) + '"' + selectedAttr(j, u.job || '') + '>' + esc(j) + '</option>').join('') + '</select></div>' +
      '<div class="field full"><label for="pf-bio">个人签名</label><input class="input" id="pf-bio" name="bio" maxlength="120" value="' + attr(u.bio || '') + '" placeholder="写一句属于你的读书笺注（选填，最多 120 字）"></div>' +
      '</div>' +
      '<div class="form-error hidden" id="profile-error" role="alert" style="margin-top:14px">' + icon('alert-triangle', 15) + '<span></span></div>' +
      '<div class="profile-note"><span class="n-ico">' + icon('info', 16) + '</span><span>修改资料后请点击「保存资料」，信息才会写入系统并同步到页面顶部。你的资料只保存在本机。</span></div>' +
      '<div class="profile-actions"><button type="submit" class="btn btn-primary" id="profile-save">' + icon('save', 15) + '保存资料</button><button type="button" class="btn btn-outline" id="profile-reset">' + icon('rotate-ccw', 15) + '重置</button></div>' +
      '</form></div>';
  }
  function bindProfileBasic(u) {
    let pendingAvatar = u.avatar || null;
    let avatarChanged = false;
    const fileInput = $('#avatar-file');
    const preview = $('#avatar-preview');
    const errorBox = $('#profile-error');
    function resetError() { showFormError(errorBox, ''); }
    function showError(msg) { showFormError(errorBox, msg); if (errorBox && errorBox.scrollIntoView) { try { errorBox.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } } }
    if (fileInput) {
      fileInput.addEventListener('change', async function () {
        resetError();
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        if (['image/jpeg', 'image/png', 'image/gif', 'image/webp'].indexOf(file.type) < 0) {
          fileInput.value = '';
          showError('仅支持 JPG、PNG、GIF 或 WebP 格式的图片');
          return;
        }
        if (file.size > 800 * 1024) {
          fileInput.value = '';
          showError('原图不能超过 800KB，请压缩图片后再选择');
          return;
        }
        try {
          const dataUrl = await readFileAsDataURL(file);
          const compressed = await cropAvatar(dataUrl, 256);
          pendingAvatar = compressed;
          avatarChanged = true;
          setImageSrc(preview, compressed);
          toast('头像已就绪，点击「保存资料」后生效', 'info');
        } catch (err) {
          fileInput.value = '';
          showError('图片读取失败，请更换一张图片后重试');
        }
      });
    }
    const resetAvatarBtn = $('#avatar-reset');
    if (resetAvatarBtn) resetAvatarBtn.addEventListener('click', function () {
      pendingAvatar = u.avatar || null; avatarChanged = false;
      if (fileInput) fileInput.value = '';
      setImageSrc(preview, pendingAvatar);
      resetError();
    });
    const resetBtn = $('#profile-reset');
    if (resetBtn) resetBtn.addEventListener('click', function () { MY.reload(); });
    const form = $('#profile-form');
    if (!form) return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      resetError();
      const get = name => { const el = form.querySelector('[name="' + name + '"]'); return el ? String(el.value || '').trim() : ''; };
      const nickname = get('nickname');
      const realname = get('realname');
      const email = get('email');
      const phone = get('phone');
      const ageRaw = get('age');
      const region = get('region');
      const job = get('job');
      const bio = get('bio');
      const genderEl = form.querySelector('input[name="gender"]:checked');
      const gender = genderEl ? genderEl.value : 'U';
      if (!nickname) return showError('请填写昵称');
      if (nickname.length > 20) return showError('昵称不能超过 20 个字符');
      if (realname.length > 20) return showError('姓名不能超过 20 个字符');
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError('电子邮箱格式不正确，请检查后重试');
      if (phone && !/^[0-9+\-\s()]{5,20}$/.test(phone)) return showError('手机号格式不正确，请填写 5–20 位数字或 + - ( ) 空格');
      if (ageRaw !== '') { const ageNum = Number(ageRaw); if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) return showError('年龄需为 1–120 之间的整数'); }
      if (bio.length > 120) return showError('个人签名不能超过 120 个字符');
      const body = { nickname: nickname, realname: realname, email: email, phone: phone, age: ageRaw === '' ? '' : Number(ageRaw), gender: gender, region: region, job: job, bio: bio };
      if (avatarChanged) body.avatar = pendingAvatar || '';
      const btn = $('#profile-save');
      btnLoading(btn, true, '保存中…');
      try {
        const r = await api('/api/auth/profile', { method: 'PUT', body: body });
        if (r.user) state.user = r.user;
        toast(r.message || '个人资料已保存', 'success');
        await MY.reload();
      } catch (err) {
        btnLoading(btn, false);
        showError(MY.safeError(err, '保存失败，请稍后重试'));
      }
    });
  }
  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('read error'));
      reader.readAsDataURL(file);
    });
  }
  function cropAvatar(dataUrl, size) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = function () {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = size; canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#f3ece0';
          ctx.fillRect(0, 0, size, size);
          const side = Math.min(img.width, img.height);
          const sx = Math.max(0, (img.width - side) / 2);
          const sy = Math.max(0, (img.height - side) / 2);
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        } catch (e) { reject(e); }
      };
      img.onerror = function () { reject(new Error('image decode error')); };
      img.src = dataUrl;
    });
  }
  function profileSecurityHtml() {
    return '<div class="profile-body">' +
      '<form id="password-form" class="password-form" novalidate>' +
      '<div class="form-error hidden" id="password-error" role="alert">' + icon('alert-triangle', 15) + '<span></span></div>' +
      '<div class="field"><label for="pw-old">当前密码 <span class="req">*</span></label><div class="input-wrap"><span class="in-ico">' + icon('lock', 16) + '</span><input class="input" id="pw-old" name="old_password" type="password" autocomplete="current-password" placeholder="请输入当前登录密码" required></div></div>' +
      '<div class="field"><label for="pw-new">新密码 <span class="req">*</span></label><div class="input-wrap"><span class="in-ico">' + icon('key', 16) + '</span><input class="input" id="pw-new" name="new_password" type="password" autocomplete="new-password" placeholder="6–32 位新密码" required></div></div>' +
      '<div class="field"><label for="pw-confirm">确认新密码 <span class="req">*</span></label><div class="input-wrap"><span class="in-ico">' + icon('shield', 16) + '</span><input class="input" id="pw-confirm" name="confirm_password" type="password" autocomplete="new-password" placeholder="请再次输入新密码" required></div></div>' +
      '<div class="password-tip">' + icon('info', 14) + ' 修改成功后，你在其他设备上的登录会话将自动失效，当前设备保持登录。请勿使用过于简单的密码。</div>' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button type="submit" class="btn btn-primary" id="password-save">' + icon('save', 15) + '更新密码</button><button type="reset" class="btn btn-outline">清空重填</button></div>' +
      '</form></div>';
  }
  function bindPasswordForm() {
    const form = $('#password-form');
    if (!form) return;
    const errorBox = $('#password-error');
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      showFormError(errorBox, '');
      const oldPw = String(form.old_password.value || '');
      const newPw = String(form.new_password.value || '');
      const confirmPw = String(form.confirm_password.value || '');
      const fail = msg => { showFormError(errorBox, msg); };
      if (!oldPw) return fail('请输入当前密码');
      if (newPw.length < 6 || newPw.length > 32) return fail('新密码长度需为 6–32 位');
      if (newPw === oldPw) return fail('新密码不能与当前密码相同');
      if (newPw !== confirmPw) return fail('两次输入的新密码不一致，请重新确认');
      const btn = $('#password-save');
      btnLoading(btn, true, '更新中…');
      try {
        const r = await api('/api/auth/password', { method: 'PUT', body: { old_password: oldPw, new_password: newPw } });
        toast(r.message || '密码已修改', 'success');
        form.reset();
        showFormError(errorBox, '');
      } catch (err) {
        showFormError(errorBox, MY.safeError(err, '密码修改失败，请稍后重试'));
      } finally {
        btnLoading(btn, false);
      }
    });
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fall through */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }
  MY.copyText = copyText;

  async function loadHistory() {
    const panel = $('#history-panel');
    if (!panel) return;
    panel.innerHTML = '<div class="loading-box"><div class="loading-ring"></div><span>正在翻阅你的问答手记…</span></div>';
    let d;
    try {
      d = await api('/api/qa/history?limit=200');
    } catch (err) {
      if (err && err.status === 401) return;
      panel.innerHTML = '<div class="empty-state"><div class="empty-ico">' + icon('alert-triangle', 23) + '</div><strong>问答记录暂时没有打开</strong><p>' + esc(MY.safeError(err, '加载失败')) + '</p><div style="margin-top:14px"><button type="button" class="btn btn-outline" id="history-retry">' + icon('rotate-cw', 14) + '重新加载</button></div></div>';
      const rb = $('#history-retry'); if (rb) rb.addEventListener('click', loadHistory);
      return;
    }
    if (!document.getElementById('history-panel')) return;
    const items = (d && d.items) || [];
    const total = d && typeof d.total === 'number' ? d.total : items.length;
    if (!items.length) {
      panel.innerHTML = '<div class="empty-state"><div class="empty-ico">' + icon('message-square', 24) + '</div><strong>还没有问答手记</strong><p>去问一问贾宝玉的父亲，或请墨韵为你导读一部名著吧。</p><div style="margin-top:16px"><a class="btn btn-primary" href="#/qa">' + icon('sparkles', 15) + '开始第一次问答</a></div></div>';
      return;
    }
    const moreNote = total > items.length ? '（显示最近 ' + items.length + ' 条）' : '';
    panel.innerHTML = '<div class="history-toolbar"><p>共 <b style="color:var(--ink-2)">' + total + '</b> 条问答手记' + moreNote + ' · 点击问题可展开完整答案</p><button type="button" class="btn btn-outline btn-sm" id="history-clear">' + icon('trash-2', 14) + '清空全部</button></div>' +
      '<div class="history-list">' + items.map(it => {
        const id = Number(it.id);
        return '<div class="history-item" data-hid="' + id + '">' +
          '<div class="history-q" role="button" tabindex="0" aria-expanded="false">' +
          '<span class="hq-mark">问</span><span class="hq-text">' + esc(it.question || '') + '</span>' +
          '<span class="hq-time">' + esc(MY.fmtDateTime(it.created_at)) + '</span><span class="hq-chev">' + icon('chevron-down', 15) + '</span></div>' +
          '<div class="history-a"><div class="md">' + md(it.answer || '') + '</div>' +
          '<div class="history-a-foot"><span class="badge badge-outline">' + esc(sourceLabel(it.source)) + '</span>' +
          '<button type="button" class="btn btn-soft btn-sm" data-hist-ask="' + id + '">' + icon('message-circle', 13) + '继续追问</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-hist-copy="' + id + '">' + icon('copy', 13) + '复制答案</button>' +
          '<button type="button" class="btn btn-ghost btn-sm danger-text" data-hist-del="' + id + '">' + icon('trash-2', 13) + '删除</button></div></div></div>';
      }).join('') + '</div>';
    const byId = {};
    items.forEach(it => { byId[Number(it.id)] = it; });
    function toggleItem(elm) {
      if (!elm) return;
      const item = elm.closest('.history-item');
      if (!item) return;
      const open = item.classList.toggle('open');
      const q = item.querySelector('.history-q');
      if (q) q.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    $$('.history-q', panel).forEach(q => {
      q.addEventListener('click', () => toggleItem(q));
      q.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleItem(q); } });
    });
    const clearBtn = $('#history-clear');
    if (clearBtn) clearBtn.addEventListener('click', async function () {
      const ok = await confirmDialog({ title: '清空全部问答手记', message: '将永久删除你的全部 ' + total + ' 条问答记录，删除后无法恢复。', confirmText: '确认清空', danger: true, icon: 'trash-2' });
      if (!ok) return;
      btnLoading(clearBtn, true, '清空中…');
      try {
        await api('/api/qa/history', { method: 'DELETE' });
        toast('问答手记已清空', 'success');
        await loadHistory();
      } catch (err) { btnLoading(clearBtn, false); toast(MY.safeError(err, '清空失败'), 'error'); }
    });
    $$('[data-hist-ask]', panel).forEach(btn => btn.addEventListener('click', function () {
      const it = byId[Number(btn.getAttribute('data-hist-ask'))];
      if (it) MY.navigate('/qa', { q: it.question || '' });
    }));
    $$('[data-hist-copy]', panel).forEach(btn => btn.addEventListener('click', async function () {
      const it = byId[Number(btn.getAttribute('data-hist-copy'))];
      if (!it) return;
      const ok = await copyText(it.answer || '');
      toast(ok ? '答案已复制到剪贴板' : '复制失败，请手动选择文字复制', ok ? 'success' : 'error');
    }));
    $$('[data-hist-del]', panel).forEach(btn => btn.addEventListener('click', async function () {
      const id = Number(btn.getAttribute('data-hist-del'));
      const it = byId[id];
      if (!it) return;
      const ok = await confirmDialog({ title: '删除这条问答手记', message: '确定删除「' + (it.question || '').slice(0, 36) + (it.question && it.question.length > 36 ? '…' : '') + '」吗？删除后无法恢复。', confirmText: '删除', danger: true, icon: 'trash-2' });
      if (!ok) return;
      try {
        await api('/api/qa/history/' + id, { method: 'DELETE' });
        toast('已删除这条问答手记', 'success');
        await loadHistory();
      } catch (err) { toast(MY.safeError(err, '删除失败'), 'error'); }
    }));
  }

  async function loadProfileOptions() {
    if (A.profileOptions) return A.profileOptions;
    try {
      const d = await api('/api/meta/options');
      A.profileOptions = { regions: d.regions || FALLBACK_REGIONS, jobs: d.jobs || FALLBACK_JOBS };
    } catch (err) {
      A.profileOptions = { regions: FALLBACK_REGIONS, jobs: FALLBACK_JOBS };
    }
    return A.profileOptions;
  }

  MY.views.profile = async function (query) {
    const tab = ['profile', 'history', 'security'].indexOf(query.tab) >= 0 ? query.tab : 'profile';
    const u = state.user;
    const opts = await loadProfileOptions();
    document.title = '个人中心 · 墨韵';
    const head = '<div class="page-head"><div><div class="eyebrow">' + icon('user', 12) + ' PERSONAL · 我的书案</div><h1 class="page-title">我的书案</h1><p class="page-sub">在这里安放你的读书资料、问答手记，以及一点关于经典的私人印记。</p></div></div>';
    let body = '';
    if (tab === 'profile') body = profileBasicHtml(u, opts);
    else if (tab === 'security') body = profileSecurityHtml();
    else body = '<div class="profile-body" id="history-panel"><div class="loading-box"><div class="loading-ring"></div><span>正在翻阅你的问答手记…</span></div></div>';
    shell('profile', head + '<div class="profile-grid">' + profileSideHtml(u) + '<div class="profile-main">' + profileTabsHtml(tab) + body + '</div></div>', { pageClass: 'profile-page' });
    if (tab === 'profile') bindProfileBasic(u);
    else if (tab === 'security') bindPasswordForm();
    else await loadHistory();
  };

  /* ======================================================================
     后台管理 · 状态与公共工具
     ====================================================================== */
  function adminState() {
    if (!A.admin) {
      A.admin = {
        nodes: { page: 1, pageSize: 10, search: '', book: '' },
        relations: { page: 1, pageSize: 10, search: '', book: '' },
        users: { page: 1, pageSize: 10, search: '' }
      };
    }
    return A.admin;
  }
  function updateTabCounts() {
    const c = A.adminCounts || {};
    ['nodes', 'relations', 'users'].forEach(k => {
      const el = document.getElementById('tab-count-' + k);
      if (el) el.textContent = c[k] === undefined || c[k] === null ? '…' : String(c[k]);
    });
  }
  async function refreshAdminCounts() {
    try {
      const [n, r, u] = await Promise.all([
        api('/api/admin/nodes?page=1&page_size=1'),
        api('/api/admin/relations?page=1&page_size=1'),
        api('/api/admin/users?page=1&page_size=1')
      ]);
      A.adminCounts = { nodes: n.total, relations: r.total, users: u.summary ? u.summary.total : u.total };
      updateTabCounts();
    } catch (e) { /* 计数刷新失败不影响主流程 */ }
  }
  function bookSelectHtml(name, selected, includeAll, extraClass) {
    let html = '<select class="' + (extraClass || 'select') + '" ' + (name ? 'name="' + name + '"' : '') + ' aria-label="筛选作品">';
    if (includeAll) html += '<option value="">全部作品</option>';
    MY.BOOK_KEYS.forEach(k => { const b = MY.BOOKS[k]; html += '<option value="' + k + '"' + selectedAttr(k, selected || '') + '>' + esc(b.name) + '</option>'; });
    return html + '</select>';
  }
  function pageNumbers(current, pages) {
    const out = [];
    if (pages <= 7) { for (let i = 1; i <= pages; i++) out.push(i); return out; }
    out.push(1);
    const left = Math.max(2, current - 1), right = Math.min(pages - 1, current + 1);
    if (left > 2) out.push('…');
    for (let i = left; i <= right; i++) out.push(i);
    if (right < pages - 1) out.push('…');
    out.push(pages);
    return out;
  }
  function tableFooterHtml(data) {
    const total = data.total || 0;
    const page = Math.max(1, data.page || 1);
    const size = data.page_size || 10;
    const pages = Math.max(1, Math.ceil(total / size));
    const from = total ? (page - 1) * size + 1 : 0;
    const to = Math.min(total, page * size);
    let nav = '<button type="button" class="page-btn" data-page="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + ' aria-label="上一页">' + icon('chevron-left', 15) + '</button>';
    pageNumbers(page, pages).forEach(n => {
      if (n === '…') nav += '<span class="page-btn ellipsis">…</span>';
      else nav += '<button type="button" class="page-btn' + (n === page ? ' active' : '') + '" data-page="' + n + '"' + (n === page ? ' aria-current="page"' : '') + '>' + n + '</button>';
    });
    nav += '<button type="button" class="page-btn" data-page="' + (page + 1) + '"' + (page >= pages ? ' disabled' : '') + ' aria-label="下一页">' + icon('chevron-right', 15) + '</button>';
    let sizeOpts = [10, 20, 50].map(n => '<option value="' + n + '"' + (n === size ? ' selected' : '') + '>' + n + '</option>').join('');
    if ([10, 20, 50].indexOf(size) < 0) sizeOpts += '<option value="' + size + '" selected>' + size + '</option>';
    return '<div class="table-footer"><div class="tf-info">第 ' + from + '–' + to + ' 条，共 ' + total + ' 条</div><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><label style="font-size:11.5px;color:var(--muted);display:inline-flex;align-items:center;gap:5px">每页 <select class="page-size-select" data-page-size aria-label="每页显示条数">' + sizeOpts + '</select> 条</label><div class="pagination">' + nav + '</div></div></div>';
  }

  function nodesToolbarHtml(data, st) {
    return '<form class="admin-toolbar" data-admin-search role="search">' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="node-add">' + icon('plus', 15) + '新增人物</button>' +
      '<div class="search-box"><span class="s-ico">' + icon('search', 15) + '</span><input class="input" type="search" name="search" placeholder="搜索人物名称、类别或简介…" value="' + attr(st.search) + '" autocomplete="off" aria-label="搜索人物"></div>' +
      bookSelectHtml('', st.book, true, 'select') +
      '<button type="submit" class="btn btn-outline btn-sm">' + icon('search', 13) + '检索</button>' +
      '<span class="tb-count">筛选结果 <b>' + data.total + '</b> 条</span>' +
      '</form>';
  }
  function nodesTableHtml(data) {
    const items = data.items || [];
    let rows = '';
    if (!items.length) {
      rows = '<tr><td colspan="6"><div class="empty-state"><div class="empty-ico">' + icon('search', 22) + '</div><strong>没有找到匹配的人物</strong><p>试试更换关键词或作品筛选；也可以新增一位人物。</p></div></td></tr>';
    } else {
      rows = items.map(n => {
        const meta = MY.bookMeta(n.book_key);
        const name = n.name || '';
        return '<tr data-node-id="' + n.id + '">' +
          '<td class="id-cell">#' + n.id + '</td>' +
          '<td><div class="cell-person"><span class="mini-seal" style="background:' + meta.accent + '">' + esc(name.slice(0, 1)) + '</span><div><strong>' + esc(name) + '</strong><span>' + esc(n.book_name || meta.name) + '</span></div></div></td>' +
          '<td><span class="badge" style="background:' + meta.soft + ';color:' + meta.accent + '">' + esc(n.category || '其他') + '</span></td>' +
          '<td><span class="badge badge-ink">' + (n.degree === undefined || n.degree === null ? '—' : n.degree + ' 条') + '</span></td>' +
          '<td><div class="cell-desc" title="' + attr(n.summary || '暂无简介') + '">' + esc(n.summary || '—') + '</div></td>' +
          '<td><div class="action-btns"><button type="button" class="btn-icon bordered" title="编辑人物" aria-label="编辑人物 ' + attr(name) + '" data-action="node-edit" data-id="' + n.id + '">' + icon('edit-3', 15) + '</button><button type="button" class="btn-icon bordered danger" title="删除人物" aria-label="删除人物 ' + attr(name) + '" data-action="node-delete" data-id="' + n.id + '">' + icon('trash-2', 15) + '</button></div></td>' +
          '</tr>';
      }).join('');
    }
    return '<div class="table-card"><div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>人物</th><th>类别</th><th>关系数</th><th>人物简介</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>' + tableFooterHtml(data) + '</div>';
  }
  function relationsToolbarHtml(data, st) {
    return '<form class="admin-toolbar" data-admin-search role="search">' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="relation-add">' + icon('plus', 15) + '新增关系</button>' +
      '<div class="search-box"><span class="s-ico">' + icon('search', 15) + '</span><input class="input" type="search" name="search" placeholder="搜索人物名称或关系名…" value="' + attr(st.search) + '" autocomplete="off" aria-label="搜索关系"></div>' +
      bookSelectHtml('', st.book, true, 'select') +
      '<button type="submit" class="btn btn-outline btn-sm">' + icon('search', 13) + '检索</button>' +
      '<span class="tb-count">筛选结果 <b>' + data.total + '</b> 条</span>' +
      '</form>';
  }
  function relationsTableHtml(data) {
    const items = data.items || [];
    let rows = '';
    if (!items.length) {
      rows = '<tr><td colspan="6"><div class="empty-state"><div class="empty-ico">' + icon('link-2', 22) + '</div><strong>没有找到匹配的关系</strong><p>试试更换关键词或作品筛选；也可以为两位人物建立一条新关系。</p></div></td></tr>';
    } else {
      rows = items.map(r => {
        const meta = MY.bookMeta(r.book_key);
        return '<tr data-rel-id="' + r.id + '">' +
          '<td class="id-cell">#' + r.id + '</td>' +
          '<td><button type="button" class="rel-node-btn" data-action="rel-node-jump" data-name="' + attr(r.source_name || '') + '" title="在知识图谱中查看「' + attr(r.source_name || '') + '」">' + esc(r.source_name || '—') + '</button></td>' +
          '<td><span class="rel-badge">' + esc(r.relation || '') + '</span></td>' +
          '<td><button type="button" class="rel-node-btn" data-action="rel-node-jump" data-name="' + attr(r.target_name || '') + '" title="在知识图谱中查看「' + attr(r.target_name || '') + '」">' + esc(r.target_name || '—') + '</button></td>' +
          '<td><span class="badge" style="background:' + meta.soft + ';color:' + meta.accent + '">' + esc(r.book_name || meta.name) + '</span></td>' +
          '<td><div class="action-btns"><button type="button" class="btn-icon bordered" title="编辑关系" aria-label="编辑关系" data-action="relation-edit" data-id="' + r.id + '">' + icon('edit-3', 15) + '</button><button type="button" class="btn-icon bordered danger" title="删除关系" aria-label="删除关系" data-action="relation-delete" data-id="' + r.id + '">' + icon('trash-2', 15) + '</button></div></td>' +
          '</tr>';
      }).join('');
    }
    return '<div class="table-card"><div class="table-wrap"><table class="data-table" style="min-width:860px"><thead><tr><th>ID</th><th>节点一（主体）</th><th>关系</th><th>节点二（对象）</th><th>作品</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>' + tableFooterHtml(data) + '</div>';
  }
  function usersSummaryHtml(summary) {
    const s = summary || { total: 0, admins: 0, active: 0, disabled: 0 };
    return '<div class="summary-chips">' +
      '<span class="summary-chip"><span class="ch-ico">' + icon('users', 15) + '</span>全部用户 <b>' + s.total + '</b></span>' +
      '<span class="summary-chip"><span class="ch-ico">' + icon('shield', 15) + '</span>管理员 <b>' + s.admins + '</b></span>' +
      '<span class="summary-chip"><span class="ch-ico">' + icon('check-circle', 15) + '</span>已启用 <b>' + s.active + '</b></span>' +
      '<span class="summary-chip"><span class="ch-ico">' + icon('x-circle', 15) + '</span>已停用 <b>' + s.disabled + '</b></span>' +
      '</div>';
  }
  function usersToolbarHtml(data, st) {
    return '<form class="admin-toolbar" data-admin-search role="search">' +
      '<div class="search-box"><span class="s-ico">' + icon('search', 15) + '</span><input class="input" type="search" name="search" placeholder="搜索用户名、昵称、姓名、地区或职业…" value="' + attr(st.search) + '" autocomplete="off" aria-label="搜索用户"></div>' +
      '<button type="submit" class="btn btn-outline btn-sm">' + icon('search', 13) + '检索</button>' +
      '<span class="tb-count">筛选结果 <b>' + data.total + '</b> 人</span>' +
      '</form>';
  }
  function usersTableHtml(data) {
    const items = data.items || [];
    const me = state.user || {};
    let rows = '';
    if (!items.length) {
      rows = '<tr><td colspan="6"><div class="empty-state"><div class="empty-ico">' + icon('users', 22) + '</div><strong>没有找到匹配的读者</strong><p>试试更换搜索关键词。</p></div></td></tr>';
    } else {
      rows = items.map(u => {
        const isSelf = Number(u.id) === Number(me.id);
        const active = Number(u.status) === 1;
        const statusBadge = active ? '<span class="badge badge-jade">已启用</span>' : '<span class="badge badge-red">已停用</span>';
        const contact = '<div style="line-height:1.65"><div>' + esc(u.email || '—') + '</div><div style="font-size:11px;color:var(--muted)">' + esc(u.phone || '未填写手机') + '</div></div>';
        const roleSel = '<select class="role-select" data-user-role aria-label="角色"' + (isSelf ? ' disabled title="不能调整当前登录账号的角色"' : '') + '><option value="user"' + (u.role === 'user' ? ' selected' : '') + '>普通读者</option><option value="admin"' + (u.role === 'admin' ? ' selected' : '') + '>管理员</option></select>';
        const toggleBtn = isSelf
          ? '<span class="badge badge-outline" title="当前登录账号不能被停用">当前账号</span>'
          : '<button type="button" class="btn btn-sm ' + (active ? 'btn-ghost danger-text' : 'btn-soft') + '" data-user-toggle="' + u.id + '">' + icon(active ? 'x-circle' : 'check-circle', 13) + (active ? '停用' : '启用') + '</button>';
        return '<tr data-user-id="' + u.id + '">' +
          '<td><div class="cell-person"><img class="user-cell-avatar" src="' + attr(MY.avatar(u)) + '" alt=""><div class="user-main"><strong>' + esc(u.nickname || '—') + (isSelf ? ' <span class="badge badge-red" style="font-size:9px;padding:0 5px;vertical-align:1px">我</span>' : '') + '</strong><span>@' + esc(u.username || '') + '</span></div></div></td>' +
          '<td>' + esc(u.realname || '—') + '</td>' +
          '<td>' + roleSel + '</td>' +
          '<td>' + statusBadge + '</td>' +
          '<td><div style="line-height:1.65">' + esc(u.region || '—') + ' · ' + esc(u.job || '—') + '</div><div style="font-size:11px;color:var(--muted)">' + esc(genderLabel(u.gender)) + (u.age ? ' · ' + esc(u.age) + ' 岁' : '') + '</div></td>' +
          '<td>' + contact + '</td>' +
          '<td><div class="row-actions">' + toggleBtn + '</div></td>' +
          '</tr>';
      }).join('');
    }
    return '<div class="table-card"><div class="table-wrap"><table class="data-table" style="min-width:1060px"><thead><tr><th>用户</th><th>姓名</th><th>角色</th><th>状态</th><th>地区 · 职业</th><th>联系方式</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>' + tableFooterHtml(data) + '</div>';
  }

  function renderAdminContent(tab, data, st) {
    const host = document.getElementById('admin-content');
    if (!host) return;
    let inner = '';
    if (tab === 'nodes') inner = nodesToolbarHtml(data, st) + nodesTableHtml(data);
    else if (tab === 'relations') inner = relationsToolbarHtml(data, st) + relationsTableHtml(data);
    else inner = usersSummaryHtml(data.summary) + usersToolbarHtml(data, st) + usersTableHtml(data);
    host.innerHTML = inner;
  }

  async function loadAdminContent(tab, focusSearch) {
    const host = document.getElementById('admin-content');
    if (!host) return;
    const st = adminState()[tab];
    host.innerHTML = '<div class="table-card"><div class="loading-box"><div class="loading-ring"></div><span>正在整理数据…</span></div></div>';
    const qs = new URLSearchParams();
    qs.set('page', String(st.page));
    qs.set('page_size', String(st.pageSize));
    if (st.search) qs.set('search', st.search);
    if (tab !== 'users' && st.book) qs.set('book', st.book);
    let data;
    try {
      data = await api('/api/admin/' + tab + '?' + qs.toString());
    } catch (err) {
      if (err && err.status === 401) return;
      const hostNow = document.getElementById('admin-content');
      if (!hostNow) return;
      hostNow.innerHTML = '<div class="table-card"><div class="empty-state"><div class="empty-ico">' + icon('alert-triangle', 22) + '</div><strong>数据加载失败</strong><p>' + esc(MY.safeError(err, '请稍后重试')) + '</p><div style="margin-top:14px"><button type="button" class="btn btn-outline" id="admin-retry">' + icon('rotate-cw', 14) + '重新加载</button></div></div></div>';
      const rb = document.getElementById('admin-retry');
      if (rb) rb.addEventListener('click', () => loadAdminContent(tab, false));
      return;
    }
    if (!document.getElementById('admin-content')) return;
    const items = data.items || [];
    const pages = Math.max(1, Math.ceil((data.total || 0) / (data.page_size || st.pageSize)));
    if (st.page > 1 && items.length === 0 && (data.total || 0) > 0) {
      st.page = Math.min(st.page - 1, pages);
      return loadAdminContent(tab, focusSearch);
    }
    A.adminData[tab] = data;
    if (tab === 'users') { A.adminCounts = A.adminCounts || {}; A.adminCounts.users = data.summary ? data.summary.total : data.total; }
    else if (!st.search) { A.adminCounts = A.adminCounts || {}; A.adminCounts[tab] = data.total; }
    updateTabCounts();
    renderAdminContent(tab, data, st);
    bindAdminHost(tab, data, st);
    if (focusSearch) {
      const input = host.querySelector('[data-admin-search] input[name="search"]');
      if (input) { try { input.focus({ preventScroll: true }); input.setSelectionRange(input.value.length, input.value.length); } catch (e) { /* ignore */ } }
    }
  }

  function bindAdminHost(tab, data, st) {
    const host = document.getElementById('admin-content');
    if (!host) return;
    const items = data.items || [];
    const findNode = id => items.filter(n => Number(n.id) === Number(id))[0];
    const findRel = id => items.filter(r => Number(r.id) === Number(id))[0];
    const findUser = id => items.filter(u => Number(u.id) === Number(id))[0];
    host.onsubmit = async function (e) {
      const form = e.target.closest('[data-admin-search]');
      if (!form) return;
      e.preventDefault();
      const input = form.querySelector('input[name="search"]');
      st.search = input ? String(input.value || '').trim() : '';
      st.page = 1;
      await loadAdminContent(tab, true);
    };
    host.onchange = async function (e) {
      const t = e.target;
      if (t.matches('[data-admin-book]')) {
        st.book = t.value || ''; st.page = 1;
        await loadAdminContent(tab, false);
        return;
      }
      if (t.matches('[data-page-size]')) {
        st.pageSize = parseInt(t.value, 10) || 10; st.page = 1;
        await loadAdminContent(tab, false);
        return;
      }
      if (t.matches('[data-user-role]')) {
        const tr = t.closest('tr[data-user-id]');
        const u = tr ? findUser(tr.getAttribute('data-user-id')) : null;
        if (!u) return;
        const newRole = t.value;
        const oldRole = u.role;
        if (newRole === oldRole) return;
        const ok = await confirmDialog({ title: '调整用户角色', message: '确认将「' + (u.nickname || u.username) + '（@' + u.username + '）」的角色由「' + roleLabel(oldRole) + '」调整为「' + roleLabel(newRole) + '」吗？', confirmText: '确认调整', icon: 'shield' });
        if (!ok) { t.value = oldRole; return; }
        t.disabled = true;
        try {
          const r = await api('/api/admin/users/' + u.id, { method: 'PUT', body: { role: newRole, status: Number(u.status) } });
          toast(r.message || '用户角色已更新', 'success');
          await Promise.all([loadAdminContent('users', false), refreshAdminCounts()]);
        } catch (err) {
          t.disabled = false; t.value = oldRole;
          toast(MY.safeError(err, '角色调整失败'), 'error');
        }
      }
    };
    host.onclick = async function (e) {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      if (btn.matches('[data-page]')) {
        const p = parseInt(btn.getAttribute('data-page'), 10);
        if (!p || p === st.page || p < 1) return;
        st.page = p;
        await loadAdminContent(tab, false);
        return;
      }
      if (btn.matches('[data-user-toggle]')) {
        const u = findUser(btn.getAttribute('data-user-toggle'));
        if (!u) return;
        const active = Number(u.status) === 1;
        const next = active ? 0 : 1;
        const ok = await confirmDialog({
          title: active ? '停用读者账号' : '重新启用读者账号',
          message: active ? '停用后「' + (u.nickname || u.username) + '（@' + u.username + '）」将立即退出登录，且无法再次登录。确定停用吗？' : '启用后「' + (u.nickname || u.username) + '（@' + u.username + '）」将可以重新登录平台。确定启用吗？',
          confirmText: active ? '确认停用' : '确认启用', danger: active, icon: active ? 'user-x' : 'user-check'
        });
        if (!ok) return;
        btn.disabled = true;
        try {
          const r = await api('/api/admin/users/' + u.id, { method: 'PUT', body: { role: u.role, status: next } });
          toast(r.message || (active ? '账号已停用' : '账号已启用'), 'success');
          await Promise.all([loadAdminContent('users', false), refreshAdminCounts()]);
        } catch (err) {
          btn.disabled = false;
          toast(MY.safeError(err, '操作失败'), 'error');
        }
        return;
      }
      const action = btn.getAttribute('data-action');
      if (action === 'node-add') { await openNodeModal(null); return; }
      if (action === 'node-edit') { const n = findNode(btn.getAttribute('data-id')); if (n) await openNodeModal(n); return; }
      if (action === 'node-delete') {
        const n = findNode(btn.getAttribute('data-id'));
        if (!n) return;
        if (Number(n.degree || 0) > 0) {
          const go = await confirmDialog({ title: '请先解除相关关系', message: '「' + n.name + '」目前仍有 ' + n.degree + ' 条关系记录，暂不能删除。请先到「关系管理」中删除与 TA 相关的关系，再回来删除人物。', confirmText: '去关系管理', cancelText: '留在此处', icon: 'link-2' });
          if (go) MY.navigate('/admin', { tab: 'relations' });
          return;
        }
        const ok = await confirmDialog({ title: '删除人物', message: '确定删除人物「' + n.name + '」（' + (n.book_name || '') + '）吗？此操作不可恢复。', confirmText: '确认删除', danger: true, icon: 'trash-2' });
        if (!ok) return;
        try {
          const r = await api('/api/admin/nodes/' + n.id, { method: 'DELETE' });
          toast(r.message || '人物已删除', 'success');
          await Promise.all([loadAdminContent('nodes', false), refreshAdminCounts()]);
        } catch (err) { toast(MY.safeError(err, '删除失败'), 'error'); }
        return;
      }
      if (action === 'relation-add') { await openRelationModal(null); return; }
      if (action === 'relation-edit') { const r = findRel(btn.getAttribute('data-id')); if (r) await openRelationModal(r); return; }
      if (action === 'relation-delete') {
        const r = findRel(btn.getAttribute('data-id'));
        if (!r) return;
        const ok = await confirmDialog({ title: '删除关系', message: '确定删除「' + r.source_name + ' 是 ' + r.target_name + ' 的「' + r.relation + '」」这条关系吗？删除后无法恢复。', confirmText: '确认删除', danger: true, icon: 'trash-2' });
        if (!ok) return;
        try {
          const res = await api('/api/admin/relations/' + r.id, { method: 'DELETE' });
          toast(res.message || '关系已删除', 'success');
          await Promise.all([loadAdminContent('relations', false), refreshAdminCounts()]);
        } catch (err) { toast(MY.safeError(err, '删除失败'), 'error'); }
        return;
      }
      if (action === 'rel-node-jump') {
        const name = btn.getAttribute('data-name');
        if (name) MY.navigate('/graph', { focus: name });
        return;
      }
    };
  }

  /* -------------------------- 新增 / 编辑人物弹窗 -------------------------- */
  async function openNodeModal(item) {
    const isEdit = !!item;
    const options = A.adminOptions || { categories: {}, books: [] };
    const book0 = item ? item.book_key : (adminState().nodes.book || MY.BOOK_KEYS[0]);
    const lockBook = isEdit && Number(item.degree || 0) > 0;
    function catListFor(bk) {
      const list = ((options.categories || {})[bk] || []).slice();
      if (isEdit && item.book_key === bk && list.indexOf(item.category) < 0) list.unshift(item.category);
      if (!list.length) list.push('其他');
      return list;
    }
    const catList = catListFor(book0);
    const selectedCat = isEdit && item.book_key === book0 ? item.category : catList[0];
    const html = '<div class="modal-backdrop" data-modal-backdrop><div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="node-modal-title">' +
      '<form id="node-form" novalidate style="display:flex;flex-direction:column;min-height:0;flex:1">' +
      '<div class="modal-head"><span class="modal-icon">' + icon(isEdit ? 'edit-3' : 'user-plus', 21) + '</span><div><h3 id="node-modal-title">' + (isEdit ? '编辑人物' : '新增人物') + '</h3><div class="modal-sub">' + (isEdit ? '修改人物资料；已有人物关系将保持不变' : '为知识图谱添一位新的人物节点') + '</div></div><button type="button" class="btn-icon modal-close" data-close-modal aria-label="关闭">' + icon('x', 18) + '</button></div>' +
      '<div class="modal-body"><div class="form-grid">' +
      '<div class="field"><label for="node-name">名称 <span class="req">*</span></label><input class="input" id="node-name" name="name" maxlength="20" value="' + attr(item ? item.name : '') + '" placeholder="人物姓名，如：贾宝玉" autocomplete="off" required></div>' +
      '<div class="field"><label for="node-book">所属作品 <span class="req">*</span></label>' + bookSelectHtml('', book0, false, 'select') + '</div>' +
      '<div class="field"><label for="node-category">类别 <span class="req">*</span></label><select class="select" id="node-category" name="category">' + catList.map(c => '<option value="' + attr(c) + '"' + selectedAttr(c, selectedCat) + '>' + esc(c) + '</option>').join('') + '</select><div class="hint">类别用于知识图谱的分组着色。</div></div>' +
      '<div class="field"><label>所属作品</label><div class="input" style="background:rgba(128,100,62,.045);color:var(--ink-3);display:flex;align-items:center;min-height:42px">' + esc(MY.bookMeta(book0).name) + (lockBook ? ' · 已有 ' + item.degree + ' 条关系，不可更改' : '') + '</div>' + (lockBook ? '<input type="hidden" name="book_key_locked" value="' + attr(book0) + '">' : '') + '</div>' +
      '<div class="field full"><label for="node-summary">人物简介 <span style="font-weight:400;color:var(--muted);font-size:11px">选填</span></label><textarea class="textarea" id="node-summary" name="summary" maxlength="500" placeholder="用一两句话介绍这位人物（最多 500 字）">' + esc(item ? (item.summary || '') : '') + '</textarea></div>' +
      '</div><div class="form-error hidden" id="node-form-error" role="alert" style="margin-top:14px">' + icon('alert-triangle', 15) + '<span></span></div></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-outline" data-close-modal>取消</button><button type="submit" class="btn btn-primary" id="node-save">' + icon('save', 15) + '保存人物</button></div>' +
      '</form></div></div>';
    openModal(html, {
      onMount: function (card) {
        const form = card.querySelector('#node-form');
        const bookSel = card.querySelector('#node-book') || card.querySelector('.modal-body select');
        const catSel = card.querySelector('#node-category');
        const nameInput = card.querySelector('#node-name');
        const summaryInput = card.querySelector('#node-summary');
        const errorBox = card.querySelector('#node-form-error');
        // 将作品下拉框绑定到实际控件（bookSelectHtml 未带 id）
        if (bookSel) { bookSel.id = 'node-book'; bookSel.setAttribute('name', 'book_key'); }
        if (bookSel && lockBook) { bookSel.disabled = true; }
        if (bookSel) {
          bookSel.addEventListener('change', function () {
            const list = catListFor(bookSel.value);
            catSel.innerHTML = list.map(c => '<option value="' + attr(c) + '">' + esc(c) + '</option>').join('');
          });
        }
        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          showFormError(errorBox, '');
          const name = String((nameInput && nameInput.value) || '').trim();
          const summary = String((summaryInput && summaryInput.value) || '').trim();
          const category = String(catSel.value || '').trim();
          const bookKey = bookSel ? bookSel.value : book0;
          if (!name) return showFormError(errorBox, '请填写人物名称');
          if (name.length > 20) return showFormError(errorBox, '人物名称不能超过 20 个字符');
          if (!bookKey) return showFormError(errorBox, '请选择所属作品');
          if (!category) return showFormError(errorBox, '请选择人物类别');
          if (summary.length > 500) return showFormError(errorBox, '人物简介不能超过 500 个字');
          const saveBtn = card.querySelector('#node-save');
          btnLoading(saveBtn, true, '保存中…');
          try {
            const r = await api(isEdit ? '/api/admin/nodes/' + item.id : '/api/admin/nodes', { method: isEdit ? 'PUT' : 'POST', body: { name: name, book_key: bookKey, category: category, summary: summary } });
            closeModal();
            toast(r.message || (isEdit ? '人物已更新' : '人物已新增'), 'success');
            await Promise.all([loadAdminContent('nodes', false), refreshAdminCounts()]);
          } catch (err) {
            btnLoading(saveBtn, false);
            showFormError(errorBox, MY.safeError(err, '保存失败，请稍后重试'));
          }
        });
      }
    });
  }

  /* -------------------------- 新增 / 编辑关系弹窗 -------------------------- */
  async function openRelationModal(item) {
    let allNodes = [];
    try {
      const d = await api('/api/admin/nodes?page=1&page_size=500');
      allNodes = d.items || [];
    } catch (err) {
      toast(MY.safeError(err, '人物列表加载失败，请稍后重试'), 'error');
      return;
    }
    const isEdit = !!item;
    const options = A.adminOptions || { books: [], relation_names: [] };
    const st = adminState().relations;
    const book0 = item ? item.book_key : (st.book || MY.BOOK_KEYS[0]);
    function nodesFor(bk) { return allNodes.filter(n => n.book_key === bk); }
    function nodeOptionsHtml(bk, selectedId) {
      const list = nodesFor(bk);
      return list.map(n => '<option value="' + n.id + '"' + selectedAttr(n.id, selectedId) + '>' + esc(n.name) + '（' + esc(n.category || '未分类') + '）</option>').join('');
    }
    let source0 = item ? item.source_id : null, target0 = item ? item.target_id : null;
    let list0 = nodesFor(book0);
    if (!source0 && list0.length) source0 = list0[0].id;
    if (!target0 && list0.length) target0 = list0.length > 1 ? list0[1].id : list0[0].id;
    const bookField = '<div class="field"><label for="rel-book">所属作品 <span class="req">*</span></label>' + bookSelectHtml('', book0, false, 'select') + '<div class="hint">两端人物必须来自同一部作品；切换作品会重置人物选择。</div></div>';
    const relNames = options.relation_names || [];
    const html = '<div class="modal-backdrop" data-modal-backdrop><div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="rel-modal-title">' +
      '<form id="rel-form" novalidate style="display:flex;flex-direction:column;min-height:0;flex:1">' +
      '<div class="modal-head"><span class="modal-icon jade">' + icon('link-2', 21) + '</span><div><h3 id="rel-modal-title">' + (isEdit ? '编辑关系' : '新增关系') + '</h3><div class="modal-sub">按「节点一 是 节点二 的 关系」来填写</div></div><button type="button" class="btn-icon modal-close" data-close-modal aria-label="关闭">' + icon('x', 18) + '</button></div>' +
      '<div class="modal-body"><div class="form-grid">' +
      '<div class="field full">' + bookField + '</div>' +
      '<div class="field"><label for="rel-source">节点一（主体）<span class="req">*</span></label><select class="select" id="rel-source" name="source_id">' + nodeOptionsHtml(book0, source0) + '</select></div>' +
      '<div class="field"><label for="rel-target">节点二（对象）<span class="req">*</span></label><select class="select" id="rel-target" name="target_id">' + nodeOptionsHtml(book0, target0) + '</select></div>' +
      '<div class="field full"><label for="rel-name">关系名 <span class="req">*</span></label><input class="input" id="rel-name" name="relation" list="rel-name-list" maxlength="20" value="' + attr(item ? item.relation : '') + '" placeholder="如：父亲、朋友、师徒、妹妹…" autocomplete="off" required><datalist id="rel-name-list">' + relNames.map(n => '<option value="' + attr(n) + '"></option>').join('') + '</datalist></div>' +
      '</div>' +
      '<div class="rel-preview" id="rel-preview" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:rgba(128,100,62,.055);border-radius:10px;padding:9px 12px;font-size:12.5px;color:var(--ink-2);margin-top:14px;min-height:38px"></div>' +
      '<p style="font-size:11.5px;line-height:1.75;color:var(--muted);margin:9px 0 0">填写规则：<strong>节点一 是 节点二 的「关系」</strong>。例如节点一「贾政」、节点二「贾宝玉」、关系「父亲」，即表示贾政是贾宝玉的父亲。</p>' +
      '<div class="form-error hidden" id="rel-form-error" role="alert" style="margin-top:14px">' + icon('alert-triangle', 15) + '<span></span></div></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-outline" data-close-modal>取消</button><button type="submit" class="btn btn-primary" id="rel-save">' + icon('save', 15) + '保存关系</button></div>' +
      '</form></div></div>';
    openModal(html, {
      onMount: function (card) {
        const form = card.querySelector('#rel-form');
        const bookSel = card.querySelector('#rel-book') || card.querySelector('.modal-body select');
        const srcSel = card.querySelector('#rel-source');
        const tgtSel = card.querySelector('#rel-target');
        const nameInput = card.querySelector('#rel-name');
        const preview = card.querySelector('#rel-preview');
        const errorBox = card.querySelector('#rel-form-error');
        // bookSelectHtml 未带 id：按位置取得第一个下拉（作品）
        const selects = card.querySelectorAll('.modal-body select');
        const realBookSel = selects[0];
        realBookSel.id = 'rel-book';
        realBookSel.setAttribute('name', 'book_key');
        realBookSel.value = book0;
        const srcSelEl = selects[1], tgtSelEl = selects[2];
        function updatePreview() {
          const sid = Number(srcSelEl.value), tid = Number(tgtSelEl.value);
          const s = allNodes.filter(n => Number(n.id) === sid)[0];
          const t = allNodes.filter(n => Number(n.id) === tid)[0];
          const rel = String(nameInput.value || '').trim();
          if (!s || !t || !rel) {
            preview.innerHTML = '<span style="font-size:10.5px;letter-spacing:.08em;color:var(--muted)">语义预览</span><span style="color:var(--muted)">请选择两端人物并填写关系名</span>';
            return;
          }
          preview.innerHTML = '<span style="font-size:10.5px;letter-spacing:.08em;color:var(--muted)">语义预览</span><strong>' + esc(s.name) + '</strong><span>是</span><strong>' + esc(t.name) + '</strong><span>的</span><span class="rel-badge">' + esc(rel) + '</span>';
        }
        function refillNodes() {
          const bk = realBookSel.value;
          const list = nodesFor(bk);
          const opts = list.map(n => '<option value="' + n.id + '">' + esc(n.name) + '（' + esc(n.category || '未分类') + '）</option>').join('');
          srcSelEl.innerHTML = opts;
          tgtSelEl.innerHTML = opts;
          if (list.length) {
            srcSelEl.value = String(list[0].id);
            tgtSelEl.value = String((list.length > 1 ? list[1] : list[0]).id);
          }
          updatePreview();
        }
        realBookSel.addEventListener('change', refillNodes);
        srcSelEl.addEventListener('change', updatePreview);
        tgtSelEl.addEventListener('change', updatePreview);
        nameInput.addEventListener('input', updatePreview);
        updatePreview();
        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          showFormError(errorBox, '');
          const sid = Number(srcSelEl.value), tid = Number(tgtSelEl.value);
          const relation = String(nameInput.value || '').trim();
          const bk = realBookSel.value;
          if (!sid || !tid) return showFormError(errorBox, '请选择关系两端的人物');
          if (sid === tid) return showFormError(errorBox, '关系两端不能是同一个人物，请重新选择');
          if (!relation) return showFormError(errorBox, '请填写关系名，例如：父亲、朋友、师徒');
          if (relation.length > 20) return showFormError(errorBox, '关系名不能超过 20 个字符');
          const s = allNodes.filter(n => Number(n.id) === sid)[0];
          const t = allNodes.filter(n => Number(n.id) === tid)[0];
          if (!s || !t) return showFormError(errorBox, '所选人物已不存在，请关闭后重试');
          if (s.book_key !== bk || t.book_key !== bk) return showFormError(errorBox, '关系两端必须属于同一部作品');
          const saveBtn = card.querySelector('#rel-save');
          btnLoading(saveBtn, true, '保存中…');
          try {
            const r = await api(isEdit ? '/api/admin/relations/' + item.id : '/api/admin/relations', { method: isEdit ? 'PUT' : 'POST', body: { source_id: sid, target_id: tid, relation: relation } });
            closeModal();
            toast(r.message || (isEdit ? '关系已更新' : '关系已新增'), 'success');
            await Promise.all([loadAdminContent('relations', false), refreshAdminCounts()]);
          } catch (err) {
            btnLoading(saveBtn, false);
            showFormError(errorBox, MY.safeError(err, '保存失败，请稍后重试'));
          }
        });
      }
    });
  }

  /* ------------------------------ 后台管理主视图 ------------------------------ */
  MY.views.admin = async function (query) {
    const tab = ['nodes', 'relations', 'users'].indexOf(query.tab) >= 0 ? query.tab : 'nodes';
    const stAll = adminState();
    let options, cn, cr, cu;
    try {
      [options, cn, cr, cu] = await Promise.all([
        api('/api/admin/options'),
        api('/api/admin/nodes?page=1&page_size=1'),
        api('/api/admin/relations?page=1&page_size=1'),
        api('/api/admin/users?page=1&page_size=1')
      ]);
    } catch (err) {
      if (err && err.status === 401) return;
      throw err;
    }
    A.adminOptions = options;
    A.adminCounts = { nodes: cn.total, relations: cr.total, users: cu.summary ? cu.summary.total : cu.total };
    document.title = '后台管理 · 墨韵';
    const counts = A.adminCounts;
    const tabs = [
      { key: 'nodes', label: '人物节点', icon: 'users' },
      { key: 'relations', label: '关系管理', icon: 'link-2' },
      { key: 'users', label: '用户管理', icon: 'user-check' }
    ];
    const tabsHtml = '<div class="admin-tabs" role="tablist">' + tabs.map(t => '<a class="admin-tab' + (tab === t.key ? ' active' : '') + '" role="tab" aria-selected="' + (tab === t.key ? 'true' : 'false') + '" href="#/admin?tab=' + t.key + '">' + icon(t.icon, 16) + '<span>' + t.label + '</span><span class="tab-count" id="tab-count-' + t.key + '">' + counts[t.key] + '</span></a>').join('') + '</div>';
    const head = '<div class="page-head"><div><div class="eyebrow">' + icon('sliders', 12) + ' ADMIN · 内容与用户</div><h1 class="page-title">后台管理</h1><p class="page-sub">维护人物节点与关系网络，管理读者账号与角色权限。每一次修改都会即时反映在知识图谱与问答之中。</p></div></div>';
    const content = head + tabsHtml + '<div id="admin-content"><div class="table-card"><div class="loading-box"><div class="loading-ring"></div><span>正在整理数据…</span></div></div></div>';
    shell('admin', content, { pageClass: 'admin-page' });
    await loadAdminContent(tab, false);
  };

  // 清理：若登录用户变化，旧的 admin 状态（跨账号）应重置
  MY._resetAccountCaches = function () { A.admin = null; A.adminData = {}; A.adminCounts = null; A.adminOptions = null; A.profileOptions = null; };
})();
