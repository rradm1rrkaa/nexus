/* Nexus — фильтр людей для модулей «Рассылки» и «Контакты» (как фильтры списка диалогов):
   курс, направление, учебная группа, мессенджер (+ обезличенные в контактах).
   Состояние хранит сам модуль: f = { courses:[], tracks:[], groups:[], channels:[], flags:[] }. */
(function (N) {
  'use strict';
  var KINDS = ['courses', 'tracks', 'groups', 'channels', 'flags'];

  function empty() { return { courses: [], tracks: [], groups: [], channels: [], flags: [] }; }
  function count(f) { return KINDS.reduce(function (s, k) { return s + (f[k] ? f[k].length : 0); }, 0); }
  function has(f, k, v) { return (f[k] || []).indexOf(v) !== -1; }

  /** Подходит ли контакт под фильтр (внутри вида — «или», между видами — «и»). */
  function match(c, f) {
    if (f.courses.length && f.courses.indexOf(Number(c.course)) === -1) return false;
    if (f.tracks.length && f.tracks.indexOf(c.track) === -1) return false;
    if (f.groups.length && f.groups.indexOf(c.group) === -1) return false;
    if (f.channels.length && f.channels.indexOf(c.channel) === -1) return false;
    if (has(f, 'flags', 'anonymized') && !c.anonymized) return false;
    return true;
  }

  function label(k, v) {
    if (k === 'courses') return v + ' курс';
    if (k === 'channels') return N.channels.title(v);
    if (k === 'flags') return 'Обезличенные';
    return String(v);
  }
  function parse(k, v) { return k === 'courses' ? Number(v) : v; }

  function toggle(f, k, v) {
    var a = f[k] || (f[k] = []), i = a.indexOf(v);
    if (i === -1) a.push(v); else a.splice(i, 1);
  }

  function button(f) {
    var n = count(f);
    return '<button type="button" class="filters-btn' + (n ? ' is-active' : '') + '" data-action="pf-open" aria-haspopup="dialog" aria-label="Фильтры' + (n ? ' (' + n + ')' : '') + '" data-tip="Курс, направление, группа, мессенджер" data-tip-pos="bottom-end">' +
      N.icon('filter', 18) + (n ? '<span class="filters-btn__count">' + n + '</span>' : '') + '</button>';
  }

  /** Обновить существующую кнопку фильтра на месте (не заменяя DOM-узел, чтобы поповер не терял якорь). */
  function syncButton(btn, f) {
    if (!btn) return;
    var n = count(f);
    btn.classList.toggle('is-active', n > 0);
    btn.setAttribute('aria-label', 'Фильтры' + (n ? ' (' + n + ')' : ''));
    var badge = N.$('.filters-btn__count', btn);
    if (n) {
      if (!badge) { badge = document.createElement('span'); badge.className = 'filters-btn__count'; btn.appendChild(badge); }
      badge.textContent = String(n);
    } else if (badge) {
      badge.remove();
    }
  }

  function chips(f) {
    var out = '';
    KINDS.forEach(function (k) {
      (f[k] || []).forEach(function (v) {
        var l = label(k, v);
        out += '<span class="tag-chip">' + N.esc(l) + '<button type="button" data-action="pf-remove" data-kind="' + k + '" data-value="' + N.esc(v) + '" aria-label="Убрать фильтр ' + N.esc(l) + '">' + N.icon('x', 14) + '</button></span>';
      });
    });
    return out ? out + '<button type="button" class="link-btn pf-reset" data-action="pf-reset">Сбросить</button>' : '';
  }

  function chip(k, v, text, on) {
    return '<button type="button" class="chip" data-action="pf-toggle" data-kind="' + k + '" data-value="' + N.esc(v) + '" aria-pressed="' + on + '">' + (on ? N.icon('check', 14) : '') + N.esc(text) + '</button>';
  }

  /** Поповер. contacts — чтобы собрать курсы и учебные группы, которые реально есть. o: { flags, onChange } */
  function open(anchor, f, contacts, o) {
    o = o || {};
    function uniq(key) { return contacts.map(function (c) { return c[key]; }).filter(function (x, i, a) { return x != null && x !== '' && a.indexOf(x) === i; }).sort(); }
    function html() {
      var courses = uniq('course').map(Number).sort(function (a, b) { return a - b; });
      var tracks = uniq('track');
      var groups = uniq('group').sort(function (a, b) { return String(a).localeCompare(String(b), 'ru', { numeric: true }); });
      return '<div class="pop-head"><span class="pop-title">Фильтры</span></div>' +
        '<div class="fgroup"><div class="fgroup__label">Курс</div><div class="fgroup__chips">' + courses.map(function (c) { return chip('courses', c, c + ' курс', has(f, 'courses', c)); }).join('') + '</div></div>' +
        '<div class="fgroup"><div class="fgroup__label">Направление</div><div class="fgroup__chips">' + tracks.map(function (t) { return chip('tracks', t, t, has(f, 'tracks', t)); }).join('') + '</div></div>' +
        '<div class="fgroup"><div class="fgroup__label">Учебная группа</div><div class="fgroup__chips">' + groups.map(function (g) { return chip('groups', g, g, has(f, 'groups', g)); }).join('') + '</div></div>' +
        '<div class="fgroup"><div class="fgroup__label">Мессенджер</div><div class="fgroup__chips">' + ['whatsapp', 'telegram'].map(function (c) { return chip('channels', c, N.channels.title(c), has(f, 'channels', c)); }).join('') + '</div></div>' +
        (o.flags ? '<div class="fgroup"><div class="fgroup__label">Данные</div><div class="fgroup__chips">' + chip('flags', 'anonymized', 'Обезличенные', has(f, 'flags', 'anonymized')) + '</div></div>' : '') +
        '<div class="pop-foot"><button type="button" class="btn btn--ghost" data-action="pf-clear">Сбросить</button><button type="button" class="btn btn--primary" data-action="pf-done">Готово</button></div>';
    }
    N.popover.open(anchor, {
      html: html(), placement: 'bottom-end', className: 'filters-pop', label: 'Фильтры',
      onAction: function (a, t, e, h) {
        if (a === 'pf-toggle') { toggle(f, t.dataset.kind, parse(t.dataset.kind, t.dataset.value)); h.setContent(html()); if (o.onChange) o.onChange(); }
        else if (a === 'pf-clear') { KINDS.forEach(function (k) { f[k] = []; }); h.setContent(html()); if (o.onChange) o.onChange(); }
        else if (a === 'pf-done') h.close();
      }
    });
  }

  /** Обработать клик по кнопке/чипам фильтра внутри модуля. Возвращает true, если клик был наш. */
  function handle(a, f, contacts, o) {
    var act = a.dataset.action;
    if (act === 'pf-open') { open(a, f, contacts, o); return true; }
    if (act === 'pf-remove') { toggle(f, a.dataset.kind, parse(a.dataset.kind, a.dataset.value)); if (o.onChange) o.onChange(); return true; }
    if (act === 'pf-reset') { KINDS.forEach(function (k) { f[k] = []; }); if (o.onChange) o.onChange(); return true; }
    return false;
  }

  N.ui.peopleFilter = { empty: empty, count: count, match: match, button: button, syncButton: syncButton, chips: chips, open: open, handle: handle };
})(window.Nexus);
