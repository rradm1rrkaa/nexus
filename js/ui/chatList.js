/* Nexus — левая колонка «Чаты»: поиск, виджет «ждут ответа», фильтры, список диалогов.
   Строка без рамок и цветных краёв; непрочитанное — только счётчиком справа. */
(function (N) {
  'use strict';
  var root, listEl, pillEl, filtersBtn, chipsEl, tabsEl, token = 0, lastList = [];
  var TABS = [{ id: 'all', l: 'Все' }, { id: 'mine', l: 'Мои' }, { id: 'direct', l: 'Личные' }, { id: 'groups', l: 'Группы' }];

  function mount(el) {
    root = el;
    el.innerHTML =
      '<div class="side-head">' +
      '  <div class="search" id="searchBox"></div>' +
      '  <div class="side-tools">' +
      '    <button type="button" class="awaiting-pill" id="awaitingPill" aria-pressed="false"></button>' +
      '    <button type="button" class="filters-btn" id="filtersBtn" aria-haspopup="dialog" aria-expanded="false"></button>' +
      '    <button type="button" class="filters-btn new-btn" id="newBtn" aria-haspopup="menu" aria-expanded="false" aria-label="Создать" data-tip="Контакт, группа, рассылка" data-tip-pos="bottom-end">' + N.icon('plus', 20) + '</button>' +
      '  </div>' +
      '  <div class="list-tabs" id="listTabs" role="tablist" aria-label="Раздел списка"></div>' +
      '  <div class="filter-chips" id="filterChips" hidden></div>' +
      '</div>' +
      '<div class="chat-list" id="chatList" aria-label="Диалоги"></div>';
    listEl = N.$('#chatList', el);
    pillEl = N.$('#awaitingPill', el);
    filtersBtn = N.$('#filtersBtn', el);
    chipsEl = N.$('#filterChips', el);
    tabsEl = N.$('#listTabs', el);
    tabsEl.addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]'); if (b) N.app.updateUi({ listTab: b.dataset.tab });
    });
    N.$('#newBtn', el).addEventListener('click', function () { N.ui.openCreateMenu(this); });

    N.ui.search.mount(N.$('#searchBox', el), {
      onQuery: function (q) { N.app.query = q; render(); },
      onOpenContact: function (id) { N.app.openDialog(id); },
      onOpenMessage: function (dialogId, msgId) { N.app.openDialog(dialogId, { highlight: msgId }); },
      onApplyFilter: function (kind, value) { N.ui.filters.apply(kind, value); }
    });

    // ДОПУЩЕНИЕ: счётчик «ждут ответа» кликабелен — заменяет удалённую вкладку и включает фильтр.
    pillEl.addEventListener('click', function () { N.app.updateUi({ onlyAwaiting: !N.app.ui.onlyAwaiting }); });
    filtersBtn.addEventListener('click', function () { N.ui.filters.open(filtersBtn); });
    chipsEl.addEventListener('click', function (e) {
      var b = e.target.closest('[data-action]'); if (!b) return;
      if (b.dataset.action === 'remove-filter') N.ui.filters.remove(b.dataset.kind, N.ui.filters.parse(b.dataset.kind, b.dataset.value));
      if (b.dataset.action === 'remove-awaiting') N.app.updateUi({ onlyAwaiting: false });
    });

    listEl.addEventListener('click', function (e) {
      var a = e.target.closest('[data-action]'); if (!a) return;
      var act = a.dataset.action;
      if (act === 'bd-hide') { try { localStorage.setItem(BD_HIDE(), new Date().toDateString()); } catch (err) { /* ignore */ } render(); return; }
      if (act === 'bd-open') { N.app.openDialog(a.dataset.id); return; }
      if (act === 'bd-greet') { greet(a.dataset.id); return; }
      if (act === 'reset-filters') { N.ui.filters.reset(); N.ui.search.clear(); N.app.updateUi({ listTab: 'all' }); return; }
      var row = a.closest('.chat-row'); if (!row) return;
      if (act === 'row-menu') { e.stopPropagation(); openRowMenu(row.dataset.id, a); return; }
      if (act === 'open') N.app.openDialog(row.dataset.id);
    });
    listEl.addEventListener('keydown', function (e) {
      var row = e.target.closest('.chat-row');
      if (!row || e.target !== row) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); N.app.openDialog(row.dataset.id); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        var rows = N.$$('.chat-row', listEl), i = rows.indexOf(row) + (e.key === 'ArrowDown' ? 1 : -1);
        if (rows[i]) rows[i].focus();
      }
    });
    listEl.addEventListener('contextmenu', function (e) {
      var row = e.target.closest('.chat-row'); if (!row) return;
      e.preventDefault();
      openRowMenu(row.dataset.id, null, e.clientX, e.clientY);
    });
  }

  function openRowMenu(id, anchor, x, y) {
    var d = lastList.find(function (it) { return it.id === id; }); if (!d) return;
    var html = '<div class="menu" role="menu">' +
      N.ui.mi('toggle-pin', d.pinned ? 'pinOff' : 'pin', d.pinned ? 'Открепить' : 'Закрепить') +
      N.ui.mi('mark-unread', 'chat', 'Отметить непрочитанным', { disabled: d.unread > 0 }) +
      N.ui.mi('owner', 'userSwap', 'Сменить ответственного') + '</div>';
    var opts = {
      html: html, role: 'menu', placement: 'bottom-end', label: 'Действия с диалогом',
      onAction: function (action, t, ev, h) {
        if (action === 'toggle-pin') {
          h.close();
          N.api.togglePin(id).then(function (r) {
            if (!r.ok && r.reason === 'limit') N.toast.show({ icon: 'pin', title: 'Можно закрепить до 5 чатов', text: 'Открепите один из закреплённых, чтобы добавить новый.' });
            else if (r.ok) N.toast.info(r.pinned ? 'Чат закреплён' : 'Чат откреплён', r.pinned ? 'pin' : 'pinOff');
          });
        } else if (action === 'mark-unread') {
          h.close();
          N.api.markUnread(id).then(function () { if (N.app.activeId === id) N.app.closeActive(); });
        } else if (action === 'owner') {
          var rect = (anchor || h.el).getBoundingClientRect();
          h.close();
          N.ui.openOwnerPicker(null, id, rect);
        }
      }
    };
    if (anchor) N.popover.open(anchor, opts); else N.popover.openAt(x, y, opts);
  }

  /* ---------- рендер ---------- */
  function ticksHtml(m) {
    if (!m || m.from !== 'staff' || !m.status || m.status === 'scheduled') return '';
    if (m.status === 'sent') return '<span class="ticks" aria-label="Отправлено">' + N.icon('check', 16) + '</span>';
    return '<span class="ticks' + (m.status === 'read' ? ' is-read' : '') + '" aria-label="' + (m.status === 'read' ? 'Прочитано' : 'Доставлено') + '">' + N.icon('checkDouble', 16) + '</span>';
  }

  function previewHtml(d) {
    if (N.app.typing[d.id]) return { cls: ' is-typing', html: '<span class="txt">печатает…</span>' };
    var m = d.last; if (!m) return { cls: '', html: '' };
    var icon = '', text = m.text || '';
    if (m.type === 'image') { icon = 'image'; text = m.text || 'Фото'; }
    else if (m.type === 'file') { icon = 'file'; text = 'Файл: ' + (m.attachment && m.attachment.name); }
    else if (m.type === 'voice') { icon = 'mic'; text = 'Голосовое ' + N.fmtDuration(m.attachment.duration) + (m.transcript ? ' · ' + m.transcript : ''); }
    else if (m.type === 'video_note') { icon = 'circleVideo'; text = 'Видеосообщение ' + N.fmtDuration(m.attachment.duration); }
    else if (m.type === 'sticker') { icon = 'sticker'; text = 'Стикер'; }
    var who = m.senderName ? '<span class="chat-row__who">' + N.esc(N.firstName(m.senderName.split(/\s+/)[1] || m.senderName)) + ':</span>' : '';
    return { cls: '', html: ticksHtml(m) + who + (icon ? N.icon(icon, 15, 'chat-row__type') : '') + '<span class="txt">' + N.esc(text) + '</span>' };
  }

  // ДОПУЩЕНИЕ: активная строка без цветной подсветки — только нейтральный фон --row-active-bg (обнуляется в tokens.css).
  function bdToday(d) { var b = d.kind !== 'group' && N.bday(d.birthDate); return !!b && b.days === 0; }

  /* ---------- напоминание о днях рождения: сегодня и ближайшая неделя ---------- */
  var BD_HIDE = function () { return 'nexus:bdHide:' + N.store.accountId; };
  function bdHidden() { try { return localStorage.getItem(BD_HIDE()) === new Date().toDateString(); } catch (e) { return false; } }
  function bdHtml(list) {
    if (!list.length || bdHidden()) return '';
    var today = list.filter(function (x) { return x.days === 0; }), soon = list.filter(function (x) { return x.days > 0; });
    return '<section class="bd-card" aria-label="Дни рождения"><div class="bd-card__head">' + N.icon('cake', 16) +
      '<span class="bd-card__title">' + (today.length ? 'Сегодня день рождения' : 'Скоро дни рождения') + '</span>' +
      '<button type="button" class="icon-btn icon-btn--xs" data-action="bd-hide" aria-label="Скрыть до завтра" data-tip="Скрыть до завтра" data-tip-pos="bottom-end">' + N.icon('x', 16) + '</button></div>' +
      today.concat(soon).slice(0, 4).map(function (x) {
        return '<div class="bd-row' + (x.days === 0 ? ' is-today' : '') + '"><button type="button" class="bd-row__main" data-action="bd-open" data-id="' + x.id + '">' + N.avatar(x.name, 28) +
          '<span class="bd-row__body"><span class="bd-row__name">' + N.esc(x.name) + '</span><span class="bd-row__when">' + N.esc(x.when) + ' · ' + (x.days === 0 ? 'исполняется ' : 'исполнится ') + x.age + '</span></span></button>' +
          (x.days === 0 ? '<button type="button" class="btn btn--soft btn--sm" data-action="bd-greet" data-id="' + x.id + '">Поздравить</button>' : '') + '</div>';
      }).join('') +
      (list.length > 4 ? '<div class="bd-card__more">и ещё ' + (list.length - 4) + '</div>' : '') + '</section>';
  }
  function greet(id) {
    N.app.setView('chats'); N.app.openDialog(id);
    setTimeout(function () {
      var d = N.ui.chatView.current(); if (!d || d.id !== id) return;
      N.ui.composer.insertText(N.api.personalize('{имя}, с днём рождения! Желаем здоровья, вдохновения и успехов в учёбе. Команда STEP', d));
    }, 60);
  }

  function rowHtml(d) {
    var p = previewHtml(d), active = N.app.activeId === d.id;
    var timer = d.replyTimer && d.status === 'open'
      ? '<span class="chat-row__timer' + (d.timerOverdue ? ' is-overdue' : '') + '" title="' + (d.timerOverdue ? 'Просрочено: ответить до ' : 'Ответить до ') + N.fmtTime(d.replyTimer.dueAt) + '">' + N.icon('alarm', 14) + '</span>'
      : '';
    var sched = d.hasScheduled ? '<span class="chat-row__timer" title="Есть запланированное сообщение">' + N.icon('clock', 14) + '</span>' : '';
    var who = d.kind === 'group' ? 'Группа' : d.role === 'parent' ? 'Родитель' : 'Студент';
    var av = d.kind === 'group' ? '<span class="avatar avatar--group" style="--s:44px" aria-hidden="true">' + N.icon('usersRound', 22) + '</span>' : N.avatar(d.name, 44);
    return '<div class="chat-row' + (active ? ' is-active' : '') + (d.status === 'closed' ? ' is-closed' : '') + (d.unread ? ' has-unread' : '') + '" role="button" tabindex="0" data-action="open" data-id="' + d.id + '"' +
      (active ? ' aria-current="true"' : '') + ' aria-label="' + N.esc(d.name + ', ' + who + (d.unread ? ', непрочитанных: ' + d.unread : '')) + '">' +
      '<span class="av-wrap">' + av + N.channels.badge(d.channel, 11) + '</span>' +
      '<div class="chat-row__body">' +
      '  <div class="chat-row__top"><span class="chat-row__name">' + N.esc(d.name) + '</span>' + (bdToday(d) ? '<span class="chat-row__bd" title="Сегодня день рождения">' + N.icon('cake', 14) + '</span>' : '') +
      '    <span class="chat-row__time' + (d.unread ? ' is-unread' : '') + '">' + timer + sched + N.esc(N.fmtListDate(d.lastAt)) + '</span></div>' +
      '  <div class="chat-row__bottom"><span class="chat-row__preview' + p.cls + '">' + p.html + '</span>' +
      '    <span class="chat-row__badges">' + (d.pinned ? '<span class="chat-row__pin" aria-label="Закреплён">' + N.icon('pin', 15) + '</span>' : '') +
      (d.unread ? '<span class="unread-badge">' + d.unread + '</span>' : '') + '</span></div>' +
      '</div>' +
      '<button type="button" class="icon-btn chat-row__more" data-action="row-menu" aria-label="Действия с диалогом" aria-haspopup="menu">' + N.icon('more', 18) + '</button>' +
      '</div>';
  }

  function renderPill(stats) {
    var on = !!N.app.ui.onlyAwaiting;
    pillEl.setAttribute('aria-pressed', String(on));
    pillEl.title = on ? 'Показать все диалоги' : 'Показать только диалоги, где ждут ответа';
    pillEl.innerHTML = N.icon('clock', 18) + '<b>' + stats.awaiting + '</b><span class="awaiting-pill__label">' + N.plural(stats.awaiting, 'ждёт ответа', 'ждут ответа', 'ждут ответа') + '</span>' +
      (stats.overdue ? '<span class="awaiting-pill__overdue"><span class="dot"></span>' + stats.overdue + ' просрочено</span>' : '');
    pillEl.setAttribute('aria-label', stats.awaiting + ' ждут ответа' + (stats.overdue ? ', ' + stats.overdue + ' просрочено' : '') + (on ? '. Фильтр включён' : ''));
  }

  function renderTabs(stats) {
    var cur = N.app.ui.listTab || 'all';
    tabsEl.innerHTML = TABS.map(function (t) {
      var n = t.id === 'mine' ? stats.mine : t.id === 'groups' ? stats.groups : 0;
      return '<button type="button" class="list-tab" role="tab" data-tab="' + t.id + '" aria-selected="' + (cur === t.id) + '">' + t.l +
        (n ? '<span class="list-tab__n">' + n + '</span>' : '') + '</button>';
    }).join('');
  }

  function renderFilters() {
    var n = N.ui.filters.count();
    filtersBtn.innerHTML = N.icon('filter', 18) + (n ? '<span class="filters-btn__count">' + n + '</span>' : '');
    filtersBtn.classList.toggle('is-active', n > 0);
    filtersBtn.setAttribute('aria-label', 'Фильтры' + (n ? ' (' + n + ')' : ''));
    filtersBtn.setAttribute('data-tip', n ? 'Фильтры (' + n + ')' : 'Фильтры');
    filtersBtn.setAttribute('data-tip-pos', 'bottom-end');
    var chips = N.ui.filters.chipsHtml();
    chipsEl.innerHTML = chips;
    chipsEl.hidden = !chips;
  }

  function render() {
    if (!listEl) return;
    var t = ++token, ui = N.app.ui;
    Promise.all([
      N.api.getDialogs({ direction: ui.direction, filters: ui.filters, onlyAwaiting: ui.onlyAwaiting, query: N.app.query, tab: ui.listTab }),
      N.api.getStats(ui.direction),
      N.api.birthdays(ui.direction, 7)
    ]).then(function (res) {
      if (t !== token) return;
      var list = res[0];
      lastList = list;
      renderPill(res[1]);
      renderFilters();
      renderTabs(res[1]);
      N.app.setRailBadge(res[1].unread);
      if (!list.length) {
        var filtered = N.ui.filters.count() || ui.onlyAwaiting || (N.app.query || '').trim() || (ui.listTab && ui.listTab !== 'all');
        listEl.innerHTML = '<div class="empty-state empty-state--list">' + N.illustrations.notFound +
          '<h3>' + (filtered ? 'Нет диалогов по выбранным фильтрам' : 'Диалогов пока нет') + '</h3>' +
          (filtered ? '<button type="button" class="btn btn--soft" data-action="reset-filters">Сбросить фильтры</button>' : '') + '</div>';
        return;
      }
      var pinned = list.filter(function (d) { return d.pinned; });
      var rest = list.filter(function (d) { return !d.pinned; });
      var html = (!ui.listTab || ui.listTab === 'all') && !(N.app.query || '').trim() ? bdHtml(res[2]) : '';
      if (pinned.length) html += '<div class="list-label" role="presentation">' + N.icon('pin', 14) + 'Закреплённые</div>' + pinned.map(rowHtml).join('');
      if (rest.length) html += (pinned.length ? '<div class="list-label" role="presentation">Все диалоги</div>' : '') + rest.map(rowHtml).join('');
      var focusedId = document.activeElement && document.activeElement.closest && document.activeElement.closest('.chat-row') ? document.activeElement.closest('.chat-row').dataset.id : null;
      var st = listEl.scrollTop;
      listEl.innerHTML = html;
      listEl.scrollTop = st;
      if (focusedId) { var r = listEl.querySelector('.chat-row[data-id="' + focusedId + '"]'); if (r) r.focus({ preventScroll: true }); }
    });
  }

  /** Лёгкое обновление подсветки активной строки без запроса данных. */
  function markActive() {
    if (!listEl) return;
    N.$$('.chat-row', listEl).forEach(function (r) {
      var on = r.dataset.id === N.app.activeId;
      r.classList.toggle('is-active', on);
      if (on) r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current');
    });
  }

  N.ui.chatList = { mount: mount, render: render, markActive: markActive };
})(window.Nexus);
