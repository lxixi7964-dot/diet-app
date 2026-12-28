/* 生活账本。采购与普通收支各自只有一个写入位置。 */
(function (A) {
  'use strict';
  const { config: C, utils: U, domain: D, insights: I, ui: UI, store: S } = A;
  const { button, icon, field, select, number, heading, form, commit } = UI;
  const { esc, amount } = U;
  const categories = () => S.get().categories.map(c => [c.id, c.name]);
  const asMoney = n => n == null ? '未记录' : amount(n);
  const price = p => p == null || p <= 0 ? '未填写' : p < 0.01 ? '低于 ¥0.01' : amount(p);
  let filter = 'week', limit = 12;

  function ordinaryForm(d, index, initial = 'expense') {
    const record = index == null ? {} : S.get().money[index];
    form({ title: index == null ? '记一笔' : '编辑收支', body:
      select('kind', '收支类型', { expense: '支出', income: '收入' }, record.kind || initial) +
      field('amount', '金额（元）', record.amount, 'number',
        'inputmode="decimal" min="0.01" max="99999999.99" step="0.01" placeholder="0.00" required autofocus') +
      `<div class="pair">${select('category', '分类', categories(), record.category || (initial === 'income' ? 'cat3' : 'cat0'))}
        ${field('date', '日期', record.date || d, 'date', 'required')}</div>` +
      field('note', '备注 · 可选', record.note) +
      '<p class="hint">要同步增加食材库存，请改用「记采购」。同一笔采购只需录一次。</p>',
      save(f) {
        commit(s => {
          const row = { ...record, id: record.id || S.uid(), date: f.date, amount: U.round2(+f.amount),
            kind: f.kind, category: f.category, note: f.note.trim(), createdAt: record.createdAt ?? Date.now() };
          if (index == null) s.money.push(row);
          else s.money[index] = row;
        }, '已保存' + (f.kind === 'income' ? '收入 ' : '支出 ') + amount(+f.amount));
        if (f.date !== d && A.route().page === 'ledger') A.go('ledger', f.date);
      } });
  }

  function purchaseForm(d, index = null, arrival = '') {
    const p = index == null ? {} : S.get().purchases[index];
    const itemId = p.itemId || arrival || 'egg';
    const list = C.itemsOrder.filter(id => !C.items[id].disabled || id === itemId).map(id => [id, C.items[id].name]);
    if (!Object.hasOwn(C.items, itemId)) list.unshift([itemId, '旧物品 · ' + itemId]);
    const totalQty = p.totalQty ?? (arrival ? D.suggestedPurchase(arrival).buyQty :
      p.baseQty != null ? p.baseQty / (p.factor || C.items[itemId]?.factor || 1) : '');
    form({ title: index != null ? '编辑采购' : arrival ? '到货入库' : '记采购',
      body: `<p class="hint">只记一次，计入「${esc(I.categoryName('cat0'))}」支出。可追踪的物品会按采购日期更新库存。</p>
        ${select('item', '物品', list, itemId)}
        <p data-unit class="hint"></p>
        <div class="pair">${number('qty', '购买数量', totalQty, 1000000, 'any', 0.001, true)}
        ${number('price', '总价（元）· 可选', p.totalPrice || '', 99999999.99, 0.01, 0.01)}</div>
        ${field('date', '购买日期', p.date || d, 'date', 'required')}
        ${field('place', '购买地点 · 可选', p.place, 'text', 'list="shops"')}
        <datalist id="shops"><option>淘宝</option><option>京东</option><option>拼多多</option><option>超市</option></datalist>
        ${field('note', '备注 · 可选', p.note)}
        <p class="hint">早于盘点日的采购不改变当前库存，未来的采购到当天才入库。总价未填写会单独标明。</p>`,
      mount(el) {
        function unit() {
          const item = C.items[el.elements.item.value];
          el.querySelector('[data-unit]').textContent = item ? '数量单位 · ' + item.purchaseUnit +
            (item.factor !== 1 ? '，每单位换算为 ' + item.factor + ' ' + item.unit : '') +
            (item.trackStock === false ? '，不追踪库存' : '') : '旧物品按原换算系数记录';
        }
        el.elements.item.onchange = unit;
        unit();
      },
      save(f) {
        const factor = (p.itemId === f.item && p.factor) || C.items[f.item]?.factor || 1;
        const sameUnits = p.itemId === f.item && +f.qty === totalQty;
        const baseQty = sameUnits && p.baseQty != null ? p.baseQty : +f.qty * factor;
        const totalPrice = f.price ? U.round2(+f.price) : null;
        commit(s => {
          const row = { ...p, id: p.id || S.uid(), date: f.date, itemId: f.item, factor, baseQty, totalQty: +f.qty,
            totalPrice, unitPrice: totalPrice == null ? null : totalPrice / baseQty,
            note: f.note.trim(), place: f.place.trim(), createdAt: p.createdAt ?? Date.now() };
          if (index == null) s.purchases.push(row);
          else s.purchases[index] = row;
          if (C.items[f.item]?.trackStock !== false) s.onboarded = true;
        }, totalPrice == null ? '已记采购，可在账本补填金额' : '采购记录已保存');
        if (f.date !== d && A.route().page === 'ledger') A.go('ledger', f.date);
      } });
  }

  function categoryForm() {
    const list = S.get().categories;
    form({ title: '编辑分类', body: '<p class="hint">改名会同步更新历史分类名称。第一项用于食材采购。</p>' +
      list.map((c, i) => field('cat' + i, i === 0 ? '采购归属分类' : '分类 ' + (i + 1),
        c.name, 'text', 'required maxlength="24"')).join('') +
        field('newName', '新增分类 · 可选', '', 'text', 'maxlength="24"'),
      save(f) {
        const names = list.map((c, i) => UI.required(f['cat' + i]));
        if (f.newName.trim()) names.push(f.newName.trim());
        if (new Set(names).size !== names.length) throw Error('分类名称不能重复。');
        commit(s => { s.categories = names.map((name, i) => ({ id: list[i]?.id || S.uid(), name })); }, '分类已保存');
      } });
  }

  function budgetForm(d) {
    const start = U.weekStart(d), s = S.get();
    form({ title: '设置周预算',
      body: `<p class="hint">每周一开始。预算只扣除已知支出，收入单独显示。留空表示不设置。</p>
        ${number('default', '默认每周预算（元）', s.weeklyBudget, 99999999.99, 0.01)}
        ${number('current', U.md(start) + ' 起这周单独预算（优先）', s.budgets[start], 99999999.99, 0.01)}`,
      save(f) {
        commit(state => {
          state.weeklyBudget = UI.value(f.default);
          if (f.current === '') delete state.budgets[start];
          else state.budgets[start] = +f.current;
        }, '预算已保存');
      } });
  }

  function entry(row) {
    const p = row.item;
    const purchase = row.kind === 'purchase';
    const income = row.kind === 'income';
    const item = Object.hasOwn(C.items, p.itemId) ? C.items[p.itemId] : null;
    const name = purchase ? item?.name || '旧采购' : income ? '收入' : I.categoryName(row.category);
    const attrs = { kind: row.kind, index: row.index };
    const details = purchase ? `<small>${esc(p.totalQty ?? p.baseQty)} ${esc(p.totalQty == null ? item?.unit : item?.purchaseUnit)}
      · 单价${price(p.unitPrice)}${item ? ' / ' + item.unit : ''} ${esc(p.place)}</small>` : '';
    return `<div class="entry item"><div class="grow">
      <div class="split"><b>${esc(name)}</b>
        <b class="${income ? 'em' : ''}">${income ? '+' : ''}${amount(row.amount)}</b></div>
      <small>${row.date} · ${purchase ? '采购 · ' + esc(I.categoryName('cat0')) : income ? esc(I.categoryName(row.category)) : '支出'}</small>
      ${details}${p.note ? `<p class="note">${esc(p.note)}</p>` : ''}
      </div><div class="controls">
        ${button('edit-entry', '编辑' + name, 'edit', 'only plain', attrs)}
        ${button('delete-entry', '删除' + name, 'trash', 'only plain red', attrs)}
      </div></div>`;
  }

  function render(d) {
    const rows = I.entries(), week = U.period(d, 'week'), month = U.period(d, 'month');
    const w = I.totals(rows.filter(row => week.includes(row.date)));
    const m = I.totals(rows.filter(row => month.includes(row.date)));
    const { limit: budget, balance } = I.budget(d, w);
    const today = U.todayISO();
    const daysPassed = today < month[0] ? 0 : today >= month.at(-1) ? month.length : +today.slice(8);
    const known = I.totals(rows.filter(row => month.includes(row.date) && row.date <= today)).shopping;
    const range = U.period(d, filter);
    const list = filter === 'all' ? rows : rows.filter(row => range.includes(row.date));
    const history = list.slice(0, limit).map(entry).join('');
    return `${UI.lead('生活账本', d, button('add-money', '记一笔', 'add', 'primary'))}
      <div class="subnav">${button('new-purchase', '记采购', 'cart') + button('add-income', '记收入', 'add') +
        button('categories', '分类', 'price')}</div>
      <div class="columns ledger-grid">
        <div class="stack">
          <section class="panel feature">
            ${heading('ledger', '本周余额', button('budget', '设置预算', 'edit', 'text mini'))}
            <strong class="big">${budget == null ? '未设置预算' : amount(balance)}</strong>
            <p class="hint">${U.rangeLabel(week[0], week.at(-1))}${budget == null ? '' : ' · 预算 ' + amount(budget)}</p>
            ${budget > 0 ? `<progress aria-label="本周预算已用" value="${Math.min(w.expense || 0, budget)}" max="${budget}"></progress>` : ''}
            <div class="stat-pair"><div><small>本周支出</small><strong>${w.expense == null && w.missing ? '未填写' : asMoney(w.expense)}</strong></div>
              <div><small>本周收入</small><strong>${asMoney(w.income)}</strong></div></div>
            ${w.missing ? `<p class="warning">有 ${w.missing} 笔采购金额未填写，余额暂未扣除。</p>` : ''}
          </section>
          <section class="panel">${heading('price', '本周支出分类')}
            ${w.categories.map(c => `<div class="category">
              <div class="split"><b>${esc(I.categoryName(c.category))}</b><span>${amount(c.amount)}</span></div>
              ${w.expense && c.amount != null ? `<progress aria-label="分类支出占比" value="${c.amount}" max="${w.expense}"></progress>` : ''}
              ${c.missing ? `<small>另有 ${c.missing} 笔金额未填写</small>` : ''}</div>`).join('') ||
            UI.empty('receipt', '本周还没有支出记录')}
          </section>
          <section class="panel">
            ${heading('cart', +d.slice(5, 7) + ' 月采购')}
            <div class="stat-pair"><div><small>本月已填总额</small><strong>${m.shopping == null && m.missing ? '未填写' : asMoney(m.shopping)}</strong></div>
              <div><small>日均 · 已过 ${daysPassed} 天</small><strong>${daysPassed && known != null ? amount(known / daysPassed) : '未记录'}</strong></div></div>
            ${m.missing ? `<p class="hint">未包含 ${m.missing} 笔未填金额的采购。</p>` : ''}
            <details data-state="prices"><summary>单价速查 ${icon('down')}</summary>
              <p class="hint">按最近一次有价格的采购换算。</p>
              ${C.itemsOrder.filter(id => !C.items[id].disabled).map(id =>
                `<div class="split item"><span>${C.items[id].name}</span><span>${price(D.priceOf(id))} / ${C.items[id].unit}</span></div>`).join('')}
            </details>
          </section>
        </div>
        <section class="panel">${heading('receipt', '收支明细', `<small>${list.length} 笔</small>`)}
          ${UI.segment('明细范围', { day: '当日', week: '本周', month: '本月', all: '全部' }, filter, 'filter-money')}
          ${history || UI.empty('ledger', '这里还没有记录', '普通支出、收入和采购会一起显示。', button('add-money', '记一笔', 'add'))}
          ${list.length > limit ? button('more-money', '查看更多', 'down', 'soft wide') : ''}
        </section>
      </div>`;
  }

  Object.assign(A.actions, {
    'filter-money'(b) { filter = b.dataset.value; limit = 12; A.redraw(); },
    'more-money'() { limit += 12; A.redraw(); },
    'add-money': (_, d) => ordinaryForm(d, null),
    'add-income': (_, d) => ordinaryForm(d, null, 'income'),
    'new-purchase': (_, d) => purchaseForm(A.route().page === 'inventory' ? U.todayISO() : d),
    categories: categoryForm, budget: (_, d) => budgetForm(d),
    'edit-entry'(b, d) {
      const { kind, index } = b.dataset;
      if (kind === 'purchase') purchaseForm(d, +index);
      else ordinaryForm(d, +index);
    },
    'delete-entry'(b) {
      const { kind, index } = b.dataset;
      const key = kind === 'purchase' ? 'purchases' : 'money';
      const row = S.get()[key][+index];
      const message = row.date + ' · ' + amount(key === 'money' ? row.amount : row.totalPrice) +
        (kind === 'purchase' ? '。将按盘点日期重算库存与支出。' : '。删除后将更新汇总。');
      UI.confirm('删除这笔记录？', message, () => commit(s => {
        s[key].splice(+index, 1);
        if (kind === 'purchase') s.money = s.money.filter(m => m.purchaseId !== row.id);
      }, '已删除一笔记录'), '删除', true);
    }
  });
  A.views.ledger = { render, purchaseForm };
})(window.App);
