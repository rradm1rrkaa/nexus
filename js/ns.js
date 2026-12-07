/* Nexus — глобальное пространство имён и мелкие утилиты.
   Макет открывается по file://, поэтому никаких ES-модулей: всё в window.Nexus. */
(function () {
  'use strict';
  var N = window.Nexus = window.Nexus || {};
  N.ui = N.ui || {};

  N.$ = function (sel, root) { return (root || document).querySelector(sel); };
  N.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  /** Экранирование любых пользовательских данных перед вставкой в шаблон. */
  N.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); };

  N.uid = function (p) { return (p || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  N.clone = function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); };

  N.debounce = function (fn, ms) {
    var t;
    return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); };
  };

  /* ---------- даты ---------- */
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  var WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  N.pad = pad;
  function sod(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); }
  /** Сколько календарных дней от a до b (b позже → положительное). */
  N.dayDiff = function (a, b) { return Math.round((sod(b) - sod(a)) / 86400000); };

  N.fmtTime = function (iso) { var d = new Date(iso); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  /** Время в строке списка: сегодня — 14:05, вчера — «Вчера», неделя — «Пн», иначе 27.11 */
  N.fmtListDate = function (iso) {
    var diff = N.dayDiff(iso, Date.now()), d = new Date(iso);
    if (diff <= 0) return N.fmtTime(iso);
    if (diff === 1) return 'Вчера';
    if (diff < 7) return WD[d.getDay()];
    return pad(d.getDate()) + '.' + pad(d.getMonth() + 1);
  };

  /** Разделитель дат в ленте: «Сегодня», «Вчера», «27 ноября». */
  N.fmtDateSep = function (iso) {
    var diff = N.dayDiff(iso, Date.now()), d = new Date(iso);
    if (diff === 0) return 'Сегодня';
    if (diff === 1) return 'Вчера';
    var s = d.getDate() + ' ' + MONTHS[d.getMonth()];
    if (d.getFullYear() !== new Date().getFullYear()) s += ' ' + d.getFullYear();
    return s;
  };

  /** Дни рождения. birthDate — 'YYYY-MM-DD'. Возвращает { days: 0…365 до ближайшего ДР, age: сколько исполнится, date: Date } или null. */
  N.bday = function (birthDate, now) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthDate || '')); if (!m) return null;
    now = now || new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var mo = Number(m[2]) - 1, da = Number(m[3]);
    var next = new Date(today.getFullYear(), mo, da);
    if (mo === 1 && da === 29 && next.getMonth() !== 1) next = new Date(today.getFullYear(), 1, 28);   // 29 февраля в невисокосный год
    if (next < today) next = new Date(today.getFullYear() + 1, mo, da);
    var days = Math.round((next - today) / 86400000);
    return { days: days, age: next.getFullYear() - Number(m[1]), date: next };
  };
  /** «сегодня», «завтра», «через 3 дня», «12 декабря». */
  N.bdayWhen = function (b) {
    if (!b) return '';
    if (b.days === 0) return 'сегодня';
    if (b.days === 1) return 'завтра';
    if (b.days < 7) return 'через ' + b.days + ' ' + N.plural(b.days, 'день', 'дня', 'дней');
    return b.date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  };

  N.fmtDateLong = function (iso) {
    var d = new Date(iso);
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  };

  /** Относительно сейчас: «сегодня в 18:00», «завтра в 09:00», «5 дек в 10:00». */
  N.fmtWhen = function (iso) {
    var diff = N.dayDiff(Date.now(), iso), d = new Date(iso), t = N.fmtTime(iso);
    if (diff === 0) return 'сегодня в ' + t;
    if (diff === 1) return 'завтра в ' + t;
    if (diff === -1) return 'вчера в ' + t;
    return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + ' в ' + t;
  };

  /** Значение для <input type="datetime-local"> */
  N.toLocalInput = function (date) {
    var d = new Date(date);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  };

  /* ---------- телефоны, имена, размеры ---------- */
  /** Маска ввода телефона: только цифры, +7 XXX XXX XX XX (8… → 7…), не больше 11 цифр. */
  N.maskPhone = function (v) {
    var d = String(v || '').replace(/\D/g, '');
    if (!d) return '';
    if (d[0] === '8') d = '7' + d.slice(1); else if (d[0] !== '7') d = '7' + d;
    d = d.slice(0, 11);
    var out = '+7';
    if (d.length > 1) out += ' ' + d.slice(1, 4);
    if (d.length > 4) out += ' ' + d.slice(4, 7);
    if (d.length > 7) out += ' ' + d.slice(7, 9);
    if (d.length > 9) out += ' ' + d.slice(9, 11);
    return out;
  };
  N.fmtPhone = function (p) {
    var d = String(p || '').replace(/\D/g, '');
    if (d.length === 11) return '+' + (d[0] === '8' ? '7' : d[0]) + ' ' + d.slice(1, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7, 9) + ' ' + d.slice(9, 11);
    return p || '';
  };

  N.initials = function (name) {
    var parts = String(name || '?').trim().split(/\s+/);
    return ((parts[0] || '?')[0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
  };

  N.firstName = function (fullName) { return String(fullName || '').split(/\s+/)[0]; };

  N.avatarIdx = function (name) {
    var s = 0, str = String(name || '');
    for (var i = 0; i < str.length; i++) s = (s + str.charCodeAt(i) * (i + 1)) % 9973;
    return s % 6;
  };

  /** Аватар с инициалами на градиенте; size — px. */
  N.avatar = function (name, size, extraCls) {
    size = size || 44;
    return '<span class="avatar av-' + N.avatarIdx(name) + (extraCls ? ' ' + extraCls : '') + '" style="--s:' + size + 'px" aria-hidden="true">' + N.esc(N.initials(name)) + '</span>';
  };

  N.fmtSize = function (b) {
    if (b == null) return '';
    if (b < 1024) return b + ' Б';
    if (b < 1048576) return Math.round(b / 1024) + ' КБ';
    return (b / 1048576).toFixed(1).replace('.', ',') + ' МБ';
  };

  N.fmtDuration = function (sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + pad(sec % 60); };

  N.plural = function (n, one, few, many) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  };

  /** Экранирует текст и подсвечивает найденное <mark>. */
  N.highlight = function (text, q) {
    text = String(text || '');
    q = String(q || '').trim();
    if (!q) return N.esc(text);
    var lower = text.toLowerCase(), ql = q.toLowerCase(), out = '', i = 0, idx;
    while ((idx = lower.indexOf(ql, i)) !== -1) {
      out += N.esc(text.slice(i, idx)) + '<mark>' + N.esc(text.slice(idx, idx + q.length)) + '</mark>';
      i = idx + q.length;
    }
    return out + N.esc(text.slice(i));
  };

  /** Копирование в буфер с запасным вариантом для file:// */
  N.copyText = function (text) {
    return new Promise(function (resolve) {
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); } catch (e) { /* ignore */ }
        ta.remove(); resolve(true);
      }
      try {
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { resolve(true); }, fallback);
        else fallback();
      } catch (e) { fallback(); }
    });
  };

  N.prefersReducedMotion = function () {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  };
})();

