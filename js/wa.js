/* Nexus — клиент сервера WhatsApp (server/). Только сеть: вход по номеру, отправка, поток событий.
   Сессия (токен) хранится в localStorage под ключом nexus:wa:<accountId>. */
(function (N) {
  'use strict';
  var SERVER_KEY = 'nexus:waServer';

  function ls(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null');
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  }

  var wa = {
    /** Адрес сервера: сохранённый вручную → config.js → тот же адрес, что у страницы. */
    base: function () {
      var saved = ls(SERVER_KEY), cfg = (window.NEXUS_CONFIG || {}).waServer;
      var b = saved || cfg || (/^https?:/.test(location.protocol) ? location.origin : '');
      return String(b || '').replace(/\/+$/, '');
    },
    setBase: function (url) { ls(SERVER_KEY, url ? String(url).trim().replace(/\/+$/, '') : null); },

    request: function (path, o) {
      o = o || {};
      var base = o.base || wa.base();
      if (!base) return Promise.reject(new Error('Не указан адрес сервера WhatsApp'));
      var headers = { 'Content-Type': 'application/json' };
      if (o.token) headers.Authorization = 'Bearer ' + o.token;
      var ctrl = window.AbortController ? new AbortController() : null;
      var timer = ctrl && setTimeout(function () { ctrl.abort(); }, o.timeout || 60000);
      return fetch(base + path, { method: o.method || 'GET', headers: headers, body: o.body ? JSON.stringify(o.body) : undefined, signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) {
          clearTimeout(timer);
          return r.json().catch(function () { return {}; }).then(function (j) {
            if (!r.ok) { var e = new Error(j.error || ('Ошибка ' + r.status)); e.status = r.status; throw e; }
            return j;
          });
        }, function (e) {
          clearTimeout(timer);
          throw new Error(e && e.name === 'AbortError' ? 'Сервер WhatsApp не ответил' : 'Нет связи с сервером WhatsApp');
        });
    },

    health: function (base) { return wa.request('/api/wa/health', { base: base, timeout: 4000 }); },
    startLogin: function (phone) { return wa.request('/api/wa/login', { method: 'POST', body: { phone: phone } }); },
    loginStatus: function (phone, secret) { return wa.request('/api/wa/login/status?phone=' + encodeURIComponent(phone) + '&secret=' + encodeURIComponent(secret)); },

    /* ---------- сессия аккаунта ---------- */
    session: function (accountId) { return ls('nexus:wa:' + accountId); },
    saveSession: function (accountId, s) { ls('nexus:wa:' + accountId, s); },
    dropSession: function (accountId) { ls('nexus:wa:' + accountId, null); },

    send: function (sess, payload) { return wa.request('/api/wa/send', { method: 'POST', token: sess.token, base: sess.server, body: payload, timeout: 120000 }); },
    me: function (sess) { return wa.request('/api/wa/me', { token: sess.token, base: sess.server }); },
    logout: function (sess) { return wa.request('/api/wa/logout', { method: 'POST', token: sess.token, base: sess.server }); },
    mediaUrl: function (sess, name) { return sess.server + '/api/wa/media/' + encodeURIComponent(name) + '?token=' + encodeURIComponent(sess.token); },

    /** Поток событий. handlers: { message(ev), status(ev), connection(ev), error() }. Возвращает close(). */
    events: function (sess, since, handlers) {
      var url = sess.server + '/api/wa/events?token=' + encodeURIComponent(sess.token) + '&since=' + (since || 0);
      var es = new EventSource(url);
      ['message', 'status', 'connection'].forEach(function (t) {
        es.addEventListener(t, function (e) {
          var ev; try { ev = JSON.parse(e.data); } catch (err) { return; }
          if (handlers[t]) handlers[t](ev);
        });
      });
      es.onerror = function () { if (handlers.error) handlers.error(es.readyState); };
      return function () { es.close(); };
    }
  };

  /* ---------- аккаунты, созданные входом по номеру WhatsApp ---------- */
  var ACC_KEY = 'nexus:waAccounts';
  wa.accounts = function () { return ls(ACC_KEY) || []; };
  wa.addAccount = function (acc) {
    var list = wa.accounts().filter(function (a) { return a.id !== acc.id; });
    list.push(acc); ls(ACC_KEY, list);
  };
  wa.removeAccount = function (id) { ls(ACC_KEY, wa.accounts().filter(function (a) { return a.id !== id; })); };

  N.wa = wa;
})(window.Nexus);
