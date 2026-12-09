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

  function allStaff() { return Object.keys(N.data.staff).reduce(function (a, k) { return a.concat(N.data.staff[k]); }, []); }
  function staffName(id) { var s = allStaff().find(function (x) { return x.id === id; }); return s ? s.name : 'Сотрудник'; }

  /* ---------- статусы сотрудников и автопередача ----------
     online — в сети; dnd — «Не беспокоить» (без всплывающих уведомлений, автоматически не назначается);
     offline — смена закончена (не назначается, его ожидающие диалоги передаются сразу).
     В бою статусы хранит сервер и рассылает событиями; автопередачу делает сервер по таймеру. */
  var AUTO_PASS_MS = 30 * 60 * 1000;
  var DEMO_STATUS = { s_c2: 'online', s_c3: 'dnd', s_c4: 'offline', s_a2: 'online', s_a3: 'offline', s_a4: 'dnd', s_s2: 'online', s_s3: 'offline' };
  function statuses() {
    var s = S();
    if (!s.staffStatus) {
      s.staffStatus = {};
      Object.keys(DEMO_STATUS).forEach(function (id) { s.staffStatus[id] = { status: DEMO_STATUS[id], since: nowIso() }; });
    }
    if (!s.autoSince) s.autoSince = nowIso(); // правило 30 минут — для входящих после включения функции
    return s.staffStatus;
  }
  function statusOf(id) { var x = statuses()[id]; return x ? x.status : 'online'; }
  function staffOf(direction) { return N.data.staff[direction] || []; }
  function openLoad(id) { return S().dialogs.filter(function (d) { return !d.deleted && d.kind !== 'group' && d.status === 'open' && d.ownerId === id && isAwaiting(d); }).length; }
  /** Свободный сотрудник направления: в сети, с наименьшим числом ожидающих диалогов. */
  function pickAvailable(direction, exceptId) {
    var c = staffOf(direction).filter(function (x) { return x.id !== exceptId && statusOf(x.id) === 'online'; });
    c.sort(function (a, b) { return openLoad(a.id) - openLoad(b.id); });
    return c[0] || null;
  }
  /** Кого сотрудник обслуживает сейчас: открытые диалоги, где он ответственный и была активность за последние 3 часа. */
  function serving(id) {
    var since = Date.now() - 3 * 3600e3;
    var ds = S().dialogs.filter(function (d) { return !d.deleted && d.kind !== 'group' && d.status === 'open' && d.ownerId === id && new Date(lastAt(d)).getTime() >= since; })
      .sort(function (a, b) { return new Date(lastAt(b)) - new Date(lastAt(a)); });
    return { count: ds.length, first: ds[0] ? { id: ds[0].id, name: ds[0].name } : null };
  }
  function autoPass(now, events, dirty) {
    var since = new Date(statuses() && S().autoSince).getTime();
    S().dialogs.forEach(function (d) {
      if (d.deleted || d.kind === 'group' || d.status !== 'open' || !d.ownerId || !d.awaitingReply) return;
      var last = null;
      for (var i = d.messages.length - 1; i >= 0; i--) {
        var m = d.messages[i];
        if (m.status === 'scheduled' || m.type === 'system' || m.type === 'note') continue;
        if (m.from === 'client') { last = m; break; }
        if (m.from === 'staff') break;
      }
      if (!last || d.autoChecked === last.id) return;
      var at = new Date(last.at).getTime(); if (at < since) return;
      var st = statusOf(d.ownerId), wait = st === 'offline' ? 0 : AUTO_PASS_MS;
      if (now - at < wait) return;
      d.autoChecked = last.id;
      var to = pickAvailable(d.direction, d.ownerId);
      if (!to) return;
      var from = d.ownerId, why = st === 'offline' ? 'закончил(а) смену' : 'не ответил(а) 30 мин';
      d.ownerId = to.id;
      pushMessage(d, { type: 'system', from: 'system', event: 'owner', ownerTo: to.id, auto: true, text: 'Диалог передан автоматически: ' + staffName(from) + ' ' + why + ' → ' + to.name, at: nowIso() });
      events.push({ type: 'autoPassed', dialogId: d.id, name: d.name, from: from, to: to.id, why: why });
      dirty.push(d.id);
    });
  }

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
    if (d.kind === 'group') { var g = S().groups.find(function (x) { return x.id === d.groupId; }); c.membersCount = g ? g.memberIds.length : 0; c.groupKind = g ? g.kind : ''; }
    if (c.last && c.last.senderId) c.last.senderName = (findD(c.last.senderId) || {}).name || '';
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
  function contactText(c) {
    if (!c) return '';
    return [c.name, c.phone ? N.fmtPhone(c.phone) : '', c.telegram ? '@' + String(c.telegram).replace(/^@/, '') : '', c.email || '', c.roleLabel || ''].filter(Boolean).join(' · ');
  }
  function textOf(m) {
    if (m.type === 'voice' || m.type === 'video_note') return m.transcript || '';
    if (m.type === 'contact') return contactText(m.contact);
    return (m.type === 'text' || m.type === 'note' || m.type === 'image') ? (m.text || '') : (m.attachment && m.attachment.name) || '';
  }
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
    if (f.channels && f.channels.length && f.channels.indexOf(d.channel) === -1) return false;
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

  /** Доставка исходящих. Если подключён настоящий WhatsApp (N.waBridge), сообщения в WhatsApp-диалоги уходят через
      сервер и статусы приходят оттуда; остальные — имитация статусов: sent → delivered → read. */
  function simulateDelivery(dialogId, msgIds) {
    if (api.outgoingHook) {
      var taken = api.outgoingHook(dialogId, msgIds) || [];
      msgIds = msgIds.filter(function (id) { return taken.indexOf(id) === -1; });
      if (!msgIds.length) return;
    }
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
    if (payload.sticker) out.push(Object.assign({ type: 'sticker', from: 'staff', authorId: me(), text: '', at: nowIso(), attachment: { kind: 'sticker', src: payload.sticker.src, stickerId: payload.sticker.id || null } }, extra));
    if (payload.voice) out.push(Object.assign({ type: 'voice', from: 'staff', authorId: me(), text: '', at: nowIso(), transcript: null,
      attachment: { kind: 'voice', duration: payload.voice.duration, media: payload.voice.media || null, waveform: payload.voice.waveform || N.data.wave(payload.voice.duration), transcriptText: payload.voice.transcriptText || null } }, extra));
    if (payload.videoNote) out.push(Object.assign({ type: 'video_note', from: 'staff', authorId: me(), text: '', at: nowIso(), transcript: null,
      attachment: { kind: 'video_note', duration: payload.videoNote.duration, media: payload.videoNote.media || null, poster: payload.videoNote.poster || null, transcriptText: payload.videoNote.transcriptText || null } }, extra));
    (payload.attachments || []).forEach(function (a) {
      var type = a.kind === 'image' ? 'image' : a.kind === 'video' ? 'video' : 'file';
      out.push(Object.assign({ type: type, from: 'staff', authorId: me(), text: '', at: nowIso(),
        attachment: { kind: type, name: a.name, size: a.size, src: a.src || null, media: a.media || null, mime: a.mime || null, poster: a.poster || null, duration: a.duration || null } }, extra));
    });
    var contactsList = Array.isArray(payload.contacts) ? payload.contacts : (payload.contact ? [payload.contact] : []);
    contactsList.forEach(function (c) {
      if (!c || !String(c.name || '').trim()) return;
      var digits = String(c.phone || '').replace(/\D/g, '');
      if (digits.length === 11 && digits[0] === '8') digits = '7' + digits.slice(1);
      else if (digits.length === 10 && digits[0] === '7') digits = '7' + digits;
      out.push(Object.assign({
        type: 'contact', from: 'staff', authorId: me(), text: '', at: nowIso(),
        contact: {
          id: c.id || null, kind: c.kind || 'contact',
          name: String(c.name).trim(),
          phone: digits ? '+' + digits : '',
          telegram: c.telegram ? String(c.telegram).trim().replace(/^@/, '') : '',
          email: c.email ? String(c.email).trim() : '',
          role: c.role || '', roleLabel: c.roleLabel || '',
          group: c.group || '', channel: c.channel || 'whatsapp',
          direction: c.direction || ''
        }
      }, extra));
    });
    if (payload.text && payload.text.trim()) {
      out.push(Object.assign({ type: 'text', from: 'staff', authorId: me(), text: payload.text.trim().slice(0, 8000), at: nowIso() }, extra));
    }
    if (payload.replyTo && out.length) out[0].replyTo = payload.replyTo;
    out.forEach(function (m) { if (payload.forwarded) m.forwarded = true; if (payload.broadcastId) m.broadcastId = payload.broadcastId; });
    return out;
  }



  /* ---------- приглашения ---------- */
  function inviteCode() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', out = '';
    var buf = new Uint32Array(12);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(buf); else for (var i = 0; i < 12; i++) buf[i] = Math.floor(Math.random() * 4e9);
    for (var j = 0; j < 12; j++) out += abc[buf[j] % abc.length];
    return out;
  }
  function inviteUrl(inv) {
    var base = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
    return base + 'join.html?a=' + encodeURIComponent(N.store.accountId) + '&i=' + inv.code;
  }
  function inviteState(inv) {
    if (inv.revoked) return 'revoked';
    if (inv.expiresAt && new Date(inv.expiresAt).getTime() <= Date.now()) return 'expired';
    if (inv.maxUses && inv.uses >= inv.maxUses) return 'exhausted';
    return 'active';
  }
  function inviteView(inv) { var v = N.clone(inv); v.url = inviteUrl(inv); v.state = inviteState(inv); return v; }
  function findInvite(code) {
    var res = null;
    S().groups.some(function (g) { var inv = (g.invites || []).find(function (x) { return x.code === code; }); if (inv) res = { g: g, inv: inv }; return !!inv; });
    return res;
  }
  /** Добавить участника по ссылке: найти контакт по телефону или создать, добавить в группу, отметить в чатах. */
  function addMember(g, d, data, digits) {
    if (!d) {
      d = {
        id: N.uid('c'), kind: 'contact', direction: g.direction, name: String(data.name).trim(), phone: '+' + digits,
        channel: g.channel === 'nexus' ? 'whatsapp' : g.channel, telegram: null, email: '', birthDate: null,
        role: data.role || 'student', childName: data.role === 'parent' ? (data.childName || null) : null,
        track: N.data.tracks[0], course: 1, group: '', leadSource: 'Ссылка-приглашение', firstContactAt: nowIso(), firstAcceptedBy: g.createdBy || me(),
        ownerId: g.createdBy || me(), status: 'open', pinned: false, unread: 0, awaitingReply: false, replyTimer: null, draft: '', notes: [], messages: [],
        consent: { pd: true, mailing: !!data.consentMailing, at: nowIso() }
      };
      pushMessage(d, { type: 'system', from: 'system', text: 'Контакт создан по ссылке-приглашению в группу «' + g.name + '»', at: nowIso() });
      S().dialogs.push(d);
    } else {
      pushMessage(d, { type: 'system', from: 'system', text: 'Вступил(а) в группу «' + g.name + '» по ссылке', at: nowIso() });
    }
    if (g.memberIds.indexOf(d.id) === -1) g.memberIds.push(d.id);
    var chat = g.chatDialogId && findD(g.chatDialogId);
    if (chat) {
      pushMessage(chat, { type: 'system', from: 'system', text: 'Новый участник по ссылке: ' + d.name, at: nowIso() });
      chat.updatedAt = nowIso();
    }
    N.store.save();
    N.store.emit('change', { scope: 'groups', id: g.id });
    N.store.emit('change', { scope: 'dialog', id: d.id });
    if (chat) N.store.emit('change', { scope: 'dialog', id: chat.id });
    return d;
  }

  /* ---------- группы, рассылки ---------- */
  function findG(id) { return S().groups.find(function (g) { return g.id === id; }); }

  function createGroupChat(g) {
    var news = g.kind === 'news', n = g.memberIds.length;
    var d = {
      id: N.uid('g'), kind: 'group', groupId: g.id, direction: g.direction, name: (news ? 'Канал: ' : 'Группа: ') + g.name.replace(/^(Группа|Канал):\s*/i, ''), phone: '',
      channel: g.channel || 'whatsapp', role: 'group', track: '', course: '', group: '', leadSource: '—', firstContactAt: nowIso(), firstAcceptedBy: me(),
      ownerId: me(), status: 'open', pinned: false, unread: 0, awaitingReply: false, replyTimer: null, draft: '', notes: [], messages: [],
      consent: { pd: true, mailing: true, at: nowIso() }
    };
    var where = (news ? 'Канал создан в ' : 'Группа создана в ') + N.channels.title(d.channel);
    pushMessage(d, { type: 'system', from: 'system', at: nowIso(), text: n
      ? where + ' · ' + n + ' ' + N.plural(n, 'участник', 'участника', 'участников')
      : where + ' · пока без участников. Подготовьте ' + (news ? 'первые посты' : 'чат') + ', а потом добавьте людей или отправьте ссылку-приглашение' });
    S().dialogs.push(d);
    g.chatDialogId = d.id;
    return d;
  }

  /** Подстановка переменных шаблона: {имя} {ученик} {группа} {дата} {куратор}. */
  function personalize(text, d) {
    var parts = String(d.name || '').trim().split(/\s+/);
    var first = d.kind === 'group' ? '' : (parts.length >= 2 ? parts[1] : parts[0]);
    var tomorrow = new Date(Date.now() + 86400000);
    return String(text || '')
      .replace(/\{имя\}/g, first || 'здравствуйте')
      .replace(/\{ученик\}/g, d.childName || (d.role === 'student' ? first : ''))
      .replace(/\{группа\}/g, d.group || '')
      .replace(/\{дата\}/g, N.pad(tomorrow.getDate()) + '.' + N.pad(tomorrow.getMonth() + 1))
      .replace(/\{куратор\}/g, staffName(me()));
  }

  /** Отправка рассылки с паузой между получателями (в макете — 250 мс, в бою — 1–3 с). */
  function runBroadcast(b) {
    b.status = 'sending';
    var queue = b.recipientIds.filter(function (id) { return b.sentIds.indexOf(id) === -1; });
    function next() {
      var id = queue.shift();
      if (!id) { b.status = 'done'; b.finishedAt = nowIso(); commit('broadcasts', b.id); return; }
      var d = findD(id);
      if (d && !d.deleted) {
        var via = b.channel === 'auto' ? d.channel : b.channel;
        var msgs = buildOutgoing({ text: personalize(b.text, d), attachments: b.attachments, broadcastId: b.id }, { status: 'sent', via: via })
          .map(function (m) { return pushMessage(d, m); });
        d.awaitingReply = false; d.replyTimer = null;
        b.sentIds.push(id);
        commit('dialog', id);
        simulateDelivery(id, msgs.map(function (m) { return m.id; }));
      }
      commit('broadcasts', b.id);
      setTimeout(next, 250);
    }
    setTimeout(next, 200);
  }

  function broadcastWithStats(b) {
    var c = N.clone(b), st = { total: b.recipientIds.length, sent: 0, delivered: 0, read: 0, replied: 0, skipped: (b.skipped || []).length };
    b.sentIds.forEach(function (id) {
      var d = findD(id); if (!d) return;
      var ms = d.messages.filter(function (m) { return m.broadcastId === b.id; });
      if (!ms.length) return;
      st.sent++;
      var last = ms[ms.length - 1];
      if (last.status === 'delivered' || last.status === 'read') st.delivered++;
      if (last.status === 'read') st.read++;
      if (d.messages.some(function (m) { return m.from === 'client' && new Date(m.at) > new Date(last.at); })) st.replied++;
    });
    c.stats = st;
    return c;
  }

  var api = {
    /* ===== Аутентификация ===== */
    // TODO backend: POST /api/auth/login { login, password } → { token, account }
    login: function (login, password) {
      var acc = N.data.accounts.find(function (a) { return a.login && a.login === String(login).trim().toLowerCase() && a.password === password; });
      return acc ? ok({ id: acc.id, name: acc.name, role: acc.role, direction: acc.direction, directions: acc.directions }) : Promise.resolve(null);
    },
    // TODO backend: GET /api/me
    getAccount: function (id) {
      var acc = N.data.accounts.find(function (a) { return a.id === id; });
      return ok(acc ? { id: acc.id, name: acc.name, role: acc.role, direction: acc.direction, directions: acc.directions, login: acc.login, wa: acc.wa || null } : null);
    },
    // TODO backend: GET /api/demo-accounts (в бою не нужен)
    getDemoAccounts: function () {
      return ok(N.data.accounts.filter(function (a) { return a.login; }).map(function (a) { return { id: a.id, login: a.login, password: a.password, name: a.name, role: a.role, direction: a.direction }; }));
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
        if (d.deleted) return false;
        if (opts.tab === 'mine' && d.ownerId !== me()) return false;
        if (opts.tab === 'groups' && d.kind !== 'group') return false;
        if (opts.tab === 'direct' && d.kind === 'group') return false;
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
      var ds = S().dialogs.filter(function (d) { return d.direction === direction && !d.deleted; });
      return ok({
        mine: ds.filter(function (d) { return d.ownerId === me() && isAwaiting(d); }).length,
        groups: ds.filter(function (d) { return d.kind === 'group' && d.unread; }).length,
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
      var via = payload.via && payload.via !== 'auto' ? payload.via : d.channel;
      var msgs = buildOutgoing(payload, { status: 'sent', via: via }).map(function (m) { return pushMessage(d, m); });
      d.unread = 0; d.awaitingReply = false; d.replyTimer = null; d.draft = '';
      commit('dialog', id);
      simulateDelivery(id, msgs.map(function (m) { return m.id; }));
      return ok(msgs);
    },
    // TODO backend: POST /api/dialogs/:id/messages { …, scheduledAt }
    scheduleMessage: function (id, payload, at) {
      var d = findD(id); if (!d) return Promise.reject(new Error('not found'));
      var via = payload.via && payload.via !== 'auto' ? payload.via : d.channel;
      var msgs = buildOutgoing(payload, { status: 'scheduled', via: via, scheduledAt: new Date(at).toISOString() }).map(function (m) { return pushMessage(d, m); });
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
    // TODO backend: DELETE /api/dialogs/:id/messages/:msgId?scope=me|all
    deleteMessage: function (id, msgId, scope) {
      var d = findD(id); if (!d) return ok(null);
      var i = d.messages.findIndex(function (m) { return m.id === msgId && m.type !== 'system'; });
      if (i === -1) return ok(null);
      var prevAwaiting = d.awaitingReply, prevUnread = d.unread || 0;
      var removed = d.messages.splice(i, 1)[0];
      if (removed.from === 'client' && d.unread > 0) d.unread = Math.max(0, d.unread - 1);
      var last = null;
      for (var k = d.messages.length - 1; k >= 0; k--) {
        var mm = d.messages[k];
        if (mm.type === 'note' || mm.type === 'system' || mm.status === 'scheduled') continue;
        last = mm; break;
      }
      d.awaitingReply = d.status === 'open' && !!last && last.from === 'client';
      var mode = scope === 'all' ? 'all' : 'me';
      commit('dialog', id);
      return ok({ msg: N.clone(removed), index: i, awaitingReply: prevAwaiting, unread: prevUnread, scope: mode });
    },
    // TODO backend: POST /api/dialogs/:id/messages/:msgId/restore
    restoreMessage: function (id, undo) {
      var d = findD(id); if (!d || !undo || !undo.msg) return ok(false);
      if (d.messages.some(function (m) { return m.id === undo.msg.id; })) return ok(false);
      d.messages.splice(Math.max(0, Math.min(undo.index, d.messages.length)), 0, N.clone(undo.msg));
      if ('awaitingReply' in undo) d.awaitingReply = undo.awaitingReply;
      if ('unread' in undo) d.unread = undo.unread;
      commit('dialog', id);
      return ok(true);
    },
    /* ===== Заметки чата (закреп как в Telegram, видны только сотрудникам) ===== */
    // ДОПУЩЕНИЕ: старые «комментарии для кураторов» в ленте заменены заметками чата — одна функция вместо двух.
    // TODO backend: POST /api/dialogs/:id/notes { text, quoteMessageId }
    addNote: function (id, text, quoteMessageId) {
      var d = findD(id); if (!d || !String(text || '').trim()) return ok(null);
      d.notes = d.notes || [];
      var note = { id: N.uid('note'), authorId: me(), text: String(text).trim().slice(0, 8000), quoteMessageId: quoteMessageId || null, at: nowIso() };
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
      var text = textOf(m) || (m.type === 'voice' ? 'Голосовое сообщение' : m.type === 'video_note' ? 'Видеосообщение' : m.type === 'video' ? 'Видео' : m.type === 'sticker' ? 'Стикер' : m.type === 'image' ? 'Фото' : m.type === 'contact' ? 'Контакт' : '');
      return api.addNote(id, text, msgId);
    },

    // TODO backend: PATCH /api/dialogs/:id { ownerId }
    setOwner: function (id, staffId) {
      var d = findD(id); if (!d || d.ownerId === staffId) return ok(false);
      var prev = d.ownerId ? staffName(d.ownerId) : 'не назначен';
      d.ownerId = staffId;
      pushMessage(d, { type: 'system', from: 'system', event: 'owner', ownerTo: staffId, text: 'Ответственный изменён: ' + prev + ' → ' + staffName(staffId), at: nowIso() });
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
      ['role', 'track', 'course', 'group', 'childName', 'name', 'phone', 'email', 'birthDate', 'channel', 'telegram', 'leadSource', 'consent'].forEach(function (k) { if (k in patch) d[k] = patch[k]; });
      if (d.role !== 'parent') d.childName = null;
      if (patch.consent) d.consent.at = nowIso();
      commit('dialog', id);
      return ok(withDerived(d));
    },

    /* ===== Поиск ===== */
    // TODO backend: GET /api/search?q=&direction=
    search: function (q, direction) {
      var ql = String(q || '').trim().toLowerCase();
      var res = { contacts: [], messages: [], filters: [] };
      if (!ql) return ok(res);
      var ds = S().dialogs.filter(function (d) { return d.direction === direction && !d.deleted; });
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
      var m = pushMessage(d, { type: 'text', from: 'client', text: text, at: nowIso(), via: d.channel });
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
      autoPass(now, events, dirty);
      S().broadcasts.forEach(function (b) {
        if (b.status === 'scheduled' && new Date(b.scheduledAt).getTime() <= now) {
          runBroadcast(b);
          events.push({ type: 'broadcastStarted', id: b.id, title: b.title, total: b.recipientIds.length });
        }
      });
      if (dirty.length) { N.store.save(); dirty.forEach(function (id) { N.store.emit('change', { scope: 'dialog', id: id }); }); }
      return ok(events);
    },

    /* ===== Контакты и персональные данные ===== */
    // TODO backend: POST /api/contacts { name, phone, role, … } → создаёт контакт и диалог
    createContact: function (data) {
      var digits = String(data.phone || '').replace(/\D/g, '');
      if (digits.length === 11 && digits[0] === '8') digits = '7' + digits.slice(1);
      var dup = S().dialogs.find(function (x) { return !x.deleted && x.kind !== 'group' && x.phone && x.phone.replace(/\D/g, '') === digits; });
      if (dup) return ok({ error: 'duplicate', id: dup.id, name: dup.name });
      var d = {
        id: N.uid('c'), kind: 'contact', direction: data.direction, name: data.name.trim(), phone: digits ? '+' + digits : '',
        channel: data.channel || 'whatsapp', telegram: data.telegram || null, email: data.email || '', birthDate: data.birthDate || null,
        role: data.role || 'student', childName: data.role === 'parent' ? (data.childName || null) : null,
        track: data.track || N.data.tracks[0], course: Number(data.course) || 1, group: data.group || '',
        leadSource: data.leadSource || 'Звонок', firstContactAt: nowIso(), firstAcceptedBy: me(), ownerId: me(), status: 'open',
        pinned: false, unread: 0, awaitingReply: false, replyTimer: null, draft: '', notes: [], messages: [],
        consent: { pd: !!(data.consent && data.consent.pd), mailing: !!(data.consent && data.consent.mailing), at: nowIso() }
      };
      pushMessage(d, { type: 'system', from: 'system', text: 'Контакт создан · ' + N.firstName(staffName(me())), at: nowIso() });
      S().dialogs.push(d);
      (data.groupIds || []).forEach(function (gid) { var g = findG(gid); if (g && g.memberIds.indexOf(d.id) === -1) g.memberIds.push(d.id); });
      commit('dialog', d.id);
      return ok(withDerived(d));
    },
    // TODO backend: GET /api/contacts/:id/export — выгрузка всех персональных данных (право субъекта ПД)
    exportContact: function (id) {
      var d = findD(id); if (!d) return ok(null);
      return ok({
        exportedAt: nowIso(), exportedBy: staffName(me()),
        contact: { name: d.name, phone: d.phone, email: d.email, birthDate: d.birthDate, role: d.role, childName: d.childName,
          direction: d.direction, track: d.track, course: d.course, group: d.group, channel: d.channel, telegram: d.telegram,
          leadSource: d.leadSource, firstContactAt: d.firstContactAt, consent: d.consent },
        groups: S().groups.filter(function (g) { return g.memberIds.indexOf(id) !== -1; }).map(function (g) { return g.name; }),
        messages: d.messages.filter(function (m) { return m.type !== 'system'; }).map(function (m) {
          return { at: m.at, from: m.from === 'client' ? d.name : staffName(m.authorId), type: m.type, text: m.text || m.transcript || (m.type === 'contact' ? contactText(m.contact) : ''), via: m.via || d.channel };
        })
      });
    },
    // TODO backend: POST /api/contacts/:id/anonymize — обезличивание: ФИО/телефон/e-mail стираются, переписка остаётся
    anonymizeContact: function (id) {
      var d = findD(id); if (!d) return ok(false);
      var n = S().dialogs.filter(function (x) { return x.anonymized; }).length + 1;
      d.name = 'Контакт #' + String(1000 + n); d.phone = ''; d.email = ''; d.birthDate = null; d.telegram = null; d.childName = d.role === 'parent' ? 'скрыто' : null;
      d.anonymized = true; d.consent = { pd: false, mailing: false, at: nowIso() };
      pushMessage(d, { type: 'system', from: 'system', text: 'Персональные данные обезличены', at: nowIso() });
      commit('dialog', id);
      return ok(true);
    },
    // TODO backend: DELETE /api/contacts/:id
    deleteContact: function (id) {
      var d = findD(id); if (!d) return ok(false);
      d.deleted = true; d.pinned = false;
      S().groups.forEach(function (g) { g.memberIds = g.memberIds.filter(function (x) { return x !== id; }); });
      commit('dialog', id);
      return ok(true);
    },
    // TODO backend: POST /api/contacts/:id/restore
    restoreContact: function (id) { var d = findD(id); if (d) { d.deleted = false; commit('dialog', id); } return ok(true); },
    // TODO backend: GET /api/contacts?direction=
    listContacts: function (direction) {
      return ok(S().dialogs.filter(function (d) { return d.direction === direction && d.kind !== 'group' && !d.deleted; })
        .map(function (d) { return { id: d.id, name: d.name, phone: d.phone, role: d.role, childName: d.childName, group: d.group, course: d.course, track: d.track,
          channel: d.channel, telegram: d.telegram, email: d.email, consent: d.consent, status: d.status, ownerId: d.ownerId, awaiting: isAwaiting(d), anonymized: !!d.anonymized }; })
        .sort(function (a, b) { return a.name.localeCompare(b.name, 'ru'); }));
    },

    /* ===== Группы ===== */
    // Авто-группы считаются на лету: все студенты, все родители, студенты/родители каждой учебной группы.
    // TODO backend: GET /api/groups?direction=
    listGroups: function (direction) {
      var contacts = S().dialogs.filter(function (d) { return d.direction === direction && d.kind !== 'group' && !d.deleted; });
      var auto = [], byGroup = {};
      var st = contacts.filter(function (d) { return d.role === 'student'; }), pr = contacts.filter(function (d) { return d.role === 'parent'; });
      auto.push({ id: 'auto:students', auto: true, name: 'Все студенты', kind: 'students', memberIds: st.map(function (d) { return d.id; }) });
      auto.push({ id: 'auto:parents', auto: true, name: 'Все родители', kind: 'parents', memberIds: pr.map(function (d) { return d.id; }) });
      contacts.forEach(function (d) { if (d.group) (byGroup[d.group] = byGroup[d.group] || []).push(d); });
      Object.keys(byGroup).sort().forEach(function (g) {
        var s1 = byGroup[g].filter(function (d) { return d.role === 'student'; }), p1 = byGroup[g].filter(function (d) { return d.role === 'parent'; });
        if (s1.length) auto.push({ id: 'auto:students:' + g, auto: true, name: 'Студенты ' + g, kind: 'students', academic: g, memberIds: s1.map(function (d) { return d.id; }) });
        if (p1.length) auto.push({ id: 'auto:parents:' + g, auto: true, name: 'Родители ' + g, kind: 'parents', academic: g, memberIds: p1.map(function (d) { return d.id; }) });
      });
      var managed = S().groups.filter(function (g) { return g.direction === direction; });
      return ok({ managed: managed, auto: auto });
    },
    // TODO backend: GET /api/groups/:id
    getGroup: function (id) {
      var g = findG(id);
      if (g) return ok(g);
      return api.listGroups(N.app ? N.app.ui.direction : 'college').then(function (r) { return r.auto.find(function (x) { return x.id === id; }) || null; });
    },
    // TODO backend: POST /api/groups { name, kind, memberIds, createChat, channel }
    createGroup: function (data) {
      var g = { id: N.uid('grp'), direction: data.direction, name: data.name.trim(), kind: data.kind || 'mixed', memberIds: (data.memberIds || []).slice(),
        chatDialogId: null, channel: data.channel || 'whatsapp', createdAt: nowIso(), createdBy: me() };
      S().groups.push(g);
      if (data.createChat) createGroupChat(g);
      commit('groups', g.id);
      if (g.chatDialogId) commit('dialog', g.chatDialogId);
      return ok(g);
    },
    // TODO backend: PATCH /api/groups/:id { name, kind, memberIds }
    updateGroup: function (id, patch) {
      var g = findG(id); if (!g) return ok(null);
      ['name', 'kind', 'memberIds', 'channel'].forEach(function (k) { if (k in patch) g[k] = patch[k]; });
      var chat = g.chatDialogId && findD(g.chatDialogId);
      if (chat) {
        if (patch.name) chat.name = (g.kind === 'news' ? 'Канал: ' : 'Группа: ') + g.name.replace(/^(Группа|Канал):\s*/i, '');
        if (patch.memberIds) pushMessage(chat, { type: 'system', from: 'system', text: 'Состав группы обновлён · ' + g.memberIds.length + ' ' + N.plural(g.memberIds.length, 'участник', 'участника', 'участников'), at: nowIso() });
      }
      commit('groups', id);
      if (chat) commit('dialog', chat.id);
      return ok(g);
    },
    // TODO backend: POST /api/groups/:id/chat — создать групповой чат в WhatsApp / Telegram
    createGroupChat: function (id) {
      var g = findG(id); if (!g || g.chatDialogId) return ok(g);
      createGroupChat(g); commit('groups', id); commit('dialog', g.chatDialogId);
      return ok(g);
    },
    // TODO backend: DELETE /api/groups/:id
    deleteGroup: function (id) {
      var i = S().groups.findIndex(function (g) { return g.id === id; }); if (i === -1) return ok(false);
      var g = S().groups.splice(i, 1)[0];
      var chat = g.chatDialogId && findD(g.chatDialogId);
      if (chat) { chat.deleted = true; commit('dialog', chat.id); }
      commit('groups', id);
      return ok(g);
    },
    /** Участники-контакты группы (авто или управляемой). */
    groupMembers: function (id) {
      return api.getGroup(id).then(function (g) {
        if (!g) return [];
        return g.memberIds.map(findD).filter(function (d) { return d && !d.deleted; }).map(function (d) { return { id: d.id, name: d.name, role: d.role, phone: d.phone, channel: d.channel, group: d.group, childName: d.childName }; });
      });
    },
    /** Группы, в которых состоит контакт. */
    contactGroups: function (contactId) {
      return ok(S().groups.filter(function (g) { return g.memberIds.indexOf(contactId) !== -1; }));
    },

    /* ===== Ссылки-приглашения в группы ===== */
    // Ссылка ведёт на страницу вступления join.html: контакт вводит имя и телефон, даёт согласие на ПД
    // и попадает в группу (и в групповой чат WhatsApp/Telegram) — сразу или после одобрения куратором.
    // В бою: код приглашения хранит сервер, для WhatsApp-групп дополнительно запрашивается invite-ссылка
    // через Groups API, для Telegram — createChatInviteLink. Здесь всё в localStorage, поэтому ссылка
    // работает в этом же браузере.
    // TODO backend: GET /api/groups/:id/invites
    listInvites: function (groupId) {
      var g = findG(groupId); if (!g) return ok({ invites: [], requests: [] });
      return ok({ invites: (g.invites || []).map(inviteView), requests: g.requests || [] });
    },
    // TODO backend: POST /api/groups/:id/invites { expiresHours, maxUses, approval, title }
    createInvite: function (groupId, o) {
      var g = findG(groupId); if (!g) return ok(null);
      o = o || {};
      var inv = { id: N.uid('inv'), code: inviteCode(), title: (o.title || '').trim().slice(0, 60), createdAt: nowIso(), createdBy: me(),
        expiresAt: o.expiresHours ? new Date(Date.now() + o.expiresHours * 3600e3).toISOString() : null,
        maxUses: o.maxUses || null, uses: 0, approval: !!o.approval, revoked: false };
      g.invites = g.invites || []; g.invites.unshift(inv);
      commit('groups', groupId);
      return ok(inviteView(inv));
    },
    // TODO backend: POST /api/groups/:id/invites/:inviteId/revoke
    revokeInvite: function (groupId, inviteId) {
      var g = findG(groupId), inv = g && (g.invites || []).find(function (x) { return x.id === inviteId; });
      if (!inv) return ok(false);
      inv.revoked = true; commit('groups', groupId);
      return ok(true);
    },
    /** Разослать ссылку выбранным контактам в их личные диалоги (через их мессенджер). */
    // TODO backend: POST /api/groups/:id/invites/:inviteId/send { contactIds, text }
    sendInvite: function (groupId, inviteId, contactIds, text) {
      var g = findG(groupId), inv = g && (g.invites || []).find(function (x) { return x.id === inviteId; });
      if (!inv) return ok(0);
      var url = inviteUrl(inv), sent = 0;
      contactIds.forEach(function (cid) {
        var d = findD(cid); if (!d || d.deleted || d.anonymized) return;
        var t = personalize(text, d).replace(/\{ссылка\}/g, url);
        if (t.indexOf(url) === -1) t += '\n' + url;
        var msgs = buildOutgoing({ text: t }, { status: 'sent', via: d.channel || 'whatsapp' });
        msgs.forEach(function (m) { pushMessage(d, m); });
        d.awaitingReply = false; d.unread = 0;
        simulateDelivery(d.id, msgs.map(function (m) { return m.id; }));
        sent++; N.store.save(); N.store.emit('change', { scope: 'dialog', id: d.id });
      });
      return ok(sent);
    },
    /** Для страницы вступления: что за группа и действует ли ссылка. */
    // TODO backend: GET /api/invites/:code (публичный, без авторизации)
    resolveInvite: function (code) {
      var found = findInvite(code); if (!found) return ok({ state: 'notFound' });
      var g = found.g, inv = found.inv;
      return ok({ state: inviteState(inv), group: { name: g.name, kind: g.kind, channel: g.channel, direction: g.direction, members: g.memberIds.length, hasChat: !!g.chatDialogId },
        approval: inv.approval, expiresAt: inv.expiresAt });
    },
    // TODO backend: POST /api/invites/:code/join { name, phone, role, childName, consentPd, consentMailing }
    joinByInvite: function (code, data) {
      var found = findInvite(code); if (!found) return ok({ status: 'notFound' });
      var g = found.g, inv = found.inv, st = inviteState(inv);
      if (st !== 'active') return ok({ status: st });
      var digits = String(data.phone || '').replace(/\D/g, '');
      var existing = S().dialogs.find(function (x) { return !x.deleted && x.kind !== 'group' && x.direction === g.direction && x.phone && x.phone.replace(/\D/g, '') === digits; });
      if (existing && g.memberIds.indexOf(existing.id) !== -1) return ok({ status: 'already', name: g.name });
      if (inv.approval) {
        g.requests = g.requests || [];
        if (g.requests.some(function (r) { return r.phone.replace(/\D/g, '') === digits; })) return ok({ status: 'pending', name: g.name });
        g.requests.push({ id: N.uid('req'), inviteId: inv.id, name: data.name, phone: '+' + digits, role: data.role, childName: data.childName || null,
          consentMailing: !!data.consentMailing, contactId: existing ? existing.id : null, at: nowIso() });
        inv.uses++;
        commit('groups', g.id);
        return ok({ status: 'pending', name: g.name });
      }
      inv.uses++;
      addMember(g, existing, data, digits);
      return ok({ status: 'joined', name: g.name, channel: g.channel, hasChat: !!g.chatDialogId });
    },
    // TODO backend: POST /api/groups/:id/requests/:reqId/approve
    approveRequest: function (groupId, reqId) {
      var g = findG(groupId); if (!g) return ok(false);
      var i = (g.requests || []).findIndex(function (r) { return r.id === reqId; }); if (i === -1) return ok(false);
      var r = g.requests.splice(i, 1)[0], digits = r.phone.replace(/\D/g, '');
      var existing = r.contactId ? findD(r.contactId) : null;
      addMember(g, existing && !existing.deleted ? existing : null, { name: r.name, role: r.role, childName: r.childName, consentMailing: r.consentMailing }, digits);
      return ok(true);
    },
    // TODO backend: POST /api/groups/:id/requests/:reqId/decline
    declineRequest: function (groupId, reqId) {
      var g = findG(groupId); if (!g) return ok(false);
      g.requests = (g.requests || []).filter(function (r) { return r.id !== reqId; });
      commit('groups', groupId);
      return ok(true);
    },
    inviteUrl: function (inv) { return inviteUrl(inv); },

    /* ===== Рассылки ===== */
    // TODO backend: GET /api/broadcasts?direction=
    listBroadcasts: function (direction) {
      return ok(S().broadcasts.filter(function (b) { return b.direction === direction; }).map(broadcastWithStats).sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); }));
    },
    /** Предпросмотр: кому уйдёт, кто пропущен (только обезличенные контакты). Рассылка — просто удобный способ написать многим сразу. */
    resolveRecipients: function (direction, contactIds, groupIds) {
      return api.listGroups(direction).then(function (gr) {
        var ids = (contactIds || []).slice();
        var chats = [];
        (groupIds || []).forEach(function (gid) {
          var g = gr.managed.concat(gr.auto).find(function (x) { return x.id === gid; });
          if (!g) return;
          // у группы есть групповой чат — сообщение уходит одним постом в группу, а не каждому в личку
          var chat = g.chatDialogId && findD(g.chatDialogId);
          if (chat && !chat.deleted) chats.push(chat.id);
          else g.memberIds.forEach(function (id) { ids.push(id); });
        });
        var seen = {}, out = { recipients: [], skipped: [], groupChats: chats.length };
        chats.forEach(function (id) {
          if (seen[id]) return; seen[id] = true;
          var d = findD(id); out.recipients.push({ id: d.id, name: d.name, role: 'group', channel: d.channel, isGroup: true });
        });
        ids.forEach(function (id) {
          if (seen[id]) return; seen[id] = true;
          var d = findD(id); if (!d || d.deleted || d.kind === 'group') return;
          var item = { id: d.id, name: d.name, role: d.role, channel: d.channel };
          if (d.anonymized) out.skipped.push(Object.assign(item, { reason: 'данные обезличены' }));
          else out.recipients.push(item);
        });
        return out;
      });
    },
    personalize: personalize,

    /* ===== Статусы сотрудников ===== */
    // TODO backend: GET /api/staff/status, PUT /api/staff/me/status { status }
    staffStatus: function (id) { return statusOf(id); },
    staffServing: function (id) { return serving(id); },
    setMyStatus: function (status) {
      statuses()[me()] = { status: status, since: nowIso() };
      N.store.save(); N.store.emit('change', { scope: 'status', id: me() });
      return ok(status);
    },

    /* ===== Дни рождения ===== */
    /** Ближайшие дни рождения контактов направления: сегодня и в следующие `days` дней. */
    birthdays: function (direction, days) {
      days = days == null ? 7 : days;
      var out = [];
      S().dialogs.forEach(function (d) {
        if (d.deleted || d.anonymized || d.kind === 'group' || d.direction !== direction) return;
        var b = N.bday(d.birthDate); if (!b || b.days > days) return;
        out.push({ id: d.id, name: d.name, role: d.role, channel: d.channel, birthDate: d.birthDate, days: b.days, age: b.age, when: N.bdayWhen(b) });
      });
      return ok(out.sort(function (a, b) { return a.days - b.days || a.name.localeCompare(b.name); }));
    },

    /* ===== Кураторы диалога ===== */
    /** Участки переписки по кураторам. Новый участок начинается, когда отвечать стал другой куратор (или диалог передали);
        клиентские сообщения, на которые он отвечал, относятся к его участку. */
    curatorSegments: function (d) {
      var msgs = (d.messages || []).filter(function (m) { return m.status !== 'scheduled'; });
      var segs = [], cur = null, pendingStart = 0;
      function open(curatorId, i) {
        cur = { curatorId: curatorId, startId: msgs[i].id, startAt: msgs[i].at, endAt: msgs[i].at, staff: 0, client: 0, topic: '', lastReply: '' };
        segs.push(cur);
      }
      msgs.forEach(function (m, i) {
        if (m.type === 'system' && m.event === 'owner' && m.ownerTo) {
          if (!cur || cur.curatorId !== m.ownerTo) open(m.ownerTo, i);
          pendingStart = i + 1; return;
        }
        if (m.from === 'staff' && m.authorId) {
          if (!cur || cur.curatorId !== m.authorId) open(m.authorId, Math.min(pendingStart, i));
          cur.staff++; cur.endAt = m.at;
          if (m.type === 'text' && m.text) cur.lastReply = m.text;
          pendingStart = i + 1;
        } else if (cur && m.from === 'client') {
          cur.client++; cur.endAt = m.at;
          if (!cur.topic && m.type === 'text' && m.text) cur.topic = m.text;
        }
      });
      // клиентские сообщения до первого ответа куратора — в первый участок
      if (segs.length) { segs[0].startId = msgs[0].id; segs[0].startAt = msgs[0].at; }
      segs.forEach(function (s, i) {
        var from = msgs.findIndex(function (m) { return m.id === s.startId; });
        var to = i + 1 < segs.length ? msgs.findIndex(function (m) { return m.id === segs[i + 1].startId; }) : msgs.length;
        var part = msgs.slice(from, to);
        s.client = part.filter(function (m) { return m.from === 'client'; }).length;
        { var t = part.find(function (m) { return m.from === 'client' && m.type === 'text' && m.text; }); s.topic = t ? t.text : ''; }
        if (part.length) s.endAt = part[part.length - 1].at;
        s.name = staffName(s.curatorId);
      });
      return segs;
    },
    // TODO backend: POST /api/broadcasts { text, category, channel, recipientIds, groupIds, templateId, attachments, scheduledAt }
    // Сервер отправляет с паузой между получателями (антиспам WhatsApp) и присылает статусы доставки.
    createBroadcast: function (data) {
      return api.resolveRecipients(data.direction, data.contactIds, data.groupIds).then(function (r) {
        var b = { id: N.uid('bc'), direction: data.direction, title: data.title || (data.text || '').slice(0, 48), text: data.text,
          category: data.category || '', templateId: data.templateId || null,
          channel: data.channel || 'auto', attachments: data.attachments || [], contactIds: data.contactIds || [], groupIds: data.groupIds || [],
          recipientIds: r.recipients.map(function (x) { return x.id; }), skipped: r.skipped, createdAt: nowIso(), createdBy: me(),
          scheduledAt: data.scheduledAt || null, status: data.scheduledAt ? 'scheduled' : 'sending', sentIds: [] };
        S().broadcasts.push(b);
        commit('broadcasts', b.id);
        if (!b.scheduledAt) runBroadcast(b);
        return broadcastWithStats(b);
      });
    },
    // TODO backend: DELETE /api/broadcasts/:id (только запланированные)
    cancelBroadcast: function (id) {
      var b = S().broadcasts.find(function (x) { return x.id === id; });
      if (b && b.status === 'scheduled') { b.status = 'cancelled'; commit('broadcasts', id); }
      return ok(b);
    },
    // TODO backend: DELETE /api/broadcasts/:id
    deleteBroadcast: function (id) {
      var before = S().broadcasts.length;
      S().broadcasts = S().broadcasts.filter(function (x) { return x.id !== id; });
      if (S().broadcasts.length !== before) commit('broadcasts', id);
      return ok(S().broadcasts.length !== before);
    },
    // TODO backend: DELETE /api/broadcasts?direction=
    clearBroadcasts: function (direction) {
      var removed = 0;
      S().broadcasts = S().broadcasts.filter(function (x) {
        if (x.direction === direction) { removed++; return false; }
        return true;
      });
      if (removed) commit('broadcasts');
      return ok(removed);
    },

    /* ===== Шаблонные рассылки (встроенные + пользовательские) ===== */
    // TODO backend: GET /api/broadcast-templates?direction=
    listBroadcastTemplates: function (direction) {
      S().broadcastTemplates = S().broadcastTemplates || [];
      var custom = S().broadcastTemplates.filter(function (t) { return !t.direction || t.direction === direction; });
      return ok(custom.concat(N.data.broadcastTemplates || []));
    },
    // TODO backend: POST /api/broadcast-templates { direction, name, category, text, channel }
    addBroadcastTemplate: function (data) {
      S().broadcastTemplates = S().broadcastTemplates || [];
      var t = {
        id: N.uid('btpl'), direction: data.direction || null, builtin: false,
        name: String(data.name || '').trim().slice(0, 80) || 'Новый шаблон',
        category: data.category || 'study',
        text: String(data.text || '').trim(),
        channel: data.channel || 'auto',
        createdAt: nowIso(), createdBy: me()
      };
      S().broadcastTemplates.unshift(t);
      commit('broadcasts');
      return ok(t);
    },
    // TODO backend: PATCH /api/broadcast-templates/:id
    updateBroadcastTemplate: function (id, patch) {
      S().broadcastTemplates = S().broadcastTemplates || [];
      var t = S().broadcastTemplates.find(function (x) { return x.id === id; });
      if (!t) return ok(null);
      ['name', 'category', 'text', 'channel'].forEach(function (k) {
        if (k in patch) t[k] = typeof patch[k] === 'string' ? patch[k].trim() : patch[k];
      });
      t.updatedAt = nowIso();
      commit('broadcasts');
      return ok(t);
    },
    // TODO backend: DELETE /api/broadcast-templates/:id
    deleteBroadcastTemplate: function (id) {
      S().broadcastTemplates = S().broadcastTemplates || [];
      var before = S().broadcastTemplates.length;
      S().broadcastTemplates = S().broadcastTemplates.filter(function (x) { return x.id !== id; });
      if (S().broadcastTemplates.length !== before) commit('broadcasts');
      return ok(S().broadcastTemplates.length !== before);
    },

    /* ===== Черновики рассылок и избранное ===== */
    // TODO backend: GET /api/broadcast-drafts?direction=
    listBroadcastDrafts: function (direction) {
      S().broadcastDrafts = S().broadcastDrafts || [];
      var list = S().broadcastDrafts.filter(function (d) { return d.direction === direction; });
      list.sort(function (a, b) {
        if (!!a.favorite !== !!b.favorite) return a.favorite ? -1 : 1;
        return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
      });
      return ok(list);
    },
    // TODO backend: PUT /api/broadcast-drafts/:id | POST /api/broadcast-drafts
    saveBroadcastDraft: function (data) {
      S().broadcastDrafts = S().broadcastDrafts || [];
      var d = data.id ? S().broadcastDrafts.find(function (x) { return x.id === data.id; }) : null;
      var autoTitle = String(data.title || '').trim() || String(data.text || '').trim().split('\n')[0].slice(0, 52) || 'Черновик рассылки';
      if (d) {
        d.title = autoTitle;
        d.category = data.category || '';
        d.text = data.text || '';
        d.templateId = data.templateId || '';
        d.channel = data.channel || 'auto';
        d.contactIds = (data.contactIds || []).slice();
        d.groupIds = (data.groupIds || []).slice();
        d.when = data.when || 'now';
        d.at = data.at || null;
        if ('favorite' in data) d.favorite = !!data.favorite;
        d.updatedAt = nowIso();
      } else {
        d = {
          id: N.uid('bdr'), direction: data.direction, title: autoTitle,
          category: data.category || '', text: data.text || '', templateId: data.templateId || '',
          channel: data.channel || 'auto', contactIds: (data.contactIds || []).slice(), groupIds: (data.groupIds || []).slice(),
          when: data.when || 'now', at: data.at || null, favorite: !!data.favorite,
          createdAt: nowIso(), updatedAt: nowIso(), createdBy: me()
        };
        S().broadcastDrafts.unshift(d);
      }
      commit('broadcasts');
      return ok(d);
    },
    // TODO backend: POST /api/broadcast-drafts/:id/favorite
    toggleFavBroadcastDraft: function (id) {
      S().broadcastDrafts = S().broadcastDrafts || [];
      var d = S().broadcastDrafts.find(function (x) { return x.id === id; });
      if (!d) return ok(null);
      d.favorite = !d.favorite;
      d.updatedAt = nowIso();
      commit('broadcasts');
      return ok(d);
    },
    // TODO backend: DELETE /api/broadcast-drafts/:id
    deleteBroadcastDraft: function (id) {
      S().broadcastDrafts = S().broadcastDrafts || [];
      var before = S().broadcastDrafts.length;
      S().broadcastDrafts = S().broadcastDrafts.filter(function (x) { return x.id !== id; });
      if (S().broadcastDrafts.length !== before) commit('broadcasts');
      return ok(S().broadcastDrafts.length !== before);
    },
    // TODO backend: DELETE /api/broadcast-drafts?direction=
    clearBroadcastDrafts: function (direction, keepFavorites) {
      S().broadcastDrafts = S().broadcastDrafts || [];
      var removed = 0;
      S().broadcastDrafts = S().broadcastDrafts.filter(function (x) {
        if (x.direction !== direction) return true;
        if (keepFavorites && x.favorite) return true;
        removed++; return false;
      });
      if (removed) commit('broadcasts');
      return ok(removed);
    },

    /* ===== Стикеры ===== */
    // TODO backend: GET /api/stickers (наборы организации + личные стикеры сотрудника)
    getStickers: function () {
      var st = S().stickers;
      var all = {};
      N.data.stickerPacks.forEach(function (p) { p.items.forEach(function (i) { all[i.id] = i; }); });
      st.mine.forEach(function (i) { all[i.id] = i; });
      return ok({ packs: N.data.stickerPacks, mine: st.mine, favorites: st.favorites.map(function (id) { return all[id]; }).filter(Boolean),
        recent: st.recent.map(function (id) { return all[id]; }).filter(Boolean), favIds: st.favorites });
    },
    // TODO backend: POST /api/stickers { src(webp/png), name }
    addMySticker: function (item) {
      var s = { id: N.uid('stm'), name: item.name || 'Мой стикер', src: item.src, createdAt: nowIso() };
      S().stickers.mine.unshift(s);
      if (item.favorite) S().stickers.favorites.unshift(s.id);
      commit('stickers');
      return ok(s);
    },
    // TODO backend: DELETE /api/stickers/:id
    removeMySticker: function (id) {
      var st = S().stickers;
      st.mine = st.mine.filter(function (x) { return x.id !== id; });
      st.favorites = st.favorites.filter(function (x) { return x !== id; });
      st.recent = st.recent.filter(function (x) { return x !== id; });
      commit('stickers'); return ok(true);
    },
    toggleFavSticker: function (id) {
      var f = S().stickers.favorites, i = f.indexOf(id);
      if (i === -1) f.unshift(id); else f.splice(i, 1);
      commit('stickers'); return ok(i === -1);
    },
    pushRecentSticker: function (id) {
      if (!id) return ok(true);
      var r = S().stickers.recent.filter(function (x) { return x !== id; }); r.unshift(id);
      S().stickers.recent = r.slice(0, 16); N.store.save(); return ok(true);
    },

    /* ===== Интеграции ===== */
    // TODO backend: GET /api/integrations — WhatsApp Business Platform (Cloud API) и Telegram Bot API
    getIntegrations: function () { return ok(S().integrations); },
    // TODO backend: PATCH /api/integrations
    updateIntegrations: function (patch) {
      var it = S().integrations;
      Object.keys(patch).forEach(function (k) {
        if (patch[k] && typeof patch[k] === 'object' && it[k]) Object.assign(it[k], patch[k]); else it[k] = patch[k];
      });
      commit('integrations'); return ok(it);
    },

    /* ===== Транскрипция ===== */
    // TODO backend: POST /api/dialogs/:id/messages/:msgId/transcribe → { text } (Whisper / Speech-to-Text)
    transcribe: function (id, msgId) {
      var d = findD(id), m = findM(d, msgId);
      if (!m || (m.type !== 'voice' && m.type !== 'video_note')) return ok(null);
      if (m.transcript) return ok(m.transcript);
      m.transcribing = true; commit('dialog', id);
      return new Promise(function (resolve) {
        setTimeout(function () {
          var dd = findD(id), mm = findM(dd, msgId); if (!mm) { resolve(null); return; }
          mm.transcribing = false;
          mm.transcript = (mm.attachment && (mm.attachment.transcriptText || mm.attachment.liveTranscript)) ||
            'Речь не распознана: в макете расшифровка работает для демо-сообщений и записей, сделанных в браузере с распознаванием речи.';
          mm.transcriptFailed = !(mm.attachment && (mm.attachment.transcriptText || mm.attachment.liveTranscript));
          commit('dialog', id);
          resolve(mm.transcript);
        }, 1100 + Math.random() * 700);
      });
    },
    hideTranscript: function (id, msgId) {
      var m = findM(findD(id), msgId); if (m) { m.transcript = null; m.transcriptFailed = false; commit('dialog', id); }
      return ok(true);
    },

    /* ===== Пересылка ===== */
    // TODO backend: POST /api/messages/forward { fromDialogId, msgId, toDialogIds[] }
    forwardMessage: function (fromId, msgId, toIds) {
      var m = findM(findD(fromId), msgId); if (!m) return ok(0);
      var n = 0;
      toIds.forEach(function (tid) {
        var t = findD(tid); if (!t) return;
        var copy = N.clone(m);
        delete copy.id; delete copy.reactions; delete copy.replyTo; delete copy.transcribing; delete copy.senderId;
        Object.assign(copy, { from: 'staff', authorId: me(), at: nowIso(), status: 'sent', forwarded: true, via: t.channel });
        reopenWithCapsule(t);
        pushMessage(t, copy); t.awaitingReply = false; t.replyTimer = null;
        simulateDelivery(t.id, [copy.id]);
        commit('dialog', t.id); n++;
      });
      return ok(n);
    },

    /** Входящее медиа из мессенджера (голосовое, кружок, стикер, фото) — в бою приходит вебхуком WhatsApp/Telegram. */
    receiveIncomingMessage: function (id, msg) {
      var d = findD(id); if (!d) return ok(null);
      reopenWithCapsule(d);
      var m = pushMessage(d, Object.assign({ from: 'client', at: nowIso(), via: d.channel, text: '' }, msg));
      d.unread = (d.unread || 0) + 1; d.awaitingReply = true;
      commit('dialog', id);
      if (S().integrations.autoTranscribe && (m.type === 'voice' || m.type === 'video_note')) api.transcribe(id, m.id);
      return ok({ message: m, dialog: withDerived(d) });
    },


    /* ===== Настоящий WhatsApp (сервер server/, мост js/waBridge.js) ===== */
    outgoingHook: null,
    /** Синхронно: сообщение и диалог для моста (копии не делаем — мост только читает). */
    rawMessage: function (dialogId, msgId) { var d = findD(dialogId); return d ? { dialog: d, message: findM(d, msgId) } : null; },
    /** Входящее из WhatsApp: найти диалог по номеру/чату или создать контакт, добавить сообщение. */
    waIngest: function (ev, direction, mediaKey) {
      var digits = String(ev.phone || '').replace(/\D/g, '');
      var d = S().dialogs.find(function (x) { return !x.deleted && x.kind !== 'group' && (x.waChat === ev.chatId || (digits && x.phone && x.phone.replace(/\D/g, '') === digits)); });
      var created = false;
      if (d && d.messages.some(function (m) { return m.waId === ev.id; })) return ok({ dialogId: d.id, duplicate: true });
      if (!d) {
        created = true;
        d = {
          id: N.uid('c'), kind: 'contact', direction: direction, name: ev.name || (digits ? N.fmtPhone('+' + digits) : 'Контакт WhatsApp'), phone: digits ? '+' + digits : '',
          channel: 'whatsapp', telegram: null, email: '', birthDate: null, role: 'student', childName: null,
          track: N.data.tracks[0], course: 1, group: '', leadSource: 'WhatsApp', firstContactAt: nowIso(), firstAcceptedBy: me(), ownerId: me(), status: 'open',
          pinned: false, unread: 0, awaitingReply: false, replyTimer: null, draft: '', notes: [], messages: [],
          consent: { pd: true, mailing: false, at: nowIso() }
        };
        pushMessage(d, { type: 'system', from: 'system', text: 'Новый контакт из WhatsApp', at: nowIso() });
        S().dialogs.push(d);
      }
      d.waChat = ev.chatId || d.waChat;
      if (ev.name && created === false && /^\+?\d[\d\s]+$/.test(d.name)) d.name = ev.name;   // имя вместо номера, когда стало известно
      var m = { waId: ev.id, at: ev.at || nowIso(), via: 'whatsapp', text: ev.text || '' };
      var dur = Math.max(1, Math.round(ev.seconds || 0));
      if (ev.kind === 'voice' || ev.kind === 'audio') { m.type = 'voice'; m.transcript = null; m.attachment = { kind: 'voice', duration: dur, media: mediaKey, waveform: N.data.wave(dur + digits.length), transcriptText: null }; }
      else if (ev.kind === 'video_note') { m.type = 'video_note'; m.transcript = null; m.attachment = { kind: 'video_note', duration: dur, media: mediaKey, poster: ev.poster || null, transcriptText: null }; }
      else if (ev.kind === 'sticker') { m.type = 'sticker'; m.attachment = { kind: 'sticker', src: mediaKey, stickerId: null }; }
      else if (ev.kind === 'image') { m.type = 'image'; m.attachment = { kind: 'image', name: 'фото.jpg', size: 0, src: mediaKey }; }
      else if (ev.kind === 'video') { m.type = 'video'; m.attachment = { kind: 'video', name: ev.fileName || 'видео.mp4', size: ev.size || 0, src: null, media: mediaKey, mime: ev.mime || 'video/mp4', poster: ev.poster || null, duration: ev.seconds || null }; }
      else if (ev.kind === 'file') { m.type = 'file'; m.attachment = { kind: 'file', name: ev.fileName || 'файл', size: ev.size || 0, src: mediaKey, media: mediaKey }; }
      else m.type = 'text';
      if (ev.fromMe) {
        // написано с телефона — показываем как исходящее
        Object.assign(m, { from: 'staff', authorId: me(), status: 'sent', fromPhone: true });
        pushMessage(d, m);
        commit('dialog', d.id);
        return ok({ dialogId: d.id, created: created, message: N.clone(m), fromMe: true });
      }
      reopenWithCapsule(d);
      m.from = 'client';
      pushMessage(d, m);
      d.unread = (d.unread || 0) + 1; d.awaitingReply = true;
      commit('dialog', d.id);
      return ok({ dialogId: d.id, created: created, message: N.clone(m), dialog: withDerived(d) });
    },
    /** Статус от WhatsApp по waId (не понижаем: read > delivered > sent). */
    waSetStatus: function (waId, status) {
      var rank = { failed: 0, sending: 0, sent: 1, delivered: 2, read: 3 };
      S().dialogs.some(function (d) {
        var m = d.messages.find(function (x) { return x.waId === waId; });
        if (!m) return false;
        if ((rank[status] || 0) > (rank[m.status] || 0)) { m.status = status; commit('dialog', d.id); }
        return true;
      });
      return ok(true);
    },
    waMark: function (dialogId, msgId, patch) {
      var d = findD(dialogId), m = findM(d, msgId); if (!m) return ok(null);
      Object.assign(m, patch);
      if (patch.status !== 'failed') delete m.error;
      commit('dialog', dialogId);
      return ok(N.clone(m));
    },
    findDialogByPhone: function (digits) {
      var d = S().dialogs.find(function (x) { return !x.deleted && x.kind !== 'group' && x.phone && x.phone.replace(/\D/g, '') === digits; });
      return ok(d ? d.id : null);
    },

    /* ===== Служебное ===== */
    resetDemo: function () { N.store.reset(); return ok(true); },
    staffName: staffName, // синхронный хелпер для справочника сотрудников
    contactName: function (id) { var x = findD(id); return x ? x.name : 'Участник'; },
    /** Синхронно: найти ID существующего диалога-контакта в Nexus по id или номеру телефона. */
    resolveContactDialogId: function (c) {
      if (!c) return null;
      if (c.id) {
        var byId = findD(c.id);
        if (byId && !byId.deleted && byId.kind !== 'group') return byId.id;
      }
      var digits = String(c.phone || '').replace(/\D/g, '');
      if (digits.length === 11 && digits[0] === '8') digits = '7' + digits.slice(1);
      if (digits.length >= 10) {
        var tail = digits.slice(-10);
        var byPhone = S().dialogs.find(function (x) {
          if (x.deleted || x.kind === 'group' || !x.phone) return false;
          var xd = x.phone.replace(/\D/g, '');
          return xd === digits || xd.slice(-10) === tail;
        });
        if (byPhone) return byPhone.id;
      }
      return null;
    }
  };

  N.api = api;
})(window.Nexus);
