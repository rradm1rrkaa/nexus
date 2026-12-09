/* Nexus — инициализация, topbar, загруженный фон, связка модулей.
   Экран один — диалоги. Узкой колонки-rail и отдельной вкладки «Заметки» нет: заметки живут в закрепе каждого чата. */
(function (N) {
  'use strict';
  var app = N.app = {
    account: null, directory: null, ui: null,
    view: 'chats', activeId: null, typing: {}, query: '', panelOpen: false
  };

  /** Фон ленты. Положите свой файл в assets/img и укажите путь здесь.
      По умолчанию картинки нет: лента — сплошной цвет темы (--chat-bg).
      Перебор bg.jpg → bg.png → bg.webp не делаем: на file:// каждый отсутствующий файл даёт ошибку в консоли. */
  N.config = N.config || {};
  N.config.chatBackground = N.config.chatBackground || '';   // свой фон ленты: путь к картинке; пусто — сплошной --chat-bg

  app.applyBackground = function () {
    var src = N.config.chatBackground;
    if (!src) return;
    var img = new Image();
    // абсолютный адрес: url() внутри CSS-переменной разрешается относительно файла стилей, а не страницы
    var abs = new URL(src, location.href).href;
    img.onload = function () { document.documentElement.style.setProperty('--chat-bg-image', 'url("' + abs + '")'); };
    img.onerror = function () { /* остаётся --grad-app с точечным узором */ };
    img.src = src;
  };

  /* ---------- хелперы для модулей ---------- */
  app.staffName = function (id) { return N.api.staffName(id); };
  app.statusMeta = {
    online: { label: 'В сети', hint: 'Получаете диалоги и уведомления', icon: 'check' },
    dnd: { label: 'Не беспокоить', hint: 'Без всплывающих уведомлений, новые диалоги не назначаются', icon: 'bellOff' },
    offline: { label: 'Смена закончена', hint: 'Не в сети: ожидающие диалоги уйдут коллегам в сети', icon: 'logout' }
  };
  app.myStatus = function () { return N.api.staffStatus(app.account.id); };
  /** «Не беспокоить» и конец смены глушат всплывающие уведомления о входящих и таймерах. */
  app.quiet = function () { return app.myStatus() !== 'online'; };
  function paintMyStatus() {
    var b = N.$('#profileBtn'); if (!b) return;
    var st = app.myStatus(), dot = N.$('.st-dot', b);
    if (dot) { dot.className = 'st-dot st-dot--' + st; dot.title = app.statusMeta[st].label; }
    var role = N.$('.profile-btn__role', b); if (role) role.textContent = st === 'online' ? app.account.role : app.statusMeta[st].label;
  }
  app.paintMyStatus = paintMyStatus;
  app.dirTitle = function (dir) { return (app.directory.directions[dir] || {}).title || dir; };

  /** Обновить UI-настройки: сразу локально + сохранить через api (событие перерисует список). */
  app.updateUi = function (patch) {
    Object.assign(app.ui, N.clone(patch));
    N.api.setUi(patch);
  };

  /** Счётчик непрочитанного — в заголовке вкладки браузера. */
  app.setRailBadge = function (n) {
    document.title = (n ? '(' + n + ') ' : '') + 'IT STEP Nexus · ' + app.account.name;
  };

  /* ---------- навигация ---------- */
  app.openDialog = function (id, opts) {
    opts = opts || {};
    if (app.view !== 'chats') app.setView('chats');
    return N.api.getDialog(id).then(function (d) {
      if (!d) return;
      if (d.direction !== app.ui.direction) app.setDirection(d.direction);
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

  /* ---------- разделы: диалоги и модули ---------- */
  var VIEWS = [
    { id: 'chats', l: 'Диалоги', i: 'chat' },
    { id: 'contacts', l: 'Контакты', i: 'contacts' },
    { id: 'groups', l: 'Группы', i: 'usersRound' },
    { id: 'broadcasts', l: 'Рассылки', i: 'megaphone' }
  ];
  var MODULES = { contacts: 'contacts', groups: 'groups', broadcasts: 'broadcasts' };

  app.setView = function (view, opts) {
    N.popover.close();
    var prev = app.view;
    app.view = view;
    var isModule = !!MODULES[view];
    N.$('#app').classList.toggle('view-module', isModule);
    N.$('#chatView').hidden = isModule;
    N.$('#moduleView').hidden = !isModule;
    if (isModule) {
      app.togglePanel(false);
      if (view === 'broadcasts' && (opts || prev !== 'broadcasts')) { if (opts) N.ui.broadcasts.prefill(opts); }
      N.ui[MODULES[view]].render(N.$('#moduleView'));
      N.$('#moduleView').scrollTop = 0;
    }
    renderNav();
  };

  function renderNav() {
    var nav = N.$('#topNav'); if (!nav) return;
    nav.innerHTML = VIEWS.map(function (v) {
      var on = app.view === v.id;
      return '<button type="button" class="topnav__btn" data-view="' + v.id + '" aria-current="' + (on ? 'page' : 'false') + '" data-tip="' + v.l + '">' + N.icon(v.i, 18) + '<span class="topnav__label">' + v.l + '</span></button>';
    }).join('');
  }

  /** Меню кнопки «+»: новый контакт, группа, рассылка. */
  N.ui.openCreateMenu = function (anchor) {
    N.popover.open(anchor, {
      html: '<div class="menu" role="menu">' +
        N.ui.mi('new-contact', 'userPlus', 'Новый контакт', { hint: 'Студент или родитель · WhatsApp / Telegram' }) +
        N.ui.mi('new-group', 'usersRound', 'Новая группа', { hint: 'Участники и групповой чат' }) +
        N.ui.mi('new-broadcast', 'megaphone', 'Новая рассылка', { hint: 'Студентам, родителям, группам' }) + '</div>',
      placement: 'bottom-end', role: 'menu', label: 'Создать',
      onAction: function (a, t, e, h) {
        h.close();
        if (a === 'new-contact') N.ui.contactForm.openNew();
        if (a === 'new-group') N.ui.groups.openEditor(null);
        if (a === 'new-broadcast') { N.ui.broadcasts.reset(); app.setView('broadcasts'); }
      }
    });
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
    if (MODULES[app.view]) { if (app.view === 'broadcasts') N.ui.broadcasts.reset(); N.ui[MODULES[app.view]].render(); }
  };

  app.togglePanel = function (force) {
    var open = force === undefined ? !app.panelOpen : !!force;
    if (open && !app.activeId) return;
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
      '<div class="brand"><span class="brand__mark" id="brandMark">' + N.logo(34) + '</span>' +
      '<span class="brand__word"><span class="brand__step">IT STEP</span><span class="brand__name grad-text">Nexus</span></span></div>' +
      '<div class="seg" id="dirSeg" role="tablist" aria-label="Направление"></div>' +
      '<nav class="topnav" id="topNav" aria-label="Разделы"></nav>' +
      '<div class="topbar__spacer"></div>' +
      (acc.wa ? '<span id="waPill"></span>' : '') +
      '<span id="themeToggleSlot">' + N.theme.toggleHtml() + '</span>' +
      '<button type="button" class="profile-btn" id="profileBtn" aria-haspopup="menu" aria-expanded="false" aria-label="Меню профиля: ' + N.esc(acc.name) + '">' +
      '<span class="owner-item__av">' + N.avatar(acc.name, 34) + '<i class="st-dot"></i></span>' +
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
    paintMyStatus();
    N.$('#themeToggleSlot').addEventListener('click', function (e) {
      if (!e.target.closest('[data-action="theme-toggle"]')) return;
      N.theme.toggle(); this.innerHTML = N.theme.toggleHtml();
      N.toast.info(N.theme.isDark() ? 'Тёмный режим' : 'Светлый режим', N.theme.isDark() ? 'moon' : 'sun', 'Цвет «' + N.theme.name(N.theme.get()) + '» сохраняется');
    });
    renderNav();
    N.$('#topNav').addEventListener('click', function (e) { var b = e.target.closest('[data-view]'); if (b) app.setView(b.dataset.view); });
  }

  function profileMenuHtml() {
    var acc = app.account, on = !!app.ui.demoIncoming;
    return '<div class="profile-card">' + N.avatar(acc.name, 42) + '<div class="profile-card__text"><div class="profile-card__name">' + N.esc(acc.name) + '</div>' +
      '<div class="profile-card__role">' + N.esc(acc.role) + ' · ' + N.esc(app.dirTitle(acc.direction)) + '</div></div></div>' +
      '<div class="menu-sep"></div><div class="menu st-menu" role="group" aria-label="Статус">' +
      ['online', 'dnd', 'offline'].map(function (k) {
        var m = app.statusMeta[k], cur = app.myStatus() === k;
        return '<button type="button" class="menu-item" role="menuitemradio" aria-checked="' + cur + '" data-action="my-status" data-st="' + k + '">' +
          '<span class="st-ic"><i class="st-dot st-dot--' + k + '"></i></span><span class="menu-item__body"><span class="menu-item__label">' + m.label + '</span><span class="menu-item__hint">' + m.hint + '</span></span>' +
          (cur ? '<span class="menu-item__check">' + N.icon('check', 18) + '</span>' : '') + '</button>';
      }).join('') + '</div>' +
      '<div class="menu-sep"></div><div class="menu" role="menu">' +
      N.ui.mi('profile', 'user', 'Профиль') +
      N.ui.mi('integrations', 'plug', 'Интеграции', { hint: 'WhatsApp Business · Telegram-бот' }) +
      N.ui.mi('theme-menu', 'palette', 'Тема оформления', { hint: N.theme.label(), chevron: true }) +
      '<button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="' + on + '" data-action="demo-toggle">' + N.icon('sparkles', 18) +
      '<span class="menu-item__body"><span class="menu-item__label">Демо: входящие сообщения</span><span class="menu-item__hint">Новое сообщение каждые 40–70 с</span></span>' +
      '<span class="switch' + (on ? ' is-on' : '') + '" aria-hidden="true"></span></button>' +
      N.ui.mi('demo-now', 'chat', 'Демо: прислать сообщение сейчас') +
      N.ui.mi('demo-media', 'whatsapp', 'Демо: медиа из мессенджера', { hint: 'Голосовое, кружок или стикер', chevron: true }) +
      N.ui.mi('reset', 'refresh', 'Сбросить демо-данные') +
      '<div class="menu-sep"></div>' +
      N.ui.mi('logout', 'logout', 'Выйти', { danger: true }) + '</div>';
  }

  function themeMenuHtml() {
    return '<div class="pop-head"><button type="button" class="icon-btn" data-action="theme-back" aria-label="Назад">' + N.icon('chevronLeft', 18) + '</button>' +
      '<span class="pop-title" style="margin-right:auto">Тема оформления</span></div>' + N.theme.pickerHtml();
  }

  function openProfileModal() {
    var acc = app.account;
    function bodyHtml() {
      var cur = app.myStatus();
      var dirs = (acc.directions || [acc.direction]).map(function (d) {
        return '<span class="tag-chip">' + N.esc(app.dirTitle(d)) + '</span>';
      }).join('');
      return '<div class="profile-card" style="padding:0 0 12px">' + N.avatar(acc.name, 52) +
        '<div class="profile-card__text"><div class="profile-card__name" style="font-size:15px">' + N.esc(acc.name) + '</div>' +
        '<div class="profile-card__role">' + N.esc(acc.role) + ' · ' + N.esc(app.dirTitle(acc.direction)) + '</div></div></div>' +
        '<dl class="kv">' +
        '<dt>Основное направление</dt><dd>' + N.esc(app.dirTitle(acc.direction)) + '</dd>' +
        '<dt>Текущий статус</dt><dd>' + N.esc(app.statusMeta[cur].label) + '</dd>' +
        (acc.wa && acc.wa.phone ? '<dt>WhatsApp</dt><dd>' + N.esc(N.fmtPhone('+' + acc.wa.phone)) + '</dd>' : '') +
        '<dt>Доступные разделы</dt><dd style="display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end">' + dirs + '</dd></dl>' +
        '<div class="field" style="margin-top:12px"><span>Сменить статус</span><div class="seg-pick">' +
        ['online', 'dnd', 'offline'].map(function (k) {
          var m = app.statusMeta[k];
          return '<button type="button" class="seg-pick__opt" aria-checked="' + (cur === k) + '" data-action="prof-st" data-st="' + k + '">' +
            '<span class="st-ic"><i class="st-dot st-dot--' + k + '"></i></span>' + N.esc(m.label) + '</button>';
        }).join('') + '</div></div>';
    }
    N.modal.open({
      title: 'Профиль сотрудника', icon: 'user', size: 'sm',
      html: bodyHtml(),
      foot: '<button type="button" class="btn btn--ghost" data-action="prof-int">' + N.icon('plug', 15) + 'Интеграции</button>' +
        '<button type="button" class="btn btn--primary" data-action="modal-close">Готово</button>',
      onAction: function (a, t, e, h) {
        if (a === 'prof-int') { h.close(); N.ui.integrations.open(); }
        else if (a === 'prof-st') {
          var stv = t.dataset.st;
          N.api.setMyStatus(stv).then(function () {
            paintMyStatus(); h.setBody(bodyHtml());
            N.toast.info('Статус: ' + app.statusMeta[stv].label.toLowerCase(), stv === 'online' ? 'check' : stv === 'dnd' ? 'bellOff' : 'logout');
          });
        }
      }
    });
  }

  function openProfileMenu(anchor) {
    N.popover.open(anchor, {
      html: profileMenuHtml(), placement: 'bottom-end', className: 'profile-pop', role: 'menu', label: 'Меню профиля',
      onAction: function (action, t, e, h) {
        if (action === 'profile') { h.close(); openProfileModal(); }
        else if (action === 'theme-menu') h.setContent(themeMenuHtml());
        else if (action === 'my-status') {
          var stv = t.dataset.st;
          N.api.setMyStatus(stv).then(function () {
            h.setContent(profileMenuHtml()); paintMyStatus();
            N.toast.info('Статус: ' + app.statusMeta[stv].label.toLowerCase(), stv === 'online' ? 'check' : stv === 'dnd' ? 'bellOff' : 'logout', app.statusMeta[stv].hint);
          });
        }
        else if (action === 'integrations') { h.close(); N.ui.integrations.open(); }
        else if (action === 'theme' || action === 'theme-mode') {
          if (action === 'theme') N.theme.set(t.dataset.themeId); else N.theme.setMode(t.dataset.mode);
          h.setContent(themeMenuHtml());
          var slot = N.$('#themeToggleSlot'); if (slot) slot.innerHTML = N.theme.toggleHtml();
        }
        else if (action === 'theme-back') h.setContent(profileMenuHtml());
        else if (action === 'demo-toggle') {
          app.updateUi({ demoIncoming: !app.ui.demoIncoming });
          h.setContent(profileMenuHtml());
          N.toast.info(app.ui.demoIncoming ? 'Демо-входящие включены' : 'Демо-входящие выключены', 'sparkles');
        }
        else if (action === 'demo-now') { h.close(); N.demo.triggerIncoming('text'); }
        else if (action === 'demo-media') {
          h.setContent('<div class="pop-head"><button type="button" class="icon-btn" data-action="theme-back" aria-label="Назад">' + N.icon('chevronLeft', 18) + '</button><span class="pop-title" style="margin-right:auto">Входящее из WhatsApp / Telegram</span></div><div class="menu" role="menu">' +
            N.ui.mi('demo-kind', 'mic', 'Голосовое', { data: { k: 'voice' } }) + N.ui.mi('demo-kind', 'circleVideo', 'Кружок', { data: { k: 'video_note' } }) +
            N.ui.mi('demo-kind', 'sticker', 'Стикер', { data: { k: 'sticker' } }) + '</div>');
        }
        else if (action === 'demo-kind') { h.close(); N.demo.triggerIncoming(t.dataset.k); }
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

  /* ---------- события данных ---------- */
  function onChange(ev) {
    if (ev.scope === 'dialog') {
      N.ui.chatList.render();
      if (ev.id === app.activeId) {
        N.ui.chatView.refresh();
        if (app.panelOpen) N.api.getDialog(ev.id).then(N.ui.contactPanel.refresh);
      }
      if (app.view === 'broadcasts') N.ui.broadcasts.refreshHistory();
      if (app.view === 'contacts') N.ui.contacts.render();
      if (app.view === 'groups') N.ui.groups.render();
    } else if (ev.scope === 'ui') {
      N.ui.chatList.render();
    } else if (ev.scope === 'groups') {
      N.ui.chatList.render();
      if (app.view === 'groups') N.ui.groups.render();
      if (ev.id === app.activeId || app.panelOpen) N.ui.chatView.refresh();
    } else if (ev.scope === 'broadcasts') {
      N.ui.broadcasts.refreshHistory();
    }
  }


  /* ---------- растягиваемые колонки: список чатов и профиль контакта ----------
     Тянуть край мышью/пальцем, стрелки ←/→ (Shift — шаг 40 px), Home/End, двойной клик — ширина по умолчанию.
     Ширина хранится в localStorage и применяется через CSS-переменную на #app. */
  function makeResizer(o) {
    var host = N.$(o.host); if (!host || N.$('.col-resizer', host)) return;
    var app_ = N.$('#app');
    var h = document.createElement('div');
    h.className = 'col-resizer col-resizer--' + o.edge + ' ' + (o.cls || ''); h.tabIndex = 0;
    h.setAttribute('role', 'separator'); h.setAttribute('aria-orientation', 'vertical');
    h.setAttribute('aria-label', o.label); h.setAttribute('aria-valuemin', String(o.min));
    h.title = 'Потяните, чтобы изменить ширину. Двойной клик — по умолчанию';
    host.appendChild(h);
    // содержимое колонки перерисовывается через innerHTML — возвращаем ручку на место
    if (window.MutationObserver) new MutationObserver(function () { if (h.parentNode !== host) host.appendChild(h); }).observe(host, { childList: true });
    var sign = o.edge === 'right' ? 1 : -1;   // левый край: тянем влево — колонка шире
    function width() { return host.getBoundingClientRect().width; }
    function set(w, save) {
      if (w == null) { app_.style.removeProperty(o.cssVar); if (o.mini) app_.classList.remove('side-mini'); try { localStorage.removeItem(o.key); } catch (e) { /* ignore */ } }
      else {
        // список чатов можно сузить до одних аватарок, как в Telegram
        var mini = !!o.mini && w < o.mini.below;
        if (o.mini && app_.classList.contains('side-mini') !== mini) {
          app_.classList.toggle('side-mini', mini);
          if (N.ui.chatList && N.app.ui) N.ui.chatList.render();
        }
        w = mini ? o.mini.width : Math.round(Math.max(o.min, Math.min(o.max(), w)));
        app_.style.setProperty(o.cssVar, w + 'px');
        if (save) try { localStorage.setItem(o.key, String(w)); } catch (e) { /* ignore */ }
      }
      h.setAttribute('aria-valuenow', String(Math.round(width()))); h.setAttribute('aria-valuemax', String(o.max()));
    }
    var saved = null; try { saved = Number(localStorage.getItem(o.key)) || null; } catch (e) { saved = null; }
    if (saved) set(saved, false); else set(null);
    var startX = 0, startW = 0;
    function move(e) { set(startW + sign * (e.clientX - startX), false); }
    function up() {
      h.classList.remove('is-drag'); document.body.classList.remove('is-resizing');
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      set(width(), true);
    }
    h.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      e.preventDefault();
      startX = e.clientX; startW = width();
      h.classList.add('is-drag'); document.body.classList.add('is-resizing');
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    });
    h.addEventListener('dblclick', function () { set(null); });
    if (o.mini) {
      app.expandSide = function () { set(null); };
      var ex = N.$('#sideExpand'); if (ex) { ex.innerHTML = N.icon('menu', 22); ex.addEventListener('click', app.expandSide); }
    }
    h.addEventListener('keydown', function (e) {
      var w = width(), step = e.shiftKey ? 40 : 10;
      if (o.mini && app_.classList.contains('side-mini') && e.key === (sign > 0 ? 'ArrowRight' : 'ArrowLeft')) set(o.min, true);
      else if (e.key === 'ArrowLeft') set(w - sign * step, true);
      else if (e.key === 'ArrowRight') set(w + sign * step, true);
      else if (e.key === 'Home') set(o.min, true);
      else if (e.key === 'End') set(o.max(), true);
      else return;
      e.preventDefault();
    });
    window.addEventListener('resize', function () { var v = app_.style.getPropertyValue(o.cssVar); if (v) set(parseFloat(v), false); });
  }

  function initResizers() {
    var CHAT_MIN = 520;   // лента сообщений не уже этого
    function sideW() { var s = N.$('.sidebar'); return s ? s.getBoundingClientRect().width : 0; }
    function panelDocked() { return window.innerWidth >= 1280; }
    function panelW() { var p = N.$('.contact-panel'); return panelDocked() && app.panelOpen && p ? p.getBoundingClientRect().width : 0; }
    makeResizer({
      host: '.sidebar', edge: 'right', key: 'nexus:sideW', cssVar: '--side-w', min: 260, cls: 'side-resizer', mini: { below: 200, width: 78 },
      label: 'Ширина списка чатов',
      max: function () { return Math.max(260, Math.min(640, window.innerWidth - CHAT_MIN - 100 - panelW())); }
    });
    makeResizer({
      host: '.contact-panel', edge: 'left', key: 'nexus:panelW', cssVar: '--panel-w', min: 280,
      label: 'Ширина профиля контакта',
      max: function () { return panelDocked() ? Math.max(280, Math.min(560, window.innerWidth - sideW() - CHAT_MIN)) : Math.max(280, Math.min(560, window.innerWidth - 80)); }
    });
  }

  /** Раз в день при входе — уведомление о сегодняшних днях рождения. */
  function remindBirthdays() {
    var key = 'nexus:bdToast:' + N.store.accountId, today = new Date().toDateString();
    try { if (localStorage.getItem(key) === today) return; } catch (e) { return; }
    N.api.birthdays(app.ui.direction, 0).then(function (list) {
      if (!list.length) return;
      try { localStorage.setItem(key, today); } catch (e) { /* ignore */ }
      var names = list.map(function (x) { return x.name.split(' ').slice(0, 2).join(' '); });
      setTimeout(function () {
        N.toast.show({ icon: 'cake', title: 'Сегодня день рождения', text: names.slice(0, 3).join(', ') + (names.length > 3 ? ' и ещё ' + (names.length - 3) : ''), duration: 8000,
          onClick: function () { app.setView('contacts'); } });
      }, 900);
    });
  }

  app.init = function () {
    var session = N.auth.guard();
    if (!session) return;
    N.store.load(session.accountId);
    app.applyBackground();
    // Другая вкладка (например, страница вступления по ссылке) изменила данные — подхватываем без перезагрузки.
    window.addEventListener('storage', function (e) {
      if (e.key !== N.store.key() || !e.newValue) return;
      var s; try { s = JSON.parse(e.newValue); } catch (err) { return; }
      if (!s || s.version !== N.store.state.version) return;
      s.ui = N.store.state.ui;
      N.store.state = s;
      N.store.emit('change', { scope: 'groups', id: null });
      N.store.emit('change', { scope: 'dialog', id: app.activeId });
    });
    Promise.all([N.api.getAccount(session.accountId), N.api.getDirectory(), N.api.getUi()]).then(function (r) {
      app.account = r[0]; app.directory = r[1]; app.ui = r[2];
      if (session.fresh) {
        // после входа открываем «своё» направление
        app.ui.direction = app.account.direction;
        N.api.setUi({ direction: app.account.direction });
        session.fresh = false;
        N.auth.setSession(session);
      }
      document.title = 'IT STEP Nexus · ' + app.account.name;
      renderTopbar();
      // логотип в шапке: человек идёт по ступеням (30 кадров/с достаточно для 34 px; на скрытой вкладке стоит)
      if (N.climber && N.$('#brandMark')) app.brandAnim = N.climber.mount(N.$('#brandMark'), { stepMs: 760, fps: 30 });
      N.ui.chatList.mount(N.$('#chatsSide'));
      N.ui.chatView.mount(N.$('#chatView'));
      N.ui.contactPanel.mount(N.$('#contactPanel'));
      ['contacts', 'groups', 'broadcasts'].forEach(function (m) { N.ui[m].mount(N.$('#moduleView')); });
      N.$('#panelBackdrop').addEventListener('click', function () { app.togglePanel(false); });
      N.ui.chatList.render();
      N.store.subscribe('change', onChange);
      N.store.subscribe('reset', function () { location.reload(); });
      N.demo.start();
      document.body.classList.add('is-ready');
      initResizers();
      remindBirthdays();
      // вход по номеру WhatsApp: настоящая отправка и приём через сервер
      if (app.account.wa && N.waBridge) {
        N.waBridge.start(app.account);
        var pill = N.$('#waPill'); if (pill) pill.addEventListener('click', function () { N.ui.integrations.open(); });
      }
    });
  };
})(window.Nexus);
