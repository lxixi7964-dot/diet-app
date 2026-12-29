/* 导航材质只采样其下的真实页面。位移图仅在栏尺寸变化时重算，滚动每帧不绘图。 */
(function (A) {
  'use strict';
  const root = document.documentElement;
  const svgNS = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce), (update: slow)');
  const solid = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active), (update: slow)');
  const chromium = /(?:Chrom(?:e|ium)|Edg|HeadlessChrome)\/(\d+)/.exec(navigator.userAgent);
  // WebKit 也会接受 url() 的 CSS 语法，但不保证实际采样。只为可用的 Chromium 增强。
  const capable = chromium && +chromium[1] >= 120 && 'ResizeObserver' in window &&
    CSS.supports('backdrop-filter', 'blur(2px) url("#rhythm-optics")') &&
    'SVGFEDisplacementMapElement' in window && !(navigator.deviceMemory && navigator.deviceMemory <= 2);
  let bar, image, bend, lastSize, resizeFrame, header, scrollFrame, lastY = -1;

  function createOptics() {
    const el = (name, attrs, parent) => {
      const node = document.createElementNS(svgNS, name);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      parent.append(node);
      return node;
    };
    const svg = el('svg', { width: 0, height: 0, 'aria-hidden': true, class: 'optical-map', focusable: false }, document.body);
    const filter = el('filter', {
      id: 'rhythm-optics', 'color-interpolation-filters': 'sRGB',
      x: '0%', y: '0%', width: '100%', height: '100%', filterUnits: 'objectBoundingBox'
    }, el('defs', {}, svg));
    // 在位移图解码前也必须采样中性灰，避免整块背景因透明黑而偏移。
    el('feFlood', { 'flood-color': '#808080', result: 'neutral' }, filter);
    image = el('feImage', { x: 0, y: 0, preserveAspectRatio: 'none', result: 'edgeMap' }, filter);
    el('feComposite', { in: 'edgeMap', in2: 'neutral', operator: 'over', result: 'map' }, filter);
    bend = el('feDisplacementMap', { in: 'SourceGraphic', in2: 'map',
      xChannelSelector: 'R', yChannelSelector: 'G', scale: 13 }, filter);
  }

  // 胶囊轮廓到最近轴线的有符号距离。R/G 编码采样方向，中央保持中性。
  function makeMap(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw Error('canvas');
    const pixels = ctx.createImageData(w, h);
    const r = h / 2, rim = Math.min(14, r * .44);
    for (let y = 0, i = 0; y < h; y++) {
      const dy = y + .5 - r;
      for (let x = 0; x < w; x++, i += 4) {
        const dx = x + .5 - Math.max(r, Math.min(w - r, x + .5));
        const distance = Math.sqrt(dx * dx + dy * dy);
        const u = Math.max(0, Math.min(1, (r - distance) / rim));
        const depth = (1 - u) ** 2 * (1 + 2 * u);
        const weight = distance ? 124 * depth / distance : 0;
        pixels.data[i] = Math.round(127.5 - dx * weight);
        pixels.data[i + 1] = Math.round(127.5 - dy * weight);
        pixels.data[i + 2] = 128;
        pixels.data[i + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  }

  function refresh() {
    if (!bar) return;
    const level = root.dataset.glass;
    if (!capable || solid.matches || level === 'opaque') {
      bar.style.removeProperty('--lens');
      bar.dataset.optics = solid.matches || level === 'opaque' ? 'opaque' : 'blur';
      return;
    }
    try {
      const w = bar.clientWidth, h = bar.clientHeight;
      if (!w || !h) return;
      if (!image) createOptics();
      if (lastSize !== w + 'x' + h) {
        // 定义所在 SVG 没有可见画布，feImage 用像素尺寸，不能依赖其 100% 视口。
        image.setAttribute('width', w);
        image.setAttribute('height', h);
        image.setAttribute('href', makeMap(w, h));
        lastSize = w + 'x' + h;
      }
      bend.setAttribute('scale', level === 'clear' ? 15 : 12);
      // 内联 URL 从当前 HTML 解析，不依赖样式表路径。
      bar.style.setProperty('--lens', 'url("#rhythm-optics")');
      bar.dataset.optics = 'refraction';
    } catch {
      bar.style.removeProperty('--lens');
      bar.dataset.optics = 'blur';
    }
  }
  function queueResize() {
    if (!resizeFrame) resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; refresh(); });
  }

  // 大标题、周选择器共享一个粘性容器。只改变合成变换，不反复触发布局。
  function position() {
    scrollFrame = 0;
    if (!header) return;
    const y = Math.max(0, Math.min(72, window.scrollY));
    if (y === lastY) return;
    lastY = y;
    const t = y / 72;
    header.classList.toggle('raised', y > 1);
    header.style.setProperty('--lift', (reduce.matches ? 0 : -24 * t).toFixed(2) + 'px');
    header.style.setProperty('--size-ratio', (reduce.matches ? 1 : 1 - .32 * t).toFixed(3));
    header.style.setProperty('--week-lift', (reduce.matches ? 0 : -10 * t).toFixed(2) + 'px');
  }
  // 某些触摸浏览器只在抬手时匹配 :active。按下即反馈，滚动、移出或切到后台时取消。
  // 保留浏览器原生点击、焦点和手势，不合成 click，也不阻止滚动。
  function watchPress() {
    let press;
    function release(e) {
      if (!press || (e?.pointerId != null && e.pointerId !== press.id)) return;
      press.target.classList.remove('pressing');
      press = null;
    }
    document.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || !e.isPrimary || e.button !== 0) return;
      release();
      const target = e.target.closest('button:not(:disabled), a[href], summary, .mode-row');
      if (!target) return;
      press = { target, x:e.clientX, y:e.clientY, id:e.pointerId };
      target.classList.add('pressing');
    }, { passive:true });
    document.addEventListener('pointermove', e => {
      if (press && Math.hypot(press.x-e.clientX, press.y-e.clientY) > 9) release(e);
    }, { passive:true });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) {
      document.addEventListener(event, release, { passive:true, capture:true });
    }
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
  }

  function mount() {
    header = document.querySelector('#view > .hero, #view > .lead');
    lastY = -1;
    position();
    if (!bar) {
      bar = document.querySelector('#tabbar');
      watchPress();
      if ('ResizeObserver' in window) new ResizeObserver(queueResize).observe(bar);
      window.addEventListener('resize', queueResize);
      solid.addEventListener?.('change', refresh);
      reduce.addEventListener?.('change', () => { lastY = -1; position(); });
      document.addEventListener('scroll', () => {
        if (!scrollFrame) scrollFrame = requestAnimationFrame(position);
      }, { passive: true });
    }
    queueResize();
  }
  A.lens = { mount, refresh };
})(window.App);
