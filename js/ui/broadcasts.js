/* Nexus — модуль «Рассылки».
   Получатели: контакты (все / студенты / родители / ждут ответа) и группы (свои и автогруппы).
   Сообщение: шаблон WhatsApp с переменными {имя} {ученик} {группа} {дата} {куратор}, канал, вложение,
   отправка сейчас или по расписанию. Рассылка — удобный способ написать многим сразу, перед отправкой — подтверждение.
   История: статусы «отправлено / доставлено / прочитано / ответили» по каждой рассылке. */
(function (N) {
  'use strict';
  var root = null, contacts = [], groups = { managed: [], auto: [] }, history = [];
  var st = null, openHist = {}, fileInput = null;

  function fresh(pre) {
    pre = pre || {};
    return { seg: pre.groupIds ? 'groups' : 'all', q: '', f: N.ui.peopleFilter.empty(),
      picked: (pre.contactIds || []).reduce(function (o, id) { o[id] = true; return o; }, {}), pickedGroups: (pre.groupIds || []).reduce(function (o, id) { o[id] = true; return o; }, {}),
      channel: 'auto', templateId: '', text: pre.text || '', attachments: [], when: 'now', at: N.toLocalInput(Date.now() + 3600000), resolved: null };
  }

  function prefill(pre) { st = fresh(pre); }

  /* ---------- данные ---------- */
  function load() {
    var dir = N.app.ui.direction;
    return Promise.all([N.api.listContacts(dir), N.api.listGroups(dir), N.api.listBroadcasts(dir)]).then(function (r) {
      contacts = r[0]; groups = r[1]; history = r[2];
    });
  }

  function pickedIds() { return Object.keys(st.picked).filter(function (k) { return st.picked[k]; }); }
  function pickedGroupIds() { return Object.keys(st.pickedGroups).filter(function (k) { return st.pickedGroups[k]; }); }

  var resolveSoon = N.debounce(function () {
    N.api.resolveRecipients(N.app.ui.direction, pickedIds(), pickedGroupIds()).then(function (r) { st.resolved = r; paintSummary(); paintPreview(); });
  }, 120);

  /* ---------- разметка ---------- */
  function segTabs() {
    var tabs = [['all', 'Все'], ['students', 'Студенты'], ['parents', 'Родители'], ['groups', 'Группы'], ['awaiting', 'Ждут ответа']];
    return '<div class="b-tabs" role="tablist">' + tabs.map(function (t) {
      return '<button type="button" class="list-tab" role="tab" aria-selected="' + (st.seg === t[0]) + '" data-action="b-seg" data-seg="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>';
  }

  function visibleContacts() {
    var ql = st.q.trim().toLowerCase();
    return contacts.filter(function (c) {
      if (c.anonymized) return false;
      if (st.seg === 'students' && c.role !== 'student') return false;
      if (st.seg === 'parents' && c.role !== 'parent') return false;
      if (st.seg === 'awaiting' && !c.awaiting) return false;
      if (!N.ui.peopleFilter.match(c, st.f)) return false;
      return !ql || c.name.toLowerCase().indexOf(ql) !== -1 || (c.group || '').toLowerCase().indexOf(ql) !== -1 || (c.childName || '').toLowerCase().indexOf(ql) !== -1;
    });
  }
  function visibleGroups() {
    var ql = st.q.trim().toLowerCase();
    var on = N.ui.peopleFilter.count(st.f) > 0, byId = {};
    if (on) contacts.forEach(function (c) { byId[c.id] = c; });
    return groups.managed.concat(groups.auto).filter(function (g) {
      if (ql && g.name.toLowerCase().indexOf(ql) === -1) return false;
      // с фильтром показываем группы, где есть хотя бы один подходящий участник
      return !on || g.memberIds.some(function (id) { return byId[id] && N.ui.peopleFilter.match(byId[id], st.f); });
    });
  }

  function recipientsHtml() {
    if (st.seg === 'groups') {
      var gs = visibleGroups();
      return gs.map(function (g) {
        var on = !!st.pickedGroups[g.id];
        return '<label class="pick-row' + (on ? ' is-on' : '') + '"><input type="checkbox" data-gid="' + g.id + '"' + (on ? ' checked' : '') + '><span class="check-row__box">' + N.icon('check', 14) + '</span>' +
          '<span class="avatar avatar--group" style="--s:32px">' + N.icon(g.kind === 'parents' ? 'users' : g.kind === 'students' ? 'graduation' : g.kind === 'news' ? 'megaphone' : 'usersRound', 16) + '</span>' +
          '<span class="pick-row__body"><span class="pick-row__name">' + N.highlight(g.name, st.q) + '</span><span class="pick-row__sub">' + (g.auto ? 'Автогруппа' : 'Своя группа') + '</span></span>' +
          '<span class="pick-row__aside">' + g.memberIds.length + '</span></label>';
      }).join('') || '<div class="pick-empty">Групп не нашли</div>';
    }
    var cs = visibleContacts();
    return cs.map(function (c) {
      var on = !!st.picked[c.id];
      return '<label class="pick-row' + (on ? ' is-on' : '') + '"><input type="checkbox" data-cid="' + c.id + '"' + (on ? ' checked' : '') + '><span class="check-row__box">' + N.icon('check', 14) + '</span>' +
        '<span class="av-wrap">' + N.avatar(c.name, 32) + N.channels.badge(c.channel, 10) + '</span>' +
        '<span class="pick-row__body"><span class="pick-row__name">' + N.highlight(c.name, st.q) + '</span><span class="pick-row__sub">' +
        (c.role === 'parent' ? 'Родитель' + (c.childName ? ' · ' + N.esc(c.childName) : '') : 'Студент') + (c.group ? ' · ' + N.esc(c.group) : '') + (c.course ? ' · ' + c.course + ' курс' : '') + '</span></span></label>';
    }).join('') || '<div class="pick-empty">Нет контактов по выбранному фильтру</div>';
  }

  function channelSeg() {
    var opts = [['auto', 'Как у контакта', 'sparkles'], ['whatsapp', 'WhatsApp', 'whatsapp'], ['telegram', 'Telegram', 'telegram'], ['nexus', 'Только в Nexus', 'chat']];
    return '<div class="seg-pick">' + opts.map(function (o) {
      return '<button type="button" class="seg-pick__opt" aria-checked="' + (st.channel === o[0]) + '" data-action="b-channel" data-c="' + o[0] + '">' + N.icon(o[2], 15) + o[1] + '</button>';
    }).join('') + '</div>';
  }

  function composeHtml() {
    var tpls = N.data.broadcastTemplates;
    return '<div class="b-card"><h2 class="b-card__title">' + N.icon('edit', 16) + 'Сообщение</h2>' +
      '<label class="field" for="b_tpl"><span>Шаблон <span class="field__hint">утверждённые шаблоны WhatsApp Business — для первого сообщения вне 24-часового окна</span></span>' +
      '<select class="input input--sm" id="b_tpl" data-role="b-tpl"><option value="">Без шаблона — свой текст</option>' + tpls.map(function (t) {
        return '<option value="' + t.id + '"' + (st.templateId === t.id ? ' selected' : '') + '>' + N.esc(t.name) + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field" for="b_text"><span>Текст</span><textarea class="input" id="b_text" data-role="b-text" rows="5" placeholder="Здравствуйте, {имя}! …">' + N.esc(st.text) + '</textarea></label>' +
      '<div class="b-vars">' + ['{имя}', '{ученик}', '{группа}', '{дата}', '{куратор}'].map(function (v) {
        return '<button type="button" class="chip" data-action="b-var" data-v="' + v + '">' + v + '</button>';
      }).join('') + '<button type="button" class="chip" data-action="b-attach">' + N.icon('paperclip', 14) + 'Вложение</button></div>' +
      (st.attachments.length ? '<div class="attach-strip">' + st.attachments.map(function (a) {
        return '<div class="attach-item" title="' + N.esc(a.name) + '">' + (a.src ? '<img src="' + N.esc(a.src) + '" alt="">' : N.icon('file', 22) + '<span class="attach-item__name">' + N.esc(a.name) + '</span>') +
          '<button type="button" class="attach-item__x" data-action="b-unattach" data-id="' + a.id + '" aria-label="Убрать">' + N.icon('x', 12) + '</button></div>';
      }).join('') + '</div>' : '') +
      '<div class="field"><span>Канал</span>' + channelSeg() + '</div>' +
      '<div class="field"><span>Когда</span><div class="seg-pick">' +
      '<button type="button" class="seg-pick__opt" aria-checked="' + (st.when === 'now') + '" data-action="b-when" data-w="now">' + N.icon('send', 15) + 'Сейчас</button>' +
      '<button type="button" class="seg-pick__opt" aria-checked="' + (st.when === 'later') + '" data-action="b-when" data-w="later">' + N.icon('clock', 15) + 'Запланировать</button>' +
      (st.when === 'later' ? '<input type="datetime-local" class="input input--sm b-when-dt" data-role="b-at" min="' + N.toLocalInput(Date.now()) + '" value="' + N.esc(st.at) + '">' : '') +
      '</div></div>' +
      '<div class="b-preview"><div class="b-preview__label">Предпросмотр <span data-role="b-prev-for"></span></div><div class="b-preview__bubble" data-role="b-prev"></div></div>' +
      '<div class="b-summary" data-role="b-summary"></div>' +
      '<button type="button" class="btn btn--primary btn--lg btn--block" data-action="b-confirm" data-role="b-go">' + N.icon('megaphone', 18) + 'Перейти к подтверждению</button></div>';
  }

  function statusChip(b) {
    var m = { sending: ['Отправляется…', 'is-progress'], done: ['Отправлена', 'is-done'], scheduled: ['Запланирована на ' + N.fmtWhen(b.scheduledAt), 'is-sched'], cancelled: ['Отменена', 'is-cancel'] }[b.status] || [b.status, ''];
    return '<span class="b-status ' + m[1] + '">' + N.esc(m[0]) + '</span>';
  }
  function bar(label, n, total, cls) {
    var p = total ? Math.round(n / total * 100) : 0;
    return '<div class="b-bar ' + (cls || '') + '"><div class="b-bar__top"><span>' + label + '</span><b>' + n + '</b></div><div class="b-bar__track"><i style="width:' + p + '%"></i></div></div>';
  }
  function historyHtml() {
    if (!history.length) return '<div class="module__empty">В этом направлении рассылок пока не было.</div>';
    return history.map(function (b) {
      var s = b.stats, open = !!openHist[b.id];
      return '<article class="b-hist' + (open ? ' is-open' : '') + '">' +
        '<div class="b-hist__head"><div class="b-hist__main"><div class="b-hist__title">' + N.esc(b.title || 'Рассылка') + '</div>' +
        '<div class="b-hist__meta">' + statusChip(b) + '<span>' + N.esc(N.fmtWhen(b.createdAt)) + '</span><span>' + N.esc(N.app.staffName(b.createdBy)) + '</span>' +
        '<span>' + (b.channel === 'auto' ? 'канал контакта' : N.channels.title(b.channel)) + '</span></div></div>' +
        '<div class="b-hist__actions">' + (b.status === 'scheduled' ? '<button type="button" class="btn btn--ghost btn--sm" data-action="b-cancel" data-id="' + b.id + '">Отменить</button>' : '') +
        '<button type="button" class="btn btn--ghost btn--sm" data-action="b-repeat" data-id="' + b.id + '">' + N.icon('refresh', 14) + 'Повторить</button>' +
        '<button type="button" class="icon-btn icon-btn--xs" data-action="b-toggle" data-id="' + b.id + '" aria-expanded="' + open + '" aria-label="Подробнее">' + N.icon(open ? 'chevronUp' : 'chevronDown', 18) + '</button></div></div>' +
        '<div class="b-bars">' + bar('Отправлено', s.sent, s.total) + bar('Доставлено', s.delivered, s.total) + bar('Прочитано', s.read, s.total, 'is-read') + bar('Ответили', s.replied, s.total, 'is-reply') +
        (s.skipped ? '<div class="b-skip">' + N.icon('shield', 13) + 'Пропущено (данные обезличены): ' + s.skipped + '</div>' : '') + '</div>' +
        (open ? '<div class="b-hist__body"><div class="b-hist__text">' + N.esc(b.text) + '</div><div class="b-hist__rcpt">' + b.recipientIds.map(function (id) {
          return '<button type="button" class="tag-chip b-rcpt" data-action="b-open" data-id="' + id + '">' + N.esc(N.api.contactName(id)) + '</button>';
        }).join('') + '</div></div>' : '') + '</article>';
    }).join('');
  }

  function render(el) {
    root = el || root; if (!root) return;
    if (!st) st = fresh();
    load().then(function () {
      root.innerHTML = '<div class="module">' +
        '<header class="module__head"><div><h1 class="module__title">' + N.icon('megaphone', 22) + 'Рассылки</h1>' +
        '<p class="module__sub">Одно сообщение сразу многим: студентам, родителям, группам · ' + N.esc(N.app.dirTitle(N.app.ui.direction)) + '</p></div>' +
        '<span class="wa-mode" data-role="wa-mode"></span></header>' +
        '<div class="b-grid">' +
        '<div class="b-card b-card--rcpt"><h2 class="b-card__title">' + N.icon('users', 16) + 'Получатели <span class="b-card__count" data-role="b-count"></span></h2>' + segTabs() +
        '<div class="b-rcpt-tools"><div class="pop-search">' + N.icon('search', 16) + '<input type="text" class="pop-search__input" data-role="b-q" placeholder="Поиск по ФИО, группе, ученику" value="' + N.esc(st.q) + '"></div>' +
        N.ui.peopleFilter.button(st.f).replace('class="filters-btn', 'data-role="b-fbtn" class="filters-btn') +
        '<button type="button" class="btn btn--ghost btn--sm" data-action="b-all">Выбрать видимых</button><button type="button" class="btn btn--ghost btn--sm" data-action="b-clear">Очистить</button></div>' +
        '<div class="filter-chips b-fchips" data-role="b-fchips">' + N.ui.peopleFilter.chips(st.f) + '</div>' +
        '<div class="pick-list b-list" data-role="b-list">' + recipientsHtml() + '</div></div>' +
        composeHtml() + '</div>' +
        '<section class="module__section"><h2 class="module__h2">История рассылок <span>' + history.length + '</span></h2><div data-role="b-history">' + historyHtml() + '</div></section></div>';
      N.api.getIntegrations().then(function (it) {
        var m = N.$('[data-role="wa-mode"]', root); if (!m) return;
        m.innerHTML = N.icon('whatsapp', 14) + (it.whatsapp.mode === 'live' ? 'WhatsApp Business · реальная доставка' : 'WhatsApp · режим симуляции');
        m.classList.toggle('is-live', it.whatsapp.mode === 'live');
      });
      resolveSoon();
    });
  }

  function paintList() { var l = root && N.$('[data-role="b-list"]', root); if (l) l.innerHTML = recipientsHtml(); }
  function paintFilter() {
    if (!root) return;
    var b = N.$('[data-role="b-fbtn"]', root), c = N.$('[data-role="b-fchips"]', root);
    if (b) b.outerHTML = N.ui.peopleFilter.button(st.f).replace('class="filters-btn', 'data-role="b-fbtn" class="filters-btn');
    if (c) c.innerHTML = N.ui.peopleFilter.chips(st.f);
    paintList();
  }
  function paintSummary() {
    if (!root) return;
    var r = st.resolved || { recipients: [], skipped: [] }, n = r.recipients.length;
    var c = N.$('[data-role="b-count"]', root); if (c) c.textContent = n ? n : '';
    var byCh = {};
    r.recipients.forEach(function (x) { var ch = st.channel === 'auto' ? x.channel : st.channel; byCh[ch] = (byCh[ch] || 0) + 1; });
    var sum = N.$('[data-role="b-summary"]', root);
    var gc = r.groupChats || 0;
    if (sum) sum.innerHTML = n || r.skipped.length ? '<span>' + N.icon('users', 14) + 'Получателей: <b>' + n + '</b></span>' +
      (gc ? '<span>' + N.icon('usersRound', 14) + 'В групповые чаты: ' + gc + ' — одним сообщением в группу, не в личку</span>' : '') +
      Object.keys(byCh).map(function (ch) { return '<span>' + N.icon(N.channels.icon(ch), 14) + N.channels.title(ch) + ': ' + byCh[ch] + '</span>'; }).join('') +
      (r.skipped.length ? '<span class="is-warn">' + N.icon('shield', 14) + 'Пропустим: ' + r.skipped.length + '</span>' : '') : '<span>Выберите хотя бы одного участника</span>';
    var go = N.$('[data-role="b-go"]', root);
    if (go) go.innerHTML = N.icon('megaphone', 18) + 'Перейти к подтверждению' + (n ? ' (' + n + ')' : '');
  }
  function paintPreview() {
    if (!root) return;
    var r = st.resolved && st.resolved.recipients[0];
    var dlg = r ? (contacts.find(function (c) { return c.id === r.id; }) || { name: r.name, kind: r.isGroup ? 'group' : 'contact' }) : { name: 'Иванов Арман', childName: 'Иванов Тимур', group: '252Р', role: 'parent' };
    var p = N.$('[data-role="b-prev"]', root), f = N.$('[data-role="b-prev-for"]', root);
    if (f) f.textContent = r ? '· для ' + dlg.name : '· пример';
    if (p) p.innerHTML = st.text.trim() ? N.esc(N.api.personalize(st.text, dlg)).replace(/\n/g, '<br>') : '<span class="b-preview__empty">Текст рассылки появится здесь…</span>';
  }

  /* ---------- подтверждение ---------- */
  function confirmSend() {
    var r = st.resolved || { recipients: [], skipped: [] };
    if (!r.recipients.length) { N.toast.info('Выберите хотя бы одного участника', 'users'); return; }
    if (!st.text.trim()) { N.toast.info('Введите текст сообщения рассылки', 'edit'); var ta = N.$('[data-role="b-text"]', root); if (ta) ta.focus(); return; }
    var at = st.when === 'later' ? new Date(st.at) : null;
    if (at && !(at.getTime() > Date.now() + 5000)) { N.toast.info('Время отправки должно быть в будущем', 'clock'); return; }
    var r0 = r.recipients[0], dlg = contacts.find(function (c) { return c.id === r0.id; }) || { name: r0.name, kind: r0.isGroup ? 'group' : 'contact' };
    var gl = r.recipients.filter(function (x) { return x.isGroup; });
    N.modal.open({
      title: 'Подтвердите рассылку', icon: 'megaphone', size: 'md',
      html: '<div class="b-confirm"><div class="b-confirm__stats"><div><b>' + r.recipients.length + '</b><span>получателей</span></div>' +
        '<div><b>' + r.skipped.length + '</b><span>пропустим</span></div><div><b>' + (st.channel === 'auto' ? 'Авто' : N.channels.title(st.channel)) + '</b><span>канал</span></div>' +
        '<div><b>' + (at ? N.esc(N.fmtWhen(at.toISOString())) : 'Сейчас') + '</b><span>отправка</span></div></div>' +
        '<div class="b-preview"><div class="b-preview__label">Так увидит ' + N.esc(dlg.name) + '</div><div class="b-preview__bubble">' + N.esc(N.api.personalize(st.text, dlg)).replace(/\n/g, '<br>') + '</div></div>' +
        (gl.length ? '<p class="b-confirm__groups">' + N.icon('usersRound', 15) + 'В групповой чат: ' + gl.map(function (x) { return '<b>' + N.esc(x.name) + '</b>'; }).join(', ') + ' — одним сообщением в группу, не в личку участникам.</p>' : '') +
        (r.skipped.length ? '<details class="b-confirm__skip"><summary>Кого пропустим (' + r.skipped.length + ')</summary><ul>' + r.skipped.map(function (x) { return '<li>' + N.esc(x.name) + ' — ' + N.esc(x.reason) + '</li>'; }).join('') + '</ul></details>' : '') +
        '</div>',
      foot: '<button type="button" class="btn btn--ghost" data-action="modal-close">Назад</button><button type="button" class="btn btn--primary" data-action="b-send" autofocus>' + N.icon('send', 16) +
        (at ? 'Запланировать' : 'Отправить ' + r.recipients.length) + '</button>',
      onAction: function (a, t, e, h) {
        if (a !== 'b-send') return;
        t.disabled = true;
        N.api.createBroadcast({ direction: N.app.ui.direction, text: st.text, templateId: st.templateId, channel: st.channel, attachments: N.clone(st.attachments),
          contactIds: pickedIds(), groupIds: pickedGroupIds(), scheduledAt: at ? at.toISOString() : null }).then(function (b) {
          h.close();
          N.toast.show({ icon: 'megaphone', title: at ? 'Рассылка запланирована' : 'Рассылка запущена', text: (at ? N.fmtWhen(at.toISOString()) + ' · ' : '') + b.recipientIds.length + ' ' + N.plural(b.recipientIds.length, 'получатель', 'получателя', 'получателей'),
            onClick: function () { N.app.setView('broadcasts'); openHist[b.id] = true; showHist(b.id); } });
          st = fresh(); openHist[b.id] = true;
          render();
        });
      }
    });
  }

  /* ---------- события ---------- */
  function onClick(e) {
    var a = e.target.closest('[data-action]'); if (!a || !root || !root.contains(a) || !st) return;
    if (N.ui.peopleFilter.handle(a, st.f, contacts, { onChange: paintFilter })) return;
    var act = a.dataset.action; if (act.indexOf('b-') !== 0) return;
    switch (act) {
      case 'b-seg': st.seg = a.dataset.seg; N.$$('[data-action="b-seg"]', root).forEach(function (b) { b.setAttribute('aria-selected', String(b === a)); }); paintList(); break;
      case 'b-all':
        if (st.seg === 'groups') visibleGroups().forEach(function (g) { st.pickedGroups[g.id] = true; });
        else visibleContacts().forEach(function (c) { st.picked[c.id] = true; });
        paintList(); resolveSoon(); break;
      case 'b-clear': st.picked = {}; st.pickedGroups = {}; paintList(); resolveSoon(); break;
      case 'b-var': insertVar(a.dataset.v); break;
      case 'b-attach': fileInput.click(); break;
      case 'b-unattach': st.attachments = st.attachments.filter(function (x) { return x.id !== a.dataset.id; }); render(); break;
      case 'b-channel': st.channel = a.dataset.c; N.$$('[data-action="b-channel"]', root).forEach(function (b) { b.setAttribute('aria-checked', String(b === a)); }); paintSummary(); break;
      case 'b-when': st.when = a.dataset.w; render(); break;
      case 'b-confirm': confirmSend(); break;
      case 'b-toggle': openHist[a.dataset.id] = !openHist[a.dataset.id]; N.$('[data-role="b-history"]', root).innerHTML = historyHtml(); break;
      case 'b-cancel': N.api.cancelBroadcast(a.dataset.id).then(function () { N.toast.info('Рассылка отменена', 'x'); render(); }); break;
      case 'b-repeat':
        var b = history.find(function (x) { return x.id === a.dataset.id; });
        if (b) { st = fresh({ text: b.text }); b.contactIds.forEach(function (id) { st.picked[id] = true; }); b.groupIds.forEach(function (id) { st.pickedGroups[id] = true; }); st.channel = b.channel; render(); root.scrollTop = 0; }
        break;
      case 'b-open': N.app.setView('chats'); N.app.openDialog(a.dataset.id); break;
    }
  }

  /** Прокрутить к рассылке в истории (из уведомления). */
  function showHist(id) {
    setTimeout(function () {
      var el = root && N.$('[data-action="b-toggle"][data-id="' + id + '"]', root);
      var card = el && el.closest('.b-hist'); if (!card) return;
      card.scrollIntoView({ behavior: N.prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
      card.classList.add('is-flash'); setTimeout(function () { card.classList.remove('is-flash'); }, 1600);
    }, 250);
  }

  function insertVar(v) {
    var ta = N.$('[data-role="b-text"]', root); if (!ta) return;
    var s = ta.selectionStart || ta.value.length, e2 = ta.selectionEnd || s;
    ta.value = ta.value.slice(0, s) + v + ta.value.slice(e2);
    st.text = ta.value; ta.focus(); ta.setSelectionRange(s + v.length, s + v.length);
    paintPreview();
  }

  function onInput(e) {
    if (!st || !root.contains(e.target)) return;
    var role = e.target.dataset.role;
    if (role === 'b-q') { st.q = e.target.value; paintList(); }
    if (role === 'b-text') { st.text = e.target.value; paintPreview(); }
  }
  function onChange(e) {
    if (!st || !root.contains(e.target)) return;
    var t = e.target;
    if (t.dataset.cid) { st.picked[t.dataset.cid] = t.checked; t.closest('.pick-row').classList.toggle('is-on', t.checked); resolveSoon(); }
    if (t.dataset.gid) { st.pickedGroups[t.dataset.gid] = t.checked; t.closest('.pick-row').classList.toggle('is-on', t.checked); resolveSoon(); }
    if (t.dataset.role === 'b-tpl') {
      st.templateId = t.value;
      var tpl = N.data.broadcastTemplates.find(function (x) { return x.id === t.value; });
      if (tpl) { st.text = tpl.text; N.$('[data-role="b-text"]', root).value = tpl.text; paintPreview(); }
    }
    if (t.dataset.role === 'b-at') st.at = t.value;
  }

  function mount(el) {
    root = el;
    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('change', onChange);
    fileInput = document.createElement('input');
    fileInput.type = 'file'; fileInput.hidden = true; fileInput.accept = 'image/*,video/*,.pdf';
    document.body.appendChild(fileInput);
    fileInput.addEventListener('change', function () {
      Array.prototype.forEach.call(fileInput.files, function (f) {
        var a = { id: N.uid('att'), name: f.name, size: f.size, kind: f.type.indexOf('image/') === 0 ? 'image' : 'file', src: null };
        st.attachments.push(a);
        if (a.kind === 'image') { var r = new FileReader(); r.onload = function () { a.src = r.result; render(); }; r.readAsDataURL(f); }
      });
      fileInput.value = ''; render();
    });
  }

  /** Живое обновление истории (статусы доставки), без перерисовки формы. */
  function refreshHistory() {
    if (!root || N.app.view !== 'broadcasts') return;
    N.api.listBroadcasts(N.app.ui.direction).then(function (h) {
      history = h;
      var el = N.$('[data-role="b-history"]', root); if (el) el.innerHTML = historyHtml();
    });
  }

  N.ui.broadcasts = { mount: mount, render: render, prefill: prefill, refreshHistory: refreshHistory, reset: function () { st = null; } };
})(window.Nexus);
