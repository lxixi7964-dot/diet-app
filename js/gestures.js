/* 滑动只提供快捷方式。点击、键盘和表单始终走同一业务操作。 */
(function (A) {
  'use strict';
  const { motion: M, ui: UI, utils: U } = A;
  const dock = document.getElementById('tabbar');
  const sheet = document.getElementById('sheet');
  const view = document.getElementById('view');
  let pointer, opened, suppressUntil = 0;
  const clamp = (value, max) => U.clamp(value, 0, max);
  const liftDelay = 410;

  function closeTools() {
    if (!opened) return;
    const { row, tools } = opened;
    row.classList.remove('swiped','settled');
    row.style.removeProperty('min-height');
    for (const child of row.children) child.inert = false;
    row.style.removeProperty('--reveal');
    tools.remove();
    opened = null;
  }
  function reveal(row) {
    if (opened?.row === row) return opened;
    closeTools();
    const { date, id } = row.querySelector('.row-text').dataset;
    const tools = document.createElement('div');
    tools.className = 'swipe-tools';
    tools.setAttribute('role','group');
    tools.setAttribute('aria-label','任务操作');
    const operations = [['edit-event','编辑','edit']];
    if (row.classList.contains('pending')) {
      operations.push(['defer-event','延期','clock'], ['skip-event','跳过','skip']);
    }
    tools.innerHTML = operations.map(([action,label,icon]) =>
      UI.button(action,label,icon,'plain',{ date,id })).join('');
    row.style.minHeight = row.offsetHeight+'px';
    row.append(tools);
    row.classList.add('swiped');
    return opened = { row, tools, width:tools.offsetWidth };
  }
  function orderRows(p) {
    if (pointer !== p || p.kind !== 'row' || p.intent || !p.target.isConnected || opened) return;
    p.intent = 'order';
    p.rows = [...view.querySelectorAll('.priorities > :is(.focus,.empty-focus)')];
    p.from = p.to = p.rows.indexOf(p.target);
    p.boxes = p.rows.map(row => row.getBoundingClientRect());
    p.target.classList.add('lifted');
    p.target.setPointerCapture?.(p.id);
    // 仅长按触发后才拦截垂直手势。平常可直接从任务上滚动页面。
    p.prevent = e => { if (e.cancelable) e.preventDefault(); };
    window.addEventListener('touchmove', p.prevent, { passive:false });
  }
  function drag(p, dy) {
    const box = p.boxes[p.from];
    const min = p.boxes[0].top-box.top, max = p.boxes.at(-1).bottom-box.bottom;
    const y = U.clamp(dy, min-8, max+8);
    p.target.style.setProperty('--shift', y+'px');
    const point = box.top + box.height/2 + dy;
    p.to = p.boxes.findIndex(b => point < b.bottom);
    if (p.to < 0) p.to = p.rows.length-1;
    for (const [i,row] of p.rows.entries()) {
      if (p.from === i) continue;
      const delta = i >= p.to && i < p.from ? box.height : i <= p.to && i > p.from ? -box.height : 0;
      row.style.setProperty('--shift', delta+'px');
    }
  }
  function drop(p, commit) {
    window.removeEventListener('touchmove', p.prevent);
    const tops = p.rows.map(row => row.getBoundingClientRect().top);
    for (const row of p.rows) row.style.removeProperty('--shift');
    p.target.classList.remove('lifted');
    if (!commit || p.from === p.to || !p.target.isConnected) return;
    const { date } = p.target.querySelector('.row-text').dataset;
    const focus = A.plans.view(date).focus.slice();
    const [id] = focus.splice(p.from, 1);
    focus.splice(p.to, 0, id);
    const [top] = tops.splice(p.from, 1);
    tops.splice(p.to, 0, top);
    UI.commit(s => { s.days[date] = { ...A.plans.view(date), focus }; }, '已调整重点顺序');
    const rows = view.querySelectorAll('.priorities > :is(.focus,.empty-focus)');
    rows.forEach((row,i) => M.animate(row, [
      { transform:`translateY(${tops[i]-row.getBoundingClientRect().top}px)` }, { transform:'none' }
    ], 215));
  }

  function start(e) {
    if (!e.isPrimary) { cancel(); return; }
    if (e.button !== 0) return;
    suppressUntil = 0;
    const el = e.target;
    if (el.closest('.swipe-tools')) return;
    if (opened && !opened.row.contains(el)) closeTools();
    const target = el.closest('#tabbar, .week-strip, .date-nav, .priorities .focus, .task-row.timeline, .sheet-head');
    if (!target || target.closest('[hidden]')) return;
    let kind;
    if (target === dock) kind = 'dock';
    else if (target.matches('.sheet-head')) {
      if (el.closest('button') || sheet.dataset.layout === 'menu') return;
      kind = 'sheet';
    } else if (target.matches('.week-strip,.date-nav')) kind = 'date';
    else kind = 'row';
    const p = pointer = { kind, id:e.pointerId, target, x:e.clientX, y:e.clientY, start:performance.now(),
      initial:opened?.row === target ? opened.width : 0 };
    if (kind === 'row' && target.matches('.focus') && el.closest('.row-text') && !p.initial) {
      p.hold = setTimeout(() => orderRows(p), liftDelay);
    }
    if (kind === 'dock') {
      p.cells = [...dock.querySelectorAll('.tab')];
      const first = p.cells[0].getBoundingClientRect();
      p.center = first.left + first.width/2;
      p.step = (p.cells[4].getBoundingClientRect().left - first.left)/4;
      dock.classList.add('tracking');
      moveLens(p,e.clientX);
    }
  }
  function moveLens(p, x) {
    const slot = clamp((x-p.center)/p.step,4);
    p.index = Math.round(slot);
    M.select(p.index);
    if (!M.reduced()) dock.style.setProperty('--slot',slot);
  }
  function move(e) {
    const p = pointer;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX-p.x, dy = e.clientY-p.y;
    if (!p.intent) {
      if (Math.hypot(dx,dy) < 8) return;
      clearTimeout(p.hold);
      const horizontal = Math.abs(dx) > Math.abs(dy)*1.15;
      if (p.kind === 'sheet' ? (horizontal || dy < 0) : !horizontal) return cancel();
      if (p.kind === 'row' && dx>0 && !p.initial) return cancel();
      p.intent = p.kind;
      p.target.setPointerCapture?.(p.id);
      if (p.kind === 'row') {
        reveal(p.target);
        p.target.classList.remove('settled');
      }
      if (p.kind === 'sheet') sheet.classList.add('pulling');
    }
    p.dx = dx; p.dy = dy;
    if (p.intent === 'order') drag(p,dy);
    else if (p.intent === 'row') {
      p.amount = clamp(p.initial-dx,opened.width);
      p.target.style.setProperty('--reveal',p.amount+'px');
    } else if (p.intent === 'date') {
      if (!M.reduced()) p.target.style.translate = U.clamp(dx*.26,-28,28)+'px';
    } else if (p.intent === 'dock') {
      moveLens(p,e.clientX);
      dock.classList.toggle('abandoned',Math.abs(dy)>52);
    } else if (p.intent === 'sheet' && !M.reduced()) {
      sheet.style.setProperty('--pull', Math.max(0,dy)+'px');
    }
  }
  function finish(commit) {
    const p = pointer;
    if (!p) return;
    pointer = null;
    clearTimeout(p.hold);
    if (p.intent || p.initial) suppressUntil = performance.now()+420;
    const { target, intent } = p;
    const duration = performance.now()-p.start;
    if (p.kind === 'dock') {
      dock.classList.remove('tracking','abandoned');
      const index = M.indexOf(A.route().page);
      const choose = commit && intent && Math.abs(p.dy)<=52;
      M.select(choose ? p.index : index);
      if (choose && index !== p.index) p.cells[p.index].click();
    } else if (intent === 'order') drop(p,commit);
    else if (p.kind === 'row') {
      if (commit && intent && opened && p.amount >= opened.width*.34) {
        target.style.setProperty('--reveal',opened.width+'px');
        target.classList.add('settled');
        for (const child of target.children) child.inert = child !== opened.tools;
      } else closeTools();
    } else if (intent === 'date') {
      const amount = Math.abs(p.dx);
      const shift = commit && (amount > 54 || (amount>28 && duration<210));
      if (!shift) M.animate(target,[{translate:target.style.translate || '0px'},{translate:'0px'}],190);
      target.style.removeProperty('translate');
      if (shift) {
        const { page, date } = A.route();
        const d = U.addDays(date,p.dx<0 ? 1 : -1);
        if (U.validDate(d)) A.go(page,d);
      }
    } else if (intent === 'sheet') {
      sheet.classList.remove('pulling');
      sheet.style.removeProperty('--pull');
      if (commit && (p.dy > Math.min(104,sheet.clientHeight*.28) || (p.dy>42 && duration<240))) {
        dismiss();
      }
    }
  }
  function dismiss() {
    // 输入过内容的表单保留显式取消，避免滑动或点击遮罩而丢失输入。
    if (sheet.dataset.dirty === 'true' && sheet.dataset.layout !== 'menu') {
      UI.problem(Error('已保留刚才的输入。要放弃修改，请点「取消」或关闭按钮。'));
      return;
    }
    UI.close();
  }
  function cancel() { finish(false); }
  function reset() { cancel(); closeTools(); }
  document.addEventListener('pointerdown',start,{ passive:true });
  document.addEventListener('pointermove',move,{ passive:true });
  document.addEventListener('pointercancel',cancel,{ capture:true });
  document.addEventListener('pointerup', e => {
    if (pointer?.id !== e.pointerId) return;
    try { finish(true); } catch (err) { UI.problem(err); }
  },{ capture:true });
  window.addEventListener('blur',reset);
  document.addEventListener('visibilitychange',reset);
  document.addEventListener('click',e => {
    if (e.detail>0 && performance.now()<suppressUntil) {
      e.preventDefault(); e.stopImmediatePropagation(); suppressUntil=0;
    } else if (e.target.closest('.swipe-tools')) {
      // 事件到达应用委托处理器后再移除按键。
      queueMicrotask(closeTools);
    }
  },true);
  document.addEventListener('contextmenu',e => {
    if (pointer && (pointer.hold || pointer.kind==='dock')) e.preventDefault();
  });
  document.addEventListener('keydown',e => {
    if (e.key==='Escape' && opened) {
      const row = opened.row;
      reset();
      row.querySelector('.row-text')?.focus({preventScroll:true});
    }
    if (e.target.closest('#tabbar') && ['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) {
      e.preventDefault();
      const tabs = [...dock.querySelectorAll('.tab')];
      const next = e.key==='Home' ? 0 : e.key==='End' ? 4 :
        (tabs.indexOf(e.target)+(e.key==='ArrowLeft' ? -1 : 1)+tabs.length)%tabs.length;
      tabs[next].focus();
    }
  });
  sheet.addEventListener('input',() => { sheet.dataset.dirty='true'; });
  sheet.addEventListener('click',e => {
    if (e.target === sheet && sheet.open) {
      const r = sheet.getBoundingClientRect();
      if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dismiss();
    }
  });
  A.gestures = { reset };
})(window.App);
