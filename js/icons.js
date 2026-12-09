/* Nexus — SVG-иконки. Единый стиль: контур, stroke 1.75, round caps, 24-сетка, currentColor.
   Пути нарисованы вручную, внешние библиотеки не подключаются. */
(function (N) {
  'use strict';
  var P = {
    link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    bellOff: '<path d="M8.6 4.3A6 6 0 0 1 18 9.5c0 3.4.8 5.4 1.6 6.6"/><path d="M6.3 7.2A6 6 0 0 0 6 9.5c0 4.5-1.5 6.5-2.5 7.5h13"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/><path d="M3 3l18 18"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="7.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="16" cy="10" r="1.2" fill="currentColor" stroke="none"/><path d="M12 21a2.5 2.5 0 0 1 0-5h1.5a2.5 2.5 0 0 0 2.5-2.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
    filter: '<path d="M3.5 5h17l-6.5 8v5.5l-4 2V13z"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.4-3.4a6 6 0 0 1-7.9 7.9l-6.6 6.6a2.1 2.1 0 0 1-3-3l6.6-6.6a6 6 0 0 1 7.9-7.9z"/>',
    send: '<path d="M21 3 10.5 13.5"/><path d="M21 3l-6.5 18-4-7.5L3 9.5z"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    chevronUp: '<path d="m6 15 6-6 6 6"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    pin: '<path d="M12 17v4.5"/><path d="M9 3.5h6l-.8 5.6 3.3 3.4V15H6.5v-2.5l3.3-3.4z"/>',
    pinOff: '<path d="M12 17v4.5"/><path d="M9 3.5h6l-.8 5.6 3.3 3.4V15H6.5v-2.5l3.3-3.4z"/><path d="M3 3l18 18"/>',
    paperclip: '<path d="M21 11.5 12.4 20a5.4 5.4 0 0 1-7.7-7.7l8.6-8.5a3.6 3.6 0 0 1 5.1 5.1l-8.6 8.5a1.8 1.8 0 0 1-2.6-2.5l7.9-7.9"/>',
    zap: '<path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    alarm: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M5 3 2.5 5.5M19 3l2.5 2.5"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    note: '<path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.2L5 21V4.5a1 1 0 0 1 1-1z"/><path d="M9 8.5h6M9 12h4"/>',
    chat: '<path d="M20.5 11.5a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1.4-4.4A8.5 8.5 0 1 1 20.5 11.5z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.5a6.5 6.5 0 0 1 3 5.5"/>',
    userSwap: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20.5a6.5 6.5 0 0 1 13 0"/><path d="M17 4.5h4.5m0 0-2-2m2 2-2 2M21.5 10.5H17m0 0 2-2m-2 2 2 2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.6h.01"/>',
    copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
    reply: '<path d="M9.5 14.5 4.5 9.5l5-5"/><path d="M4.5 9.5h9.5a6 6 0 0 1 6 6v4"/>',
    bookmark: '<path d="M6.5 3.5h11a1 1 0 0 1 1 1V21L12 16.8 5.5 21V4.5a1 1 0 0 1 1-1z"/>',
    more: '<circle cx="5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
    check: '<path d="M5 12.5 10 17.5 19.5 7"/>',
    checkDouble: '<path d="M1.5 12.5 6 17 15.5 6.5"/><path d="M11 15.5l1.5 1.5L22 6.5"/>',
    play: '<path d="M8 5.2v13.6a.6.6 0 0 0 .9.5l10.6-6.8a.6.6 0 0 0 0-1L8.9 4.7a.6.6 0 0 0-.9.5z" fill="currentColor"/>',
    pause: '<rect x="6.5" y="5" width="3.5" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="3.5" height="14" rx="1" fill="currentColor"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    image: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><circle cx="9" cy="9" r="1.8"/><path d="m20.5 15-4.8-4.8L6 20"/>',
    video: '<rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="m21.5 8-6 4 6 4z"/>',
    mic: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 10.5a6.5 6.5 0 0 0 13 0M12 17v4.5"/>',
    sticker: '<path d="M20.5 12.5V7a3.5 3.5 0 0 0-3.5-3.5H7A3.5 3.5 0 0 0 3.5 7v10A3.5 3.5 0 0 0 7 20.5h5.5z"/><path d="M12.5 20.5v-4a4 4 0 0 1 4-4h4"/><path d="M8.5 9.5h.01M14.5 9.5h.01"/>',
    smilePlus: '<path d="M20.5 12a8.5 8.5 0 1 1-6.3-8.2"/><path d="M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8M9 9.5h.01M15 9.5h.01"/><path d="M19 2.5v5M16.5 5h5"/>',
    arrowDown: '<path d="M12 5v14M5.5 12.5 12 19l6.5-6.5"/>',
    arrowUpRight: '<path d="M7 17 17 7M8 7h9v9"/>',
    logout: '<path d="M9 20.5H5.5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2H9"/><path d="M16 16.5 20.5 12 16 7.5M20.5 12H9"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M16 3v4M8 3v4M3.5 10h17"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M3.5 6.5h17M9 6.5V4.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 6.5l1 13a1.5 1.5 0 0 0 1.5 1.4h7a1.5 1.5 0 0 0 1.5-1.4l1-13"/>',
    edit: '<path d="M12.5 20.5h8"/><path d="M16.5 3.6a2.1 2.1 0 0 1 3 3L7.5 18.5l-4 1 1-4z"/>',
    refresh: '<path d="M20.5 12a8.5 8.5 0 0 1-14.6 5.9M3.5 12A8.5 8.5 0 0 1 18.1 6.1"/><path d="M18.5 2.5v4h-4M5.5 21.5v-4h4"/>',
    undo: '<path d="M9 14.5 4 9.5l5-5"/><path d="M4 9.5h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 19h14"/>',
    cake: '<path d="M4 21h16"/><path d="M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7"/><path d="M5 16c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0"/><path d="M12 12V8"/><path d="M12 5.5c.8-.6 1-1.6 0-2.5-1 .9-.8 1.9 0 2.5z"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    sparkles: '<path d="M12 3.5 13.6 9 19 10.5 13.6 12 12 17.5 10.4 12 5 10.5 10.4 9z"/><path d="M19 15.5l.7 2 1.8.7-1.8.7-.7 2-.7-2-1.8-.7 1.8-.7z"/>',
    phone: '<path d="M20.5 16.6v2.8a1.9 1.9 0 0 1-2 1.9A18.5 18.5 0 0 1 2.7 5.5a1.9 1.9 0 0 1 1.9-2h2.8a1.9 1.9 0 0 1 1.9 1.6c.1.9.4 1.8.7 2.6a1.9 1.9 0 0 1-.4 2L8.4 10.9a15 15 0 0 0 4.7 4.7l1.2-1.2a1.9 1.9 0 0 1 2-.4c.8.3 1.7.6 2.6.7a1.9 1.9 0 0 1 1.6 1.9z"/>',
    graduation: '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3V11M21.5 9v5"/>',
    list: '<path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12"/><path d="M4 6.5h.01M4 12h.01M4 17.5h.01"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.5"/>',
    rotateCcw: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 3.5v5h5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
    whatsapp: '<path d="M3.5 20.5l1.3-4.2A8.6 8.6 0 1 1 8 19.4z"/><path d="M9 8.3c.2-.5.6-.6.9-.6h.5c.2 0 .4.1.5.4l.7 1.7c.1.2 0 .5-.1.6l-.5.6c-.1.2-.1.4 0 .5.6 1 1.4 1.8 2.4 2.4.2.1.4.1.5 0l.6-.6c.2-.2.4-.2.6-.1l1.7.8c.2.1.4.3.3.6v.4c0 .4-.2.8-.6 1-.6.4-1.5.5-2.4.2a9.3 9.3 0 0 1-5.1-5.1c-.3-.9-.3-1.8.1-2.4z" fill="currentColor" stroke="none"/>',
    telegram: '<path d="M21 4 2.8 11.1c-.8.3-.8 1.4 0 1.7l4.4 1.5 1.7 5.3c.2.6 1 .8 1.5.3l2.5-2.4 4.6 3.4c.6.4 1.4.1 1.6-.6L22 5.1c.2-.8-.4-1.4-1-1.1z"/><path d="m7.2 14.3 9.6-6.6-6.9 7.4"/>',
    megaphone: '<path d="M3.5 10v4a1 1 0 0 0 1 1h2l8 4.5V4.5l-8 4.5h-2a1 1 0 0 0-1 1z"/><path d="M18 9a4 4 0 0 1 0 6"/><path d="M7 15l1.2 5h2.3l-1-4.6"/>',
    userPlus: '<circle cx="9" cy="8" r="3.8"/><path d="M2.5 20.5a6.5 6.5 0 0 1 13 0"/><path d="M19 8v6M16 11h6"/>',
    usersRound: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2.5 19a5.5 5.5 0 0 1 11 0M10.5 19a5.5 5.5 0 0 1 11 0"/>',
    contacts: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><circle cx="12" cy="10" r="2.8"/><path d="M7.5 17.5a4.5 4.5 0 0 1 9 0"/><path d="M2.5 7.5h3M2.5 12h3M2.5 16.5h3"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8M9 9.5h.01M15 9.5h.01"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/>',
    circleVideo: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6l5-3z" fill="currentColor"/>',
    camera: '<path d="M4.5 7.5h3l1.5-2.5h6l1.5 2.5h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    forward: '<path d="M14.5 14.5l5-5-5-5"/><path d="M19.5 9.5H10a6 6 0 0 0-6 6v4"/>',
    shareArrow: '<path d="M13.5 8.5V4.5L21 11.5L13.5 18.5V14.5C8.5 14.5 5.4 16 3 19.5C3.8 12.2 7.5 8.5 13.5 8.5Z"/>',
    download: '<path d="M12 3.5v12M7 10.5l5 5 5-5"/><path d="M4 20.5h16"/>',
    upload: '<path d="M12 15.5v-12M7 8.5l5-5 5 5"/><path d="M4 20.5h16"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
    starFill: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" fill="currentColor"/>',
    text: '<path d="M4 6.5h16M4 11h16M4 15.5h10"/>',
    plug: '<path d="M9 3v5M15 3v5"/><path d="M6.5 8h11v3a5.5 5.5 0 0 1-11 0z"/><path d="M12 16.5V21"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 6.5 8.5 6 8.5-6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    folder: '<path d="M3.5 6.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    wave: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3"/>',
    volume: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 6a8.5 8.5 0 0 1 0 12"/>',
    volumeOff: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6M16 9l6 6"/>',
    maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>'
  };

  N.icons = P;

  /** Строка <svg> для иконки. */
  N.icon = function (name, size, cls) {
    size = size || 20;
    var p = P[name];
    if (!p) return '';
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + p + '</svg>';
  };

  /** Логотип STEP Nexus: синяя плашка с человеком на ступенях (assets/img/logo-mark.svg, собран из js/climber.js).
      На экране входа — анимированная версия (N.climber.mount). */
  N.logo = function (size, full) {
    size = size || 34;
    return '<img class="logo' + (full ? ' logo--full' : '') + '" src="assets/img/logo-mark.svg" alt="' + (full ? 'IT STEP Nexus' : '') + '" height="' + size + '" width="' + Math.round(size * 260 / 300) + '">';
  };

  /* Иллюстрации пустых состояний (хардкод цветов разрешён в SVG-иллюстрациях). */
  N.illustrations = {
    bubbles:
      '<svg width="200" height="150" viewBox="0 0 200 150" fill="none" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="ilBrand" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#3D48F2"/><stop offset=".55" stop-color="#5B5CF6"/><stop offset="1" stop-color="#8A6BFF"/></linearGradient>' +
      '<linearGradient id="ilSoft" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#E8EBFF"/><stop offset="1" stop-color="#EEE8FF"/></linearGradient></defs>' +
      '<circle cx="100" cy="75" r="68" fill="#EEF0FF" opacity=".7"/>' +
      '<rect x="26" y="24" width="98" height="60" rx="22" fill="url(#ilSoft)"/><path d="M46 82 38 100l28-17z" fill="#E4E7FF"/>' +
      '<rect x="44" y="42" width="56" height="8" rx="4" fill="#B5BCFF"/><rect x="44" y="57" width="36" height="8" rx="4" fill="#CDD2FF"/>' +
      '<rect x="74" y="64" width="98" height="60" rx="22" fill="url(#ilBrand)"/><path d="M152 122l10 17-28-15z" fill="#6E63F9"/>' +
      '<rect x="92" y="82" width="60" height="8" rx="4" fill="#fff" opacity=".92"/><rect x="92" y="97" width="38" height="8" rx="4" fill="#fff" opacity=".6"/></svg>',
    notFound:
      '<svg width="140" height="110" viewBox="0 0 140 110" fill="none" aria-hidden="true" focusable="false">' +
      '<circle cx="70" cy="55" r="48" fill="#EEF0FF" opacity=".8"/>' +
      '<circle cx="62" cy="48" r="22" stroke="#3D48F2" stroke-width="6" fill="#fff"/>' +
      '<path d="M78 64l18 18" stroke="#5B5CF6" stroke-width="8" stroke-linecap="round"/>' +
      '<path d="M54 44h16M54 54h10" stroke="#B9A8FF" stroke-width="4" stroke-linecap="round"/></svg>',
    notes:
      '<svg width="160" height="130" viewBox="0 0 160 130" fill="none" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="ilNote" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#3D48F2"/><stop offset="1" stop-color="#8A6BFF"/></linearGradient></defs>' +
      '<circle cx="80" cy="65" r="56" fill="#EEF0FF" opacity=".8"/>' +
      '<rect x="40" y="26" width="70" height="84" rx="14" fill="#fff" stroke="#E3E6F8" stroke-width="2"/>' +
      '<rect x="52" y="44" width="40" height="6" rx="3" fill="#CDD2FF"/><rect x="52" y="58" width="46" height="6" rx="3" fill="#E2E5FF"/><rect x="52" y="72" width="30" height="6" rx="3" fill="#E2E5FF"/>' +
      '<path d="M98 18h22a4 4 0 0 1 4 4v38l-15-9-15 9V22a4 4 0 0 1 4-4z" fill="url(#ilNote)"/></svg>'
  };
})(window.Nexus);
