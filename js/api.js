/* Nexus — ЕДИНСТВЕННАЯ точка доступа к данным.
   Сейчас работает поверх локального store (localStorage). Каждая функция возвращает Promise,
   поэтому бэкендер заменяет тело функции на fetch() к реальному API, не трогая UI.
   Изменения рассылаются событием store 'change' { scope, id } — в бою это будет WebSocket/SSE. */
(function (N) {
  'use strict';
  var S = function () { return N.store.state; };
  var me = function () { return N.store.accountId; };
  var ok = function (v) { return Promise.resolve(v === undefined ? undefined : N.clone(v)); };
  var commit = function (scope, id) { N.store.save(); N.store.emit('change', { scope: scope, id: id }); };
  var findD = function (id) { return S().dialogs.find(function (d) { return d.id === id; }); };
  var findM = function (d, mid) { return d ? d.messages.find(function (m) { return m.id === mid; }) : null; };
  var nowIso = function () { return new Date().toISOString(); };

  function allStaff() { return N.data.staff.college.concat(N.data.staff.academy); }
  function staffName(id) { var s = allStaff().find(function (x) { return x.id === id; }); return s ? s.name : 'Сотрудник'; }

  /* ---------- производные поля ---------- */
  function lastMsg(d) {
    for (var i = d.messages.length - 1; i >= 0; i--) {
      var m = d.messages[i];
      if (m.status === 'scheduled' || m.type === 'note') continue;
      // системные капсулы попадают в превью только для закрытия/открытия диалога
      if (m.type === 'system' && m.event !== 'closed' && m.event !== 'reopened') continue;
      return m;
    }
    return null;
  }
  function lastAt(d) {
    var lm = lastMsg(d);
    if (lm) return lm.at;
    var vis = d.messages.filter(function (m) { return m.status !== 'scheduled'; });
    return vis.length ? vis[vis.length - 1].at : d.firstContactAt;
  }
  function timerOverdue(d) { return !!(d.replyTimer && new Date(d.replyTimer.dueAt).getTime() <= Date.now()); }
  function withDerived(d) {
    var c = N.clone(d);
    c.last = N.clone(lastMsg(d));
    c.lastAt = lastAt(d);
    c.timerOverdue = timerOverdue(d);
    c.hasScheduled = d.messages.some(function (m) { return m.status === 'scheduled'; });
    return c;
  }

  /* ---------- поиск ---------- */
  function phoneMatch(phone, q) {
    if (/[a-zа-яё]/i.test(q)) return false;
    var qd = q.replace(/\D/g, '');
    if (qd.length < 3) return false;
    var full = String(phone).replace(/\D/g, ''), ten = full.slice(-10);
    if (full.indexOf(qd) !== -1 || ten.indexOf(qd) !== -1) return true;
    // 8701… / +7 701… → отбрасываем код страны
    return qd.length >= 4 && (qd[0] === '7' || qd[0] === '8') && ten.indexOf(qd.slice(1)) !== -1;
  }
  function textOf(m) { return (m.type === 'text' || m.type === 'note' || m.type === 'image') ? (m.text || '') : (m.attachment && m.attachment.name) || ''; }
  function contactMatch(d, ql) {
    return d.name.toLowerCase().indexOf(ql) !== -1 || (d.childName && d.childName.toLowerCase().indexOf(ql) !== -1) ||
      (d.group && d.group.toLowerCase() === ql) || phoneMatch(d.phone, ql);
  }
  function dialogMatch(d, q) {
    var ql = String(q || '').trim().toLowerCase();
    if (!ql) return true;
    if (contactMatch(d, ql)) return true;
    return d.messages.some(function (m) { return m.status !== 'scheduled' && textOf(m).toLowerCase().indexOf(ql) !== -1; });
  }
  function snippet(text, ql) {
    var i = text.toLowerCase().indexOf(ql);
    var start = Math.max(0, i - 28), end = Math.min(text.length, i + ql.length + 60);
    return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
  }

  function passFilters(d, f) {
    if (!f) return true;
    if (f.roles && f.roles.length && f.roles.indexOf(d.role) === -1) return false;
    if (f.tracks && f.tracks.length && f.tracks.indexOf(d.track) === -1) return false;
    if (f.courses && f.courses.length && f.courses.indexOf(d.course) === -1) return false;
    if (f.sources && f.sources.length && f.sources.indexOf(d.leadSource) === -1) return false;
    if (f.statuses && f.statuses.length && f.statuses.indexOf(d.status) === -1) return false;
    return true;
  }
  function isAwaiting(d) { return d.status === 'open' && (d.awaitingReply || timerOverdue(d)); }

  function reopenWithCapsule(d) {
    if (d.status !== 'closed') return;
    d.status = 'open';
    pushMessage(d, { type: 'system', from: 'system', event: 'reopened', text: 'Диалог открыт', at: nowIso() });
  }

  function pushMessage(d, msg) {
    msg.id = msg.id || N.uid('m');
    msg.reactions = msg.reactions || [];
    msg.replyTo = msg.replyTo || null;
    d.messages.push(msg);
    return msg;
  }

  /** Имитация статусов доставки от WhatsApp: sent → delivered → read. */
  function simulateDelivery(dialogId, msgIds) {
    setTimeout(function () { setStatus(dialogId, msgIds, 'delivered', 'sent'); }, 1200);
    setTimeout(function () { setStatus(dialogId, msgIds, 'read', 'delivered'); }, 4000);
  }
  function setStatus(dialogId, msgIds, status, from) {
    var d = findD(dialogId); if (!d) return;
    var changed = false;
    msgIds.forEach(function (id) { var m = findM(d, id); if (m && m.status === from) { m.status = status; changed = true; } });
    if (changed) commit('dialog', dialogId);
  }

  function buildOutgoing(payload, extra) {
    var out = [];
    (payload.attachments || []).forEach(function (a) {
      var type = a.kind === 'image' ? 'image' : a.kind === 'video' ? 'file' : 'file';
      out.push(Object.assign({ type: type, from: 'staff', authorId: me(), text: '', at: nowIso(), attachment: { kind: a.kind === 'image' ? 'image' : 'file', name: a.name, size: a.size, src: a.src || null } }, extra));
    });
    if (payload.text && payload.text.trim()) {
      out.push(Object.assign({ type: 'text', from: 'staff', authorId: me(), text: payload.text.trim(), at: nowIso() }, extra));
    }
    if (payload.replyTo && out.length) out[0].replyTo = payload.replyTo;
    return out;
  }

  var api = {
    /* ===== Аутентификация ===== */
    // TODO backend: POST /api/auth/login { login, password } → { token, account }
    login: function (login, password) {
      var acc = N.data.accounts.find(function (a) { return a.login === String(login).trim().toLowerCase() && a.password === password; });
      return acc ? ok({ id: acc.id, name: acc.name, role: acc.role, direction: acc.direction, directions: acc.directions }) : Promise.resolve(null);
    },
    // TODO backend: GET /api/me
    getAccount: function (id) {
      var acc = N.data.accounts.find(function (a) { return a.id === id; });
      return ok(acc ? { id: acc.id, name: acc.name, role: acc.role, direction: acc.direction, directions: acc.directions, login: acc.login } : null);
    },
    // TODO backend: GET /api/demo-accounts (в бою не нужен)
    getDemoAccounts: function () {
      return ok(N.data.accounts.map(function (a) { return { id: a.id, login: a.login, password: a.password, name: a.name, role: a.role, direction: a.direction }; }));
    },

    /* ===== Справочники ===== */
    // TODO backend: GET /api/directions, /api/staff, /api/lead-sources
    getDirectory: function () {
      return ok({ directions: N.data.directions, staff: N.data.staff, leadSources: N.data.leadSources, tracks: N.data.tracks,
        courses: N.data.courses, roles: N.data.roles, filterOptions: N.data.filterOptions(),
        reactionsQuick: N.data.reactionsQuick, reactionsMore: N.data.reactionsMore });
    },

    /* ===== UI-настройки пользователя ===== */
    // TODO backend: GET/PATCH /api/me/preferences
    getUi: function () { return ok(S().ui); },
    setUi: function (patch) { Object.assign(S().ui, patch); commit('ui'); return ok(S().ui); },

    /* ===== Диалоги ===== */
    // TODO backend: GET /api/dialogs?direction=&roles=&tracks=&courses=&sources=&awaiting=&q=
    getDialogs: function (opts) {
      opts = opts || {};
      var list = S().dialogs.filter(function (d) {
        return d.direction === opts.direction && passFilters(d, opts.filters) && (!opts.onlyAwaiting || isAwaiting(d)) && dialogMatch(d, opts.query);
      }).map(withDerived);
      list.sort(function (a, b) {
        var ga = a.pinned ? 0 : 1, gb = b.pinned ? 0 : 1; // закрытые не выделяются — просто опускаются по времени
        if (ga !== gb) return ga - gb;
        return new Date(b.lastAt) - new Date(a.lastAt);
      });
      return Promise.resolve(list);
    },
    // TODO backend: GET /api/dialogs/:id
    getDialog: function (id) { var d = findD(id); return Promise.resolve(d ? withDerived(d) : null); },
    // TODO backend: GET /api/dialogs/stats?direction=
    getStats: function (direction) {
      var ds = S().dialogs.filter(function (d) { return d.direction === direction; });
      return ok({
        awaiting: ds.filter(isAwaiting).length,
        overdue: ds.filter(function (d) { return d.status === 'open' && timerOverdue(d); }).length,
        unread: ds.reduce(function (s, d) { return s + (d.unread || 0); }, 0)
      });
    },
    // TODO backend: POST /api/dialogs/:id/read
    markRead: function (id) { var d = findD(id); if (d && d.unread) { d.unread = 0; commit('dialog', id); } return ok(true); },
    // TODO backend: POST /api/dialogs/:id/unread
    markUnread: function (id) { var d = findD(id); if (d) { d.unread = Math.max(1, d.unread || 0); commit('dialog', id); } return ok(true); },
    // TODO backend: PATCH /api/dialogs/:id/draft (или хранить локально)
    saveDraft: function (id, text) { var d = findD(id); if (d && d.draft !== text) { d.draft = text; N.store.save(); } return ok(true); },

    // TODO backend: POST /api/dialogs/:id/messages { text, attachments[], replyTo }
    sendMessage: function (id, payload) {
      var d = findD(id); if (!d) return Promise.reject(new Error('not found'));
      reopenWithCapsule(d); // ДОПУЩЕНИЕ: ответ куратора автоматически открывает закрытый диалог
      var msgs = buildOutgoing(payload, { status: 'sent' }).map(function (m) { return pushMessage(d, m); });
      d.unread = 0; d.awaitingReply = false; d.replyTimer = null; d.draft = '';
      commit('dialog', id);
      simulateDelivery(id, msgs.map(function (m) { return m.id; }));
      return ok(msgs);
    },
    // TODO backend: POST /api/dialogs/:id/messages { …, scheduledAt }
    scheduleMessage: function (id, payload, at) {
      var d = findD(id); if (!d) return Promise.reject(new Error('not found'));
      var msgs = buildOutgoing(payload, { status: 'scheduled', scheduledAt: new Date(at).toISOString() }).map(function (m) { return pushMessage(d, m); });
      d.draft = '';
      commit('dialog', id);
      return ok(msgs);
    },
    // TODO backend: PATCH /api/dialogs/:id/messages/:msgId { scheduledAt }
    rescheduleMessage: function (id, msgId, at) {
      var m = findM(findD(id), msgId);
      if (m && m.status === 'scheduled') { m.scheduledAt = new Date(at).toISOString(); commit('dialog', id); }
      return ok(m);
    },
    // TODO backend: DELETE /api/dialogs/:id/messages/:msgId (только запланированные)
    cancelScheduled: function (id, msgId) {
      var d = findD(id); if (!d) return ok(false);
      var i = d.messages.findIndex(function (m) { return m.id === msgId && m.status === 'scheduled'; });
      var removed = i !== -1 ? d.messages.splice(i, 1)[0] : null;
      if (removed) commit('dialog', id);
      return ok(removed);
    },
    /* ===== Заметки чата (закреп как в Telegram, видны только сотрудникам) ===== */
    // ДОПУЩЕНИЕ: старые «комментарии для кураторов» в ленте заменены заметками чата — одна функция вместо двух.
    // TODO backend: POST /api/dialogs/:id/notes { text, quoteMessageId }
    addNote: function (id, text, quoteMessageId) {
      var d = findD(id); if (!d || !String(text || '').trim()) return ok(null);
      d.notes = d.notes || [];
      var note = { id: N.uid('note'), authorId: me(), text: String(text).trim(), quoteMessageId: quoteMessageId || null, at: nowIso() };
      d.notes.push(note);
      // в ленту — только маленькая капсула; клик по ней показывает заметку в закрепе
      pushMessage(d, { type: 'system', from: 'system', event: 'note', noteId: note.id, authorId: me(), text: 'Новая заметка · ' + N.firstName(staffName(me())), at: nowIso() });
      commit('dialog', id);
      return ok(note);
    },
    // TODO backend: PATCH /api/dialogs/:id/notes/:noteId { text }
    updateNote: function (id, noteId, text) {
      var d = findD(id), n = d && (d.notes || []).find(function (x) { return x.id === noteId; });
      if (n && String(text || '').trim()) { n.text = String(text).trim(); commit('dialog', id); }
      return ok(n);
    },
    // TODO backend: DELETE /api/dialogs/:id/notes/:noteId
    removeNote: function (id, noteId) {
      var d = findD(id); if (!d) return ok({ note: null });
      var i = (d.notes || []).findIndex(function (x) { return x.id === noteId; });
      var note = i !== -1 ? d.notes.splice(i, 1)[0] : null;
      if (note) commit('dialog', id);
      return ok({ note: note, index: i });
    },
    // TODO backend: POST /api/dialogs/:id/notes/:noteId/restore
    restoreNote: function (id, note, index) {
      var d = findD(id); if (!d || !note || d.notes.some(function (x) { return x.id === note.id; })) return ok(false);
      d.notes.splice(Math.max(0, Math.min(index, d.notes.length)), 0, N.clone(note));
      commit('dialog', id);
      return ok(true);
    },
    // TODO backend: POST /api/dialogs/:id/notes { quoteMessageId }
    saveMessageToNotes: function (id, msgId) {
      var d = findD(id), m = findM(d, msgId); if (!m) return ok(null);
      if ((d.notes || []).some(function (n) { return n.quoteMessageId === msgId; })) return ok({ exists: true });
      var text = textOf(m) || (m.type === 'voice' ? 'Голосовое сообщение' : m.type === 'sticker' ? 'Стикер' : m.type === 'image' ? 'Фото' : '');
      return api.addNote(id, text, msgId);
    },

    // TODO backend: PATCH /api/dialogs/:id { ownerId }
    setOwner: function (id, staffId) {
      var d = findD(id); if (!d || d.ownerId === staffId) return ok(false);
      var prev = d.ownerId ? staffName(d.ownerId) : 'не назначен';
      d.ownerId = staffId;
      pushMessage(d, { type: 'system', from: 'system', text: 'Ответственный изменён: ' + prev + ' → ' + staffName(staffId), at: nowIso() });
      commit('dialog', id);
      return ok(true);
    },
    // TODO backend: POST /api/dialogs/:id/close — возвращает данные для «Отменить»
    closeDialog: function (id) {
      var d = findD(id); if (!d || d.status === 'closed') return ok(null);
      var undo = { replyTimer: d.replyTimer, awaitingReply: d.awaitingReply, unread: d.unread };
      d.status = 'closed'; d.replyTimer = null; d.awaitingReply = false; d.unread = 0;
      var m = pushMessage(d, { type: 'system', from: 'system', event: 'closed', text: 'Диалог закрыт', at: nowIso() });
      undo.msgId = m.id;
      commit('dialog', id);
      return ok(undo);
    },
    // TODO backend: DELETE /api/dialogs/:id/close (отмена в течение 5 с)
    undoClose: function (id, undo) {
      var d = findD(id); if (!d || d.status !== 'closed' || !undo) return ok(false);
      d.status = 'open';
      d.messages = d.messages.filter(function (m) { return m.id !== undo.msgId; });
      d.replyTimer = undo.replyTimer; d.awaitingReply = undo.awaitingReply; d.unread = undo.unread;
      commit('dialog', id);
      return ok(true);
    },
    // TODO backend: POST /api/dialogs/:id/reopen
    reopenDialog: function (id) {
      var d = findD(id); if (!d) return ok(false);
      reopenWithCapsule(d);
      commit('dialog', id);
      return ok(true);
    },
    // TODO backend: POST /api/dialogs/:id/pin | DELETE /api/dialogs/:id/pin
    togglePin: function (id) {
      var d = findD(id); if (!d) return ok({ ok: false });
      if (!d.pinned) {
        var cnt = S().dialogs.filter(function (x) { return x.direction === d.direction && x.pinned; }).length;
        if (cnt >= 5) return ok({ ok: false, reason: 'limit' });
      }
      d.pinned = !d.pinned;
      commit('dialog', id);
      return ok({ ok: true, pinned: d.pinned });
    },
    // TODO backend: PUT /api/dialogs/:id/messages/:msgId/reaction { emoji } (WhatsApp: одна реакция на пользователя)
    setReaction: function (id, msgId, emoji) {
      var m = findM(findD(id), msgId); if (!m) return ok(null);
      var mine = m.reactions.find(function (r) { return r.by === me(); });
      if (mine && mine.emoji === emoji) m.reactions = m.reactions.filter(function (r) { return r !== mine; });
      else if (mine) mine.emoji = emoji;
      else m.reactions.push({ emoji: emoji, by: me() });
      commit('dialog', id);
      return ok(m.reactions);
    },
    // TODO backend: PUT /api/dialogs/:id/reply-timer { dueAt } | DELETE
    setTimer: function (id, dueAt) {
      var d = findD(id); if (!d) return ok(null);
      d.replyTimer = dueAt ? { dueAt: new Date(dueAt).toISOString(), fired: false } : null;
      commit('dialog', id);
      return ok(d.replyTimer);
    },
    // TODO backend: PATCH /api/contacts/:id { role, track, course, group, childName }
    updateContact: function (id, patch) {
      var d = findD(id); if (!d) return ok(null);
      ['role', 'track', 'course', 'group', 'childName'].forEach(function (k) { if (k in patch) d[k] = patch[k]; });
      if (d.role !== 'parent') d.childName = null;
      commit('dialog', id);
      return ok(withDerived(d));
    },

    /* ===== Поиск ===== */
    // TODO backend: GET /api/search?q=&direction=
    search: function (q, direction) {
      var ql = String(q || '').trim().toLowerCase();
      var res = { contacts: [], messages: [], filters: [] };
      if (!ql) return ok(res);
      var ds = S().dialogs.filter(function (d) { return d.direction === direction; });
      ds.forEach(function (d) { if (contactMatch(d, ql)) res.contacts.push({ id: d.id, name: d.name, phone: d.phone, role: d.role, childName: d.childName, course: d.course, track: d.track }); });
      ds.forEach(function (d) {
        d.messages.forEach(function (m) {
          if (m.status === 'scheduled' || m.type === 'system') return;
          var t = textOf(m);
          if (t && t.toLowerCase().indexOf(ql) !== -1) res.messages.push({ dialogId: d.id, msgId: m.id, name: d.name, snippet: snippet(t, ql), at: m.at, note: m.type === 'note' });
        });
      });
      res.messages.sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
      if (ql.length >= 2) {
        res.filters = N.data.filterOptions().filter(function (o) {
          return o.label.toLowerCase().indexOf(ql) !== -1 || o.aliases.some(function (a) { return a.indexOf(ql) !== -1; });
        }).map(function (o) { return { kind: o.kind, value: o.value, label: o.label }; });
      }
      res.contacts = res.contacts.slice(0, 5);
      res.messages = res.messages.slice(0, 6);
      res.filters = res.filters.slice(0, 5);
      return ok(res);
    },
    getRecentSearches: function () { return ok(S().ui.recent || []); },
    addRecentSearch: function (q) {
      q = String(q || '').trim(); if (!q) return ok(S().ui.recent);
      var r = (S().ui.recent || []).filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); });
      r.unshift(q); S().ui.recent = r.slice(0, 5); N.store.save();
      return ok(S().ui.recent);
    },

    /* ===== Быстрые ответы (по направлению) ===== */
    // TODO backend: GET /api/quick-replies?direction=
    listQuickReplies: function (direction) { return ok(S().quickReplies[direction] || []); },
    // TODO backend: POST /api/quick-replies { direction, text }
    addQuickReply: function (direction, text) {
      var item = { id: N.uid('qr'), text: text.trim() };
      (S().quickReplies[direction] = S().quickReplies[direction] || []).push(item);
      commit('quickReplies'); return ok(item);
    },
    // TODO backend: PATCH /api/quick-replies/:id { text }
    updateQuickReply: function (direction, id, text) {
      var it = (S().quickReplies[direction] || []).find(function (x) { return x.id === id; });
      if (it) { it.text = text.trim(); commit('quickReplies'); }
      return ok(it);
    },
    // TODO backend: DELETE /api/quick-replies/:id
    removeQuickReply: function (direction, id) {
      S().quickReplies[direction] = (S().quickReplies[direction] || []).filter(function (x) { return x.id !== id; });
      commit('quickReplies'); return ok(true);
    },

    /* ===== Серверные события (в макете — имитация) ===== */
    // В бою: входящее сообщение приходит по WebSocket. Здесь вызывается из demo.js.
    // ДОПУЩЕНИЕ: входящее в закрытый диалог открывает его снова («клиент сможет написать снова»).
    receiveIncoming: function (id, text) {
      var d = findD(id); if (!d) return ok(null);
      reopenWithCapsule(d);
      var m = pushMessage(d, { type: 'text', from: 'client', text: text, at: nowIso() });
      d.unread = (d.unread || 0) + 1; d.awaitingReply = true;
      commit('dialog', id);
      return ok({ message: m, dialog: withDerived(d) });
    },
    // В бою: отправку по расписанию и таймеры выполняет сервер и присылает события.
    processDue: function () {
      var now = Date.now(), events = [], dirty = [];
      S().dialogs.forEach(function (d) {
        var sentIds = [];
        d.messages.forEach(function (m) {
          if (m.status === 'scheduled' && new Date(m.scheduledAt).getTime() <= now) {
            m.status = 'sent'; m.at = nowIso(); delete m.scheduledAt; sentIds.push(m.id);
          }
        });
        if (sentIds.length) {
          // отправленные «уезжают» в конец ленты по времени
          d.messages.sort(function (a, b) { return (a.status === 'scheduled') - (b.status === 'scheduled') || new Date(a.at) - new Date(b.at); });
          d.awaitingReply = false; d.replyTimer = null;
          events.push({ type: 'scheduledSent', dialogId: d.id, name: d.name, count: sentIds.length });
          simulateDelivery(d.id, sentIds);
          dirty.push(d.id);
        }
        if (d.replyTimer && !d.replyTimer.fired && new Date(d.replyTimer.dueAt).getTime() <= now) {
          d.replyTimer.fired = true;
          events.push({ type: 'timerFired', dialogId: d.id, name: d.name, direction: d.direction });
          dirty.push(d.id);
        }
      });
      if (dirty.length) { N.store.save(); dirty.forEach(function (id) { N.store.emit('change', { scope: 'dialog', id: id }); }); }
      return ok(events);
    },

    /* ===== Служебное ===== */
    resetDemo: function () { N.store.reset(); return ok(true); },
    staffName: staffName // синхронный хелпер для справочника сотрудников
  };

  N.api = api;
})(window.Nexus);
