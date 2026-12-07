/* Nexus — правая панель контакта: учёба (просмотр/редактирование), лид, ответственный, комментарии кураторов.
   Курс и роль показываются здесь, а не селектами в шапке чата.
   ДОПУЩЕНИЕ: блок пробного занятия убран полностью, как просил заказчик. */
(function (N) {
  'use strict';
  var root, d = null, editing = false;

  function mount(el) {
    root = el;
    root.addEventListener('click', onClick);
    root.addEventListener('change', function (e) {
      if (e.target.name === 'role') {
        var child = N.$('[data-field="child"]', root);
        if (child) child.hidden = e.target.value !== 'parent';
      }
    });
    root.addEventListener('submit', function (e) { e.preventDefault(); save(); });
  }

  function show(dialog) { d = dialog; editing = false; render(); }
  function refresh(dialog) { if (!dialog || (d && dialog.id !== d.id)) return; d = dialog; if (!editing) render(); }
  function clear() { d = null; editing = false; if (root) root.innerHTML = ''; }

  function kv(k, v) { return '<dt>' + N.esc(k) + '</dt><dd>' + v + '</dd>'; }

  function studyView() {
    var roleOne = d.role === 'parent' ? 'Родитель' : 'Студент';
    return '<dl class="kv">' + kv('Роль', N.esc(roleOne)) +
      (d.role === 'parent' ? kv('Ученик', N.esc(d.childName || '—')) : '') +
      kv('Группа', N.esc(d.track)) + kv('Курс', d.course + ' курс') + kv('Учебная группа', N.esc(d.group || '—')) + '</dl>';
  }

  function sel(name, options, value) {
    return '<select class="input input--sm" name="' + name + '" id="cp_' + name + '">' + options.map(function (o) {
      return '<option value="' + N.esc(o.v) + '"' + (String(o.v) === String(value) ? ' selected' : '') + '>' + N.esc(o.l) + '</option>';
    }).join('') + '</select>';
  }

  function studyForm() {
    var dir = N.app.directory;
    return '<form class="cp-form" novalidate>' +
      '<label class="field" for="cp_role"><span>Роль</span>' + sel('role', dir.roles.map(function (r) { return { v: r.v, l: r.one }; }), d.role) + '</label>' +
      '<label class="field" for="cp_child" data-field="child"' + (d.role === 'parent' ? '' : ' hidden') + '><span>ФИО ученика</span><input class="input input--sm" id="cp_child" name="childName" value="' + N.esc(d.childName || '') + '"></label>' +
      '<label class="field" for="cp_track"><span>Группа</span>' + sel('track', dir.tracks.map(function (t) { return { v: t, l: t }; }), d.track) + '</label>' +
      '<label class="field" for="cp_course"><span>Курс</span>' + sel('course', dir.courses.map(function (c) { return { v: c, l: c + ' курс' }; }), d.course) + '</label>' +
      '<label class="field" for="cp_group"><span>Учебная группа</span><input class="input input--sm" id="cp_group" name="group" value="' + N.esc(d.group || '') + '" placeholder="Например, 252Р"></label>' +
      '<div class="cp-form__actions"><button type="button" class="btn btn--ghost btn--sm" data-action="cp-cancel">Отмена</button><button type="submit" class="btn btn--primary btn--sm">Сохранить</button></div>' +
      '</form>';
  }

  function messengerSection() {
    var tg = d.telegram ? '@' + d.telegram : '—';
    return ' <section class="cp-section" aria-label="Мессенджер"><div class="cp-section__head"><span class="cp-section__title">Мессенджер</span></div><dl class="kv">' +
      kv('Основной', '<span class="cp-ch">' + N.icon(N.channels.icon(d.channel), 14) + N.esc(N.channels.title(d.channel)) + '</span>') +
      kv('WhatsApp', N.esc(d.phone ? N.fmtPhone(d.phone) : '—')) + kv('Telegram', N.esc(tg)) + '</dl>' +
      '<p class="cp-muted">' + N.icon('info', 12) + 'Входящие из мессенджера появляются здесь. Канал ответа выбирается в поле ввода.</p></section>';
  }

  function bdayHint(birthDate) {
    var b = N.bday(birthDate); if (!b || b.days > 30) return '';
    return '<span class="bd-hint' + (b.days === 0 ? ' is-today' : '') + '">' + N.icon('cake', 12) + (b.days === 0 ? 'сегодня ' + b.age + '!' : N.bdayWhen(b)) + '</span>';
  }

  function pdSection() {
    var c = d.consent || {};
    var age = d.birthDate ? Math.floor((Date.now() - new Date(d.birthDate)) / 31557600000) : null;
    return ' <section class="cp-section" aria-label="Персональные данные"><div class="cp-section__head"><span class="cp-section__title">Персональные данные</span>' +
      '<button type="button" class="icon-btn icon-btn--xs" data-action="cp-pd-edit" aria-label="Изменить персональные данные" data-tip="Изменить" data-tip-pos="bottom-end">' + N.icon('edit', 16) + '</button></div>' +
      (d.anonymized ? '<p class="cp-muted">' + N.icon('shield', 12) + 'Данные обезличены</p>' :
      '<dl class="kv">' + kv('E-mail', N.esc(d.email || '—')) + kv('Дата рождения', d.birthDate ? N.esc(N.fmtDateLong(d.birthDate)) + (age !== null ? ' (' + age + ')' : '') + bdayHint(d.birthDate) : '—') +
      kv('Обработка ПД', c.pd ? '<span class="pd-pill">' + N.icon('check', 12) + 'согласие</span>' : '<span class="pd-pill is-off">нет</span>') + '</dl>') +
      '<div class="cp-pd-actions"><button type="button" class="btn btn--ghost btn--sm" data-action="cp-export">' + N.icon('download', 14) + 'Выгрузить</button>' +
      (d.anonymized ? '' : '<button type="button" class="btn btn--ghost btn--sm" data-action="cp-anon">' + N.icon('shield', 14) + 'Обезличить</button>') +
      '<button type="button" class="btn btn--ghost btn--sm cp-danger" data-action="cp-delete">' + N.icon('trash', 14) + 'Удалить</button></div></section>';
  }

  function groupsSection() {
    return ' <section class="cp-section" aria-label="Группы"><div class="cp-section__head"><span class="cp-section__title">Группы</span>' +
      '<button type="button" class="icon-btn icon-btn--xs" data-action="cp-add-group" aria-label="Добавить в группу" aria-haspopup="menu" data-tip="Добавить в группу" data-tip-pos="bottom-end">' + N.icon('plus', 16) + '</button></div>' +
      '<div class="cp-groups" data-role="cp-groups"><span class="cp-muted">…</span></div></section>';
  }

  function membersSection() {
    return ' <section class="cp-section" aria-label="Участники"><div class="cp-section__head"><span class="cp-section__title">Участники · ' + (d.membersCount || 0) + '</span>' +
      '<button type="button" class="btn btn--soft btn--sm" data-action="cp-group-edit">' + N.icon('edit', 14) + 'Изменить</button></div>' +
      '<div class="cp-members" data-role="cp-members"></div></section>';
  }

  function renderGroupChat() {
    root.innerHTML =
      '<div class="cp-head"><span class="cp-head__title">Группа</span><button type="button" class="icon-btn" data-action="cp-close" aria-label="Закрыть панель">' + N.icon('x', 20) + '</button></div>' +
      '<div class="cp-body"><div class="cp-hero"><span class="av-wrap"><span class="avatar avatar--group" style="--s:72px">' + N.icon('usersRound', 34) + '</span>' + N.channels.badge(d.channel, 13) + '</span>' +
      '<div class="cp-hero__name">' + N.esc(d.name) + '</div><span class="cp-badge">' + N.icon(N.channels.icon(d.channel), 14) + 'Групповой чат ' + N.esc(N.channels.title(d.channel)) + '</span></div>' +
      membersSection() +
      ' <section class="cp-section"><div class="cp-section__head"><span class="cp-section__title">Действия</span></div>' +
      '<div class="cp-pd-actions"><button type="button" class="btn btn--soft btn--sm" data-action="cp-group-broadcast">' + N.icon('megaphone', 14) + 'Рассылка участникам</button>' +
      '<button type="button" class="btn btn--soft btn--sm" data-action="cp-group-invite">' + N.icon('link', 14) + 'Пригласить по ссылке</button></div></section></div>';
    N.api.groupMembers(d.groupId).then(function (ms) {
      var el = N.$('[data-role="cp-members"]', root); if (!el) return;
      el.innerHTML = ms.map(function (m) {
        return '<button type="button" class="cp-member" data-action="cp-open" data-id="' + m.id + '">' + N.avatar(m.name, 30) + '<span><b>' + N.esc(m.name) + '</b><small>' +
          (m.role === 'parent' ? 'Родитель' : 'Студент') + (m.group ? ' · ' + N.esc(m.group) : '') + '</small></span></button>';
      }).join('') || '<span class="cp-muted">Нет участников</span>';
    });
  }

  function paintGroups() {
    N.api.contactGroups(d.id).then(function (gs) {
      var el = root && N.$('[data-role="cp-groups"]', root); if (!el) return;
      el.innerHTML = gs.length ? gs.map(function (g) {
        return '<span class="tag-chip">' + N.icon('usersRound', 13) + N.esc(g.name) + '<button type="button" data-action="cp-leave" data-id="' + g.id + '" aria-label="Убрать из группы ' + N.esc(g.name) + '">' + N.icon('x', 14) + '</button></span>';
      }).join('') : '<span class="cp-muted">Не состоит в группах · автогруппы: ' + (d.role === 'parent' ? 'Все родители' : 'Все студенты') + (d.group ? ', ' + (d.role === 'parent' ? 'Родители ' : 'Студенты ') + N.esc(d.group) : '') + '</span>';
    });
  }

  /** История кураторов: кто вёл диалог, когда и о чём шла речь на его участке. Клик — к началу участка в ленте. */
  function curatorsSection() {
    var segs = N.api.curatorSegments(d);
    if (!segs.length) return '';
    var fmt = function (iso) { return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', ''); };
    return ' <section class="cp-section" aria-label="История кураторов"><div class="cp-section__head"><span class="cp-section__title">История кураторов</span>' +
      '<span class="cp-section__count">' + segs.length + '</span></div><ol class="cur-list">' + segs.map(function (s, i) {
        var last = i === segs.length - 1, a = fmt(s.startAt), b = fmt(s.endAt);
        var n = s.staff + s.client;
        return '<li class="cur-item' + (last ? ' is-current' : '') + '"><button type="button" class="cur-item__btn" data-action="cp-seg" data-id="' + N.esc(s.startId) + '">' +
          '<span class="cur-item__av">' + N.avatar(s.name, 28) + '</span><span class="cur-item__body">' +
          '<span class="cur-item__top"><b>' + N.esc(s.name) + '</b>' + (last && d.status !== 'closed' ? '<span class="cur-item__now">ведёт сейчас</span>' : '') + '</span>' +
          '<span class="cur-item__meta">' + (a === b ? a : a + ' — ' + b) + ' · ' + n + ' ' + N.plural(n, 'сообщение', 'сообщения', 'сообщений') + '</span>' +
          (s.topic ? '<span class="cur-item__quote">' + N.esc(s.topic) + '</span>' : '') +
          '</span></button></li>';
      }).join('') + '</ol></section>';
  }

  function render() {
    if (!root) return;
    if (!d) { root.innerHTML = ''; return; }
    if (d.kind === 'group') { renderGroupChat(); return; }
    var notesCount = (d.notes || []).length;
    var owner = d.ownerId ? N.app.staffName(d.ownerId) : 'Не назначен';
    root.innerHTML =
      '<div class="cp-head"><span class="cp-head__title">Контакт</span><button type="button" class="icon-btn" data-action="cp-close" aria-label="Закрыть панель контакта">' + N.icon('x', 20) + '</button></div>' +
      '<div class="cp-body">' +
      ' <div class="cp-hero"><span class="av-wrap">' + N.avatar(d.name, 72) + N.channels.badge(d.channel, 13) + '</span>' +
      '   <div class="cp-hero__name">' + N.esc(d.name) + '</div>' +
      (d.phone ? '   <button type="button" class="link-btn cp-hero__phone" data-action="cp-copy-phone" title="Скопировать номер">' + N.icon('copy', 14) + N.esc(N.fmtPhone(d.phone)) + '</button>' : '') +
      '   <span class="cp-badge">' + N.icon('graduation', 14) + N.esc(N.app.dirTitle(d.direction)) + (d.status === 'closed' ? ' · диалог закрыт' : '') + '</span>' +
      ' </div>' +
      ' <section class="cp-section" aria-label="Учёба"><div class="cp-section__head"><span class="cp-section__title">Учёба</span>' +
      (editing ? '' : '<button type="button" class="icon-btn icon-btn--xs" data-action="cp-edit" aria-label="Редактировать данные об учёбе" data-tip="Редактировать" data-tip-pos="bottom-end">' + N.icon('edit', 16) + '</button>') + '</div>' +
      (editing ? studyForm() : studyView()) + '</section>' +
      messengerSection() + groupsSection() + pdSection() +
      ' <section class="cp-section" aria-label="Лид"><div class="cp-section__head"><span class="cp-section__title">Лид</span></div><dl class="kv">' +
      kv('Источник', '<span class="source-pill">' + N.icon('target', 13) + N.esc(d.leadSource) + '</span>') +
      kv('Первое обращение', N.esc(N.fmtDateLong(d.firstContactAt))) +
      kv('Первым принял', N.esc(d.firstAcceptedBy ? N.app.staffName(d.firstAcceptedBy) : '—')) + '</dl></section>' +
      ' <section class="cp-section" aria-label="Ответственный"><div class="cp-section__head"><span class="cp-section__title">Ответственный</span></div>' +
      '   <div class="cp-owner">' + N.avatar(owner, 32) + '<span class="cp-owner__name">' + N.esc(owner) + '</span>' +
      '   <button type="button" class="btn btn--soft btn--sm" data-action="cp-owner">' + N.icon('userSwap', 16) + 'Сменить</button></div></section>' +
      curatorsSection() +
      ' <section class="cp-section" aria-label="Заметки чата"><div class="cp-section__head"><span class="cp-section__title">Заметки</span></div>' +
      '   <div class="cp-notes">' + N.icon('pin', 18) + '<span class="cp-notes__count">' + (notesCount ? notesCount + ' ' + N.plural(notesCount, 'заметка', 'заметки', 'заметок') : 'Заметок нет') + '</span>' +
      '   <button type="button" class="link-btn" data-action="cp-notes">' + (notesCount ? 'Показать все' : 'Добавить') + '</button></div>' +
      '   <p class="cp-muted">' + N.icon('lock', 12) + 'Видны только кураторам</p>' +
      ' </section>' +
      '</div>';
    paintGroups();
  }

  function addToGroupMenu(anchor) {
    N.api.listGroups(d.direction).then(function (r) {
      var gs = r.managed.filter(function (g) { return g.memberIds.indexOf(d.id) === -1; });
      N.popover.open(anchor, {
        html: '<div class="pop-head"><span class="pop-title">Добавить в группу</span></div><div class="menu" role="menu">' +
          (gs.length ? gs.map(function (g) { return N.ui.mi('add', 'usersRound', g.name, { hint: g.memberIds.length + ' уч.', data: { id: g.id } }); }).join('') : '<div class="qr__empty">Нет групп для добавления</div>') +
          '<div class="menu-sep"></div>' + N.ui.mi('new', 'plus', 'Новая группа…') + '</div>',
        placement: 'bottom-end', role: 'menu',
        onAction: function (a, t, e, h) {
          h.close();
          if (a === 'new') { N.ui.groups.openEditor(null); return; }
          var g = r.managed.find(function (x) { return x.id === t.dataset.id; }); if (!g) return;
          N.api.updateGroup(g.id, { memberIds: g.memberIds.concat([d.id]) }).then(function () { N.toast.info('Добавлен в «' + g.name + '»', 'usersRound', 'Нажмите, чтобы открыть группу', function () { N.app.setView('groups'); N.ui.groups.openEditor(g.id); }); paintGroups(); });
        }
      });
    });
  }

  function save() {
    var f = N.$('form', root); if (!f) return;
    var patch = {
      role: f.role.value, track: f.track.value, course: Number(f.course.value), group: f.group.value.trim(),
      childName: f.role.value === 'parent' ? (f.childName.value.trim() || null) : null
    };
    editing = false;
    N.api.updateContact(d.id, patch).then(function (dl) { d = dl; render(); N.toast.info('Данные контакта сохранены', 'check'); });
  }

  function onClick(e) {
    var a = e.target.closest('[data-action]'); if (!a || !d) return;
    switch (a.dataset.action) {
      case 'cp-close': N.app.togglePanel(false); break;
      case 'cp-copy-phone': N.copyText(N.fmtPhone(d.phone)).then(function () { N.toast.info('Номер скопирован', 'copy'); }); break;
      case 'cp-edit': editing = true; render(); var s = N.$('select', root); if (s) s.focus(); break;
      case 'cp-cancel': editing = false; render(); break;
      case 'cp-owner': N.ui.openOwnerPicker(a, d.id); break;
      case 'cp-pd-edit': N.ui.contactForm.openEdit(d.id); break;
      case 'cp-export': N.ui.contactForm.exportData(d.id); break;
      case 'cp-anon': N.ui.contactForm.anonymize(d.id, d.name); break;
      case 'cp-delete': N.ui.contactForm.remove(d.id, d.name); break;
      case 'cp-add-group': addToGroupMenu(a); break;
      case 'cp-leave':
        N.api.getGroup(a.dataset.id).then(function (g) {
          N.api.updateGroup(g.id, { memberIds: g.memberIds.filter(function (x) { return x !== d.id; }) }).then(function () { N.toast.info('Убран из «' + g.name + '»', 'usersRound'); paintGroups(); });
        });
        break;
      case 'cp-group-edit': N.ui.groups.openEditor(d.groupId); break;
      case 'cp-group-broadcast': N.app.setView('broadcasts', { groupIds: [d.groupId] }); break;
      case 'cp-group-invite': N.ui.invites.open(d.groupId); break;
      case 'cp-open': N.app.openDialog(a.dataset.id); break;
      case 'cp-seg':
        if (window.innerWidth < 1280) N.app.togglePanel(false);
        N.ui.chatView.highlight(a.dataset.id);
        break;
      case 'cp-notes':
        if (window.innerWidth < 1280) N.app.togglePanel(false); // drawer перекрывает ленту
        N.ui.pinnedNotes.openSheet(!(d.notes || []).length);
        break;
    }
  }

  N.ui.contactPanel = { mount: mount, show: show, refresh: refresh, clear: clear };
})(window.Nexus);
