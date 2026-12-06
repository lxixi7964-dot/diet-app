/* ui.js — 通用组件：toast、弹窗 */
(function () {
  'use strict';
  var App = window.App;

  // 统一的线性图标，避免不同平台 emoji 造成视觉风格不一致。
  var ICONS = {
    logo: '<path d="M12 21c5-3.8 8-7.7 8-12a8 8 0 0 0-16 0c0 4.3 3 8.2 8 12Z"/><path d="m8.5 11 2.2 2.2 4.8-5"/>',
    today: '<rect x="4" y="3" width="16" height="18" rx="4"/><path d="M8 8h8M8 12h5M8 16h3"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M8 3v4M16 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>',
    inventory: '<path d="m4 7 8-4 8 4-8 4-8-4Z"/><path d="m4 7v10l8 4 8-4V7M12 11v10"/>',
    ledger: '<rect x="3" y="4" width="18" height="16" rx="4"/><path d="M7 8h10M7 12h4M7 16h4M16 12v5M14 14.5h4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/>',
    meal: '<path d="M7 3v7M4 3v4a3 3 0 0 0 6 0V3M7 10v11M16 3c-2 3-2 7 0 9h3V3h-3ZM18 12v9"/>',
    supplement: '<path d="m8.5 4.5 11 11a4.95 4.95 0 0 1-7 7l-11-11a4.95 4.95 0 0 1 7-7Z" transform="rotate(-45 12 12)"/><path d="m8 16 8-8"/>',
    training: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12M1 12h2M21 12h2"/>',
    weight: '<rect x="3" y="4" width="18" height="17" rx="5"/><path d="M8 10a5 5 0 0 1 8 0M12 10l2-2M8 16h8"/>',
    note: '<path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    cart: '<path d="M3 4h2l2.2 10.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L20 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>',
    price: '<path d="M20 13 13 20a2 2 0 0 1-2.8 0L3 12.8V4h8.8l8.2 8.2Z"/><circle cx="8" cy="8" r="1.2"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    history: '<path d="M4 5v5h5M4.8 15a8 8 0 1 0 .7-7.8L4 10"/><path d="M12 7v5l3 2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/>',
    backup: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    privacy: '<rect x="4" y="10" width="16" height="11" rx="4"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6l-8-3Z"/><path d="m8.5 12 2.2 2.2 4.8-5"/>'
  };

  function icon(name, className) {
    return '<svg class="icon ' + (className || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || ICONS.today) + '</svg>';
  }

  function sectionTitle(name, title, caption) {
    return '<h2><span class="section-icon">' + icon(name) + '</span><span>' + title + '</span>' + (caption ? '<span class="section-caption">' + caption + '</span>' : '') + '</h2>';
  }

  var toastTimer = null;
  function toast(msg, ms) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 3000);
  }

  function modalRoot() { return document.getElementById('modal-root'); }

  var lastFocused = null;
  var keyHandler = null;

  function focusables(root) {
    return Array.prototype.slice.call(root.querySelectorAll(
      'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'
    )).filter(function (n) { return !n.disabled && n.offsetParent !== null; });
  }

  function closeModal() {
    var root = modalRoot();
    if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
    if (root) { root.innerHTML = ''; root.classList.remove('show'); }
    document.body.style.overflow = '';
    if (lastFocused && lastFocused.isConnected && lastFocused.focus) lastFocused.focus();
    lastFocused = null;
  }

  // opts: {title, body(html string), actions:[{label, primary, onClick}], dismissible, onMount(el)}
  function openModal(opts) {
    opts = opts || {};
    var root = modalRoot();
    if (!root) return;
    if (!lastFocused) lastFocused = document.activeElement;
    if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }

    var actions = (opts.actions || []).map(function (a, i) {
      return '<button class="btn ' + (a.primary ? 'btn-primary' : 'btn-ghost') + '" data-action-idx="' + i + '">' + a.label + '</button>';
    }).join('');
    root.innerHTML =
      '<div class="overlay">' +
      '<div class="modal" role="dialog" aria-modal="true" tabindex="-1"' +
        (opts.title ? ' aria-labelledby="modal-title"' : ' aria-label="对话框"') + '>' +
      (opts.title ? '<h3 class="modal-title" id="modal-title">' + opts.title + '</h3>' : '') +
      '<div class="modal-body">' + (opts.body || '') + '</div>' +
      (actions ? '<div class="modal-actions">' + actions + '</div>' : '') +
      '</div></div>';
    root.classList.add('show');
    document.body.style.overflow = 'hidden';

    var modal = root.querySelector('.modal');

    var overlay = root.querySelector('.overlay');
    if (opts.dismissible !== false) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeModal();
      });
    }

    keyHandler = function (e) {
      if (e.key === 'Escape' && opts.dismissible !== false) {
        e.preventDefault();
        closeModal();
        return;
      }
      if (e.key !== 'Tab') return;
      var f = focusables(modal);
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keyHandler);

    (opts.actions || []).forEach(function (a, i) {
      var btn = root.querySelector('[data-action-idx="' + i + '"]');
      if (btn) btn.addEventListener('click', function () {
        var keep = a.onClick ? a.onClick(root) : false;
        // onClick 可能打开了新弹窗，此时不要关掉它。
        if (!keep && modal.isConnected) closeModal();
      });
    });
    if (opts.onMount) opts.onMount(root);

    var initial = modal.querySelector('input, select, textarea') || focusables(modal)[0] || modal;
    if (initial && initial.focus) initial.focus();
  }

  function confirm(title, message, onYes, yesLabel) {
    openModal({
      title: title,
      body: '<p class="muted">' + message + '</p>',
      actions: [
        { label: '取消' },
        { label: yesLabel || '确定', primary: true, onClick: function () { onYes(); } }
      ]
    });
  }

  App.ui = { toast: toast, openModal: openModal, closeModal: closeModal, confirm: confirm, icon: icon, sectionTitle: sectionTitle };
})();
