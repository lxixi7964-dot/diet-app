/* app.js — 路由、底部 Tab、顶栏、首次引导、Service Worker */
(function () {
  'use strict';
  var App = window.App;
  var C = App.config, U = App.utils, S = App.store, D = App.domain, UI = App.ui;

  var TABS = [
    { id: 'today', label: '今日' },
    { id: 'calendar', label: '日历' },
    { id: 'inventory', label: '库存' },
    { id: 'ledger', label: '账本' },
    { id: 'settings', label: '设置' }
  ];

  function el(id) { return document.getElementById(id); }

  function buildTabbar() {
    var nav = el('tabbar');
    nav.innerHTML = TABS.map(function (t) {
      return '<button class="tab" data-tab="' + t.id + '" aria-label="' + t.label + '">' +
        '<span class="tab-ic">' + UI.icon(t.id) + '</span>' +
        '<span class="tab-lb">' + t.label + '</span></button>';
    }).join('');
    nav.querySelectorAll('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () { location.hash = '#' + b.getAttribute('data-tab'); });
    });
  }

  function renderTopbar() {
    var tb = el('topbar');
    var low = D.lowStockItems();
    tb.innerHTML =
      '<div class="topbar-inner">' +
        '<div class="brand"><span class="brand-mark">' + UI.icon('logo') + '</span><span class="brand-name">饮食训练</span></div>' +
        (low.length
          ? '<button class="buy-chip" data-goto-buy aria-label="去库存页补货，共 ' + low.length + ' 项"><span class="status-dot"></span>待补货 ' + low.length + ' 项</button>'
          : '<span class="privacy-mini">' + UI.icon('shield') + '本地已保存</span>') +
      '</div>';
    var b = tb.querySelector('[data-goto-buy]');
    if (b) b.addEventListener('click', function () { location.hash = '#inventory'; });
  }

  function setActiveTab(tabId) {
    document.querySelectorAll('#tabbar [data-tab]').forEach(function (b) {
      var active = b.getAttribute('data-tab') === tabId;
      b.classList.toggle('active', active);
      b.setAttribute('aria-current', active ? 'page' : 'false');
    });
  }

  function parseHash() {
    var h = (location.hash || '#today').replace(/^#/, '');
    if (h.indexOf('day/') === 0) return { route: 'day', date: h.slice(4) };
    if (['today', 'calendar', 'inventory', 'ledger', 'settings'].indexOf(h) === -1) return { route: 'today' };
    return { route: h };
  }

  function render() {
    var r = parseHash();
    document.body.setAttribute('data-route', r.route);
    var view = el('view');
    if (r.route === 'today') {
      App.views.day.render(view, U.todayISO(), {});
      setActiveTab('today');
    } else if (r.route === 'day') {
      App.views.day.render(view, r.date, { showBack: true, onBack: function () { location.hash = '#calendar'; } });
      setActiveTab('calendar');
    } else if (r.route === 'calendar') {
      App.views.calendar.render(view); setActiveTab('calendar');
    } else if (r.route === 'inventory') {
      App.views.inventory.render(view); setActiveTab('inventory');
    } else if (r.route === 'ledger') {
      App.views.ledger.render(view); setActiveTab('ledger');
    } else if (r.route === 'settings') {
      App.views.settings.render(view); setActiveTab('settings');
    }
    window.scrollTo(0, 0);
  }

  App.goDay = function (iso) { location.hash = '#day/' + iso; };
  App.refreshChrome = renderTopbar;

  function startStockSetup(cb) {
    var state = S.get();
    var rows = C.itemsOrder.filter(function (id) {
      return !C.items[id].disabled && C.items[id].trackStock !== false;
    }).map(function (id) {
      var item = C.items[id];
      return '<div class="setup-row">' +
        '<label>' + (item.emoji || '') + ' ' + U.esc(item.name) +
          ' <span class="muted small">(' + item.unit + ')</span></label>' +
        '<input type="number" step="any" min="0" class="input" data-stock="' + id + '" value="' + U.num(D.stockShown(id)) + '"></div>';
    }).join('');

    UI.openModal({
      title: '录入当前库存',
      body: '<p class="muted small">填每样现在还剩多少，不精确没关系，之后打勾会自动扣；没有的填 0。</p>' +
        '<div class="setup-list">' + rows + '</div>',
      dismissible: false,
      actions: [
        { label: '取消' },
        { label: '保存库存', primary: true, onClick: function (root) {
            var at = Date.now(), today = U.todayISO();
            C.itemsOrder.forEach(function (id) {
              if (C.items[id].disabled || C.items[id].trackStock === false) return;
              var inp = root.querySelector('[data-stock="' + id + '"]');
              if (!inp) return;
              var v = parseFloat(inp.value);
              if (isNaN(v)) return;
              state.stockAnchor[id] = { date: today, at: at, qty: U.round2(Math.max(0, v)) };
            });
            state.stockModel = 2;
            state.onboarded = true;
            S.save();
            UI.toast('库存已保存');
            renderTopbar();
            render();
            if (cb) cb();
          } }
      ]
    });
  }
  App.startStockSetup = startStockSetup;

  function maybeOnboard() {
    if (S.get().onboarded) return;
    UI.openModal({
      title: '欢迎使用饮食训练',
      body: '<p class="muted">这是一个只存在你手机本地的饮食 + 训练记录 App。<br>先花 1 分钟录入现在的库存，之后每天打勾会自动扣库存。</p>' +
        '<p class="muted small">数据不上传、不登录。记得别清浏览器数据，定期在设置里导出备份。</p>',
      dismissible: false,
      actions: [
        { label: '稍后再说', onClick: function () { S.get().onboarded = true; S.save(); } },
        { label: '录入库存', primary: true, onClick: function () { startStockSetup(function () {}); } }
      ]
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    S.load();
    var stockMigrated = D.ensureStockMigration();
    buildTabbar();
    renderTopbar();
    render();
    maybeOnboard();
    if (stockMigrated) {
      setTimeout(function () { UI.toast('库存算法已升级，建议逐项点「改」核对一次余量'); }, 900);
    }
    window.addEventListener('hashchange', render);
  });

  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
