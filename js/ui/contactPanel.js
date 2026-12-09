/* Nexus — правая панель контакта: учёба (просмотр/редактирование), лид, ответственный, комментарии кураторов.
   Курс и роль показываются здесь, а не селектами в шапке чата.
   ДОПУЩЕНИЕ: блок пробного занятия убран полностью, как просил заказчик. */
(function (N) {
  'use strict';
  var root, d = null, editing = false, editingProfile = false;

  function mount(el) {
    root = el;
    root.addEventListener('click', onClick);
    root.addEventListener('input', function (e) {
      if (!editingProfile) return;
      var t = e.target, v = t.value, nv = v;
      if (t.name === 'phone') nv = N.maskPhone(v);
      else if (t.name === 'email') nv = v.replace(/[^A-Za-z0-9._%+@-]/g, '').slice(0, 254);
      else if (t.name === 'telegram') nv = v.replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 32);
      if (nv !== v) t.value = nv;
    });
    root.addEventListener('change', function (e) {
      if (e.target.name === 'role') {
        var child = N.$('[data-field="child"]', root);
        if (child) child.hidden = e.target.value !== 'parent';
      }
      if (e.target.name === 'channel') {
        N.$$('.cp-profile-form .seg-pick__opt', root).forEach(function (l) {
          var i = l.querySelector('input'); if (i) l.classList.toggle('is-on', i.checked);
        });
      }
    });
    root.addEventListener('submit', function (e) {
      e.preventDefault();
      if (e.target && e.target.dataset.role === 'cp-profile-form') saveProfile(e.target);
      else save();
    });
  }

  function show(dialog) { if (!d || d.id !== dialog.id) gTab = 'members'; d = dialog; editing = false; editingProfile = false; render(); }
  function refresh(dialog) { if (!dialog || (d && dialog.id !== d.id)) return; d = dialog; if (!editing && !editingProfile) render(); }
  function clear() { d = null; editing = false; editingProfile = false; if (root) root.innerHTML = ''; }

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

  /* Панель группового чата в духе Telegram: шапка с аватаром и числом участников, ряд круглых действий,
     вкладки «Участники / Медиа / Файлы / Ссылки» и плавающая кнопка «Добавить участника». */
  var gTab = 'members';
  function lastSeen(id) {
    var dl = (N.api.rawMessage(id, '') || {}).dialog;
    var ms = dl && dl.messages ? dl.messages.filter(function (m) { return m.from === 'client' && m.status !== 'scheduled'; }) : [];
    var at = ms.length ? ms[ms.length - 1].at : null;
    if (!at) return 'был(а) давно';
    var t = new Date(at), diff = (Date.now() - t) / 864e5;
    if (diff < 1 && t.getDate() === new Date().getDate()) return 'был(а) сегодня в ' + t.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    if (diff < 2) return 'был(а) вчера';
    return 'был(а) ' + t.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
  }
  function gAct(action, icon, label) {
    return '<button type="button" class="gp-act" data-action="' + action + '">' + N.icon(icon, 20) + '<span>' + label + '</span></button>';
  }
  function chatItems(type) {
    var ms = (d.messages || []).filter(function (m) { return m.status !== 'scheduled'; });
    if (type === 'media') return ms.filter(function (m) { return m.type === 'image' || m.type === 'video' || m.type === 'video_note'; });
    if (type === 'files') return ms.filter(function (m) { return m.type === 'file'; });
    var out = [];
    ms.forEach(function (m) {
      (String(m.text || '').match(/https?:\/\/[^\s<>"]+/g) || []).forEach(function (u) { out.push({ url: u, m: m }); });
    });
    return out;
  }
  function tabBody() {
    if (gTab === 'members') return '<div class="gp-members" data-role="cp-members"><span class="cp-muted">…</span></div>';
    var items = chatItems(gTab);
    var empty = { media: ['image', 'Фото и кружков пока нет'], files: ['file', 'Файлов пока нет'], links: ['link', 'Ссылок пока нет'] }[gTab];
    if (!items.length) return '<div class="gp-empty">' + N.icon(empty[0], 28) + '<span>' + empty[1] + '</span></div>';
    if (gTab === 'media') return '<div class="gp-media">' + items.map(function (m) {
      var a = m.attachment || {}, src = m.type === 'image' ? a.src : (a.poster || '');
      return '<button type="button" class="gp-media__it' + (m.type === 'video_note' ? ' is-round' : '') + '" data-action="cp-seg" data-id="' + N.esc(m.id) + '">' +
        (src ? '<img src="' + N.esc(src) + '" alt="" loading="lazy">' : N.icon(m.type === 'image' ? 'image' : m.type === 'video' ? 'video' : 'circleVideo', 22)) + '</button>';
    }).join('') + '</div>';
    if (gTab === 'files') return '<div class="gp-list">' + items.map(function (m) {
      var a = m.attachment || {}, ext = (a.name || '').split('.').pop().toUpperCase();
      return '<button type="button" class="gp-row" data-action="cp-seg" data-id="' + N.esc(m.id) + '"><span class="gp-row__ic">' + (ext.length <= 4 ? N.esc(ext) : N.icon('file', 18)) + '</span>' +
        '<span class="gp-row__txt"><b>' + N.esc(a.name || 'Файл') + '</b><small>' + N.esc(N.fmtSize(a.size)) + '</small></span></button>';
    }).join('') + '</div>';
    return '<div class="gp-list">' + items.map(function (x) {
      var host = x.url.replace(/^https?:\/\//, '').split('/')[0];
      return '<a class="gp-row" href="' + N.esc(x.url) + '" target="_blank" rel="noopener"><span class="gp-row__ic gp-row__ic--link">' + N.esc(host.charAt(0).toUpperCase()) + '</span>' +
        '<span class="gp-row__txt"><b>' + N.esc(host) + '</b><small>' + N.esc(x.url) + '</small></span></a>';
    }).join('') + '</div>';
  }
  function renderGroupChat() {
    var n = d.membersCount || 0;
    var tabs = [['members', 'Участники'], ['media', 'Медиа'], ['files', 'Файлы'], ['links', 'Ссылки']];
    root.innerHTML =
      '<div class="cp-head"><span class="cp-head__title">Информация о группе</span><button type="button" class="icon-btn" data-action="cp-close" aria-label="Закрыть панель">' + N.icon('x', 20) + '</button></div>' +
      '<div class="cp-body gp">' +
      ' <div class="gp-hero"><span class="av-wrap"><span class="avatar avatar--group" style="--s:96px">' + N.icon('usersRound', 44) + '</span>' + N.channels.badge(d.channel, 16) + '</span>' +
      '  <div class="gp-hero__name">' + N.esc(d.name) + '</div>' +
      '  <div class="gp-hero__sub">' + n + ' ' + N.plural(n, 'участник', 'участника', 'участников') + ' · ' + N.esc(N.channels.title(d.channel)) + '</div></div>' +
      ' <div class="gp-acts">' + gAct('cp-group-broadcast', 'megaphone', 'Рассылка') + gAct('cp-group-invite', 'link', 'Пригласить') +
          gAct('cp-group-edit', 'edit', 'Изменить') + gAct('cp-group-more', 'more', 'Ещё') + '</div>' +
      ' <div class="gp-tabs" role="tablist">' + tabs.map(function (t) {
          return '<button type="button" role="tab" class="gp-tab' + (gTab === t[0] ? ' is-active' : '') + '" aria-selected="' + (gTab === t[0]) + '" data-action="cp-gtab" data-tab="' + t[0] + '">' + t[1] + '</button>';
        }).join('') + '</div>' +
      ' <div class="gp-pane">' + tabBody() + '</div>' +
      '</div>' +
      '<button type="button" class="gp-fab" data-action="cp-group-add" aria-label="Добавить участников" data-tip="Добавить участников" data-tip-pos="left">' + N.icon('userPlus', 22) + '</button>';
    if (gTab !== 'members') return;
    N.api.groupMembers(d.groupId).then(function (ms) {
      var el = N.$('[data-role="cp-members"]', root); if (!el) return;
      el.innerHTML = ms.map(function (m) {
        return '<button type="button" class="gp-member" data-action="cp-open" data-id="' + m.id + '">' + N.avatar(m.name, 40) +
          '<span class="gp-member__txt"><b>' + N.esc(m.name) + '</b><small>' + lastSeen(m.id) + ' · ' + (m.role === 'parent' ? 'родитель' : 'студент') + '</small></span></button>';
      }).join('') || '<div class="gp-empty">' + N.icon('userPlus', 28) + '<span>В группе пока никого нет</span><button type="button" class="btn btn--soft btn--sm" data-action="cp-group-invite">' + N.icon('link', 14) + 'Пригласить по ссылке</button></div>';
    });
  }
  function groupMoreMenu(anchor) {
    N.popover.open(anchor, {
      html: '<div class="menu" role="menu">' + N.ui.mi('gm-groups', 'usersRound', 'Открыть в «Группах»') + N.ui.mi('gm-copy', 'copy', 'Скопировать название') + '</div>',
      placement: 'bottom-end', role: 'menu', label: 'Ещё',
      onAction: function (action, t, e, h) {
        h.close();
        if (action === 'gm-groups') N.app.setView('groups');
        else N.copyText(d.name).then(function () { N.toast.info('Название скопировано', 'copy'); });
      }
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

  function renderProfileEditor() {
    var dir = N.app.directory, c = d.consent || {};
    var ch = d.channel || 'whatsapp';
    root.innerHTML =
      '<div class="cp-head">' +
      '  <button type="button" class="icon-btn icon-btn--xs" data-action="cp-profile-cancel" aria-label="Назад к профилю" title="Назад">' + N.icon('chevronLeft', 18) + '</button>' +
      '  <span class="cp-head__title cp-head__title--grow">Редактор профиля</span>' +
      '  <button type="button" class="icon-btn" data-action="cp-close" aria-label="Закрыть панель контакта">' + N.icon('x', 20) + '</button>' +
      '</div>' +
      '<div class="cp-body">' +
      ' <form class="cp-profile-form" data-role="cp-profile-form" novalidate>' +
      '  <div class="cp-edit-sec">' + N.icon('user', 13) + 'Основное</div>' +
      '  <label class="field" for="cpe_name"><span>ФИО</span><input class="input input--sm" id="cpe_name" name="name" maxlength="100" value="' + N.esc(d.name || '') + '" placeholder="Фамилия Имя Отчество" autocomplete="off"></label>' +
      '  <label class="field" for="cpe_phone"><span>Телефон</span><input class="input input--sm" id="cpe_phone" name="phone" type="tel" inputmode="numeric" maxlength="16" value="' + N.esc(d.phone ? N.fmtPhone(d.phone) : '') + '" placeholder="+7 7__ ___ __ __" autocomplete="off"></label>' +
      '  <div class="field"><span>Мессенджер</span><div class="seg-pick" role="radiogroup" aria-label="Мессенджер">' +
      ['whatsapp', 'telegram'].map(function (x) {
        return '<label class="seg-pick__opt' + (ch === x ? ' is-on' : '') + '"><input type="radio" name="channel" value="' + x + '"' + (ch === x ? ' checked' : '') + '>' + N.icon(N.channels.icon(x), 14) + N.channels.title(x) + '</label>';
      }).join('') + '</div></div>' +
      '  <label class="field" for="cpe_tg"><span>Telegram <span class="field__hint">без @</span></span><input class="input input--sm" id="cpe_tg" name="telegram" maxlength="32" autocapitalize="none" spellcheck="false" value="' + N.esc(d.telegram || '') + '" placeholder="username"></label>' +
      '  <div class="cp-edit-sec">' + N.icon('graduation', 13) + 'Учёба и лид</div>' +
      '  <label class="field" for="cpe_role"><span>Роль</span>' + sel('role', dir.roles.map(function (r) { return { v: r.v, l: r.one }; }), d.role) + '</label>' +
      '  <label class="field" for="cpe_child" data-field="child"' + (d.role === 'parent' ? '' : ' hidden') + '><span>ФИО ученика</span><input class="input input--sm" id="cpe_child" name="childName" maxlength="100" value="' + N.esc(d.childName || '') + '"></label>' +
      '  <div class="cp-edit-row">' +
      '    <label class="field" for="cpe_track"><span>Направление</span>' + sel('track', dir.tracks.map(function (t) { return { v: t, l: t }; }), d.track) + '</label>' +
      '    <label class="field" for="cpe_course"><span>Курс</span>' + sel('course', dir.courses.map(function (x) { return { v: x, l: x + ' курс' }; }), d.course) + '</label>' +
      '  </div>' +
      '  <div class="cp-edit-row">' +
      '    <label class="field" for="cpe_group"><span>Учебная группа</span><input class="input input--sm" id="cpe_group" name="group" maxlength="12" value="' + N.esc(d.group || '') + '" placeholder="252Р"></label>' +
      '    <label class="field" for="cpe_source"><span>Источник</span>' + sel('leadSource', dir.leadSources.map(function (x) { return { v: x, l: x }; }), d.leadSource || 'Звонок') + '</label>' +
      '  </div>' +
      '  <div class="cp-edit-sec">' + N.icon('shield', 13) + 'Персональные данные</div>' +
      '  <label class="field" for="cpe_email"><span>E-mail</span><input class="input input--sm" id="cpe_email" name="email" type="email" inputmode="email" maxlength="254" autocapitalize="none" spellcheck="false" value="' + N.esc(d.email || '') + '" placeholder="name@mail.kz"></label>' +
      '  <label class="field" for="cpe_birth"><span>Дата рождения</span><input class="input input--sm" id="cpe_birth" name="birthDate" type="date" min="1930-01-01" max="' + new Date().toISOString().slice(0, 10) + '" value="' + N.esc(d.birthDate || '') + '"></label>' +
      '  <label class="consent"><input type="checkbox" name="consentPd"' + (c.pd ? ' checked' : '') + '><span class="check-row__box">' + N.icon('check', 14) + '</span><span><b>Согласие на обработку ПД</b></span></label>' +
      '  <p class="form-error" data-role="cp-error" hidden></p>' +
      '  <div class="cp-profile-form__foot">' +
      '    <button type="button" class="btn btn--ghost btn--sm" data-action="cp-profile-cancel">Отмена</button>' +
      '    <button type="submit" class="btn btn--primary btn--sm">' + N.icon('check', 15) + 'Сохранить</button>' +
      '  </div>' +
      ' </form>' +
      '</div>';
  }

  function render() {
    if (!root) return;
    if (!d) { root.innerHTML = ''; return; }
    if (d.kind === 'group') { renderGroupChat(); return; }
    if (editingProfile) { renderProfileEditor(); return; }
    var notesCount = (d.notes || []).length;
    var owner = d.ownerId ? N.app.staffName(d.ownerId) : 'Не назначен';
    root.innerHTML =
      '<div class="cp-head"><span class="cp-head__title">Контакт</span>' +
      '<div class="cp-head__acts">' +
      (d.anonymized ? '' : '<button type="button" class="icon-btn icon-btn--xs" data-action="cp-share" aria-label="Поделиться контактом" data-tip="Поделиться контактом" data-tip-pos="bottom-end">' + N.icon('shareArrow', 17) + '</button>') +
      '<button type="button" class="icon-btn icon-btn--xs" data-action="cp-profile-edit" aria-label="Редактировать профиль" data-tip="Редактировать профиль" data-tip-pos="bottom-end">' + N.icon('edit', 17) + '</button>' +
      '<button type="button" class="icon-btn" data-action="cp-close" aria-label="Закрыть панель контакта">' + N.icon('x', 20) + '</button></div></div>' +
      '<div class="cp-body">' +
      ' <div class="cp-hero"><span class="av-wrap">' + N.avatar(d.name, 72) + N.channels.badge(d.channel, 13) + '</span>' +
      '   <div class="cp-hero__name">' + N.esc(d.name) + '</div>' +
      (d.phone ? '   <button type="button" class="link-btn cp-hero__phone" data-action="cp-copy-phone" title="Скопировать номер">' + N.icon('copy', 14) + N.esc(N.fmtPhone(d.phone)) + '</button>' : '') +
      '   <span class="cp-badge">' + N.icon('graduation', 14) + N.esc(N.app.dirTitle(d.direction)) + (d.status === 'closed' ? ' · диалог закрыт' : '') + '</span>' +
      '   <button type="button" class="btn btn--soft btn--sm cp-hero__edit" data-action="cp-profile-edit">' + N.icon('edit', 14) + 'Редактировать профиль</button>' +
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

  function saveProfile(f) {
    var err = N.$('[data-role="cp-error"]', f);
    N.$$('.is-invalid', f).forEach(function (x) { x.classList.remove('is-invalid'); });
    var channel = (f.querySelector('input[name="channel"]:checked') || {}).value || 'whatsapp';
    var name = f.name.value.trim().replace(/\s+/g, ' ');
    var rawPhone = f.phone.value.trim(), digits = rawPhone.replace(/\D/g, '');
    if (digits.length === 10 && digits[0] === '7') digits = '7' + digits;
    if (digits.length === 11 && digits[0] === '8') digits = '7' + digits.slice(1);
    var telegram = f.telegram.value.trim().replace(/^@/, '') || null;
    var role = f.role.value, childName = role === 'parent' ? (f.childName.value.trim() || null) : null;
    var email = f.email.value.trim(), birthDate = f.birthDate.value || null;
    var consentPd = !!f.consentPd.checked;

    var bad = null;
    if (name.split(' ').length < 2 || name.length < 5) bad = ['name', 'Укажите фамилию и имя'];
    else if (channel === 'whatsapp' && digits.length !== 11) bad = ['phone', 'Нужен номер в формате +7 7XX XXX XX XX'];
    else if (digits && digits.length !== 11) bad = ['phone', 'Проверьте номер телефона'];
    else if (channel === 'telegram' && !telegram && !digits) bad = ['telegram', 'Для Telegram укажите username или телефон'];
    else if (role === 'parent' && !childName) bad = ['childName', 'Укажите ФИО ученика'];
    else if (telegram && !/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(telegram)) bad = ['telegram', 'Username Telegram: 5–32 символа, латиница, цифры и «_»'];
    else if (email && !/^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) bad = ['email', 'Проверьте e-mail: формат name@mail.kz'];
    else if (birthDate && (birthDate < '1930-01-01' || birthDate > new Date().toISOString().slice(0, 10))) bad = ['birthDate', 'Проверьте дату рождения'];
    if (bad) {
      if (err) { err.textContent = bad[1]; err.hidden = false; }
      var inp = f.elements[bad[0]]; if (inp && inp.classList) { inp.classList.add('is-invalid'); inp.focus(); }
      return;
    }
    if (err) err.hidden = true;
    var patch = {
      name: name, phone: digits ? '+' + digits : '', channel: channel, telegram: telegram,
      role: role, childName: childName, track: f.track.value, course: Number(f.course.value),
      group: f.group.value.trim(), leadSource: f.leadSource.value,
      email: email, birthDate: birthDate, consent: { pd: consentPd, mailing: (d.consent && d.consent.mailing) !== false }
    };
    editingProfile = false;
    editing = false;
    N.api.updateContact(d.id, patch).then(function (dl) {
      d = dl; render();
      N.toast.info('Профиль обновлён', 'check', dl.name);
    });
  }

  function onClick(e) {
    var a = e.target.closest('[data-action]'); if (!a || !d) return;
    switch (a.dataset.action) {
      case 'cp-close': editingProfile = false; editing = false; N.app.togglePanel(false); break;
      case 'cp-share': if (N.ui.shareContactToChats) N.ui.shareContactToChats(d); break;
      case 'cp-copy-phone': N.copyText(N.fmtPhone(d.phone)).then(function () { N.toast.info('Номер скопирован', 'copy'); }); break;
      case 'cp-profile-edit': editingProfile = true; editing = false; render(); var inp = N.$('#cpe_name', root); if (inp) inp.focus(); break;
      case 'cp-profile-cancel': editingProfile = false; render(); break;
      case 'cp-edit': editing = true; editingProfile = false; render(); var s = N.$('select', root); if (s) s.focus(); break;
      case 'cp-cancel': editing = false; render(); break;
      case 'cp-owner': N.ui.openOwnerPicker(a, d.id); break;
      case 'cp-pd-edit': editingProfile = true; editing = false; render(); var em = N.$('#cpe_email', root); if (em) em.focus(); break;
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
      case 'cp-gtab': gTab = a.dataset.tab; render(); break;
      case 'cp-group-more': groupMoreMenu(a); break;
      case 'cp-group-add': N.ui.groups.openEditor(d.groupId); break;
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
