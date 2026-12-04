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
      N.$('#loginLogo').innerHTML = N.logo(72, true);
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
      demo.addEventListener('click', function (e) {
        var b = e.target.closest('.demo-card'); if (!b) return;
        login.value = b.dataset.login; pass.value = b.dataset.pass;
        doLogin();
      });
    }
  };

  N.auth = auth;
})(window.Nexus);
