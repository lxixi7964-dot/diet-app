/* 当前时间只影响展示。计划、实际记录及勾选状态从不由时钟更改。 */
(function (A) {
  'use strict';
  const { plans, utils: U } = A;
  const minutesOfDay = date => date.getHours() * 60 + date.getMinutes();
  const startOf = row => Number(row.time.slice(0,2))*60 + Number(row.time.slice(3));

  function moment(rows, now) {
    const times = plans.sorted(rows).filter(row => row.time);
    const pending = times.filter(row => row.status === 'pending');
    const current = pending.filter(row => {
      const start = startOf(row);
      return now >= start && now < start + (row.minutes || 1);
    }).at(-1);
    const next = pending.find(row => startOf(row) > now);
    const active = current || next;
    let hint = '';
    if (current) {
      hint = current.minutes ? '计划时段还剩 ' + (startOf(current) + current.minutes - now) + ' 分钟' : '此刻的安排';
    } else if (next) {
      const gap = startOf(next) - now;
      hint = gap >= 60 ? '下一项 · ' + next.time : '距下一项 ' + gap + ' 分钟';
    }
    const before = times.filter(row => startOf(row) <= now).at(-1);
    const after = times.find(row => startOf(row)>now);
    const fraction = before && after ? (now-startOf(before))/(startOf(after)-startOf(before)) : 0;
    return { active:active?.id, current:!!current, hint, before:before?.id, after:after?.id, fraction };
  }

  let timeout, observer;
  function update() {
    clearTimeout(timeout);
    if (document.hidden) return;
    const today = U.todayISO();
    const list = document.querySelector('[data-agenda]');
    if (!list || list.dataset.agenda !== today) return;
    const date = new Date();
    const now = minutesOfDay(date);
    const { active, current, hint, before, after, fraction } = moment(plans.view(today).events,now);
    const label = document.getElementById('when');
    if (label.textContent !== hint) label.textContent = hint;
    document.querySelector('.evening-entry').hidden = now < 19*60;
    const centers = new Map();
    for (const row of list.querySelectorAll('.timeline')) {
      const id = row.querySelector('.row-text').dataset.id;
      row.classList.toggle('present', current && id===active);
      row.classList.toggle('upcoming', !current && id===active);
      centers.set(id,row.offsetTop+row.offsetHeight/2);
    }
    const first = centers.values().next().value;
    const line = list.querySelector('.now-line');
    const start = centers.get(before), end = centers.get(after);
    line.hidden = first == null || start == null || list.offsetHeight===0;
    if (!line.hidden) {
      const length = start - first + (end == null ? 0 : (end-start)*fraction);
      line.style.top = first+'px';
      line.style.height = Math.max(0,length)+'px';
      line.classList.toggle('between',end!=null && fraction>.12 && fraction<.88);
    }
    timeout = setTimeout(update, 60100 - date.getSeconds()*1000 - date.getMilliseconds());
  }

  function mount() {
    observer?.disconnect();
    clearTimeout(timeout);
    const list = document.querySelector('[data-agenda]');
    if (!list || list.dataset.agenda !== U.todayISO()) return;
    if ('ResizeObserver' in window) {
      observer = new ResizeObserver(update);
      observer.observe(list);
    }
    update();
  }

  A.agenda = { moment, mount, update };
})(window.App);
