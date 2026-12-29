/* 只供本地试用。与正式应用隔离，甚至在同一个 origin 也不读正式键。 */
(function (A) {
  'use strict';
  const key = 'dailyRhythm.preview.lightblue.v21';
  A.config.STORAGE_KEY = key;
  const inline = document.documentElement.hasAttribute('data-standalone-preview');
  const localServer = !inline && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname) &&
    location.pathname.startsWith('/rhythm-preview/');
  let storage, temporary = false;
  try {
    storage = window.localStorage;
    storage.getItem(key);
  } catch {
    // 受限文件查看器/沙盒仍可试用全部功能。永远不会把内存记录自动写回其他来源。
    temporary = true;
    const memory = new Map();
    storage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  }
  const levels = { regular: '标准', clear: '更清透', opaque: '不透明' };
  const saved = storage.getItem(key + '.glass');
  function glass(level, remember = false) {
    const positions = A.motion?.segmentPositions();
    const safe = Object.hasOwn(levels, level) ? level : 'regular';
    document.documentElement.dataset.glass = safe;
    for (const b of document.querySelectorAll('[data-act=glass]')) {
      b.setAttribute('aria-pressed', String(b.dataset.value === safe));
    }
    if (remember) {
      try { storage.setItem(key + '.glass', safe); }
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
    return A.ui.button('preview-width', compact ? '恢复双栏' : '手机宽度', compact ? 'wide' : 'phone', 'width-button plain');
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
      ${A.ui.button('preview-icon', '查看成长图标', '', 'icon-sample text wide')}</div>`;
  }
  function footer() {
    const { button, link } = A.ui;
    const dark = document.documentElement.dataset.theme === 'dark';
    return `<section class="preview-controls">
        <div class="split"><h2>底栏玻璃</h2>
        <div class="controls">${widthButton()}${link('calendar', A.route().date, '打开日历', 'calendar', 'only plain')}
        ${button('toggle-theme', dark ? '切换浅色' : '切换深色', dark ? 'sun' : 'moon', 'only plain')}</div></div>
        ${control()}
        <div class="preview-info">
          <button type="button" data-act="preview-icon" class="icon-sample">
          <span><b lang="en">Daily Rhythm</b><small>${temporary ? '临时试用，关闭后不保留' : 'V2.1 · 记录仅存本机'}</small></span>${A.ui.icon('right')}</button>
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
  A.preview = { storage, temporary, inline, localServer, glass, control, settings, footer, showIcon, toggleWidth };
})(window.App);
