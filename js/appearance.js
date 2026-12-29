/* 显示偏好独立保存，不触发业务数据迁移。 */
(function (A) {
  'use strict';
  const key = A.config.STORAGE_KEY + '.glass';
  let saved;
  try { saved = localStorage.getItem(key); }
  catch { /* 由存储模块统一显示受限状态。 */ }
  const levels = { regular: '标准', clear: '更清透', opaque: '不透明' };
  function glass(level, remember = false) {
    const positions = A.motion?.segmentPositions();
    const safe = Object.hasOwn(levels, level) ? level : 'regular';
    document.documentElement.dataset.glass = safe;
    for (const b of document.querySelectorAll('[data-act=glass]')) {
      b.setAttribute('aria-pressed', String(b.dataset.value === safe));
    }
    if (remember) {
      try { localStorage.setItem(key, safe); }
      catch { A.ui.toast('已切换，当前浏览器不允许保存此偏好'); }
    }
    if (positions) A.motion.moveSegments(positions);
    A.lens?.refresh();
  }
  glass(saved);
  function control() {
    return A.ui.segment('底栏玻璃', levels, document.documentElement.dataset.glass, 'glass');
  }
  const wide = document.querySelector('#wide-layout'), phone = document.querySelector('#phone-layout');
  const desktopMedia = wide.media, mobileMedia = phone.media;
  let compact = false;
  function widthButton() {
    return A.ui.button('toggle-width', compact ? '恢复双栏' : '手机宽度', compact ? 'wide' : 'phone', 'width-button plain');
  }
  function toggleWidth() {
    compact = !compact;
    // 使用手机本身的 CSS，不复制 DOM，不新建数据副本。刷新即恢复自适应。
    wide.media = compact ? 'not all' : desktopMedia;
    phone.media = compact ? 'all' : mobileMedia;
    A.redraw();
    window.scrollTo(0, 0);
    document.getElementById('view').focus({ preventScroll: true });
  }
  function settings() {
    return `<div class="glass-options"><p>底栏玻璃</p>${control()}
      <p class="hint">切换后可直接观察底栏。系统减少透明度或高对比度时，优先保持清晰。</p>
      ${widthButton()}
      ${A.ui.button('app-icon', '查看成长图标', '', 'icon-sample text wide')}</div>`;
  }
  function footer() {
    const { button, link } = A.ui;
    const dark = document.documentElement.dataset.theme === 'dark';
    return `<section class="display-controls">
        <div class="split"><h2>底栏玻璃</h2>
        <div class="controls">${widthButton()}${link('calendar', A.route().date, '打开日历', 'calendar', 'only plain')}
        ${button('toggle-theme', dark ? '切换浅色' : '切换深色', dark ? 'sun' : 'moon', 'only plain')}</div></div>
        ${control()}
        <div class="app-info">
          <button type="button" data-act="app-icon" class="icon-sample">
          <span><b lang="en">Daily Rhythm</b><small>V2.2 · 记录仅存本机</small></span>${A.ui.icon('right')}</button>
        </div>
      </section>`;
  }
  function showIcon() {
    const group = name => `<div class="icon-test ${name}">
      ${[60, 48, 32].map(size => `<figure><span style="--size:${size}px" class="icon-art"></span><figcaption>${size} px</figcaption></figure>`).join('')}
    </div>`;
    A.ui.form({ title: '成长图标', cancel: '完成',
      body: `<div class="large-icon"><span class="icon-art"></span></div>
      <p class="icon-name">Daily Rhythm</p>
      <p class="hint">浅色与深色背景下的显示效果</p>${group('day-wall')}${group('night-wall')}` });
  }
  A.appearance = { glass, control, settings, footer, showIcon, toggleWidth };
})(window.App);
