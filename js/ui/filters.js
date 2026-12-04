/* Nexus — фильтры вместо меток: роль, группа (Design/Programming), курс, источник лида. */
(function (N) {
  'use strict';
  var KIND_ORDER = ['roles', 'tracks', 'courses', 'channels', 'sources', 'statuses'];

  function current() { return N.clone(N.app.ui.filters) || N.store.emptyFilters(); }
  function parse(kind, v) { return kind === 'courses' ? Number(v) : v; }

  function label(kind, value) {
    if (kind === 'roles') return value === 'parent' ? 'Родители' : 'Студенты';
    if (kind === 'courses') return 'Курс ' + value;
    if (kind === 'statuses') return value === 'closed' ? 'Закрытые' : 'Открытые';
    if (kind === 'channels') return N.channels.title(value);
    return String(value);
  }

  function count(f) { f = f || current(); return KIND_ORDER.reduce(function (s, k) { return s + (f[k] ? f[k].length : 0); }, 0); }

  function setFilters(f) { N.app.updateUi({ filters: f }); }

  function toggle(kind, value) {
    var f = current();
    var arr = f[kind] || (f[kind] = []);
    var i = arr.indexOf(value);
    if (i === -1) arr.push(value); else arr.splice(i, 1);
    setFilters(f);
  }

  function apply(kind, value) {
    var f = current();
    var arr = f[kind] || (f[kind] = []);
    if (arr.indexOf(value) === -1) arr.push(value);
    setFilters(f);
  }

  function remove(kind, value) {
    var f = current();
    f[kind] = (f[kind] || []).filter(function (x) { return x !== value; });
    setFilters(f);
  }

  function reset() { N.app.updateUi({ filters: N.store.emptyFilters(), onlyAwaiting: false }); }

  function chip(kind, value, text, on) {
    return '<button type="button" class="chip" data-action="toggle" data-kind="' + kind + '" data-value="' + N.esc(value) + '" aria-pressed="' + on + '">' +
      (on ? N.icon('check', 14) : '') + N.esc(text) + '</button>';
  }

  function render() {
    var f = current(), dir = N.app.directory;
    var on = function (k, v) { return (f[k] || []).indexOf(v) !== -1; };
    return '<div class="pop-head"><span class="pop-title">Фильтры</span></div>' +
      '<div class="fgroup"><div class="fgroup__label">Роль</div><div class="fgroup__chips">' +
      dir.roles.map(function (r) { return chip('roles', r.v, r.l, on('roles', r.v)); }).join('') + '</div></div>' +
      '<div class="fgroup"><div class="fgroup__label">Группа</div><div class="fgroup__chips">' +
      dir.tracks.map(function (t) { return chip('tracks', t, t, on('tracks', t)); }).join('') + '</div></div>' +
      '<div class="fgroup"><div class="fgroup__label">Курс</div><div class="fgroup__chips">' +
      dir.courses.map(function (c) { return chip('courses', c, String(c), on('courses', c)); }).join('') + '</div></div>' +
      '<div class="fgroup"><div class="fgroup__label">Мессенджер</div><div class="fgroup__chips">' +
      ['whatsapp', 'telegram'].map(function (c) { return chip('channels', c, N.channels.title(c), on('channels', c)); }).join('') + '</div></div>' +
      '<div class="fgroup"><div class="fgroup__label">Статус</div><div class="fgroup__chips">' +
      chip('statuses', 'closed', 'Закрытые', on('statuses', 'closed')) + '</div></div>' +
      '<div class="fgroup"><div class="fgroup__label">Источник лида</div><div class="fgroup__list">' +
      dir.leadSources.map(function (s) {
        return '<label class="check-row"><input type="checkbox" data-kind="sources" value="' + N.esc(s) + '"' + (on('sources', s) ? ' checked' : '') + '><span class="check-row__box">' + N.icon('check', 14) + '</span><span>' + N.esc(s) + '</span></label>';
      }).join('') + '</div></div>' +
      '<div class="pop-foot"><button type="button" class="btn btn--ghost" data-action="reset">Сбросить</button><button type="button" class="btn btn--primary" data-action="done">Готово</button></div>';
  }

  function open(anchor) {
    N.popover.open(anchor, {
      html: render(), placement: 'bottom-end', className: 'filters-pop', label: 'Фильтры',
      onAction: function (action, t, e, h) {
        if (action === 'toggle') { toggle(t.dataset.kind, parse(t.dataset.kind, t.dataset.value)); h.setContent(render()); }
        else if (action === 'reset') { N.app.updateUi({ filters: N.store.emptyFilters() }); h.setContent(render()); }
        else if (action === 'done') h.close();
      },
      onChange: function (e, h) {
        var t = e.target;
        if (t.matches('input[type="checkbox"][data-kind]')) { toggle(t.dataset.kind, t.value); }
      }
    });
  }

  /** Строка удаляемых чипов активных фильтров под поиском. */
  function chipsHtml() {
    var f = current(), out = '';
    if (N.app.ui.onlyAwaiting) out += '<span class="tag-chip">Ждут ответа<button type="button" data-action="remove-awaiting" aria-label="Убрать фильтр «Ждут ответа»">' + N.icon('x', 14) + '</button></span>';
    KIND_ORDER.forEach(function (k) {
      (f[k] || []).forEach(function (v) {
        var l = (k === 'sources' ? 'Источник: ' : '') + label(k, v);
        out += '<span class="tag-chip">' + N.esc(l) + '<button type="button" data-action="remove-filter" data-kind="' + k + '" data-value="' + N.esc(v) + '" aria-label="Убрать фильтр ' + N.esc(l) + '">' + N.icon('x', 14) + '</button></span>';
      });
    });
    return out;
  }

  N.ui.filters = { open: open, toggle: toggle, apply: apply, remove: remove, reset: reset, count: count, chipsHtml: chipsHtml, label: label, parse: parse };
})(window.Nexus);
