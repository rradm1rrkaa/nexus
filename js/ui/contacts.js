/* Nexus — модуль «Контакты»: база студентов и родителей направления, поиск и фильтры,
   управление персональными данными (изменить, выгрузить, обезличить, удалить), экспорт CSV. */
(function (N) {
  'use strict';
  var root = null, list = [], f = { q: '', role: 'all', channel: 'all', consent: 'all' };

  function visible() {
    var ql = f.q.trim().toLowerCase();
    return list.filter(function (c) {
      if (f.role !== 'all' && c.role !== f.role) return false;
      if (f.channel !== 'all' && c.channel !== f.channel) return false;
      if (f.consent === 'no-mailing' && c.consent && c.consent.mailing) return false;
      if (f.consent === 'anonymized' && !c.anonymized) return false;
      return !ql || c.name.toLowerCase().indexOf(ql) !== -1 || (c.childName || '').toLowerCase().indexOf(ql) !== -1 ||
        (c.group || '').toLowerCase().indexOf(ql) !== -1 || c.phone.replace(/\D/g, '').indexOf(ql.replace(/\D/g, '') || '§') !== -1 || (c.email || '').toLowerCase().indexOf(ql) !== -1;
    });
  }

  function rowHtml(c) {
    var consent = c.consent || {};
    return '<tr data-id="' + c.id + '">' +
      '<td><button type="button" class="ct-name" data-action="ct-open"><span class="av-wrap">' + N.avatar(c.name, 32) + N.channels.badge(c.channel, 10) + '</span>' +
      '<span><b>' + N.highlight(c.name, f.q) + '</b><small>' + (c.role === 'parent' ? 'Родитель · ' + N.esc(c.childName || '') : 'Студент') + '</small></span></button></td>' +
      '<td class="ct-mono">' + N.esc(c.phone ? N.fmtPhone(c.phone) : '—') + (c.telegram ? '<small class="ct-tg">@' + N.esc(c.telegram) + '</small>' : '') + '</td>' +
      '<td>' + N.esc(c.group || '—') + '<small>' + N.esc(c.track) + ' · ' + c.course + ' курс</small></td>' +
      '<td>' + (c.anonymized ? '<span class="pd-pill is-off">обезличен</span>' :
        '<span class="pd-pill' + (consent.pd ? '' : ' is-off') + '" title="Согласие на обработку ПД">' + N.icon('shield', 12) + 'ПД</span>' +
        '<span class="pd-pill' + (consent.mailing ? '' : ' is-off') + '" title="Согласие на рассылки">' + N.icon('megaphone', 12) + 'рассылки</span>') + '</td>' +
      '<td class="ct-actions"><button type="button" class="icon-btn icon-btn--xs" data-action="ct-chat" aria-label="Открыть чат" data-tip="Открыть чат" data-tip-pos="bottom-end">' + N.icon('chat', 17) + '</button>' +
      '<button type="button" class="icon-btn icon-btn--xs" data-action="ct-menu" aria-label="Действия" aria-haspopup="menu">' + N.icon('more', 17) + '</button></td></tr>';
  }

  function render(el) {
    root = el || root; if (!root) return;
    N.api.listContacts(N.app.ui.direction).then(function (r) {
      list = r;
      var v = visible();
      var sel = function (key, opts) {
        return '<select class="input input--sm" data-f="' + key + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (f[key] === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>';
      };
      root.innerHTML = '<div class="module">' +
        '<header class="module__head"><div><h1 class="module__title">' + N.icon('contacts', 22) + 'Контакты</h1>' +
        '<p class="module__sub">' + list.length + ' ' + N.plural(list.length, 'контакт', 'контакта', 'контактов') + ' · ' + N.esc(N.app.dirTitle(N.app.ui.direction)) + ' · персональные данные видят только сотрудники</p></div>' +
        '<div class="module__head-actions"><button type="button" class="btn btn--ghost" data-action="ct-csv">' + N.icon('download', 16) + 'Экспорт CSV</button>' +
        '<button type="button" class="btn btn--primary" data-action="ct-new">' + N.icon('userPlus', 16) + 'Новый контакт</button></div></header>' +
        '<div class="module__toolbar"><div class="pop-search ct-search">' + N.icon('search', 16) + '<input type="text" class="pop-search__input" data-f="q" placeholder="ФИО, ученик, телефон, e-mail, группа" value="' + N.esc(f.q) + '"></div>' +
        sel('role', [['all', 'Все роли'], ['student', 'Студенты'], ['parent', 'Родители']]) +
        sel('channel', [['all', 'Все мессенджеры'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram']]) +
        sel('consent', [['all', 'Любые согласия'], ['no-mailing', 'Без согласия на рассылки'], ['anonymized', 'Обезличенные']]) + '</div>' +
        '<div class="ct-table-wrap"><table class="ct-table"><thead><tr><th>Контакт</th><th>Телефон / Telegram</th><th>Учёба</th><th>Согласия</th><th></th></tr></thead><tbody data-role="ct-body">' +
        (v.length ? v.map(rowHtml).join('') : '<tr><td colspan="5" class="pick-empty">Нет контактов по выбранному фильтру</td></tr>') + '</tbody></table></div></div>';
    });
  }

  function paintBody() {
    var b = root && N.$('[data-role="ct-body"]', root); if (!b) return;
    var v = visible();
    b.innerHTML = v.length ? v.map(rowHtml).join('') : '<tr><td colspan="5" class="pick-empty">Нет контактов по выбранному фильтру</td></tr>';
  }

  function csv() {
    var head = ['ФИО', 'Роль', 'Ученик', 'Телефон', 'Мессенджер', 'Telegram', 'E-mail', 'Учебная группа', 'Курс', 'Согласие ПД', 'Согласие на рассылки'];
    var rows = visible().map(function (c) {
      return [c.name, c.role === 'parent' ? 'Родитель' : 'Студент', c.childName || '', c.phone, N.channels.title(c.channel), c.telegram || '', c.email || '', c.group || '', c.course,
        c.consent && c.consent.pd ? 'да' : 'нет', c.consent && c.consent.mailing ? 'да' : 'нет'];
    });
    var text = '﻿' + [head].concat(rows).map(function (r) { return r.map(function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n');
    N.download('nexus_contacts_' + N.app.ui.direction + '.csv', text, 'text/csv;charset=utf-8');
    N.toast.info('Выгружено контактов: ' + rows.length, 'download');
  }

  function menu(anchor, c) {
    N.popover.open(anchor, {
      html: '<div class="menu" role="menu">' + N.ui.mi('edit', 'edit', 'Изменить данные') + N.ui.mi('export', 'download', 'Выгрузить данные (JSON)') +
        N.ui.mi('anon', 'shield', 'Обезличить', { disabled: c.anonymized }) + '<div class="menu-sep"></div>' + N.ui.mi('del', 'trash', 'Удалить контакт', { danger: true }) + '</div>',
      placement: 'bottom-end', role: 'menu',
      onAction: function (a, t, e, h) {
        h.close();
        if (a === 'edit') N.ui.contactForm.openEdit(c.id);
        if (a === 'export') N.ui.contactForm.exportData(c.id);
        if (a === 'anon') N.ui.contactForm.anonymize(c.id, c.name);
        if (a === 'del') N.ui.contactForm.remove(c.id, c.name);
      }
    });
  }

  function mount(el) {
    root = el;
    root.addEventListener('click', function (e) {
      var a = e.target.closest('[data-action]'); if (!a || !root.contains(a)) return;
      var act = a.dataset.action; if (act.indexOf('ct-') !== 0) return;
      var tr = a.closest('tr'), c = tr && list.find(function (x) { return x.id === tr.dataset.id; });
      if (act === 'ct-new') N.ui.contactForm.openNew();
      if (act === 'ct-csv') csv();
      if (act === 'ct-open' && c) N.ui.contactForm.openEdit(c.id);
      if (act === 'ct-chat' && c) { N.app.setView('chats'); N.app.openDialog(c.id); }
      if (act === 'ct-menu' && c) menu(a, c);
    });
    root.addEventListener('input', function (e) { if (e.target.dataset.f === 'q' && N.app.view === 'contacts') { f.q = e.target.value; paintBody(); } });
    root.addEventListener('change', function (e) { var k = e.target.dataset.f; if (k && k !== 'q' && N.app.view === 'contacts') { f[k] = e.target.value; paintBody(); } });
  }

  N.ui.contacts = { mount: mount, render: render };
})(window.Nexus);
