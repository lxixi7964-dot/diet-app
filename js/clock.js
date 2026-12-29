/* 计时状态只在操作时持久化。经过时间由累计毫秒和本轮开始时间计算。 */
(function (A) {
  'use strict';
  const { store: S, utils: U, templates: T, plans: P } = A;

  function current() { return S.get().focusSession; }
  function session(id) {
    const row = current();
    if (!row || id !== row.id) throw Error('这次计时已结束或已更新。请重新打开。');
    return row;
  }
  function elapsed(row, now = Date.now()) {
    return row.elapsed + (row.since === null ? 0 : Math.max(0,now-row.since));
  }
  function display(ms) {
    const seconds = Math.floor(ms / 1000);
    const h = Math.floor(seconds/3600);
    const pad = n => String(n).padStart(2,'0');
    return (h ? pad(h)+':' : '') + pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60);
  }
  function start(track, eventId, topic, goal, now = Date.now()) {
    if (current()) throw Error('已有一次计时，先处理这次专注。');
    const date = U.toISO(new Date(now));
    const event = eventId ? P.event(date, eventId) : null;
    if (!Object.hasOwn(T.tracks,track) || ![0,25,45,60].includes(goal)) throw Error('请检查学习轨道和目标时间。');
    if (eventId && (event?.track !== track || event.status !== 'pending')) throw Error('当天安排已变化，请重新选择。');
    const title = eventId ? event.title : topic.trim();
    if (!title) throw Error('请填写本次学习主题。');
    S.change(state => {
      state.focusSession = { id:S.uid(), date, track, eventId, title, goal, elapsed:0, since:now };
    });
  }
  function pause(id, now = Date.now()) {
    const row = session(id);
    if (row.since === null) return;
    S.change(() => {
      row.elapsed = elapsed(row, now);
      row.since = null;
    });
  }
  function resume(id, now = Date.now()) {
    const row = session(id);
    if (row.since !== null) return;
    S.change(() => { row.since = now; });
  }
  function discard(id) {
    session(id);
    S.change(state => { delete state.focusSession; });
  }
  function linked(row, date) {
    if (row.date !== date || !row.eventId) return null;
    const event = P.event(date, row.eventId);
    return event && event.track === row.track && event.title === row.title &&
      ['pending','done'].includes(event.status) ? event : null;
  }
  // 写入任务与移除计时在同一次持久化中完成。写入失败可继续核对和重试。
  function save(id, date, minutes, note, done) {
    const row = session(id);
    if (row.since !== null) throw Error('请先暂停计时。');
    if (!U.validDate(date)) throw Error('请检查记录日期。');
    if (!Number.isInteger(minutes) || minutes<1 || minutes>1440) throw Error('请核对实际分钟，范围为 1 至 1440。');
    const event = linked(row, date);
    const spent = (event?.spent ?? 0) + minutes;
    if (spent>1440) throw Error('加上已有用时会超过一天，请调整本次分钟数。');
    const values = event ? {id:event.id} :
      { title:row.title, time:'', minutes:null, kind:'topic', track:row.track, goalId:'' };
    values.note = [event?.note,note.trim()].filter(Boolean).join('\n');
    values.spent = spent;
    values.status = done || event?.status === 'done' ? 'done' : 'pending';
    S.change(state => {
      P.saveEvent(date,date,values);
      delete state.focusSession;
    });
  }
  A.focusClock = { current, start, pause, resume, elapsed, display, linked, discard, save };
})(window.App);