/* Nexus — темы интерфейса. Два независимых выбора:
   режим (светлая / тёмная / системная) — солнце и луна в шапке, это «восприятие»;
   цвет (палитра элементов: синий STEP, графит, бумага, хвоя, фисташка, лагуна, лаванда) — работает в обоих режимах.
   <html data-theme="dark"> — тёмный режим, <html data-accent="…"> — палитра (у синего STEP атрибута нет).
   Применяются как можно раньше (ns.js грузится первым), чтобы не было вспышки. */
(function (N) {
  'use strict';
  var KEY = 'nexus:theme', MODE_KEY = 'nexus:mode';
  var LIST = [
    { id: 'blue', name: 'STEP', hint: 'Фирменный синий' },
    { id: 'graphite', name: 'Графит', hint: 'Чёрно-белая' },
    { id: 'paper', name: 'Бумага', hint: 'Тёплая, кирпичный акцент' },
    { id: 'pine', name: 'Хвоя', hint: 'Спокойная зелёная' },
    { id: 'pistachio', name: 'Фисташка', hint: 'Свежая зелёная' },
    { id: 'aqua', name: 'Лагуна', hint: 'Бирюзовая' },
    { id: 'lavender', name: 'Лаванда', hint: 'Мягкая фиолетовая' }
  ];
  var MODES = [
    { id: 'light', name: 'Светлая', icon: 'sun' },
    { id: 'dark', name: 'Тёмная', icon: 'moon', hint: 'Выбор легенд', legend: true },
    { id: 'system', name: 'Как в системе', icon: 'refresh' }
  ];
  /* значения прошлых версий → палитра и режим */
  var OLD = { light: ['blue'], dark: ['blue', 'dark'], system: ['blue', 'system'], contrast: ['blue'], mint: ['pine'], sunset: ['paper'], sakura: ['blue'] };
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  (function migrate() {
    var t = read(KEY);
    if (t && OLD[t]) { write(KEY, OLD[t][0]); if (OLD[t][1] && !read(MODE_KEY)) write(MODE_KEY, OLD[t][1]); }
  })();

  function get() { var id = read(KEY) || 'blue'; return LIST.some(function (t) { return t.id === id; }) ? id : 'blue'; }
  function mode() { var m = read(MODE_KEY) || 'light'; return m === 'dark' || m === 'system' ? m : 'light'; }
  function isDark() { var m = mode(); return m === 'dark' || (m === 'system' && !!(mq && mq.matches)); }
  function apply() {
    var r = document.documentElement, a = get();
    if (isDark()) r.setAttribute('data-theme', 'dark'); else r.removeAttribute('data-theme');
    if (a === 'blue') r.removeAttribute('data-accent'); else r.setAttribute('data-accent', a);
  }
  function set(id) { if (!LIST.some(function (t) { return t.id === id; })) return; write(KEY, id); apply(); }
  function setMode(m) { if (!MODES.some(function (x) { return x.id === m; })) return; write(MODE_KEY, m); apply(); }
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (mode() === 'system') apply(); });
  apply();

  /** Поповер выбора: режим (с «легендарной» тёмной) и сетка палитр-мини-чатов. Клики: data-action="theme-mode" / "theme". */
  function pickerHtml() {
    var cur = get(), m = mode();
    return '<div class="mode-pick" role="radiogroup" aria-label="Режим">' + MODES.map(function (x) {
      return '<button type="button" class="mode-pick__opt' + (x.legend ? ' mode-pick__opt--legend' : '') + '" role="radio" aria-checked="' + (x.id === m) + '" data-action="theme-mode" data-mode="' + x.id + '"' + (x.hint ? ' title="' + x.hint + '"' : '') + '>' +
        N.icon(x.icon, 16) + '<span>' + x.name + '</span>' + (x.legend ? '<span class="mode-pick__crown" aria-hidden="true">' + N.icon('crown', 11) + '</span>' : '') + '</button>';
    }).join('') + '</div>' +
      (m === 'dark' ? '<p class="mode-pick__legend">' + N.icon('crown', 12) + 'Выбор легенд</p>' : '') +
      '<div class="theme-sub">Цвет элементов</div>' +
      '<div class="theme-grid" role="radiogroup" aria-label="Цвет элементов">' + LIST.map(function (t) {
        return '<button type="button" class="theme-card" role="radio" aria-checked="' + (t.id === cur) + '" data-action="theme" data-theme-id="' + t.id + '" title="' + N.esc(t.hint) + '">' +
          '<span class="theme-card__swatch sw-' + t.id + '"><i></i><i></i><span class="theme-card__tick">' + N.icon('check', 12) + '</span></span>' +
          '<span class="theme-card__name">' + N.esc(t.name) + '</span></button>';
      }).join('') + '</div>';
  }

  /** Солнце/луна: переключает только режим, палитра остаётся. */
  function toggle() { setMode(isDark() ? 'light' : 'dark'); }
  function toggleHtml(cls) {
    var d = isDark();
    return '<button type="button" class="icon-btn theme-toggle' + (cls ? ' ' + cls : '') + '" data-action="theme-toggle" aria-pressed="' + d + '" aria-label="' + (d ? 'Светлый режим' : 'Тёмный режим') + '" data-tip="' + (d ? 'Светлый режим' : 'Тёмный режим') + '">' + N.icon(d ? 'sun' : 'moon', 20) + '</button>';
  }
  function name(id) { var t = LIST.find(function (x) { return x.id === id; }); return t ? t.name : id; }
  function label() { var m = MODES.find(function (x) { return x.id === mode(); }); return name(get()) + ' · ' + m.name.toLowerCase(); }

  N.theme = { list: LIST, modes: MODES, get: get, set: set, mode: mode, setMode: setMode, apply: apply, pickerHtml: pickerHtml, isDark: isDark,
    toggle: toggle, toggleHtml: toggleHtml, name: name, label: label };
})(window.Nexus);

