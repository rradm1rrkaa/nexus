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

  function render() {
    if (!root) return;
    if (!d) { root.innerHTML = ''; return; }
    var notesCount = (d.notes || []).length;
    var owner = d.ownerId ? N.app.staffName(d.ownerId) : 'Не назначен';
    root.innerHTML =
      '<div class="cp-head"><span class="cp-head__title">Контакт</span><button type="button" class="icon-btn" data-action="cp-close" aria-label="Закрыть панель контакта">' + N.icon('x', 20) + '</button></div>' +
      '<div class="cp-body">' +
      ' <div class="cp-hero">' + N.avatar(d.name, 72) +
      '   <div class="cp-hero__name">' + N.esc(d.name) + '</div>' +
      '   <button type="button" class="link-btn cp-hero__phone" data-action="cp-copy-phone" title="Скопировать номер">' + N.icon('copy', 14) + N.esc(N.fmtPhone(d.phone)) + '</button>' +
      '   <span class="cp-badge">' + N.icon('graduation', 14) + N.esc(N.app.dirTitle(d.direction)) + (d.status === 'closed' ? ' · диалог закрыт' : '') + '</span>' +
      ' </div>' +
      ' <section class="cp-section" aria-label="Учёба"><div class="cp-section__head"><span class="cp-section__title">Учёба</span>' +
      (editing ? '' : '<button type="button" class="icon-btn icon-btn--xs" data-action="cp-edit" aria-label="Редактировать данные об учёбе" data-tip="Редактировать" data-tip-pos="bottom-end">' + N.icon('edit', 16) + '</button>') + '</div>' +
      (editing ? studyForm() : studyView()) + '</section>' +
      ' <section class="cp-section" aria-label="Лид"><div class="cp-section__head"><span class="cp-section__title">Лид</span></div><dl class="kv">' +
      kv('Источник', '<span class="source-pill">' + N.icon('target', 13) + N.esc(d.leadSource) + '</span>') +
      kv('Первое обращение', N.esc(N.fmtDateLong(d.firstContactAt))) +
      kv('Первым принял', N.esc(d.firstAcceptedBy ? N.app.staffName(d.firstAcceptedBy) : '—')) + '</dl></section>' +
      ' <section class="cp-section" aria-label="Ответственный"><div class="cp-section__head"><span class="cp-section__title">Ответственный</span></div>' +
      '   <div class="cp-owner">' + N.avatar(owner, 32) + '<span class="cp-owner__name">' + N.esc(owner) + '</span>' +
      '   <button type="button" class="btn btn--soft btn--sm" data-action="cp-owner">' + N.icon('userSwap', 16) + 'Сменить</button></div></section>' +
      ' <section class="cp-section" aria-label="Заметки чата"><div class="cp-section__head"><span class="cp-section__title">Заметки</span></div>' +
      '   <div class="cp-notes">' + N.icon('pin', 18) + '<span class="cp-notes__count">' + (notesCount ? notesCount + ' ' + N.plural(notesCount, 'заметка', 'заметки', 'заметок') : 'Заметок нет') + '</span>' +
      '   <button type="button" class="link-btn" data-action="cp-notes">' + (notesCount ? 'Показать все' : 'Добавить') + '</button></div>' +
      '   <p class="cp-muted">' + N.icon('lock', 12) + 'Видны только кураторам</p>' +
      ' </section>' +
      '</div>';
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
      case 'cp-notes':
        if (window.innerWidth < 1280) N.app.togglePanel(false); // drawer перекрывает ленту
        N.ui.pinnedNotes.openSheet(!(d.notes || []).length);
        break;
    }
  }

  N.ui.contactPanel = { mount: mount, show: show, refresh: refresh, clear: clear };
})(window.Nexus);
