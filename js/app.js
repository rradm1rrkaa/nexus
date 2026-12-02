/* Nexus — инициализация, роутинг «Чаты / Заметки», topbar и rail, связка модулей. */
(function (N) {
  'use strict';
  var app = N.app = {
    account: null, directory: null, ui: null,
    view: 'chats', activeId: null, typing: {}, query: '', panelOpen: false
  };

  /* ---------- хелперы для модулей ---------- */
  app.staffName = function (id) { return N.api.staffName(id); };
  app.dirTitle = function (dir) { return (app.directory.directions[dir] || {}).title || dir; };

  /** Обновить UI-настройки: сразу локально + сохранить через api (событие перерисует список). */
  app.updateUi = function (patch) {
    Object.assign(app.ui, N.clone(patch));
    N.api.setUi(patch);
  };

  app.setRailBadge = function (n) {
    var b = N.$('#railChatsBadge');
    if (!b) return;
    b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
  };

  /* ---------- навигация ---------- */
  app.openDialog = function (id, opts) {
    opts = opts || {};
    return N.api.getDialog(id).then(function (d) {
      if (!d) return;
      if (d.direction !== app.ui.direction) app.setDirection(d.direction);
      if (app.view !== 'chats') app.setView('chats');
      app.activeId = id;
      N.ui.chatList.markActive();
      N.api.markRead(id);
      N.ui.chatView.open(id, { highlight: opts.highlight });
      N.$('#app').classList.add('mobile-chat');
      if (app.panelOpen) N.api.getDialog(id).then(N.ui.contactPanel.show);
    });
  };

  /** Снять выбор диалога (например, «Отметить непрочитанным» у открытого). */
  app.closeActive = function () {
    app.activeId = null;
    N.ui.chatView.showEmpty();
    N.ui.chatList.markActive();
    app.togglePanel(false);
    N.$('#app').classList.remove('mobile-chat');
  };

  /** Мобильная кнопка «назад»: показать список, чат остаётся выбранным. */
  app.backToList = function () {
    N.$('#app').classList.remove('mobile-chat');
    app.togglePanel(false);
  };

  app.setDirection = function (dir) {
    if (app.ui.direction === dir) return;
    N.popover.close();
    app.updateUi({ direction: dir });
    app.activeId = null;
    N.ui.chatView.showEmpty();
    app.togglePanel(false);
    N.$('#app').classList.remove('mobile-chat');
    N.ui.search.clear();
    renderDirectionSeg();
  };

  app.setView = function (v) {
    app.view = v;
    var chats = v === 'chats';
    N.$('#chatsSide').hidden = !chats;
    N.$('#chatView').hidden = !chats;
    N.$('#notesSide').hidden = chats;
    N.$('#notesView').hidden = chats;
    N.$$('.rail__btn').forEach(function (b) {
      if (b.dataset.view === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    N.$('#app').classList.remove('mobile-chat');
    N.$('#app').classList.toggle('view-notes', !chats);
    if (!chats) { app.togglePanel(false); N.ui.notes.render(); }
    else if (app.activeId && window.innerWidth < 900) { /* на мобильном возвращаемся к списку */ }
  };

  app.togglePanel = function (force) {
    var open = force === undefined ? !app.panelOpen : !!force;
    if (open && (!app.activeId || app.view !== 'chats')) return;
    app.panelOpen = open;
    N.$('#app').classList.toggle('panel-open', open);
    if (open) N.api.getDialog(app.activeId).then(N.ui.contactPanel.show);
    N.ui.chatView.syncHead();
  };

  app.setTyping = function (id, on) {
    if (on) app.typing[id] = true; else delete app.typing[id];
    N.ui.chatList.render();
    N.ui.chatView.setTyping(id);
  };

  /* ---------- topbar ---------- */
  function renderDirectionSeg() {
    var seg = N.$('#dirSeg');
    if (!seg) return;
    if (!app.account.directions || app.account.directions.length < 2) { seg.hidden = true; return; }
    seg.innerHTML = app.account.directions.map(function (dir) {
      var on = dir === app.ui.direction;
      return '<button type="button" class="seg__btn" role="tab" aria-selected="' + on + '" data-dir="' + dir + '">' + N.esc(app.dirTitle(dir)) + '</button>';
    }).join('');
  }

  function renderTopbar() {
    var acc = app.account;
    N.$('#topbar').innerHTML =
      '<div class="brand">' + N.logo(32) + '<span class="brand__name">Nexus</span></div>' +
      '<div class="seg" id="dirSeg" role="tablist" aria-label="Направление"></div>' +
      '<div class="topbar__spacer"></div>' +
      '<button type="button" class="profile-btn" id="profileBtn" aria-haspopup="menu" aria-expanded="false" aria-label="Меню профиля: ' + N.esc(acc.name) + '">' +
      N.avatar(acc.name, 34) +
      '<span class="profile-btn__text"><span class="profile-btn__name">' + N.esc(acc.name) + '</span><span class="profile-btn__role">' + N.esc(acc.role) + '</span></span>' +
      N.icon('chevronDown', 16, 'profile-btn__chev') + '</button>';
    renderDirectionSeg();
    N.$('#dirSeg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-dir]'); if (b) app.setDirection(b.dataset.dir);
    });
    N.$('#dirSeg').addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var dirs = app.account.directions, i = dirs.indexOf(app.ui.direction);
      var next = dirs[(i + (e.key === 'ArrowRight' ? 1 : -1) + dirs.length) % dirs.length];
      app.setDirection(next);
      var b = N.$('[data-dir="' + next + '"]'); if (b) b.focus();
    });
    N.$('#profileBtn').addEventListener('click', function () { openProfileMenu(this); });
  }

  function profileMenuHtml() {
    var acc = app.account, on = !!app.ui.demoIncoming;
    return '<div class="profile-card">' + N.avatar(acc.name, 42) + '<div class="profile-card__text"><div class="profile-card__name">' + N.esc(acc.name) + '</div>' +
      '<div class="profile-card__role">' + N.esc(acc.role) + ' · ' + N.esc(acc.login) + '</div></div></div>' +
      '<div class="menu-sep"></div><div class="menu" role="menu">' +
      N.ui.mi('profile', 'user', 'Профиль') +
      '<button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="' + on + '" data-action="demo-toggle">' + N.icon('sparkles', 18) +
      '<span class="menu-item__body"><span class="menu-item__label">Демо: входящие сообщения</span><span class="menu-item__hint">Новое сообщение каждые 40–70 с</span></span>' +
      '<span class="switch' + (on ? ' is-on' : '') + '" aria-hidden="true"></span></button>' +
      N.ui.mi('demo-now', 'chat', 'Демо: прислать сообщение сейчас') +
      N.ui.mi('reset', 'refresh', 'Сбросить демо-данные') +
      '<div class="menu-sep"></div>' +
      N.ui.mi('logout', 'logout', 'Выйти', { danger: true }) + '</div>';
  }

  function openProfileMenu(anchor) {
    N.popover.open(anchor, {
      html: profileMenuHtml(), placement: 'bottom-end', className: 'profile-pop', role: 'menu', label: 'Меню профиля',
      onAction: function (action, t, e, h) {
        if (action === 'profile') { h.close(); N.toast.info('Профиль — раздел появится после подключения бэкенда', 'user'); }
        else if (action === 'demo-toggle') {
          app.updateUi({ demoIncoming: !app.ui.demoIncoming });
          h.setContent(profileMenuHtml());
          N.toast.info(app.ui.demoIncoming ? 'Демо-входящие включены' : 'Демо-входящие выключены', 'sparkles');
        }
        else if (action === 'demo-now') { h.close(); N.demo.triggerIncoming(); }
        else if (action === 'reset') {
          h.setContent('<div class="confirm"><div class="confirm__title">Сбросить демо-данные?</div>' +
            '<div class="confirm__text">Сообщения, закрепы, заметки и шаблоны этого аккаунта вернутся к исходным.</div>' +
            '<div class="pop-foot"><button type="button" class="btn btn--ghost" data-action="reset-cancel">Отмена</button>' +
            '<button type="button" class="btn btn--danger" data-action="reset-confirm">Сбросить</button></div></div>');
        }
        else if (action === 'reset-cancel') h.setContent(profileMenuHtml());
        else if (action === 'reset-confirm') { h.close(); N.api.resetDemo(); }
        else if (action === 'logout') { h.close(); N.auth.logout(); }
      }
    });
  }

  /* ---------- rail ---------- */
  // ДОПУЩЕНИЕ: rail выбран, чтобы «Заметки» были отдельной вкладкой, не захламляя список чатов.
  // ДОПУЩЕНИЕ: «?», тема, «Aa», «⚠» из шапки убраны; «Выйти» — в меню профиля.
  function renderRail() {
    var rail = N.$('#rail');
    rail.innerHTML =
      '<button type="button" class="rail__btn" data-view="chats" aria-current="page" aria-label="Чаты" data-tip="Чаты" data-tip-pos="right">' + N.icon('chat', 22) +
      '<span class="rail__label">Чаты</span><span class="rail__badge" id="railChatsBadge" hidden></span></button>' +
      '<button type="button" class="rail__btn" data-view="notes" aria-label="Заметки" data-tip="Заметки" data-tip-pos="right">' + N.icon('note', 22) +
      '<span class="rail__label">Заметки</span></button>';
    rail.addEventListener('click', function (e) {
      var b = e.target.closest('[data-view]'); if (b) app.setView(b.dataset.view);
    });
  }

  /* ---------- события данных ---------- */
  function onChange(ev) {
    if (ev.scope === 'dialog') {
      N.ui.chatList.render();
      if (ev.id === app.activeId) {
        N.ui.chatView.refresh();
        if (app.panelOpen) N.api.getDialog(ev.id).then(N.ui.contactPanel.refresh);
      }
    } else if (ev.scope === 'ui') {
      N.ui.chatList.render();
    } else if (ev.scope === 'notes') {
      N.ui.notes.render();
    }
  }

  app.init = function () {
    var session = N.auth.guard();
    if (!session) return;
    N.store.load(session.accountId);
    Promise.all([N.api.getAccount(session.accountId), N.api.getDirectory(), N.api.getUi()]).then(function (r) {
      app.account = r[0]; app.directory = r[1]; app.ui = r[2];
      if (session.fresh) {
        // после входа открываем «своё» направление
        app.ui.direction = app.account.direction;
        N.api.setUi({ direction: app.account.direction });
        session.fresh = false;
        N.auth.setSession(session);
      }
      document.title = 'Nexus · ' + app.account.name;
      renderTopbar();
      renderRail();
      N.ui.chatList.mount(N.$('#chatsSide'));
      N.ui.chatView.mount(N.$('#chatView'));
      N.ui.contactPanel.mount(N.$('#contactPanel'));
      N.ui.notes.mount(N.$('#notesSide'), N.$('#notesView'));
      N.$('#panelBackdrop').addEventListener('click', function () { app.togglePanel(false); });
      app.setView('chats');
      N.ui.chatList.render();
      N.store.subscribe('change', onChange);
      N.store.subscribe('reset', function () { location.reload(); });
      N.demo.start();
      document.body.classList.add('is-ready');
    });
  };
})(window.Nexus);
