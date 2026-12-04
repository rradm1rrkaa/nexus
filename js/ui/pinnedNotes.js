/* Nexus — заметки чата в виде закрепа как в Telegram.
   Полоска под шапкой чата: «Заметка N из M», клик листает по кругу и прокручивает к цитируемому сообщению.
   [≡] — лист всех заметок (изменить / открепить / новая), [+] — быстро добавить.
   Заметки видны только сотрудникам — это и есть «комментарий для других кураторов». */
(function (N) {
  'use strict';
  var slot = null, d = null, idx = 0, sheetOpen = false, editingId = null, lastCount = 0;

  function notes() { return (d && d.notes) || []; }

  function mount(el, dialog) {
    slot = el; d = dialog;
    idx = Math.max(0, notes().length - 1); // по умолчанию — последняя заметка
    lastCount = notes().length;
    sheetOpen = false; editingId = null;
    slot.onclick = onClick;
    slot.onkeydown = onKeydown;
    render();
  }

  function unmount() { slot = null; d = null; sheetOpen = false; }

  function sync(dialog) {
    if (!slot) return;
    var prevIds = notes().map(function (n) { return n.id; });
    d = dialog;
    var n = notes().length;
    if (n > lastCount) {
      // новая заметка — показываем её
      var added = notes().filter(function (x) { return prevIds.indexOf(x.id) === -1; }).pop();
      idx = added ? notes().indexOf(added) : n - 1;
    }
    idx = Math.min(idx, Math.max(0, n - 1));
    lastCount = n;
    render();
  }

  function when(iso) {
    var diff = N.dayDiff(iso, Date.now());
    if (diff === 0) return 'сегодня, ' + N.fmtTime(iso);
    if (diff === 1) return 'вчера';
    return N.fmtDateSep(iso);
  }

  function quoteOf(note) {
    if (!note.quoteMessageId || !d) return null;
    var m = d.messages.find(function (x) { return x.id === note.quoteMessageId; });
    if (!m) return null;
    return { name: m.from === 'client' ? d.name : N.app.staffName(m.authorId), msgId: m.id };
  }

  function stripHtml() {
    var list = notes(), n = list.length;
    if (!n) return '';
    var note = list[idx];
    var segs = list.map(function (x, i) { return '<i' + (i === idx ? ' class="is-active"' : '') + '></i>'; }).join('');
    var q = quoteOf(note);
    return '<div class="pin-strip" role="region" aria-label="Заметки чата">' +
      '<button type="button" class="pin-strip__main" data-action="pn-next" aria-label="Заметка ' + (idx + 1) + ' из ' + n + ': ' + N.esc(note.text) + (n > 1 ? '. Нажмите для следующей' : '') + '">' +
      '<span class="pin-strip__bar" aria-hidden="true">' + segs + '</span>' +
      '<span class="pin-strip__body" id="pinStripBody">' +
      '<span class="pin-strip__title"><span class="grad-text">Заметка ' + (idx + 1) + ' из ' + n + '</span>' +
      '<span class="pin-strip__meta">· ' + N.esc(N.app.staffName(note.authorId)) + ', ' + N.esc(when(note.at)) + '</span></span>' +
      '<span class="pin-strip__text">' + (q ? N.icon('reply', 13, 'pin-strip__q') : '') + N.esc(note.text) + '</span>' +
      '</span></button>' +
      '<button type="button" class="icon-btn' + (sheetOpen ? ' is-active' : '') + '" data-action="pn-list" aria-expanded="' + sheetOpen + '" aria-label="Все заметки чата" data-tip="Все заметки" data-tip-pos="bottom-end">' + N.icon('list', 20) + '</button>' +
      '<button type="button" class="icon-btn" data-action="pn-add" aria-label="Добавить заметку" data-tip="Добавить заметку" data-tip-pos="bottom-end">' + N.icon('plus', 20) + '</button>' +
      '</div>';
  }

  function cardHtml(note) {
    var q = quoteOf(note);
    if (editingId === note.id) {
      return '<div class="pin-card is-editing" data-note-id="' + note.id + '">' +
        '<textarea class="input pin-card__edit" rows="3" aria-label="Текст заметки">' + N.esc(note.text) + '</textarea>' +
        '<div class="pin-card__actions"><button type="button" class="btn btn--ghost btn--sm" data-action="pn-edit-cancel">Отмена</button>' +
        '<button type="button" class="btn btn--primary btn--sm" data-action="pn-edit-save" data-id="' + note.id + '">Сохранить</button></div></div>';
    }
    return '<div class="pin-card' + (notes()[idx] === note ? ' is-current' : '') + '" data-note-id="' + note.id + '">' +
      '<div class="pin-card__head">' + N.avatar(N.app.staffName(note.authorId), 26) +
      '<span class="pin-card__author">' + N.esc(N.app.staffName(note.authorId)) + '</span><span class="pin-card__time">' + N.esc(when(note.at)) + '</span>' +
      '<button type="button" class="icon-btn icon-btn--xs" data-action="pn-edit" data-id="' + note.id + '" aria-label="Изменить заметку" data-tip="Изменить" data-tip-pos="bottom-end">' + N.icon('edit', 16) + '</button>' +
      '<button type="button" class="icon-btn icon-btn--xs icon-btn--danger" data-action="pn-del" data-id="' + note.id + '" aria-label="Открепить заметку" data-tip="Открепить" data-tip-pos="bottom-end">' + N.icon('pinOff', 16) + '</button></div>' +
      (q ? '<button type="button" class="quote pin-card__quote" data-action="pn-jump" data-target="' + q.msgId + '"><span class="quote__name">' + N.esc(q.name) + '</span><span class="quote__text">' + N.esc(note.text) + '</span></button>'
        : '<div class="pin-card__text">' + N.esc(note.text) + '</div>') +
      '</div>';
  }

  function sheetHtml() {
    if (!sheetOpen) return '';
    var list = notes().slice().reverse();
    return '<div class="pin-sheet" role="dialog" aria-label="Все заметки чата">' +
      '<div class="pin-sheet__new">' + N.icon('lock', 16) +
      '<label class="sr-only" for="pinNewInput">Новая заметка</label>' +
      '<textarea id="pinNewInput" rows="1" placeholder="Новая заметка… Enter — сохранить"></textarea>' +
      '<button type="button" class="btn btn--primary btn--sm" data-action="pn-save-new">' + N.icon('pin', 15) + 'Закрепить</button></div>' +
      '<div class="pin-sheet__hint">' + N.icon('lock', 12) + 'Видно только кураторам — клиент заметки не видит</div>' +
      '<div class="pin-sheet__list">' + (list.length ? list.map(cardHtml).join('') : '<p class="pin-sheet__empty">Заметок пока нет. Добавьте первую — она закрепится над лентой.</p>') + '</div>' +
      '</div>';
  }

  function render() {
    if (!slot) return;
    slot.innerHTML = stripHtml() + sheetHtml();
    slot.classList.toggle('has-strip', notes().length > 0);
  }

  function setSheet(open, focusNew) {
    sheetOpen = open; editingId = null;
    render();
    if (open && focusNew) { var t = N.$('#pinNewInput', slot); if (t) t.focus(); }
  }

  function next() {
    var list = notes(); if (!list.length) return;
    var note = list[idx];
    var q = quoteOf(note);
    if (q) N.ui.chatView.highlight(q.msgId);
    if (list.length > 1) {
      idx = (idx + 1) % list.length;
      render();
      var body = N.$('#pinStripBody', slot);
      if (body && !N.prefersReducedMotion()) { body.classList.add('is-sliding'); }
    }
  }

  function saveNew() {
    var t = N.$('#pinNewInput', slot); if (!t) return;
    var text = t.value.trim();
    if (!text) { t.focus(); return; }
    t.value = '';
    N.api.addNote(d.id, text).then(function () { N.toast.info('Заметка закреплена', 'pin'); var nt = N.$('#pinNewInput', slot); if (nt) nt.focus(); });
  }

  function onClick(e) {
    var a = e.target.closest('[data-action]');
    if (!a || !d) return;
    var id = a.dataset.id;
    switch (a.dataset.action) {
      case 'pn-next': next(); break;
      case 'pn-list': setSheet(!sheetOpen); break;
      case 'pn-add': setSheet(true, true); break;
      case 'pn-save-new': saveNew(); break;
      case 'pn-jump': setSheet(false); N.ui.chatView.highlight(a.dataset.target); break;
      case 'pn-edit': editingId = id; render(); var ta = N.$('.pin-card__edit', slot); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } break;
      case 'pn-edit-cancel': editingId = null; render(); break;
      case 'pn-edit-save':
        var v = N.$('.pin-card__edit', slot).value;
        editingId = null;
        N.api.updateNote(d.id, id, v).then(function () { N.toast.info('Заметка изменена', 'edit'); });
        break;
      case 'pn-del':
        var dialogId = d.id;
        N.api.removeNote(dialogId, id).then(function (r) {
          if (!r.note) return;
          N.toast.show({ icon: 'pinOff', title: 'Заметка удалена', text: r.note.text, actionLabel: 'Отменить', duration: 5000,
            onAction: function () { N.api.restoreNote(dialogId, r.note, r.index); } });
        });
        break;
    }
  }

  function onKeydown(e) {
    if (e.target.id === 'pinNewInput' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); saveNew(); }
    else if (e.target.classList && e.target.classList.contains('pin-card__edit') && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault(); var b = N.$('[data-action="pn-edit-save"]', slot); if (b) b.click();
    }
    else if (e.key === 'Escape' && sheetOpen) { e.preventDefault(); e.stopPropagation(); setSheet(false); }
  }

  // клик вне листа закрывает его
  document.addEventListener('mousedown', function (e) {
    if (sheetOpen && slot && !slot.contains(e.target) && !e.target.closest('.toast,.popover')) setSheet(false);
  });

  N.ui.pinnedNotes = {
    mount: mount, unmount: unmount, sync: sync,
    /** Показать конкретную заметку в полоске (клик по капсуле в ленте). */
    show: function (noteId) {
      var i = notes().findIndex(function (n) { return n.id === noteId; });
      if (i === -1) { N.toast.info('Заметка уже откреплена', 'pinOff'); return; }
      idx = i; render();
      var strip = N.$('.pin-strip', slot);
      if (strip) { strip.classList.remove('is-flash'); void strip.offsetWidth; strip.classList.add('is-flash'); }
    },
    openSheet: function (focusNew) { setSheet(true, focusNew); },
    count: function () { return notes().length; }
  };
})(window.Nexus);
