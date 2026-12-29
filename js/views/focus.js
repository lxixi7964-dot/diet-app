/* 专注入口、随页计时条和浮层共用同一个本机计时器。 */
(function (A) {
  'use strict';
  const { ui:UI, focusClock:F, templates:T, utils:U, plans:P } = A;
  const { esc } = U;
  const { icon, button, form, select, field } = UI;
  const trackName = key => T.tracks[key].split(' · ')[0];
  let timeout;

  function launch(track) {
    if (F.current()) return '';
    const label = A.route().date === U.todayISO() ? '专注计时' : '为今天计时';
    return `<button type="button" class="focus-launch" data-act="focus-setup" data-track="${track}">
      ${icon('stopwatch')}<span>${label}</span>${icon('play')}</button>`;
  }

  function sessionBar(row) {
    const label = row.since == null ? '已暂停' : '专注中';
    return `<div class="live-focus">
      <button class="return-focus" type="button" data-act="focus-show">
        ${icon('stopwatch')}<span>${esc(row.title)}<small>${trackName(row.track)} · ${label}</small></span>
        <time data-elapsed></time>
      </button>
      ${button('focus-toggle', row.since == null ? '继续计时' : '暂停计时',
        row.since == null ? 'play' : 'pause','only plain',{id:row.id})}</div>`;
  }

  function update() {
    clearTimeout(timeout);
    const row = F.current();
    if (!row || document.hidden) return;
    const ms = F.elapsed(row);
    const seconds = F.display(ms);
    for (const el of document.querySelectorAll('.live-focus time, #sheet[open] [data-elapsed]')) {
      if (el.textContent !== seconds) el.textContent = seconds;
    }
    const dial = document.querySelector('#sheet[open] .dial');
    if (dial) {
      const ratio = row.goal ? Math.min(ms/(row.goal*60000),1) : (ms%60000)/60000;
      const previous = parseFloat(dial.style.getPropertyValue('--progress'));
      dial.classList.toggle('advancing', ratio > previous && ratio - previous < 0.05);
      dial.style.setProperty('--progress',ratio);
      const legend = row.goal ? (ratio>=1 ? '已达到目标' : '目标 '+row.goal+' 分钟') : '自由计时';
      const caption = dial.querySelector('small');
      if (caption.textContent !== legend) caption.textContent = legend;
      dial.classList.toggle('long',seconds.length>5);
      if (seconds.length>5) dial.style.setProperty('--digits',seconds.length);
    }
    if (row.since != null) timeout = setTimeout(update, 1010-ms%1000);
  }
  function toggle(button) {
    const id = button.dataset.id;
    if (F.current()?.since == null) F.resume(id);
    else F.pause(id);
    const row = F.current();
    const paused = row.since == null;
    const status = paused ? '已暂停' : '专注中';
    const label = paused ? '继续' : '暂停';
    const badge = document.querySelector('.live-focus small');
    const dial = document.querySelector('#sheet[open] .dial span');
    if (badge) badge.textContent = trackName(row.track)+' · '+status;
    if (dial) dial.textContent = status;
    // 切换状态时保留焦点、滚动位置和计时表盘，避免整页闪动。
    for (const b of document.querySelectorAll('.live-focus [data-act=focus-toggle], #sheet[open] [data-act=focus-toggle]')) {
      const compact = b.classList.contains('only');
      b.setAttribute('aria-label',label + (compact ? '计时' : ''));
      b.innerHTML = icon(paused ? 'play' : 'pause') + (compact ? '' : label);
      if (b === button) A.motion.animate(b.querySelector('.icon'),[
        { transform:'scale(.76)', opacity:.55 }, { transform:'none', opacity:1 }
      ],190);
    }
    update();
  }

  function mount() {
    const row = F.current();
    const header = document.querySelector('#view > .hero, #view > .lead');
    if (row && header) header.insertAdjacentHTML('afterend',sessionBar(row));
    update();
  }

  function setup(track) {
    if (F.current()) return show();
    const date = U.todayISO();
    const today = P.sorted(P.view(date).events.filter(e => e.track===track && e.status==='pending'));
    const items = today.map(e=>[e.id,(e.time ? e.time+'　' : '')+e.title]);
    items.push(['','自定主题']);
    const title = trackName(track)+' 自主学习';
    form({
      title:'专注计时', layout:'focus-setup', submit:'开始专注',
      body:`<p class="focus-date">${T.tracks[track]} · 今天 ${U.md(date)}</p>
        ${select('event','今天的任务',items,items[0][0])}
        ${field('topic','学习主题',title,'text','maxlength="160"')}
        <p class="focus-label">目标时长</p>
        ${UI.segment('目标时长',{0:'自由',25:'25 分',45:'45 分',60:'60 分'},0,'focus-goal')}
        <input name="goal" type="hidden" value="0">
        <p class="hint" data-goal-hint>结束时核对实际分钟，再写入学习记录。</p>
        ${track==='pte' ? `<p class="hint">${T.boundaries}</p>` : ''}`,
      mount(el) {
        const topic = el.elements.topic;
        const sync = () => {
          topic.closest('label').hidden = !!el.elements.event.value;
          topic.disabled = !!el.elements.event.value;
        };
        el.elements.event.onchange=sync;
        sync();
      },
      save(f) {
        if (date!==U.todayISO()) throw Error('日期已切换，请关闭后重新开始。');
        F.start(track,f.event,f.topic || '',Number(f.goal));
        A.redraw();
        show();
      }
    });
  }

  function dial(row) {
    const marks = Array.from({length:60},(_,n)=>
      `<path d="M100 12v${n%5===0 ? 7 : 3}" transform="rotate(${n*6} 100 100)"/>`).join('');
    return `<div class="dial" role="timer" aria-label="实际专注时间">
      <svg viewBox="0 0 200 200" aria-hidden="true" fill="none">
        <circle cx="100" cy="100" r="96" stroke="var(--line)" stroke-width="4"/>
        <circle class="sweep" cx="100" cy="100" r="96" pathLength="1" stroke-linecap="round"
          stroke="var(--bright)" stroke-width="4" transform="rotate(-90 100 100)"/>
        <g stroke="var(--ring)" stroke-width="1.05" stroke-linecap="round" opacity=".65">${marks}</g>
      </svg>
      <div><small></small><time data-elapsed>${F.display(F.elapsed(row))}</time>
        <span>${row.since == null ? '已暂停' : '专注中'}</span></div>
    </div>`;
  }

  function show() {
    const row = F.current();
    if (!row) return;
    const paused = row.since === null;
    const attrs = { id:row.id };
    form({ title:'学习专注', layout:'timer', cancel:'收起计时',
      body:`<div class="subject"><b>${esc(row.title)}</b><small>${T.tracks[row.track]} · ${row.date === U.todayISO() ? '今天 ' + U.md(row.date) : row.date}</small></div>
        ${dial(row)}
        <div class="actions">
          ${button('focus-toggle',paused?'继续':'暂停',paused?'play':'pause','soft',attrs)}
          ${button('focus-finish','结束并核对','stop','primary',attrs)}
        </div>`,
      tools:button('focus-discard','放弃这次计时','trash','plain red',attrs)
    });
    update();
  }

  function finish(id) {
    F.pause(id);
    A.redraw();
    const row = F.current();
    const minutes = Math.floor(row.elapsed/60000);
    form({title:'核对专注记录', layout:'save-focus', cancel:'稍后处理', submit:'确认记录',
      body:`<div class="subject"><b>${esc(row.title)}</b><small>${trackName(row.track)} · 已计时 ${F.display(row.elapsed)}</small></div>
        ${minutes<1?'<p class="hint">尚不足一分钟，可以继续计时，或手动填写实际用时。</p>':''}
        ${U.todayISO()!==row.date?'<p class="hint">这次专注跨了日期。默认记在开始当天，也可以调整。</p>':''}
        <div class="pair">${UI.number('minutes','本次实际分钟',minutes||'',1440,1,1,true)}
        ${field('date','记录日期',row.date,'date','required')}</div>
        <p class="hint" data-target></p>
        ${UI.area('note','追加笔记 · 可选','',2)}
        ${UI.check('complete','同时标记任务完成')}
        ${button('focus-show','返回计时器','stopwatch','text wide')}`,
      mount(el) {
        const date = el.elements.date;
        const sync = () => {
          const event=F.linked(row,date.value);
          el.querySelector('[data-target]').textContent = event ?
            (event.spent!=null ? '将累加到原有的 '+event.spent+' 分钟，已有笔记保留。' : '将写入所选学习任务，保留原有笔记。') :
            '将新增一条独立的学习记录。';
          el.elements.complete.closest('label').hidden=event?.status==='done';
        };
        date.onchange=sync;
        sync();
      },
      save(f) {
        F.save(id,f.date,+f.minutes,f.note,!!f.complete);
        A.views.study.selectTrack(row.track);
        A.redraw();
        if (A.route().page==='study' && f.date!==A.route().date) A.go('study',f.date);
        UI.toast('已记录 '+f.minutes+' 分钟');
      }
    });
  }
  Object.assign(A.actions,{
    'focus-setup':b=>setup(b.dataset.track),
    'focus-goal'(b) {
      const before=A.motion.segmentPositions();
      b.form.elements.goal.value=b.dataset.value;
      b.form.querySelector('[data-goal-hint]').textContent = b.dataset.value === '0' ?
        '结束时核对实际分钟，再写入学习记录。' : '达到目标后继续计时，结束时可核对实际分钟。';
      b.closest('dialog').dataset.dirty='true';
      for (const item of b.parentElement.querySelectorAll('button')) item.setAttribute('aria-pressed',String(item===b));
      A.motion.moveSegments(before);
    },
    'focus-show':show,
    'focus-toggle':toggle,
    'focus-finish':b=>finish(b.dataset.id),
    'focus-discard'(b) {
      const id = b.dataset.id;
      UI.confirm('放弃这次计时？','将清除本次计时，已保存的学习记录会保留。',()=>{
        F.discard(id);
        A.redraw();
        UI.toast('已放弃这次计时');
      },'确认放弃',true);
    }
  });
  A.focusUI = { mount, update, launch };
})(window.App);
