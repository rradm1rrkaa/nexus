/* Nexus — вкладка «Заметки» (как «Избранное» в WhatsApp): личное пространство куратора.
   Слева — список с поиском, справа — лента карточек и поле для своих заметок.
   ДОПУЩЕНИЕ: пожелание в ТЗ обрывается; трактуем как «Избранное» WhatsApp — сохранённые сообщения + свои записи. */
(function (N) {
  'use strict';
  var side, main, listEl, feedEl, innerEl, input, searchInput, q = '', activeId = null, token = 0, firstRender = true;

  function mount(sideEl, mainEl) {
    side = sideEl; main = mainEl;
    side.innerHTML =
      '<div class="side-head">' +
      '  <div class="side-title"><span>Заметки</span><span class="side-title__sub">Личное · видно только вам</span></div>' +
      '  <div class="search"><span class="search__ic">' + N.icon('search', 20) + '</span>' +
      '    <label class="sr-only" for="notesSearch">Поиск по заметкам</label>' +
      '    <input id="notesSearch" class="search__input" type="text" placeholder="Поиск по заметкам" autocomplete="off"></div>' +
      '</div>' +
      '<div class="notes-list" id="notesList" aria-label="Список заметок"></div>';
    main.innerHTML =
      '<header class="chat-head notes-head">' +
      '  <button type="button" class="icon-btn chat-head__back" data-action="notes-back" aria-label="Назад к списку заметок">' + N.icon('chevronLeft', 22) + '</button>' +
      '  <span class="notes-head__ic" aria-hidden="true">' + N.icon('bookmark', 20) + '</span>' +
      '  <div class="chat-head__text"><div class="chat-head__title">Заметки</div><div class="chat-head__meta">Сохранённые сообщения и ваши записи</div></div>' +
      '</header>' +
      '<div class="feed-wrap"><div class="feed" id="notesFeed"><div class="feed__inner" id="notesFeedInner"></div></div></div>' +
      '<div class="composer"><div class="composer__inner"><div class="composer__row">' +
      '  <div class="composer__field"><label class="sr-only" for="noteInput">Новая заметка</label><textarea id="noteInput" rows="1" placeholder="Новая заметка… Enter — сохранить"></textarea></div>' +
      '  <div class="send-split send-split--single"><button type="button" class="send-btn" data-action="note-save">' + N.icon('check', 18) + '<span class="send-btn__label">Сохранить</span></button></div>' +
      '</div></div></div>';

    listEl = N.$('#notesList', side);
    feedEl = N.$('#notesFeed', main);
    innerEl = N.$('#notesFeedInner', main);
    input = N.$('#noteInput', main);
    searchInput = N.$('#notesSearch', side);

    searchInput.addEventListener('input', N.debounce(function () { q = searchInput.value; render(); }, 120));
    searchInput.addEventListener('keydown', function (e) { if (e.key === 'Escape' && searchInput.value) { e.preventDefault(); searchInput.value = ''; q = ''; render(); } });
    input.addEventListener('input', autosize);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); saveOwn(); } });
    side.addEventListener('click', onClick);
    main.addEventListener('click', onClick);
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 142) + 'px';
  }

  function attachmentHtml(a) {
    if (!a) return '';
    if (a.kind === 'image') return a.src ? '<img class="note-card__img" src="' + N.esc(a.src) + '" alt="Фото" width="320" height="220" loading="lazy">' : '';
    if (a.kind === 'voice') return '<div class="note-card__file">' + N.icon('mic', 20) + '<span>Голосовое сообщение · ' + N.fmtDuration(a.duration) + '</span></div>';
    if (a.kind === 'sticker') return '<img class="note-card__sticker" src="' + N.esc(a.src) + '" alt="Стикер" width="96" height="96">';
    return '<div class="note-card__file">' + N.icon('file', 20) + '<span><b>' + N.esc(a.name) + '</b> · ' + N.esc(N.fmtSize(a.size)) + '</span></div>';
  }

  function sourceLabel(n) {
    var s = n.source;
    var from = s.from === 'client' ? 'сообщение клиента' : s.from === 'staff' && s.authorId ? 'от ' + N.app.staffName(s.authorId) : 'сообщение';
    return { contact: s.contactName, sub: N.app.dirTitle(s.direction) + ' · ' + from };
  }

  function cardHtml(n) {
    var head = n.kind === 'saved'
      ? (function () { var l = sourceLabel(n); return '<div class="note-card__src">' + N.icon('chat', 15) + '<b>' + N.esc(l.contact) + '</b><span>' + N.esc(l.sub) + '</span></div>'; })()
      : '<div class="note-card__src note-card__src--own">' + N.icon('edit', 15) + '<b>Моя заметка</b></div>';
    return '<article class="note-card' + (n.id === activeId ? ' is-active' : '') + '" data-note-id="' + n.id + '">' + head +
      attachmentHtml(n.attachment) +
      (n.text ? '<div class="note-card__text">' + N.highlight(n.text, q) + '</div>' : '') +
      '<div class="note-card__foot"><span class="note-card__date">' + N.esc(N.fmtTime(n.at)) + (n.kind === 'saved' ? ' · сохранено' : '') + '</span>' +
      (n.kind === 'saved' ? '<button type="button" class="btn btn--soft btn--sm" data-action="note-goto" data-id="' + n.id + '">' + N.icon('arrowUpRight', 16) + 'Перейти к сообщению</button>' : '') +
      '<button type="button" class="icon-btn icon-btn--xs icon-btn--danger" data-action="note-del" data-id="' + n.id + '" aria-label="Удалить заметку" data-tip="Удалить" data-tip-pos="top-end">' + N.icon('trash', 16) + '</button>' +
      '</div></article>';
  }

  function rowHtml(n) {
    var title = n.kind === 'saved' ? n.source.contactName : 'Моя заметка';
    var text = n.text || (n.attachment ? (n.attachment.kind === 'image' ? 'Фото' : n.attachment.kind === 'voice' ? 'Голосовое сообщение' : 'Файл: ' + n.attachment.name) : '');
    var ic = n.kind === 'own' ? 'edit' : n.attachment && n.attachment.kind === 'file' ? 'file' : n.attachment && n.attachment.kind === 'image' ? 'image' : 'bookmark';
    return '<div class="note-row' + (n.id === activeId ? ' is-active' : '') + '" role="button" tabindex="0" data-action="note-select" data-id="' + n.id + '">' +
      '<span class="note-row__ic">' + N.icon(ic, 18) + '</span><span class="note-row__body">' +
      '<span class="note-row__top"><span class="note-row__title">' + N.esc(title) + '</span><span class="note-row__date">' + N.esc(N.fmtListDate(n.at)) + '</span></span>' +
      '<span class="note-row__text">' + N.highlight(text, q) + '</span></span></div>';
  }

  function render() {
    if (!listEl) return;
    var t = ++token;
    N.api.listNotes(q).then(function (list) {
      if (t !== token) return;
      var empty = '<div class="empty-state">' + N.illustrations.notes + '<h3>' + (q ? 'Ничего не найдено' : 'Заметок пока нет') + '</h3>' +
        '<p>' + (q ? 'Попробуйте другой запрос.' : 'Сохраняйте важные сообщения сюда — через меню сообщения «В заметки». Или напишите свою заметку внизу.') + '</p></div>';
      listEl.innerHTML = list.length ? list.slice().reverse().map(rowHtml).join('') : empty;
      var near = feedEl.scrollHeight - feedEl.scrollTop - feedEl.clientHeight < 80;
      if (!list.length) { innerEl.innerHTML = empty; return; }
      var html = '', lastDay = null;
      list.forEach(function (n) {
        var day = new Date(n.at).toDateString();
        if (day !== lastDay) { html += '<div class="date-sep"><span>' + N.esc(N.fmtDateSep(n.at)) + '</span></div>'; lastDay = day; }
        html += cardHtml(n);
      });
      innerEl.innerHTML = html;
      if (near || firstRender) { feedEl.scrollTop = feedEl.scrollHeight; firstRender = false; }
    });
  }

  function select(id) {
    activeId = id;
    N.$$('.note-row', listEl).forEach(function (r) { r.classList.toggle('is-active', r.dataset.id === id); });
    N.$$('.note-card', innerEl).forEach(function (c) { c.classList.toggle('is-active', c.dataset.noteId === id); });
    N.$('#app').classList.add('mobile-chat');
    var card = innerEl.querySelector('[data-note-id="' + id + '"]');
    if (card) {
      card.scrollIntoView({ block: 'center', behavior: N.prefersReducedMotion() ? 'auto' : 'smooth' });
      card.classList.remove('is-highlight'); void card.offsetWidth; card.classList.add('is-highlight');
      setTimeout(function () { card.classList.remove('is-highlight'); }, 2000);
    }
  }

  function saveOwn() {
    var text = input.value.trim();
    if (!text) { input.focus(); return; }
    input.value = ''; autosize();
    N.api.addOwnNote(text).then(function (n) {
      activeId = n.id;
      firstRender = true;
      N.toast.info('Заметка сохранена', 'bookmark');
    });
  }

  function onClick(e) {
    var a = e.target.closest('[data-action]'); if (!a) return;
    var id = a.dataset.id;
    switch (a.dataset.action) {
      case 'note-select': select(id); break;
      case 'note-save': saveOwn(); break;
      case 'notes-back': N.$('#app').classList.remove('mobile-chat'); break;
      case 'note-del':
        N.api.removeNote(id).then(function (r) {
          if (!r.note) return;
          N.toast.show({ icon: 'trash', title: 'Заметка удалена', actionLabel: 'Отменить', duration: 5000,
            onAction: function () { N.api.restoreNote(r.note, r.index); } });
        });
        break;
      case 'note-goto':
        N.api.listNotes('').then(function (list) {
          var n = list.find(function (x) { return x.id === id; });
          if (n && n.source) N.app.openDialog(n.source.dialogId, { highlight: n.source.msgId });
        });
        break;
    }
  }

  // клавиатура: Enter/Space на строке списка
  document.addEventListener('keydown', function (e) {
    var row = e.target.closest && e.target.closest('.note-row');
    if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(row.dataset.id); }
  });

  N.ui.notes = { mount: mount, render: render, focusInput: function () { if (input) input.focus(); } };
})(window.Nexus);
