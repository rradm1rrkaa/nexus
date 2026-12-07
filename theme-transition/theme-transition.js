/* ==========================================================================
   Nexus — Плавная анимация перехода между светлой и тёмной темой.
   Полностью изолированный модуль в theme-transition/, не изменяющий
   существующие JS и CSS файлы проекта.
   ========================================================================== */
(function () {
  'use strict';
  var N = window.Nexus;
  if (!N || !N.theme || N.theme._ttPatched) return;

  var DURATION = 540;
  var EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
  var lastOrigin = null;
  var activeTransition = null;
  var fallbackTimer = null;
  var spinTimer = null;

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function applyThemeAttr(dark) {
    var root = document.documentElement;
    if (dark) root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
  }

  function centerOf(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') return null;
    var r = el.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function getOrigin() {
    var now = Date.now();
    if (lastOrigin && now - lastOrigin.at < 800) {
      return { x: lastOrigin.x, y: lastOrigin.y };
    }
    var btn = document.querySelector('.theme-toggle');
    var c = centerOf(btn);
    if (c) return c;
    return { x: Math.max(24, window.innerWidth - 48), y: 28 };
  }

  // Запоминаем точку клика по кнопке смены темы или пункту режима в меню
  document.addEventListener('click', function (e) {
    var target = e.target && e.target.closest
      ? e.target.closest('[data-action="theme-toggle"], [data-action="theme-mode"]')
      : null;
    if (!target) return;
    var c = centerOf(target);
    var hasPointer = typeof e.clientX === 'number' && typeof e.clientY === 'number' && (e.clientX !== 0 || e.clientY !== 0);
    lastOrigin = {
      x: c ? c.x : (hasPointer ? e.clientX : window.innerWidth - 48),
      y: c ? c.y : (hasPointer ? e.clientY : 28),
      at: Date.now()
    };
  }, true);

  function spawnWave(x, y, radius, toDark) {
    if (!document.body) return;
    var prev = document.querySelectorAll('.tt-wave');
    for (var i = 0; i < prev.length; i++) prev[i].remove();

    var wave = document.createElement('div');
    wave.className = 'tt-wave ' + (toDark ? 'tt-wave--dark' : 'tt-wave--light');
    wave.setAttribute('aria-hidden', 'true');
    wave.style.setProperty('--tt-x', Math.round(x) + 'px');
    wave.style.setProperty('--tt-y', Math.round(y) + 'px');
    wave.style.setProperty('--tt-r', Math.ceil(radius) + 'px');
    document.body.appendChild(wave);

    setTimeout(function () {
      if (wave.parentNode) wave.parentNode.removeChild(wave);
    }, DURATION + 120);
  }

  function animateToggleIcon() {
    clearTimeout(spinTimer);
    requestAnimationFrame(function () {
      var btns = document.querySelectorAll('.theme-toggle');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.remove('tt-icon-spin');
        void btns[i].offsetWidth;
        btns[i].classList.add('tt-icon-spin');
      }
      spinTimer = setTimeout(function () {
        var cur = document.querySelectorAll('.theme-toggle.tt-icon-spin');
        for (var j = 0; j < cur.length; j++) cur[j].classList.remove('tt-icon-spin');
      }, 520);
    });
  }

  function runFallback(wasDark, willBeDark, origin, radius) {
    var root = document.documentElement;
    clearTimeout(fallbackTimer);

    applyThemeAttr(wasDark);
    root.classList.add('tt-fallback');
    void root.offsetWidth;
    applyThemeAttr(willBeDark);

    spawnWave(origin.x, origin.y, radius, willBeDark);
    animateToggleIcon();

    fallbackTimer = setTimeout(function () {
      root.classList.remove('tt-fallback');
      applyThemeAttr(origIsDark());
    }, 480);
  }

  var origSetMode = N.theme.setMode;
  var origIsDark = N.theme.isDark;

  function animatedSetMode(m) {
    var wasDark = origIsDark();
    origSetMode(m);
    var willBeDark = origIsDark();

    if (wasDark === willBeDark || reducedMotion()) {
      animateToggleIcon();
      return;
    }

    var origin = getOrigin();
    var vw = window.innerWidth || 1280;
    var vh = window.innerHeight || 720;
    var radius = Math.hypot(Math.max(origin.x, vw - origin.x), Math.max(origin.y, vh - origin.y));
    var root = document.documentElement;

    if (typeof document.startViewTransition !== 'function') {
      runFallback(wasDark, willBeDark, origin, radius);
      return;
    }

    // Если предыдущий переход ещё идёт — аккуратно завершаем его
    if (activeTransition && typeof activeTransition.skipTransition === 'function') {
      try { activeTransition.skipTransition(); } catch (e) { /* ignore */ }
    }

    // Возвращаем атрибут на 1 синхронный тик, чтобы браузер снял кадр «старой» темы,
    // при этом localStorage и N.theme.isDark() уже отдают новое значение для иконки и тоста.
    applyThemeAttr(wasDark);
    root.classList.add('tt-vt');

    var vt;
    try {
      vt = document.startViewTransition(function () {
        applyThemeAttr(willBeDark);
      });
    } catch (err) {
      root.classList.remove('tt-vt');
      runFallback(wasDark, willBeDark, origin, radius);
      return;
    }

    activeTransition = vt;

    vt.ready.then(function () {
      if (activeTransition !== vt) return;
      animateToggleIcon();
      var x = Math.round(origin.x) + 'px';
      var y = Math.round(origin.y) + 'px';
      var r = Math.ceil(radius) + 'px';
      root.animate(
        {
          clipPath: [
            'circle(0px at ' + x + ' ' + y + ')',
            'circle(' + r + ' at ' + x + ' ' + y + ')'
          ]
        },
        {
          duration: DURATION,
          easing: EASING,
          pseudoElement: '::view-transition-new(root)'
        }
      );
    }).catch(function () {
      // Если переход был прерван — состояние темы всё равно синхронизируется ниже
    });

    vt.finished.then(cleanup, cleanup);

    function cleanup() {
      if (activeTransition === vt) {
        activeTransition = null;
        root.classList.remove('tt-vt');
      }
      applyThemeAttr(origIsDark());
    }
  }

  N.theme.setMode = animatedSetMode;
  N.theme.toggle = function () {
    animatedSetMode(origIsDark() ? 'light' : 'dark');
  };
  N.theme._ttPatched = true;
})();
