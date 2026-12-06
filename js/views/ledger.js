/* views/ledger.js — 记购买、自动算单价、每日/每月花费 */
(function () {
  'use strict';
  var App = window.App;
  var C = App.config, U = App.utils, S = App.store, D = App.domain, UI = App.ui;

  var PLACES = ['', '淘宝', '京东', '拼多多', '超市', '其他'];

  function render(container) {
    var today = U.todayISO();
    var state = S.get();
    var monthKey = today.slice(0, 7);

    var monthPurchases = state.purchases.filter(function (p) { return String(p.date).slice(0, 7) === monthKey; });
    var monthTotal = monthPurchases.reduce(function (a, p) { return a + (p.totalPrice || 0); }, 0);
    var dayOfMonth = U.parseISO(today).getDate();
    var avgPerDay = dayOfMonth > 0 ? monthTotal / dayOfMonth : 0;

    var html = '<div class="day-head compact"><div class="day-top"><div class="day-title-group">' +
      '<h1 class="day-date">饮食账本</h1><div class="day-sub">清楚记录每一笔投入</div></div></div></div>';

    // 汇总
    html += '<div class="card stat-card">' +
      '<div class="stat"><div class="stat-num">' + U.money(monthTotal) + '</div><div class="muted small">本月采购总额</div></div>' +
      '<div class="stat"><div class="stat-num">' + U.money(avgPerDay) + '</div><div class="muted small">本月日均（已过 ' + dayOfMonth + ' 天）</div></div>' +
      '</div>';

    // 单价速查
    var priceRows = '';
    C.itemsOrder.forEach(function (id) {
      var p = D.priceOf(id);
      if (p == null) return;
      var item = C.items[id];
      priceRows += '<div class="price-row"><span>' + (item.emoji || '') + ' ' + U.esc(item.name) + '</span>' +
        '<b>' + U.money(p) + ' / ' + item.unit + '</b></div>';
    });
    html += '<div class="card">' + UI.sectionTitle('price', '单价速查', '按最近一次购买计算') +
      (priceRows || '<div class="muted small">还没有购买记录，先记一次就能算单价。</div>') +
      (priceRows ? '<div class="fineprint">每勺蛋白粉 / 每份肌酸 / 每根鸭腿等，都按最近一次购买算。</div>' : '') +
      '</div>';

    // 新增购买
    html += '<div class="card">' + UI.sectionTitle('receipt', '记一次购买', '自动计算并更新库存') +
      '<label class="field">物品' +
        '<select id="lp-item" class="input"><option value="">选择物品</option>' +
        C.itemsOrder.filter(function (id) { return !C.items[id].disabled; }).map(function (id) {
          return '<option value="' + id + '">' + C.items[id].name + '</option>';
        }).join('') +
        '</select></label>' +
      '<div class="field-hint" id="lp-unit">数量单位会随物品变化</div>' +
      '<label class="field">购买日期<input type="date" id="lp-date" class="input" value="' + today + '"></label>' +
      '<label class="field">在哪买<select id="lp-place" class="input">' +
        PLACES.map(function (p) { return '<option value="' + p + '">' + (p || '（可不填）') + '</option>'; }).join('') +
        '</select></label>' +
      '<div class="two-col">' +
        '<label class="field">总价 ¥<input type="number" step="0.01" id="lp-price" class="input" placeholder="如 300"></label>' +
        '<label class="field">买了多少<input type="number" step="any" id="lp-qty" class="input" placeholder="如 30"></label>' +
      '</div>' +
      '<label class="field">备注<input type="text" id="lp-note" class="input" placeholder="可选"></label>' +
      '<button class="btn btn-primary wide" data-action="add-purchase">记录购买（自动加库存）</button>' +
      '</div>';

    // 购买记录
    html += '<div class="card">' + UI.sectionTitle('history', '购买记录', '按时间倒序');
    var list = state.purchases.slice().sort(function (a, b) {
      if (a.date === b.date) return 0;
      return a.date < b.date ? 1 : -1;
    });
    if (!list.length) {
      html += '<div class="muted small">还没有记录。</div>';
    } else {
      list.forEach(function (p) {
        var item = C.items[p.itemId];
        if (!item) return;
        var priceTxt = p.totalPrice ? U.money(p.totalPrice) : '金额未填';
        var unitTxt = p.unitPrice ? '单价 ' + U.money(p.unitPrice) + '/' + item.unit : '单价未录入';
        html += '<div class="purchase-row">' +
          '<div class="purchase-main">' +
            '<div class="purchase-name">' + U.esc(item.name) +
              (p.place ? ' <span class="pill">' + U.esc(p.place) + '</span>' : '') + '</div>' +
            '<div class="muted small">' + U.esc(p.date) + ' · ' + U.num(p.totalQty) + ' ' + item.purchaseUnit +
              ' · ' + priceTxt + ' · ' + unitTxt + '</div>' +
            (p.note ? '<div class="muted small">' + U.esc(p.note) + '</div>' : '') +
          '</div>' +
          '<div class="purchase-ctrl">' +
            '<button class="round" data-edit="' + p.id + '" aria-label="修改这笔' + U.esc(item.name) + '购买">改</button>' +
            '<button class="round danger" data-del="' + p.id + '" aria-label="删除这笔' + U.esc(item.name) + '购买">删</button>' +
          '</div>' +
        '</div>';
      });
    }
    html += '</div>';

    container.innerHTML = html;
    bind(container);
  }

  function bind(container) {
    var sel = container.querySelector('#lp-item');
    var unitHint = container.querySelector('#lp-unit');
    if (sel) sel.addEventListener('change', function () {
      var id = sel.value;
      if (!id) { unitHint.textContent = '数量单位会随物品变化'; return; }
      var item = C.items[id];
      unitHint.textContent = '数量单位：' + item.purchaseUnit +
        (item.factor !== 1 ? '（自动换算：1 ' + item.purchaseUnit + ' = ' + item.factor + ' ' + item.unit + '）' : '');
    });

    var addBtn = container.querySelector('[data-action="add-purchase"]');
    if (addBtn) addBtn.addEventListener('click', function () {
      var id = container.querySelector('#lp-item').value;
      var date = container.querySelector('#lp-date').value || U.todayISO();
      var place = container.querySelector('#lp-place').value;
      var price = parseFloat(container.querySelector('#lp-price').value);
      var qty = parseFloat(container.querySelector('#lp-qty').value);
      var note = container.querySelector('#lp-note').value.trim();
      if (!id) { UI.toast('请选择物品'); return; }
      if (isNaN(price) || price <= 0) { UI.toast('请输入总价'); return; }
      if (isNaN(qty) || qty <= 0) { UI.toast('请输入购买数量'); return; }
      var item = C.items[id];
      var baseQty = qty * item.factor;
      pushPurchase({
        id: S.uid(), itemId: id, date: date, place: place,
        totalPrice: U.round2(price), totalQty: qty, factor: item.factor,
        baseQty: baseQty, unitPrice: U.round2(price / baseQty), note: note,
        createdAt: Date.now()
      });
      UI.toast('已记录，库存已加');
      render(container);
      if (App.refreshChrome) App.refreshChrome();
    });

    container.querySelectorAll('[data-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () { openEdit(btn.getAttribute('data-edit'), container); });
    });
    container.querySelectorAll('[data-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del');
        UI.confirm('删除这笔记录？', '删除后这笔购买不再计入花费，库存也会相应减少。', function () {
          S.get().purchases = S.get().purchases.filter(function (p) { return p.id !== id; });
          S.save();
          render(container);
          if (App.refreshChrome) App.refreshChrome();
        }, '删除');
      });
    });
  }

  function pushPurchase(p) { S.get().purchases.push(p); S.save(); }

  function openEdit(pid, container) {
    var state = S.get();
    var p = state.purchases.find(function (x) { return x.id === pid; });
    if (!p) return;
    var item = C.items[p.itemId];
    UI.openModal({
      title: '修改：' + item.name,
      body:
        '<label class="field">购买日期<input type="date" id="ed-date" class="input" value="' + p.date + '"></label>' +
        '<div class="two-col">' +
          '<label class="field">总价 ¥<input type="number" step="0.01" id="ed-price" class="input" placeholder="可不填" value="' + (p.totalPrice != null ? p.totalPrice : '') + '"></label>' +
          '<label class="field">数量(' + item.purchaseUnit + ')<input type="number" step="any" id="ed-qty" class="input" value="' + p.totalQty + '"></label>' +
        '</div>' +
        '<label class="field">在哪买<input type="text" id="ed-place" class="input" value="' + U.esc(p.place || '') + '"></label>' +
        '<label class="field">备注<input type="text" id="ed-note" class="input" value="' + U.esc(p.note || '') + '"></label>',
      actions: [
        { label: '取消' },
        { label: '保存', primary: true, onClick: function (root) {
            var date = root.querySelector('#ed-date').value || p.date;
            var price = parseFloat(root.querySelector('#ed-price').value);
            var qty = parseFloat(root.querySelector('#ed-qty').value);
            if (isNaN(qty) || qty <= 0) { UI.toast('数量无效'); return true; }
            var hasPrice = isFinite(price) && price > 0;
            var baseQty = qty * item.factor;
            p.date = date;
            p.totalQty = qty;
            p.baseQty = baseQty;
            p.totalPrice = hasPrice ? U.round2(price) : null;
            p.unitPrice = hasPrice ? U.round2(price / baseQty) : null;
            p.place = root.querySelector('#ed-place').value;
            p.note = root.querySelector('#ed-note').value.trim();
            S.save();
            UI.toast('已更新');
            render(container);
            if (App.refreshChrome) App.refreshChrome();
          } }
      ]
    });
  }

  App.views = App.views || {};
  App.views.ledger = { render: render };
})();
