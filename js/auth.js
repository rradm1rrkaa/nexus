/* Nexus — вход, сессия, выход, guard. Сессия хранится в localStorage (file:// не даёт cookies). */
(function (N) {
  'use strict';
  var KEY = 'nexus:session';

  var auth = {
    getSession: function () {
      try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
    },
    setSession: function (s) { localStorage.setItem(KEY, JSON.stringify(s)); },
    logout: function () {
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      location.replace('index.html');
    },
    /** На app.html: без сессии — обратно на вход. */
    guard: function () {
      var s = auth.getSession();
      if (!s || !s.accountId || !N.data.accounts.some(function (a) { return a.id === s.accountId; })) {
        location.replace('index.html');
        return null;
      }
      return s;
    },

    /* ---------- страница входа ---------- */
    // ДОПУЩЕНИЕ: «Войти через Telegram» не делаем — в макете только логин/пароль.
    initLoginPage: function () {
      if (auth.getSession()) { location.replace('app.html'); return; }
      var form = N.$('#loginForm'), login = N.$('#login'), pass = N.$('#password'), err = N.$('#loginError'), demo = N.$('#demoList');
      N.$('#loginLogo').innerHTML = '<img class="login-card__img" src="assets/img/step-nexus-logo.png" width="108" height="124" alt="IT STEP Nexus">';
      // левая половина экрана: человек бесконечно поднимается, ступени появляются по ходу
      if (N.climber && N.$('#loginHero')) N.climber.mountPanel(N.$('#loginHero'));
      var lt = N.$('#loginTheme');
      if (lt) {
        lt.innerHTML = N.theme.toggleHtml();
        lt.addEventListener('click', function (e) { if (e.target.closest('[data-action="theme-toggle"]')) { N.theme.toggle(); lt.innerHTML = N.theme.toggleHtml(); } });
      }

      function clearError() { err.hidden = true; login.classList.remove('is-invalid'); pass.classList.remove('is-invalid'); login.removeAttribute('aria-invalid'); pass.removeAttribute('aria-invalid'); }
      function showError(text) {
        err.textContent = text; err.hidden = false;
        login.classList.add('is-invalid'); pass.classList.add('is-invalid');
        login.setAttribute('aria-invalid', 'true'); pass.setAttribute('aria-invalid', 'true');
      }

      function doLogin() {
        clearError();
        if (!login.value.trim() || !pass.value) { showError('Введите логин и пароль'); return; }
        var btn = N.$('#loginBtn'); btn.disabled = true;
        N.api.login(login.value, pass.value).then(function (acc) {
          btn.disabled = false;
          if (!acc) { showError('Неверный логин или пароль'); pass.focus(); pass.select(); return; }
          auth.setSession({ accountId: acc.id, fresh: true, at: new Date().toISOString() });
          location.replace('app.html');
        });
      }

      form.addEventListener('submit', function (e) { e.preventDefault(); doLogin(); });
      login.addEventListener('input', clearError);
      pass.addEventListener('input', clearError);
      N.$('#togglePass').innerHTML = N.icon('eye', 18);
      N.$('#togglePass').addEventListener('click', function () {
        var show = pass.type === 'password';
        pass.type = show ? 'text' : 'password';
        this.setAttribute('aria-pressed', String(show));
        this.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
      });

      N.api.getDemoAccounts().then(function (list) {
        demo.innerHTML = list.map(function (a) {
          return '<button type="button" class="demo-card" data-login="' + N.esc(a.login) + '" data-pass="' + N.esc(a.password) + '">' +
            N.avatar(a.name, 40) +
            '<span class="demo-card__body"><span class="demo-card__role">' + N.esc(a.role) + '</span>' +
            '<span class="demo-card__name">' + N.esc(a.name) + ' · ' + N.esc(N.data.directions[a.direction].title) + '</span></span>' +
            N.icon('chevronRight', 18, 'demo-card__arrow') + '</button>';
        }).join('');
      });
      initWaLogin();
      demo.addEventListener('click', function (e) {
        var b = e.target.closest('.demo-card'); if (!b) return;
        login.value = b.dataset.login; pass.value = b.dataset.pass;
        doLogin();
      });
    }
  };

  /* ---------- вход по номеру WhatsApp ----------
     Номер → сервер просит у WhatsApp код привязки → пользователь вводит его на телефоне
     (Настройки → Связанные устройства → Привязать устройство → «Связать по номеру телефона») →
     создаётся отдельный аккаунт Nexus без старых чатов. */
  function initWaLogin() {
    var btn = N.$('#waLoginBtn'), box = N.$('#waLogin'), form = N.$('#loginForm'), demoBox = N.$('.demo-access');
    if (!btn || !box || !N.wa) return;
    btn.innerHTML = N.icon('whatsapp', 20) + 'Войти по номеру WhatsApp';
    var st = { phone: '', dir: 'college', secret: null, timer: null, health: null };

    function show(on) { box.hidden = !on; form.hidden = on; if (demoBox) demoBox.hidden = on; if (!on) stopPoll(); }
    function stopPoll() { clearTimeout(st.timer); st.timer = null; }
    function serverLine() {
      var h = st.health, base = N.wa.base();
      var stateTxt = h === null ? 'проверяем…' : h && h.ok ? (h.mock ? 'доступен · режим имитации' : 'доступен') : 'не отвечает';
      return '<div class="wa-login__server' + (h && h.ok ? ' is-ok' : h === null ? '' : ' is-bad') + '"><span class="wa-login__dot"></span><span>Сервер: <b>' + N.esc(base || 'не указан') + '</b> · ' + stateTxt + '</span>' +
        '<button type="button" class="link-btn" data-wa="server">Изменить</button></div>';
    }
    function formView(err) {
      box.innerHTML = '<button type="button" class="link-btn wa-login__back" data-wa="back">' + N.icon('chevronLeft', 16) + 'Вход по логину</button>' +
        '<h2 class="wa-login__title">' + N.icon('whatsapp', 22) + 'Вход по номеру WhatsApp</h2>' +
        '<p class="wa-login__lead">Nexus подключится к вашему WhatsApp как связанное устройство. Старые чаты не переносятся: в Nexus будут только новые переписки. Всё, что вы напишете в Nexus, собеседник получит в WhatsApp с вашего номера.</p>' +
        serverLine() +
        '<form class="login-form" id="waForm" novalidate>' +
        '<label class="field" for="waPhone"><span>Номер WhatsApp</span><input class="input" id="waPhone" type="tel" inputmode="numeric" maxlength="16" autocomplete="tel" placeholder="+7 7__ ___ __ __" value="' + N.esc(st.phone ? N.maskPhone(st.phone) : '') + '"></label>' +
        '<label class="field" for="waDir"><span>Куда попадают новые чаты</span><select class="input" id="waDir">' +
        Object.keys(N.data.directions).map(function (k) { return '<option value="' + k + '"' + (st.dir === k ? ' selected' : '') + '>' + N.esc(N.data.directions[k].title) + '</option>'; }).join('') + '</select></label>' +
        '<p class="field-error" role="alert"' + (err ? '' : ' hidden') + '>' + N.esc(err || '') + '</p>' +
        '<button type="submit" class="btn btn--wa btn--lg btn--block">' + N.icon('link', 18) + 'Получить код привязки</button></form>';
      var ph = N.$('#waPhone', box);
      ph.addEventListener('input', function () { ph.value = N.maskPhone(ph.value); });
      N.$('#waForm', box).addEventListener('submit', function (e) { e.preventDefault(); begin(); });
      setTimeout(function () { ph.focus(); }, 30);
    }
    function codeView(code, note) {
      box.innerHTML = '<button type="button" class="link-btn wa-login__back" data-wa="cancel">' + N.icon('chevronLeft', 16) + 'Другой номер</button>' +
        '<h2 class="wa-login__title">' + N.icon('whatsapp', 22) + 'Введите код на телефоне</h2>' +
        '<div class="wa-code" aria-live="polite">' + (code ? N.esc(code) : '<span class="spinner"></span>') + '</div>' +
        (code ? '<button type="button" class="link-btn wa-code__copy" data-wa="copy">' + N.icon('copy', 14) + 'Скопировать код</button>' : '') +
        '<ol class="wa-steps"><li>Откройте WhatsApp на телефоне с номером <b>' + N.esc(N.maskPhone(st.phone)) + '</b></li>' +
        '<li>Настройки → <b>Связанные устройства</b> → <b>Привязать устройство</b></li>' +
        '<li>Нажмите <b>«Связать по номеру телефона»</b> и введите код</li></ol>' +
        '<p class="wa-login__wait"><span class="spinner"></span>' + N.esc(note || 'Ждём подтверждения на телефоне…') + '</p>';
    }
    function check() {
      st.health = null;
      N.wa.health().then(function (h) { st.health = h; }, function () { st.health = false; }).then(function () {
        var line = N.$('.wa-login__server', box); if (line) line.outerHTML = serverLine();
      });
    }
    function begin() {
      var err = N.$('.field-error', box), digits = N.$('#waPhone', box).value.replace(/\D/g, '');
      st.dir = N.$('#waDir', box).value;
      if (digits.length !== 11) { err.textContent = 'Укажите номер полностью: +7 7XX XXX XX XX'; err.hidden = false; return; }
      st.phone = digits;
      codeView(null, 'Запрашиваем код у WhatsApp…');
      N.wa.startLogin(digits).then(function (r) { st.secret = r.loginSecret; poll(); }, function (e) { formView(e.message); });
    }
    function poll() {
      N.wa.loginStatus(st.phone, st.secret).then(function (r) {
        if (box.hidden || !st.secret) return;
        if (r.state === 'pairing' && r.code) { if (!N.$('.wa-code', box) || N.$('.wa-code', box).textContent !== r.code) codeView(r.code); }
        if (r.state === 'error' || r.state === 'loggedOut') { formView(r.error || 'Привязка не удалась. Попробуйте ещё раз.'); return; }
        if (r.state === 'open' && r.token) { done(r); return; }
        st.timer = setTimeout(poll, 1500);
      }, function (e) { formView(e.message); });
    }
    function done(r) {
      var id = 'wa_' + st.phone, name = r.name || N.fmtPhone('+' + st.phone);
      N.wa.addAccount({ id: id, phone: st.phone, name: name, role: 'WhatsApp · ' + N.fmtPhone('+' + st.phone), direction: st.dir, directions: Object.keys(N.data.directions) });
      N.wa.saveSession(id, { token: r.token, phone: st.phone, name: name, server: N.wa.base() });
      try { localStorage.setItem('nexus:waSince:' + id, String(r.since || 0)); } catch (e) { /* ignore */ }
      auth.setSession({ accountId: id, fresh: true, at: new Date().toISOString() });
      box.innerHTML = '<div class="join-state"><span class="join-state__icon">' + N.icon('check', 26) + '</span><h1>WhatsApp подключён</h1><p>Открываем Nexus…</p></div>';
      setTimeout(function () { location.replace('app.html'); }, 700);
    }

    btn.addEventListener('click', function () { show(true); formView(); check(); });

    // уже привязанные в этом браузере номера — вход без нового кода
    var linked = N.wa.accounts().filter(function (a) { var s = N.wa.session(a.id); return s && s.token; });
    if (linked.length) {
      var wrap = document.createElement('div');
      wrap.className = 'wa-linked';
      wrap.innerHTML = linked.map(function (a) {
        return '<button type="button" class="demo-card" data-wa-acc="' + N.esc(a.id) + '">' + N.avatar(a.name, 40) +
          '<span class="demo-card__body"><span class="demo-card__role">' + N.icon('whatsapp', 14) + ' Продолжить с WhatsApp</span><span class="demo-card__name">' + N.esc(a.name) + ' · ' + N.esc(N.fmtPhone('+' + a.phone)) + '</span></span>' +
          N.icon('chevronRight', 18, 'demo-card__arrow') + '</button>';
      }).join('');
      form.parentNode.insertBefore(wrap, form.nextSibling);
      wrap.addEventListener('click', function (e) {
        var b = e.target.closest('[data-wa-acc]'); if (!b) return;
        auth.setSession({ accountId: b.dataset.waAcc, fresh: false, at: new Date().toISOString() });
        location.replace('app.html');
      });
    }
    box.addEventListener('click', function (e) {
      var a = e.target.closest('[data-wa]'); if (!a) return;
      var k = a.dataset.wa;
      if (k === 'back') show(false);
      if (k === 'cancel') { stopPoll(); st.secret = null; formView(); check(); }
      if (k === 'copy') { var c = N.$('.wa-code', box).textContent.replace(/-/g, ''); if (navigator.clipboard) navigator.clipboard.writeText(c).then(function () { a.lastChild.textContent = 'Скопировано'; }); }
      if (k === 'server') {
        var line = N.$('.wa-login__server', box);
        line.outerHTML = '<form class="wa-login__server-edit" id="waSrv"><input class="input input--sm" id="waSrvUrl" placeholder="https://wa.example.kz" value="' + N.esc(N.wa.base()) + '" spellcheck="false" autocapitalize="none"><button class="btn btn--soft btn--sm" type="submit">Сохранить</button></form>';
        N.$('#waSrv', box).addEventListener('submit', function (ev) {
          ev.preventDefault();
          var v = N.$('#waSrvUrl', box).value.trim();
          if (v && !/^https?:\/\//.test(v)) v = 'https://' + v;
          N.wa.setBase(v);
          N.$('#waSrv', box).outerHTML = serverLine(); check();
        });
        N.$('#waSrvUrl', box).focus();
      }
    });
  }

  N.auth = auth;
})(window.Nexus);
