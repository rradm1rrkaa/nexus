/* Nexus — ссылки-приглашения в группу.
   Куратор создаёт ссылку (срок, лимит, с одобрением или без), копирует её или рассылает контактам в личные диалоги.
   Человек открывает ссылку (join.html), вводит имя и телефон, даёт согласие на ПД — и попадает в группу
   (и в групповой чат WhatsApp/Telegram) сразу или после одобрения. Заявки одобряются здесь же. */
(function (N) {
  'use strict';

  var EXPIRE = [[24, '1 день'], [168, '7 дней'], [720, '30 дней'], [0, 'Бессрочно']];
  var LIMIT = [[1, '1 раз'], [10, '10'], [50, '50'], [0, 'Без лимита']];
  var STATE = { active: ['Активна', 'is-on'], expired: ['Истекла', ''], exhausted: ['Лимит исчерпан', ''], revoked: ['Отозвана', 'is-off'] };

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? res() : rej(); } catch (e) { rej(e); }
      document.body.removeChild(ta);
    });
  }

  function seg(name, list, cur) {
    return '<div class="seg-pick">' + list.map(function (o) {
      return '<button type="button" class="seg-pick__opt" aria-checked="' + (cur === o[0]) + '" data-action="inv-opt" data-k="' + name + '" data-v="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }

  function inviteMeta(inv) {
    var parts = [];
    parts.push(inv.maxUses ? 'Использована ' + inv.uses + ' из ' + inv.maxUses : 'Переходов с вступлением: ' + inv.uses);
    parts.push(inv.expiresAt ? 'до ' + N.fmtWhen(inv.expiresAt) : 'бессрочно');
    if (inv.approval) parts.push('с одобрением');
    return parts.join(' · ');
  }

  function open(groupId) {
    var st = { expires: 168, limit: 0, approval: false, title: '', view: 'main', sendInv: null, picked: {}, q: '', contacts: [], text: '' };
    var h = null, group = null, unsub = null;

    function mainHtml(data) {
      var reqs = data.requests || [], invs = data.invites || [];
      return '<div class="inv">' +
        '<p class="inv__lead">' + N.icon(N.channels.icon(group.channel), 15) + 'Кто откроет ссылку, укажет имя и телефон, даст согласие на обработку данных и попадёт в группу' +
        (group.chatDialogId ? ' и в чат ' + N.channels.title(group.channel) : '') + '.</p>' +

        (reqs.length ? '<section class="inv-sec"><h4 class="inv-sec__title">' + N.icon('userPlus', 15) + 'Заявки на вступление <span class="count-badge">' + reqs.length + '</span></h4>' +
          reqs.map(function (r) {
            return '<div class="inv-req">' + N.avatar(r.name, 34) + '<span class="inv-req__body"><b>' + N.esc(r.name) + '</b><small>' + N.esc(N.fmtPhone(r.phone)) + ' · ' +
              (r.role === 'parent' ? 'Родитель' + (r.childName ? ' · ученик: ' + N.esc(r.childName) : '') : 'Студент') + (r.contactId ? ' · уже есть в контактах' : '') + '</small></span>' +
              '<button type="button" class="btn btn--ghost btn--sm" data-action="inv-decline" data-id="' + r.id + '">Отклонить</button>' +
              '<button type="button" class="btn btn--primary btn--sm" data-action="inv-approve" data-id="' + r.id + '">' + N.icon('check', 15) + 'Принять</button></div>';
          }).join('') + '</section>' : '') +

        '<section class="inv-sec inv-new"><h4 class="inv-sec__title">' + N.icon('plus', 15) + 'Новая ссылка</h4>' +
        '<label class="field"><span>Название <span class="field__hint">для себя, необязательно</span></span><input class="input input--sm" data-role="inv-title" maxlength="60" placeholder="Например: родительское собрание" value="' + N.esc(st.title) + '"></label>' +
        '<div class="field"><span>Срок действия</span>' + seg('expires', EXPIRE, st.expires) + '</div>' +
        '<div class="field"><span>Сколько человек может вступить</span>' + seg('limit', LIMIT, st.limit) + '</div>' +
        '<label class="int-row"><span class="int-row__text"><b>Вступление после одобрения</b><small>Заявки появятся здесь, куратор решает, кого добавить</small></span>' +
        '<input type="checkbox" class="sr-only" data-role="inv-approval"' + (st.approval ? ' checked' : '') + '><span class="switch' + (st.approval ? ' is-on' : '') + '" aria-hidden="true"></span></label>' +
        '<button type="button" class="btn btn--primary" data-action="inv-create">' + N.icon('link', 16) + 'Создать ссылку</button></section>' +

        '<section class="inv-sec"><h4 class="inv-sec__title">' + N.icon('link', 15) + 'Ссылки группы</h4>' +
        (invs.length ? invs.map(function (inv) {
          var s = STATE[inv.state];
          return '<div class="inv-item' + (inv.state !== 'active' ? ' is-dead' : '') + '">' +
            '<div class="inv-item__top"><b>' + N.esc(inv.title || 'Ссылка · ' + N.fmtWhen(inv.createdAt)) + '</b><span class="int-state ' + s[1] + '">' + s[0] + '</span></div>' +
            '<div class="inv-item__url"><input class="input input--sm ct-mono" readonly value="' + N.esc(inv.url) + '" aria-label="Ссылка-приглашение" data-role="inv-url">' +
            (inv.state === 'active' ? '<button type="button" class="btn btn--soft btn--sm" data-action="inv-copy" data-url="' + N.esc(inv.url) + '">' + N.icon('copy', 15) + 'Копировать</button>' : '') + '</div>' +
            '<div class="inv-item__meta">' + N.esc(inviteMeta(inv)) + '</div>' +
            (inv.state === 'active' ? '<div class="inv-item__actions">' +
              '<button type="button" class="btn btn--soft btn--sm" data-action="inv-send" data-id="' + inv.id + '">' + N.icon('send', 15) + 'Отправить контактам</button>' +
              '<a class="btn btn--ghost btn--sm" href="' + N.esc(inv.url) + '" target="_blank" rel="noopener">' + N.icon('globe', 15) + 'Открыть</a>' +
              '<button type="button" class="btn btn--ghost btn--sm btn--danger-text" data-action="inv-revoke" data-id="' + inv.id + '">' + N.icon('x', 15) + 'Отозвать</button></div>' : '') +
            '</div>';
        }).join('') : '<div class="pick-empty">Ссылок пока нет</div>') + '</section></div>';
    }

    /* ---------- отправка ссылки контактам ---------- */
    function sendListHtml() {
      var ql = st.q.trim().toLowerCase();
      var items = st.contacts.filter(function (c) { return !ql || c.name.toLowerCase().indexOf(ql) !== -1 || (c.group || '').toLowerCase() === ql; });
      if (!items.length) return '<div class="pick-empty">Никого не нашли</div>';
      return items.map(function (c) {
        var on = !!st.picked[c.id];
        return '<label class="pick-row' + (on ? ' is-on' : '') + '"><input type="checkbox" data-id="' + c.id + '"' + (on ? ' checked' : '') + '>' +
          '<span class="check-row__box">' + N.icon('check', 14) + '</span>' +
          '<span class="av-wrap">' + N.avatar(c.name, 34) + N.channels.badge(c.channel, 10) + '</span>' +
          '<span class="pick-row__body"><span class="pick-row__name">' + N.highlight(c.name, st.q) + '</span><span class="pick-row__sub">' +
          N.esc((c.role === 'parent' ? 'Родитель' : 'Студент') + (c.group ? ' · ' + c.group : '') + ' · ' + N.channels.title(c.channel)) + '</span></span></label>';
      }).join('');
    }
    function sendHtml() {
      return '<div class="inv">' +
        '<button type="button" class="link-btn inv__back" data-action="inv-back">' + N.icon('chevronLeft', 16) + 'К ссылкам</button>' +
        '<label class="field"><span>Текст приглашения <span class="field__hint">{имя}, {ссылка}</span></span><textarea class="input" rows="3" data-role="inv-text" maxlength="1000">' + N.esc(st.text) + '</textarea></label>' +
        '<div class="field"><span>Кому <span class="field__hint">контакты направления, которых ещё нет в группе</span></span>' +
        '<div class="pop-search pop-search--modal">' + N.icon('search', 16) + '<input type="text" class="pop-search__input" data-role="inv-q" placeholder="Поиск по имени или учебной группе" aria-label="Поиск" value="' + N.esc(st.q) + '"></div>' +
        '<div class="pick-list" data-role="inv-list">' + sendListHtml() + '</div></div></div>';
    }
    function pickedIds() { return Object.keys(st.picked).filter(function (k) { return st.picked[k]; }); }
    function footMain() { return '<span class="modal__foot-note">' + N.icon('shield', 12) + ' Вступая, человек даёт согласие на обработку данных</span><button type="button" class="btn btn--primary" data-action="modal-close">Готово</button>'; }
    function footSend() {
      var n = pickedIds().length;
      return '<span class="modal__foot-note">' + (n ? 'Выбрано: ' + n : 'Выберите контакты') + '</span>' +
        '<button type="button" class="btn btn--ghost" data-action="inv-back">Назад</button>' +
        '<button type="button" class="btn btn--primary" data-action="inv-send-go"' + (n ? '' : ' disabled') + '>' + N.icon('send', 16) + 'Отправить' + (n ? ' (' + n + ')' : '') + '</button>';
    }

    function refresh() {
      return N.api.listInvites(groupId).then(function (data) {
        if (st.view === 'main') { h.setBody(mainHtml(data)); h.setFoot(footMain()); }
      });
    }

    N.api.getGroup(groupId).then(function (g) {
      group = g;
      N.api.listInvites(groupId).then(function (data) {
        h = N.modal.open({
          title: 'Пригласить в «' + g.name + '»', icon: 'link', size: 'md', html: mainHtml(data), foot: footMain(),
          // кто-то вступил по ссылке в другой вкладке — обновить счётчики и заявки
          onOpen: function () { unsub = N.store.subscribe('change', function (ev) { if (ev.scope === 'groups' && ev.id === null && st.view === 'main') refresh(); }); },
          onClose: function () { if (unsub) unsub(); },
          onInput: function (e) {
            var r = e.target.dataset.role;
            if (r === 'inv-title') st.title = e.target.value;
            if (r === 'inv-text') st.text = e.target.value;
            if (r === 'inv-q') { st.q = e.target.value; N.$('[data-role="inv-list"]', h.el).innerHTML = sendListHtml(); }
          },
          onChange: function (e) {
            if (e.target.dataset.role === 'inv-approval') { st.approval = e.target.checked; e.target.nextElementSibling.classList.toggle('is-on', st.approval); return; }
            var id = e.target.dataset.id;
            if (id && st.view === 'send') { st.picked[id] = e.target.checked; e.target.closest('.pick-row').classList.toggle('is-on', e.target.checked); h.setFoot(footSend()); }
          },
          onAction: function (a, t) {
            if (a === 'inv-opt') {
              st[t.dataset.k] = Number(t.dataset.v);
              N.$$('[data-k="' + t.dataset.k + '"]', h.el).forEach(function (b) { b.setAttribute('aria-checked', String(b === t)); });
            } else if (a === 'inv-create') {
              N.api.createInvite(groupId, { expiresHours: st.expires || null, maxUses: st.limit || null, approval: st.approval, title: st.title }).then(function (inv) {
                st.title = '';
                refresh().then(function () { copyText(inv.url).then(function () { N.toast.info('Ссылка создана и скопирована', 'link'); }, function () { N.toast.info('Ссылка создана', 'link'); }); });
              });
            } else if (a === 'inv-copy') {
              copyText(t.dataset.url).then(function () { N.toast.info('Ссылка скопирована', 'copy'); }, function () {
                var inp = t.parentNode.querySelector('input'); inp.select(); N.toast.info('Выделено — нажмите Ctrl+C', 'copy');
              });
            } else if (a === 'inv-revoke') {
              N.api.revokeInvite(groupId, t.dataset.id).then(function () { N.toast.info('Ссылка отозвана — по ней больше нельзя вступить', 'x'); refresh(); });
            } else if (a === 'inv-approve') {
              N.api.approveRequest(groupId, t.dataset.id).then(function () { N.toast.info('Участник добавлен в группу', 'userPlus'); refresh(); });
            } else if (a === 'inv-decline') {
              N.api.declineRequest(groupId, t.dataset.id).then(function () { refresh(); });
            } else if (a === 'inv-send') {
              st.sendInv = t.dataset.id; st.view = 'send'; st.picked = {}; st.q = '';
              st.text = 'Здравствуйте, {имя}! Приглашаем вас в группу «' + g.name + '»' + (g.chatDialogId ? ' в ' + N.channels.title(g.channel) : '') + '. Чтобы вступить, перейдите по ссылке: {ссылка}';
              N.api.listContacts(g.direction).then(function (list) {
                st.contacts = list.filter(function (c) { return g.memberIds.indexOf(c.id) === -1 && !c.anonymized; });
                h.setBody(sendHtml()); h.setFoot(footSend());
                var q = N.$('[data-role="inv-q"]', h.el); if (q) q.focus();
              });
            } else if (a === 'inv-back') {
              st.view = 'main'; refresh();
            } else if (a === 'inv-send-go') {
              var ids = pickedIds(); if (!ids.length) return;
              N.api.sendInvite(groupId, st.sendInv, ids, st.text).then(function (n) {
                N.toast.info('Приглашение отправлено: ' + n + ' ' + N.plural(n, 'контакту', 'контактам', 'контактам'), 'send');
                st.view = 'main'; refresh();
              });
            }
          }
        });
      });
    });
  }

  N.ui.invites = { open: open, copy: copyText };
})(window.Nexus);
