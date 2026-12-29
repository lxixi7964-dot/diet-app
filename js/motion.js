/* 只对用户刚刚操作的组件过渡。持久导航独立于页面内容。 */
(function (A) {
  'use strict';
  const { ui, utils } = A;
  const reduce = matchMedia('(prefers-reduced-motion: reduce), (update: slow)');
  const easing = 'cubic-bezier(.2,.82,.25,1)';
  const spring = 'cubic-bezier(.18,.86,.27,1.16)';
  const active = new Set();

  function animate(node, frames, duration = 245, curve = easing) {
    if (reduce.matches || !node?.animate) return;
    const animation = node.animate(frames, { duration, easing: curve });
    active.add(animation);
    animation.oncancel = animation.onfinish = () => active.delete(animation);
    return animation;
  }
  reduce.addEventListener?.('change', () => {
    if (reduce.matches) for (const animation of active) animation.cancel();
  });

  const dock = document.getElementById('tabbar');
  const pages = { today: '今日', study: '学习', health: '健康', ledger: '账本', review: '复盘' };
  const order = Object.keys(pages);
  const primary = page => ({ inventory:'health', syllabus:'study', calendar:'today' })[page] || page;
  const indexOf = page => order.indexOf(primary(page));
  let links;
  function select(index) {
    dock.querySelector('.selection').hidden = index < 0;
    if (index >= 0) dock.style.setProperty('--slot', index);
    for (const [i,link] of links.entries()) {
      link.classList.toggle('chosen', i === index);
    }
  }
  function navigation(page, date, locked) {
    dock.hidden = locked;
    if (locked) return;
    if (!links) {
      dock.innerHTML = '<i class="selection" aria-hidden="true"></i>' + order.map(key =>
        `<a class="tab">${ui.icon(key)}<span>${pages[key]}</span></a>`).join('');
      links = [...dock.querySelectorAll('a')];
    }
    const index = indexOf(page);
    for (const [i,link] of links.entries()) {
      const key = order[i];
      link.href = ui.to(key, key === 'today' && page === 'today' ? utils.todayISO() : date);
      if (i === index) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    select(index);
  }

  function segmentPositions() {
    const boxes = new Map();
    if (reduce.matches) return boxes;
    for (const b of document.querySelectorAll('.segment [aria-pressed=true]')) {
      boxes.set(b.dataset.act, { x:b.offsetLeft, y:b.offsetTop, value:b.dataset.value });
    }
    return boxes;
  }
  function moveSegments(boxes) {
    if (!boxes.size) return;
    for (const b of document.querySelectorAll('.segment [aria-pressed=true]')) {
      const old = boxes.get(b.dataset.act);
      if (!old || old.value === b.dataset.value || b.offsetTop !== old.y) continue;
      const plate = b.querySelector('i');
      animate(plate, [{ transform:`translateX(${old.x-b.offsetLeft}px)` }, { transform:'none' }], 295, spring);
    }
  }
  function transition(before, next) {
    if (reduce.matches || !before.page) return;
    const view = document.getElementById('view');
    if (before.page !== next.page) {
      const side = Math.sign(indexOf(next.page) - indexOf(before.page));
      const start = side ? `translateX(${side*14}px)` : 'translateY(9px)';
      // 只对主区域做合成动画，固定的玻璃底栏不会随之移动。
      animate(view, [{ opacity:.44, transform:start }, { opacity:1, transform:'none' }], 245);
      animate(links[indexOf(next.page)]?.querySelector('svg'),
        [{ transform:'scale(.88)' }, { transform:'scale(1.095)', offset:.5 }, { transform:'none' }], 335);
    } else if (before.date !== next.date) {
      const shift = utils.diffDays(before.date, next.date);
      const region = view.querySelector('.dashboard, .columns, .cal-grid');
      animate(region, [{ opacity:.5, transform:`translateX(${Math.sign(shift)*21}px)` },
        { opacity:1, transform:'none' }], 260);
      const chosen = view.querySelector('.weekday.selected');
      if (!chosen) return;
      const strip = chosen.parentElement;
      if (utils.weekStart(before.date) === utils.weekStart(next.date)) {
        const delta = -shift * strip.clientWidth / 7;
        animate(chosen.querySelector('i'), [{ transform:`translateX(${delta}px)` }, { transform:'none' }], 285, spring);
      } else {
        animate(strip, [{ opacity:.5, translate:`${Math.sign(shift)*38}px` }, { opacity:1, translate:'0' }], 280);
      }
      animate(view.querySelector('.day-tools h1 button'), [{ opacity:.45 }, { opacity:1 }], 205);
    }
  }
  // 计时设置、表盘和核对共用一个原生 dialog。只对这一小块表单调整高度，
  // 避免缩放文字或每帧测量布局，退出和系统减弱动态仍由原路径处理。
  function swapSheet(form, previousHeight) {
    if (reduce.matches) return;
    if (previousHeight) {
      const height = form.offsetHeight;
      if (Math.abs(height - previousHeight) > 5) {
        animate(form,[{ height:previousHeight+'px' }, { height:height+'px' }],285);
      }
    }
    animate(form.querySelector('.sheet-content'), [
      { opacity:.25, transform:'translateY(8px)' }, { opacity:1, transform:'none' }
    ],215);
    const dial = form.querySelector('.dial');
    if (dial) animate(dial,[{ transform:'scale(.94)' },{ transform:'none' }],355,spring);
  }

  function tick(button) {
    if (reduce.matches) return;
    const { act, id, date, task } = button.dataset;
    for (const node of document.querySelectorAll('#view .tick')) {
      const data = node.dataset;
      if (act !== data.act || data.id !== id || data.date !== date || data.task !== task) continue;
      const on = node.getAttribute('aria-checked') === 'true';
      animate(node.querySelector('span'), [
        { transform:'scale(.68)' }, { transform:'scale(1.13)', offset:.56 }, { transform:'none' }
      ], 310);
      if (on) {
        const path = node.querySelector('path');
        if (!path) continue;
        path.setAttribute('pathLength', '1');
        animate(path, [{ strokeDasharray:'1 1', strokeDashoffset:'1' },
          { strokeDasharray:'1 1', strokeDashoffset:'0' }], 245);
        animate(node.nextElementSibling, [{ opacity:.56 }, { opacity:1 }], 270);
      }
    }
  }

  // 只有完整填写且逐一完成三项时才触发一次，跳过和延期不会被算作完成。
  function complete(date) {
    const day = A.plans.view(date);
    return day.focus.every(id => id && day.events.some(e => e.id === id && e.status === 'done'));
  }
  function celebrate() {
    const title = document.querySelector('.priorities h2');
    if (!title) return;
    animate(title, [{ transform:'none' }, { transform:'translateY(-2px)', color:'var(--accent)' },
      { transform:'none' }], 520);
    ui.toast('三件要事都完成了');
  }
  A.motion = { pages, navigation, select, indexOf, animate, transition, segmentPositions, moveSegments, swapSheet,
    tick, complete, celebrate, reduced: () => reduce.matches };
})(window.App);
