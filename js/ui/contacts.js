/* Nexus — модуль «Контакты»: база студентов и родителей направления.
   Вкладки по ролям, фильтр (курс, направление, учебная группа, мессенджер, обезличенные), группировка,
   клик по строке — сразу в чат, массовые действия (рассылка, в группу, CSV), управление персональными данными. */
(function (N) {
  'use strict';
  var root = null, list = [], f = { q: '', role: 'all', by: 'none', pf: null }, sel = {};

  function pf() { return f.pf || (f.pf = N.ui.peopleFilter.empty()); }

  function visible() {
    var ql = f.q.trim().toLowerCase(), qd = ql.replace(/\D/g, '');
    return list.filter(function (c) {
      if (f.role !== 'all' && c.role !== f.role) return false;
      if (!N.ui.peopleFilter.match(c, pf())) return false;
      return !ql || c.name.toLowerCase().indexOf(ql) !== -1 || (c.childName || '').toLowerCase().indexOf(ql) !== -1 ||
        (c.group || '').toLowerCase().indexOf(ql) !== -1 || (qd && c.phone.replace(/\D/g, '').indexOf(qd) !== -1) ||
        (c.email || '').toLowerCase().indexOf(ql) !== -1 || (c.telegram || '').toLowerCase().indexOf(ql.replace(/^@/, '')) !== -1;
    });
  }
  function selIds() { return Object.keys(sel).filter(function (k) { return sel[k]; }); }

  function rowHtml(c) {
    var consent = c.consent || {}, on = !!sel[c.id];
    return '<tr data-id="' + c.id + '" class="ct-row' + (on ? ' is-on' : '') + (c.anonymized ? ' is-anon' : '') + '" data-action="ct-row">' +
      '<td class="ct-check"><label class="ct-check__box" aria-label="Выбрать"><input type="checkbox" data-sel="' + c.id + '"' + (on ? ' checked' : '') + '><span class="check-row__box">' + N.icon('check', 14) + '</span></label></td>' +
      '<td><div class="ct-name"><span class="av-wrap">' + N.avatar(c.name, 36) + N.channels.badge(c.channel, 11) + '</span>' +
      '<span class="ct-name__text"><b>' + N.highlight(c.name, f.q) + '</b><small>' + (c.role === 'parent' ? 'Родитель · ' + N.highlight(c.childName || '', f.q) : 'Студент') + '</small>' +
      '<small class="ct-m">' + N.esc([c.group, c.course ? c.course + ' курс' : '', c.phone ? N.fmtPhone(c.phone) : ''].filter(Boolean).join(' · ')) + '</small></span>' +
      (c.awaiting ? '<span class="ct-wait" title="Ждёт ответа">' + N.icon('clock', 12) + 'ждёт ответа</span>' : '') + '</div></td>' +
      '<td class="ct-mono"><button type="button" class="ct-phone" data-action="ct-copy" data-tip="Скопировать номер">' + N.esc(c.phone ? N.fmtPhone(c.phone) : '—') + '</button>' +
      (c.telegram ? '<small class="ct-tg">@' + N.esc(c.telegram) + '</small>' : '') + '</td>' +
      '<td><span class="ct-group">' + N.esc(c.group || '—') + '</span><small>' + N.esc(c.track || '') + (c.course ? ' · ' + c.course + ' курс' : '') + '</small></td>' +
      '<td>' + (c.anonymized ? '<span class="pd-pill is-off">обезличен</span>' :
        '<span class="pd-pill' + (consent.pd ? '' : ' is-off') + '" title="Согласие на обработку ПД">' + N.icon('shield', 12) + 'ПД</span>') + '</td>' +
      '<td class="ct-actions">' +
      (c.anonymized ? '' : '<button type="button" class="icon-btn icon-btn--xs" data-action="ct-share" aria-label="Поделиться контактом" data-tip="Поделиться контактом" data-tip-pos="bottom-end">' + N.icon('shareArrow', 17) + '</button>') +
      '<button type="button" class="icon-btn icon-btn--xs" data-action="ct-chat" aria-label="Открыть чат" data-tip="Открыть чат" data-tip-pos="bottom-end">' + N.icon('chat', 17) + '</button>' +
      '<button type="button" class="icon-btn icon-btn--xs" data-action="ct-edit" aria-label="Изменить данные" data-tip="Изменить данные" data-tip-pos="bottom-end">' + N.icon('edit', 17) + '</button>' +
      '<button type="button" class="icon-btn icon-btn--xs" data-action="ct-menu" aria-label="Ещё" aria-haspopup="menu">' + N.icon('more', 17) + '</button></td></tr>';
  }

  function bodyHtml() {
    var v = visible();
    if (!v.length) return '<tr><td colspan="6" class="ct-empty">' + N.icon('search', 22) + '<b>Никого не нашли</b><span>Измените поиск или сбросьте фильтры</span>' +
      '<button type="button" class="btn btn--soft btn--sm" data-action="ct-reset">Сбросить всё</button></td></tr>';
    if (f.by === 'none') return v.map(rowHtml).join('');
    var key = f.by === 'group' ? function (c) { return c.group || 'Без группы'; } : function (c) { return c.course ? c.course + ' курс' : 'Курс не указан'; };
    var buckets = {}, order = [];
    v.forEach(function (c) { var k = key(c); if (!buckets[k]) { buckets[k] = []; order.push(k); } buckets[k].push(c); });
    order.sort(function (a, b) { return a.localeCompare(b, 'ru', { numeric: true }); });
    return order.map(function (k) {
      var ids = buckets[k].map(function (c) { return c.id; }), all = ids.every(function (id) { return sel[id]; });
      return '<tr class="ct-bucket"><td colspan="6"><span>' + N.esc(k) + '</span><i>' + ids.length + '</i>' +
        '<button type="button" class="link-btn" data-action="ct-pick-bucket" data-ids="' + ids.join(',') + '">' + (all ? 'Снять выбор' : 'Выбрать всех') + '</button></td></tr>' +
        buckets[k].map(rowHtml).join('');
    }).join('');
  }

  function tabsHtml() {
    var n = { all: list.length, student: 0, parent: 0 };
    list.forEach(function (c) { n[c.role] = (n[c.role] || 0) + 1; });
    return '<div class="seg ct-roles" role="tablist" aria-label="Роль">' + [['all', 'Все'], ['student', 'Студенты'], ['parent', 'Родители']].map(function (t) {
      return '<button type="button" class="seg__btn" role="tab" aria-selected="' + (f.role === t[0]) + '" data-action="ct-role" data-r="' + t[0] + '">' + t[1] + ' <span class="ct-roles__n">' + n[t[0]] + '</span></button>';
    }).join('') + '</div>';
  }

  function bulkHtml() {
    var ids = selIds();
    if (!ids.length) return '';
    return '<div class="ct-bulk"><b>Выбрано: ' + ids.length + '</b>' +
      '<button type="button" class="btn btn--primary btn--sm" data-action="ct-bulk-broadcast">' + N.icon('megaphone', 15) + 'Рассылка</button>' +
      '<button type="button" class="btn btn--soft btn--sm" data-action="ct-bulk-share">' + N.icon('shareArrow', 15) + 'Поделиться</button>' +
      '<button type="button" class="btn btn--soft btn--sm" data-action="ct-bulk-group" aria-haspopup="menu">' + N.icon('usersRound', 15) + 'В группу</button>' +
      '<button type="button" class="btn btn--ghost btn--sm" data-action="ct-bulk-csv">' + N.icon('download', 15) + 'CSV</button>' +
      '<button type="button" class="btn btn--ghost btn--sm ct-bulk__x" data-action="ct-bulk-clear">' + N.icon('x', 15) + 'Снять выбор</button></div>';
  }

  function render(el) {
    root = el || root; if (!root) return;
    N.api.listContacts(N.app.ui.direction).then(function (r) {
      list = r;
      Object.keys(sel).forEach(function (id) { if (!list.some(function (c) { return c.id === id; })) delete sel[id]; });
      root.innerHTML = '<div class="module">' +
        '<header class="module__head"><div><h1 class="module__title">' + N.icon('contacts', 22) + 'Контакты</h1>' +
        '<p class="module__sub">' + list.length + ' ' + N.plural(list.length, 'контакт', 'контакта', 'контактов') + ' · ' + N.esc(N.app.dirTitle(N.app.ui.direction)) + ' · клик по строке — открыть чат</p></div>' +
        '<div class="module__head-actions"><button type="button" class="btn btn--ghost" data-action="ct-csv">' + N.icon('download', 16) + 'Экспорт CSV</button>' +
        '<button type="button" class="btn btn--primary" data-action="ct-new">' + N.icon('userPlus', 16) + 'Новый контакт</button></div></header>' +
        '<div class="ct-toolbar">' + tabsHtml() +
        '<div class="pop-search ct-search">' + N.icon('search', 16) + '<input type="text" class="pop-search__input" data-f="q" placeholder="ФИО, ученик, телефон, @telegram, группа" value="' + N.esc(f.q) + '"></div>' +
        '<span data-role="ct-fbtn">' + N.ui.peopleFilter.button(pf()) + '</span>' +
        '<label class="ct-by">' + N.icon('list', 15) + '<select class="input input--sm" data-f="by" aria-label="Группировать">' +
        [['none', 'Без группировки'], ['group', 'По учебной группе'], ['course', 'По курсу']].map(function (o) { return '<option value="' + o[0] + '"' + (f.by === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
        '</select></label></div>' +
        '<div data-role="ct-bd"></div>' +
        '<div class="filter-chips ct-chips" data-role="ct-chips">' + N.ui.peopleFilter.chips(pf()) + '</div>' +
        '<div data-role="ct-bulk">' + bulkHtml() + '</div>' +
        '<div class="ct-table-wrap"><table class="ct-table"><thead><tr><th class="ct-check"><label class="ct-check__box" aria-label="Выбрать всех видимых"><input type="checkbox" data-sel="all"><span class="check-row__box">' + N.icon('check', 14) + '</span></label></th>' +
        '<th>Контакт</th><th>Телефон / Telegram</th><th>Учёба</th><th>Согласия</th><th></th></tr></thead><tbody data-role="ct-body">' + bodyHtml() + '</tbody></table></div>' +
        '<p class="ct-foot" data-role="ct-foot"></p></div>';
      paintMeta();
      paintBirthdays();
    });
  }

  /* Дни рождения: лента ближайших за 30 дней над таблицей. Сегодняшние — первыми, с кнопкой «Поздравить». */
  function paintBirthdays() {
    N.api.birthdays(N.app.ui.direction, 30).then(function (bd) {
      var el = root && N.$('[data-role="ct-bd"]', root); if (!el) return;
      if (!bd.length) { el.innerHTML = ''; return; }
      el.innerHTML = '<section class="ct-bd" aria-label="Дни рождения"><div class="ct-bd__head">' + N.icon('cake', 16) + '<b>Дни рождения</b><span>ближайшие 30 дней · ' + bd.length + '</span></div>' +
        '<div class="ct-bd__list">' + bd.map(function (x) {
          return '<div class="ct-bd__it' + (x.days === 0 ? ' is-today' : '') + '"><button type="button" class="ct-bd__main" data-action="ct-bd-open" data-id="' + x.id + '">' + N.avatar(x.name, 32) +
            '<span><b>' + N.esc(x.name.split(' ').slice(0, 2).join(' ')) + '</b><small>' + N.esc(x.when) + ' · ' + (x.days === 0 ? 'исполняется ' : 'исполнится ') + x.age + '</small></span></button>' +
            (x.days === 0 ? '<button type="button" class="btn btn--soft btn--sm" data-action="ct-bd-greet" data-id="' + x.id + '">Поздравить</button>' : '') + '</div>';
        }).join('') + '</div></section>';
    });
  }
  function greet(id) {
    N.app.setView('chats'); N.app.openDialog(id);
    setTimeout(function () {
      var d = N.ui.chatView.current(); if (!d || d.id !== id) return;
      N.ui.composer.insertText(N.api.personalize('{имя}, с днём рождения! Желаем здоровья, вдохновения и успехов в учёбе. Команда STEP', d));
    }, 60);
  }

  function paintMeta() {
    if (!root) return;
    var v = visible(), foot = N.$('[data-role="ct-foot"]', root), all = N.$('input[data-sel="all"]', root);
    if (foot) foot.textContent = v.length === list.length ? 'Всего: ' + list.length : 'Показано ' + v.length + ' из ' + list.length;
    if (all) { var n = v.filter(function (c) { return sel[c.id]; }).length; all.checked = v.length > 0 && n === v.length; all.indeterminate = n > 0 && n < v.length; }
    var b = N.$('[data-role="ct-bulk"]', root); if (b) b.innerHTML = bulkHtml();
  }
  function paintBody() {
    var b = root && N.$('[data-role="ct-body"]', root); if (!b) return;
    b.innerHTML = bodyHtml(); paintMeta();
  }
  function paintFilter() {
    var b = N.$('[data-role="ct-fbtn"] .filters-btn', root), c = N.$('[data-role="ct-chips"]', root);
    if (b) N.ui.peopleFilter.syncButton(b, pf());
    if (c) c.innerHTML = N.ui.peopleFilter.chips(pf());
    paintBody();
  }

  function csv(rowsList) {
    var head = ['ФИО', 'Роль', 'Ученик', 'Телефон', 'Мессенджер', 'Telegram', 'E-mail', 'Учебная группа', 'Курс', 'Согласие ПД'];
    var rows = rowsList.map(function (c) {
      return [c.name, c.role === 'parent' ? 'Родитель' : 'Студент', c.childName || '', c.phone, N.channels.title(c.channel), c.telegram || '', c.email || '', c.group || '', c.course,
        c.consent && c.consent.pd ? 'да' : 'нет'];
    });
    var text = '﻿' + [head].concat(rows).map(function (r) { return r.map(function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n');
    N.download('nexus_contacts_' + N.app.ui.direction + '.csv', text, 'text/csv;charset=utf-8');
    N.toast.info('Выгружено контактов: ' + rows.length, 'download');
  }

  function menu(anchor, c) {
    N.popover.open(anchor, {
      html: '<div class="menu" role="menu">' + N.ui.mi('chat', 'chat', 'Открыть чат') +
        N.ui.mi('share', 'shareArrow', 'Поделиться контактом', { disabled: c.anonymized }) +
        N.ui.mi('edit', 'edit', 'Изменить данные') +
        N.ui.mi('broadcast', 'megaphone', 'Написать в рассылке') + N.ui.mi('export', 'download', 'Выгрузить данные (JSON)') +
        N.ui.mi('anon', 'shield', 'Обезличить', { disabled: c.anonymized }) + '<div class="menu-sep"></div>' + N.ui.mi('del', 'trash', 'Удалить контакт', { danger: true }) + '</div>',
      placement: 'bottom-end', role: 'menu',
      onAction: function (a, t, e, h) {
        h.close();
        if (a === 'chat') N.app.openDialog(c.id);
        if (a === 'share' && N.ui.shareContactToChats) N.ui.shareContactToChats(c);
        if (a === 'edit') N.ui.contactForm.openEdit(c.id);
        if (a === 'broadcast') N.app.setView('broadcasts', { contactIds: [c.id] });
        if (a === 'export') N.ui.contactForm.exportData(c.id);
        if (a === 'anon') N.ui.contactForm.anonymize(c.id, c.name);
        if (a === 'del') N.ui.contactForm.remove(c.id, c.name);
      }
    });
  }

  /** «В группу»: добавить выбранных в свою группу или создать новую из них. */
  function toGroup(anchor) {
    var ids = selIds();
    N.api.listGroups(N.app.ui.direction).then(function (r) {
      N.popover.open(anchor, {
        html: '<div class="menu" role="menu">' + N.ui.mi('new', 'plus', 'Новая группа из выбранных') +
          (r.managed.length ? '<div class="menu-sep"></div>' + r.managed.map(function (g) {
            return N.ui.mi('add', 'usersRound', g.name, { hint: g.memberIds.length + ' ' + N.plural(g.memberIds.length, 'участник', 'участника', 'участников'), data: { id: g.id } });
          }).join('') : '') + '</div>',
        placement: 'bottom-start', role: 'menu',
        onAction: function (a, t, e, h) {
          h.close();
          if (a === 'new') N.ui.groups.openEditor(null, null, { memberIds: ids });
          if (a === 'add') {
            var g = r.managed.find(function (x) { return x.id === t.dataset.id; }); if (!g) return;
            var merged = g.memberIds.concat(ids.filter(function (id) { return g.memberIds.indexOf(id) === -1; }));
            var added = merged.length - g.memberIds.length;
            N.api.updateGroup(g.id, { memberIds: merged }).then(function () {
              N.toast.show({ icon: 'usersRound', title: added ? 'Добавлено в «' + g.name + '»: ' + added : 'Все уже в «' + g.name + '»', text: 'Нажмите, чтобы открыть группу',
                onClick: function () { N.app.setView('groups'); N.ui.groups.openEditor(g.id); } });
            });
          }
        }
      });
    });
  }

  function mount(el) {
    root = el;
    root.addEventListener('click', function (e) {
      if (N.app.view !== 'contacts') return;
      if (e.target.closest('.ct-check__box')) return;          // чекбокс обрабатывает change
      var a = e.target.closest('[data-action]'); if (!a || !root.contains(a)) return;
      if (N.ui.peopleFilter.handle(a, pf(), list, { onChange: paintFilter, flags: true })) return;
      var act = a.dataset.action; if (act.indexOf('ct-') !== 0) return;
      var tr = a.closest('tr[data-id]'), c = tr && list.find(function (x) { return x.id === tr.dataset.id; });
      switch (act) {
        case 'ct-new': N.ui.contactForm.openNew(); break;
        case 'ct-bd-open': N.app.openDialog(a.dataset.id); break;
        case 'ct-bd-greet': greet(a.dataset.id); break;
        case 'ct-csv': csv(visible()); break;
        case 'ct-role': f.role = a.dataset.r; N.$$('[data-action="ct-role"]', root).forEach(function (b) { b.setAttribute('aria-selected', String(b === a)); }); paintBody(); break;
        case 'ct-reset': f.q = ''; f.role = 'all'; f.pf = null; render(); break;
        case 'ct-row': case 'ct-chat': if (c) N.app.openDialog(c.id); break;
        case 'ct-share': if (c && N.ui.shareContactToChats) N.ui.shareContactToChats(c); break;
        case 'ct-edit': if (c) N.ui.contactForm.openEdit(c.id); break;
        case 'ct-copy': if (c && c.phone) N.copyText(N.fmtPhone(c.phone)).then(function () { N.toast.info('Номер скопирован', 'copy', N.fmtPhone(c.phone)); }); break;
        case 'ct-menu': if (c) menu(a, c); break;
        case 'ct-pick-bucket':
          var ids = a.dataset.ids.split(','), all = ids.every(function (id) { return sel[id]; });
          ids.forEach(function (id) { sel[id] = !all; }); paintBody(); break;
        case 'ct-bulk-broadcast': N.app.setView('broadcasts', { contactIds: selIds() }); break;
        case 'ct-bulk-share': if (N.ui.shareContactToChats) N.ui.shareContactToChats(list.filter(function (x) { return sel[x.id]; })); break;
        case 'ct-bulk-group': toGroup(a); break;
        case 'ct-bulk-csv': csv(list.filter(function (x) { return sel[x.id]; })); break;
        case 'ct-bulk-clear': sel = {}; paintBody(); break;
      }
    });
    root.addEventListener('input', function (e) { if (e.target.dataset.f === 'q' && N.app.view === 'contacts') { f.q = e.target.value; paintBody(); } });
    root.addEventListener('change', function (e) {
      if (N.app.view !== 'contacts') return;
      var t = e.target;
      if (t.dataset.sel === 'all') { visible().forEach(function (c) { sel[c.id] = t.checked; }); paintBody(); return; }
      if (t.dataset.sel) { sel[t.dataset.sel] = t.checked; t.closest('tr').classList.toggle('is-on', t.checked); paintMeta(); return; }
      if (t.dataset.f === 'by') { f.by = t.value; paintBody(); }
    });
  }

  N.ui.contacts = { mount: mount, render: render };
})(window.Nexus);
