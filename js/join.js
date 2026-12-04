/* Nexus — страница вступления в группу по ссылке-приглашению (join.html?a=<account>&i=<code>).
   Публичная: без входа. Человек указывает имя и телефон, даёт согласие на обработку ПД — и попадает в группу
   (или отправляет заявку, если ссылка с одобрением). В макете данные пишутся в localStorage того же браузера;
   в бою это GET /api/invites/:code и POST /api/invites/:code/join. */
(function (N) {
  'use strict';
  var params = new URLSearchParams(location.search);
  var account = params.get('a') || '', code = params.get('i') || '';
  var card = N.$('#joinCard');
  var KIND = { students: 'Студенты', parents: 'Родители', mixed: 'Смешанная' };
  var DEAD = {
    notFound: ['Ссылка не найдена', 'Проверьте адрес или попросите куратора прислать новую ссылку.'],
    revoked: ['Ссылка отозвана', 'Куратор отключил эту ссылку. Попросите новую.'],
    expired: ['Срок ссылки истёк', 'Попросите куратора прислать новую ссылку.'],
    exhausted: ['Мест по ссылке больше нет', 'По этой ссылке уже вступило максимальное число людей. Попросите новую.']
  };

  function brand() {
    return '<div class="login-card__brand"><span class="login-card__logo">' + N.logo(64) + '</span><p class="login-card__sub">STEP Nexus · приглашение</p></div>';
  }
  function dead(state) {
    var t = DEAD[state] || DEAD.notFound;
    card.innerHTML = brand() + '<div class="join-state"><span class="join-state__icon is-bad">' + N.icon('x', 26) + '</span><h1>' + t[0] + '</h1><p>' + t[1] + '</p></div>';
  }
  function done(r, phone) {
    var ok = r.status === 'joined' || r.status === 'already';
    var title = r.status === 'joined' ? 'Вы в группе' : r.status === 'already' ? 'Вы уже в этой группе' : 'Заявка отправлена';
    var text = r.status === 'pending'
      ? 'Куратор рассмотрит заявку на вступление в «' + N.esc(r.name) + '». Ответ придёт на номер ' + N.esc(N.fmtPhone(phone)) + '.'
      : 'Группа «' + N.esc(r.name) + '».' + (r.hasChat ? ' Сообщения группы будут приходить в ' + N.channels.title(r.channel) + ' на номер ' + N.esc(N.fmtPhone(phone)) + '.' : ' Куратор свяжется с вами по номеру ' + N.esc(N.fmtPhone(phone)) + '.');
    card.innerHTML = brand() + '<div class="join-state"><span class="join-state__icon' + (ok ? '' : ' is-wait') + '">' + N.icon(ok ? 'check' : 'clock', 26) + '</span><h1>' + title + '</h1><p>' + text + '</p></div>';
  }

  function form(info) {
    var g = info.group;
    card.innerHTML = brand() +
      '<div class="join-group"><span class="avatar avatar--group" style="--s:48px">' + N.icon('usersRound', 24) + '</span><div><h1>' + N.esc(g.name) + '</h1>' +
      '<p>' + KIND[g.kind] + ' · ' + g.members + ' ' + N.plural(g.members, 'участник', 'участника', 'участников') +
      (g.hasChat ? ' · чат ' + N.channels.title(g.channel) : '') + '</p></div></div>' +
      (info.approval ? '<p class="join-note">' + N.icon('shield', 14) + 'Вступление после одобрения куратора</p>' : '') +
      '<form class="login-form" id="joinForm" novalidate>' +
      '<div class="field"><span>Кто вы</span><div class="seg-pick" role="radiogroup">' +
      '<label class="seg-pick__opt is-on"><input type="radio" name="role" value="student" checked>' + N.icon('graduation', 16) + 'Студент</label>' +
      '<label class="seg-pick__opt"><input type="radio" name="role" value="parent">' + N.icon('users', 16) + 'Родитель</label></div></div>' +
      '<label class="field" for="jName"><span>Фамилия и имя</span><input class="input" id="jName" name="name" maxlength="100" autocomplete="name" required></label>' +
      '<label class="field" for="jChild" data-field="child" hidden><span>ФИО ученика</span><input class="input" id="jChild" name="childName" maxlength="100"></label>' +
      '<label class="field" for="jPhone"><span>Телефон ' + (g.channel === 'telegram' ? 'Telegram' : 'WhatsApp') + '</span><input class="input" id="jPhone" name="phone" type="tel" inputmode="numeric" maxlength="16" autocomplete="tel" placeholder="+7 7__ ___ __ __" required></label>' +
      '<label class="consent"><input type="checkbox" name="consentPd"><span class="check-row__box">' + N.icon('check', 14) + '</span><span><b>Согласие на обработку персональных данных</b><br>Имя и телефон нужны, чтобы добавить вас в группу и писать вам. Обязательно.</span></label>' +
      '<label class="consent"><input type="checkbox" name="consentMailing" checked><span class="check-row__box">' + N.icon('check', 14) + '</span><span><b>Получать рассылки</b><br>Объявления колледжа. Можно отказаться в любой момент.</span></label>' +
      '<p class="field-error" id="joinError" role="alert" hidden></p>' +
      '<button type="submit" class="btn btn--primary btn--lg btn--block">' + N.icon('userPlus', 18) + (info.approval ? 'Отправить заявку' : 'Вступить в группу') + '</button></form>';

    var f = N.$('#joinForm'), err = N.$('#joinError');
    f.addEventListener('input', function (e) { if (e.target.name === 'phone') e.target.value = N.maskPhone(e.target.value); });
    f.addEventListener('change', function (e) {
      if (e.target.name === 'role') {
        N.$('[data-field="child"]', f).hidden = e.target.value !== 'parent';
        N.$$('.seg-pick__opt', f).forEach(function (l) { l.classList.toggle('is-on', l.querySelector('input').checked); });
      }
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var role = f.querySelector('input[name="role"]:checked').value;
      var v = { name: f.name.value.trim().replace(/\s+/g, ' '), phone: f.phone.value, role: role, childName: role === 'parent' ? f.childName.value.trim() : null,
        consentPd: f.consentPd.checked, consentMailing: f.consentMailing.checked };
      var digits = v.phone.replace(/\D/g, ''), bad = null;
      if (v.name.split(' ').length < 2 || v.name.length < 5) bad = ['name', 'Укажите фамилию и имя'];
      else if (digits.length !== 11) bad = ['phone', 'Укажите номер полностью: +7 7XX XXX XX XX'];
      else if (role === 'parent' && !v.childName) bad = ['childName', 'Укажите ФИО ученика'];
      else if (!v.consentPd) bad = ['consentPd', 'Без согласия на обработку данных вступить нельзя'];
      N.$$('.is-invalid', f).forEach(function (x) { x.classList.remove('is-invalid'); });
      if (bad) { err.textContent = bad[1]; err.hidden = false; var el = f.elements[bad[0]]; el.classList.add('is-invalid'); el.focus(); return; }
      err.hidden = true;
      N.api.joinByInvite(code, v).then(function (r) {
        if (DEAD[r.status]) dead(r.status); else done(r, '+' + digits);
      });
    });
  }

  var lt = N.$('#loginTheme');
  lt.innerHTML = N.theme.toggleHtml();
  lt.addEventListener('click', function (e) { if (e.target.closest('[data-action="theme-toggle"]')) { N.theme.toggle(); lt.innerHTML = N.theme.toggleHtml(); } });

  if (!account || !code || !N.data.accounts.some(function (a) { return a.id === account; })) { dead('notFound'); return; }
  N.store.load(account);
  N.api.resolveInvite(code).then(function (info) {
    if (info.state !== 'active') dead(info.state); else form(info);
  });
})(window.Nexus);
