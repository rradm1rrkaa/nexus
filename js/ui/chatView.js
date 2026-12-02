/* Nexus — открытый чат: шапка, лента, реакции, меню сообщения, голосовые, автоскролл. */
(function (N) {
  'use strict';
  var root, d = null, feedEl, innerEl, headEl, toBottomEl, wrapEl;
  var newCount = 0, stickBottom = true, dragDepth = 0, hl = { id: null, until: 0 };
  var voice = { id: null, pos: 0, dur: 0, playing: false, timer: null };

  /* ---------- монтирование и делегирование ---------- */
  function mount(el) {
    root = el;
    showEmpty();
    root.addEventListener('click', onClick);
    root.addEventListener('contextmenu', onContext);
    root.addEventListener('dragenter', onDragEnter);
    root.addEventListener('dragover', onDragOver);
    root.addEventListener('dragleave', onDragLeave);
    root.addEventListener('drop', onDrop);
  }

  function showEmpty() {
    stopVoice();
    d = null;
    if (N.ui.composer) N.ui.composer.unmount();
    if (N.ui.pinnedNotes) N.ui.pinnedNotes.unmount();
    root.innerHTML = '<div class="empty-state empty-state--main">' + N.illustrations.bubbles +
      '<h3>Выберите диалог слева</h3><p>Здесь появится переписка с клиентом, комментарии кураторов и инструменты ответа.</p></div>';
  }

  function open(id, opts) {
    opts = opts || {};
    return N.api.getDialog(id).then(function (dlg) {
      if (!dlg || N.app.activeId !== id) return;
      stopVoice();
      if (N.ui.composer) N.ui.composer.saveDraft();
      d = dlg;
      newCount = 0;
      renderAll();
      scrollToBottom(false);
      if (opts.highlight) highlight(opts.highlight);
      else if (window.innerWidth >= 900) N.ui.composer.focus();
    });
  }

  function refresh() {
    if (!d) return;
    var id = d.id;
    N.api.getDialog(id).then(function (dlg) {
      if (!d || d.id !== id || !dlg) return;
      var wasNear = isNearBottom();
      var before = visibleCount(d);
      d = dlg;
      renderHead();
      renderFeed();
      var after = visibleCount(d);
      if (after > before && !wasNear) { newCount += after - before; updateToBottom(); }
      else if (wasNear) scrollToBottom(after > before);
      N.ui.composer.sync(d);
      N.ui.pinnedNotes.sync(d);
    });
  }

  function visibleCount(dl) { return dl.messages.filter(function (m) { return m.status !== 'scheduled'; }).length; }

  /* ---------- разметка ---------- */
  function renderAll() {
    root.innerHTML =
      '<header class="chat-head" id="chatHead"></header>' +
      '<div class="pin-slot" id="pinSlot"></div>' +
      '<div class="feed-wrap chat-feed" id="feedWrap">' +
      '  <div class="feed" id="feed" tabindex="-1"><div class="feed__inner" id="feedInner" role="log" aria-label="Сообщения"></div></div>' +
      '  <button type="button" class="to-bottom" id="toBottom" data-action="to-bottom" aria-label="Прокрутить вниз" hidden>' + N.icon('arrowDown', 20) + '<span class="to-bottom__count" hidden></span></button>' +
      '  <div class="drop-overlay" aria-hidden="true">' + N.icon('paperclip', 28) + '<span>Отпустите, чтобы прикрепить</span></div>' +
      '</div>' +
      '<div class="composer-slot" id="composerSlot"></div>';
    headEl = N.$('#chatHead', root);
    feedEl = N.$('#feed', root);
    innerEl = N.$('#feedInner', root);
    toBottomEl = N.$('#toBottom', root);
    wrapEl = N.$('#feedWrap', root);
    feedEl.addEventListener('scroll', onScroll, { passive: true });
    feedEl.addEventListener('load', function () { if (stickBottom) scrollToBottom(false); }, true);
    renderHead();
    N.ui.pinnedNotes.mount(N.$('#pinSlot', root), d);
    renderFeed();
    N.ui.composer.mount(N.$('#composerSlot', root), d);
  }

  function metaText(dl) {
    if (dl.role === 'parent') return 'Родитель · ученик: ' + dl.childName + ', ' + dl.course + ' курс';
    return N.app.dirTitle(dl.direction) + ' · ' + dl.track + ' · ' + dl.course + ' курс';
  }

  function renderHead() {
    if (!headEl || !d) return;
    var typing = !!N.app.typing[d.id];
    headEl.innerHTML =
      '<button type="button" class="icon-btn chat-head__back" data-action="back" aria-label="Назад к списку">' + N.icon('chevronLeft', 22) + '</button>' +
      '<button type="button" class="chat-head__avatar" data-action="toggle-panel" aria-label="Информация о контакте">' + N.avatar(d.name, 40) + '</button>' +
      '<div class="chat-head__text">' +
      '  <button type="button" class="chat-head__name" data-action="toggle-panel">' + N.esc(d.name) + '</button>' +
      '  <div class="chat-head__meta' + (typing ? ' is-typing' : '') + '">' +
      (typing ? '<span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>печатает…'
        : '<span class="chat-head__meta-text">' + N.esc(metaText(d)) + '</span><span class="chat-head__dot">·</span><button type="button" class="link-btn chat-head__phone" data-action="copy-phone" title="Скопировать номер">' + N.esc(N.fmtPhone(d.phone)) + '</button>') +
      '  </div>' +
      '</div>' +
      '<div class="chat-head__actions">' +
      '  <button type="button" class="icon-btn" data-action="owner" data-tip="Сменить ответственного" data-tip-pos="bottom-end" aria-label="Сменить ответственного" aria-haspopup="menu">' + N.icon('userSwap', 20) + '</button>' +
      '  <button type="button" class="icon-btn' + (N.app.panelOpen ? ' is-active' : '') + '" data-action="toggle-panel" data-tip="Информация о контакте" data-tip-pos="bottom-end" aria-label="Информация о контакте" aria-pressed="' + N.app.panelOpen + '">' + N.icon('info', 20) + '</button>' +
      (d.status === 'open'
        ? '  <button type="button" class="icon-btn" data-action="close-dialog" data-tip="Закрыть диалог" data-tip-pos="bottom-end" aria-label="Закрыть диалог" aria-haspopup="dialog">' + N.icon('x', 20) + '</button>'
        : '  <button type="button" class="icon-btn" data-action="reopen" data-tip="Открыть снова" data-tip-pos="bottom-end" aria-label="Открыть диалог снова">' + N.icon('rotateCcw', 20) + '</button>') +
      '</div>';
  }

  function ticks(m) {
    if (m.from !== 'staff' || !m.status || m.status === 'scheduled') return '';
    if (m.status === 'sent') return '<span class="ticks" title="Отправлено">' + N.icon('check', 15) + '</span>';
    return '<span class="ticks' + (m.status === 'read' ? ' is-read' : '') + '" title="' + (m.status === 'read' ? 'Прочитано' : 'Доставлено') + '">' + N.icon('checkDouble', 15) + '</span>';
  }

  function reactionsHtml(m) {
    if (!m.reactions || !m.reactions.length) return '';
    var groups = [], me = N.app.account.id;
    m.reactions.forEach(function (r) {
      var g = groups.find(function (x) { return x.emoji === r.emoji; });
      if (!g) { g = { emoji: r.emoji, n: 0, mine: false }; groups.push(g); }
      g.n++; if (r.by === me) g.mine = true;
    });
    return '<div class="reactions">' + groups.map(function (g) {
      return '<button type="button" class="reaction' + (g.mine ? ' is-mine' : '') + '" data-action="react" data-emoji="' + N.esc(g.emoji) + '" aria-label="Реакция ' + N.esc(g.emoji) + (g.mine ? ', ваша — снять' : '') + '">' +
        '<span class="reaction__e">' + N.esc(g.emoji) + '</span>' + (g.n > 1 ? '<span class="reaction__n">' + g.n + '</span>' : '') + '</button>';
    }).join('') + '</div>';
  }

  function toolsHtml(m) {
    if (m.status === 'scheduled') return '';
    var quick = N.app.directory.reactionsQuick.map(function (e) {
      return '<button type="button" class="react-btn" data-action="react" data-emoji="' + e + '" aria-label="Реакция ' + e + '">' + e + '</button>';
    }).join('') + '<button type="button" class="icon-btn icon-btn--xs" data-action="react-more" aria-label="Другие реакции">' + N.icon('smilePlus', 18) + '</button><span class="msg__tools-sep"></span>';
    return '<div class="msg__tools" role="toolbar" aria-label="Действия с сообщением">' + quick +
      '<button type="button" class="icon-btn icon-btn--xs" data-action="msg-menu" aria-label="Меню сообщения" aria-haspopup="menu">' + N.icon('more', 18) + '</button></div>';
  }

  function quoteHtml(r) {
    if (!r) return '';
    return '<button type="button" class="quote" data-action="quote-jump" data-target="' + N.esc(r.msgId) + '"><span class="quote__name">' + N.esc(r.name) + '</span><span class="quote__text">' + N.esc(r.text) + '</span></button>';
  }

  function bodyHtml(m) {
    var a = m.attachment || {};
    if (m.type === 'image') {
      return (a.src ? '<img class="msg__img" src="' + N.esc(a.src) + '" alt="Фото' + (m.text ? ': ' + N.esc(m.text) : '') + '" width="320" height="220" loading="lazy">'
        : '<div class="msg__img msg__img--empty">' + N.icon('image', 28) + '<span>Фото</span></div>') +
        (m.text ? '<div class="bubble__text">' + N.esc(m.text) + '</div>' : '');
    }
    if (m.type === 'file') {
      var ext = (a.name || '').split('.').pop().toUpperCase();
      return '<button type="button" class="file-card" data-action="file-open"><span class="file-card__ic">' + N.icon('file', 22) + '</span><span class="file-card__info">' +
        '<span class="file-card__name">' + N.esc(a.name) + '</span><span class="file-card__size">' + N.esc(N.fmtSize(a.size)) + (ext && ext.length <= 4 ? ' · ' + N.esc(ext) : '') + '</span></span></button>';
    }
    if (m.type === 'voice') {
      return '<div class="voice" data-voice="' + m.id + '"><button type="button" class="voice__btn" data-action="voice" aria-label="Воспроизвести голосовое">' + N.icon('play', 18) + '</button>' +
        '<div class="voice__track"><div class="voice__fill"></div></div><span class="voice__time">' + N.fmtDuration(a.duration) + '</span></div>';
    }
    if (m.type === 'sticker') return '<img class="msg__sticker" src="' + N.esc(a.src) + '" alt="Стикер" width="140" height="140">';
    return quoteHtml(m.replyTo) + '<div class="bubble__text">' + N.esc(m.text) + '</div>';
  }

  function msgHtml(m) {
    if (m.type === 'system') {
      if (m.event === 'note') {
        return '<button type="button" class="sys-pill sys-pill--note" data-msg-id="' + m.id + '" data-action="note-capsule" data-note-id="' + N.esc(m.noteId) + '" title="Показать заметку в закрепе">' +
          N.icon('pin', 13) + N.esc(m.text) + '<span class="sys-pill__time">' + N.fmtTime(m.at) + '</span></button>';
      }
      return '<div class="sys-pill' + (m.event ? ' sys-pill--' + m.event : '') + '" data-msg-id="' + m.id + '">' + N.esc(m.text) + '<span class="sys-pill__time">' + N.fmtTime(m.at) + '</span></div>';
    }
    var author = m.authorId ? N.app.staffName(m.authorId) : '';
    var out = m.from === 'staff', sched = m.status === 'scheduled';
    var bubbleCls = 'bubble' + (m.type === 'image' ? ' bubble--media' : '') + (m.type === 'sticker' ? ' bubble--sticker' : '') + (m.type === 'file' ? ' bubble--file' : '');
    var meta = '<div class="bubble__meta">' + (out && author ? '<span class="bubble__author">' + N.esc(author) + ' ·</span>' : '') +
      (sched ? N.icon('clock', 13) : '<span>' + N.fmtTime(m.at) + '</span>') + ticks(m) + '</div>';
    var schedMeta = sched
      ? '<div class="sched-meta">' + N.icon('clock', 14) + '<span>Будет отправлено ' + N.esc(N.fmtWhen(m.scheduledAt)) + '</span>' +
        '<button type="button" class="link-btn" data-action="sched-cancel">Отменить</button><span aria-hidden="true">/</span><button type="button" class="link-btn" data-action="sched-edit">Изменить</button></div>'
      : '';
    return '<div class="msg ' + (out ? 'msg--out' : 'msg--in') + (sched ? ' msg--scheduled' : '') + '" data-msg-id="' + m.id + '">' +
      '<div class="' + bubbleCls + '">' + (m.type !== 'text' ? quoteHtml(m.replyTo) : '') + bodyHtml(m) + meta + '</div>' +
      reactionsHtml(m) + schedMeta + toolsHtml(m) + '</div>';
  }

  function renderFeed() {
    if (!innerEl || !d) return;
    var visible = d.messages.filter(function (m) { return m.status !== 'scheduled'; });
    var sched = d.messages.filter(function (m) { return m.status === 'scheduled'; })
      .sort(function (a, b) { return new Date(a.scheduledAt) - new Date(b.scheduledAt); });
    var html = '', lastDay = null;
    visible.forEach(function (m) {
      var day = new Date(m.at).toDateString();
      if (day !== lastDay) { html += '<div class="date-sep"><span>' + N.esc(N.fmtDateSep(m.at)) + '</span></div>'; lastDay = day; }
      html += msgHtml(m);
    });
    if (sched.length) html += '<div class="date-sep date-sep--sched"><span>Запланировано</span></div>' + sched.map(msgHtml).join('');
    innerEl.innerHTML = html;
    paintVoice();
    // подсветка переживает перерисовку ленты (статусы доставки, реакции)
    if (hl.id && Date.now() < hl.until) {
      var h = innerEl.querySelector('[data-msg-id="' + hl.id + '"]');
      if (h) h.classList.add('is-highlight', 'is-highlight--keep');
    }
  }

  /* ---------- скролл ---------- */
  function isNearBottom() { return !feedEl || feedEl.scrollHeight - feedEl.scrollTop - feedEl.clientHeight < 80; }
  function scrollToBottom(smooth) {
    if (!feedEl) return;
    feedEl.scrollTo({ top: feedEl.scrollHeight, behavior: smooth && !N.prefersReducedMotion() ? 'smooth' : 'auto' });
    newCount = 0; stickBottom = true; updateToBottom();
  }
  function onScroll() {
    stickBottom = isNearBottom();
    if (stickBottom) newCount = 0;
    updateToBottom();
  }
  function updateToBottom() {
    if (!toBottomEl) return;
    var show = !isNearBottom();
    toBottomEl.hidden = !show;
    var c = N.$('.to-bottom__count', toBottomEl);
    c.hidden = !newCount; c.textContent = newCount;
    toBottomEl.setAttribute('aria-label', newCount ? 'Новых сообщений: ' + newCount + '. Прокрутить вниз' : 'Прокрутить вниз');
  }

  function highlight(msgId) {
    var el = innerEl && innerEl.querySelector('[data-msg-id="' + msgId + '"]');
    if (!el) { N.toast.info('Сообщение не найдено', 'info'); return; }
    el.scrollIntoView({ block: 'center', behavior: N.prefersReducedMotion() ? 'auto' : 'smooth' });
    el.classList.remove('is-highlight');
    void el.offsetWidth;
    el.classList.add('is-highlight');
    hl = { id: msgId, until: Date.now() + 2000 };
    setTimeout(function () {
      var cur = innerEl && innerEl.querySelector('[data-msg-id="' + msgId + '"]');
      if (cur) cur.classList.remove('is-highlight', 'is-highlight--keep');
    }, 2000);
  }

  /* ---------- голосовые (имитация воспроизведения) ---------- */
  function stopVoice() {
    clearInterval(voice.timer);
    voice = { id: null, pos: 0, dur: 0, playing: false, timer: null };
  }
  function toggleVoice(mid) {
    var m = d.messages.find(function (x) { return x.id === mid; }); if (!m) return;
    if (voice.id !== mid) { stopVoice(); voice.id = mid; voice.dur = m.attachment.duration; }
    voice.playing = !voice.playing;
    clearInterval(voice.timer);
    if (voice.playing) {
      if (voice.pos >= voice.dur) voice.pos = 0;
      voice.timer = setInterval(function () {
        voice.pos = Math.min(voice.dur, voice.pos + 0.1);
        if (voice.pos >= voice.dur) { voice.playing = false; clearInterval(voice.timer); paintVoice(); voice.pos = 0; return; }
        paintVoice();
      }, 100);
    }
    paintVoice();
  }
  function paintVoice() {
    if (!innerEl) return;
    N.$$('.voice', innerEl).forEach(function (v) {
      var on = v.dataset.voice === voice.id;
      var m = d.messages.find(function (x) { return x.id === v.dataset.voice; });
      var dur = m ? m.attachment.duration : 0;
      var pos = on ? voice.pos : 0, playing = on && voice.playing;
      N.$('.voice__fill', v).style.width = (dur ? pos / dur * 100 : 0) + '%';
      N.$('.voice__time', v).textContent = on && (playing || pos > 0) ? N.fmtDuration(pos) : N.fmtDuration(dur);
      var b = N.$('.voice__btn', v);
      if (b.dataset.state !== String(playing)) {
        b.dataset.state = String(playing);
        b.innerHTML = N.icon(playing ? 'pause' : 'play', 18);
        b.setAttribute('aria-label', playing ? 'Пауза' : 'Воспроизвести голосовое');
      }
    });
  }

  /* ---------- поповеры ---------- */
  function previewText(m) {
    if (m.type === 'image') return m.text || 'Фото';
    if (m.type === 'file') return 'Файл: ' + m.attachment.name;
    if (m.type === 'voice') return 'Голосовое сообщение';
    if (m.type === 'sticker') return 'Стикер';
    return m.text;
  }

  // ДОПУЩЕНИЕ: «Переслать» не делаем, чтобы не провоцировать рассылки (WhatsApp банит номер).
  function openMsgMenu(mid, anchor, x, y) {
    var m = d && d.messages.find(function (it) { return it.id === mid; });
    if (!m || m.status === 'scheduled' || m.type === 'system') return;
    var html = '<div class="menu" role="menu">' +
      (m.type !== 'note' && d.status === 'open' ? N.ui.mi('reply', 'reply', 'Ответить') : '') +
      (m.text ? N.ui.mi('copy', 'copy', 'Копировать') : '') +
      N.ui.mi('save', 'pin', 'Закрепить в заметках') + '</div>';
    var opts = {
      html: html, role: 'menu', placement: m.from === 'client' ? 'bottom-start' : 'bottom-end', label: 'Меню сообщения',
      onAction: function (action, t, e, h) {
        h.close();
        if (action === 'reply') {
          N.ui.composer.setReply({ msgId: m.id, text: previewText(m), name: m.from === 'client' ? d.name : N.app.staffName(m.authorId) });
        } else if (action === 'copy') {
          N.copyText(m.text).then(function () { N.toast.info('Текст скопирован', 'copy'); });
        } else if (action === 'save') {
          N.api.saveMessageToNotes(d.id, m.id).then(function (r) {
            if (r && r.exists) N.toast.info('Это сообщение уже в заметках чата', 'pin');
            else if (r) N.toast.info('Заметка закреплена', 'pin');
          });
        }
      }
    };
    if (anchor) N.popover.open(anchor, opts); else N.popover.openAt(x, y, opts);
  }

  function openMoreReactions(anchor, mid) {
    var all = N.app.directory.reactionsQuick.concat(N.app.directory.reactionsMore);
    N.popover.open(anchor, {
      html: '<div class="emoji-grid" role="menu" aria-label="Реакции">' + all.map(function (e) {
        return '<button type="button" class="react-btn" role="menuitem" data-action="pick" data-emoji="' + e + '" aria-label="Реакция ' + e + '">' + e + '</button>';
      }).join('') + '</div>',
      placement: 'top-start', className: 'emoji-pop',
      onAction: function (action, t, e, h) { h.close(); N.api.setReaction(d.id, mid, t.dataset.emoji); }
    });
  }

  function confirmClose(anchor) {
    N.popover.open(anchor, {
      html: '<div class="confirm"><div class="confirm__title">Закрыть диалог?</div><div class="confirm__text">Клиент сможет написать снова — диалог откроется автоматически.</div>' +
        '<div class="pop-foot"><button type="button" class="btn btn--ghost" data-action="cancel">Отмена</button><button type="button" class="btn btn--danger" data-action="confirm">Закрыть</button></div></div>',
      placement: 'bottom-end', role: 'alertdialog', label: 'Подтверждение закрытия диалога', focus: '[data-action="confirm"]',
      onAction: function (action, t, e, h) {
        h.close();
        if (action !== 'confirm') return;
        var id = d.id, name = d.name;
        // ДОПУЩЕНИЕ: никакой плашки и блокировки композера — только тост с «Отменить» и капсула в ленте.
        N.api.closeDialog(id).then(function (undo) {
          if (!undo) return;
          N.toast.show({ icon: 'checkCircle', title: 'Диалог закрыт', text: name, actionLabel: 'Отменить', duration: 5000,
            onAction: function () { N.api.undoClose(id, undo); } });
        });
      }
    });
  }

  /** Поповер «Сменить ответственного» — общий для шапки чата, строки списка и панели контакта. */
  N.ui.openOwnerPicker = function (anchor, dialogId, rect) {
    N.api.getDialog(dialogId).then(function (dlg) {
      if (!dlg) return;
      var staff = N.app.directory.staff[dlg.direction] || [];
      var html = '<div class="pop-head"><span class="pop-title">Ответственный</span></div><div class="menu" role="menu">' +
        staff.map(function (s) {
          var cur = s.id === dlg.ownerId;
          return '<button type="button" class="menu-item menu-item--person" role="menuitemradio" aria-checked="' + cur + '" data-action="pick" data-id="' + s.id + '">' +
            N.avatar(s.name, 30) + '<span class="menu-item__body"><span class="menu-item__label">' + N.esc(s.name) + (s.id === N.app.account.id ? ' (вы)' : '') + '</span>' +
            '<span class="menu-item__hint">' + (cur ? 'сейчас ответственный' : N.esc(s.role)) + '</span></span>' +
            (cur ? '<span class="menu-item__check">' + N.icon('check', 18) + '</span>' : '') + '</button>';
        }).join('') + '</div>';
      var opts = {
        html: html, placement: 'bottom-end', className: 'owner-pop', role: 'menu', label: 'Сменить ответственного',
        onAction: function (action, t, e, h) {
          h.close();
          if (action !== 'pick' || t.dataset.id === dlg.ownerId) return;
          N.api.setOwner(dialogId, t.dataset.id).then(function () { N.toast.info('Ответственный: ' + N.app.staffName(t.dataset.id), 'userSwap'); });
        }
      };
      if (rect) N.popover.open(null, Object.assign(opts, { rect: rect })); else N.popover.open(anchor, opts);
    });
  };

  /* ---------- события ---------- */
  function onClick(e) {
    var a = e.target.closest('[data-action]');
    if (!a || !root.contains(a) || !d) return;
    var msgEl = a.closest('[data-msg-id]'), mid = msgEl && msgEl.dataset.msgId;
    switch (a.dataset.action) {
      case 'back': N.app.backToList(); break;
      case 'toggle-panel': N.app.togglePanel(); break;
      case 'copy-phone': N.copyText(N.fmtPhone(d.phone)).then(function () { N.toast.info('Номер скопирован', 'copy'); }); break;
      case 'owner': N.ui.openOwnerPicker(a, d.id); break;
      case 'close-dialog': confirmClose(a); break;
      case 'reopen': N.api.reopenDialog(d.id).then(function () { N.toast.info('Диалог снова открыт', 'rotateCcw'); }); break;
      case 'note-capsule': N.ui.pinnedNotes.show(a.dataset.noteId); break;
      case 'react': if (mid) N.api.setReaction(d.id, mid, a.dataset.emoji); break;
      case 'react-more': openMoreReactions(a, mid); break;
      case 'msg-menu': openMsgMenu(mid, a); break;
      case 'voice': toggleVoice(a.closest('.voice').dataset.voice); break;
      case 'sched-cancel':
        N.api.cancelScheduled(d.id, mid).then(function (r) { if (r) N.toast.info('Отправка отменена', 'x'); });
        break;
      case 'sched-edit':
        N.ui.composer.openSchedulePicker(a, function (at) {
          N.api.rescheduleMessage(d.id, mid, at).then(function () { N.toast.info('Будет отправлено ' + N.fmtWhen(at), 'clock'); });
        });
        break;
      case 'quote-jump': highlight(a.dataset.target); break;
      case 'to-bottom': scrollToBottom(true); break;
      case 'file-open': N.toast.info('В макете файлы не скачиваются — здесь откроется просмотр', 'file'); break;
    }
  }

  function onContext(e) {
    if (e.target.closest('.composer-slot,.pin-slot')) return;
    var msgEl = e.target.closest('.msg');
    if (!msgEl || !d) return;
    e.preventDefault();
    openMsgMenu(msgEl.dataset.msgId, null, e.clientX, e.clientY);
  }

  function hasFiles(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1; }
  function canDrop() { return d && wrapEl; }
  function onDragEnter(e) { if (!hasFiles(e) || !canDrop()) return; e.preventDefault(); dragDepth++; root.classList.add('is-dragging'); }
  function onDragOver(e) { if (!hasFiles(e) || !canDrop()) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
  function onDragLeave(e) { if (!hasFiles(e) || !canDrop()) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) root.classList.remove('is-dragging'); }
  function onDrop(e) {
    if (!hasFiles(e) || !canDrop()) return;
    e.preventDefault(); dragDepth = 0; root.classList.remove('is-dragging');
    N.ui.composer.addFiles(e.dataTransfer.files);
  }

  N.ui.chatView = {
    mount: mount, open: open, refresh: refresh, showEmpty: showEmpty, highlight: highlight,
    setTyping: function (id) { if (d && d.id === id) renderHead(); },
    syncHead: function () { if (d) renderHead(); },
    current: function () { return d; }
  };
})(window.Nexus);
