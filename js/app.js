/* 整个应用共用一个本地日历日期。旧版 #day/日期 仍直达该日健康页。 */
(function (A) {
  'use strict';
  const { config: C, store: S, utils: U, ui: UI } = A;
  const { pages } = A.motion;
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
    document.querySelector('meta[name=theme-color]').content = dark ? '#111621' : '#f1f5ff';
    return dark;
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
    A.gestures.reset();
    const from = previous;
    const selections = navigate ? null : A.motion.segmentPositions();
    if (navigate) {
      trigger = '';
      UI.close();
      if (previous.page !== page && page === 'review') A.views.review.reset();
    }
    const focus = navigate ? '' : focusKey(document.activeElement);
    const open = new Map();
    if (!navigate) for (const node of view.querySelectorAll('details[data-state]')) open.set(node.dataset.state, node.open);
    previous = { page, date, renderedOn: U.todayISO() };
    const locked = !!(S.status().pending || S.status().error);
    document.body.dataset.route = locked ? 'recovery' : page;
    document.title = titles[page] + ' · ' + C.APP_NAME;
    theme();
    A.motion.navigation(page, date, locked);
    el('notice').hidden = true;
    view.innerHTML = locked ? A.views.settings.recovery() : A.views[page].render(date);
    for (const node of view.querySelectorAll('details[data-state]')) {
      if (open.has(node.dataset.state)) node.open = open.get(node.dataset.state);
    }
    if (navigate) {
      window.scrollTo(0, 0);
      view.focus({ preventScroll: true });
      if (!locked) A.motion.transition(from, previous);
    } else {
      if (!el('sheet').open) restoreFocus(focus);
      A.motion.moveSegments(selections);
    }
    A.lens.mount();
    A.focusUI.mount();
    A.agenda.mount();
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
      const mark = b.matches('.tick');
      const check = b.dataset.act === 'toggle-event';
      const complete = check && A.motion.complete(b.dataset.date);
      const result = run(b, previous.date);
      if (mark && !b.isConnected) A.motion.tick(b);
      if (check && !complete && A.motion.complete(b.dataset.date)) A.motion.celebrate();
      if (result?.catch) result.catch(UI.problem);
    } catch (err) { UI.problem(err); }
  }

  function offlineStatus() {
    if (!A.preview.localServer) return A.preview.temporary ?
      '当前浏览器不允许持久存储。试用内容只会保留到关闭页面。' :
      '独立预览文件，可断网打开。试用记录与正式应用分开存放。';
    if (!('serviceWorker' in navigator) || swFailed) return '暂时无法启用离线缓存，请检查 HTTPS 或重新联网。';
    if (waiting) return '更新已就绪。关闭此应用的所有窗口后重新打开即可切换。';
    return ready ? '已缓存本版本，可以离线打开。' : '正在准备离线缓存…';
  }
  function updateStatus() {
    const label = el('offline-state');
    if (label) label.textContent = offlineStatus();
  }
  async function register() {
    if (!A.preview.localServer || !('serviceWorker' in navigator)) return;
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
    if (!el('sheet').open && (previous.date !== route().date || previous.renderedOn !== U.todayISO())) render(true);
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    midnightTimer = setTimeout(updateDay, next - now + 250);
  }

  Object.assign(A.actions, {
    close: UI.close,
    glass: b => A.preview.glass(b.dataset.value, true),
    'preview-icon': A.preview.showIcon,
    'preview-width': A.preview.toggleWidth,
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
    // 允许键盘在周选择器内逐日移动，也可以通过标题直接打开日期选择。
    document.addEventListener('keydown', e => {
      if (!e.target.closest('.weekday') || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (!step) return;
      e.preventDefault();
      const from = e.target.closest('.weekday').dataset.date;
      const to = U.addDays(from, step);
      if (!U.validDate(to)) return;
      if (to === previous.date) document.querySelector('.weekday.selected')?.focus();
      else {
        window.addEventListener('hashchange', () => document.querySelector('.weekday.selected')?.focus({preventScroll:true}), { once:true });
        go('today', to);
      }
    });
    window.addEventListener('hashchange', () => render(true));
    window.addEventListener('storage', e => {
      if ((e.key == null || e.key === C.STORAGE_KEY) && S.status().original !== e.newValue) {
        UI.problem(Error('另一个页面已经更新记录，请刷新此页后继续。'));
      }
    });
    function syncTime() {
      if (!document.hidden) updateDay();
      A.agenda.update();
      A.focusUI.update();
    }
    document.addEventListener('visibilitychange', syncTime);
    window.addEventListener('pageshow', syncTime);
    system.addEventListener?.('change', () => { if (S.get().theme === 'auto') render(); });
    render();
    if (A.preview.temporary) UI.toast('临时试用，关闭后不保留记录');
    updateDay();
    register();
  });
})(window.App);
