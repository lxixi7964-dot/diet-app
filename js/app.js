/* 整个应用共用一个本地日历日期。旧版 #day/日期 仍直达该日健康页。 */
(function (A) {
  'use strict';
  const { config: C, store: S, utils: U, ui: UI } = A;
  const pages = { today: '今日', study: '学习', health: '健康', ledger: '账本', review: '复盘' };
  const titles = { ...pages, settings: '设置', calendar: '日历', inventory: '库存', syllabus: '学习模板' };
  const el = id => document.getElementById(id);
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let previous = {}, installPrompt, midnightTimer, ready = false, waiting = false, swFailed = false;

  function route() {
    const [slug, value] = location.hash.slice(1).split('/');
    const name = slug === 'day' ? 'health' : slug;
    const page = Object.hasOwn(titles, name) ? name : 'today';
    return { page, date: U.validDate(value) ? value : U.todayISO() };
  }

  function go(page, date) {
    if (!U.validDate(date)) throw Error('日期超出支持范围。');
    const hash = UI.to(page, date);
    if (location.hash === hash) render(true);
    else location.hash = hash;
  }

  function theme() {
    const preference = S.get().theme;
    const dark = preference === 'dark' || (preference === 'auto' && system.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]').content = dark ? '#102131' : '#eaf4fb';
    return dark;
  }

  function chrome(page, d, locked) {
    const dark = theme();
    const active = ({ inventory: 'health', syllabus: 'study', calendar: 'today' })[page] || page;
    el('topbar').innerHTML = `<div class="brand">
      <span class="brand-icon">${UI.icon('logo')}</span>
      <span>Daily Rhythm</span><small>个人成长管理</small></div>
      ${locked ? '' : `<div class="top-actions">
        ${UI.link('calendar', d, '打开日历', 'calendar', 'only glass')}
        ${UI.button('toggle-theme', dark ? '切换浅色' : '切换深色', dark ? 'sun' : 'moon', 'only glass')}
        ${UI.link('settings', d, '设置', 'settings', 'only glass')}
      </div>`}`;
    el('tabbar').hidden = locked;
    el('tabbar').innerHTML = locked ? '' : Object.entries(pages).map(([key, title]) =>
      `<a class="tab" href="${UI.to(key, key === 'today' && page === 'today' ? U.todayISO() : d)}" ${active === key ? 'aria-current="page"' : ''}>
        ${UI.icon(key)}<span>${title}</span></a>`).join('');
  }

  const focusKey = node => !node || !node.dataset ? '' :
    [node.tagName, node.getAttribute('href'), node.getAttribute('aria-label'), JSON.stringify(node.dataset)].join('|');
  let trigger;
  function restoreFocus(key) {
    if (!key) return;
    const match = Array.from(document.querySelectorAll('#view button, #view a, #topbar button, #view summary'))
      .find(b => focusKey(b) === key);
    if (match) match.focus({ preventScroll: true });
  }

  function render(navigate = false) {
    const { page, date } = route(), view = el('view');
    if (navigate) {
      trigger = '';
      UI.close();
      if (previous.page !== page && page === 'review') A.views.review.reset();
    }
    const focus = navigate ? '' : focusKey(document.activeElement);
    const open = new Map();
    if (!navigate) for (const node of view.querySelectorAll('details[data-state]')) open.set(node.dataset.state, node.open);
    previous = { page, date };
    const locked = !!(S.status().pending || S.status().error);
    document.body.dataset.route = locked ? 'recovery' : page;
    document.title = titles[page] + ' · ' + C.APP_NAME;
    chrome(page, date, locked);
    el('notice').hidden = true;
    view.innerHTML = locked ? A.views.settings.recovery() : A.views[page].render(date);
    for (const node of view.querySelectorAll('details[data-state]')) {
      if (open.has(node.dataset.state)) node.open = open.get(node.dataset.state);
    }
    if (navigate) {
      window.scrollTo(0, 0);
      view.focus({ preventScroll: true });
      view.getAnimations?.().forEach(animation => animation.cancel());
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        view.animate?.([{ opacity: .75, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }],
          { duration: 155, easing: 'ease-out' });
      }
    } else if (!el('sheet').open) restoreFocus(focus);
  }

  function onClick(event) {
    const skip = event.target.closest('.skip');
    if (skip) { event.preventDefault(); el('view').focus(); return; }
    const b = event.target.closest('[data-act]');
    if (!b) {
      const link = event.target.closest('a');
      if (link && link.hash === location.hash) { UI.close(); window.scrollTo(0, 0); }
      return;
    }
    if (!el('sheet').open) trigger = focusKey(b);
    const run = A.actions[b.dataset.act];
    if (!run) return;
    try {
      const result = run(b, previous.date);
      if (result?.catch) result.catch(UI.problem);
    } catch (err) { UI.problem(err); }
  }

  function offlineStatus() {
    if (!('serviceWorker' in navigator) || swFailed) return '暂时无法启用离线缓存，请检查 HTTPS 或重新联网。';
    if (waiting) return '更新已就绪。关闭此应用的所有窗口后重新打开即可切换。';
    return ready ? '已缓存本版本，可以离线打开。' : '正在准备离线缓存…';
  }
  function updateStatus() {
    const label = el('offline-state');
    if (label) label.textContent = offlineStatus();
  }
  async function register() {
    if (!('serviceWorker' in navigator)) return;
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      const changed = () => {
        waiting = !!reg.waiting;
        updateStatus();
      };
      const watch = () => reg.installing?.addEventListener('statechange', () => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          UI.toast('更新已下载，关闭全部应用窗口后重新打开即可使用');
        }
        changed();
      });
      reg.addEventListener('updatefound', watch);
      watch();
      changed();
      await navigator.serviceWorker.ready;
      ready = true;
      changed();
    } catch { swFailed = true; updateStatus(); }
  }
  function updateDay() {
    clearTimeout(midnightTimer);
    const now = new Date();
    if (!el('sheet').open && previous.date !== route().date) render(true);
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    midnightTimer = setTimeout(updateDay, next - now + 250);
  }

  Object.assign(A.actions, {
    close: UI.close,
    theme: b => UI.commit(s => { s.theme = b.dataset.value; }, '已更新外观'),
    'toggle-theme': () => UI.commit(s => { s.theme = theme() ? 'light' : 'dark'; }, ''),
    now: () => go(route().page, U.todayISO()),
    shift: (b, d) => go(route().page, U.addDays(d, +b.dataset.n)),
    'choose-date'(_, d) {
      UI.form({ title: '前往日期', body: UI.field('date', '选择日期', d, 'date', 'required') +
        UI.link('calendar', d, '打开月历', 'calendar', 'text wide'),
        submit: '前往', save(f) { go(route().page, f.date); } });
    },
    async install() {
      if (!installPrompt) return;
      await installPrompt.prompt();
      await installPrompt.userChoice;
      installPrompt = null;
      render();
    }
  });
  Object.assign(A, { route, go, redraw: () => render(false), offlineStatus, canInstall: () => !!installPrompt });
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    if (previous.page === 'settings') render();
  });
  window.addEventListener('appinstalled', () => { installPrompt = null; UI.toast('已安装 Daily Rhythm'); });
  document.addEventListener('DOMContentLoaded', () => {
    S.load();
    document.addEventListener('click', onClick);
    el('sheet').addEventListener('close', () => {
      if (el('sheet').open) return;
      document.body.classList.remove('locked');
      restoreFocus(trigger);
      trigger = '';
      updateDay();
    });
    window.addEventListener('hashchange', () => render(true));
    window.addEventListener('storage', e => {
      if ((e.key == null || e.key === C.STORAGE_KEY) && S.status().original !== e.newValue) {
        UI.problem(Error('另一个页面已经更新记录，请刷新此页后继续。'));
      }
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) updateDay(); });
    system.addEventListener?.('change', () => { if (S.get().theme === 'auto') render(); });
    render();
    updateDay();
    register();
  });
})(window.App);
