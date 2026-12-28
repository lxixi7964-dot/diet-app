/* 库存只表示此刻余量。盘点不生成现金记录，到货复用唯一的采购入口。 */
(function (A) {
  'use strict';
  const { store: S, domain: D, config: C, utils: U, ui: UI } = A;
  const { button, heading, icon, number, form, commit } = UI;
  const { esc } = U;
  const tracked = C.itemsOrder.filter(id => C.items[id].trackStock !== false && !C.items[id].disabled);

  function current(id) {
    const item = C.items[id];
    if (item.disabled) return `<div class="item">${esc(item.name)}　<small>${esc(item.disabledNote)}</small></div>`;
    const n = D.stockShown(id), over = D.stockOver(id), threshold = S.get().thresholds[id];
    const low = n <= threshold && (!D.supplementItem(id) || S.get().supplementReminders);
    const unit = item.purchaseUnit.split('(')[0];
    return `<div class="stock item">
      <div><b>${esc(item.name)}</b>
        <p class="${low ? 'warning' : ''}">剩 ${n} ${item.unit}
          ${item.factor > 1 ? ' ≈ ' + U.num(n / item.factor) + ' ' + unit : ''} · 阈值 ${threshold}</p>
        ${over ? `<small>已用超出记录 ${over} ${item.unit}</small>` : ''}</div>
      <div class="controls">
        ${button('adjust-stock', '减少' + item.name + '库存', 'minus', 'only soft', { id, n: -1 })}
        ${button('adjust-stock', '增加' + item.name + '库存', 'add', 'only soft', { id, n: 1 })}
        ${button('edit-stock', '设定' + item.name + '库存与阈值', 'edit', 'only plain', { id })}
      </div></div>`;
  }

  function suggestion(row) {
    const item = C.items[row.id], sug = D.suggestedPurchase(row.id);
    const note = S.get().shoppingNotes[row.id];
    return `<div class="item">
      <div class="split"><b>${item.name}</b><span class="tag">剩 ${row.stock} ${item.unit}</span></div>
      <p>建议买 ${sug.buyQty} ${sug.buyUnit} · ${sug.estCost == null ? '单价未填写' : '约 ' + U.amount(sug.estCost)}</p>
      ${note ? `<p class="note">${esc(note)}</p>` : ''}
      <div class="split">${button('shop-note', note ? '编辑备注' : '购物备注', 'note', 'text', { id: row.id })}
        ${button('arrival', '到货入库', 'add', 'soft', { id: row.id })}</div></div>`;
  }

  function render(d) {
    const low = D.lowStockItems();
    return `${UI.lead('库存', null, UI.link('health', d, '返回健康', 'left'), '当前余量 · ' + U.todayISO())}
      <div class="subnav">
        ${button('jump-stock', '待买清单 · ' + low.length, 'cart')}
        ${button('new-purchase', '记采购', 'add')}
      </div>
      <div class="columns"><div class="stack">
        <section class="panel">
          ${heading('inventory', '全部物品', button('setup-stock', '批量盘点', 'edit', 'text mini'))}
          <p class="hint">加减和盘点只校准当前余量，购物请记采购。鸡排沙拉、青菜和米饭只记费用。</p>
          ${!S.get().onboarded ? button('setup-stock', '首次录入库存', 'add', 'primary wide') : ''}
          ${C.itemsOrder.filter(id => C.items[id].trackStock !== false).map(current).join('')}
        </section></div>
        <div class="stack">
          <section class="panel" id="shopping" tabindex="-1">
            ${heading('cart', '待买清单', `<span class="count">${low.length} 项</span>`)}
            <p class="hint">按原计划约 10 天的用量估算。到货会同时记入账本，已经记过的采购无需再录。</p>
            ${button('new-purchase', '记一次采购', 'add', 'primary wide')}
            ${low.map(suggestion).join('') || UI.empty('check', '目前没有待补货的物品')}
          </section>
          ${UI.link('ledger', U.todayISO(), '查看账本与最近单价', 'ledger', 'surface wide')}
        </div>
      </div>`;
  }

  function batch(threshold) {
    const inputs = tracked.map(id => number(id, C.items[id].name + '（' + C.items[id].unit + '）',
      threshold ? S.get().thresholds[id] : D.stockShown(id), 1000000, 'any', 0, true));
    form({ title: threshold ? '低库存提醒阈值' : '盘点当前库存',
      body: `<p class="hint">${threshold ? '余量降到阈值时，物品会进入待买清单。' :
        '填现在的真实余量，保存后从今天继续累计。不会新增支出。'}</p><div class="pair">${inputs.join('')}</div>`,
      save(f) {
        commit(s => {
          for (const id of tracked) {
            if (threshold) s.thresholds[id] = +f[id];
            else D.setAnchor(id, +f[id]);
          }
          if (!threshold) s.onboarded = true;
        });
      } });
  }

  Object.assign(A.actions, {
    'jump-stock'() {
      const target = document.getElementById('shopping');
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    },
    'adjust-stock'(b) {
      const { id, n } = b.dataset;
      commit(s => { D.setAnchor(id, Math.max(0, D.stockShown(id) + Number(n))); s.onboarded = true; }, '已校准库存');
    },
    'edit-stock'(b) {
      const { id } = b.dataset, item = C.items[id];
      form({ title: '盘点 · ' + item.name, body:
        number('qty', '当前余量（' + item.unit + '）', D.stockShown(id), 1000000, 'any', 0, true) +
        number('threshold', '提醒阈值（' + item.unit + '）', S.get().thresholds[id], 1000000, 'any', 0, true) +
        '<p class="hint">填当前真实余量。早于本次盘点的变动不会影响新余量。</p>',
        save(f) {
          commit(s => {
            if (+f.qty !== D.stockShown(id) || D.stockOver(id)) D.setAnchor(id, +f.qty);
            s.onboarded = true;
            s.thresholds[id] = +f.threshold;
          });
        } });
    },
    'shop-note'(b) {
      const { id } = b.dataset;
      form({ title: C.items[id].name + ' · 购物备注', body: UI.area('note', '地点或其他说明', S.get().shoppingNotes[id]),
        save(f) { commit(s => { s.shoppingNotes[id] = f.note; }); } });
    },
    'setup-stock': () => batch(false),
    thresholds: () => batch(true),
    arrival: b => A.views.ledger.purchaseForm(U.todayISO(), null, b.dataset.id)
  });
  A.views.inventory = { render };
})(window.App);
