/* Nexus — логотип STEP Nexus «человек поднимается по ступеням».
   Синяя плашка (как в фирменном логотипе), человек бесконечно идёт вверх, ступени-столбцы появляются справа
   по мере подъёма и уходят влево. Надписей STEP / NEXUS нет — только ступени.
   Ноги считаются обратной кинематикой (бедро → колено → стопа), руки качаются в противофазе.
   N.climber.svg(t, opts)  — строка <svg> для момента t (t — номер шага, дробный);
   N.climber.mount(el, o)  — вставить и анимировать (requestAnimationFrame; при prefers-reduced-motion — статичная поза).
   Файл работает и в Node (module.exports) — из него собраны статичные assets/img/logo-mark.svg и logo.svg. */
(function (root) {
  'use strict';

  var W = 260, H = 300, BLUE = '#3D48F2';
  // ступени: шаг по горизонтали, подъём, ширина столбца (пропорции фирменного логотипа)
  var PITCH = 47, RISE = 17, BAR = 41;
  // человек
  var THIGH = 39, SHIN = 39, TORSO = 42, NECK = 5, HEAD = 10, UARM = 21, FARM = 19, ANKLE = 4;
  var FOOT_X = 13;              // где на ступени стоит стопа (от левого края столбца)
  var HIP_BACK = 0.34 * PITCH;  // в начале шага бедро позади новой опорной стопы
  var HIP0 = 52;                // и выше неё на столько (колено согнуто, задняя нога ещё дотягивается)
  var PUSH = 9;                 // толчок: бедро приподнимается, пока опорная нога выпрямляется
  var HX = 66, HY = 100;        // положение бедра на плашке (камера едет вместе с человеком)
  var K = 1.32;                 // масштаб сцены на плашке
  var VW = W / K;               // видимая ширина сцены
  var LIFT = 14;                // насколько поднимается стопа при переносе
  var LEAN = 0.1;               // наклон корпуса вперёд, рад (на логотипе человек идёт почти прямо)

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smooth(p) { return p * p * (3 - 2 * p); }
  function f(n) { return (Math.round(n * 10) / 10).toString(); }

  /** Колено по двум точкам (бедро, лодыжка): колено смотрит вперёд (+x). */
  function knee(hx, hy, ax, ay) {
    var dx = ax - hx, dy = ay - hy, d = clamp(Math.sqrt(dx * dx + dy * dy), 1, THIGH + SHIN - 0.01);
    var base = Math.atan2(dy, dx), al = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
    return [hx + THIGH * Math.cos(base - al), hy + THIGH * Math.sin(base - al)];
  }

  /** Поза в момент t: всё в координатах плашки. */
  function pose(t, hx) {
    var HXc = hx == null ? HX : hx;
    var n = Math.floor(t), p = t - n;
    var camX = t * PITCH + FOOT_X + PITCH - HIP_BACK - HXc, camY = -(t + 1) * RISE - ANKLE - HIP0 - HY;
    function sx(x) { return x - camX; }
    function sy(y) { return y - camY; }
    var bob = -PUSH * Math.sin(Math.PI * p);
    var hip = [HXc, HY + bob];
    // опорная нога стоит на ступени n+1, переносимая идёт со ступени n на n+2
    var stance = [sx((n + 1) * PITCH + FOOT_X), sy(-(n + 1) * RISE - ANKLE)];
    var e = smooth(p);
    var ex = smooth(p);                   // стопа сначала отрывается сзади, потом выносится и мягко встаёт на ступень
    var swing = [sx(n * PITCH + FOOT_X + 2 * PITCH * ex), sy(-n * RISE - ANKLE - 2 * RISE * ex - LIFT * Math.sin(Math.PI * p))];
    var swingRot = -0.35 * Math.sin(Math.PI * p) + (p < 0.25 ? 0.25 * (1 - p / 0.25) * Math.sin(Math.PI * p * 4) : 0);
    // ногу «A» несём на чётных шагах — так ноги чередуются
    var even = n % 2 === 0;
    var legA = even ? { a: swing, rot: swingRot } : { a: stance, rot: 0 };
    var legB = even ? { a: stance, rot: 0 } : { a: swing, rot: swingRot };
    var sh = [hip[0] + Math.sin(LEAN) * TORSO, hip[1] - Math.cos(LEAN) * TORSO];
    var head = [sh[0] + Math.sin(LEAN) * (NECK + HEAD) + 1.5, sh[1] - Math.cos(LEAN) * (NECK + HEAD)];
    var sw = 0.42 * Math.cos(Math.PI * t);   // рука A вперёд, когда нога A сзади
    function arm(th) {
      var el = [sh[0] + UARM * Math.sin(th), sh[1] + UARM * Math.cos(th)], ph = th + 0.5 + 0.3 * Math.max(0, th);
      return { el: el, hand: [el[0] + FARM * Math.sin(ph), el[1] + FARM * Math.cos(ph)] };
    }
    return { hip: hip, sh: sh, head: head, legA: legA, legB: legB, armA: arm(sw), armB: arm(-sw), sx: sx, sy: sy, n: n };
  }

  /* ---------- силуэт как на логотипе: пиджак, брюки, туфли, голова в профиль ----------
     Конечности — «капсулы» с сужением (два круга и касательные между ними), всё залито одним цветом,
     поэтому суставы сливаются в цельный силуэт без контуров. */
  function capsule(a, b, ra, rb) {
    var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.sqrt(dx * dx + dy * dy) || 0.01;
    var th = Math.atan2(dy, dx), ph = Math.acos(clamp((ra - rb) / d, -1, 1));
    function pt(c, r, ang) { return f(c[0] + r * Math.cos(ang)) + ' ' + f(c[1] + r * Math.sin(ang)); }
    return '<path d="M' + pt(a, ra, th + ph) + 'L' + pt(b, rb, th + ph) + 'L' + pt(b, rb, th - ph) + 'L' + pt(a, ra, th - ph) + 'Z"/>' +
      circ(a, ra) + circ(b, rb);
  }
  function circ(c, r) { return '<circle cx="' + f(c[0]) + '" cy="' + f(c[1]) + '" r="' + f(r) + '"/>'; }
  function el(d) { return '<path d="' + d + '"/>'; }
  /** Точки в системе корпуса: x — вперёд, y — вверх от бедра (отрицательные), с наклоном LEAN. */
  function local(hip) {
    var c = Math.cos(LEAN), sn = Math.sin(LEAN);
    return function (x, y) { return f(hip[0] + x * c - y * sn) + ' ' + f(hip[1] + x * sn + y * c); };
  }

  /** Туфля: каблук, подошва, носок. */
  function shoe(ax, ay, rot) {
    var c = Math.cos(rot), s = Math.sin(rot);
    function p(x, y) { return f(ax + x * c - y * s) + ' ' + f(ay + x * s + y * c); }
    return 'M' + p(-4.6, -3.2) + 'C' + p(-1, -4.6) + ' ' + p(4, -3.4) + ' ' + p(7.5, -2.4) +
      'C' + p(12.5, -1.4) + ' ' + p(15.8, 0.6) + ' ' + p(15.6, 2.6) + 'L' + p(15.2, 3.9) + 'L' + p(-1.5, 3.9) +
      'L' + p(-2, 2.6) + 'L' + p(-4.8, 3.9) + 'C' + p(-5.9, 2) + ' ' + p(-5.8, -1.2) + ' ' + p(-4.6, -3.2) + 'Z';
  }
  function leg(hip, L, col) {
    var k = knee(hip[0], hip[1], L.a[0], L.a[1]);
    // брюки: широкое бедро, к низу чуть уже; низ штанины прикрывает щиколотку
    var hem = [L.a[0] - 0.6, L.a[1] - 1.2];
    return '<g fill="' + col + '">' + capsule(hip, k, 8.6, 6.4) + capsule(k, hem, 6.4, 5) + el(shoe(L.a[0], L.a[1], L.rot)) + '</g>';
  }
  function arm(sh, A, col) {
    var dx = A.hand[0] - A.el[0], dy = A.hand[1] - A.el[1], d = Math.sqrt(dx * dx + dy * dy) || 1;
    var cuff = [A.el[0] + dx * 0.86, A.el[1] + dy * 0.86];
    var fist = [A.hand[0] + dx / d * 1.6, A.hand[1] + dy / d * 1.6];
    // рукав пиджака, манжета, кулак
    return '<g fill="' + col + '">' + capsule(sh, A.el, 5.8, 4.7) + capsule(A.el, cuff, 4.7, 4) + capsule(cuff, fist, 3.1, 3.5) + '</g>';
  }
  /** Пиджак (корпус), шея и голова в профиль. Нарисовано для корпуса длиной 37 и растянуто под TORSO. */
  function body(hip, col) {
    var L = local(hip), S = TORSO / 37, D = TORSO - 37;
    function P(x, y) { return L(x, y < -40 ? y - D : y * S); }   // голова и шея — сдвиг, пиджак — растяжение
    var jacket = 'M' + P(-8.4, 5.5) +
      'C' + P(-9.8, -6) + ' ' + P(-9.6, -22) + ' ' + P(-8.8, -31) +       // спина
      'C' + P(-8.4, -35.5) + ' ' + P(-5.6, -38.4) + ' ' + P(-1.5, -38.8) + // плечо и воротник
      'L' + P(4.8, -38.4) +
      'C' + P(8.4, -35.6) + ' ' + P(9.8, -30) + ' ' + P(9.6, -24) +         // грудь
      'C' + P(9.4, -14) + ' ' + P(9, -4) + ' ' + P(9.8, 5.8) +              // перед пиджака
      'L' + P(0.5, 7.4) + 'L' + P(-8.4, 5.5) + 'Z';
    var neck = 'M' + P(-1.8, -37.6) + 'L' + P(-2.6, -40.4) + 'L' + P(-2.4, -48) + 'L' + P(4.6, -48) + 'L' + P(4.6, -40.4) + 'L' + P(5.4, -37.6) + 'Z';
    // голова: затылок, макушка, лоб, надбровье, нос, губы, подбородок, линия челюсти
    var head = 'M' + P(-2.6, -45.6) +
      'C' + P(-6.2, -47.6) + ' ' + P(-7.2, -54.6) + ' ' + P(-5.4, -58.8) +
      'C' + P(-3.4, -63.2) + ' ' + P(3.8, -64.4) + ' ' + P(7, -60.6) +
      'C' + P(8.3, -59) + ' ' + P(8.6, -57) + ' ' + P(8.4, -55.6) +        // лоб
      'L' + P(9, -54.8) + 'L' + P(8.6, -53.6) +                            // надбровье, переносица
      'L' + P(10.7, -50.6) + 'L' + P(8.8, -49.8) +                         // нос
      'L' + P(9.3, -48.6) + 'L' + P(8.7, -47.9) + 'L' + P(9.1, -47.2) +    // губы
      'C' + P(9, -45.2) + ' ' + P(8, -44.2) + ' ' + P(6.2, -44.2) +        // подбородок
      'L' + P(3, -45.4) + 'C' + P(1.6, -45.2) + ' ' + P(-0.6, -45) + ' ' + P(-2.6, -45.6) + 'Z';
    return '<g fill="' + col + '">' + el(jacket) + el(neck) + el(head) + '</g>';
  }

  /** Внутренности плашки (без обёртки <svg>). */
  function scene(t, o) {
    o = o || {};
    var vw = o.vw || VW, P = pose(t, o.hx), out = '';
    // ступени: от двух позади до пяти впереди
    for (var i = P.n - 12; i <= P.n + 16; i++) {
      var x0 = P.sx(i * PITCH), top = P.sy(-i * RISE);
      if (x0 > vw + 10 || x0 + BAR < -10) continue;
      var aIn = clamp((vw - 4 - x0) / 40, 0, 1);          // появление справа
      var aOut = clamp((x0 + BAR - 4) / 40, 0, 1);       // уход влево
      var a = Math.min(aIn, aOut), rise = (1 - aIn) * 34;
      if (a <= 0.01) continue;
      out += '<rect x="' + f(x0) + '" y="' + f(top + rise) + '" width="' + BAR + '" height="' + f(H + 40 - top) + '" rx="1.5" fill="#fff" fill-opacity="' + f(a * 100) / 100 + '"/>';
    }
    // дальние рука и нога — светло-голубые (непрозрачные, чтобы не просвечивать на белых ступенях)
    var far = '#C7CCFB', near = '#fff';
    var h = P.hip, s = P.sh;
    out += arm(s, P.armB, far) + leg(h, P.legB, far);
    out += leg(h, P.legA, near) + body(h, near) + arm(s, P.armA, near);
    return out;
  }

  var CARD = 'M0 0H' + W + 'V' + (H - 20) + 'Q' + W + ' ' + H + ' ' + (W - 20) + ' ' + H + 'H20Q0 ' + H + ' 0 ' + (H - 20) + 'Z';

  /** Полный <svg> на момент t. opts: { id, title } */
  function svg(t, o) {
    o = o || {};
    var id = o.id || 'clm';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (o.title || 'IT STEP Nexus') + '">' +
      '<title>' + (o.title || 'IT STEP Nexus') + '</title>' +
      '<defs><clipPath id="' + id + '-c"><path d="' + CARD + '"/></clipPath></defs>' +
      '<path d="' + CARD + '" fill="' + BLUE + '"/>' +
      '<g clip-path="url(#' + id + '-c)"><g transform="scale(' + K + ')" data-scene="1">' + scene(t) + '</g></g></svg>';
  }

  /** Вставить анимированный логотип в el. o: { stepMs — длительность шага, fps — ограничение частоты кадров (маленький логотип), title }.
      На скрытой вкладке анимация стоит и не тратит процессор. */
  function mount(el, o) {
    o = o || {};
    var id = 'clm' + Math.random().toString(36).slice(2, 7), stepMs = o.stepMs || 640, minDt = o.fps ? 1000 / o.fps : 0;
    el.innerHTML = svg(0.35, { id: id, title: o.title });
    var g = el.querySelector('[data-scene]');
    var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !root.requestAnimationFrame) return { stop: function () {} };
    var t0 = null, raf = 0, stopped = false, last = 0;
    function frame(ts) {
      if (stopped) return;
      raf = root.requestAnimationFrame(frame);
      if (root.document && root.document.hidden) return;
      if (minDt && ts - last < minDt) return;
      last = ts;
      if (t0 === null) t0 = ts - 0.35 * stepMs;
      // время «по модулю» большого числа шагов, чтобы координаты не росли бесконечно
      g.innerHTML = scene(((ts - t0) / stepMs) % 1000);
    }
    raf = root.requestAnimationFrame(frame);
    return { stop: function () { stopped = true; root.cancelAnimationFrame(raf); } };
  }

  /** Большая панель (половина экрана входа): сцена без плашки, ширина подстраивается под контейнер.
      o: { stepMs, k } — k: масштаб человека (больше — крупнее). */
  function mountPanel(el, o) {
    o = o || {};
    var k = o.k || 1.05, stepMs = o.stepMs || 700, g = null, vb = { w: W, h: H }, opt = {};
    function layout() {
      var w = el.clientWidth || 600, h = el.clientHeight || 800;
      vb.h = H; vb.w = Math.round(H * w / h);
      opt = { vw: vb.w / k, hx: (vb.w / k) * (w < 700 ? 0.32 : 0.34) };
      el.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + vb.w + ' ' + vb.h + '" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">' +
        '<g transform="translate(0 ' + (H * 0.62 - 105 * k).toFixed(1) + ') scale(' + k + ')" data-scene="1"></g></svg>';
      g = el.querySelector('[data-scene]');
    }
    layout();
    var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !root.requestAnimationFrame) { g.innerHTML = scene(0.35, opt); return { stop: function () {} }; }
    var t0 = null, raf = 0, stopped = false;
    function frame(ts) {
      if (stopped) return;
      if (t0 === null) t0 = ts - 0.35 * stepMs;
      g.innerHTML = scene(((ts - t0) / stepMs) % 1000, opt);
      raf = root.requestAnimationFrame(frame);
    }
    raf = root.requestAnimationFrame(frame);
    var rt = 0;
    root.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(layout, 120); });
    return { stop: function () { stopped = true; root.cancelAnimationFrame(raf); } };
  }

  /** Компактный квадратный SVG для иконки вкладки (favicon): крупнее и чётче на 16–32 px. */
  function faviconSvg(t) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 260">' +
      '<defs><clipPath id="fv"><rect width="260" height="260" rx="52"/></clipPath></defs>' +
      '<rect width="260" height="260" rx="52" fill="' + BLUE + '"/>' +
      '<g clip-path="url(#fv)"><g transform="translate(0 -14) scale(' + K + ')">' + scene(t) + '</g></g></svg>';
  }

  /** Анимация шагающего человека в иконке вкладки браузера (favicon).
      Предварительно собирает цикл из 2 шагов (левая + правая нога) и плавно меняет кадры без нагрузки на CPU. */
  var favCtrl = null;
  function mountFavicon(o) {
    if (!root.document || !root.document.head) return { stop: function () {} };
    if (favCtrl) favCtrl.stop();
    o = o || {};
    var stepMs = o.stepMs || 760;
    var count = o.frames || 16;          // 16 кадров на 2 полных шага (~95 мс на кадр)
    var frames = [];
    for (var i = 0; i < count; i++) {
      var t = (i / count) * 2;
      frames.push('data:image/svg+xml;utf8,' + encodeURIComponent(faviconSvg(t)));
    }
    var doc = root.document;
    var existing = doc.querySelectorAll('link[rel*="icon"]');
    var link = existing[0];
    for (var j = 1; j < existing.length; j++) existing[j].parentNode.removeChild(existing[j]);
    if (!link) {
      link = doc.createElement('link');
      link.rel = 'icon';
      doc.head.appendChild(link);
    }
    link.type = 'image/svg+xml';
    var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    link.href = frames[Math.round(0.35 / 2 * count) % count];
    if (reduce) {
      favCtrl = { stop: function () {} };
      return favCtrl;
    }
    var idx = 0, interval = Math.max(60, Math.round((stepMs * 2) / count));
    var timer = root.setInterval(function () {
      idx = (idx + 1) % count;
      link.href = frames[idx];
    }, interval);
    favCtrl = { stop: function () { root.clearInterval(timer); favCtrl = null; } };
    return favCtrl;
  }

  var api = { svg: svg, scene: scene, mount: mount, mountPanel: mountPanel, mountFavicon: mountFavicon, W: W, H: H };
  if (root.Nexus) root.Nexus.climber = api;
  if (root.document && root.document.head) mountFavicon();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
