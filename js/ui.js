/* 组件与表单。静态模板组合 HTML，所有属性、外来值与文本在边界转义。 */
(function (App) {
  'use strict';
  const { utils: U, store: S } = App;
  const { esc } = U;
  App.views = {};
  App.actions = Object.create(null);
  var ICONS = {
    logo: '<path d="M2 14c4.5 0 4.5-8 9-8s4.5 8 9 8h2M2 19c4.5 0 4.5-8 9-8s4.5 8 9 8h2"/><circle cx="19" cy="5" r="2" fill="currentColor" stroke="none"/>',
    stopwatch: '<circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 0v3.7m6 2.5L20 6m-8 8 3-4.1"/><circle cx="12" cy="14" r=".7"/>',
    play: '<path fill="currentColor" stroke="none" d="M6.1 4.6c0-1.6 1.5-2.4 2.9-1.6L21 10.4c1.4.8 1.4 2.4 0 3.2L9 21c-1.4.8-2.9 0-2.9-1.6Z"/>',
    pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="3.5" fill="currentColor" stroke="none"/>',
    bag: '<path d="M4 8h16l1 11q0 2-2 2H5q-2 0-2-2L4 8Zm4 2V7a4 4 0 1 1 8 0v3"/>',
    transit: '<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 11h14M8 18l-2 3m10-3 2 3M9 14.5h.1m5.9 0h.1"/>',
    backspace: '<path d="m2 12 6-7h12q2 0 2 2v10q0 2-2 2H8Zm9-3 6 6m0-6-6 6"/>',
    repeat: '<path d="M4 11V9q0-3 3-3h13m-3-3 3 3-3 3m3 4v2q0 3-3 3H4m3-3-3 3 3 3"/>',
    phone: '<rect x="5.5" y="2" width="13" height="20" rx="3.1"/><path d="M10 18.8h4"/>',
    wide: '<rect x="2" y="4" width="20" height="14" rx="2.8"/><path d="M8 21h8m-4-3v3"/>',
    today: '<rect x="2.9" y="5" width="18.2" height="16.5" rx="2.9"/><path d="M7.2 2.4v4M16.8 2.4v4M3.1 9.7h17.8"/>',
    study: '<path d="M12 6.2c-2.8-2-6.5-2.4-10-1v14c3.5-1.4 7.2-1 10 .9 2.8-1.9 6.5-2.3 10-.9v-14c-3.5-1.4-7.2-1-10 1Zm0 0v13.4"/>',
    health: '<path d="M12 20.9C9.5 18.6 2.3 13.5 2.3 8.5c0-5.6 6.6-7.7 9.7-2.6 3.1-5.1 9.7-3 9.7 2.6 0 5-7.2 10.1-9.7 12.4Z"/>',
    review: '<path d="M4.7 20.6v-5.1M12 20.6V10.1M19.3 20.6V3.4"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    left: '<path d="m15 6-6 6 6 6"/>',
    right: '<path d="m9 6 6 6-6 6"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    edit: '<path d="m16 4 4 4M3 21l4.8-1L21 6.8A2.8 2.8 0 0 0 17 3L4 16l-1 5Z"/>',
    trash: '<path d="M3 6h18m-12 0V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
    moon: '<path d="M20.7 14A9 9 0 0 1 10 3.3a9 9 0 1 0 10.7 10.7Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v7a2 2 0 0 0 2 2"/>',
    flag: '<path d="M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',
    undo: '<path d="M3 10h11a6 6 0 1 1 0 12M8 5l-5 5 5 5"/>',
    skip: '<path d="M5 5v14l11-7L5 5Zm14 0v14"/>',
    school: '<path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6q6 5 12 0v-6m4-2v7"/>',
    winter: '<path d="M12 2v20M3.34 7l17.32 10m-17.32 0L20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1 1-4m8 14 1-4 4-1M3 14l4 1 1 4m8-14 1 4 4 1"/>',
    free: '<path d="M4 20c0-7 5-14 16-16 0 12-6 17-14 14m-2 2 10-10"/>',
    lab: '<rect x="3" y="4" width="18" height="13" rx="3"/><path d="M8 21h8m-4 0v-4m-4-9 3 2.5L8 13m5 0h3"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    sparkle: '<path d="M9.5 5 12 12l7 2.5-7 2.5-2.5 6L7 17l-6-2.5L7 12 9.5 5ZM19 1v7m-3.5-3.5h7"/>',
    upload: '<path d="M12 16V3m-5 5 5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M8 3v4M16 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>',
    inventory: '<path d="m4 7 8-4 8 4-8 4-8-4Z"/><path d="m4 7v10l8 4 8-4V7M12 11v10"/>',
    ledger: '<ellipse cx="12" cy="6.3" rx="8.9" ry="3.6"/><path d="M4.5 8.3Q3.1 9 3.1 10.9C3.1 15.8 20.9 15.8 20.9 10.9Q20.9 9 19.5 8.3M4.5 13Q3.1 13.9 3.1 15.7C3.1 20.6 20.9 20.6 20.9 15.7Q20.9 13.9 19.5 13"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/>',
    meal: '<path d="M7 3v7M4 3v4a3 3 0 0 0 6 0V3M7 10v11M16 3c-2 3-2 7 0 9h3V3h-3ZM18 12v9"/>',
    supplement: '<path d="m8.5 4.5 11 11a4.95 4.95 0 0 1-7 7l-11-11a4.95 4.95 0 0 1 7-7Z" transform="rotate(-45 12 12)"/><path d="m8 16 8-8"/>',
    training: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12M1 12h2M21 12h2"/>',
    weight: '<rect x="3" y="4" width="18" height="17" rx="5"/><path d="M8 10a5 5 0 0 1 8 0M12 10l2-2M8 16h8"/>',
    note: '<path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    cart: '<path d="M3 4h2l2.2 10.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L20 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>',
    price: '<path d="M20 13 13 20a2 2 0 0 1-2.8 0L3 12.8V4h8.8l8.2 8.2Z"/><circle cx="8" cy="8" r="1.2"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    history: '<path d="M4 5v5h5M4.8 15a8 8 0 1 0 .7-7.8L4 10"/><path d="M12 7v5l3 2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/>',
    backup: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    privacy: '<rect x="4" y="10" width="16" height="11" rx="4"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6l-8-3Z"/><path d="m8.5 12 2.2 2.2 4.8-5"/>'
  };

  function icon(name, className) {
    return '<svg class="icon ' + (className || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || ICONS.today) + '</svg>';
  }


  function data(values) {
    return Object.entries(values).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
  }
  function button(act, label, ic = '', cls = 'soft', attrs = {}) {
    return `<button type="button" class="btn ${cls}" data-act="${act}" ${data(attrs)}
      aria-label="${esc(label)}">${ic ? icon(ic) : ''}${cls.includes('only') ? '' : esc(label)}</button>`;
  }
  function to(page, date) {
    return '#' + page + (date && date !== U.todayISO() ? '/' + date : '');
  }
  function link(page, date, label, ic = '', cls = 'soft') {
    return `<a href="${to(page, date)}" class="btn ${cls}" aria-label="${esc(label)}">
      ${ic ? icon(ic) : ''}${cls.includes('only') ? '' : esc(label)}</a>`;
  }
  function heading(ic, name, actions = '') {
    return `<div class="heading"><h2>${ic ? icon(ic) : ''}${esc(name)}</h2>${actions}</div>`;
  }
  function lead(name, d, action = '', note = '') {
    const route = App.route();
    const tools = route.page === 'settings' ? link('calendar', route.date, '打开日历', 'calendar', 'plain only') :
      link('settings', route.date, '设置', 'settings', 'plain only');
    return '<div class="lead"><h1>' + esc(name) + '</h1><div class="top-actions">' +
      action + tools + '</div></div>' + (note ? '<p class="context">' + esc(note) + '</p>' : '') +
      (d ? dateNav(d) : '');
  }
  function dateNav(d) {
    const today = U.todayISO();
    return `<div class="date-nav surface">
      ${button('shift', '前一天', 'left', 'plain only', { n: -1 })}
      ${button('choose-date', (d === today ? '今天 · ' : d.slice(0, 4) + ' 年 ') + U.md(d) + ' ' + U.weekdayCN(d), 'calendar', 'plain')}
      ${d !== today ? button('now', '今天', '', 'text') : ''}
      ${button('shift', '后一天', 'right', 'plain only', { n: 1 })}</div>`;
  }
  function empty(ic, title, caption = '', action = '') {
    return `<div class="empty">${icon(ic)}<b>${esc(title)}</b>${caption ? `<p>${esc(caption)}</p>` : ''}${action}</div>`;
  }
  function field(key, label, value = '', type = 'text', extra = '') {
    const options = type === 'date' ? 'min="1000-01-01" max="9999-12-31"' : '';
    return `<label class="field"><span>${esc(label)}</span><input name="${key}" type="${type}"
      value="${esc(value)}" ${options} ${extra}></label>`;
  }
  function number(key, name, n, max = 1440, step = 1, min = 0, required = false) {
    return field(key, name, n, 'number',
      `min="${min}" max="${max}" step="${step}" inputmode="${step === 1 ? 'numeric' : 'decimal'}" ${required ? 'required' : ''}`);
  }
  function area(key, label, value = '', rows = 3, placeholder = '') {
    return `<label class="field"><span>${esc(label)}</span><textarea name="${key}" rows="${rows}"
      placeholder="${esc(placeholder)}">${esc(value)}</textarea></label>`;
  }
  function options(values, current) {
    const rows = Array.isArray(values) ? values : Object.entries(values);
    return rows.map(([value, name]) => `<option value="${esc(value)}"${String(value) === String(current) ? ' selected' : ''}>${esc(name)}</option>`).join('');
  }
  function select(key, label, values, current) {
    return `<label class="field"><span>${esc(label)}</span><select name="${key}">${options(values, current)}</select></label>`;
  }
  function check(key, name, checked = false, value = '1') {
    return `<label class="check"><input type="checkbox" name="${key}" value="${esc(value)}"
      ${checked ? 'checked' : ''}>${esc(name)}</label>`;
  }
  function value(s) { return s == null || s === '' ? null : Number(s); }
  function required(s) {
    if (!s.trim()) throw Error('请填写内容，不能只留空格。');
    return s.trim();
  }
  function segment(name, values, current, act) {
    return `<div class="segment" role="group" aria-label="${esc(name)}">${Object.entries(values).map(([v, label]) =>
      `<button type="button" data-act="${act}" data-value="${esc(v)}" aria-pressed="${v === String(current)}"><i aria-hidden="true"></i>${esc(label)}</button>`).join('')}</div>`;
  }

  let timer;
  function toast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('show'), 3200);
  }
  const root = () => document.querySelector('#sheet');
  function close() {
    const dialog = root();
    if (dialog.open) dialog.close();
    document.body.classList.remove('locked');
  }
  function problem(e) {
    const message = e.message || '暂时无法保存，请重试。';
    const box = root().open ? root().querySelector('[role=alert]') : document.querySelector('#notice');
    box.hidden = false;
    box.textContent = message;
    box.scrollIntoView({ block: 'nearest' });
  }
  // 旋转屏幕时保留同一个表单和选中项，在空间不足时切为底部面板。
  function placeModeMenu() {
    const dialog = root();
    const rect = document.querySelector('#view .mode')?.getBoundingClientRect();
    const top = rect && Math.round(rect.bottom + 8);
    if (!rect || top <= 0 || innerHeight < 645 || innerHeight - top < 490) {
      dialog.dataset.layout = 'sheet';
      return;
    }
    const inset = Math.max(14, innerWidth - rect.right - 24);
    dialog.dataset.layout = 'menu';
    dialog.style.setProperty('--menu-y',top+'px');
    dialog.style.setProperty('--menu-inset',Math.min(inset, innerWidth*.32)+'px');
  }
  window.addEventListener('resize', () => {
    if (root().open && root().querySelector('.mode-list')) placeModeMenu();
  });

  function form({ title, body, anchor, layout, submit = '保存', cancel = '取消', save, mount, danger = false, tools = '' }) {
    const dialog = root();
    const swapped = dialog.open;
    const resizeTimer = swapped && (layout === 'timer' || layout === 'save-focus');
    const previousHeight = resizeTimer && !App.motion.reduced() ? dialog.querySelector('form').offsetHeight : 0;
    dialog.dataset.layout = layout || 'sheet';
    delete dialog.dataset.dirty;
    if (anchor) placeModeMenu();
    dialog.innerHTML = `<form autocomplete="off">
      <div class="sheet-head"><h2 id="sheet-title">${esc(title)}</h2>${button('close', '关闭', 'close', 'only plain')}</div>
      <div class="sheet-content">${body}${tools ? `<div class="tools">${tools}</div>` : ''}</div>
      <div class="sheet-foot"><p hidden role="alert" class="error"></p><div class="actions">
      <button type="button" class="btn soft" data-act="close">${esc(cancel)}</button>
      ${save ? `<button type="submit" class="btn ${danger ? 'danger' : 'primary'}">${esc(submit)}</button>` : ''}</div></div>
    </form>`;
    const el = dialog.querySelector('form');
    el.onsubmit = e => {
      e.preventDefault();
      if (!save) return;
      try {
        const result = save(Object.fromEntries(new FormData(el)), el);
        if (result !== false && el.isConnected) close();
      } catch (err) { problem(err); }
    };
    if (mount) mount(el);
    document.body.classList.add('locked');
    if (!swapped) dialog.showModal();
    else App.motion.swapSheet(el,previousHeight);
    dialog.querySelector('.sheet-content').scrollTop = 0;
    const focus = el.querySelector('[autofocus]') || el.querySelector('button');
    focus.focus({ preventScroll: true });
  }
  function confirm(title, message, save, submit = '确认', danger = false) {
    form({ title, body: `<p>${esc(message)}</p>`, save, submit, danger });
  }
  function commit(fn, message = '已保存', redraw = true) {
    S.change(fn);
    if (redraw) App.redraw();
    if (message) toast(message);
  }
  function download(text, name, mime = 'application/json') {
    const url = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
  }

  App.ui = { icon, data, button, to, link, heading, lead, dateNav, empty, field, number, area,
    options, select, check, value, required, segment, toast, form, confirm, close, problem, commit, download };
})(window.App);
