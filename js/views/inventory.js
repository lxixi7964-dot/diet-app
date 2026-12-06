/* views/inventory.js — 库存（盘点锚点）、低库存提醒、待买清单、手动校准 */
(function () {
  'use strict';
  var App = window.App;
  var C = App.config, U = App.utils, S = App.store, D = App.domain, UI = App.ui;

  function stepOf(id) { return id === 'rice' ? 0.5 : 1; }

  function shortUnit(item) { return String(item.purchaseUnit || '').split('(')[0]; }

  function stockLine(item, stock) {
    var html = '剩 <b>' + U.num(stock) + '</b> ' + item.unit;
    if (item.factor > 1 && stock > 0) {
      html += '<span class="muted small"> ≈ ' + U.num(stock / item.factor) + ' ' + shortUnit(item) + '</span>';
    }
    return html;
  }

  function render(container) {
    var low = D.lowStockItems();
    var html = '<div class="day-head compact"><div class="day-top"><div class="day-title-group">' +
      '<h1 class="day-date">库存管理</h1><div class="day-sub">自动扣减，及时补货</div></div>' +
      (low.length ? '<div class="day-tag warn"><span class="status-dot"></span>' + low.length + ' 项待买</div>' : '<div class="day-tag low"><span class="status-dot"></span>库存充足</div>') +
      '</div></div>';

    // 待买清单
    if (low.length) {
      html += '<div class="card low-card">' + UI.sectionTitle('cart', '待买清单', low.length + ' 项需要补货');
      low.forEach(function (row) {
        var item = C.items[row.id];
        var sug = D.suggestedPurchase(row.id);
        var note = S.get().shoppingNotes[row.id] || '';
        html += '<div class="shop-row">' +
          '<div class="shop-main">' +
            '<div class="shop-name">' + (item.emoji || '') + ' ' + U.esc(item.name) +
              '<span class="low-badge">剩 ' + U.num(D.stockShown(row.id)) + ' ' + item.unit + '</span></div>' +
            '<div class="muted small">阈值 ' + U.num(row.threshold) + ' ' + item.unit +
              ' · 建议买 <b>' + U.num(sug.buyQty) + ' ' + U.esc(sug.buyUnit) + '</b>' +
              (sug.estCost != null ? ' · 约 ' + U.money(sug.estCost) : ' · 单价未录入') + '</div>' +
            '<input class="input note-input" data-shopnote="' + row.id + '" placeholder="去哪买 / 链接备注（可选）" value="' + U.esc(note) + '">' +
          '</div>' +
          '<button class="btn btn-ghost arrive" data-arrive="' + row.id + '" aria-label="记录' + U.esc(item.name) + '到货">已到货 +</button>' +
        '</div>';
      });
      html += '<div class="fineprint">点「已到货」会记一笔购买（价格可不填，之后在账本补）并自动加库存。如果下单时已经在账本记过这笔购买，这里不用再记。</div>';
      html += '</div>';
    }

    // 库存列表
    html += '<div class="card">' + UI.sectionTitle('inventory', '全部物品', '随时掌握余量');
    C.itemsOrder.forEach(function (id) {
      var item = C.items[id];
      if (item.trackStock === false) return;
      var stock = D.stockShown(id);
      var over = D.stockOver(id);
      var th = S.get().thresholds[id];
      if (th == null) th = item.threshold;
      var lowFlag = !item.disabled && stock <= th;

      if (item.disabled) {
        html += '<div class="inv-row disabled">' +
          '<div class="inv-main"><div class="inv-name">' + (item.emoji || '') + ' ' + U.esc(item.name) +
            ' <span class="pill">' + (item.disabledNote || '已停用') + '</span></div></div></div>';
        return;
      }

      html += '<div class="inv-row' + (lowFlag ? ' low' : '') + '">' +
        '<div class="inv-main">' +
          '<div class="inv-name">' + (item.emoji || '') + ' ' + U.esc(item.name) + '</div>' +
          '<div class="inv-stock">' + stockLine(item, stock) +
            '<span class="muted small"> · 阈值 ' + U.num(th) + '</span>' +
            (over ? '<span class="over-note">超出记录 ' + U.num(over) + '</span>' : '') + '</div>' +
        '</div>' +
        '<div class="inv-ctrl">' +
          '<button class="round" data-adjust="' + id + '" data-dir="-1" aria-label="减少' + U.esc(item.name) + '库存">−</button>' +
          '<button class="round" data-adjust="' + id + '" data-dir="1" aria-label="增加' + U.esc(item.name) + '库存">＋</button>' +
          '<button class="round set" data-set="' + id + '" aria-label="设定' + U.esc(item.name) + '库存">改</button>' +
        '</div>' +
      '</div>';
    });
    html += '<div class="fineprint">＋/− 和「改」只校准这里的余量，不记账；买东西请在账本记一笔购买，会自动加库存。超出记录是指打过卡但没记购买，点「改」填真实余量即可校准。' +
      '米饭、青菜、鸡排沙拉按现买 / 外卖处理，不追踪库存，花费仍记在账本。</div>';
    html += '<button class="btn btn-ghost wide" data-action="reinit-stock">重新盘点库存</button>';
    html += '</div>';

    container.innerHTML = html;
    bind(container, low);
  }

  function bind(container, low) {
    container.querySelectorAll('[data-adjust]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-adjust');
        var dir = parseInt(btn.getAttribute('data-dir'), 10);
        var v = Math.max(0, D.stockShown(id) + dir * stepOf(id));
        D.setAnchor(id, v);
        render(container);
        if (App.refreshChrome) App.refreshChrome();
      });
    });

    container.querySelectorAll('[data-set]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-set');
        openSetStock(id, container);
      });
    });

    container.querySelectorAll('[data-arrive]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openArrive(btn.getAttribute('data-arrive'), container);
      });
    });

    container.querySelectorAll('[data-shopnote]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var id = inp.getAttribute('data-shopnote');
        S.get().shoppingNotes[id] = inp.value;
        S.save();
      });
    });

    var reinit = container.querySelector('[data-action="reinit-stock"]');
    if (reinit) reinit.addEventListener('click', function () {
      if (App.startStockSetup) App.startStockSetup(function () { render(container); if (App.refreshChrome) App.refreshChrome(); });
    });
  }

  // 盘点：把这个物品的余量直接设定为 v（从此刻起重新累计）。
  function openSetStock(id, container) {
    var item = C.items[id];
    var cur = D.stockShown(id);
    UI.openModal({
      title: '盘点当前余量：' + item.name,
      body: '<p class="muted">单位：' + item.unit +
        (item.factor > 1 ? '（1 ' + U.esc(shortUnit(item)) + ' = ' + item.factor + ' ' + item.unit + '）' : '') +
        '。填“现在还剩多少”，从此刻起按这个数继续自动扣。</p>' +
        '<input id="set-stock-input" class="input" type="number" step="any" min="0" value="' + U.num(cur) + '">',
      actions: [
        { label: '取消' },
        { label: '保存', primary: true, onClick: function (root) {
            var v = parseFloat(root.querySelector('#set-stock-input').value);
            if (isNaN(v) || v < 0) { UI.toast('请输入不小于 0 的数字'); return true; }
            D.setAnchor(id, v);
            UI.toast('已更新库存');
            render(container);
            if (App.refreshChrome) App.refreshChrome();
          } }
      ]
    });
  }

  // 到货：记一笔购买（可无价格），库存与账本同步。
  function openArrive(id, container) {
    var item = C.items[id];
    var sug = D.suggestedPurchase(id);
    var unit = shortUnit(item);
    UI.openModal({
      title: '到货入库：' + item.name,
      body: '<p class="muted small">这里记一笔购买会同时进入账本并加库存；价格可以先不填，之后在账本里补。</p>' +
        '<label class="field">到货数量（' + U.esc(item.purchaseUnit) + '）' +
          '<input id="arrive-qty" class="input" type="number" step="any" min="0" value="' + U.num(sug.buyQty) + '"></label>' +
        '<label class="field">总价 ¥（可不填）' +
          '<input id="arrive-price" class="input" type="number" step="0.01" placeholder="之后可在账本补填"></label>',
      actions: [
        { label: '取消' },
        { label: '记入库存', primary: true, onClick: function (root) {
            var qty = parseFloat(root.querySelector('#arrive-qty').value);
            if (isNaN(qty) || qty <= 0) { UI.toast('请输入数量'); return true; }
            var price = parseFloat(root.querySelector('#arrive-price').value);
            var baseQty = qty * item.factor;
            var hasPrice = isFinite(price) && price > 0;
            S.get().purchases.push({
              id: S.uid(), itemId: id, date: U.todayISO(), place: '',
              totalQty: qty, factor: item.factor, baseQty: baseQty,
              totalPrice: hasPrice ? U.round2(price) : null,
              unitPrice: hasPrice ? U.round2(price / baseQty) : null,
              note: '库存页到货补记', createdAt: Date.now()
            });
            S.save();
            UI.toast('已加库存' + (hasPrice ? '' : '，价格可在账本补填'));
            render(container);
            if (App.refreshChrome) App.refreshChrome();
          } }
      ]
    });
  }

  App.views = App.views || {};
  App.views.inventory = { render: render };
})();
