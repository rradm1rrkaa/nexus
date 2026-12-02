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
    if (ev.type === 'timerFired') {
      N.toast.show({
        avatarName: ev.name, title: 'Пора ответить: ' + ev.name, text: 'Сработал таймер ответа', tone: 'alert',
        actionLabel: 'Открыть', onAction: function () { N.app.openDialog(ev.dialogId); }, onClick: function () { N.app.openDialog(ev.dialogId); }
      });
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

  /** Новое входящее от случайного открытого контакта текущего направления. */
  function fireIncoming(force) {
    if (!force && !N.app.ui.demoIncoming) { scheduleIncoming(); return; }
    N.api.getDialogs({ direction: N.app.ui.direction }).then(function (list) {
      var open = list.filter(function (x) { return x.status === 'open'; });
      if (!open.length) { scheduleIncoming(); return; }
      var dlg = open[Math.floor(Math.random() * open.length)], text = pickText();
      N.app.setTyping(dlg.id, true);
      setTimeout(function () {
        N.app.setTyping(dlg.id, false);
        N.api.receiveIncoming(dlg.id, text).then(function () {
          if (isVisible(dlg.id)) { N.api.markRead(dlg.id); return; }
          N.toast.show({
            avatarName: dlg.name, title: dlg.name, text: text,
            onClick: function () { N.app.openDialog(dlg.id); }
          });
        });
      }, 1500);
      if (!force) scheduleIncoming();
    });
  }

  N.demo = { start: start, triggerIncoming: function () { fireIncoming(true); } };
})(window.Nexus);
