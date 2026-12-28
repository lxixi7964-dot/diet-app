/* 重点只保存日程 id。学习、今日、复盘都从同一天的任务读取。 */
(function (A) {
  'use strict';
  const { store: S, utils: U } = A;
  const statusNames = { pending: '待安排', done: '已完成', skipped: '已跳过', deferred: '已延期' };
  const sorted = events => [...events].sort((a, b) => (a.time || '24').localeCompare(b.time || '24'));
  const inRange = (d, r) => r.from <= d && d <= r.to;

  function modeInfo(d, state = S.get()) {
    const ranges = state.ranges.filter(r => inRange(d, r));
    const range = ranges.at(-1);
    const override = state.modeOverrides[d];
    const mode = override || range?.mode || state.baseMode;
    const winter = ranges.filter(r => r.mode === 'winter').at(-1);
    const index = mode === 'winter' && winter ? U.diffDays(winter.from, d) : -1;
    return { mode, index, override, range };
  }

  function generate(d, state = S.get()) {
    const { mode, index } = modeInfo(d, state);
    const lesson = state.syllabus[index];
    const light = index >= 21 && index < 28;
    const events = [];
    for (const source of state.templates[mode]) {
      const { id, title, time, minutes, track, kind, slot, days } = source;
      const weekday = U.parseISO(d).getDay();
      if (days?.length && !days.includes(weekday)) continue;
      const topic = lesson?.[slot];
      if (slot === 'pte' && (lesson ? !topic : ![2, 5].includes(weekday))) continue;
      events.push({
        id: mode + '-' + id, title: topic ? title + ' · ' + topic : title,
        time, minutes: light && slot && slot !== 'pte' && minutes ? Math.ceil(minutes / 2) : minutes,
        track, kind, goalId: '', spent: null, status: 'pending', note: '', template: true
      });
    }
    const focus = sorted(events).slice(0, 3).map(e => e.id);
    while (focus.length < 3) focus.push(null);
    return { mode, index, events, focus };
  }

  // 仅预览日期不会产生记录。首次编辑时固定整天，后续调整模板不会重写它。
  function view(d) { return S.get().days[d] || generate(d); }
  function touch(d) { return S.get().days[d] ||= generate(d); }
  function event(d, id) { return view(d).events.find(e => e.id === id); }

  function switchMode(d, mode) {
    const state = S.get();
    if (mode) state.modeOverrides[d] = mode;
    else delete state.modeOverrides[d];
    const previous = state.days[d];
    if (!previous) return;
    const next = generate(d);
    // 只有主动切换单日模式才换掉未修改的示例，保留实际记录与手动安排。
    const retained = previous.events.filter(e =>
      !e.template || e.status !== 'pending' || e.note || e.spent != null);
    const keep = new Set(retained.map(e => e.id));
    next.events = [...retained, ...next.events.filter(e => !keep.has(e.id))];
    const preserved = previous.focus.map(id => keep.has(id) ? id : null);
    const spare = next.focus.filter(id => id && !preserved.includes(id));
    next.focus = preserved.map(id => id || spare.shift() || null);
    state.days[d] = next;
  }

  function remove(d, id) {
    const day = touch(d);
    day.events = day.events.filter(e => e.id !== id);
    day.focus = day.focus.map(x => x === id ? null : x);
  }

  function pin(day, id, position) {
    day.focus = day.focus.map(x => x === id ? null : x);
    if (position >= 0 && position < 3) day.focus[position] = id;
  }

  function saveEvent(d, target, values, position) {
    const old = values.id && event(d, values.id);
    const moved = old && d !== target;
    if (moved) remove(d, values.id);
    const day = touch(target);
    const entry = { ...old, ...values, template: false, id: old && !moved ? old.id : S.uid() };
    const idx = day.events.findIndex(e => e.id === entry.id);
    if (idx < 0) day.events.push(entry);
    else day.events[idx] = entry;
    if (position != null) {
      if (moved && day.focus[position]) position = day.focus.indexOf(null);
      pin(day, entry.id, position);
    }
    return entry;
  }

  function toggle(d, id) {
    const row = touch(d).events.find(e => e.id === id);
    if (!row || row.status === 'deferred') return;
    row.status = row.status === 'done' ? 'pending' : 'done';
    row.template = false;
    // 勾选不推算实际时长。
  }

  function defer(d, id, target) {
    const source = touch(d).events.find(e => e.id === id);
    if (!source || source.status !== 'pending' || !U.validDate(target) || target <= d) {
      throw Error('请选择此日之后的日期。');
    }
    const next = touch(target);
    const focus = touch(d).focus.includes(id) ? next.focus.indexOf(null) : -1;
    const { title, kind, track, goalId, time, minutes } = source;
    const moved = saveEvent(target, target, {
      title, kind, track, goalId, time, minutes, status: 'pending', from: d, spent: null, note: ''
    }, focus);
    Object.assign(source, { status: 'deferred', movedTo: target, movedId: moved.id, template: false });
  }

  function studyLog(track) {
    const entries = Object.entries(S.get().days).flatMap(([date, day]) =>
      day.events.filter(e => e.track === track && (!e.template || e.status !== 'pending' || e.spent != null))
        .map(e => ({ ...e, date })));
    return entries.sort((a, b) => b.date.localeCompare(a.date));
  }

  A.plans = { modeInfo, generate, view, event, switchMode, sorted, remove, saveEvent, toggle,
    defer, studyLog, statusNames };
})(window.App);
