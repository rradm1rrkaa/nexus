/* Nexus — состояние + localStorage + простейший pub/sub.
   Состояние хранится под ключом nexus:v1:<accountId>. При смене VERSION — сброс к сидам.
   UI не обращается к store напрямую: только через Nexus.api. */
(function (N) {
  'use strict';
  var VERSION = 2; // 2: заметки переехали внутрь диалога (dialog.notes)
  var PREFIX = 'nexus:v1:';
  var listeners = {};

  function emptyFilters() { return { roles: [], tracks: [], courses: [], sources: [], statuses: [] }; }

  var store = {
    VERSION: VERSION,
    state: null,
    accountId: null,
    emptyFilters: emptyFilters,

    key: function () { return PREFIX + this.accountId; },

    load: function (accountId) {
      this.accountId = accountId;
      var s = null;
      try { s = JSON.parse(localStorage.getItem(this.key()) || 'null'); } catch (e) { s = null; }
      if (!s || s.version !== VERSION) s = this.seed();
      this.state = s;
      this.save();
      return s;
    },

    seed: function () {
      var acc = N.data.accounts.find(function (a) { return a.id === store.accountId; }) || N.data.accounts[0];
      var dialogs = N.data.buildDialogs();
      var qr = {};
      Object.keys(N.data.quickReplies).forEach(function (dir) {
        qr[dir] = N.data.quickReplies[dir].map(function (t, i) { return { id: 'qr_' + dir + '_' + i, text: t }; });
      });
      return {
        version: VERSION,
        dialogs: dialogs,
        quickReplies: qr,
        ui: { direction: acc.direction, filters: emptyFilters(), onlyAwaiting: false, recent: [], demoIncoming: true }
      };
    },

    save: function () {
      try { localStorage.setItem(this.key(), JSON.stringify(this.state)); }
      catch (e) { /* квота localStorage (крупные вложения) — в макете просто не сохраняем */ }
    },

    reset: function () {
      try { localStorage.removeItem(this.key()); } catch (e) { /* ignore */ }
      this.load(this.accountId);
      this.emit('reset');
    },

    subscribe: function (evt, fn) {
      (listeners[evt] = listeners[evt] || []).push(fn);
      return function () { listeners[evt] = (listeners[evt] || []).filter(function (f) { return f !== fn; }); };
    },

    emit: function (evt, payload) {
      (listeners[evt] || []).slice().forEach(function (fn) { fn(payload); });
    }
  };

  N.store = store;
})(window.Nexus);
