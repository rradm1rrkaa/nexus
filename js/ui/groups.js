/* Nexus — модуль «Группы».
   Автогруппы считаются из контактов: все студенты, все родители, студенты/родители каждой учебной группы.
   Свои группы: название, тип (студенты/родители/смешанная), участники, канал и групповой чат WhatsApp/Telegram. */
(function (N) {
  'use strict';
  var root = null, filter = 'all';
  var KIND = { students: { l: 'Студенты', i: 'graduation' }, parents: { l: 'Родители', i: 'users' }, mixed: { l: 'Смешанная', i: 'usersRound' }, news: { l: 'Канал новостей', i: 'megaphone' } };


  function plural(n) { return n + ' ' + N.plural(n, 'участник', 'участника', 'участников'); }
  function icoBtn(action, id, icon, label, extra) {
    return '<button type="button" class="icon-btn icon-btn--sm" data-action="' + action + '" data-id="' + id + '" aria-label="' + label + '" data-tip="' + label + '">' + N.icon(icon, 18) + (extra || '') + '</button>';
  }
  function avatars(ids, max) {
    var n = ids.length;
    return ids.slice(0, max).map(function (id) { return N.avatar(N.api.contactName(id), 28); }).join('') + (n > max ? '<span class="g-card__more">+' + (n - max) + '</span>' : '');
  }

  /** Своя группа: имя и тип, участники, одна главная кнопка (чат) и ряд иконок. Клик по карточке — в чат или в настройки. */
  function card(g) {
    var n = g.memberIds.length, x = KIND[g.kind] || KIND.mixed, req = (g.requests || []).length;
    var main = g.chatDialogId
      ? '<button type="button" class="btn btn--primary btn--sm g-card__main" data-action="g-chat" data-id="' + g.chatDialogId + '">' + N.icon('chat', 15) + 'Открыть чат</button>'
      : '<button type="button" class="btn btn--soft btn--sm g-card__main" data-action="g-mkchat" data-id="' + g.id + '">' + N.icon(N.channels.icon(g.channel), 15) + 'Создать чат ' + N.channels.title(g.channel) + '</button>';
    return '<article class="g-card g-card--kind-' + g.kind + '" data-action="g-open" data-id="' + g.id + '" tabindex="-1">' +
      '<div class="g-card__top"><span class="av-wrap"><span class="avatar avatar--group g-card__ic" style="--s:44px">' + N.icon(x.i, 21) + '</span>' + N.channels.badge(g.channel, 11) + '</span>' +
      '<div class="g-card__title"><button type="button" class="g-card__name" data-action="g-open" data-id="' + g.id + '">' + N.esc(g.name) + '</button>' +
      '<div class="g-card__meta"><span>' + x.l + '</span><span>' + (n ? plural(n) : 'без участников') + '</span>' +
      (g.chatDialogId ? '<span class="g-card__chat">' + N.icon(N.channels.icon(g.channel), 12) + 'чат</span>' : '') + '</div></div>' +
      '<button type="button" class="icon-btn icon-btn--xs g-card__more-btn" data-action="g-menu" data-id="' + g.id + '" aria-label="Действия с группой" aria-haspopup="menu">' + N.icon('more', 18) + '</button></div>' +
      (n ? '<div class="g-card__avatars">' + avatars(g.memberIds, 7) + '</div>'
        : '<button type="button" class="g-card__invite" data-action="g-invite" data-id="' + g.id + '">' + N.icon('userPlus', 16) + '<span><b>Пригласить участников</b><small>Ссылка-приглашение или выбор из контактов</small></span></button>') +
      (req ? '<button type="button" class="g-card__req" data-action="g-invite" data-id="' + g.id + '">' + N.icon('clock', 14) + 'Заявки на вступление: ' + req + '</button>' : '') +
      '<div class="g-card__actions">' + main + '<span class="g-card__tools">' +
      icoBtn('g-broadcast', g.id, 'megaphone', 'Рассылка участникам') +
      icoBtn('g-invite', g.id, 'link', 'Пригласить по ссылке') +
      icoBtn('g-edit', g.id, 'edit', 'Изменить и участники') + '</span></div></article>';
  }

  /** Автогруппа — компактная строка: открыть состав, рассылка, сохранить как свою. */
  function autoRow(g) {
    var x = KIND[g.kind] || KIND.mixed, n = g.memberIds.length;
    return '<div class="g-auto" data-action="g-view" data-id="' + g.id + '">' +
      '<span class="avatar avatar--group" style="--s:34px">' + N.icon(x.i, 17) + '</span>' +
      '<span class="g-auto__name"><b>' + N.esc(g.name) + '</b><small>' + plural(n) + '</small></span>' +
      '<span class="g-auto__avatars">' + avatars(g.memberIds, 5) + '</span>' +
      '<button type="button" class="btn btn--ghost btn--sm" data-action="g-broadcast" data-id="' + g.id + '">' + N.icon('megaphone', 15) + '<span>Рассылка</span></button>' +
      '<button type="button" class="btn btn--ghost btn--sm" data-action="g-save" data-id="' + g.id + '">' + N.icon('plus', 15) + '<span>Сделать группой</span></button></div>';
  }

  var q = '', autoOpen = true;
  function render(el) {
    root = el || root; if (!root) return;
    N.api.listGroups(N.app.ui.direction).then(function (r) {
      var ql = q.trim().toLowerCase();
      var ok = function (g) { return (filter === 'all' || g.kind === filter) && (!ql || g.name.toLowerCase().indexOf(ql) !== -1); };
      var auto = r.auto.filter(ok), managed = r.managed.filter(ok);
      var counts = { all: r.managed.length };
      r.managed.forEach(function (g) { counts[g.kind] = (counts[g.kind] || 0) + 1; });
      root.innerHTML = '<div class="module">' +
        '<header class="module__head"><div><h1 class="module__title">' + N.icon('usersRound', 22) + 'Группы</h1>' +
        '<p class="module__sub">Групповые чаты, каналы и списки для рассылок · ' + N.esc(N.app.dirTitle(N.app.ui.direction)) + '</p></div>' +
        '<button type="button" class="btn btn--primary" data-action="g-new">' + N.icon('plus', 16) + 'Создать группу</button></header>' +
        '<div class="module__toolbar"><div class="pop-search g-search">' + N.icon('search', 16) + '<input type="text" class="pop-search__input" data-role="g-q" placeholder="Найти группу" value="' + N.esc(q) + '"></div>' +
        '<div class="seg" role="tablist" aria-label="Тип групп">' +
        [['all', 'Все'], ['students', 'Студенты'], ['parents', 'Родители'], ['mixed', 'Смешанные'], ['news', 'Каналы']].map(function (t) {
          return '<button type="button" class="seg__btn" role="tab" aria-selected="' + (filter === t[0]) + '" data-action="g-filter" data-f="' + t[0] + '">' + t[1] +
            (counts[t[0]] ? ' <span class="ct-roles__n">' + counts[t[0]] + '</span>' : '') + '</button>';
        }).join('') + '</div></div>' +
        '<section class="module__section"><h2 class="module__h2">Мои группы <span>' + managed.length + '</span></h2>' +
        '<div class="g-grid">' + managed.map(card).join('') +
        '<button type="button" class="g-new-card" data-action="g-new">' + N.icon('plus', 22) + '<b>Новая группа или канал</b><small>Можно создать пустой и пригласить людей позже</small></button></div></section>' +
        (auto.length ? '<section class="module__section"><button type="button" class="module__h2 g-auto-head" data-action="g-auto-toggle" aria-expanded="' + autoOpen + '">' +
        N.icon(autoOpen ? 'chevronDown' : 'chevronRight', 16) + 'Автогруппы <span>' + auto.length + '</span><small>собираются сами из карточек контактов по роли и учебной группе</small></button>' +
        (autoOpen ? '<div class="g-auto-list">' + auto.map(autoRow).join('') + '</div>' : '') + '</section>' : '') +
        (!managed.length && !auto.length && ql ? '<div class="module__empty">По запросу «' + N.esc(q) + '» групп нет.</div>' : '') + '</div>';
      var inp = N.$('[data-role="g-q"]', root);
      if (inp && q) { inp.focus(); inp.setSelectionRange(q.length, q.length); }
    });
  }
  var renderSoon = N.debounce(function () { render(); }, 120);

  function openGroup(id) {
    N.api.getGroup(id).then(function (g) {
      if (!g) return;
      if (g.chatDialogId) N.app.openDialog(g.chatDialogId); else openEditor(id);
    });
  }

  function onClick(e) {
    var a = e.target.closest('[data-action]'); if (!a || !root || !root.contains(a)) return;
    var id = a.dataset.id;
    switch (a.dataset.action) {
      case 'g-filter': filter = a.dataset.f; render(); break;
      case 'g-auto-toggle': autoOpen = !autoOpen; render(); break;
      case 'g-new': openEditor(null); break;
      case 'g-open': openGroup(id); break;
      case 'g-edit': openEditor(id); break;
      case 'g-view': openEditor(null, id); break;
      case 'g-save': openEditor(null, id); break;
      case 'g-chat': N.app.openDialog(id); break;
      case 'g-mkchat':
        N.api.createGroupChat(id).then(function (g) { N.toast.info('Групповой чат создан в ' + N.channels.title(g.channel), N.channels.icon(g.channel), 'Нажмите, чтобы перейти в чат', function () { N.app.openDialog(g.chatDialogId); }); render(); });
        break;
      case 'g-broadcast': N.app.setView('broadcasts', { groupIds: [id] }); break;
      case 'g-menu': groupMenu(a, id); break;
      case 'g-invite': N.ui.invites.open(id); break;
    }
  }

  function groupMenu(anchor, id) {
    N.popover.open(anchor, {
      html: '<div class="menu" role="menu">' + N.ui.mi('edit', 'edit', 'Изменить и участники') + N.ui.mi('invite', 'link', 'Ссылка-приглашение') + N.ui.mi('del', 'trash', 'Удалить группу', { danger: true }) + '</div>',
      placement: 'bottom-end', role: 'menu',
      onAction: function (a, t, e, h) {
        h.close();
        if (a === 'edit') openEditor(id);
        if (a === 'invite') N.ui.invites.open(id);
        if (a === 'del') {
          N.api.getGroup(id).then(function (g) {
            N.modal.confirm({ title: 'Удалить группу «' + g.name + '»?', icon: 'trash', danger: true, okLabel: 'Удалить',
              text: g.chatDialogId ? 'Групповой чат тоже скроется из списка диалогов. Контакты останутся.' : 'Контакты останутся в базе.',
              onOk: function () { N.api.deleteGroup(id).then(function () { N.toast.info('Группа удалена', 'trash'); render(); }); } });
          });
        }
      }
    });
  }

  /* ---------- редактор группы ---------- */
  /** openEditor(groupId) — изменить; openEditor(null, autoId) — создать на основе автогруппы; openEditor(null) — новая. */
  function openEditor(groupId, fromAutoId, pre) {
    pre = pre || {};
    var dir = N.app.ui.direction;
    Promise.all([N.api.listContacts(dir), groupId ? N.api.getGroup(groupId) : fromAutoId ? N.api.getGroup(fromAutoId) : Promise.resolve(null)]).then(function (r) {
      var contacts = r[0], src = r[1];
      var st = {
        name: src ? src.name : '', kind: src ? src.kind : 'students', channel: src && src.channel ? src.channel : 'whatsapp',
        picked: {}, q: '', role: 'all', academic: '', createChat: !groupId
      };
      if (src) src.memberIds.forEach(function (id) { st.picked[id] = true; });
      (pre.memberIds || []).forEach(function (id) { st.picked[id] = true; });
      var academics = contacts.map(function (c) { return c.group; }).filter(function (g, i, a) { return g && a.indexOf(g) === i; }).sort();

      function chatText() {
        var t = N.channels.title(st.channel);
        return st.kind === 'news'
          ? '<b>Создать канал в ' + t + '</b><br>Пишете только вы, участники читают. Можно сначала наполнить канал постами, а людей позвать потом.'
          : '<b>Создать групповой чат</b><br>Чат в ' + t + ' появится в списке диалогов. Участников можно добавить сейчас или позже — по ссылке-приглашению.';
      }
      function syncChatText(h) { var x = N.$('[data-role="g-chat-text"]', h.el); if (x) x.innerHTML = chatText(); }
      function count() { return Object.keys(st.picked).filter(function (k) { return st.picked[k]; }).length; }
      function visible() {
        var ql = st.q.trim().toLowerCase();
        return contacts.filter(function (c) {
          if (st.role !== 'all' && c.role !== st.role) return false;
          if (st.academic && c.group !== st.academic) return false;
          return !ql || c.name.toLowerCase().indexOf(ql) !== -1 || (c.childName || '').toLowerCase().indexOf(ql) !== -1 || c.phone.indexOf(ql) !== -1;
        });
      }
      function listHtml() {
        var v = visible();
        if (!v.length) return '<div class="pick-empty">Никого не нашли</div>';
        return v.map(function (c) {
          var on = !!st.picked[c.id];
          return '<label class="pick-row' + (on ? ' is-on' : '') + '"><input type="checkbox" data-id="' + c.id + '"' + (on ? ' checked' : '') + '>' +
            '<span class="check-row__box">' + N.icon('check', 14) + '</span><span class="av-wrap">' + N.avatar(c.name, 32) + N.channels.badge(c.channel, 10) + '</span>' +
            '<span class="pick-row__body"><span class="pick-row__name">' + N.highlight(c.name, st.q) + '</span>' +
            '<span class="pick-row__sub">' + (c.role === 'parent' ? 'Родитель · ' + N.esc(c.childName || '') : 'Студент') + (c.group ? ' · ' + N.esc(c.group) : '') + '</span></span></label>';
        }).join('');
      }
      function bodyHtml() {
        return '<div class="form-grid">' +
          '<label class="field field--wide" for="g_name"><span>Название</span><input class="input" id="g_name" data-role="g-name" value="' + N.esc(st.name) + '" placeholder="Например: Родители 252Р" autofocus></label>' +
          '<div class="field"><span>Тип</span><div class="seg-pick">' + Object.keys(KIND).map(function (k) {
            return '<button type="button" class="seg-pick__opt" aria-checked="' + (st.kind === k) + '" data-action="g-kind" data-k="' + k + '">' + N.icon(KIND[k].i, 15) + KIND[k].l + '</button>';
          }).join('') + '</div></div>' +
          '<div class="field"><span>Мессенджер группы</span><div class="seg-pick">' + ['whatsapp', 'telegram'].map(function (c) {
            return '<button type="button" class="seg-pick__opt" aria-checked="' + (st.channel === c) + '" data-action="g-channel" data-c="' + c + '">' + N.icon(N.channels.icon(c), 15) + N.channels.title(c) + '</button>';
          }).join('') + '</div></div>' +
          (groupId ? '' : '<label class="consent field--wide"><input type="checkbox" data-role="g-chat"' + (st.createChat ? ' checked' : '') + '><span class="check-row__box">' + N.icon('check', 14) + '</span>' +
            '<span data-role="g-chat-text">' + chatText() + '</span></label>') +
          '<div class="field field--wide"><span>Участники · выбрано <b data-role="g-count">' + count() + '</b> <i class="field-opt">· можно никого не выбирать и пригласить позже</i></span>' +
          '<div class="g-pick-tools"><div class="pop-search">' + N.icon('search', 16) + '<input type="text" class="pop-search__input" data-role="g-q" placeholder="Поиск по ФИО, ученику, телефону" value="' + N.esc(st.q) + '"></div>' +
          '<select class="input input--sm" data-role="g-role"><option value="all">Все роли</option><option value="student"' + (st.role === 'student' ? ' selected' : '') + '>Студенты</option><option value="parent"' + (st.role === 'parent' ? ' selected' : '') + '>Родители</option></select>' +
          '<select class="input input--sm" data-role="g-academic"><option value="">Все уч. группы</option>' + academics.map(function (g) { return '<option' + (st.academic === g ? ' selected' : '') + '>' + N.esc(g) + '</option>'; }).join('') + '</select>' +
          '<button type="button" class="btn btn--ghost btn--sm" data-action="g-all">Выбрать видимых</button><button type="button" class="btn btn--ghost btn--sm" data-action="g-none">Снять</button></div>' +
          '<div class="pick-list pick-list--members" data-role="g-list">' + listHtml() + '</div></div>' +
          '<p class="form-error" data-role="error" hidden></p></div>';
      }
      function refreshList(h) { N.$('[data-role="g-list"]', h.el).innerHTML = listHtml(); N.$('[data-role="g-count"]', h.el).textContent = count(); }

      N.modal.open({
        title: groupId ? 'Группа: ' + st.name : (fromAutoId ? 'Новая группа из «' + st.name + '»' : 'Новая группа'), icon: 'usersRound', size: 'lg',
        html: bodyHtml(),
        foot: '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button><button type="button" class="btn btn--primary" data-action="g-save-group">' + N.icon('check', 16) + (groupId ? 'Сохранить' : 'Создать группу') + '</button>',
        onInput: function (e, h) {
          if (e.target.dataset.role === 'g-q') { st.q = e.target.value; refreshList(h); }
          if (e.target.dataset.role === 'g-name') st.name = e.target.value;
        },
        onChange: function (e, h) {
          var t = e.target;
          if (t.dataset.id) { st.picked[t.dataset.id] = t.checked; t.closest('.pick-row').classList.toggle('is-on', t.checked); N.$('[data-role="g-count"]', h.el).textContent = count(); }
          if (t.dataset.role === 'g-role') { st.role = t.value; refreshList(h); }
          if (t.dataset.role === 'g-academic') { st.academic = t.value; refreshList(h); }
          if (t.dataset.role === 'g-chat') st.createChat = t.checked;
        },
        onAction: function (a, t, e, h) {
          if (a === 'g-kind') { st.kind = t.dataset.k; N.$$('[data-action="g-kind"]', h.el).forEach(function (b) { b.setAttribute('aria-checked', String(b === t)); }); syncChatText(h); }
          if (a === 'g-channel') { st.channel = t.dataset.c; N.$$('[data-action="g-channel"]', h.el).forEach(function (b) { b.setAttribute('aria-checked', String(b === t)); }); syncChatText(h); }
          if (a === 'g-all') { visible().forEach(function (c) { st.picked[c.id] = true; }); refreshList(h); }
          if (a === 'g-none') { visible().forEach(function (c) { st.picked[c.id] = false; }); refreshList(h); }
          if (a === 'g-save-group') {
            var name = st.name.trim(), err = N.$('[data-role="error"]', h.el);
            var ids = Object.keys(st.picked).filter(function (k) { return st.picked[k]; });
            if (name.length < 2) { err.textContent = 'Название должно содержать минимум 2 символа'; err.hidden = false; N.$('[data-role="g-name"]', h.el).focus(); return; }
            var p = groupId ? N.api.updateGroup(groupId, { name: name, kind: st.kind, channel: st.channel, memberIds: ids })
              : N.api.createGroup({ direction: dir, name: name, kind: st.kind, channel: st.channel, memberIds: ids, createChat: st.createChat });
            p.then(function (g) {
              h.close();
              var news = g.kind === 'news', what = news ? 'Канал' : 'Группа', end = news ? '' : 'а';
              // клик по уведомлению — сразу туда, где группу настраивают: в её чат, а без чата — в редактор
              var go = g.chatDialogId ? function () { N.app.openDialog(g.chatDialogId); } : function () { N.app.setView('groups'); openEditor(g.id); };
              var where = g.chatDialogId ? 'открыть чат' : 'открыть группу';
              if (!groupId && !ids.length) {
                N.toast.info(what + ' подготовлен' + end + ' без участников', 'usersRound', 'Наполните ' + (g.chatDialogId ? 'чат' : 'группу') + ', а когда всё будет готово — добавьте людей или отправьте ссылку-приглашение', go);
              } else {
                N.toast.info(what + (groupId ? ' сохранен' : ' создан') + end, 'usersRound', g.name + ' · ' + ids.length + ' ' + N.plural(ids.length, 'участник', 'участника', 'участников') + ' · нажмите, чтобы ' + where, go);
              }
              if (N.app.view === 'groups') render();
              if (!groupId && g.chatDialogId) N.app.openDialog(g.chatDialogId);
            });
          }
        }
      });
    });
  }

  N.ui.groups = {
    mount: function (el) {
      root = el; root.addEventListener('click', onClick);
      root.addEventListener('input', function (e) { if (e.target.dataset.role === 'g-q' && N.app.view === 'groups') { q = e.target.value; renderSoon(); } });
    },
    render: render, openEditor: openEditor
  };
})(window.Nexus);
