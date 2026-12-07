/* Nexus — тосты в правом нижнем углу: стек до 3, новые снизу, автозакрытие 6 с, пауза при наведении. */
(function (N) {
  'use strict';
  var MAX = 3, DURATION = 6000;
  var root = null;

  function ensureRoot() {
    if (root && document.body.contains(root)) return root;
    root = document.createElement('div');
    root.className = 'toasts';
    root.setAttribute('aria-live', 'polite');
    root.setAttribute('aria-relevant', 'additions');
    document.body.appendChild(root);
    return root;
  }

  function dismiss(el) {
    if (!el || el.dataset.leaving) return;
    el.dataset.leaving = '1';
    clearTimeout(el._t);
    if (N.prefersReducedMotion()) { el.remove(); return; }
    el.classList.add('is-leaving');
    setTimeout(function () { el.remove(); }, 180);
  }

  /**
   * show({ title, text, avatarName, icon, tone, actionLabel, onAction, onClick, duration })
   * Возвращает функцию закрытия.
   */
  function show(o) {
    var r = ensureRoot();
    var el = document.createElement('div');
    el.className = 'toast' + (o.onClick ? ' is-clickable' : '') + (o.tone ? ' toast--' + o.tone : '');
    el.setAttribute('role', 'status');
    var lead = o.avatarName ? N.avatar(o.avatarName, 36) : '<span class="toast__icon">' + N.icon(o.icon || 'info', 18) + '</span>';
    el.innerHTML = lead +
      '<div class="toast__body">' +
      (o.title ? '<div class="toast__title">' + N.esc(o.title) + '</div>' : '') +
      (o.text ? '<div class="toast__text">' + N.esc(o.text) + '</div>' : '') +
      (o.actionLabel ? '<button type="button" class="btn btn--sm btn--soft toast__action" data-toast="action">' + N.esc(o.actionLabel) + '</button>' : '') +
      '</div>' +
      (o.onClick && !o.actionLabel ? '<span class="toast__go" aria-hidden="true">' + N.icon('chevronRight', 16) + '</span>' : '') +
      '<button type="button" class="icon-btn toast__close" data-toast="close" aria-label="Закрыть уведомление">' + N.icon('x', 16) + '</button>';

    var remaining = o.duration || DURATION, started;
    function start() { started = Date.now(); el._t = setTimeout(function () { dismiss(el); }, remaining); }
    function pause() { clearTimeout(el._t); remaining -= Date.now() - started; }
    el.addEventListener('mouseenter', pause);
    el.addEventListener('mouseleave', start);
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-toast]');
      if (b && b.dataset.toast === 'close') { dismiss(el); return; }
      if (b && b.dataset.toast === 'action') { if (o.onAction) o.onAction(); dismiss(el); return; }
      if (o.onClick) { o.onClick(); dismiss(el); }
    });

    r.appendChild(el);
    var items = Array.prototype.filter.call(r.children, function (x) { return !x.dataset.leaving; });
    while (items.length > MAX) { dismiss(items.shift()); }
    start();
    return function () { dismiss(el); };
  }

  N.toast = {
    show: show,
    /** info(title, icon, text, onClick) — onClick: клик по уведомлению ведёт к делу (чат, группа…). */
    info: function (title, icon, text, onClick) { return show({ title: title, text: text, icon: icon || 'check', onClick: onClick }); }
  };
})(window.Nexus);
