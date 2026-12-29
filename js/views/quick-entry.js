/* 新收支的触控面板。编辑已有收支、采购和库存调整仍使用各自的表单。 */
(function (A) {
  'use strict';
  const { store:S, utils:U, cash, ui:UI } = A;
  const { esc, amount } = U;
  const digits = ['1','2','3','back','4','5','6','+','7','8','9','-','C','0','.','='];
  const labels = {back:'退格','+':'+ 加','-':'− 减','C':'C 清空金额','.':'. 小数点','=':'= 合计'};
  const symbols = {'-':'−','back':UI.icon('backspace')};
  const icons = { cat0:'meal',cat1:'bag',cat2:'transit',cat3:'more' };

  function form(date,initial,previous) {
    const list = S.get().categories;
    const start = previous?.category || (initial==='income' ? 'cat3':'cat0');
    const selected = list.find(row=>row.id===start) || list[0];
    const last = previous ? previous.amount.toFixed(2) : '';
    const categories = list.map(({id,name}) =>
      `<button type="button" data-category="${esc(id)}" aria-pressed="${id===selected.id}">
        ${UI.icon(Object.hasOwn(icons,id) ? icons[id] : 'price')}<span>${esc(name)}</span></button>`).join('');
    const keys = digits.map(k =>
      `<button type="button" data-key="${k}" aria-label="${labels[k]||k}">${symbols[k]||k}</button>`).join('');
    UI.form({ title:previous ? '再记一笔' : '记一笔', submit:'保存', layout:'cash',
      body:`<div class="cash-editor">
          ${UI.segment('收支类型',{expense:'支出',income:'收入'},initial,'cash-kind')}
          <input name="kind" type="hidden" value="${initial}">
          <div class="cash-total">
            <label><span aria-hidden="true">¥</span><input type="text" name="amount" value="${last}" maxlength="96"
              inputmode="none" spellcheck="false" aria-label="金额（元），支持加减" placeholder="0.00"></label>
            <output aria-live="polite" data-sum></output>
          </div>
          <div class="cash-categories" role="group" aria-label="分类">${categories}</div>
          <p class="selected-category" hidden></p>
          <input name="category" type="hidden" value="${esc(selected.id)}">
          <div class="cash-fields">
            <input type="text" name="note" aria-label="备注" value="${esc(previous?.note || '')}" placeholder="添加备注">
            <input type="date" name="date" aria-label="日期" value="${date}" min="1000-01-01" max="9999-12-31" required>
          </div>
          <div class="cash-pad" role="group" aria-label="数字键盘">${keys}</div>
          <small>食材入库请用「记采购」，支出会自动计入。</small>
        </div>`,
      mount(el) {
        const input=el.elements.amount;
        if (matchMedia('(pointer:fine)').matches) input.autofocus = true;
        function describeCategory(name) {
          const caption = el.querySelector('.selected-category');
          caption.hidden = name.length <= 5;
          caption.textContent = caption.hidden ? '' : '已选分类 · '+name;
        }
        describeCategory(selected.name);
        function summary() {
          const output=el.querySelector('[data-sum]');
          const text=input.value;
          el.querySelector('[role=alert]').hidden=true;
          input.classList.toggle('small-amount',text.length>10);
          let preview='';
          try {
            if (/[+−-]/.test(text)) preview='合计 '+amount(cash.cents(text)/100);
          } catch { /* 正在输入，在提交或合计时统一提示。 */ }
          output.textContent=preview;
        }
        function press(key) {
          try {
            input.value=cash.key(input.value,key);
            input.dispatchEvent(new Event('input',{bubbles:true}));
            input.scrollLeft=input.scrollWidth;
          } catch (err) { UI.problem(err); }
        }
        el.addEventListener('click',event=>{
          const key=event.target.closest('[data-key]');
          if (key) press(key.dataset.key);
          const category=event.target.closest('[data-category]');
          if (!category) return;
          el.elements.category.value=category.dataset.category;
          describeCategory(category.querySelector('span').textContent);
          for (const b of el.querySelectorAll('[data-category]')) b.setAttribute('aria-pressed',String(b===category));
          el.closest('dialog').dataset.dirty='true';
        });
        el.addEventListener('keydown',event=>{
          if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
          if (event.target.matches('input') && event.target!==input) return;
          if (event.key==='=' || (event.target!==input && /^[\d.+-]$/.test(event.key))) {
            event.preventDefault();
            press(event.key);
            input.focus({preventScroll:true});
          } else if (event.target!==input && event.key==='Backspace') {
            event.preventDefault(); press('back');
          }
        });
        input.addEventListener('input',summary);
        summary();
        requestAnimationFrame(()=>{
          if (input.isConnected && document.activeElement===input) input.select();
          const active=el.querySelector('[data-category][aria-pressed=true]');
          if (active?.isConnected) active.parentElement.scrollLeft=Math.max(0,active.offsetLeft-10);
        });
      },
      save(f) {
        const value=cash.cents(f.amount)/100;
        if (!U.validDate(f.date) || !list.some(c=>c.id===f.category) || !['expense','income'].includes(f.kind)) {
          throw Error('请核对日期、分类和收支类型。');
        }
        UI.commit(s=>s.money.push({ id:S.uid(), date:f.date, amount:value, kind:f.kind,
          category:f.category, note:f.note.trim(), createdAt:Date.now() }),
          '已保存'+(f.kind==='income'?'收入 ':'支出 ')+amount(value));
        if (f.date!==date && A.route().page==='ledger') A.go('ledger',f.date);
      }
    });
  }

  A.actions['cash-kind']=b=>{
    const before=A.motion.segmentPositions();
    b.form.elements.kind.value=b.dataset.value;
    b.closest('dialog').dataset.dirty='true';
    for (const item of b.parentElement.querySelectorAll('button')) item.setAttribute('aria-pressed',String(item===b));
    A.motion.moveSegments(before);
  };
  A.actions['repeat-entry']=(b,d)=>{
    const item=S.get().money[+b.dataset.index];
    if (!item || item.purchaseId) throw Error('请从收支明细选择一笔普通记录。');
    form(d,item.kind,item);
  };
  A.quickEntry = { form };
})(window.App);
