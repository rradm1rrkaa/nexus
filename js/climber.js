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
  var THIGH = 30, SHIN = 30, TORSO = 37, NECK = 5, HEAD = 9.5, UARM = 19, FARM = 17, ANKLE = 4;
  var FOOT_X = 13;              // где на ступени стоит стопа (от левого края столбца)
  var HIP_AHEAD = 0.4 * PITCH;  // бедро впереди задней стопы в начале шага
  var HIP_UP = 55;              // бедро над линией ступеней
  var HX = 66, HY = 100;        // положение бедра (в координатах сцены до масштаба; камера едет вместе с человеком)
  var K = 1.32;                 // масштаб сцены на плашке
  var VW = W / K;               // видимая ширина сцены
  var LIFT = 14;                // насколько поднимается стопа при переносе
  var LEAN = 0.22;              // наклон корпуса вперёд, рад

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smooth(p) { return p * p * (3 - 2 * p); }
  function f(n) { return (Math.round(n * 10) / 10).toString(); }

  /** Колено по двум точкам (бедро, лодыжка): колено смотрит вперёд (+x). */
  function knee(hx, hy, ax, ay) {
    var dx = ax - hx, dy = ay - hy, d = clamp(Math.sqrt(dx * dx + dy * dy), 1, THIGH + SHIN - 0.01);
    var base = Math.atan2(dy, dx), al = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
    return [hx + THIGH * Math.cos(base - al), hy + THIGH * Math.sin(base - al)];
  }

  function foot(ax, ay, rot) {
    var c = Math.cos(rot), s = Math.sin(rot);
    function p(x, y) { return f(ax + x * c - y * s) + ' ' + f(ay + x * s + y * c); }
    return 'M' + p(-3.5, -2) + 'L' + p(7, -1.5) + 'Q' + p(15, -0.5) + ' ' + p(15, 3.6) + 'L' + p(-4.5, 3.6) + 'Q' + p(-5.5, 1) + ' ' + p(-3.5, -2) + 'Z';
  }

  /** Поза в момент t: всё в координатах плашки. */
  function pose(t, hx) {
    var HXc = hx == null ? HX : hx;
    var n = Math.floor(t), p = t - n;
    var camX = t * PITCH + FOOT_X + HIP_AHEAD - HXc, camY = -t * RISE - HIP_UP - HY;
    function sx(x) { return x - camX; }
    function sy(y) { return y - camY; }
    var bob = -1.6 * Math.sin(2 * Math.PI * p);
    var hip = [HXc, HY + bob];
    // опорная нога стоит на ступени n+1, переносимая идёт со ступени n на n+2
    var stance = [sx((n + 1) * PITCH + FOOT_X), sy(-(n + 1) * RISE - ANKLE)];
    var e = smooth(p);
    var ex = Math.sin(Math.PI * p / 2);   // стопа сразу выносится вперёд-вверх и мягко встаёт на ступень
    var swing = [sx(n * PITCH + FOOT_X + 2 * PITCH * ex), sy(-n * RISE - ANKLE - 2 * RISE * ex - LIFT * Math.sin(Math.PI * p))];
    var swingRot = -0.35 * Math.sin(Math.PI * p) + (p < 0.25 ? 0.25 * (1 - p / 0.25) * Math.sin(Math.PI * p * 4) : 0);
    // ногу «A» несём на чётных шагах — так ноги чередуются
    var even = n % 2 === 0;
    var legA = even ? { a: swing, rot: swingRot } : { a: stance, rot: 0 };
    var legB = even ? { a: stance, rot: 0 } : { a: swing, rot: swingRot };
    var sh = [hip[0] + Math.sin(LEAN) * TORSO, hip[1] - Math.cos(LEAN) * TORSO];
    var head = [sh[0] + Math.sin(LEAN) * (NECK + HEAD) + 1.5, sh[1] - Math.cos(LEAN) * (NECK + HEAD)];
    var sw = 0.55 * Math.cos(Math.PI * t);   // рука A вперёд, когда нога A сзади
    function arm(th) {
      var el = [sh[0] + UARM * Math.sin(th), sh[1] + UARM * Math.cos(th)], ph = th + 0.55 + 0.35 * Math.max(0, th);
      return { el: el, hand: [el[0] + FARM * Math.sin(ph), el[1] + FARM * Math.cos(ph)] };
    }
    return { hip: hip, sh: sh, head: head, legA: legA, legB: legB, armA: arm(sw), armB: arm(-sw), sx: sx, sy: sy, n: n };
  }

  function leg(hip, L, col, panelHuman) {
    var k = knee(hip[0], hip[1], L.a[0], L.a[1]);
    return '<path d="M' + f(hip[0]) + ' ' + f(hip[1]) + 'L' + f(k[0]) + ' ' + f(k[1]) + '" stroke="' + col + '" stroke-width="' + (panelHuman ? '7' : '12') + '" stroke-linecap="round"/>' +
      '<path d="M' + f(k[0]) + ' ' + f(k[1]) + 'L' + f(L.a[0]) + ' ' + f(L.a[1]) + '" stroke="' + col + '" stroke-width="' + (panelHuman ? '5.5' : '9.5') + '" stroke-linecap="round"/>' +
      '<path d="' + foot(L.a[0], L.a[1], L.rot) + '" fill="' + col + '"/>';
  }
  function arm(sh, A, col, panelHuman) {
    return '<path d="M' + f(sh[0]) + ' ' + f(sh[1]) + 'L' + f(A.el[0]) + ' ' + f(A.el[1]) + 'L' + f(A.hand[0]) + ' ' + f(A.hand[1]) + '" stroke="' + col + '" stroke-width="' + (panelHuman ? '5' : '7.5') + '" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
  }

  /** Внутренности плашки (без обёртки <svg>). */
  function scene(t, o) {
    o = o || {};
    var vw = o.vw || VW, P = pose(t, o.hx), panelHuman = !!o.panelHuman, out = '';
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
    var far = 'rgba(255,255,255,.62)', near = '#fff';
    var h = P.hip, s = P.sh;
    out += arm(s, P.armB, far, panelHuman) + leg(h, P.legB, far, panelHuman);
    // корпус: трапеция от плеч к бедру
    var nx = Math.cos(LEAN), ny = Math.sin(LEAN);
    if (panelHuman) {
      out += '<path d="M' + f(s[0] - 6 * nx) + ' ' + f(s[1] - 6 * ny) + 'L' + f(s[0] + 5.5 * nx) + ' ' + f(s[1] + 5.5 * ny) +
        'L' + f(h[0] + 4.5 * nx) + ' ' + f(h[1] + 4.5 * ny) + 'L' + f(h[0] - 4.5 * nx) + ' ' + f(h[1] - 4.5 * ny) + 'Z" fill="' + near + '"/>';
      out += '<path d="M' + f(s[0]) + ' ' + f(s[1]) + 'L' + f(P.head[0] - 1) + ' ' + f(P.head[1] + 4) + '" stroke="' + near + '" stroke-width="5" stroke-linecap="round"/>';
      out += '<ellipse cx="' + f(P.head[0]) + '" cy="' + f(P.head[1]) + '" rx="5.5" ry="7.5" fill="' + near + '"/>';
    } else {
      out += '<path d="M' + f(s[0] - 8.5 * nx) + ' ' + f(s[1] - 8.5 * ny) + 'L' + f(s[0] + 8 * nx) + ' ' + f(s[1] + 8 * ny) +
        'L' + f(h[0] + 7.5 * nx) + ' ' + f(h[1] + 7.5 * ny) + 'L' + f(h[0] - 7 * nx) + ' ' + f(h[1] - 7 * ny) + 'Z" fill="' + near + '" stroke="' + near + '" stroke-width="4" stroke-linejoin="round"/>';
      out += '<path d="M' + f(s[0]) + ' ' + f(s[1]) + 'L' + f(P.head[0] - 1) + ' ' + f(P.head[1] + 4) + '" stroke="' + near + '" stroke-width="7" stroke-linecap="round"/>';
      out += '<circle cx="' + f(P.head[0]) + '" cy="' + f(P.head[1]) + '" r="' + HEAD + '" fill="' + near + '"/>';
    }
    out += leg(h, P.legA, near, panelHuman) + arm(s, P.armA, near, panelHuman);
    return out;
  }

  var CARD = 'M0 0H' + W + 'V' + (H - 20) + 'Q' + W + ' ' + H + ' ' + (W - 20) + ' ' + H + 'H20Q0 ' + H + ' 0 ' + (H - 20) + 'Z';

  /** Полный <svg> на момент t. opts: { id, title } */
  function svg(t, o) {
    o = o || {};
    var id = o.id || 'clm';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (o.title || 'STEP Nexus') + '">' +
      '<title>' + (o.title || 'STEP Nexus') + '</title>' +
      '<defs><clipPath id="' + id + '-c"><path d="' + CARD + '"/></clipPath></defs>' +
      '<path d="' + CARD + '" fill="' + BLUE + '"/>' +
      '<g clip-path="url(#' + id + '-c)"><g transform="scale(' + K + ')" data-scene="1">' + scene(t) + '</g></g></svg>';
  }

  /** Вставить анимированный логотип в el. o: { stepMs } — длительность одного шага. */
  function mount(el, o) {
    o = o || {};
    var id = 'clm' + Math.random().toString(36).slice(2, 7), stepMs = o.stepMs || 640;
    el.innerHTML = svg(0.35, { id: id });
    var g = el.querySelector('[data-scene]');
    var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !root.requestAnimationFrame) return { stop: function () {} };
    var t0 = null, raf = 0, stopped = false;
    function frame(ts) {
      if (stopped) return;
      if (t0 === null) t0 = ts - 0.35 * stepMs;
      // время «по модулю» большого числа шагов, чтобы координаты не росли бесконечно
      g.innerHTML = scene(((ts - t0) / stepMs) % 1000);
      raf = root.requestAnimationFrame(frame);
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
      opt = { vw: vb.w / k, hx: (vb.w / k) * (w < 700 ? 0.32 : 0.34), panelHuman: true };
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

  var api = { svg: svg, scene: scene, mount: mount, mountPanel: mountPanel, W: W, H: H };
  if (root.Nexus) root.Nexus.climber = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
