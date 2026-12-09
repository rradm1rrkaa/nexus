/* Nexus — мост «чаты Nexus ↔ настоящий WhatsApp» для аккаунта, вошедшего по номеру.
   • Исходящие в WhatsApp-диалоги (текст, голосовые, кружки, стикеры, фото, файлы) уходят на сервер,
     собеседник получает их в WhatsApp с вашего номера, у вас они видны и в телефоне.
   • Входящие приходят потоком событий: новый номер — новый контакт, медиа доступны по ссылке сервера.
   • Статусы «доставлено / прочитано» — настоящие, от WhatsApp.
   Групповые чаты Nexus и каналы Telegram / «внутри Nexus» в WhatsApp не уходят. */
(function (N) {
  'use strict';

  var sess = null, account = null, closeEvents = null, queue = Promise.resolve(), state = 'connecting', lastName = null;
  var SINCE_KEY = function () { return 'nexus:waSince:' + account.id; };

  function since() { try { return Number(localStorage.getItem(SINCE_KEY()) || 0); } catch (e) { return 0; } }
  function setSince(seq) { if (seq && seq > since()) try { localStorage.setItem(SINCE_KEY(), String(seq)); } catch (e) { /* ignore */ } }

  /* ---------- подготовка медиа ---------- */
  function blobOf(key) {
    if (!key) return Promise.reject(new Error('Нет файла'));
    return N.media.url(key).then(function (u) {
      if (!u) throw new Error('Файл не найден в браузере');
      return fetch(u).then(function (r) { return r.blob(); });
    });
  }
  function toBase64(blob) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result)); };
      fr.onerror = function () { rej(new Error('Не удалось прочитать файл')); };
      fr.readAsDataURL(blob);
    });
  }
  /** Стикер WhatsApp: WebP 512×512 на прозрачном фоне. */
  function stickerWebp(src) {
    return new Promise(function (res, rej) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        var c = document.createElement('canvas'); c.width = c.height = 512;
        var x = c.getContext('2d'), k = Math.min(512 / (img.naturalWidth || 512), 512 / (img.naturalHeight || 512));
        var w = (img.naturalWidth || 512) * k, h = (img.naturalHeight || 512) * k;
        x.drawImage(img, (512 - w) / 2, (512 - h) / 2, w, h);
        var out = c.toDataURL('image/webp', 0.9);
        if (out.indexOf('data:image/webp') !== 0) { rej(new Error('Браузер не умеет WebP')); return; }
        res(out);
      };
      img.onerror = function () { rej(new Error('Не удалось подготовить стикер')); };
      img.src = src;
    });
  }

  function payloadFor(d, m) {
    var to = d.waChat || d.phone;
    var p = { to: to };
    if (m.type === 'text') { p.kind = 'text'; p.text = m.text; return Promise.resolve(p); }
    if (m.type === 'contact' && m.contact) {
      var c = m.contact;
      var lines = ['Контакт: ' + c.name];
      if (c.roleLabel) lines.push(c.roleLabel);
      if (c.phone) lines.push('Тел: ' + N.fmtPhone(c.phone));
      if (c.telegram) lines.push('Telegram: @' + c.telegram);
      if (c.email) lines.push('E-mail: ' + c.email);
      p.kind = 'text'; p.text = lines.join('\n');
      return Promise.resolve(p);
    }
    var a = m.attachment || {};
    if (m.type === 'sticker') return stickerWebp(a.src).then(function (data) { p.kind = 'sticker'; p.data = data; return p; });
    if (m.type === 'voice' || m.type === 'video_note') {
      if (!a.media) return Promise.reject(new Error('Демо-запись без звука нельзя отправить в WhatsApp — запишите с микрофона'));
      return blobOf(a.media).then(function (b) { return toBase64(b).then(function (data) { p.kind = m.type; p.data = data; p.mime = b.type; p.seconds = a.duration; return p; }); });
    }
    if (m.type === 'image') {
      var src = a.src;
      return (src && src.indexOf('data:') === 0 ? Promise.resolve(src) : fetch(src).then(function (r) { return r.blob(); }).then(toBase64)).then(function (data) {
        p.kind = 'image'; p.data = data; p.mime = (data.match(/^data:([^;,]+)/) || [])[1] || 'image/jpeg'; return p;
      });
    }
    if (m.type === 'file') {
      return blobOf(a.media).then(function (b) { return toBase64(b).then(function (data) { p.kind = 'file'; p.data = data; p.mime = a.mime || b.type; p.fileName = a.name; return p; }); });
    }
    return Promise.reject(new Error('Этот тип сообщения в WhatsApp не отправляется'));
  }

  /** Отправка по очереди, чтобы порядок сообщений совпадал. */
  function dispatch(dialogId, msgId) {
    queue = queue.then(function () {
      var r = N.api.rawMessage(dialogId, msgId);
      if (!r || !r.message) return;
      var d = r.dialog, m = r.message;
      return payloadFor(d, m).then(function (p) { return N.wa.send(sess, p); }).then(function (res) {
        return N.api.waMark(dialogId, msgId, { waId: res.id, status: 'sent' });
      }).catch(function (e) {
        if (e.status === 401) onUnauthorized();
        return N.api.waMark(dialogId, msgId, { status: 'failed', error: e.message || 'Не отправлено' });
      });
    });
    return queue;
  }

  /** Перехват исходящих из api.simulateDelivery: забираем сообщения WhatsApp-диалогов. */
  function hook(dialogId, msgIds) {
    if (!sess) return [];
    var taken = [];
    msgIds.forEach(function (id) {
      var r = N.api.rawMessage(dialogId, id);
      if (!r || !r.message) return;
      var d = r.dialog, m = r.message;
      if (d.kind === 'group' || !(d.phone || d.waChat)) return;
      if ((m.via || d.channel) !== 'whatsapp') return;
      taken.push(id);
      m.status = 'sending';
      dispatch(dialogId, id);
    });
    return taken;
  }

  /* ---------- входящие ---------- */
  function onMessage(ev) {
    setSince(ev.seq);
    if (ev.kind === 'reaction') return;                                 // реакции пока не показываем
    var key = ev.media ? N.wa.mediaUrl(sess, ev.media) : null;
    N.api.waIngest(ev, account.direction || 'college', key).then(function (r) {
      if (!r || r.duplicate || r.fromMe) return;
      if (N.app.activeId === r.dialogId && document.visibilityState === 'visible' && N.app.view === 'chats') { N.api.markRead(r.dialogId); return; }
      var m = r.message, text = m.type === 'voice' ? 'Голосовое сообщение' : m.type === 'video_note' ? 'Видеосообщение (кружок)' : m.type === 'sticker' ? 'Стикер' : m.type === 'image' ? 'Фото' : m.type === 'file' ? 'Файл' : m.text;
      N.toast.show({ avatarName: r.dialog.name, title: r.dialog.name + ' · WhatsApp', text: text, onClick: function () { N.app.setView('chats'); N.app.openDialog(r.dialogId); } });
    });
  }
  function onStatus(ev) { setSince(ev.seq); N.api.waSetStatus(ev.id, ev.status); }
  function onConnection(ev) {
    var prev = state; state = ev.state; lastName = ev.name || lastName;
    renderPill();
    if (ev.state === 'loggedOut') {
      N.toast.show({ icon: 'whatsapp', title: 'WhatsApp отвязан', text: 'Номер отключён на телефоне. Войдите по номеру заново.', duration: 10000 });
    } else if (ev.state === 'open' && prev && prev !== 'open' && prev !== 'connecting') {
      N.toast.info('WhatsApp снова подключён', 'whatsapp');
    }
  }
  function onUnauthorized() {
    stop();
    state = 'loggedOut'; renderPill();
  }

  /* ---------- индикатор в шапке ---------- */
  var LABEL = { open: 'WhatsApp подключён', connecting: 'Подключаем WhatsApp…', reconnecting: 'Переподключаем WhatsApp…', closed: 'WhatsApp не подключён', loggedOut: 'WhatsApp отвязан', error: 'Ошибка WhatsApp', pairing: 'Ждём привязку' };
  function renderPill() {
    var host = N.$('#waPill'); if (!host) return;
    var ok = state === 'open';
    host.innerHTML = '<button type="button" class="wa-pill' + (ok ? ' is-ok' : state === 'loggedOut' || state === 'error' ? ' is-bad' : '') + '" data-action="wa-status" title="' + N.esc(LABEL[state] || state) + '">' +
      N.icon('whatsapp', 16) + '<span class="wa-pill__dot" aria-hidden="true"></span><span class="wa-pill__text">' + N.esc(ok ? N.fmtPhone('+' + sess.phone) : (LABEL[state] || state)) + '</span></button>';
  }

  function start(acc) {
    account = acc;
    sess = N.wa.session(acc.id);
    if (!sess || !sess.token) { state = 'loggedOut'; renderPill(); return; }
    N.api.outgoingHook = hook;
    closeEvents = N.wa.events(sess, since(), {
      message: onMessage, status: onStatus, connection: onConnection,
      error: function (rs) {
        if (rs === 2) {   // поток закрыт насовсем — проверим, не отозван ли токен
          N.wa.me(sess).then(function () { if (closeEvents) { closeEvents(); start(account); } }, function (e) { if (e.status === 401) onUnauthorized(); else { state = 'reconnecting'; renderPill(); setTimeout(function () { if (closeEvents) { closeEvents(); start(account); } }, 5000); } });
        } else if (state === 'open') { state = 'reconnecting'; renderPill(); }
      }
    });
    renderPill();
  }
  function stop() { if (closeEvents) closeEvents(); closeEvents = null; N.api.outgoingHook = null; }

  /** Повторить отправку сообщения со статусом «не отправлено». */
  function retry(dialogId, msgId) {
    if (!sess) return;
    N.api.waMark(dialogId, msgId, { status: 'sending' }).then(function () { dispatch(dialogId, msgId); });
  }

  /** Отвязать номер: выйти на сервере, удалить аккаунт из этого браузера. */
  function unlink() {
    var p = sess ? N.wa.logout(sess).catch(function () { /* уже отвязан */ }) : Promise.resolve();
    return p.then(function () {
      stop();
      N.wa.dropSession(account.id);
      N.wa.removeAccount(account.id);
      try { localStorage.removeItem('nexus:v1:' + account.id); localStorage.removeItem(SINCE_KEY()); } catch (e) { /* ignore */ }
    });
  }

  N.waBridge = {
    start: start, stop: stop, retry: retry, unlink: unlink,
    active: function () { return !!sess && !!closeEvents; },
    info: function () { return { state: state, phone: sess && sess.phone, name: lastName || (account && account.name), server: sess && sess.server, label: LABEL[state] || state }; }
  };
})(window.Nexus);
