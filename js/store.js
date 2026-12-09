/* Nexus — состояние + localStorage + простейший pub/sub.
   Состояние хранится под ключом nexus:v1:<accountId>. При смене VERSION — сброс к сидам.
   UI не обращается к store напрямую: только через Nexus.api. */
(function (N) {
  'use strict';
  var VERSION = 3; // 2: заметки в диалоге; 3: каналы, группы, рассылки, стикеры, интеграции
  var PREFIX = 'nexus:v1:';
  var listeners = {};

  function emptyFilters() { return { roles: [], tracks: [], courses: [], sources: [], statuses: [], channels: [] }; }

  /** Разовые дополнения демо-данных к уже сохранённому состоянию (без сброса VERSION — не теряем данные пользователя). */
  function applyPatches(s) {
    s.patches = s.patches || [];
    (N.data.patches || []).forEach(function (p) {
      if (s.patches.indexOf(p.id) !== -1) return;
      try { p.apply(s); } catch (e) { /* демо-патч не должен ломать загрузку */ }
      s.patches.push(p.id);
    });
  }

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
      applyPatches(s);
      this.state = s;
      this.save();
      return s;
    },

    seed: function () {
      var acc = N.data.accounts.find(function (a) { return a.id === store.accountId; }) || N.data.accounts[0];
      var live = !!acc.wa; // вход по номеру WhatsApp: чистый аккаунт без демо-данных, старые чаты не переносятся
      var dialogs = live ? [] : N.data.buildDialogs();
      var qr = {};
      Object.keys(N.data.quickReplies).forEach(function (dir) {
        qr[dir] = N.data.quickReplies[dir].map(function (t, i) { return { id: 'qr_' + dir + '_' + i, text: t }; });
      });
      return {
        version: VERSION,
        dialogs: dialogs,
        groups: live ? [] : N.data.buildGroups(),
        broadcasts: [],
        broadcastDrafts: [],
        broadcastTemplates: [],
        stickers: { mine: [], favorites: ['st_ok', 'st_thanks'], recent: [] },
        integrations: {
          whatsapp: live ? { enabled: true, mode: 'live', number: '+' + acc.wa.phone, businessName: acc.name, media: true }
            : { enabled: true, mode: 'simulation', number: '+77005550101', businessName: 'STEP Колледж и Академия', media: true },
          telegram: { enabled: !live, bot: 'step_nexus_bot', tokenTail: 'a9F2', media: true },
          autoTranscribe: false
        },
        quickReplies: qr,
        ui: { direction: acc.direction, filters: emptyFilters(), onlyAwaiting: false, recent: [], demoIncoming: !live, listTab: 'all', defaultChannel: 'auto' }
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
