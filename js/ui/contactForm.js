/* Nexus — создание и редактирование контакта: ФИО, телефон, мессенджер (WhatsApp/Telegram),
   роль, учёба, группы, персональные данные и согласия (152-ФЗ / Закон РК «О персональных данных»). */
(function (N) {
  'use strict';

  function sel(name, options, value) {
    return '<select class="input input--sm" name="' + name + '" id="cf_' + name + '">' + options.map(function (o) {
      return '<option value="' + N.esc(o.v) + '"' + (String(o.v) === String(value) ? ' selected' : '') + '>' + N.esc(o.l) + '</option>';
    }).join('') + '</select>';
  }

  function channelPick(cur) {
    return '<div class="seg-pick" role="radiogroup" aria-label="Мессенджер">' + ['whatsapp', 'telegram'].map(function (c) {
      return '<label class="seg-pick__opt' + (cur === c ? ' is-on' : '') + '"><input type="radio" name="channel" value="' + c + '"' + (cur === c ? ' checked' : '') + '>' +
        N.icon(N.channels.icon(c), 16) + N.channels.title(c) + '</label>';
    }).join('') + '</div>';
  }

  function rolePick(cur) {
    return '<div class="seg-pick" role="radiogroup" aria-label="Роль">' + [{ v: 'student', l: 'Студент', i: 'graduation' }, { v: 'parent', l: 'Родитель', i: 'users' }].map(function (r) {
      return '<label class="seg-pick__opt' + (cur === r.v ? ' is-on' : '') + '"><input type="radio" name="role" value="' + r.v + '"' + (cur === r.v ? ' checked' : '') + '>' + N.icon(r.i, 16) + r.l + '</label>';
    }).join('') + '</div>';
  }

  function consentBox(name, checked, title, text) {
    return '<label class="consent field--wide"><input type="checkbox" name="' + name + '"' + (checked ? ' checked' : '') + '><span class="check-row__box">' + N.icon('check', 14) + '</span>' +
      '<span><b>' + N.esc(title) + '</b><br>' + N.esc(text) + '</span></label>';
  }

  function formHtml(c, groups, isNew) {
    var dir = N.app.directory;
    return '<form class="form-grid" id="contactForm" novalidate>' +
      '<div class="form-section">' + N.icon('user', 14) + 'Основное</div>' +
      '<label class="field field--wide" for="cf_name"><span>ФИО</span><input class="input" id="cf_name" name="name" maxlength="100" value="' + N.esc(c.name || '') + '" placeholder="Например: Серикбаев Арман Нурланович" autocomplete="off" autofocus></label>' +
      '<label class="field" for="cf_phone"><span>Телефон</span><input class="input" id="cf_phone" name="phone" type="tel" inputmode="numeric" maxlength="16" autocomplete="off" value="' + N.esc(c.phone ? N.fmtPhone(c.phone) : '') + '" placeholder="+7 7__ ___ __ __"></label>' +
      '<div class="field"><span>Роль</span>' + rolePick(c.role || 'student') + '</div>' +
      '<div class="field"><span>Мессенджер для переписки</span>' + channelPick(c.channel || 'whatsapp') + '</div>' +
      '<label class="field" for="cf_telegram" data-field="tg"' + ((c.channel || 'whatsapp') === 'telegram' ? '' : ' hidden') + '><span>Telegram <span class="field__hint">username без @</span></span><input class="input" id="cf_telegram" name="telegram" maxlength="32" autocapitalize="none" autocomplete="off" spellcheck="false" value="' + N.esc(c.telegram || '') + '" placeholder="username"></label>' +
      '<label class="field field--wide" for="cf_child" data-field="child"' + (c.role === 'parent' ? '' : ' hidden') + '><span>ФИО ученика</span><input class="input" id="cf_child" name="childName" maxlength="100" value="' + N.esc(c.childName || '') + '"></label>' +

      '<div class="form-section">' + N.icon('graduation', 14) + 'Учёба</div>' +
      '<label class="field" for="cf_track"><span>Направление</span>' + sel('track', dir.tracks.map(function (t) { return { v: t, l: t }; }), c.track || dir.tracks[1]) + '</label>' +
      '<label class="field" for="cf_course"><span>Курс</span>' + sel('course', dir.courses.map(function (x) { return { v: x, l: x + ' курс' }; }), c.course || 1) + '</label>' +
      '<label class="field" for="cf_group"><span>Учебная группа</span><input class="input input--sm" id="cf_group" name="group" maxlength="12" value="' + N.esc(c.group || '') + '" placeholder="Например, 252Р"></label>' +
      '<label class="field" for="cf_source"><span>Источник</span>' + sel('leadSource', dir.leadSources.map(function (x) { return { v: x, l: x }; }), c.leadSource || 'Звонок') + '</label>' +
      (isNew && groups.length ? '<div class="field field--wide"><span>Добавить в группы</span><div class="seg-pick">' + groups.map(function (g) {
        return '<label class="seg-pick__opt"><input type="checkbox" name="groupIds" value="' + g.id + '">' + N.icon('usersRound', 15) + N.esc(g.name) + '</label>';
      }).join('') + '</div></div>' : '') +

      '<div class="form-section">' + N.icon('shield', 14) + 'Персональные данные</div>' +
      '<label class="field" for="cf_email"><span>E-mail</span><input class="input input--sm" id="cf_email" name="email" type="email" inputmode="email" maxlength="254" autocapitalize="none" spellcheck="false" value="' + N.esc(c.email || '') + '" placeholder="name@mail.kz"></label>' +
      '<label class="field" for="cf_birth"><span>Дата рождения</span><input class="input input--sm" id="cf_birth" name="birthDate" type="date" value="' + N.esc(c.birthDate || '') + '"></label>' +
      consentBox('consentPd', c.consent ? c.consent.pd : isNew, 'Согласие на обработку персональных данных', 'Получено от контакта (устно, в мессенджере или письменно). Без него контакт создать нельзя.') +
      consentBox('consentMailing', c.consent ? c.consent.mailing : isNew, 'Согласие на рассылки', 'Без него контакт не попадёт в массовые рассылки (opt-in WhatsApp Business).') +
      '<p class="form-error" data-role="error" hidden></p>' +
      '</form>';
  }

  function readForm(f) {
    var role = (f.querySelector('input[name="role"]:checked') || {}).value || 'student';
    var channel = (f.querySelector('input[name="channel"]:checked') || {}).value || 'whatsapp';
    return {
      name: f.name.value.trim().replace(/\s+/g, ' '), phone: f.phone.value.trim(), role: role, channel: channel,
      telegram: channel === 'telegram' ? f.telegram.value.trim().replace(/^@/, '') || null : (f.telegram.value.trim().replace(/^@/, '') || null),
      childName: role === 'parent' ? f.childName.value.trim() || null : null,
      track: f.track.value, course: Number(f.course.value), group: f.group.value.trim(), leadSource: f.leadSource.value,
      email: f.email.value.trim(), birthDate: f.birthDate.value || null,
      consent: { pd: f.consentPd.checked, mailing: f.consentMailing.checked },
      groupIds: N.$$('input[name="groupIds"]:checked', f).map(function (x) { return x.value; })
    };
  }

  function validate(v, h) {
    var err = N.$('[data-role="error"]', h.el), f = N.$('#contactForm', h.el), bad = null;
    N.$$('.is-invalid', f).forEach(function (x) { x.classList.remove('is-invalid'); });
    var digits = v.phone.replace(/\D/g, '');
    if (v.name.split(' ').length < 2 || v.name.length < 5) bad = ['name', 'Укажите фамилию и имя'];
    else if (v.channel === 'whatsapp' && !(digits.length === 11 || (digits.length === 10 && digits[0] === '7'))) bad = ['phone', 'Нужен номер в формате +7 7XX XXX XX XX — на него пишет WhatsApp'];
    else if (digits && !(digits.length === 11 || digits.length === 10)) bad = ['phone', 'Проверьте номер телефона'];
    else if (v.channel === 'telegram' && !v.telegram && !digits) bad = ['telegram', 'Для Telegram укажите username или телефон'];
    else if (v.role === 'parent' && !v.childName) bad = ['childName', 'Укажите ФИО ученика'];
    else if (v.telegram && !/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(v.telegram)) bad = ['telegram', 'Username Telegram: 5–32 символа, латиница, цифры и «_», начинается с буквы'];
    else if (v.email && !/^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(v.email)) bad = ['email', 'Проверьте e-mail: латиница, формат name@mail.kz'];
    else if (!v.consent.pd) bad = ['consentPd', 'Без согласия на обработку персональных данных контакт сохранить нельзя'];
    if (bad) {
      err.textContent = bad[1]; err.hidden = false;
      var inp = f.elements[bad[0]]; if (inp && inp.classList) { inp.classList.add('is-invalid'); inp.focus(); }
      return false;
    }
    err.hidden = true;
    if (digits.length === 10) v.phone = '7' + digits;
    return true;
  }

  /* Маски ввода: телефон — только цифры (+7 XXX XXX XX XX, не больше 11 цифр), e-mail — без пробелов и кириллицы,
     username Telegram — латиница, цифры и «_», до 32 символов. Курсор держим в конце: поля короткие. */
  function maskPhone(v) {
    var d = v.replace(/\D/g, '');
    if (!d) return '';
    if (d[0] === '8') d = '7' + d.slice(1); else if (d[0] !== '7') d = '7' + d;
    d = d.slice(0, 11);
    var out = '+7';
    if (d.length > 1) out += ' ' + d.slice(1, 4);
    if (d.length > 4) out += ' ' + d.slice(4, 7);
    if (d.length > 7) out += ' ' + d.slice(7, 9);
    if (d.length > 9) out += ' ' + d.slice(9, 11);
    return out;
  }
  function onMaskInput(e) {
    var t = e.target, v = t.value, nv = v;
    if (t.name === 'phone') nv = maskPhone(v);
    else if (t.name === 'email') nv = v.replace(/[^A-Za-z0-9._%+@-]/g, '').slice(0, 254);
    else if (t.name === 'telegram') nv = v.replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 32);
    if (nv !== v) t.value = nv;
  }

  function bindToggles(e, h) {
    var f = N.$('#contactForm', h.el); if (!f) return;
    if (e.target.name === 'role') N.$('[data-field="child"]', f).hidden = e.target.value !== 'parent';
    if (e.target.name === 'channel') N.$('[data-field="tg"]', f).hidden = e.target.value !== 'telegram';
    if (e.target.type === 'radio' || e.target.type === 'checkbox') {
      N.$$('.seg-pick__opt', f).forEach(function (l) { var i = l.querySelector('input'); l.classList.toggle('is-on', i.checked); });
    }
  }

  /** Новый контакт. prefill: { role, group, … } */
  function openNew(prefill) {
    var dir = N.app.ui.direction;
    N.api.listGroups(dir).then(function (gr) {
      N.modal.open({
        title: 'Новый контакт · ' + N.app.dirTitle(dir), icon: 'userPlus', size: 'lg',
        html: formHtml(Object.assign({ channel: 'whatsapp', role: 'student' }, prefill || {}), gr.managed, true),
        foot: '<span class="modal__foot-note">' + N.icon('lock', 12) + ' Данные видят только сотрудники</span>' +
          '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>' +
          '<button type="button" class="btn btn--primary" data-action="save">' + N.icon('check', 16) + 'Создать и открыть чат</button>',
        onChange: bindToggles, onInput: onMaskInput,
        onSubmit: function (f, h) { submitNew(h, dir); },
        onAction: function (a, t, e, h) { if (a === 'save') submitNew(h, dir); }
      });
    });
  }

  function submitNew(h, dir) {
    var v = readForm(N.$('#contactForm', h.el));
    if (!validate(v, h)) return;
    v.direction = dir;
    N.api.createContact(v).then(function (r) {
      if (r && r.error === 'duplicate') {
        var err = N.$('[data-role="error"]', h.el);
        err.innerHTML = 'Номер уже есть у контакта «' + N.esc(r.name) + '». <button type="button" class="link-btn" data-action="open-dup" data-id="' + r.id + '">Открыть чат</button>';
        err.hidden = false;
        N.$('[data-action="open-dup"]', h.el).addEventListener('click', function () { h.close(); N.app.setView('chats'); N.app.openDialog(r.id); });
        return;
      }
      h.close();
      N.toast.show({ avatarName: r.name, title: 'Контакт создан', text: r.name + ' · ' + N.channels.title(r.channel) });
      N.app.setView('chats');
      N.app.openDialog(r.id);
    });
  }

  /** Редактирование контакта (вкл. персональные данные). */
  function openEdit(id) {
    N.api.getDialog(id).then(function (c) {
      if (!c) return;
      N.modal.open({
        title: 'Контакт: ' + c.name, icon: 'edit', size: 'lg',
        html: formHtml(c, [], false),
        foot: '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>' +
          '<button type="button" class="btn btn--primary" data-action="save">' + N.icon('check', 16) + 'Сохранить</button>',
        onChange: bindToggles, onInput: onMaskInput,
        onSubmit: function (f, h) { submitEdit(h, id); },
        onAction: function (a, t, e, h) { if (a === 'save') submitEdit(h, id); }
      });
    });
  }

  function submitEdit(h, id) {
    var v = readForm(N.$('#contactForm', h.el));
    if (!validate(v, h)) return;
    var digits = v.phone.replace(/\D/g, '');
    if (digits.length === 11 && digits[0] === '8') digits = '7' + digits.slice(1);
    v.phone = digits ? '+' + digits : '';
    delete v.groupIds;
    N.api.updateContact(id, v).then(function () { h.close(); N.toast.info('Данные контакта сохранены', 'check'); });
  }

  /** Экспорт всех данных контакта файлом (право субъекта на доступ к своим данным). */
  function exportData(id) {
    N.api.exportContact(id).then(function (data) {
      if (!data) return;
      var safe = data.contact.name.replace(/[^\wА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]+/g, '_');
      N.download('nexus_' + safe + '.json', JSON.stringify(data, null, 2));
      N.toast.info('Данные контакта выгружены', 'download', data.messages.length + ' сообщений · JSON');
    });
  }

  function anonymize(id, name) {
    N.modal.confirm({
      title: 'Обезличить данные?', icon: 'shield', danger: true, okLabel: 'Обезличить',
      text: 'ФИО, телефон, e-mail, дата рождения и Telegram контакта «' + name + '» будут удалены безвозвратно. Переписка останется для отчётности без привязки к человеку.',
      onOk: function () { N.api.anonymizeContact(id).then(function () { N.toast.info('Данные обезличены', 'shield'); }); }
    });
  }

  function remove(id, name) {
    N.modal.confirm({
      title: 'Удалить контакт?', icon: 'trash', danger: true, okLabel: 'Удалить',
      text: 'Контакт «' + name + '» и его диалог исчезнут из списков и групп.',
      onOk: function () {
        N.api.deleteContact(id).then(function () {
          if (N.app.activeId === id) N.app.closeActive();
          N.toast.show({ icon: 'trash', title: 'Контакт удалён', text: name, actionLabel: 'Отменить', onAction: function () { N.api.restoreContact(id); } });
        });
      }
    });
  }

  N.ui.contactForm = { openNew: openNew, openEdit: openEdit, exportData: exportData, anonymize: anonymize, remove: remove };
})(window.Nexus);
