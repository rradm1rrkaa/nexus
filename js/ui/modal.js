/* Nexus — модальное окно: затемнение, Esc, ловушка фокуса, делегирование data-action.
   Одновременно открыто одно окно (поверх него можно открыть поповер). */
(function (N) {
  'use strict';
  var cur = null;

  function focusables(el) {
    return N.$$('button:not([disabled]),input:not([disabled]):not([type="hidden"]),select,textarea,[tabindex]:not([tabindex="-1"])', el)
      .filter(function (x) { return x.offsetParent !== null; });
  }

  function close() {
    if (!cur) return;
    var c = cur; cur = null;
    N.popover.close();
    document.removeEventListener('keydown', c.onKey, true);
    c.wrap.classList.add('is-leaving');
    setTimeout(function () { if (c.wrap.parentNode) c.wrap.parentNode.removeChild(c.wrap); }, N.prefersReducedMotion() ? 0 : 160);
    document.body.classList.remove('has-modal');
    if (c.opts.onClose) c.opts.onClose();
    if (c.prevFocus && document.contains(c.prevFocus)) c.prevFocus.focus({ preventScroll: true });
  }

  /**
   * open({ title, icon, html, foot, size:'sm'|'md'|'lg'|'xl', onAction(action, el, e, h), onInput, onChange, onSubmit(form, h), onOpen(h), onClose })
   * Возвращает handle { el, body, close, setBody(html), setFoot(html), setTitle(t) }.
   */
  function open(opts) {
    close();
    var wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = '<div class="modal modal--' + (opts.size || 'md') + '" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' +
      '<header class="modal__head">' + (opts.icon ? '<span class="modal__icon">' + N.icon(opts.icon, 20) + '</span>' : '') +
      '<h2 class="modal__title" id="modalTitle">' + N.esc(opts.title || '') + '</h2>' +
      '<button type="button" class="icon-btn" data-action="modal-close" aria-label="Закрыть">' + N.icon('x', 20) + '</button></header>' +
      '<div class="modal__body"></div><footer class="modal__foot"></footer></div>';
    document.body.appendChild(wrap);
    document.body.classList.add('has-modal');
    var el = N.$('.modal', wrap), body = N.$('.modal__body', wrap), foot = N.$('.modal__foot', wrap);
    var h = {
      el: el, body: body, close: close,
      setBody: function (html) { body.innerHTML = html; },
      setFoot: function (html) { foot.innerHTML = html || ''; foot.hidden = !html; },
      setTitle: function (t) { N.$('.modal__title', el).textContent = t; },
      isOpen: function () { return !!cur && cur.wrap === wrap; }
    };
    h.setBody(opts.html || '');
    h.setFoot(opts.foot || '');

    wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) wrap.dataset.downOutside = '1'; else delete wrap.dataset.downOutside; });
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap && wrap.dataset.downOutside) { close(); return; }
      var a = e.target.closest('[data-action]');
      if (!a || !el.contains(a) || a.disabled) return;
      if (a.dataset.action === 'modal-close') { close(); return; }
      if (opts.onAction) opts.onAction(a.dataset.action, a, e, h);
    });
    if (opts.onInput) el.addEventListener('input', function (e) { opts.onInput(e, h); });
    if (opts.onChange) el.addEventListener('change', function (e) { opts.onChange(e, h); });
    el.addEventListener('submit', function (e) { e.preventDefault(); if (opts.onSubmit) opts.onSubmit(e.target, h); });

    var onKey = function (e) {
      if (!cur || cur.wrap !== wrap) return;
      if (e.key === 'Escape' && !N.popover.isOpen()) { e.preventDefault(); close(); return; }
      if (e.key === 'Tab') {
        var f = focusables(el); if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    cur = { wrap: wrap, opts: opts, onKey: onKey, prevFocus: document.activeElement };
    var auto = N.$('[autofocus]', el) || focusables(body)[0];
    if (auto) setTimeout(function () { auto.focus({ preventScroll: true }); }, 30);
    if (opts.onOpen) opts.onOpen(h);
    return h;
  }

  /** Подтверждение действия (без window.confirm). */
  function confirm(o) {
    return open({
      title: o.title, icon: o.icon || 'info', size: 'sm',
      html: '<p class="modal__text">' + N.esc(o.text || '') + '</p>',
      foot: '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>' +
        '<button type="button" class="btn ' + (o.danger ? 'btn--danger' : 'btn--primary') + '" data-action="ok" autofocus>' + N.esc(o.okLabel || 'Подтвердить') + '</button>',
      onAction: function (a, t, e, h) { if (a === 'ok') { h.close(); if (o.onOk) o.onOk(); } }
    });
  }

  /** Скачать данные файлом (экспорт персональных данных, CSV). */
  N.download = function (name, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/json;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); if (a.parentNode) a.parentNode.removeChild(a); }, 500);
  };

  N.modal = { open: open, close: close, confirm: confirm, isOpen: function () { return !!cur; } };
})(window.Nexus);
