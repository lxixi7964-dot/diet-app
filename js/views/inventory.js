/* views/inventory.js — 库存、低库存红色提醒、待买清单、手动加减/设定 */
(function () {
  'use strict';
  var App = window.App;
  var C = App.config, U = App.utils, S = App.store, D = App.domain, UI = App.ui;

  function stepOf(id) { return id === 'rice' ? 0.5 : 1; }

  function render(container) {
    var low = D.lowStockItems();
    var html = '<div class="day-head compact"><div class="day-top"><div class="day-title-group">' +
      '<div class="eyebrow">PANTRY</div><div class="day-date">库存管理</div><div class="day-sub">自动扣减，及时补货</div></div>' +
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
              '<span class="low-badge">剩 ' + U.num(row.stock) + ' ' + item.unit + '</span></div>' +
            '<div class="muted small">阈值 ' + U.num(row.threshold) + ' ' + item.unit +
              ' · 建议买 <b>' + U.num(sug.buyQty) + ' ' + U.esc(sug.buyUnit) + '</b>' +
              (sug.estCost != null ? ' · 约 ' + U.money(sug.estCost) : ' · 单价未录入') + '</div>' +
            '<input class="input note-input" data-shopnote="' + row.id + '" placeholder="去哪买 / 链接备注（可选）" value="' + U.esc(note) + '">' +
          '</div>' +
          '<button class="btn btn-ghost arrive" data-arrive="' + row.id + '">已到货 +</button>' +
        '</div>';
      });
      html += '<div class="fineprint">网购一般 3 天到货，阈值已按「只够几天」估算；可在设置里改阈值。</div>';
      html += '</div>';
    }

    // 库存列表
    html += '<div class="card">' + UI.sectionTitle('inventory', '全部物品', '随时掌握余量');
    C.itemsOrder.forEach(function (id) {
      var item = C.items[id];
      if (item.trackStock === false) return;
      var stock = D.stockOf(id);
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
          '<div class="inv-stock">剩 <b>' + U.num(stock) + '</b> ' + item.unit +
            '<span class="muted small"> · 阈值 ' + U.num(th) + '</span></div>' +
        '</div>' +
        '<div class="inv-ctrl">' +
          '<button class="round" data-adjust="' + id + '" data-dir="-1">−</button>' +
          '<button class="round" data-adjust="' + id + '" data-dir="1">＋</button>' +
          '<button class="round set" data-set="' + id + '">改</button>' +
        '</div>' +
      '</div>';
    });
    html += '<div class="fineprint">＋/− 为手动增减（收到货或用掉没打勾时用）。记录购买到账本会自动加库存。' +
      '米饭、青菜、鸡排沙拉按现买 / 外卖处理，不追踪库存，花费仍记在账本。</div>';
    html += '<button class="btn btn-ghost wide" data-action="reinit-stock">重新录入初始库存</button>';
    html += '</div>';

    container.innerHTML = html;
    bind(container, low);
  }

  function bind(container, low) {
    container.querySelectorAll('[data-adjust]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-adjust');
        var dir = parseInt(btn.getAttribute('data-dir'), 10);
        var st = S.get();
        st.manualDelta[id] = (st.manualDelta[id] || 0) + dir * stepOf(id);
        S.save();
        render(container);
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
        var id = btn.getAttribute('data-arrive');
        openSetStock(id, container, true);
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

  function openSetStock(id, container, isArrive) {
    var item = C.items[id];
    var cur = D.stockOf(id);
    var sug = D.suggestedPurchase(id);
    var prefill = isArrive ? U.round2(cur + sug.qty) : U.round2(cur);
    UI.openModal({
      title: (isArrive ? '到货增加：' : '设定当前库存：') + item.name,
      body: '<p class="muted">单位：' + item.unit +
        (item.factor > 1 ? '（1 ' + U.esc(item.purchaseUnit) + ' = ' + item.factor + ' ' + item.unit + '）' : '') +
        '。可以直接填“现在还剩多少”。</p>' +
        '<input id="set-stock-input" class="input" type="number" step="any" value="' + prefill + '">',
      actions: [
        { label: '取消' },
        { label: '保存', primary: true, onClick: function (root) {
            var v = parseFloat(root.querySelector('#set-stock-input').value);
            if (isNaN(v)) { UI.toast('请输入数字'); return true; }
            var st = S.get();
            var diff = v - cur;
            st.manualDelta[id] = (st.manualDelta[id] || 0) + diff;
            S.save();
            UI.toast('已更新库存');
            render(container);
            if (App.refreshChrome) App.refreshChrome();
          } }
      ]
    });
  }

  App.views = App.views || {};
  App.views.inventory = { render: render };
})();
