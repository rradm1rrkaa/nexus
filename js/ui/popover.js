/* Nexus — общий поповер/меню: позиционирование у якоря или в точке, Esc, клик вне.
   Одновременно открыт один поповер. Содержимое — HTML-строка; клики по [data-action] уходят в onAction. */
(function (N) {
  'use strict';
  var current = null;

  function position(c) {
    var el = c.el;
    var r = c.rect || (c.anchor && c.anchor.getBoundingClientRect());
    if (!r) return;
    el.style.maxHeight = '';
    var pw = el.offsetWidth, ph = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, g = 6;
    var parts = (c.placement || 'bottom-start').split('-'), side = parts[0], align = parts[1] || 'start';
    var spaceBelow = vh - r.bottom - g - 8;
    var spaceAbove = r.top - g - 8;
    var useTop = side === 'top';
    if (!useTop && ph > spaceBelow && spaceAbove > spaceBelow) useTop = true;
    else if (useTop && ph > spaceAbove && spaceBelow > spaceAbove) useTop = false;
    var avail = useTop ? spaceAbove : spaceBelow;
    if (avail > 0 && ph > avail) {
      el.style.maxHeight = Math.max(140, Math.floor(avail)) + 'px';
      ph = el.offsetHeight;
    }
    var top = useTop ? r.top - ph - g : r.bottom + g;
    var left = align === 'end' ? r.right - pw : align === 'center' ? r.left + r.width / 2 - pw / 2 : r.left;
    left = Math.max(8, Math.min(left, vw - pw - 8));
    top = Math.max(8, Math.min(top, vh - ph - 8));
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
  }

  function onDown(e) {
    if (!current) return;
    if (current.el.contains(e.target)) return;
    if (current.anchor && current.anchor.contains(e.target)) return; // переключение обрабатывает вызывающий код
    close();
  }
  function onKey(e) {
    if (!current) return;
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      close(true);
      return;
    }
    if (current.onKeydown) current.onKeydown(e, current.handle);
  }
  function onResize() { close(); }

  function close(restoreFocus) {
    if (!current) return;
    var c = current;
    current = null;
    c.el.remove();
    document.removeEventListener('mousedown', onDown, true);
    document.removeEventListener('touchstart', onDown, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', onResize);
    if (c.anchor) c.anchor.setAttribute('aria-expanded', 'false');
    if (c.onClose) c.onClose();
    if (restoreFocus && c.anchor && document.contains(c.anchor) && c.restoreFocus !== false) c.anchor.focus({ preventScroll: true });
  }

  /**
   * open(anchor, opts)
   * opts: { html, placement:'bottom-start'|'top-end'…, className, role, label, rect,
   *         onAction(action, target, event, handle), onInput(event, handle), onKeydown(event, handle),
   *         onOpen(handle), onClose(), focus: селектор или true }
   * Повторный вызов с тем же якорем закрывает поповер (toggle).
   */
  function open(anchor, opts) {
    var label = (opts && opts.label) || '';
    if (current && anchor && current.anchor === anchor && current.label === label && !opts.rect) { close(); return null; }
    close();
    var el = document.createElement('div');
    el.className = 'popover' + (opts.className ? ' ' + opts.className : '');
    el.setAttribute('role', opts.role || 'dialog');
    if (opts.label) el.setAttribute('aria-label', opts.label);
    el.innerHTML = opts.html || '';
    document.body.appendChild(el);

    var c = { el: el, anchor: anchor, label: label, rect: opts.rect || null, placement: opts.placement, onClose: opts.onClose, onKeydown: opts.onKeydown, restoreFocus: opts.restoreFocus };
    var handle = {
      el: el,
      close: function () { if (current === c) close(); },
      setContent: function (html) { el.innerHTML = html; position(c); },
      reposition: function () { position(c); },
      isOpen: function () { return current === c; }
    };
    c.handle = handle;
    current = c;

    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-action]');
      if (!t || !el.contains(t)) return;
      if (t.disabled) return;
      if (opts.onAction) opts.onAction(t.dataset.action, t, e, handle);
    });
    if (opts.onInput) el.addEventListener('input', function (e) { opts.onInput(e, handle); });
    if (opts.onChange) el.addEventListener('change', function (e) { opts.onChange(e, handle); });

    if (anchor) anchor.setAttribute('aria-expanded', 'true');
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('touchstart', onDown, { capture: true, passive: true });
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    position(c);
    if (opts.onOpen) opts.onOpen(handle);
    if (opts.focus) {
      var f = typeof opts.focus === 'string' ? el.querySelector(opts.focus) : el.querySelector('input,textarea,button,[tabindex]');
      if (f) f.focus({ preventScroll: true });
    }
    return handle;
  }

  /** Контекстное меню в точке (x, y). */
  function openAt(x, y, opts) {
    var o = Object.assign({}, opts, { rect: { left: x, right: x, top: y, bottom: y, width: 0, height: 0 } });
    return open(opts.anchor || null, o);
  }

  /** Пункт меню: иконка + подпись (+ пояснение / отметка). */
  N.ui.mi = function (action, icon, label, o) {
    o = o || {};
    var attrs = '';
    if (o.data) Object.keys(o.data).forEach(function (k) { attrs += ' data-' + k + '="' + N.esc(o.data[k]) + '"'; });
    return '<button type="button" role="menuitem" class="menu-item' + (o.danger ? ' menu-item--danger' : '') + (o.cls ? ' ' + o.cls : '') + '" data-action="' + action + '"' + attrs + (o.disabled ? ' disabled' : '') + '>' +
      (icon ? N.icon(icon, 18) : '') +
      '<span class="menu-item__body"><span class="menu-item__label">' + N.esc(label) + '</span>' + (o.hint ? '<span class="menu-item__hint">' + N.esc(o.hint) + '</span>' : '') + '</span>' +
      (o.check ? '<span class="menu-item__check">' + N.icon('check', 18) + '</span>' : '') +
      (o.chevron ? '<span class="menu-item__chev">' + N.icon('chevronRight', 16) + '</span>' : '') +
      (o.after || '') + '</button>';
  };

  N.popover = { open: open, openAt: openAt, close: close, isOpen: function () { return !!current; }, current: function () { return current && current.handle; } };
})(window.Nexus);
