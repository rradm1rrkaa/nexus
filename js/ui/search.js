/* Nexus — поиск во всю ширину левой колонки с подсказками:
   «Контакты», «Сообщения», «Фильтры», а при пустом поле — «Недавние запросы». */
(function (N) {
  'use strict';
  var box, input, panel, clearBtn, kbd, opts;
  var items = [], active = -1, reqToken = 0, lastQuery = '';

  function isTypingTarget(t) {
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  function mount(el, o) {
    box = el; opts = o;
    el.innerHTML =
      '<label class="sr-only" for="searchInput">Поиск</label>' +
      '<span class="search__ic">' + N.icon('search', 20) + '</span>' +
      '<input id="searchInput" class="search__input" type="text" placeholder="Поиск: имя, номер, сообщение" autocomplete="off" spellcheck="false" ' +
      'role="combobox" aria-expanded="false" aria-controls="searchSuggest" aria-autocomplete="list">' +
      '<kbd class="search__kbd" aria-hidden="true">Ctrl K</kbd>' +
      '<button type="button" class="icon-btn search__clear" aria-label="Очистить поиск" hidden>' + N.icon('x', 18) + '</button>' +
      '<div class="suggest" id="searchSuggest" role="listbox" aria-label="Подсказки поиска" hidden></div>';
    input = N.$('.search__input', el);
    panel = N.$('.suggest', el);
    clearBtn = N.$('.search__clear', el);
    kbd = N.$('.search__kbd', el);

    var notify = N.debounce(function (q) { opts.onQuery(q); }, 120);
    input.addEventListener('input', function () { syncChrome(); notify(input.value); update(); });
    input.addEventListener('focus', update);
    input.addEventListener('blur', function () { setTimeout(hide, 120); });
    input.addEventListener('keydown', onKey);
    clearBtn.addEventListener('click', function () { clear(); input.focus(); });
    panel.addEventListener('mousedown', function (e) { e.preventDefault(); }); // не терять фокус
    panel.addEventListener('click', function (e) {
      var it = e.target.closest('[data-idx]');
      if (it) choose(items[+it.dataset.idx]);
    });

    document.addEventListener('mousedown', function (e) { if (!box.contains(e.target)) hide(); }, true);
    document.addEventListener('focusin', function (e) { if (!box.contains(e.target)) hide(); });

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.code === 'KeyK')) {
        if (!document.contains(input) || input.offsetParent === null) return;
        e.preventDefault(); input.focus(); input.select();
      } else if (e.key === '/' && !isTypingTarget(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!document.contains(input) || input.offsetParent === null) return;
        e.preventDefault(); input.focus();
      }
    });
  }

  function syncChrome() {
    var has = !!input.value;
    clearBtn.hidden = !has;
    kbd.hidden = has;
  }

  function clear() {
    input.value = ''; syncChrome(); opts.onQuery(''); hide();
  }

  function hide() {
    panel.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1;
  }

  function update() {
    if (document.activeElement !== input) return;
    var q = input.value.trim();
    lastQuery = q;
    var t = ++reqToken;
    if (!q) {
      N.api.getRecentSearches().then(function (rec) {
        if (t !== reqToken) return;
        items = rec.map(function (r) { return { type: 'recent', q: r }; });
        if (!items.length) { hide(); return; }
        render([{ title: 'Недавние запросы', items: items.map(function (it, i) { return { it: it, i: i }; }) }]);
      });
      return;
    }
    N.api.search(q, N.app.ui.direction).then(function (res) {
      if (t !== reqToken) return;
      items = [];
      var groups = [];
      function group(title, arr, map) {
        if (!arr.length) return;
        var g = { title: title, items: [] };
        arr.forEach(function (x) { var it = map(x); g.items.push({ it: it, i: items.length }); items.push(it); });
        groups.push(g);
      }
      group('Контакты', res.contacts, function (c) { return Object.assign({ type: 'contact' }, c); });
      group('Сообщения', res.messages, function (m) { return Object.assign({ type: 'message' }, m); });
      group('Фильтры', res.filters, function (f) { return Object.assign({ type: 'filter' }, f); });
      render(groups);
    });
  }

  function itemHtml(it, i) {
    var q = lastQuery, inner = '';
    if (it.type === 'recent') {
      inner = '<span class="suggest__ic">' + N.icon('clock', 16) + '</span><span class="suggest__main"><span class="suggest__title">' + N.esc(it.q) + '</span></span>';
    } else if (it.type === 'contact') {
      var sub = it.role === 'parent' ? 'Родитель · ' + it.childName : it.track + ' · ' + it.course + ' курс';
      inner = N.avatar(it.name, 32) + '<span class="suggest__main"><span class="suggest__title">' + N.highlight(it.name, q) + '</span>' +
        '<span class="suggest__sub">' + N.highlight(N.fmtPhone(it.phone), /\d/.test(q) ? '' : q) + ' · ' + N.esc(sub) + '</span></span>';
    } else if (it.type === 'message') {
      inner = '<span class="suggest__ic">' + N.icon(it.note ? 'lock' : 'chat', 16) + '</span><span class="suggest__main"><span class="suggest__title"><span class="suggest__date">' + N.esc(N.fmtListDate(it.at)) + '</span>' +
        N.esc(it.name) + '</span><span class="suggest__sub">' + N.highlight(it.snippet, q) + '</span></span>';
    } else if (it.type === 'filter') {
      inner = '<span class="suggest__ic">' + N.icon('filter', 16) + '</span><span class="suggest__main"><span class="suggest__title">' + N.highlight(it.label, q) + '</span>' +
        '<span class="suggest__sub">Применить фильтр</span></span>';
    }
    return '<div class="suggest__item" role="option" id="sg_' + i + '" data-idx="' + i + '" aria-selected="false">' + inner + '</div>';
  }

  function render(groups) {
    if (!groups.length) {
      panel.innerHTML = '<div class="suggest__empty">' + N.illustrations.notFound + '<div>Ничего не найдено</div><div class="suggest__empty-sub">Попробуйте имя, номер в любом формате или слово из переписки</div></div>';
    } else {
      panel.innerHTML = groups.map(function (g) {
        return '<div class="suggest__group" role="group" aria-label="' + N.esc(g.title) + '"><div class="suggest__group-title">' + N.esc(g.title) + '</div>' +
          g.items.map(function (x) { return itemHtml(x.it, x.i); }).join('') + '</div>';
      }).join('');
    }
    active = -1;
    panel.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function setActive(i) {
    var els = N.$$('.suggest__item', panel);
    if (!els.length) return;
    active = (i + els.length) % els.length;
    els.forEach(function (el, k) { el.setAttribute('aria-selected', String(k === active)); });
    var el = els[active];
    el.scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', el.id);
  }

  function onKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (panel.hidden) update(); else setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (!panel.hidden && active >= 0 && items[active]) choose(items[active]);
      else if (!panel.hidden && items.length && items[0].type !== 'recent') choose(items[0]);
      else { N.api.addRecentSearch(input.value); hide(); }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (input.value) clear(); else { hide(); input.blur(); }
    }
  }

  function choose(it) {
    if (!it) return;
    if (it.type === 'recent') { input.value = it.q; syncChrome(); opts.onQuery(it.q); update(); return; }
    N.api.addRecentSearch(input.value);
    hide();
    if (it.type === 'contact') { opts.onOpenContact(it.id); input.blur(); }
    else if (it.type === 'message') { opts.onOpenMessage(it.dialogId, it.msgId); input.blur(); }
    else if (it.type === 'filter') { input.value = ''; syncChrome(); opts.onQuery(''); opts.onApplyFilter(it.kind, it.value); }
  }

  N.ui.search = {
    mount: mount,
    clear: function () { if (input) { input.value = ''; syncChrome(); opts.onQuery(''); hide(); } },
    focus: function () { if (input) input.focus(); }
  };
})(window.Nexus);