/* Nexus — каналы доставки: WhatsApp, Telegram и «внутри Nexus» (личный кабинет, без мессенджера). */
(function (N) {
  'use strict';
  var C = {
    whatsapp: { title: 'WhatsApp', short: 'WA', icon: 'whatsapp' },
    telegram: { title: 'Telegram', short: 'TG', icon: 'telegram' },
    nexus: { title: 'Внутри Nexus', short: 'NX', icon: 'chat' }
  };
  N.channels = {
    list: ['whatsapp', 'telegram', 'nexus'],
    title: function (c) { return (C[c] || C.whatsapp).title; },
    icon: function (c) { return (C[c] || C.whatsapp).icon; },
    /** Маленький значок канала в углу аватара. */
    badge: function (c, size) {
      return '<span class="ch-badge ch-badge--' + N.esc(c || 'whatsapp') + '" title="' + N.esc(N.channels.title(c)) + '">' + N.icon(N.channels.icon(c), size || 11) + '</span>';
    },
    /** Подпись «через WhatsApp» внутри пузыря. */
    via: function (c) { return '<span class="via via--' + N.esc(c) + '" title="' + N.esc(N.channels.title(c)) + '">' + N.icon(N.channels.icon(c), 12) + '</span>'; }
  };
})(window.Nexus);
