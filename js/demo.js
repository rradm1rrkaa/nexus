/* Nexus — демо-режим: симуляция входящих, проверка таймеров и запланированных сообщений (раз в 1 с).
   В бою всё это приходит с сервера событиями; здесь — имитация для презентации. */
(function (N) {
  'use strict';
  var incomingTimer = null, lastText = null, lastMinute = null;

  function start() {
    setInterval(tick, 1000);
    scheduleIncoming();
  }

  function tick() {
    N.api.processDue().then(function (events) { events.forEach(handle); });
    // раз в минуту перерисовываем список, чтобы «Сегодня/Вчера» и просрочки оставались актуальными
    var minute = new Date().getMinutes();
    if (minute !== lastMinute) { if (lastMinute !== null) N.ui.chatList.render(); lastMinute = minute; }
  }

  function handle(ev) {
    if (ev.type === 'autoPassed') {
      var me = N.app.account.id;
      if (ev.from === me) N.toast.show({ icon: 'userSwap', title: 'Диалог передан: ' + ev.name, text: (ev.why.indexOf('смену') !== -1 ? 'Смена закончена' : 'Нет ответа 30 минут') + ' → ' + N.app.staffName(ev.to), onClick: function () { N.app.openDialog(ev.dialogId); } });
      else if (ev.to === me) N.toast.show({ icon: 'userSwap', title: 'Вам передан диалог', text: ev.name + ' · ' + N.app.staffName(ev.from) + ' ' + ev.why, tone: 'alert', onClick: function () { N.app.openDialog(ev.dialogId); } });
      N.ui.chatList.render();
    } else if (ev.type === 'timerFired') {
      if (N.app.quiet()) return;
      N.toast.show({
        avatarName: ev.name, title: 'Пора ответить: ' + ev.name, text: 'Сработал таймер ответа', tone: 'alert',
        actionLabel: 'Открыть', onAction: function () { N.app.openDialog(ev.dialogId); }, onClick: function () { N.app.openDialog(ev.dialogId); }
      });
    } else if (ev.type === 'broadcastStarted') {
      N.toast.show({ icon: 'megaphone', title: 'Запланированная рассылка запущена', text: ev.title + ' · ' + ev.total + ' получ.', onClick: function () { N.app.setView('broadcasts'); } });
    } else if (ev.type === 'scheduledSent') {
      N.toast.show({
        icon: 'send', title: 'Запланированное сообщение отправлено', text: ev.name,
        onClick: function () { N.app.openDialog(ev.dialogId); }
      });
    }
  }

  function scheduleIncoming() {
    clearTimeout(incomingTimer);
    incomingTimer = setTimeout(fireIncoming, 40000 + Math.random() * 30000);
  }

  function pickText() {
    var pool = N.data.incomingPool, t;
    do { t = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && t === lastText);
    lastText = t;
    return t;
  }

  function isVisible(id) {
    if (document.visibilityState !== 'visible' || N.app.view !== 'chats' || N.app.activeId !== id) return false;
    // на мобильной ширине чат виден, только если открыт (а не список)
    return window.innerWidth >= 900 || N.$('#app').classList.contains('mobile-chat');
  }

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  /** Сообщение из мессенджера: text | voice | video_note | sticker. */
  function buildMsg(kind) {
    if (kind === 'voice') { var t = pick(N.data.incomingVoicePool), dur = 6 + Math.round(t.length / 14); return { type: 'voice', attachment: { kind: 'voice', duration: dur, waveform: N.data.wave(dur + Math.random() * 9), transcriptText: t } }; }
    if (kind === 'video_note') { var c = pick(N.data.incomingCirclePool); return { type: 'video_note', attachment: { kind: 'video_note', duration: 8 + Math.round(Math.random() * 12), poster: N.data.media.CIRCLE_POSTER, transcriptText: c } }; }
    if (kind === 'sticker') { var all = []; N.data.stickerPacks.forEach(function (p) { all = all.concat(p.items); }); var s = pick(all); return { type: 'sticker', attachment: { kind: 'sticker', src: s.src, stickerId: s.id } }; }
    return { type: 'text', text: pickText() };
  }
  function previewOf(m) {
    return m.type === 'voice' ? 'Голосовое сообщение' : m.type === 'video_note' ? 'Видеосообщение (кружок)' : m.type === 'sticker' ? 'Стикер' : m.text;
  }

  /** Новое входящее от случайного открытого контакта/группы текущего направления. kind — тип (по умолчанию случайный). */
  function fireIncoming(force, kind) {
    if (!force && !N.app.ui.demoIncoming) { scheduleIncoming(); return; }
    N.api.getIntegrations().then(function (it) {
      N.api.getDialogs({ direction: N.app.ui.direction }).then(function (list) {
        var open = list.filter(function (x) { return x.status === 'open' && (x.channel === 'whatsapp' ? it.whatsapp.enabled : it.telegram.enabled); });
        if (!open.length) { scheduleIncoming(); return; }
        var r = Math.random();
        kind = kind || (r < 0.6 ? 'text' : r < 0.78 ? 'voice' : r < 0.9 ? 'sticker' : 'video_note');
        var mediaOn = function (dl) { return dl.channel === 'whatsapp' ? it.whatsapp.media : it.telegram.media; };
        if (kind !== 'text') { var withMedia = open.filter(mediaOn); if (withMedia.length) open = withMedia; else kind = 'text'; }
        var dlg = pick(open), msg = buildMsg(kind);
        if (dlg.kind === 'group') {
          return N.api.groupMembers(dlg.groupId).then(function (ms) { if (ms.length) msg.senderId = pick(ms).id; deliver(dlg, msg, force); });
        }
        deliver(dlg, msg, force);
      });
    });
  }

  function deliver(dlg, msg, force) {
    N.app.setTyping(dlg.id, true);
    setTimeout(function () {
      N.app.setTyping(dlg.id, false);
      N.api.receiveIncomingMessage(dlg.id, msg).then(function () {
        if (isVisible(dlg.id)) { N.api.markRead(dlg.id); return; }
        if (N.app.quiet()) return; // «Не беспокоить» / смена закончена — только счётчик в списке
        var who = msg.senderId ? N.api.contactName(msg.senderId) + ': ' : '';
        N.toast.show({
          avatarName: dlg.kind === 'group' ? null : dlg.name, icon: N.channels.icon(dlg.channel),
          title: dlg.name + ' · ' + N.channels.title(dlg.channel), text: who + previewOf(msg),
          onClick: function () { N.app.openDialog(dlg.id); }
        });
      });
    }, msg.type === 'voice' || msg.type === 'video_note' ? 2200 : 1500);
    if (!force) scheduleIncoming();
  }

  N.demo = { start: start, triggerIncoming: function (kind) { fireIncoming(true, kind); } };
})(window.Nexus);
