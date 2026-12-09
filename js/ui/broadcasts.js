/* Nexus — модуль «Рассылки».
   Получатели: контакты (все / студенты / родители / ждут ответа) и группы (свои и автогруппы).
   Категории рассылок, шаблонные рассылки (встроенные и свои), черновики и избранное,
   очистка формы / истории / рассылок.
   Сообщение: переменные {имя} {ученик} {группа} {дата} {куратор}, канал, вложение, отправка сейчас или по расписанию.
   История: статусы «отправлено / доставлено / прочитано / ответили» по каждой рассылке. */
(function (N) {
  'use strict';
  var root = null, contacts = [], groups = { managed: [], auto: [] }, history = [], templates = [], drafts = [];
  var st = null, openHist = {}, fileInput = null;
  var catFilter = 'all', histCat = 'all', draftTab = 'all';

  function fresh(pre) {
    pre = pre || {};
    return {
      seg: pre.groupIds ? 'groups' : 'all', q: '', f: N.ui.peopleFilter.empty(),
      picked: (pre.contactIds || []).reduce(function (o, id) { o[id] = true; return o; }, {}),
      pickedGroups: (pre.groupIds || []).reduce(function (o, id) { o[id] = true; return o; }, {}),
      category: pre.category || '', channel: pre.channel || 'auto', templateId: pre.templateId || '',
      text: pre.text || '', attachments: [], when: pre.when || 'now',
      at: pre.at || N.toLocalInput(Date.now() + 3600000), resolved: null,
      draftId: pre.draftId || null, draftFav: !!pre.draftFav, draftTitle: pre.draftTitle || ''
    };
  }

  function prefill(pre) { st = fresh(pre); }

  /* ---------- справочник категорий ---------- */
  function categories() { return N.data.broadcastCategories || []; }
  function findCat(id) { return categories().find(function (c) { return c.id === id; }) || null; }
  function catBadgeHtml(id) {
    var c = findCat(id);
    if (!c) return '';
    return '<span class="b-cat-badge b-cat--t' + c.tone + '">' + N.icon(c.icon, 12) + N.esc(c.name) + '</span>';
  }

  /* ---------- данные ---------- */
  function load() {
    var dir = N.app.ui.direction;
    return Promise.all([
      N.api.listContacts(dir), N.api.listGroups(dir), N.api.listBroadcasts(dir),
      N.api.listBroadcastTemplates(dir), N.api.listBroadcastDrafts(dir)
    ]).then(function (r) {
      contacts = r[0]; groups = r[1]; history = r[2]; templates = r[3]; drafts = r[4];
    });
  }

  function pickedIds() { return Object.keys(st.picked).filter(function (k) { return st.picked[k]; }); }
  function pickedGroupIds() { return Object.keys(st.pickedGroups).filter(function (k) { return st.pickedGroups[k]; }); }
  function isFormEmpty() {
    return !st.text.trim() && !st.templateId && !st.category && !st.attachments.length && !pickedIds().length && !pickedGroupIds().length && !st.draftId;
  }

  var resolveSoon = N.debounce(function () {
    N.api.resolveRecipients(N.app.ui.direction, pickedIds(), pickedGroupIds()).then(function (r) { st.resolved = r; paintSummary(); paintPreview(); });
  }, 120);

  /* ---------- категории и шаблонные рассылки ---------- */
  function catBarHtml() {
    var cats = categories();
    var allCnt = templates.length;
    return '<section class="b-cat-panel">' +
      '<div class="b-cat-panel__head">' +
      '<h2 class="b-card__title">' + N.icon('folder', 16) + 'Категории и шаблонные рассылки</h2>' +
      '<button type="button" class="btn btn--ghost btn--sm" data-action="b-tpl-new">' + N.icon('plus', 14) + 'Добавить шаблон</button>' +
      '</div>' +
      '<div class="b-cats" role="group" aria-label="Категории рассылок">' +
      '<button type="button" class="b-cat-pill" aria-pressed="' + (catFilter === 'all') + '" data-action="b-cat-filter" data-cat="all">' +
      '<span>Все категории</span><span class="b-cat-pill__n">' + allCnt + '</span></button>' +
      cats.map(function (c) {
        var n = templates.filter(function (t) { return t.category === c.id; }).length;
        return '<button type="button" class="b-cat-pill b-cat--t' + c.tone + '" aria-pressed="' + (catFilter === c.id) + '" data-action="b-cat-filter" data-cat="' + c.id + '">' +
          N.icon(c.icon, 14) + '<span>' + N.esc(c.name) + '</span><span class="b-cat-pill__n">' + n + '</span></button>';
      }).join('') +
      '</div>' +
      '<div class="b-tpl-grid" data-role="b-tpls">' + templatesGridHtml() + '</div>' +
      '</section>';
  }

  function templatesGridHtml() {
    var list = catFilter === 'all' ? templates : templates.filter(function (t) { return t.category === catFilter; });
    if (!list.length) {
      return '<div class="b-tpl-empty">В этой категории пока нет шаблонов. ' +
        '<button type="button" class="link-btn" data-action="b-tpl-new">Создать шаблон</button></div>';
    }
    return list.map(function (t) {
      var on = st.templateId === t.id;
      return '<div class="b-tpl-card' + (on ? ' is-on' : '') + '">' +
        '<div class="b-tpl-card__top">' + catBadgeHtml(t.category) +
        (!t.builtin ? '<span class="b-tpl-card__own">Свой</span>' : '') +
        (!t.builtin ? '<span class="b-tpl-card__tools">' +
          '<button type="button" class="icon-btn icon-btn--xs" data-action="b-tpl-edit" data-id="' + t.id + '" aria-label="Редактировать шаблон" title="Редактировать">' + N.icon('edit', 14) + '</button>' +
          '<button type="button" class="icon-btn icon-btn--xs cp-danger" data-action="b-tpl-del" data-id="' + t.id + '" aria-label="Удалить шаблон" title="Удалить">' + N.icon('trash', 14) + '</button>' +
          '</span>' : '') + '</div>' +
        '<button type="button" class="b-tpl-card__body" data-action="b-tpl-pick" data-id="' + t.id + '">' +
        '<div class="b-tpl-card__name">' + N.esc(t.name) + '</div>' +
        '<div class="b-tpl-card__text">' + N.esc(t.text) + '</div>' +
        '</button></div>';
    }).join('');
  }

  /* ---------- получатели ---------- */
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

  /* ---------- сообщение ---------- */
  function channelSeg() {
    var opts = [['auto', 'Как у контакта', 'sparkles'], ['whatsapp', 'WhatsApp', 'whatsapp'], ['telegram', 'Telegram', 'telegram'], ['nexus', 'Только в Nexus', 'chat']];
    return '<div class="seg-pick">' + opts.map(function (o) {
      return '<button type="button" class="seg-pick__opt" aria-checked="' + (st.channel === o[0]) + '" data-action="b-channel" data-c="' + o[0] + '">' + N.icon(o[2], 15) + o[1] + '</button>';
    }).join('') + '</div>';
  }

  function categoryPickHtml() {
    return '<div class="b-cat-pick">' + categories().map(function (c) {
      var on = st.category === c.id;
      return '<button type="button" class="b-cat-opt b-cat--t' + c.tone + '" aria-checked="' + on + '" data-action="b-cat-set" data-cat="' + c.id + '">' +
        N.icon(c.icon, 13) + N.esc(c.name) + '</button>';
    }).join('') + '</div>';
  }

  function templateSelectOptions() {
    var cats = categories(), used = {};
    var out = '<option value="">Без шаблона — свой текст</option>';
    cats.forEach(function (c) {
      var items = templates.filter(function (t) { return t.category === c.id; });
      if (!items.length) return;
      out += '<optgroup label="' + N.esc(c.name) + '">' + items.map(function (t) {
        used[t.id] = true;
        return '<option value="' + t.id + '"' + (st.templateId === t.id ? ' selected' : '') + '>' + N.esc(t.name) + (t.builtin ? '' : ' (свой)') + '</option>';
      }).join('') + '</optgroup>';
    });
    var rest = templates.filter(function (t) { return !used[t.id]; });
    if (rest.length) {
      out += rest.map(function (t) {
        return '<option value="' + t.id + '"' + (st.templateId === t.id ? ' selected' : '') + '>' + N.esc(t.name) + '</option>';
      }).join('');
    }
    return out;
  }

  function composeHtml() {
    return '<div class="b-card" data-role="b-compose">' +
      '<div class="b-card__head"><h2 class="b-card__title">' + N.icon('edit', 16) + 'Сообщение</h2>' +
      (st.draftId ? '<span class="b-draft-tag' + (st.draftFav ? ' is-fav' : '') + '">' + N.icon(st.draftFav ? 'starFill' : 'bookmark', 12) +
        (st.draftFav ? 'Избранный черновик' : 'Черновик') +
        '<button type="button" class="b-draft-tag__x" data-action="b-draft-detach" aria-label="Отвязать черновик" title="Новый черновик">' + N.icon('x', 11) + '</button></span>' : '') +
      '<button type="button" class="btn btn--ghost btn--sm b-card__clear" data-action="b-reset-form">Очистить форму</button></div>' +
      '<div class="field"><span>Категория рассылки</span>' + categoryPickHtml() + '</div>' +
      '<label class="field" for="b_tpl"><span>Шаблонная рассылка <span class="field__hint">готовые и свои шаблоны с переменными</span></span>' +
      '<select class="input input--sm" id="b_tpl" data-role="b-tpl">' + templateSelectOptions() + '</select></label>' +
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
      '<div class="b-draft-bar">' +
      '<button type="button" class="btn btn--ghost btn--sm" data-action="b-save-draft">' + N.icon('bookmark', 14) + (st.draftId ? 'Обновить черновик' : 'В черновик') + '</button>' +
      '<button type="button" class="btn btn--ghost btn--sm b-fav-btn' + (st.draftFav ? ' is-fav' : '') + '" data-action="b-save-fav">' + N.icon(st.draftFav ? 'starFill' : 'star', 14) + (st.draftFav ? 'В избранном' : 'В избранное') + '</button>' +
      '<button type="button" class="btn btn--ghost btn--sm" data-action="b-save-tpl">' + N.icon('plus', 14) + 'Как шаблон</button>' +
      '</div>' +
      '<button type="button" class="btn btn--primary btn--lg btn--block" data-action="b-confirm" data-role="b-go">' + N.icon('megaphone', 18) + 'Перейти к подтверждению</button></div>';
  }

  /* ---------- черновики и избранное ---------- */
  function draftsSectionHtml() {
    var favCount = drafts.filter(function (d) { return d.favorite; }).length;
    var list = draftTab === 'fav' ? drafts.filter(function (d) { return d.favorite; }) : drafts;
    var body = !list.length
      ? '<div class="module__empty">' + (draftTab === 'fav'
        ? 'В избранном пока пусто. Нажмите на звёздочку у черновика или в форме рассылки, чтобы сохранить сюда важные заготовки.'
        : 'Черновиков пока нет. Нажмите «В черновик» или «В избранное» в форме сообщения, чтобы сохранить рассылку.') + '</div>'
      : '<div class="b-draft-grid">' + list.map(function (d) {
        var rcpt = (d.contactIds || []).length, grp = (d.groupIds || []).length;
        var rcptLabel = [];
        if (rcpt) rcptLabel.push(rcpt + ' ' + N.plural(rcpt, 'контакт', 'контакта', 'контактов'));
        if (grp) rcptLabel.push(grp + ' ' + N.plural(grp, 'группа', 'группы', 'групп'));
        var active = st.draftId === d.id;
        return '<article class="b-draft' + (d.favorite ? ' is-fav' : '') + (active ? ' is-active' : '') + '">' +
          '<div class="b-draft__top">' +
          '<button type="button" class="icon-btn icon-btn--xs b-star' + (d.favorite ? ' is-fav' : '') + '" data-action="b-draft-fav" data-id="' + d.id + '" aria-pressed="' + (!!d.favorite) + '" aria-label="' + (d.favorite ? 'Убрать из избранного' : 'В избранное') + '" title="' + (d.favorite ? 'Убрать из избранного' : 'В избранное') + '">' + N.icon(d.favorite ? 'starFill' : 'star', 16) + '</button>' +
          '<div class="b-draft__title">' + N.esc(d.title || 'Черновик рассылки') + '</div>' +
          catBadgeHtml(d.category) +
          '</div>' +
          '<div class="b-draft__text">' + (d.text && d.text.trim() ? N.esc(d.text) : '<span class="b-draft__empty-text">Без текста</span>') + '</div>' +
          '<div class="b-draft__foot">' +
          '<div class="b-draft__meta"><span>' + (rcptLabel.length ? rcptLabel.join(' · ') : 'Получатели не выбраны') + '</span>' +
          '<span>' + (d.channel === 'auto' ? 'канал контакта' : N.channels.title(d.channel)) + '</span>' +
          '<span>' + N.esc(N.fmtWhen(d.updatedAt || d.createdAt)) + '</span></div>' +
          '<div class="b-draft__actions">' +
          '<button type="button" class="btn btn--ghost btn--sm" data-action="b-draft-load" data-id="' + d.id + '">' + N.icon('edit', 13) + 'Открыть</button>' +
          '<button type="button" class="icon-btn icon-btn--xs cp-danger" data-action="b-draft-del" data-id="' + d.id + '" aria-label="Удалить черновик" title="Удалить">' + N.icon('trash', 15) + '</button>' +
          '</div></div></article>';
      }).join('') + '</div>';

    return '<div class="module__sec-head">' +
      '<h2 class="module__h2">' + N.icon('bookmark', 15) + 'Черновики и избранное <span>' + drafts.length + '</span></h2>' +
      '<div class="b-sec-tools">' +
      '<div class="b-subtabs" role="tablist">' +
      '<button type="button" class="b-subtab" role="tab" aria-selected="' + (draftTab === 'all') + '" data-action="b-draft-tab" data-tab="all">Все черновики <span>' + drafts.length + '</span></button>' +
      '<button type="button" class="b-subtab" role="tab" aria-selected="' + (draftTab === 'fav') + '" data-action="b-draft-tab" data-tab="fav">' + N.icon('starFill', 12) + 'Избранное <span>' + favCount + '</span></button>' +
      '</div>' +
      (drafts.length ? '<button type="button" class="btn btn--ghost btn--sm btn--danger-text" data-action="b-clear-drafts">' + N.icon('trash', 13) + 'Очистить</button>' : '') +
      '</div></div>' + body;
  }

  /* ---------- история рассылок ---------- */
  function statusChip(b) {
    var m = { sending: ['Отправляется…', 'is-progress'], done: ['Отправлена', 'is-done'], scheduled: ['Запланирована на ' + N.fmtWhen(b.scheduledAt), 'is-sched'], cancelled: ['Отменена', 'is-cancel'] }[b.status] || [b.status, ''];
    return '<span class="b-status ' + m[1] + '">' + N.esc(m[0]) + '</span>';
  }
  function bar(label, n, total, cls) {
    var p = total ? Math.round(n / total * 100) : 0;
    return '<div class="b-bar ' + (cls || '') + '"><div class="b-bar__top"><span>' + label + '</span><b>' + n + '</b></div><div class="b-bar__track"><i style="width:' + p + '%"></i></div></div>';
  }
  function histCatsHtml() {
    if (!history.length) return '';
    var cats = categories();
    return '<div class="b-hist-cats" role="group" aria-label="Фильтр истории по категориям">' +
      '<button type="button" class="b-cat-pill b-cat-pill--sm" aria-pressed="' + (histCat === 'all') + '" data-action="b-hist-cat" data-cat="all">Все <span class="b-cat-pill__n">' + history.length + '</span></button>' +
      cats.map(function (c) {
        var n = history.filter(function (b) { return b.category === c.id; }).length;
        if (!n && histCat !== c.id) return '';
        return '<button type="button" class="b-cat-pill b-cat-pill--sm b-cat--t' + c.tone + '" aria-pressed="' + (histCat === c.id) + '" data-action="b-hist-cat" data-cat="' + c.id + '">' +
          N.icon(c.icon, 12) + N.esc(c.name) + ' <span class="b-cat-pill__n">' + n + '</span></button>';
      }).join('') + '</div>';
  }
  function historyHtml() {
    if (!history.length) return '<div class="module__empty">В этом направлении рассылок пока не было.</div>';
    var list = histCat === 'all' ? history : history.filter(function (b) { return b.category === histCat; });
    if (!list.length) return '<div class="module__empty">В этой категории рассылок пока не было.</div>';
    return list.map(function (b) {
      var s = b.stats, open = !!openHist[b.id];
      return '<article class="b-hist' + (open ? ' is-open' : '') + '">' +
        '<div class="b-hist__head"><div class="b-hist__main"><div class="b-hist__title">' + N.esc(b.title || 'Рассылка') + '</div>' +
        '<div class="b-hist__meta">' + statusChip(b) + catBadgeHtml(b.category) +
        '<span>' + N.esc(N.fmtWhen(b.createdAt)) + '</span><span>' + N.esc(N.app.staffName(b.createdBy)) + '</span>' +
        '<span>' + (b.channel === 'auto' ? 'канал контакта' : N.channels.title(b.channel)) + '</span></div></div>' +
        '<div class="b-hist__actions">' + (b.status === 'scheduled' ? '<button type="button" class="btn btn--ghost btn--sm" data-action="b-cancel" data-id="' + b.id + '">Отменить</button>' : '') +
        '<button type="button" class="icon-btn icon-btn--xs b-star" data-action="b-hist-fav" data-id="' + b.id + '" aria-label="Сохранить в избранное" title="Сохранить в избранное">' + N.icon('star', 16) + '</button>' +
        '<button type="button" class="btn btn--ghost btn--sm" data-action="b-repeat" data-id="' + b.id + '">' + N.icon('refresh', 14) + 'Повторить</button>' +
        '<button type="button" class="icon-btn icon-btn--xs cp-danger" data-action="b-del-hist" data-id="' + b.id + '" aria-label="Удалить из истории" title="Удалить">' + N.icon('trash', 15) + '</button>' +
        '<button type="button" class="icon-btn icon-btn--xs" data-action="b-toggle" data-id="' + b.id + '" aria-expanded="' + open + '" aria-label="Подробнее">' + N.icon(open ? 'chevronUp' : 'chevronDown', 18) + '</button></div></div>' +
        '<div class="b-bars">' + bar('Отправлено', s.sent, s.total) + bar('Доставлено', s.delivered, s.total) + bar('Прочитано', s.read, s.total, 'is-read') + bar('Ответили', s.replied, s.total, 'is-reply') +
        (s.skipped ? '<div class="b-skip">' + N.icon('shield', 13) + 'Пропущено (данные обезличены): ' + s.skipped + '</div>' : '') + '</div>' +
        (open ? '<div class="b-hist__body"><div class="b-hist__text">' + N.esc(b.text) + '</div><div class="b-hist__rcpt">' + b.recipientIds.map(function (id) {
          return '<button type="button" class="tag-chip b-rcpt" data-action="b-open" data-id="' + id + '">' + N.esc(N.api.contactName(id)) + '</button>';
        }).join('') + '</div></div>' : '') + '</article>';
    }).join('');
  }

  function historySectionHtml() {
    return '<div class="module__sec-head">' +
      '<h2 class="module__h2">История рассылок <span data-role="b-hist-count">' + history.length + '</span></h2>' +
      (history.length ? '<button type="button" class="btn btn--ghost btn--sm btn--danger-text" data-action="b-clear-history">' + N.icon('trash', 14) + 'Очистить историю</button>' : '') +
      '</div>' +
      '<div data-role="b-hist-cats">' + histCatsHtml() + '</div>' +
      '<div data-role="b-history">' + historyHtml() + '</div>';
  }

  /* ---------- рендер ---------- */
  function render(el) {
    root = el || root; if (!root) return;
    if (!st) st = fresh();
    load().then(function () {
      root.innerHTML = '<div class="module">' +
        '<header class="module__head"><div><h1 class="module__title">' + N.icon('megaphone', 22) + 'Рассылки</h1>' +
        '<p class="module__sub">Одно сообщение сразу многим: студентам, родителям, группам · ' + N.esc(N.app.dirTitle(N.app.ui.direction)) + '</p></div>' +
        '<div class="module__head-actions">' +
        '<button type="button" class="btn btn--ghost btn--sm btn--danger-text" data-action="b-clear-all">' + N.icon('trash', 14) + 'Очистить рассылки</button>' +
        '<span class="wa-mode" data-role="wa-mode"></span></div></header>' +
        '<div data-role="b-cat-wrap">' + catBarHtml() + '</div>' +
        '<div class="b-grid">' +
        '<div class="b-card b-card--rcpt"><h2 class="b-card__title">' + N.icon('users', 16) + 'Получатели <span class="b-card__count" data-role="b-count"></span></h2>' + segTabs() +
        '<div class="b-rcpt-tools"><div class="pop-search">' + N.icon('search', 16) + '<input type="text" class="pop-search__input" data-role="b-q" placeholder="Поиск по ФИО, группе, ученику" value="' + N.esc(st.q) + '"></div>' +
        N.ui.peopleFilter.button(st.f).replace('class="filters-btn', 'data-role="b-fbtn" class="filters-btn') +
        '<button type="button" class="btn btn--ghost btn--sm" data-action="b-all">Выбрать видимых</button><button type="button" class="btn btn--ghost btn--sm" data-action="b-clear">Очистить</button></div>' +
        '<div class="filter-chips b-fchips" data-role="b-fchips">' + N.ui.peopleFilter.chips(st.f) + '</div>' +
        '<div class="pick-list b-list" data-role="b-list">' + recipientsHtml() + '</div></div>' +
        composeHtml() + '</div>' +
        '<section class="module__section" data-role="b-drafts-sec">' + draftsSectionHtml() + '</section>' +
        '<section class="module__section" data-role="b-hist-sec">' + historySectionHtml() + '</section></div>';
      N.api.getIntegrations().then(function (it) {
        var m = N.$('[data-role="wa-mode"]', root); if (!m) return;
        m.innerHTML = N.icon('whatsapp', 14) + (it.whatsapp.mode === 'live' ? 'WhatsApp Business · реальная доставка' : 'WhatsApp · режим симуляции');
        m.classList.toggle('is-live', it.whatsapp.mode === 'live');
      });
      resolveSoon();
    });
  }

  function paintList() { var l = root && N.$('[data-role="b-list"]', root); if (l) l.innerHTML = recipientsHtml(); }
  function paintCats() { var w = root && N.$('[data-role="b-cat-wrap"]', root); if (w) w.innerHTML = catBarHtml(); }
  function paintDrafts() { var w = root && N.$('[data-role="b-drafts-sec"]', root); if (w) w.innerHTML = draftsSectionHtml(); }
  function paintHistSec() { var w = root && N.$('[data-role="b-hist-sec"]', root); if (w) w.innerHTML = historySectionHtml(); }
  function paintCompose() {
    var c = root && N.$('[data-role="b-compose"]', root);
    if (!c) return;
    c.outerHTML = composeHtml();
    paintSummary();
    paintPreview();
  }
  function paintFilter() {
    if (!root) return;
    var b = N.$('[data-role="b-fbtn"]', root), c = N.$('[data-role="b-fchips"]', root);
    if (b) N.ui.peopleFilter.syncButton(b, st.f);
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

  /* ---------- модальные окна: шаблон и очистка ---------- */
  function openTemplateModal(tpl, init) {
    init = init || {};
    var cats = categories();
    var curCat = (tpl && tpl.category) || init.category || (catFilter !== 'all' ? catFilter : cats[0].id);
    var curCh = (tpl && tpl.channel) || init.channel || 'auto';
    var curName = (tpl && tpl.name) || '';
    var curText = (tpl && tpl.text) || init.text || '';
    N.modal.open({
      title: tpl ? 'Редактировать шаблон' : 'Новый шаблон рассылки', icon: 'folder', size: 'md',
      html: '<form class="form-grid" id="bTplForm">' +
        '<label class="field field--wide"><span>Название шаблона</span>' +
        '<input type="text" class="input" name="name" maxlength="80" placeholder="Например: Напоминание о защите проекта" value="' + N.esc(curName) + '" required autofocus></label>' +
        '<label class="field"><span>Категория</span><select class="input" name="category">' +
        cats.map(function (c) { return '<option value="' + c.id + '"' + (c.id === curCat ? ' selected' : '') + '>' + N.esc(c.name) + '</option>'; }).join('') +
        '</select></label>' +
        '<label class="field"><span>Канал по умолчанию</span><select class="input" name="channel">' +
        [['auto', 'Как у контакта'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram'], ['nexus', 'Только в Nexus']].map(function (o) {
          return '<option value="' + o[0] + '"' + (o[0] === curCh ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select></label>' +
        '<label class="field field--wide"><span>Текст шаблонной рассылки</span>' +
        '<textarea class="input" name="text" rows="5" placeholder="Здравствуйте, {имя}! …" required>' + N.esc(curText) + '</textarea></label>' +
        '<div class="field--wide b-vars">' + ['{имя}', '{ученик}', '{группа}', '{дата}', '{куратор}'].map(function (v) {
          return '<button type="button" class="chip" data-action="tpl-var" data-v="' + v + '">' + v + '</button>';
        }).join('') + '</div></form>',
      foot: '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>' +
        '<button type="submit" form="bTplForm" class="btn btn--primary">' + N.icon('check', 16) + (tpl ? 'Сохранить' : 'Добавить шаблон') + '</button>',
      onAction: function (a, t, e, h) {
        if (a === 'tpl-var') {
          var ta = N.$('textarea[name="text"]', h.body); if (!ta) return;
          var s = ta.selectionStart || ta.value.length, e2 = ta.selectionEnd || s;
          ta.value = ta.value.slice(0, s) + t.dataset.v + ta.value.slice(e2);
          ta.focus(); ta.setSelectionRange(s + t.dataset.v.length, s + t.dataset.v.length);
        }
      },
      onSubmit: function (form, h) {
        var fd = new FormData(form);
        var name = String(fd.get('name') || '').trim(), text = String(fd.get('text') || '').trim();
        var category = String(fd.get('category') || cats[0].id), channel = String(fd.get('channel') || 'auto');
        if (!name || !text) { N.toast.info('Заполните название и текст шаблона', 'edit'); return; }
        var req = tpl
          ? N.api.updateBroadcastTemplate(tpl.id, { name: name, category: category, text: text, channel: channel })
          : N.api.addBroadcastTemplate({ direction: N.app.ui.direction, name: name, category: category, text: text, channel: channel });
        req.then(function (saved) {
          h.close();
          if (catFilter !== 'all' && catFilter !== category) catFilter = category;
          N.api.listBroadcastTemplates(N.app.ui.direction).then(function (list) {
            templates = list;
            if (!tpl && saved && !st.text.trim()) {
              st.templateId = saved.id; st.text = saved.text; st.category = saved.category; st.channel = saved.channel || 'auto';
            }
            paintCats(); paintCompose();
            N.toast.info(tpl ? 'Шаблон обновлён' : 'Шаблон рассылки добавлен', 'folder');
          });
        });
      }
    });
  }

  function openClearAllModal() {
    var hasForm = !isFormEmpty(), hasHist = history.length > 0, hasDrafts = drafts.length > 0;
    if (!hasForm && !hasHist && !hasDrafts) {
      N.toast.info('Рассылки уже очищены', 'check');
      return;
    }
    var favCnt = drafts.filter(function (d) { return d.favorite; }).length;
    N.modal.open({
      title: 'Очистить рассылки', icon: 'trash', size: 'sm',
      html: '<form class="b-clear-opts" id="bClearForm">' +
        '<p class="modal__text">Выберите, что нужно очистить в направлении «' + N.esc(N.app.dirTitle(N.app.ui.direction)) + '»:</p>' +
        (hasForm ? '<label class="consent"><input type="checkbox" name="form" checked><span class="check-row__box">' + N.icon('check', 14) + '</span><span><b>Текущая форма рассылки</b><br>Сбросить выбранных получателей, текст и шаблон</span></label>' : '') +
        (hasHist ? '<label class="consent"><input type="checkbox" name="history" checked><span class="check-row__box">' + N.icon('check', 14) + '</span><span><b>История рассылок (' + history.length + ')</b><br>Удалить список отправленных и запланированных рассылок</span></label>' : '') +
        (hasDrafts ? '<label class="consent"><input type="checkbox" name="drafts"' + (!hasForm && !hasHist ? ' checked' : '') + '><span class="check-row__box">' + N.icon('check', 14) + '</span><span><b>Черновики (' + drafts.length + ')</b><br>' + (favCnt ? 'Включая избранные (' + favCnt + ') — отметьте, если нужно удалить все' : 'Удалить сохранённые черновики') + '</span></label>' : '') +
        '</form>',
      foot: '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>' +
        '<button type="submit" form="bClearForm" class="btn btn--danger">' + N.icon('trash', 15) + 'Очистить</button>',
      onSubmit: function (form, h) {
        var fd = new FormData(form), dir = N.app.ui.direction;
        var doForm = !!fd.get('form'), doHist = !!fd.get('history'), doDrafts = !!fd.get('drafts');
        if (!doForm && !doHist && !doDrafts) { N.toast.info('Выберите хотя бы один пункт', 'info'); return; }
        var jobs = [];
        if (doHist) jobs.push(N.api.clearBroadcasts(dir));
        if (doDrafts) jobs.push(N.api.clearBroadcastDrafts(dir, false));
        Promise.all(jobs).then(function () {
          h.close();
          if (doForm) st = fresh();
          if (doDrafts && st.draftId) { st.draftId = null; st.draftFav = false; }
          if (doHist) { openHist = {}; histCat = 'all'; }
          N.toast.info('Рассылки очищены', 'trash');
          render();
        });
      }
    });
  }

  /* ---------- сохранение черновика / избранного ---------- */
  function saveCurrentDraft(asFavorite) {
    if (!st.text.trim() && !pickedIds().length && !pickedGroupIds().length) {
      N.toast.info('Введите текст или выберите получателей, чтобы сохранить черновик', 'bookmark');
      return;
    }
    var fav = asFavorite === 'toggle' ? !st.draftFav : (asFavorite === true ? true : st.draftFav);
    var tpl = templates.find(function (x) { return x.id === st.templateId; });
    var title = st.draftTitle || (tpl && st.text.trim() === tpl.text.trim() ? tpl.name : '');
    N.api.saveBroadcastDraft({
      id: st.draftId || null, direction: N.app.ui.direction, title: title,
      category: st.category, text: st.text, templateId: st.templateId, channel: st.channel,
      contactIds: pickedIds(), groupIds: pickedGroupIds(), when: st.when, at: st.at, favorite: fav
    }).then(function (d) {
      var updated = !!st.draftId;
      st.draftId = d.id; st.draftFav = !!d.favorite; st.draftTitle = d.title;
      N.api.listBroadcastDrafts(N.app.ui.direction).then(function (list) {
        drafts = list;
        paintCompose(); paintDrafts();
        if (asFavorite === 'toggle') N.toast.info(d.favorite ? 'Добавлено в избранное' : 'Убрано из избранного', d.favorite ? 'starFill' : 'star');
        else N.toast.info(updated ? 'Черновик обновлён' : 'Сохранено в черновики', 'bookmark');
      });
    });
  }

  /* ---------- подтверждение отправки ---------- */
  function confirmSend() {
    var r = st.resolved || { recipients: [], skipped: [] };
    if (!r.recipients.length) { N.toast.info('Выберите хотя бы одного участника', 'users'); return; }
    if (!st.text.trim()) { N.toast.info('Введите текст сообщения рассылки', 'edit'); var ta = N.$('[data-role="b-text"]', root); if (ta) ta.focus(); return; }
    var at = st.when === 'later' ? new Date(st.at) : null;
    if (at && !(at.getTime() > Date.now() + 5000)) { N.toast.info('Время отправки должно быть в будущем', 'clock'); return; }
    var r0 = r.recipients[0], dlg = contacts.find(function (c) { return c.id === r0.id; }) || { name: r0.name, kind: r0.isGroup ? 'group' : 'contact' };
    var gl = r.recipients.filter(function (x) { return x.isGroup; });
    var cat = findCat(st.category);
    N.modal.open({
      title: 'Подтвердите рассылку', icon: 'megaphone', size: 'md',
      html: '<div class="b-confirm">' +
        (cat ? '<div class="b-confirm__cat">' + catBadgeHtml(cat.id) + '</div>' : '') +
        '<div class="b-confirm__stats"><div><b>' + r.recipients.length + '</b><span>' + N.plural(r.recipients.length, 'получатель', 'получателя', 'получателей') + '</span></div>' +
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
        var sentDraftId = st.draftId && !st.draftFav ? st.draftId : null;
        N.api.createBroadcast({ direction: N.app.ui.direction, text: st.text, category: st.category, templateId: st.templateId, channel: st.channel, attachments: N.clone(st.attachments),
          contactIds: pickedIds(), groupIds: pickedGroupIds(), scheduledAt: at ? at.toISOString() : null }).then(function (b) {
          var after = sentDraftId ? N.api.deleteBroadcastDraft(sentDraftId) : Promise.resolve();
          after.then(function () {
            h.close();
            N.toast.show({ icon: 'megaphone', title: at ? 'Рассылка запланирована' : 'Рассылка запущена', text: (at ? N.fmtWhen(at.toISOString()) + ' · ' : '') + b.recipientIds.length + ' ' + N.plural(b.recipientIds.length, 'получатель', 'получателя', 'получателей'),
              onClick: function () { N.app.setView('broadcasts'); openHist[b.id] = true; showHist(b.id); } });
            st = fresh(); openHist[b.id] = true;
            render();
          });
        });
      }
    });
  }

  /* ---------- события ---------- */
  function onClick(e) {
    if (N.app.view !== 'broadcasts') return;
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
      case 'b-reset-form':
        if (isFormEmpty()) { N.toast.info('Форма уже пуста', 'info'); break; }
        st = fresh(); paintList(); paintCats(); paintCompose(); paintDrafts(); resolveSoon();
        N.toast.info('Форма рассылки очищена', 'trash');
        break;
      case 'b-clear-all': openClearAllModal(); break;
      case 'b-cat-filter':
        catFilter = a.dataset.cat;
        paintCats();
        break;
      case 'b-cat-set':
        st.category = st.category === a.dataset.cat ? '' : a.dataset.cat;
        N.$$('[data-action="b-cat-set"]', root).forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.cat === st.category)); });
        break;
      case 'b-tpl-pick':
        var tp = templates.find(function (x) { return x.id === a.dataset.id; });
        if (tp) {
          st.templateId = tp.id; st.text = tp.text; st.category = tp.category || st.category;
          if (tp.channel && tp.channel !== 'auto') st.channel = tp.channel;
          paintCats(); paintCompose();
          N.toast.info('Шаблон «' + tp.name + '» применён', 'folder');
        }
        break;
      case 'b-tpl-new': openTemplateModal(null); break;
      case 'b-tpl-edit':
        var te = templates.find(function (x) { return x.id === a.dataset.id; });
        if (te && !te.builtin) openTemplateModal(te);
        break;
      case 'b-tpl-del':
        var td = templates.find(function (x) { return x.id === a.dataset.id; });
        if (!td || td.builtin) break;
        N.modal.confirm({
          title: 'Удалить шаблон?', icon: 'trash', danger: true, okLabel: 'Удалить',
          text: 'Шаблон «' + td.name + '» будет удалён.',
          onOk: function () {
            N.api.deleteBroadcastTemplate(td.id).then(function () {
              if (st.templateId === td.id) st.templateId = '';
              N.api.listBroadcastTemplates(N.app.ui.direction).then(function (list) {
                templates = list; paintCats(); paintCompose();
                N.toast.info('Шаблон удалён', 'trash');
              });
            });
          }
        });
        break;
      case 'b-save-tpl':
        openTemplateModal(null, { text: st.text, category: st.category, channel: st.channel });
        break;
      case 'b-save-draft': saveCurrentDraft(false); break;
      case 'b-save-fav': saveCurrentDraft('toggle'); break;
      case 'b-draft-detach':
        st.draftId = null; st.draftFav = false; st.draftTitle = '';
        paintCompose(); paintDrafts();
        break;
      case 'b-draft-tab':
        draftTab = a.dataset.tab;
        paintDrafts();
        break;
      case 'b-draft-fav':
        N.api.toggleFavBroadcastDraft(a.dataset.id).then(function (d) {
          if (!d) return;
          if (st.draftId === d.id) { st.draftFav = !!d.favorite; paintCompose(); }
          N.api.listBroadcastDrafts(N.app.ui.direction).then(function (list) {
            drafts = list; paintDrafts();
            N.toast.info(d.favorite ? 'Добавлено в избранное' : 'Убрано из избранного', d.favorite ? 'starFill' : 'star');
          });
        });
        break;
      case 'b-draft-load':
        var dr = drafts.find(function (x) { return x.id === a.dataset.id; });
        if (!dr) break;
        st = fresh({
          contactIds: dr.contactIds, groupIds: dr.groupIds, category: dr.category, templateId: dr.templateId,
          text: dr.text, channel: dr.channel, when: dr.when, at: dr.at,
          draftId: dr.id, draftFav: dr.favorite, draftTitle: dr.title
        });
        paintCats(); paintList(); paintCompose(); paintDrafts(); resolveSoon();
        root.scrollTop = 0;
        N.toast.info('Черновик загружен в редактор', dr.favorite ? 'starFill' : 'bookmark');
        break;
      case 'b-draft-del':
        N.api.deleteBroadcastDraft(a.dataset.id).then(function () {
          if (st.draftId === a.dataset.id) { st.draftId = null; st.draftFav = false; st.draftTitle = ''; paintCompose(); }
          N.api.listBroadcastDrafts(N.app.ui.direction).then(function (list) {
            drafts = list; paintDrafts();
            N.toast.info('Черновик удалён', 'trash');
          });
        });
        break;
      case 'b-clear-drafts':
        var keepFav = draftTab === 'all' && drafts.some(function (x) { return x.favorite; }) && drafts.some(function (x) { return !x.favorite; });
        N.modal.confirm({
          title: keepFav ? 'Очистить обычные черновики?' : 'Очистить все черновики?', icon: 'trash', danger: true, okLabel: 'Очистить',
          text: keepFav ? 'Избранные черновики останутся, остальные будут удалены.' : 'Все черновики текущего направления будут удалены.',
          onOk: function () {
            N.api.clearBroadcastDrafts(N.app.ui.direction, keepFav).then(function () {
              N.api.listBroadcastDrafts(N.app.ui.direction).then(function (list) {
                drafts = list;
                if (st.draftId && !drafts.some(function (x) { return x.id === st.draftId; })) { st.draftId = null; st.draftFav = false; paintCompose(); }
                paintDrafts();
                N.toast.info('Черновики очищены', 'trash');
              });
            });
          }
        });
        break;
      case 'b-var': insertVar(a.dataset.v); break;
      case 'b-attach': fileInput.click(); break;
      case 'b-unattach': st.attachments = st.attachments.filter(function (x) { return x.id !== a.dataset.id; }); paintCompose(); break;
      case 'b-channel': st.channel = a.dataset.c; N.$$('[data-action="b-channel"]', root).forEach(function (b) { b.setAttribute('aria-checked', String(b === a)); }); paintSummary(); break;
      case 'b-when': st.when = a.dataset.w; paintCompose(); break;
      case 'b-confirm': confirmSend(); break;
      case 'b-hist-cat': histCat = a.dataset.cat; paintHistSec(); break;
      case 'b-toggle': openHist[a.dataset.id] = !openHist[a.dataset.id]; N.$('[data-role="b-history"]', root).innerHTML = historyHtml(); break;
      case 'b-cancel': N.api.cancelBroadcast(a.dataset.id).then(function () { N.toast.info('Рассылка отменена', 'x'); refreshHistory(); }); break;
      case 'b-del-hist':
        N.api.deleteBroadcast(a.dataset.id).then(function () {
          delete openHist[a.dataset.id];
          N.toast.info('Рассылка удалена из истории', 'trash');
          refreshHistory();
        });
        break;
      case 'b-clear-history':
        N.modal.confirm({
          title: 'Очистить историю рассылок?', icon: 'trash', danger: true, okLabel: 'Очистить',
          text: 'Все записи истории рассылок (' + history.length + ') в этом направлении будут удалены. Сообщения в чатах останутся.',
          onOk: function () {
            N.api.clearBroadcasts(N.app.ui.direction).then(function () {
              openHist = {}; histCat = 'all';
              N.toast.info('История рассылок очищена', 'trash');
              refreshHistory();
            });
          }
        });
        break;
      case 'b-hist-fav':
        var bh = history.find(function (x) { return x.id === a.dataset.id; });
        if (!bh) break;
        N.api.saveBroadcastDraft({
          direction: N.app.ui.direction, title: bh.title, category: bh.category || '', text: bh.text,
          templateId: bh.templateId || '', channel: bh.channel || 'auto',
          contactIds: bh.contactIds || [], groupIds: bh.groupIds || [], favorite: true
        }).then(function () {
          N.api.listBroadcastDrafts(N.app.ui.direction).then(function (list) {
            drafts = list; paintDrafts();
            N.toast.info('Рассылка сохранена в избранное', 'starFill');
          });
        });
        break;
      case 'b-repeat':
        var b = history.find(function (x) { return x.id === a.dataset.id; });
        if (b) {
          st = fresh({ text: b.text, category: b.category || '', templateId: b.templateId || '', channel: b.channel || 'auto', contactIds: b.contactIds, groupIds: b.groupIds });
          paintCats(); paintList(); paintCompose(); paintDrafts(); resolveSoon();
          root.scrollTop = 0;
        }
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
    if (N.app.view !== 'broadcasts' || !st || !root.contains(e.target)) return;
    var role = e.target.dataset.role;
    if (role === 'b-q') { st.q = e.target.value; paintList(); }
    if (role === 'b-text') { st.text = e.target.value; paintPreview(); }
  }
  function onChange(e) {
    if (N.app.view !== 'broadcasts' || !st || !root.contains(e.target)) return;
    var t = e.target;
    if (t.dataset.cid) { st.picked[t.dataset.cid] = t.checked; t.closest('.pick-row').classList.toggle('is-on', t.checked); resolveSoon(); }
    if (t.dataset.gid) { st.pickedGroups[t.dataset.gid] = t.checked; t.closest('.pick-row').classList.toggle('is-on', t.checked); resolveSoon(); }
    if (t.dataset.role === 'b-tpl') {
      st.templateId = t.value;
      var tpl = templates.find(function (x) { return x.id === t.value; });
      if (tpl) {
        st.text = tpl.text;
        if (tpl.category) st.category = tpl.category;
        if (tpl.channel && tpl.channel !== 'auto') st.channel = tpl.channel;
        paintCats(); paintCompose();
      } else {
        paintCats();
      }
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
        if (a.kind === 'image') { var r = new FileReader(); r.onload = function () { a.src = r.result; paintCompose(); }; r.readAsDataURL(f); }
      });
      fileInput.value = ''; paintCompose();
    });
  }

  /** Живое обновление истории (статусы доставки), без перерисовки формы. */
  function refreshHistory() {
    if (!root || N.app.view !== 'broadcasts') return;
    N.api.listBroadcasts(N.app.ui.direction).then(function (h) {
      history = h;
      paintHistSec();
    });
  }

  N.ui.broadcasts = { mount: mount, render: render, prefill: prefill, refreshHistory: refreshHistory, reset: function () { st = null; catFilter = 'all'; histCat = 'all'; draftTab = 'all'; } };
})(window.Nexus);
