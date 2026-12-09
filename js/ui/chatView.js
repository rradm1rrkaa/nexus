/* Nexus — открытый чат: шапка, лента, реакции, меню сообщения, голосовые, автоскролл. */
(function (N) {
  'use strict';
  var root, d = null, feedEl, innerEl, headEl, toBottomEl, wrapEl;
  var newCount = 0, stickBottom = true, dragDepth = 0, hl = { id: null, until: 0 };
  var voice = { id: null, pos: 0, dur: 0, playing: false, timer: null, audio: null };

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
    stopVideos();
    d = null;
    if (N.ui.composer) N.ui.composer.unmount();
    if (N.ui.pinnedNotes) N.ui.pinnedNotes.unmount();
    root.innerHTML = '<div class="chat-pick"><span class="chat-pick__pill">Выберите, кому хотели бы написать</span></div>';
  }

  function open(id, opts) {
    opts = opts || {};
    return N.api.getDialog(id).then(function (dlg) {
      if (!dlg || N.app.activeId !== id) return;
      stopVoice();
      stopVideos();
      if (N.ui.composer) N.ui.composer.saveDraft();
      d = dlg;
      newCount = 0;
      renderAll();
      if (root) root.scrollTop = 0;
      if (root && root.parentNode) root.parentNode.scrollTop = 0;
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
      '<div class="chat-stage chat-feed">' +
      '  <div class="feed-wrap" id="feedWrap">' +
      '    <div class="feed" id="feed" tabindex="-1"><div class="feed__inner" id="feedInner" role="log" aria-label="Сообщения"></div></div>' +
      '    <button type="button" class="to-bottom" id="toBottom" data-action="to-bottom" aria-label="Прокрутить вниз" hidden>' + N.icon('arrowDown', 20) + '<span class="to-bottom__count" hidden></span></button>' +
      '    <div class="drop-overlay" aria-hidden="true">' + N.icon('paperclip', 28) + '<span>Отпустите, чтобы прикрепить</span></div>' +
      '  </div>' +
      '  <div class="composer-slot" id="composerSlot"></div>' +
      '</div>';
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
    if (dl.kind === 'group') {
      var n = dl.membersCount || 0;
      return (dl.groupKind === 'news' ? 'Канал ' : 'Групповой чат ') + N.channels.title(dl.channel) + ' · ' + (n ? n + ' ' + N.plural(n, 'участник', 'участника', 'участников') : 'пока без участников');
    }
    if (dl.role === 'parent') return 'Родитель · ученик: ' + dl.childName + ', ' + dl.course + ' курс';
    return N.app.dirTitle(dl.direction) + ' · ' + dl.track + ' · ' + dl.course + ' курс';
  }

  function renderHead() {
    if (!headEl || !d) return;
    var typing = !!N.app.typing[d.id];
    var infoLabel = d.kind === 'group' ? 'Информация о группе' : 'Информация о контакте';
    headEl.innerHTML =
      '<button type="button" class="icon-btn chat-head__back" data-action="back" aria-label="Назад к списку">' + N.icon('chevronLeft', 22) + '</button>' +
      '<button type="button" class="chat-head__avatar av-wrap" data-action="toggle-panel" aria-label="' + infoLabel + '">' + avatarOf(d, 40) + N.channels.badge(d.channel, 11) + '</button>' +
      '<div class="chat-head__text">' +
      '  <button type="button" class="chat-head__name" data-action="toggle-panel">' + N.esc(d.name) + '</button>' +
      '  <div class="chat-head__meta' + (typing ? ' is-typing' : '') + '">' +
      (typing ? '<span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>печатает…'
        : '<button type="button" class="chat-head__meta-text" data-action="toggle-panel">' + N.esc(metaText(d)) + '</button>' +
          (d.kind === 'group' && d.groupId && !d.membersCount ? '<span class="chat-head__dot">·</span><button type="button" class="link-btn" data-action="g-invite">Пригласить людей</button>' : '') + (d.phone ? '<span class="chat-head__dot">·</span><button type="button" class="link-btn chat-head__phone" data-action="copy-phone" title="Скопировать номер">' + N.esc(N.fmtPhone(d.phone)) + '</button>' : '') +
          (d.channel === 'telegram' && d.telegram ? '<span class="chat-head__dot">·</span><span class="chat-head__tg">@' + N.esc(d.telegram) + '</span>' : '')) +
      '  </div>' +
      '</div>' +
      '<div class="chat-head__actions">' +
      '  <button type="button" class="icon-btn" data-action="owner" data-tip="Сменить ответственного" data-tip-pos="bottom-end" aria-label="Сменить ответственного" aria-haspopup="menu">' + N.icon('userSwap', 20) + '</button>' +
      '  <button type="button" class="icon-btn' + (N.app.panelOpen ? ' is-active' : '') + '" data-action="toggle-panel" data-tip="' + infoLabel + '" data-tip-pos="bottom-end" aria-label="' + infoLabel + '" aria-pressed="' + N.app.panelOpen + '">' + N.icon('info', 20) + '</button>' +
      (d.status === 'open'
        ? '  <button type="button" class="icon-btn" data-action="close-dialog" data-tip="Закрыть диалог" data-tip-pos="bottom-end" aria-label="Закрыть диалог" aria-haspopup="dialog">' + N.icon('x', 20) + '</button>'
        : '  <button type="button" class="icon-btn" data-action="reopen" data-tip="Открыть снова" data-tip-pos="bottom-end" aria-label="Открыть диалог снова">' + N.icon('rotateCcw', 20) + '</button>') +
      '</div>';
  }

  function ticks(m) {
    if (m.from !== 'staff' || !m.status || m.status === 'scheduled') return '';
    if (m.status === 'sending') return '<span class="ticks is-sending" title="Отправляется в WhatsApp">' + N.icon('clock', 14) + '</span>';
    if (m.status === 'failed') return '<button type="button" class="ticks is-failed" data-action="wa-retry" data-id="' + m.id + '" title="Не отправлено: ' + N.esc(m.error || 'ошибка') + '. Нажмите, чтобы повторить">' + N.icon('info', 15) + '<span>Не отправлено · повторить</span></button>';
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

  function transcriptHtml(m) {
    if (m.transcribing) return '<div class="transcript is-loading"><span class="spinner" aria-hidden="true"></span>Расшифровка…</div>';
    if (m.transcript) return '<div class="transcript' + (m.transcriptFailed ? ' is-failed' : '') + '"><span class="transcript__label">' + N.icon('text', 13) + 'Расшифровка</span>' +
      '<span class="transcript__text">' + N.esc(m.transcript) + '</span><button type="button" class="link-btn transcript__hide" data-action="transcript-hide">Скрыть</button></div>';
    return '<button type="button" class="transcript-btn" data-action="transcribe">' + N.icon('text', 14) + 'Расшифровать</button>';
  }

  function avatarOf(dl, size) {
    if (dl.kind === 'group') return '<span class="avatar avatar--group" style="--s:' + size + 'px" aria-hidden="true">' + N.icon('usersRound', Math.round(size * 0.5)) + '</span>';
    return N.avatar(dl.name, size);
  }

  function isVideoMsg(m) {
    if (!m) return false;
    if (m.type === 'video') return true;
    if (m.type === 'file' && m.attachment) {
      var a = m.attachment;
      if (a.kind === 'video' || (a.mime && a.mime.indexOf('video/') === 0)) return true;
      if (/\.(mp4|webm|mov|m4v|ogv)$/i.test(a.name || '') && (a.media || a.src)) return true;
    }
    return false;
  }

  function bodyHtml(m) {
    var a = m.attachment || {};
    if (m.type === 'image') {
      return (a.src ? '<img class="msg__img" src="' + N.esc(a.src) + '" alt="Фото' + (m.text ? ': ' + N.esc(m.text) : '') + '" width="320" height="220" loading="lazy" data-action="img-open" title="Открыть предпросмотр">'
        : '<div class="msg__img msg__img--empty">' + N.icon('image', 28) + '<span>Фото</span></div>') +
        (m.text ? '<div class="bubble__text">' + N.esc(m.text) + '</div>' : '');
    }
    if (isVideoMsg(m)) {
      var vSrc = a.media ? ' data-media="' + N.esc(a.media) + '"' : (a.src ? ' src="' + N.esc(a.src) + '"' : '');
      var badge = [a.duration ? N.fmtDuration(a.duration) : '', a.size ? N.fmtSize(a.size) : ''].filter(Boolean).join(' · ');
      return '<div class="vplayer" data-vplayer="' + m.id + '">' +
        '<video class="vplayer__video"' + vSrc + ' playsinline preload="metadata"' + (a.poster ? ' poster="' + N.esc(a.poster) + '"' : '') + ' data-action="video-toggle"></video>' +
        (badge ? '<span class="vplayer__badge" data-role="vp-badge">' + N.esc(badge) + '</span>' : '<span class="vplayer__badge" data-role="vp-badge" hidden></span>') +
        '<button type="button" class="vplayer__bigplay" data-action="video-toggle" aria-label="Воспроизвести видео">' + N.icon('play', 26) + '</button>' +
        '<div class="vplayer__controls">' +
        '  <button type="button" class="vplayer__btn" data-action="video-toggle" data-role="vp-play" aria-label="Воспроизвести">' + N.icon('play', 16) + '</button>' +
        '  <div class="vplayer__seek" data-action="video-seek" role="slider" aria-label="Перемотка видео" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="vplayer__track"><i data-role="vp-fill"></i></div></div>' +
        '  <span class="vplayer__time" data-role="vp-time">' + (a.duration ? '0:00 / ' + N.fmtDuration(a.duration) : '0:00') + '</span>' +
        '  <button type="button" class="vplayer__btn" data-action="video-mute" data-role="vp-mute" aria-label="Звук">' + N.icon('volume', 16) + '</button>' +
        '  <button type="button" class="vplayer__btn" data-action="video-full" aria-label="На весь экран">' + N.icon('maximize', 15) + '</button>' +
        '</div></div>' +
        (m.text ? '<div class="bubble__text">' + N.esc(m.text) + '</div>' : '');
    }
    if (m.type === 'file') {
      var ext = (a.name || '').split('.').pop().toUpperCase();
      return '<button type="button" class="file-card" data-action="file-open" title="Открыть предпросмотр файла"><span class="file-card__ic">' + N.icon('file', 22) + '</span><span class="file-card__info">' +
        '<span class="file-card__name">' + N.esc(a.name) + '</span><span class="file-card__size">' + N.esc(N.fmtSize(a.size)) + (ext && ext.length <= 4 ? ' · ' + N.esc(ext) : '') + '</span></span></button>';
    }
    if (m.type === 'voice') {
      var bars = (a.waveform || N.data.wave(a.duration || 1)).map(function (h) { return '<i style="--h:' + h + '"></i>'; }).join('');
      return '<div class="voice" data-voice="' + m.id + '"><button type="button" class="voice__btn" data-action="voice" aria-label="Воспроизвести голосовое">' + N.icon('play', 18) + '</button>' +
        '<div class="voice__wave" data-action="voice-seek" aria-hidden="true">' + bars + '</div><span class="voice__time">' + N.fmtDuration(a.duration) + '</span></div>' + transcriptHtml(m);
    }
    if (m.type === 'video_note') {
      return '<div class="vnote" data-vnote="' + m.id + '">' +
        (a.media ? '<video class="vnote__media" data-media="' + N.esc(a.media) + '" playsinline preload="metadata"' + (a.poster ? ' poster="' + N.esc(a.poster) + '"' : '') + '></video>'
          : '<img class="vnote__media" src="' + N.esc(a.poster || N.data.media.CIRCLE_POSTER) + '" alt="Видеосообщение">') +
        '<svg class="vnote__ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48"/></svg>' +
        '<button type="button" class="vnote__play" data-action="vnote" aria-label="Воспроизвести видеосообщение">' + N.icon('play', 22) + '</button>' +
        '<span class="vnote__time">' + N.fmtDuration(a.duration) + '</span></div>' + transcriptHtml(m);
    }
    if (m.type === 'sticker') return '<img class="msg__sticker" src="' + N.esc(a.src) + '" alt="Стикер" width="140" height="140">';
    if (m.type === 'contact' && m.contact) {
      var c = m.contact;
      var roleSub = c.roleLabel || (c.kind === 'staff' ? 'Сотрудник' : (c.role === 'parent' ? 'Родитель' : 'Студент') + (c.group ? ' · ' + c.group : ''));
      var existingId = N.api.resolveContactDialogId ? N.api.resolveContactDialogId(c) : null;
      var isSelf = existingId && d && existingId === d.id;
      var details = '';
      if (c.phone) details += '<div class="contact-card__line">' + N.icon('phone', 14) + '<span>' + N.esc(N.fmtPhone(c.phone)) + '</span></div>';
      if (c.telegram) details += '<div class="contact-card__line">' + N.icon('telegram', 14) + '<span>@' + N.esc(String(c.telegram).replace(/^@/, '')) + '</span></div>';
      if (c.email) details += '<div class="contact-card__line">' + N.icon('mail', 14) + '<span>' + N.esc(c.email) + '</span></div>';
      var primaryAct = '';
      if (existingId && !isSelf) {
        primaryAct = '<button type="button" class="contact-card__btn contact-card__btn--main" data-action="contact-open" data-dialog-id="' + N.esc(existingId) + '">' + N.icon('chat', 14) + 'Открыть чат</button>';
      } else if (!existingId && c.kind !== 'staff') {
        primaryAct = '<button type="button" class="contact-card__btn contact-card__btn--main" data-action="contact-add">' + N.icon('userPlus', 14) + 'В контакты</button>';
      }
      return '<div class="contact-card">' +
        '<div class="contact-card__head">' +
        '  <span class="contact-card__av">' + N.avatar(c.name, 40) + '</span>' +
        '  <div class="contact-card__info">' +
        '    <div class="contact-card__name">' + N.esc(c.name) + '</div>' +
        (roleSub ? '<div class="contact-card__sub">' + N.esc(roleSub) + '</div>' : '') +
        '  </div>' +
        '</div>' +
        (details ? '<div class="contact-card__meta">' + details + '</div>' : '') +
        '<div class="contact-card__acts">' + primaryAct +
        '  <button type="button" class="contact-card__btn" data-action="contact-copy">' + N.icon('copy', 14) + 'Копировать</button>' +
        '</div></div>';
    }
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
    var isVid = isVideoMsg(m);
    var bubbleCls = 'bubble' + (m.type === 'image' || isVid ? ' bubble--media' : '') + (isVid ? ' bubble--video' : '') + (m.type === 'sticker' ? ' bubble--sticker' : '') + (m.type === 'file' && !isVid ? ' bubble--file' : '') + (m.type === 'contact' ? ' bubble--contact' : '') + (m.type === 'video_note' ? ' bubble--vnote' : '') + (m.type === 'voice' ? ' bubble--voice' : '');
    var via = m.via || d.channel;
    var meta = '<div class="bubble__meta">' + (out && author ? '<span class="bubble__author">' + N.esc(author) + ' ·</span>' : '') +
      N.channels.via(via) + (sched ? N.icon('clock', 13) : '<span>' + N.fmtTime(m.at) + '</span>') + ticks(m) + '</div>';
    var sender = d.kind === 'group' && !out && m.senderId ? '<div class="bubble__sender av-' + N.avatarIdx(N.api.contactName(m.senderId)) + '">' + N.esc(N.api.contactName(m.senderId)) + '</div>' : '';
    var fwd = m.forwarded ? '<div class="bubble__fwd">' + N.icon('forward', 13) + 'Переслано</div>' : '';
    var bc = m.broadcastId ? '<div class="bubble__fwd">' + N.icon('megaphone', 13) + 'Рассылка</div>' : '';
    var schedMeta = sched
      ? '<div class="sched-meta">' + N.icon('clock', 14) + '<span>Будет отправлено ' + N.esc(N.fmtWhen(m.scheduledAt)) + '</span>' +
        '<button type="button" class="link-btn" data-action="sched-cancel">Отменить</button><span aria-hidden="true">/</span><button type="button" class="link-btn" data-action="sched-edit">Изменить</button></div>'
      : '';
    return '<div class="msg ' + (out ? 'msg--out' : 'msg--in') + (sched ? ' msg--scheduled' : '') + '" data-msg-id="' + m.id + '">' +
      '<div class="' + bubbleCls + '">' + sender + fwd + bc + (m.type !== 'text' ? quoteHtml(m.replyTo) : '') + bodyHtml(m) + meta + '</div>' +
      reactionsHtml(m) + schedMeta + toolsHtml(m) + '</div>';
  }

  function curSepHtml(s, i) {
    return '<div class="cur-sep" data-seg="' + i + '" role="separator" aria-label="Дальше диалог ведёт ' + N.esc(s.name) + '">' +
      '<span class="cur-sep__label">' + N.avatar(s.name, 20) + '<span>' + (i ? 'Дальше ведёт ' : 'Вёл ') + '<b>' + N.esc(s.name) + '</b></span></span></div>';
  }

  function renderFeed() {
    if (!innerEl || !d) return;
    var visible = d.messages.filter(function (m) { return m.status !== 'scheduled'; });
    var sched = d.messages.filter(function (m) { return m.status === 'scheduled'; })
      .sort(function (a, b) { return new Date(a.scheduledAt) - new Date(b.scheduledAt); });
    var html = '', lastDay = null;
    // границы участков кураторов: показываем, только если диалог вели несколько человек
    var segs = d.kind === 'group' ? [] : N.api.curatorSegments(d), segAt = {};
    if (segs.length > 1) segs.forEach(function (s, i) { segAt[s.startId] = { s: s, i: i }; });
    visible.forEach(function (m) {
      var day = new Date(m.at).toDateString();
      if (day !== lastDay) { html += '<div class="date-sep"><span>' + N.esc(N.fmtDateSep(m.at)) + '</span></div>'; lastDay = day; }
      if (segAt[m.id]) html += curSepHtml(segAt[m.id].s, segAt[m.id].i);
      html += msgHtml(m);
    });
    if (sched.length) html += '<div class="date-sep date-sep--sched"><span>Запланировано</span></div>' + sched.map(msgHtml).join('');
    var keep = innerEl.querySelector('.vnote.is-playing');
    var keepVideo = keep && keep.querySelector('video');
    var keepPlayers = {};
    N.$$('.vplayer', innerEl).forEach(function (vp) {
      var v = vp.querySelector('video');
      if (v && (!v.paused || v.currentTime > 0)) keepPlayers[vp.dataset.vplayer] = { video: v, playing: !v.paused };
    });
    innerEl.innerHTML = html;
    if (keepVideo) {
      var slotV = innerEl.querySelector('.vnote[data-vnote="' + keep.dataset.vnote + '"]');
      if (slotV) { slotV.classList.add('is-playing'); var nv = slotV.querySelector('video'); if (nv) nv.parentNode.replaceChild(keepVideo, nv); }
    }
    Object.keys(keepPlayers).forEach(function (pid) {
      var slotP = innerEl.querySelector('.vplayer[data-vplayer="' + pid + '"]');
      if (!slotP) return;
      var nv = slotP.querySelector('video');
      if (nv) nv.parentNode.replaceChild(keepPlayers[pid].video, nv);
      slotP.classList.toggle('is-playing', keepPlayers[pid].playing);
      syncVideoUI(slotP);
    });
    N.media.hydrate(innerEl);
    bindVideoPlayers();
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
    if (voice.audio) { try { voice.audio.pause(); } catch (e) { /* ignore */ } }
    voice = { id: null, pos: 0, dur: 0, playing: false, timer: null, audio: null };
    stopVnote();
  }
  function startTicker() {
    clearInterval(voice.timer);
    voice.timer = setInterval(function () {
      if (voice.audio) voice.pos = voice.audio.currentTime || 0;
      else voice.pos = Math.min(voice.dur, voice.pos + 0.1);
      if (voice.pos >= voice.dur - 0.05 && !voice.audio) { voice.playing = false; clearInterval(voice.timer); voice.pos = 0; }
      paintVoice();
    }, 100);
  }
  function toggleVoice(mid) {
    var m = d.messages.find(function (x) { return x.id === mid; }); if (!m) return;
    stopVnote(); stopVideos();
    if (voice.id !== mid) {
      stopVoice(); voice.id = mid; voice.dur = m.attachment.duration;
      if (m.attachment.media) {
        voice.audio = new Audio();
        N.media.url(m.attachment.media).then(function (u) { if (u && voice.audio && voice.id === mid) { voice.audio.src = u; if (voice.playing) voice.audio.play().catch(function () {}); } });
        voice.audio.onended = function () { voice.playing = false; voice.pos = 0; clearInterval(voice.timer); paintVoice(); };
      }
    }
    voice.playing = !voice.playing;
    if (voice.audio) {
      if (voice.playing) { if (voice.audio.src) voice.audio.play().catch(function () {}); startTicker(); }
      else { voice.audio.pause(); clearInterval(voice.timer); }
    } else if (voice.playing) {
      if (voice.pos >= voice.dur) voice.pos = 0;
      startTicker();
    } else clearInterval(voice.timer);
    paintVoice();
  }
  function seekVoice(mid, ratio) {
    if (voice.id !== mid) toggleVoice(mid);
    voice.pos = Math.max(0, Math.min(voice.dur, voice.dur * ratio));
    if (voice.audio) { try { voice.audio.currentTime = voice.pos; } catch (e) { /* ignore */ } }
    paintVoice();
  }

  /* ---------- кружки ---------- */
  var vn = { id: null, timer: null, pos: 0 };
  function stopVnote() {
    clearInterval(vn.timer);
    if (innerEl) N.$$('.vnote.is-playing', innerEl).forEach(function (el) {
      el.classList.remove('is-playing'); var v = el.querySelector('video'); if (v) { v.pause(); v.currentTime = 0; } paintVnote(el, 0, 1);
      N.$('.vnote__play', el).innerHTML = N.icon('play', 22);
    });
    vn = { id: null, timer: null, pos: 0 };
  }
  function paintVnote(el, pos, dur) {
    var ring = el.querySelector('.vnote__ring circle');
    if (ring) ring.style.strokeDashoffset = String(301.6 * (1 - Math.min(1, pos / (dur || 1))));
    var t = el.querySelector('.vnote__time'); if (t) t.textContent = N.fmtDuration(pos > 0 ? pos : dur);
  }
  function toggleVnote(mid) {
    var el = innerEl.querySelector('.vnote[data-vnote="' + mid + '"]'); if (!el) return;
    var m = d.messages.find(function (x) { return x.id === mid; }); if (!m) return;
    var dur = m.attachment.duration || 1;
    if (vn.id === mid) { stopVnote(); return; }
    stopVoice(); stopVnote(); stopVideos();
    vn.id = mid; vn.pos = 0;
    el.classList.add('is-playing');
    N.$('.vnote__play', el).innerHTML = N.icon('pause', 22);
    var v = el.querySelector('video');
    if (v) { v.muted = false; v.play().catch(function () {}); v.onended = function () { stopVnote(); }; }
    vn.timer = setInterval(function () {
      var cur = innerEl && innerEl.querySelector('.vnote[data-vnote="' + mid + '"]'); if (!cur) return;
      var vv = cur.querySelector('video');
      vn.pos = vv ? vv.currentTime : vn.pos + 0.1;
      paintVnote(cur, vn.pos, dur);
      if (!vv && vn.pos >= dur) stopVnote();
    }, 100);
  }
  function paintVoice() {
    if (!innerEl) return;
    N.$$('.voice', innerEl).forEach(function (v) {
      var on = v.dataset.voice === voice.id;
      var m = d.messages.find(function (x) { return x.id === v.dataset.voice; });
      var dur = m ? m.attachment.duration : 0;
      var pos = on ? voice.pos : 0, playing = on && voice.playing;
      var ratio = dur ? pos / dur : 0, bars = N.$$('.voice__wave i', v);
      bars.forEach(function (b, i) { b.classList.toggle('is-played', (i + 0.5) / bars.length <= ratio); });
      N.$('.voice__time', v).textContent = on && (playing || pos > 0) ? N.fmtDuration(pos) : N.fmtDuration(dur);
      var b = N.$('.voice__btn', v);
      if (b.dataset.state !== String(playing)) {
        b.dataset.state = String(playing);
        b.innerHTML = N.icon(playing ? 'pause' : 'play', 18);
        b.setAttribute('aria-label', playing ? 'Пауза' : 'Воспроизвести голосовое');
      }
    });
  }

  /* ---------- встроенный видеоплеер ---------- */
  function stopVideos(exceptId) {
    if (!innerEl) return;
    N.$$('.vplayer', innerEl).forEach(function (vp) {
      if (exceptId && vp.dataset.vplayer === exceptId) return;
      var v = vp.querySelector('video');
      if (v && !v.paused) v.pause();
      vp.classList.remove('is-playing');
      syncVideoUI(vp);
    });
  }
  function syncVideoUI(vp) {
    if (!vp) return;
    var v = vp.querySelector('video'); if (!v) return;
    var playing = !v.paused && !v.ended;
    vp.classList.toggle('is-playing', playing);
    var dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    var cur = v.currentTime || 0;
    var p = dur ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
    var fill = N.$('[data-role="vp-fill"]', vp);
    if (fill) fill.style.width = p.toFixed(2) + '%';
    var seek = N.$('.vplayer__seek', vp);
    if (seek) seek.setAttribute('aria-valuenow', String(Math.round(p)));
    var tm = N.$('[data-role="vp-time"]', vp);
    if (tm) tm.textContent = dur ? N.fmtDuration(cur) + ' / ' + N.fmtDuration(dur) : N.fmtDuration(cur);
    var pb = N.$('[data-role="vp-play"]', vp);
    if (pb) { pb.innerHTML = N.icon(playing ? 'pause' : 'play', 16); pb.setAttribute('aria-label', playing ? 'Пауза' : 'Воспроизвести'); }
    var bp = N.$('.vplayer__bigplay', vp);
    if (bp) bp.innerHTML = N.icon(playing ? 'pause' : 'play', 26);
    var mb = N.$('[data-role="vp-mute"]', vp);
    if (mb) { mb.innerHTML = N.icon(v.muted ? 'volumeOff' : 'volume', 16); mb.setAttribute('aria-label', v.muted ? 'Включить звук' : 'Выключить звук'); }
  }
  function bindVideoPlayers() {
    if (!innerEl) return;
    N.$$('.vplayer video', innerEl).forEach(function (v) {
      if (v._vpBound) { syncVideoUI(v.closest('.vplayer')); return; }
      v._vpBound = true;
      var sync = function () { syncVideoUI(v.closest('.vplayer')); };
      v.addEventListener('loadedmetadata', function () {
        var vp = v.closest('.vplayer');
        if (vp && isFinite(v.duration) && v.duration > 0) {
          var bg = N.$('[data-role="vp-badge"]', vp);
          if (bg && !bg.textContent.trim()) { bg.textContent = N.fmtDuration(v.duration); bg.hidden = false; }
        }
        sync();
      });
      v.addEventListener('timeupdate', sync);
      v.addEventListener('play', sync);
      v.addEventListener('pause', sync);
      v.addEventListener('ended', function () { v.currentTime = 0; sync(); });
      v.addEventListener('volumechange', sync);
      sync();
    });
  }
  function toggleVideo(vp) {
    if (!vp) return;
    var v = vp.querySelector('video'); if (!v) return;
    if (v.paused || v.ended) {
      stopVoice(); stopVnote(); stopVideos(vp.dataset.vplayer);
      var key = v.getAttribute('data-media');
      if (!v.src && key) {
        N.media.url(key).then(function (u) {
          if (u) { v.src = u; v.dataset.hydrated = key; v.play().catch(function () {}); }
          else N.toast.info('Видеофайл недоступен', 'video');
        });
      } else {
        v.play().catch(function () {});
      }
    } else {
      v.pause();
    }
    syncVideoUI(vp);
  }
  function seekVideo(vp, ratio) {
    if (!vp) return;
    var v = vp.querySelector('video'); if (!v || !isFinite(v.duration) || !v.duration) return;
    v.currentTime = Math.max(0, Math.min(v.duration, v.duration * ratio));
    syncVideoUI(vp);
  }
  function toggleVideoMute(vp) {
    if (!vp) return;
    var v = vp.querySelector('video'); if (!v) return;
    v.muted = !v.muted;
    syncVideoUI(vp);
  }
  function openVideoFull(vp) {
    if (!vp) return;
    var v = vp.querySelector('video'); if (!v) return;
    if (vp.requestFullscreen) { vp.requestFullscreen().catch(function () { if (v.requestFullscreen) v.requestFullscreen().catch(function () {}); }); return; }
    if (v.webkitEnterFullscreen) { v.webkitEnterFullscreen(); return; }
    if (v.src) {
      N.modal.open({
        title: 'Просмотр видео', icon: 'video', size: 'lg',
        html: '<video class="vplayer-modal" src="' + N.esc(v.src) + '" controls autoplay playsinline></video>'
      });
    }
  }

  /* ---------- предпросмотр файлов в браузере ---------- */
  function readBlobText(blob) {
    if (!blob) return Promise.resolve('');
    var slice = blob.slice ? blob.slice(0, 160000) : blob;
    if (slice.text) return slice.text();
    return new Promise(function (resolve) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result || '')); };
      fr.onerror = function () { resolve(''); };
      fr.readAsText(slice);
    });
  }
  function demoDocHtml(name, size, meta) {
    var who = (meta && meta.who) || (d && d.name) || 'IT STEP Nexus';
    var when = meta && meta.at ? N.fmtDateLong(meta.at) : N.fmtDateLong(new Date().toISOString());
    return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>' + N.esc(name) + '</title>' +
      '<style>body{margin:0;padding:32px;background:#f4f5f7;font-family:Segoe UI,Arial,sans-serif;color:#17181c}' +
      '.page{max-width:680px;margin:0 auto;background:#fff;border-radius:14px;padding:36px 40px;box-shadow:0 6px 24px rgba(0,0,0,.08)}' +
      '.brand{color:#3D48F2;font-weight:700;font-size:13px;letter-spacing:.06em;text-transform:uppercase;margin-bottom:14px}' +
      'h1{margin:0 0 8px;font-size:20px}p{color:#565b66;line-height:1.55;font-size:14px}' +
      '.meta{margin-top:20px;padding-top:16px;border-top:1px solid #e3e5ea;font-size:12px;color:#6b707c;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}</style></head>' +
      '<body><div class="page"><div class="brand">IT STEP Nexus · Предпросмотр документа</div><h1>' + N.esc(name) + '</h1>' +
      '<p>Демо-вложение из переписки с контактом <b>' + N.esc(who) + '</b>. Для файлов, прикреплённых с вашего устройства, здесь открывается исходный PDF, изображение, аудио, видео или текст прямо в браузере.</p>' +
      '<div class="meta"><span>Размер: ' + N.esc(N.fmtSize(size) || '—') + '</span><span>Дата: ' + N.esc(when) + '</span></div></div></body></html>';
  }
  function previewFile(att, meta) {
    if (!att) return;
    var name = att.name || (att.kind === 'image' ? 'Фото.jpg' : att.kind === 'video' ? 'Видео.mp4' : 'Файл');
    var ext = (name.indexOf('.') !== -1 ? name.split('.').pop() : '').toLowerCase();
    var mime = String(att.mime || '').toLowerCase();
    var isImg = att.kind === 'image' || mime.indexOf('image/') === 0 || /^(png|jpe?g|gif|webp|svg|bmp|avif)$/.test(ext);
    var isVid = att.kind === 'video' || mime.indexOf('video/') === 0 || /^(mp4|webm|mov|m4v|ogv)$/.test(ext);
    var isAud = mime.indexOf('audio/') === 0 || /^(mp3|wav|ogg|m4a|aac|flac)$/.test(ext);
    var isPdf = mime === 'application/pdf' || ext === 'pdf';
    var isTxt = mime.indexOf('text/') === 0 || mime === 'application/json' || mime === 'application/xml' || /^(txt|csv|json|md|log|xml|html?|css|js|ts|yml|yaml|ini|sql|py)$/.test(ext);

    var load = att._file
      ? Promise.resolve({ url: URL.createObjectURL(att._file), blob: att._file, revoke: true })
      : att.media
        ? Promise.all([N.media.url(att.media), N.media.getBlob ? N.media.getBlob(att.media) : Promise.resolve(null)]).then(function (r) { return { url: r[0], blob: r[1], revoke: false }; })
        : Promise.resolve({ url: att.src || null, blob: null, revoke: false });

    load.then(function (res) {
      var url = res.url, blob = res.blob, tempUrls = [];
      if (res.revoke && url) tempUrls.push(url);
      var openUrl = url;
      if (!openUrl) {
        var demoBlob = new Blob([demoDocHtml(name, att.size, meta)], { type: 'text/html;charset=utf-8' });
        openUrl = URL.createObjectURL(demoBlob);
        tempUrls.push(openUrl);
      }
      var sizeText = [att.size ? N.fmtSize(att.size) : '', ext ? ext.toUpperCase() : ''].filter(Boolean).join(' · ');

      function showModal(bodyHtml, modalSize) {
        N.modal.open({
          title: name, icon: isImg ? 'image' : isVid ? 'video' : 'file', size: modalSize || 'lg',
          html: '<div class="fprev">' + bodyHtml + '</div>',
          foot: (sizeText ? '<span class="modal__foot-note">' + N.esc(sizeText) + '</span>' : '') +
            '<button type="button" class="btn btn--ghost btn--sm" data-action="fp-tab">' + N.icon('arrowUpRight', 15) + 'Открыть в вкладке</button>' +
            '<button type="button" class="btn btn--soft btn--sm" data-action="fp-dl">' + N.icon('download', 15) + 'Скачать</button>' +
            '<button type="button" class="btn btn--primary btn--sm" data-action="modal-close">Закрыть</button>',
          onAction: function (act) {
            if (act === 'fp-tab') {
              window.open(openUrl, '_blank', 'noopener');
            } else if (act === 'fp-dl') {
              var dl = document.createElement('a');
              dl.href = openUrl;
              dl.download = url ? name : name.replace(/\.[^.]+$/, '') + '_preview.html';
              document.body.appendChild(dl); dl.click(); dl.remove();
            }
          },
          onClose: function () {
            tempUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } });
          }
        });
      }

      if (url && isImg) {
        showModal('<div class="fprev__media"><img class="fprev__img" src="' + N.esc(url) + '" alt="' + N.esc(name) + '"></div>', 'lg');
      } else if (url && isVid) {
        showModal('<div class="fprev__media"><video class="vplayer-modal" src="' + N.esc(url) + '" controls playsinline' + (att.poster ? ' poster="' + N.esc(att.poster) + '"' : '') + '></video></div>', 'lg');
      } else if (url && isAud) {
        showModal('<div class="fprev__card">' + N.icon('wave', 34) + '<b>' + N.esc(name) + '</b><audio class="fprev__audio" src="' + N.esc(url) + '" controls></audio></div>', 'md');
      } else if (url && isPdf) {
        showModal('<iframe class="fprev__frame" src="' + N.esc(url) + '" title="' + N.esc(name) + '"></iframe>', 'xl');
      } else if (blob && isTxt) {
        readBlobText(blob).then(function (txt) {
          var cut = blob.size > 160000 ? '\n\n… показаны первые 160 КБ файла' : '';
          showModal('<pre class="fprev__text">' + N.esc(txt + cut) + '</pre>', 'lg');
        });
      } else if (!url) {
        showModal(
          '<div class="fprev__demo">' +
          '  <div class="fprev__demo-head">' + N.icon('file', 20) + '<div><b>' + N.esc(name) + '</b><small>' + N.esc(sizeText || 'Документ') + '</small></div></div>' +
          '  <div class="fprev__demo-page">' +
          '    <div class="fprev__demo-brand">IT STEP Nexus · Предпросмотр документа</div>' +
          '    <h3>' + N.esc(name) + '</h3>' +
          '    <p>Демо-файл из чата' + (d ? ' · ' + N.esc(d.name) : '') + '. Прикрепите любой PDF, изображение, видео, аудио или текстовый файл — он откроется в полном предпросмотре прямо здесь или в новой вкладке браузера.</p>' +
          '  </div>' +
          '</div>', 'md'
        );
      } else {
        showModal(
          '<div class="fprev__card">' + N.icon('file', 38) +
          '  <b>' + N.esc(name) + '</b>' +
          '  <span>' + N.esc(sizeText || 'Файл') + ' · браузер не поддерживает встроенный просмотр этого формата</span>' +
          '  <small>Нажмите «Открыть в вкладке» или «Скачать», чтобы открыть файл.</small>' +
          '</div>', 'md'
        );
      }
    });
  }
  N.ui.previewFile = previewFile;

  /* ---------- поповеры ---------- */
  function previewText(m) {
    if (m.type === 'image') return m.text || 'Фото';
    if (isVideoMsg(m)) return m.text || 'Видео';
    if (m.type === 'file') return 'Файл: ' + m.attachment.name;
    if (m.type === 'voice') return 'Голосовое сообщение';
    if (m.type === 'video_note') return 'Видеосообщение';
    if (m.type === 'sticker') return 'Стикер';
    if (m.type === 'contact') return 'Контакт: ' + ((m.contact && m.contact.name) || 'визитка');
    return m.text;
  }
  N.ui.previewText = previewText;

  /* ---------- распыление сообщения при удалении (как в Telegram) ---------- */
  function vaporizeMessage(msgEl, onDone) {
    if (!msgEl || N.prefersReducedMotion() || !window.requestAnimationFrame) { onDone(); return; }
    var target = N.$('.bubble', msgEl) || msgEl;
    var r = target.getBoundingClientRect();
    if (!r || r.width < 2 || r.height < 2) { onDone(); return; }

    var cs = window.getComputedStyle(target);
    var bg = cs.backgroundColor;
    if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
      bg = window.getComputedStyle(document.documentElement).getPropertyValue('--blue-600').trim() || '#3D48F2';
    }
    var fg = cs.color || '#ffffff';
    var pad = 96, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cw = Math.ceil(r.width + pad * 2), ch = Math.ceil(r.height + pad * 2);
    var canvas = document.createElement('canvas');
    canvas.className = 'msg-dust';
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    canvas.style.left = Math.round(r.left - pad) + 'px';
    canvas.style.top = Math.round(r.top - pad) + 'px';
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    document.body.appendChild(canvas);

    var ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); onDone(); return; }
    ctx.scale(dpr, dpr);

    var isOut = msgEl.classList.contains('msg--out');
    var area = r.width * r.height;
    var count = Math.max(240, Math.min(520, Math.round(area / 36)));
    var parts = [];
    for (var i = 0; i < count; i++) {
      var px = Math.random() * r.width;
      var py = Math.random() * r.height;
      // плавная волна распыления по ширине пузыря с мягким шумом
      var wave = isOut ? (1 - px / Math.max(1, r.width)) : (px / Math.max(1, r.width));
      var driftX = (isOut ? 1 : -1) * (24 + Math.random() * 68) + (Math.random() - 0.5) * 52;
      var driftY = -18 - Math.random() * 54 + (Math.random() - 0.5) * 24;
      parts.push({
        x: pad + px, y: pad + py,
        vx: driftX, vy: driftY,
        sway: 3 + Math.random() * 7,
        phase: Math.random() * Math.PI * 2,
        size: 1.3 + Math.random() * 2.2,
        delay: wave * 340 + Math.random() * 140,
        life: 680 + Math.random() * 480,
        col: Math.random() < 0.3 ? fg : bg,
        alpha: 0.72 + Math.random() * 0.28
      });
    }

    // плавно растворяем пузырь и чуть позже мягко схлопываем высоту строки
    msgEl.style.maxHeight = msgEl.offsetHeight + 'px';
    void msgEl.offsetHeight;
    msgEl.classList.add('is-vaporizing');
    var collapsed = false, committed = false, t0 = performance.now();

    function tick(now) {
      var elapsed = now - t0;
      if (!collapsed && elapsed >= 260) {
        collapsed = true;
        msgEl.classList.add('is-collapsing');
      }
      if (!committed && elapsed >= 560) {
        committed = true;
        onDone();
      }
      ctx.clearRect(0, 0, cw, ch);
      var alive = 0;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var lt = elapsed - p.delay;
        if (lt < 0) {
          // удерживаем микрочастицы на форме пузыря до прихода волны
          var hold = Math.max(0, 1 - elapsed / 440);
          if (hold > 0.02) {
            ctx.globalAlpha = p.alpha * hold * 0.85;
            ctx.fillStyle = p.col;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }
          alive++;
          continue;
        }
        var k = lt / p.life;
        if (k >= 1) continue;
        alive++;
        var ease = 1 - Math.pow(1 - k, 2.4);
        var x = p.x + p.vx * ease + Math.sin(k * 5.2 + p.phase) * p.sway * k;
        var y = p.y + p.vy * ease + Math.cos(k * 4.4 + p.phase) * (p.sway * 0.45) * k;
        var sz = p.size * (1 - k * 0.62);
        var fade = Math.pow(1 - k, 1.7);
        ctx.globalAlpha = p.alpha * fade;
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.45, sz * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }
      if (alive > 0 && elapsed < 1650) {
        window.requestAnimationFrame(tick);
      } else {
        canvas.remove();
        if (!committed) { committed = true; onDone(); }
      }
    }
    window.requestAnimationFrame(tick);
  }

  /** Выбор: удалить сообщение только у себя или у всех. */
  function confirmDeleteMessage(m) {
    if (!d || !m) return;
    var dialogId = d.id, preview = previewText(m);
    var who = d.kind === 'group' ? 'у всех участников группы' : 'у вас и у ' + d.name;
    var defScope = m.from === 'staff' ? 'all' : 'me';
    N.modal.open({
      title: 'Удалить сообщение?', icon: 'trash', size: 'sm',
      html: '<form class="del-msg" id="delMsgForm">' +
        '<div class="del-msg__quote">' + N.esc(preview || 'Сообщение') + '</div>' +
        '<label class="del-msg__opt' + (defScope === 'me' ? ' is-on' : '') + '">' +
        '  <input type="radio" name="scope" value="me"' + (defScope === 'me' ? ' checked' : '') + '>' +
        '  <span class="del-msg__dot" aria-hidden="true"></span>' +
        '  <span class="del-msg__body"><b>Удалить только у себя</b><small>Сообщение скроется в вашем окне Nexus</small></span>' +
        '</label>' +
        '<label class="del-msg__opt' + (defScope === 'all' ? ' is-on' : '') + '">' +
        '  <input type="radio" name="scope" value="all"' + (defScope === 'all' ? ' checked' : '') + '>' +
        '  <span class="del-msg__dot" aria-hidden="true"></span>' +
        '  <span class="del-msg__body"><b>Удалить у всех</b><small>Сообщение исчезнет ' + N.esc(who) + '</small></span>' +
        '</label>' +
        '</form>',
      foot: '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>' +
        '<button type="submit" form="delMsgForm" class="btn btn--danger" autofocus>' + N.icon('trash', 15) + 'Удалить</button>',
      onChange: function (e, h) {
        N.$$('.del-msg__opt', h.el).forEach(function (l) {
          var i = l.querySelector('input'); if (i) l.classList.toggle('is-on', i.checked);
        });
      },
      onSubmit: function (form, h) {
        var picked = form.querySelector('input[name="scope"]:checked');
        var scope = picked ? picked.value : 'me';
        h.close();
        if (voice.id === m.id) stopVoice();
        if (vn.id === m.id) stopVnote();
        if (isVideoMsg(m)) stopVideos();
        var node = innerEl && innerEl.querySelector('[data-msg-id="' + m.id + '"]');
        vaporizeMessage(node, function () {
          N.api.deleteMessage(dialogId, m.id, scope).then(function (undo) {
            if (!undo) return;
            N.toast.show({
              icon: 'trash',
              title: scope === 'all' ? 'Сообщение удалено у всех' : 'Сообщение удалено у себя',
              text: preview, actionLabel: 'Отменить', duration: 5000,
              onAction: function () { N.api.restoreMessage(dialogId, undo); }
            });
          });
        });
      }
    });
  }

  function openMsgMenu(mid, anchor, x, y) {
    var m = d && d.messages.find(function (it) { return it.id === mid; });
    if (!m || m.status === 'scheduled' || m.type === 'system') return;
    var html = '<div class="menu" role="menu">' +
      (m.type !== 'note' && d.status === 'open' ? N.ui.mi('reply', 'reply', 'Ответить') : '') +
      (m.text || m.transcript || (m.type === 'contact' && m.contact) ? N.ui.mi('copy', 'copy', 'Копировать') : '') +
      ((m.type === 'voice' || m.type === 'video_note') && !m.transcript ? N.ui.mi('transcribe', 'text', 'Расшифровать') : '') +
      N.ui.mi('forward', 'forward', 'Переслать') +
      N.ui.mi('save', 'pin', 'Закрепить в заметках') +
      '<div class="menu-sep"></div>' +
      N.ui.mi('delete', 'trash', 'Удалить сообщение', { danger: true }) + '</div>';
    var opts = {
      html: html, role: 'menu', placement: m.from === 'client' ? 'bottom-start' : 'bottom-end', label: 'Меню сообщения',
      onAction: function (action, t, e, h) {
        h.close();
        if (action === 'reply') {
          N.ui.composer.setReply({ msgId: m.id, text: previewText(m), name: m.from === 'client' ? d.name : N.app.staffName(m.authorId) });
        } else if (action === 'transcribe') {
          N.api.transcribe(d.id, m.id);
        } else if (action === 'forward') {
          N.ui.openForward(d.id, m.id);
        } else if (action === 'copy') {
          var copyVal = m.text || m.transcript || '';
          if (m.type === 'contact' && m.contact) {
            var cc = m.contact;
            copyVal = [cc.name, cc.phone ? N.fmtPhone(cc.phone) : '', cc.telegram ? '@' + String(cc.telegram).replace(/^@/, '') : '', cc.email || ''].filter(Boolean).join(' · ');
          }
          N.copyText(copyVal).then(function () { N.toast.info(m.type === 'contact' ? 'Контакт скопирован' : 'Текст скопирован', 'copy'); });
        } else if (action === 'save') {
          N.api.saveMessageToNotes(d.id, m.id).then(function (r) {
            if (r && r.exists) N.toast.info('Это сообщение уже в заметках чата', 'pin');
            else if (r) N.toast.info('Заметка закреплена', 'pin');
          });
        } else if (action === 'delete') {
          confirmDeleteMessage(m);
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
      // статус каждого: в сети / не беспокоить / смена закончена, и кого он сейчас обслуживает
      var html = '<div class="pop-head"><span class="pop-title">Ответственный</span></div><div class="menu" role="menu">' +
        staff.map(function (s) {
          var cur = s.id === dlg.ownerId, stt = N.api.staffStatus(s.id), meta = N.app.statusMeta[stt], sv = N.api.staffServing(s.id);
          var other = sv.first && sv.first.id === dlg.id ? (sv.count > 1 ? { name: null } : null) : sv.first;
          var busy = stt === 'online' && sv.count ? 'обслуживает ' + (other && other.name ? N.esc(other.name.split(' ').slice(0, 2).join(' ')) + (sv.count > 1 ? ' и ещё ' + (sv.count - 1) : '') : (sv.count - 1) + ' ' + N.plural(sv.count - 1, 'диалог', 'диалога', 'диалогов')) : '';
          var hint = (cur ? 'ответственный · ' : '') + (busy || (stt === 'online' ? 'В сети · свободен(а)' : meta.label));
          return '<button type="button" class="menu-item menu-item--person owner-item is-' + stt + '" role="menuitemradio" aria-checked="' + cur + '" data-action="pick" data-id="' + s.id + '">' +
            '<span class="owner-item__av">' + N.avatar(s.name, 30) + '<i class="st-dot st-dot--' + stt + '" title="' + meta.label + '"></i></span>' +
            '<span class="menu-item__body"><span class="menu-item__label">' + N.esc(s.name) + (s.id === N.app.account.id ? ' (вы)' : '') + '</span>' +
            '<span class="menu-item__hint">' + hint + '</span></span>' +
            (cur ? '<span class="menu-item__check">' + N.icon('check', 18) + '</span>' : '') + '</button>';
        }).join('') + '</div><div class="owner-pop__foot">' + N.icon('clock', 13) + 'Нет ответа 30 мин — диалог уходит свободному куратору в сети</div>';
      var opts = {
        html: html, placement: 'bottom-end', className: 'owner-pop', role: 'menu', label: 'Сменить ответственного',
        onAction: function (action, t, e, h) {
          h.close();
          if (action !== 'pick' || t.dataset.id === dlg.ownerId) return;
          var stt = N.api.staffStatus(t.dataset.id);
          N.api.setOwner(dialogId, t.dataset.id).then(function () {
            N.toast.info('Ответственный: ' + N.app.staffName(t.dataset.id), 'userSwap', stt === 'online' ? '' : 'Сейчас: ' + N.app.statusMeta[stt].label.toLowerCase());
          });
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
      case 'g-invite': N.ui.invites.open(d.groupId); break;
      case 'copy-phone': N.copyText(N.fmtPhone(d.phone)).then(function () { N.toast.info('Номер скопирован', 'copy'); }); break;
      case 'owner': N.ui.openOwnerPicker(a, d.id); break;
      case 'close-dialog': confirmClose(a); break;
      case 'wa-retry': if (N.waBridge) N.waBridge.retry(d.id, a.dataset.id); break;
      case 'reopen': N.api.reopenDialog(d.id).then(function () { N.toast.info('Диалог снова открыт', 'rotateCcw'); }); break;
      case 'note-capsule': N.ui.pinnedNotes.show(a.dataset.noteId); break;
      case 'react': if (mid) N.api.setReaction(d.id, mid, a.dataset.emoji); break;
      case 'react-more': openMoreReactions(a, mid); break;
      case 'msg-menu': openMsgMenu(mid, a); break;
      case 'voice': toggleVoice(a.closest('.voice').dataset.voice); break;
      case 'voice-seek':
        var r = a.getBoundingClientRect();
        seekVoice(a.closest('.voice').dataset.voice, (e.clientX - r.left) / r.width);
        break;
      case 'vnote': toggleVnote(a.closest('.vnote').dataset.vnote); break;
      case 'video-toggle': toggleVideo(a.closest('.vplayer')); break;
      case 'video-seek':
        var vr = a.getBoundingClientRect();
        seekVideo(a.closest('.vplayer'), (e.clientX - vr.left) / Math.max(1, vr.width));
        break;
      case 'video-mute': toggleVideoMute(a.closest('.vplayer')); break;
      case 'video-full': openVideoFull(a.closest('.vplayer')); break;
      case 'transcribe': if (mid) N.api.transcribe(d.id, mid); break;
      case 'transcript-hide': if (mid) N.api.hideTranscript(d.id, mid); break;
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
      case 'img-open':
      case 'file-open':
        var fm = mid && d.messages.find(function (x) { return x.id === mid; });
        if (fm && fm.attachment) previewFile(fm.attachment, { who: d.name, at: fm.at });
        break;
      case 'contact-open':
        if (a.dataset.dialogId) N.app.openDialog(a.dataset.dialogId);
        break;
      case 'contact-add':
        var cmAdd = mid && d.messages.find(function (x) { return x.id === mid; });
        if (cmAdd && cmAdd.contact && N.ui.contactForm) {
          var cc0 = cmAdd.contact;
          N.ui.contactForm.openNew({
            name: cc0.name || '', phone: cc0.phone || '',
            telegram: cc0.telegram || '', email: cc0.email || '',
            channel: cc0.channel === 'telegram' ? 'telegram' : 'whatsapp',
            role: cc0.role === 'parent' ? 'parent' : 'student'
          });
        }
        break;
      case 'contact-copy':
        var cmCp = mid && d.messages.find(function (x) { return x.id === mid; });
        if (cmCp && cmCp.contact) {
          var cc1 = cmCp.contact;
          var txt = cc1.phone ? N.fmtPhone(cc1.phone) : [cc1.name, cc1.telegram ? '@' + cc1.telegram : '', cc1.email || ''].filter(Boolean).join(' · ');
          N.copyText(txt || cc1.name).then(function () { N.toast.info(cc1.phone ? 'Номер скопирован' : 'Контакт скопирован', 'copy'); });
        }
        break;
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
