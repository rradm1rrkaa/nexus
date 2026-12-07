/* ==========================================================================
   Nexus — Аудиостикеры (полностью изолированный модуль в audio-stickers/).
   Подключается в app.html и расширяет пикер стикеров + ленту сообщений,
   не изменяя существующие JS/CSS файлы проекта.
   ========================================================================== */
(function () {
  'use strict';
  var N = window.Nexus;
  if (!N) return;

  var RING_C = 100.53; // 2 * PI * 16

  /* ---------- Каталог аудиостикеров ---------- */
  var TRACKS = [
    {
      id: 'ast_dynasty_ru',
      name: 'ДИНАСТИЯ',
      artist: 'VILLIAN, madk1d',
      src: 'audio-stickers/media/covers/dynasty_ru.jpg',
      audio: 'audio-stickers/media/audio/dynasty_ru.mp3',
      accent: '#E0485E'
    },
    {
      id: 'ast_dynasty_miia',
      name: 'Dynasty',
      artist: 'MIIA',
      src: 'audio-stickers/media/covers/dynasty_miia.jpg',
      audio: 'audio-stickers/media/audio/dynasty_miia.m4a',
      accent: '#8B5CF6'
    },
    {
      id: 'ast_sweater_weather',
      name: 'Sweater Weather',
      artist: 'The Neighbourhood',
      src: 'audio-stickers/media/covers/sweater_weather.jpg',
      audio: 'audio-stickers/media/audio/sweater_weather.m4a',
      accent: '#6366F1'
    },
    {
      id: 'ast_take_me_there',
      name: 'Take Me There',
      artist: 'DA TI',
      src: 'audio-stickers/media/covers/take_me_there.jpg',
      audio: 'audio-stickers/media/audio/take_me_there.m4a',
      accent: '#3B82F6'
    },
    {
      id: 'ast_ca_swim',
      name: 'Swim',
      artist: 'Chase Atlantic',
      src: 'audio-stickers/media/covers/ca_swim.jpg',
      audio: 'audio-stickers/media/audio/ca_swim.m4a',
      accent: '#EC4899'
    },
    {
      id: 'ast_ca_friends',
      name: 'Friends',
      artist: 'Chase Atlantic',
      src: 'audio-stickers/media/covers/ca_friends.jpg',
      audio: 'audio-stickers/media/audio/ca_friends.m4a',
      accent: '#A855F7'
    },
    {
      id: 'ast_ca_into_it',
      name: 'Into It',
      artist: 'Chase Atlantic',
      src: 'audio-stickers/media/covers/ca_into_it.jpg',
      audio: 'audio-stickers/media/audio/ca_into_it.m4a',
      accent: '#F43F5E'
    },
    {
      id: 'ast_ca_slow_down',
      name: 'Slow Down',
      artist: 'Chase Atlantic',
      src: 'audio-stickers/media/covers/ca_slow_down.jpg',
      audio: 'audio-stickers/media/audio/ca_slow_down.m4a',
      accent: '#7C3AED'
    },
    {
      id: 'ast_ca_consume',
      name: 'Consume',
      artist: 'Chase Atlantic',
      src: 'audio-stickers/media/covers/ca_consume.jpg',
      audio: 'audio-stickers/media/audio/ca_consume.m4a',
      accent: '#E11D48'
    },
    {
      id: 'ast_ca_heaven_and_back',
      name: 'HEAVEN AND BACK',
      artist: 'Chase Atlantic',
      src: 'audio-stickers/media/covers/ca_heaven_and_back.jpg',
      audio: 'audio-stickers/media/audio/ca_heaven_and_back.m4a',
      accent: '#C026D3'
    },
    {
      id: 'ast_daddy_issues',
      name: 'Daddy Issues',
      artist: 'The Neighbourhood',
      src: 'audio-stickers/media/covers/daddy_issues.jpg',
      audio: 'audio-stickers/media/audio/daddy_issues.m4a',
      accent: '#64748B'
    },
    {
      id: 'ast_i_wanna_be_yours',
      name: 'I Wanna Be Yours',
      artist: 'Arctic Monkeys',
      src: 'audio-stickers/media/covers/i_wanna_be_yours.jpg',
      audio: 'audio-stickers/media/audio/i_wanna_be_yours.m4a',
      accent: '#4F46E5'
    },
    {
      id: 'ast_after_hours',
      name: 'After Hours',
      artist: 'The Weeknd',
      src: 'audio-stickers/media/covers/after_hours.jpg',
      audio: 'audio-stickers/media/audio/after_hours.m4a',
      accent: '#DC2626'
    },
    {
      id: 'ast_apocalypse',
      name: 'Apocalypse',
      artist: 'Cigarettes After Sex',
      src: 'audio-stickers/media/covers/apocalypse.jpg',
      audio: 'audio-stickers/media/audio/apocalypse.m4a',
      accent: '#475569'
    },
    {
      id: 'ast_birds_of_a_feather',
      name: 'BIRDS OF A FEATHER',
      artist: 'Billie Eilish',
      src: 'audio-stickers/media/covers/birds_of_a_feather.jpg',
      audio: 'audio-stickers/media/audio/birds_of_a_feather.m4a',
      accent: '#0EA5E9'
    }
  ];

  var TRACK_BY_ID = {};
  var TRACK_BY_SRC = {};
  TRACKS.forEach(function (t) {
    TRACK_BY_ID[t.id] = t;
    TRACK_BY_SRC[t.src] = t;
  });

  /* ---------- Пользовательские аудиостикеры (localStorage + IndexedDB) ---------- */
  var CUSTOM_META_KEY = 'nexus:customAudioStickers:v1';
  var IDB_NAME = 'nexus-custom-audio-stickers';
  var IDB_STORE = 'clips';
  var idbPromise = null;
  var customTracks = [];
  var memoryBlobs = {};
  var blobUrls = {};

  var MOODS = [
    { id: 'indigo', c1: '#3D48F2', c2: '#8B5CF6', accent: '#6366F1' },
    { id: 'neon',   c1: '#EC4899', c2: '#6366F1', accent: '#EC4899' },
    { id: 'sunset', c1: '#F97316', c2: '#E11D48', accent: '#F43F5E' },
    { id: 'ocean',  c1: '#059669', c2: '#0EA5E9', accent: '#0EA5E9' },
    { id: 'noir',   c1: '#1E293B', c2: '#475569', accent: '#64748B' }
  ];

  function makeDefaultCover(mood) {
    mood = mood || MOODS[0];
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">' +
      '<defs>' +
        '<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="' + mood.c1 + '"/>' +
          '<stop offset="100%" stop-color="' + mood.c2 + '"/>' +
        '</linearGradient>' +
        '<radialGradient id="r" cx="35%" cy="28%" r="72%">' +
          '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>' +
          '<stop offset="100%" stop-color="#000000" stop-opacity="0.26"/>' +
        '</radialGradient>' +
      '</defs>' +
      '<rect width="320" height="320" fill="url(#g)"/>' +
      '<rect width="320" height="320" fill="url(#r)"/>' +
      '<circle cx="160" cy="146" r="78" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="2"/>' +
      '<circle cx="160" cy="146" r="56" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="1.5"/>' +
      '<circle cx="160" cy="146" r="34" fill="#ffffff" fill-opacity="0.14"/>' +
      '<path d="M152 170a13 13 0 1 1-9-12.3V122l38-9v45a13 13 0 1 1-9-12.3v-21.5l-20 4.7V170z" fill="#ffffff" fill-opacity="0.92"/>' +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function registerCustomTrack(t) {
    TRACK_BY_ID[t.id] = t;
    if (t.src && t.src.indexOf('audio-stickers/') === 0) TRACK_BY_SRC[t.src] = t;
  }

  function loadCustomMeta() {
    try {
      var raw = localStorage.getItem(CUSTOM_META_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return;
      customTracks = arr.filter(function (t) { return t && t.id && t.name; });
      customTracks.forEach(registerCustomTrack);
    } catch (e) {
      customTracks = [];
    }
  }

  function saveCustomMeta() {
    try {
      localStorage.setItem(CUSTOM_META_KEY, JSON.stringify(customTracks));
    } catch (e) { /* ignore quota */ }
  }

  function allTracks() {
    return customTracks.concat(TRACKS);
  }

  function openClipDb() {
    if (!window.indexedDB) return Promise.reject(new Error('IndexedDB недоступен'));
    if (idbPromise) return idbPromise;
    idbPromise = new Promise(function (resolve, reject) {
      var req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { idbPromise = null; reject(req.error || new Error('Ошибка IndexedDB')); };
    });
    return idbPromise;
  }

  function putClipBlob(id, blob) {
    memoryBlobs[id] = blob;
    if (blobUrls[id]) {
      try { URL.revokeObjectURL(blobUrls[id]); } catch (e) { /* ignore */ }
      delete blobUrls[id];
    }
    return openClipDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put({ id: id, blob: blob });
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    }).catch(function () {
      return true; // уже сохранено в memoryBlobs на текущую сессию
    });
  }

  function getClipUrl(id) {
    if (blobUrls[id]) return Promise.resolve(blobUrls[id]);
    if (memoryBlobs[id]) {
      blobUrls[id] = URL.createObjectURL(memoryBlobs[id]);
      return Promise.resolve(blobUrls[id]);
    }
    return openClipDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readonly');
        var req = tx.objectStore(IDB_STORE).get(id);
        req.onsuccess = function () {
          if (req.result && req.result.blob) {
            memoryBlobs[id] = req.result.blob;
            blobUrls[id] = URL.createObjectURL(req.result.blob);
            resolve(blobUrls[id]);
          } else {
            reject(new Error('Аудиофайл не найден'));
          }
        };
        req.onerror = function () { reject(req.error || new Error('Ошибка чтения аудио')); };
      });
    });
  }

  function deleteCustomTrack(id) {
    if (activeTrackId === id) stop();
    customTracks = customTracks.filter(function (t) { return t.id !== id; });
    delete TRACK_BY_ID[id];
    delete memoryBlobs[id];
    if (blobUrls[id]) {
      try { URL.revokeObjectURL(blobUrls[id]); } catch (e) { /* ignore */ }
      delete blobUrls[id];
    }
    saveCustomMeta();
    return openClipDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(id);
        tx.oncomplete = tx.onerror = function () { resolve(true); };
      });
    }).catch(function () { return true; });
  }

  loadCustomMeta();

  function esc(s) {
    return N.esc ? N.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtSec(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* ---------- SVG-иконки (встроенные, не трогают js/icons.js) ---------- */
  var ICON_DISC =
    '<svg class="ast-badge__disc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>';

  var ICON_TAB_MUSIC =
    '<svg class="ast-tab-chip__ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.4"/><path d="M12 7a5 5 0 0 1 5 5"/></svg>';

  var ICON_VOLUME =
    '<svg class="ast-vol__svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none"/>' +
    '<path class="ast-vol__wave-1" d="M15.2 8.8a4.5 4.5 0 0 1 0 6.4"/>' +
    '<path class="ast-vol__wave-2" d="M18.4 5.8a8.8 8.8 0 0 1 0 12.4"/>' +
    '</svg>';

  var ICON_PLUS =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 5v14M5 12h14"/></svg>';

  var ICON_X =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M18 6 6 18M6 6l12 12"/></svg>';

  var ICON_PLAY =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6a.6.6 0 0 0 .9.5l10.6-6.8a.6.6 0 0 0 0-1L8.9 4.7a.6.6 0 0 0-.9.5z"/></svg>';

  var ICON_PAUSE =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="3.8" height="14" rx="1"/><rect x="13.7" y="5" width="3.8" height="14" rx="1"/></svg>';

  var ICON_UPLOAD_AUDIO =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';

  /* ---------- Аудиоплеер ---------- */
  var player = null;
  var activeKey = null;
  var activeTrackId = null;
  var activeRange = null; // { start, end } если воспроизводится необрезанный fallback-файл
  var playGen = 0;
  var isPlaying = false;
  var tickTimer = null;
  var lastDialogId = null;
  var chatObserver = null;
  var isHydrating = false;

  function clearTicker() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function syncCards() {
    var cards = document.querySelectorAll('.ast-card[data-ast-key]');
    var rawDur = player && player.duration && isFinite(player.duration) ? player.duration : 0;
    var rawCur = player && isFinite(player.currentTime) ? player.currentTime : 0;
    var start = activeRange ? activeRange.start : 0;
    var end = activeRange ? activeRange.end : rawDur;
    var dur = Math.max(0, end - start);
    var cur = Math.max(0, rawCur - start);
    var ratio = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;

    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var playing = isPlaying && card.dataset.astKey === activeKey;
      var wasPlaying = card.classList.contains('is-playing');
      if (wasPlaying !== playing) {
        card.classList.toggle('is-playing', playing);
      }

      var btn = card.querySelector('.ast-vol');
      if (btn) {
        var pressed = playing ? 'true' : 'false';
        if (btn.getAttribute('aria-pressed') !== pressed) {
          btn.setAttribute('aria-pressed', pressed);
          btn.setAttribute('aria-label', playing ? 'Остановить музыку' : 'Включить музыку');
          btn.title = playing ? 'Остановить' : 'Слушать трек';
        }
      }

      var circle = card.querySelector('.ast-vol__ring circle');
      if (circle) {
        var offset = playing ? String(RING_C * (1 - ratio)) : String(RING_C);
        if (circle.style.strokeDashoffset !== offset) {
          circle.style.strokeDashoffset = offset;
        }
      }

      var fill = card.querySelector('.ast-progress__fill');
      if (fill) {
        var width = playing ? (ratio * 100).toFixed(2) + '%' : '0%';
        if (fill.style.width !== width) {
          fill.style.width = width;
        }
      }

      var timeEl = card.querySelector('.ast-badge__time');
      if (timeEl) {
        var nextTime = playing ? fmtSec(cur) : '';
        if (timeEl.textContent !== nextTime) {
          timeEl.textContent = nextTime;
        }
      }
    }
    if (chatObserver) chatObserver.takeRecords();
  }

  function stop() {
    playGen++;
    clearTicker();
    if (player) {
      player.onended = null;
      player.onerror = null;
      player.onplay = null;
      player.onpause = null;
      try {
        player.pause();
        player.currentTime = 0;
      } catch (e) { /* ignore */ }
      player = null;
    }
    activeKey = null;
    activeTrackId = null;
    activeRange = null;
    isPlaying = false;
    syncCards();
  }

  function startAudioElement(audioUrl, track, gen) {
    if (gen !== playGen) return;
    var audio = new Audio(audioUrl);
    audio.preload = 'auto';
    player = audio;
    activeRange = track.rawTrim ? { start: track.trimStart || 0, end: track.trimEnd || 30 } : null;

    audio.onended = function () {
      if (player === audio) stop();
    };
    audio.onerror = function () {
      if (player !== audio) return;
      stop();
      if (N.toast && N.toast.info) {
        N.toast.info('Не удалось воспроизвести трек', 'info', track.artist + ' — ' + track.name);
      }
    };

    var startPlayback = function () {
      if (player !== audio) return;
      if (activeRange && activeRange.start > 0) {
        try { audio.currentTime = activeRange.start; } catch (e) { /* ignore */ }
      }
      tickTimer = setInterval(function () {
        if (player !== audio) return;
        if (activeRange && audio.currentTime >= activeRange.end) {
          stop();
          return;
        }
        syncCards();
      }, 120);

      var p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          if (player === audio) stop();
        });
      }
    };

    if (activeRange && activeRange.start > 0) {
      audio.addEventListener('loadedmetadata', startPlayback, { once: true });
      audio.load();
    } else {
      startPlayback();
    }
  }

  function togglePlay(key, trackId) {
    var track = TRACK_BY_ID[trackId];
    if (!track) return;

    if (activeKey === key && isPlaying) {
      stop();
      return;
    }

    stop();
    var gen = ++playGen;
    activeKey = key;
    activeTrackId = trackId;
    isPlaying = true;
    syncCards();

    if (track.custom) {
      getClipUrl(track.id).then(function (url) {
        startAudioElement(url, track, gen);
      }).catch(function () {
        if (gen !== playGen) return;
        stop();
        if (N.toast && N.toast.info) {
          N.toast.info('Аудиофайл не найден', 'info', 'Возможно, локальные данные браузера были очищены');
        }
      });
    } else {
      startAudioElement(track.audio, track, gen);
    }
  }

  /* ---------- HTML-шаблон карточки аудиостикера ---------- */
  function cardHtml(track, opts) {
    opts = opts || {};
    var variant = opts.variant === 'chat' ? 'chat' : 'picker';
    var key = opts.key || (variant + ':' + track.id);
    var playing = isPlaying && activeKey === key;
    var rootAttrs = variant === 'picker'
      ? ' role="button" tabindex="0" data-action="ast-send" data-track-id="' + esc(track.id) + '" title="' + esc(track.artist + ' — ' + track.name + ' · клик — отправить') + '"'
      : ' role="group" aria-label="Аудиостикер: ' + esc(track.artist + ' — ' + track.name) + '"';
    var volActionAttr = variant === 'picker'
      ? ' data-action="ast-play" data-track-id="' + esc(track.id) + '"'
      : ' data-ast-vol="1"';

    return (
      '<div class="ast-card ast-card--' + variant + (playing ? ' is-playing' : '') + '"' +
      ' data-ast-key="' + esc(key) + '"' +
      ' data-track-id="' + esc(track.id) + '"' +
      ' style="--ast-accent:' + esc(track.accent || '#3D48F2') + '"' + rootAttrs + '>' +
        '<img class="ast-card__bg" src="' + esc(track.src) + '" alt="' + esc(track.name) + '" loading="lazy" draggable="false">' +
        '<div class="ast-card__scrim" aria-hidden="true"></div>' +
        '<div class="ast-badge" aria-hidden="true">' +
          ICON_DISC +
          '<span class="ast-eq"><i></i><i></i><i></i></span>' +
          '<span class="ast-badge__time"></span>' +
        '</div>' +
        (variant === 'picker' && track.custom
          ? '<button type="button" class="ast-del" data-action="ast-del" data-track-id="' + esc(track.id) + '" aria-label="Удалить аудиостикер" title="Удалить">' + ICON_X + '</button>'
          : '') +
        '<button type="button" class="ast-vol"' + volActionAttr +
          ' aria-pressed="' + (playing ? 'true' : 'false') + '"' +
          ' aria-label="' + (playing ? 'Остановить музыку' : 'Включить музыку') + '"' +
          ' title="' + (playing ? 'Остановить' : 'Слушать трек') + '">' +
          '<svg class="ast-vol__ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16"/></svg>' +
          ICON_VOLUME +
        '</button>' +
        '<div class="ast-vinyl-stage" aria-hidden="true">' +
          '<div class="ast-vinyl">' +
            '<div class="ast-vinyl__grooves"></div>' +
            '<div class="ast-vinyl__sheen"></div>' +
            '<img class="ast-vinyl__label" src="' + esc(track.src) + '" alt="" draggable="false">' +
            '<div class="ast-vinyl__hole"></div>' +
          '</div>' +
          '<div class="ast-tonearm">' +
            '<div class="ast-tonearm__pivot"></div>' +
            '<div class="ast-tonearm__rod"></div>' +
            '<div class="ast-tonearm__head"></div>' +
          '</div>' +
        '</div>' +
        '<div class="ast-info">' +
          '<span class="ast-title">' + esc(track.name) + '</span>' +
          '<span class="ast-artist">' + esc(track.artist) + '</span>' +
        '</div>' +
        '<div class="ast-progress" aria-hidden="true"><div class="ast-progress__fill"></div></div>' +
      '</div>'
    );
  }

  /* ---------- Декодирование, обрезка аудио (WAV) и кадрирование обложки ---------- */
  function parseAudioName(filename) {
    var base = String(filename || 'Мой трек').replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
    var parts = base.split(/\s+[-–—]\s+/);
    if (parts.length >= 2) {
      return { artist: parts[0].trim().slice(0, 48) || 'Мой трек', name: parts.slice(1).join(' - ').trim().slice(0, 60) || base };
    }
    return { artist: 'Мой трек', name: base.slice(0, 60) || 'Мой аудиостикер' };
  }

  function extractPeaks(audioBuffer, count) {
    count = count || 72;
    var ch0 = audioBuffer.getChannelData(0);
    var ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
    var step = Math.max(1, Math.floor(ch0.length / count));
    var peaks = [];
    var maxPeak = 0.001;
    for (var i = 0; i < count; i++) {
      var start = i * step;
      var end = Math.min(ch0.length, start + step);
      var stride = Math.max(1, Math.floor((end - start) / 120));
      var p = 0;
      for (var j = start; j < end; j += stride) {
        var v = Math.abs(ch0[j]);
        if (ch1) v = Math.max(v, Math.abs(ch1[j]));
        if (v > p) p = v;
      }
      peaks.push(p);
      if (p > maxPeak) maxPeak = p;
    }
    return peaks.map(function (p) {
      return Math.max(0.12, Math.min(1, p / maxPeak));
    });
  }

  function synthPeaks(count) {
    var out = [];
    for (var i = 0; i < (count || 72); i++) {
      out.push(0.25 + 0.65 * Math.abs(Math.sin(i * 0.42 + 0.7) * Math.cos(i * 0.19)));
    }
    return out;
  }

  function decodeAudioFile(file) {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx || !file.arrayBuffer) {
      return probeAudioDuration(file).then(function (dur) {
        return { buffer: null, duration: dur, peaks: synthPeaks(72) };
      });
    }
    return file.arrayBuffer().then(function (arr) {
      var ctx = new Ctx();
      return new Promise(function (resolve, reject) {
        var p = ctx.decodeAudioData(arr.slice(0), resolve, reject);
        if (p && typeof p.then === 'function') p.then(resolve, reject);
      }).then(function (audioBuffer) {
        try { ctx.close(); } catch (e) { /* ignore */ }
        return {
          buffer: audioBuffer,
          duration: audioBuffer.duration,
          peaks: extractPeaks(audioBuffer, 72)
        };
      }, function () {
        try { ctx.close(); } catch (e) { /* ignore */ }
        return probeAudioDuration(file).then(function (dur) {
          return { buffer: null, duration: dur, peaks: synthPeaks(72) };
        });
      });
    });
  }

  function probeAudioDuration(file) {
    return new Promise(function (resolve, reject) {
      var u = URL.createObjectURL(file);
      var a = new Audio();
      a.preload = 'metadata';
      a.onloadedmetadata = function () {
        var d = isFinite(a.duration) && a.duration > 0 ? a.duration : 30;
        URL.revokeObjectURL(u);
        resolve(d);
      };
      a.onerror = function () {
        URL.revokeObjectURL(u);
        reject(new Error('Не удалось прочитать аудиофайл'));
      };
      a.src = u;
    });
  }

  /** Вырезает точный фрагмент [startSec, startSec + lenSec] в 16-bit PCM WAV Blob (до 32 кГц моно). */
  function trimBufferToWav(audioBuffer, startSec, lenSec) {
    var srcRate = audioBuffer.sampleRate;
    var dstRate = Math.min(srcRate, 32000);
    var startIdx = Math.max(0, Math.floor(startSec * srcRate));
    var srcLen = Math.min(audioBuffer.length - startIdx, Math.max(1, Math.floor(lenSec * srcRate)));
    var ratio = srcRate / dstRate;
    var dstLen = Math.max(1, Math.floor(srcLen / ratio));
    var numCh = audioBuffer.numberOfChannels;
    var ch0 = audioBuffer.getChannelData(0);
    var ch1 = numCh > 1 ? audioBuffer.getChannelData(1) : null;

    var buf = new ArrayBuffer(44 + dstLen * 2);
    var view = new DataView(buf);
    function writeStr(off, str) {
      for (var i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    }

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dstLen * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, dstRate, true);
    view.setUint32(28, dstRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dstLen * 2, true);

    var fadeIn = Math.min(Math.floor(dstRate * 0.015), Math.floor(dstLen / 4));
    var fadeOut = Math.min(Math.floor(dstRate * 0.04), Math.floor(dstLen / 4));
    var offset = 44;

    for (var i = 0; i < dstLen; i++) {
      var pos = startIdx + i * ratio;
      var i0 = Math.floor(pos);
      var i1 = Math.min(audioBuffer.length - 1, i0 + 1);
      var frac = pos - i0;
      var s = ch0[i0] + (ch0[i1] - ch0[i0]) * frac;
      if (ch1) {
        var s1 = ch1[i0] + (ch1[i1] - ch1[i0]) * frac;
        s = (s + s1) * 0.5;
      }
      if (i < fadeIn) s *= i / fadeIn;
      else if (i > dstLen - fadeOut) s *= (dstLen - i) / fadeOut;
      if (s > 1) s = 1;
      else if (s < -1) s = -1;
      view.setInt16(offset, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
      offset += 2;
    }

    return new Blob([buf], { type: 'audio/wav' });
  }

  function readCoverImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var size = 320;
        var c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        var ctx = c.getContext('2d');
        var side = Math.min(img.naturalWidth, img.naturalHeight);
        var sx = (img.naturalWidth - side) / 2;
        var sy = (img.naturalHeight - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        URL.revokeObjectURL(url);
        try {
          resolve(c.toDataURL('image/jpeg', 0.82));
        } catch (e) {
          reject(e);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Не удалось открыть изображение'));
      };
      img.src = url;
    });
  }

  /* ---------- Модальное окно создания аудиостикера (3 шага) ---------- */
  function openCreator() {
    if (!N.modal || !N.modal.open) return;
    stop();

    var state = {
      step: 'upload', // 'upload' | 'loading' | 'trim' | 'cover'
      file: null,
      fileUrl: null,
      buffer: null,
      duration: 0,
      peaks: [],
      preset: 30,     // 15 | 30 | 60
      start: 0,
      clipLen: 30,
      name: '',
      artist: '',
      moodIdx: 0,
      coverDataUrl: null,
      previewAudio: null,
      previewPlaying: false,
      previewTimer: null,
      saving: false
    };

    var fileAudioInput = document.createElement('input');
    fileAudioInput.type = 'file';
    fileAudioInput.accept = 'audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac,.webm';
    fileAudioInput.hidden = true;

    var fileCoverInput = document.createElement('input');
    fileCoverInput.type = 'file';
    fileCoverInput.accept = 'image/*';
    fileCoverInput.hidden = true;

    document.body.appendChild(fileAudioInput);
    document.body.appendChild(fileCoverInput);

    var mh = null;

    function stopPreview() {
      clearInterval(state.previewTimer);
      state.previewTimer = null;
      if (state.previewAudio) {
        try {
          state.previewAudio.pause();
        } catch (e) { /* ignore */ }
      }
      state.previewPlaying = false;
      syncCreatorPreviewUi();
    }

    function clampTrim() {
      var dur = Math.max(0.5, state.duration || 0.5);
      state.clipLen = Math.min(state.preset, dur);
      var maxStart = Math.max(0, dur - state.clipLen);
      state.start = Math.max(0, Math.min(state.start, maxStart));
    }

    function currentCover() {
      return state.coverDataUrl || makeDefaultCover(MOODS[state.moodIdx]);
    }

    function currentAccent() {
      return MOODS[state.moodIdx].accent;
    }

    function togglePreview() {
      if (!state.fileUrl) return;
      if (state.previewPlaying) {
        stopPreview();
        return;
      }
      stopPreview();
      var audio = state.previewAudio || new Audio(state.fileUrl);
      if (audio.src !== state.fileUrl) audio.src = state.fileUrl;
      state.previewAudio = audio;
      state.previewPlaying = true;

      var begin = function () {
        if (!state.previewPlaying) return;
        try { audio.currentTime = state.start; } catch (e) { /* ignore */ }
        var p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () { stopPreview(); });
        }
        state.previewTimer = setInterval(function () {
          if (!state.previewPlaying || !state.previewAudio) return;
          var end = state.start + state.clipLen;
          if (state.previewAudio.currentTime >= end - 0.04 || state.previewAudio.ended) {
            stopPreview();
            return;
          }
          syncCreatorPreviewUi();
        }, 80);
        syncCreatorPreviewUi();
      };

      if (audio.readyState >= 1) begin();
      else {
        audio.addEventListener('loadedmetadata', begin, { once: true });
        audio.load();
      }
    }

    function syncCreatorPreviewUi() {
      if (!mh || !mh.isOpen()) return;
      var root = mh.el;

      // Шаг 2: кнопка play, playhead и подсветка полосок волны
      var playBtn = root.querySelector('[data-action="ast-cr-play"]');
      if (playBtn) {
        playBtn.innerHTML = state.previewPlaying ? ICON_PAUSE : ICON_PLAY;
        playBtn.setAttribute('aria-label', state.previewPlaying ? 'Пауза' : 'Прослушать фрагмент');
      }

      var cur = state.previewAudio && isFinite(state.previewAudio.currentTime) ? state.previewAudio.currentTime : state.start;
      var head = root.querySelector('.ast-wave__head');
      if (head && state.duration > 0) {
        head.classList.toggle('is-on', state.previewPlaying);
        head.style.left = Math.max(0, Math.min(100, (cur / state.duration) * 100)) + '%';
      }

      // Шаг 3: живая мини-карточка с виниловой анимацией
      var previewCard = root.querySelector('.ast-cover-preview .ast-card');
      if (previewCard) {
        previewCard.classList.toggle('is-playing', state.previewPlaying);
        var rel = Math.max(0, cur - state.start);
        var ratio = state.clipLen > 0 ? Math.max(0, Math.min(1, rel / state.clipLen)) : 0;
        var circle = previewCard.querySelector('.ast-vol__ring circle');
        if (circle) circle.style.strokeDashoffset = state.previewPlaying ? String(RING_C * (1 - ratio)) : String(RING_C);
        var fill = previewCard.querySelector('.ast-progress__fill');
        if (fill) fill.style.width = state.previewPlaying ? (ratio * 100).toFixed(2) + '%' : '0%';
        var timeEl = previewCard.querySelector('.ast-badge__time');
        if (timeEl) timeEl.textContent = state.previewPlaying ? fmtSec(rel) : '';
      }
    }

    function updateTrimGeometry() {
      if (!mh || !mh.isOpen() || state.step !== 'trim') return;
      var root = mh.el;
      var dur = Math.max(0.5, state.duration);
      var leftPct = (state.start / dur) * 100;
      var widthPct = (state.clipLen / dur) * 100;
      var rightPct = Math.max(0, 100 - leftPct - widthPct);

      var win = root.querySelector('.ast-wave__win');
      var maskL = root.querySelector('.ast-wave__mask--l');
      var maskR = root.querySelector('.ast-wave__mask--r');
      if (win) { win.style.left = leftPct + '%'; win.style.width = widthPct + '%'; }
      if (maskL) maskL.style.width = leftPct + '%';
      if (maskR) maskR.style.width = rightPct + '%';

      var bars = root.querySelectorAll('.ast-wave__bars i');
      for (var i = 0; i < bars.length; i++) {
        var t = (i + 0.5) / bars.length * dur;
        bars[i].classList.toggle('is-in', t >= state.start && t <= state.start + state.clipLen);
      }

      var range = root.querySelector('[data-role="ast-start"]');
      var maxStart = Math.max(0, dur - state.clipLen);
      if (range) {
        range.max = String(Math.round(maxStart * 10) / 10);
        range.value = String(Math.round(state.start * 10) / 10);
        range.disabled = maxStart <= 0.05;
      }

      var tStart = root.querySelector('[data-role="ast-t-start"]');
      var tEnd = root.querySelector('[data-role="ast-t-end"]');
      var tLen = root.querySelector('[data-role="ast-t-len"]');
      if (tStart) tStart.textContent = fmtSec(state.start);
      if (tEnd) tEnd.textContent = fmtSec(state.start + state.clipLen);
      if (tLen) tLen.textContent = Math.round(state.clipLen) + ' сек';
    }

    function stepsHtml() {
      var list = [
        { id: 'upload', n: 1, l: 'Аудио' },
        { id: 'trim',   n: 2, l: 'Обрезка' },
        { id: 'cover',  n: 3, l: 'Обложка' }
      ];
      var order = { upload: 0, loading: 0, trim: 1, cover: 2 };
      var curIdx = order[state.step] || 0;
      return '<div class="ast-steps">' + list.map(function (s, idx) {
        var cls = 'ast-step' + (idx === curIdx ? ' is-active' : idx < curIdx ? ' is-done' : '');
        return '<span class="' + cls + '"><span class="ast-step__num">' + s.n + '</span>' + s.l + '</span>';
      }).join('') + '</div>';
    }

    function renderStep() {
      if (!mh || !mh.isOpen()) return;
      var bodyHtml = '<div class="ast-cr">' + stepsHtml();
      var footHtml = '';

      if (state.step === 'upload') {
        bodyHtml +=
          '<div class="ast-drop" data-action="ast-cr-pick-audio" role="button" tabindex="0">' +
            '<span class="ast-drop__ic">' + ICON_UPLOAD_AUDIO + '</span>' +
            '<span class="ast-drop__title">Выберите аудиофайл или перетащите сюда</span>' +
            '<span class="ast-drop__sub">MP3, M4A, WAV, OGG, FLAC · обрезка на 15, 30 или 60 сек</span>' +
          '</div>';
        footHtml = '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>';
      } else if (state.step === 'loading') {
        bodyHtml +=
          '<div class="ast-loading">' +
            '<span class="spinner" aria-hidden="true"></span>' +
            '<span>Анализируем аудиодорожку…</span>' +
          '</div>';
        footHtml = '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>';
      } else if (state.step === 'trim') {
        clampTrim();
        var barsHtml = state.peaks.map(function (p) {
          return '<i style="--h:' + Math.round(p * 100) + '%"></i>';
        }).join('');

        bodyHtml +=
          '<div class="ast-file-bar">' +
            '<div class="ast-file-bar__info">' +
              '<span class="ast-file-bar__name">' + esc(state.file ? state.file.name : state.name) + '</span>' +
              '<span class="ast-file-bar__meta">Длительность трека: ' + fmtSec(state.duration) + '</span>' +
            '</div>' +
            '<button type="button" class="btn btn--soft btn--sm" data-action="ast-cr-pick-audio">Другой файл</button>' +
          '</div>' +
          '<div class="ast-presets">' +
            '<span class="ast-presets__label">Длина фрагмента</span>' +
            '<div class="ast-presets__group">' +
              [15, 30, 60].map(function (sec) {
                return '<button type="button" class="chip" data-action="ast-cr-preset" data-sec="' + sec + '" aria-pressed="' + (state.preset === sec ? 'true' : 'false') + '">' + sec + ' сек</button>';
              }).join('') +
            '</div>' +
          '</div>' +
          '<div class="ast-trim-box">' +
            '<div class="ast-wave" data-role="ast-wave" title="Перетащите выделенный фрагмент или кликните по дорожке">' +
              '<div class="ast-wave__bars">' + barsHtml + '</div>' +
              '<div class="ast-wave__mask ast-wave__mask--l"></div>' +
              '<div class="ast-wave__mask ast-wave__mask--r"></div>' +
              '<div class="ast-wave__win" data-role="ast-win"></div>' +
              '<div class="ast-wave__head"></div>' +
            '</div>' +
            '<div class="ast-trim-ctrl">' +
              '<button type="button" class="ast-trim-play" data-action="ast-cr-play" aria-label="Прослушать фрагмент">' + ICON_PLAY + '</button>' +
              '<div class="ast-trim-range">' +
                '<input type="range" min="0" max="1" step="0.1" value="0" data-role="ast-start" aria-label="Начало фрагмента">' +
                '<div class="ast-trim-times">' +
                  '<span>Начало: <b data-role="ast-t-start">0:00</b></span>' +
                  '<span>Фрагмент: <b data-role="ast-t-len">30 сек</b></span>' +
                  '<span>Конец: <b data-role="ast-t-end">0:30</b></span>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>';

        footHtml =
          '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>' +
          '<button type="button" class="btn btn--primary" data-action="ast-cr-to-cover">Далее — обложка</button>';
      } else if (state.step === 'cover') {
        var fakeTrack = {
          id: 'preview',
          name: state.name.trim() || 'Мой аудиостикер',
          artist: state.artist.trim() || 'Мой трек',
          src: currentCover(),
          accent: currentAccent()
        };
        bodyHtml +=
          '<div class="ast-cover-step">' +
            '<div class="ast-cover-preview">' +
              cardHtml(fakeTrack, { variant: 'chat', key: 'creator:preview' }) +
              '<span class="ast-cover-preview__hint">Нажмите 🔊 чтобы проверить (' + Math.round(state.clipLen) + ' сек)</span>' +
            '</div>' +
            '<div class="ast-cover-form">' +
              '<label class="field"><span>Название трека</span>' +
                '<input class="input input--sm" data-role="ast-name" maxlength="60" value="' + esc(state.name) + '" placeholder="Название песни"></label>' +
              '<label class="field"><span>Исполнитель</span>' +
                '<input class="input input--sm" data-role="ast-artist" maxlength="48" value="' + esc(state.artist) + '" placeholder="Исполнитель (необязательно)"></label>' +
              '<div class="field"><span>Обложка (необязательно)</span>' +
                '<div class="ast-cover-btns">' +
                  '<button type="button" class="btn btn--soft btn--sm" data-action="ast-cr-pick-cover">' + (state.coverDataUrl ? 'Заменить обложку' : 'Выбрать обложку') + '</button>' +
                  (state.coverDataUrl ? '<button type="button" class="btn btn--ghost btn--sm" data-action="ast-cr-clear-cover">Убрать</button>' : '') +
                '</div>' +
              '</div>' +
              '<div class="field"><span>Стиль и акцент</span>' +
                '<div class="ast-moods">' +
                  MOODS.map(function (m, idx) {
                    return '<button type="button" class="ast-mood' + (idx === state.moodIdx ? ' is-on' : '') + '" data-action="ast-cr-mood" data-idx="' + idx + '" style="background:linear-gradient(135deg,' + m.c1 + ',' + m.c2 + ')" aria-label="Стиль ' + (idx + 1) + '"></button>';
                  }).join('') +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>';

        footHtml =
          '<button type="button" class="btn btn--ghost" data-action="ast-cr-back">Назад к обрезке</button>' +
          '<button type="button" class="btn btn--primary" data-action="ast-cr-save"' + (state.saving ? ' disabled' : '') + '>' + (state.saving ? 'Сохраняем…' : 'Сохранить аудиостикер') + '</button>';
      }

      bodyHtml += '</div>';
      mh.setBody(bodyHtml);
      mh.setFoot(footHtml);

      if (state.step === 'upload') bindDropzone();
      if (state.step === 'trim') {
        updateTrimGeometry();
        bindWaveformDrag();
      }
      if (state.step === 'cover') bindPreviewCardClick();
      syncCreatorPreviewUi();
    }

    function bindDropzone() {
      var dz = mh.el.querySelector('.ast-drop');
      if (!dz) return;
      dz.addEventListener('dragover', function (e) { e.preventDefault(); dz.classList.add('is-drag'); });
      dz.addEventListener('dragleave', function () { dz.classList.remove('is-drag'); });
      dz.addEventListener('drop', function (e) {
        e.preventDefault();
        dz.classList.remove('is-drag');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleAudioFile(e.dataTransfer.files[0]);
        }
      });
    }

    function bindWaveformDrag() {
      var wave = mh.el.querySelector('[data-role="ast-wave"]');
      if (!wave) return;

      var dragging = false;
      var dragMode = 'move';
      var downX = 0;
      var downStart = 0;

      function setStartFromClientX(clientX) {
        var r = wave.getBoundingClientRect();
        if (!r.width) return;
        var ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
        var centerSec = ratio * state.duration;
        state.start = centerSec - state.clipLen / 2;
        clampTrim();
        updateTrimGeometry();
      }

      wave.addEventListener('pointerdown', function (e) {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        dragging = true;
        downX = e.clientX;
        downStart = state.start;
        dragMode = e.target.closest('[data-role="ast-win"]') ? 'move' : 'jump';
        if (dragMode === 'jump') {
          setStartFromClientX(e.clientX);
          downStart = state.start;
        }
        if (wave.setPointerCapture) {
          try { wave.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        }
      });

      wave.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var r = wave.getBoundingClientRect();
        if (!r.width) return;
        var dxSec = ((e.clientX - downX) / r.width) * state.duration;
        state.start = downStart + dxSec;
        clampTrim();
        updateTrimGeometry();
      });

      function endDrag() {
        if (!dragging) return;
        dragging = false;
        if (state.previewPlaying) {
          stopPreview();
          togglePreview();
        }
      }

      wave.addEventListener('pointerup', endDrag);
      wave.addEventListener('pointercancel', endDrag);
    }

    function bindPreviewCardClick() {
      var card = mh.el.querySelector('.ast-cover-preview .ast-card');
      if (!card) return;
      card.addEventListener('click', function (e) {
        e.stopPropagation();
        togglePreview();
      });
    }

    function updatePreviewCardMeta() {
      if (!mh || !mh.isOpen() || state.step !== 'cover') return;
      var card = mh.el.querySelector('.ast-cover-preview .ast-card');
      if (!card) return;
      var titleEl = card.querySelector('.ast-title');
      var artistEl = card.querySelector('.ast-artist');
      if (titleEl) titleEl.textContent = state.name.trim() || 'Мой аудиостикер';
      if (artistEl) artistEl.textContent = state.artist.trim() || 'Мой трек';
    }

    function handleAudioFile(file) {
      if (!file) return;
      stopPreview();
      if (state.fileUrl) {
        try { URL.revokeObjectURL(state.fileUrl); } catch (e) { /* ignore */ }
      }
      state.file = file;
      state.fileUrl = URL.createObjectURL(file);
      state.previewAudio = null;
      var parsed = parseAudioName(file.name);
      state.name = parsed.name;
      state.artist = parsed.artist;
      state.start = 0;
      state.step = 'loading';
      renderStep();

      decodeAudioFile(file).then(function (info) {
        if (!mh || !mh.isOpen()) return;
        state.buffer = info.buffer;
        state.duration = Math.max(0.5, info.duration || 30);
        state.peaks = info.peaks;
        state.step = 'trim';
        clampTrim();
        renderStep();
      }).catch(function () {
        if (!mh || !mh.isOpen()) return;
        state.step = 'upload';
        renderStep();
        if (N.toast && N.toast.info) {
          N.toast.info('Не удалось открыть аудиофайл', 'info', 'Выберите файл формата MP3, M4A, WAV или OGG');
        }
      });
    }

    function saveCustomAudioSticker() {
      if (state.saving || !state.file) return;
      stopPreview();
      state.saving = true;
      renderStep();

      var id = 'ast_u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      var clipBlob;
      var rawTrim = false;

      try {
        if (state.buffer) {
          clipBlob = trimBufferToWav(state.buffer, state.start, state.clipLen);
        } else {
          clipBlob = state.file;
          rawTrim = true;
        }
      } catch (e) {
        clipBlob = state.file;
        rawTrim = true;
      }

      var track = {
        id: id,
        name: state.name.trim() || 'Мой аудиостикер',
        artist: state.artist.trim() || 'Мой трек',
        src: currentCover(),
        accent: currentAccent(),
        custom: true,
        rawTrim: rawTrim,
        trimStart: rawTrim ? state.start : 0,
        trimEnd: rawTrim ? state.start + state.clipLen : state.clipLen,
        duration: Math.round(state.clipLen),
        createdAt: new Date().toISOString()
      };

      putClipBlob(id, clipBlob).then(function () {
        customTracks.unshift(track);
        registerCustomTrack(track);
        saveCustomMeta();
        audioTabActive = true;
        if (mh && mh.isOpen()) mh.close();
        if (N.toast && N.toast.info) {
          N.toast.info('Аудиостикер создан', 'sticker', track.artist + ' — ' + track.name + ' (' + track.duration + ' сек)');
        }
      }).catch(function () {
        state.saving = false;
        renderStep();
        if (N.toast && N.toast.info) {
          N.toast.info('Не удалось сохранить аудиостикер', 'info');
        }
      });
    }

    fileAudioInput.addEventListener('change', function () {
      if (fileAudioInput.files && fileAudioInput.files[0]) handleAudioFile(fileAudioInput.files[0]);
      fileAudioInput.value = '';
    });

    fileCoverInput.addEventListener('change', function () {
      var f = fileCoverInput.files && fileCoverInput.files[0];
      fileCoverInput.value = '';
      if (!f) return;
      readCoverImage(f).then(function (dataUrl) {
        state.coverDataUrl = dataUrl;
        renderStep();
      }).catch(function () {
        if (N.toast && N.toast.info) N.toast.info('Не удалось загрузить обложку', 'image');
      });
    });

    mh = N.modal.open({
      title: 'Создать аудиостикер',
      icon: 'wave',
      size: 'md',
      html: '',
      foot: '',
      onAction: function (action, t) {
        if (action === 'ast-cr-pick-audio') fileAudioInput.click();
        else if (action === 'ast-cr-preset') {
          state.preset = Number(t.dataset.sec) || 30;
          clampTrim();
          renderStep();
          if (state.previewPlaying) { stopPreview(); togglePreview(); }
        } else if (action === 'ast-cr-play') {
          togglePreview();
        } else if (action === 'ast-cr-to-cover') {
          stopPreview();
          state.step = 'cover';
          renderStep();
        } else if (action === 'ast-cr-back') {
          stopPreview();
          state.step = 'trim';
          renderStep();
        } else if (action === 'ast-cr-pick-cover') {
          fileCoverInput.click();
        } else if (action === 'ast-cr-clear-cover') {
          state.coverDataUrl = null;
          renderStep();
        } else if (action === 'ast-cr-mood') {
          state.moodIdx = Number(t.dataset.idx) || 0;
          renderStep();
        } else if (action === 'ast-cr-save') {
          saveCustomAudioSticker();
        }
      },
      onInput: function (e) {
        var role = e.target && e.target.dataset && e.target.dataset.role;
        if (role === 'ast-start') {
          state.start = Number(e.target.value) || 0;
          clampTrim();
          updateTrimGeometry();
          if (state.previewPlaying && state.previewAudio) {
            try { state.previewAudio.currentTime = state.start; } catch (err) { /* ignore */ }
          }
        } else if (role === 'ast-name') {
          state.name = e.target.value;
          updatePreviewCardMeta();
        } else if (role === 'ast-artist') {
          state.artist = e.target.value;
          updatePreviewCardMeta();
        }
      },
      onClose: function () {
        stopPreview();
        if (state.fileUrl) {
          try { URL.revokeObjectURL(state.fileUrl); } catch (e) { /* ignore */ }
        }
        if (fileAudioInput.parentNode) fileAudioInput.parentNode.removeChild(fileAudioInput);
        if (fileCoverInput.parentNode) fileCoverInput.parentNode.removeChild(fileCoverInput);
      }
    });

    renderStep();
  }

  /* ---------- Интеграция с пикером стикеров (без правок js/ui/picker.js) ---------- */
  var pickerCtx = null;
  var audioTabActive = false;

  function renderAudioPanel(popEl) {
    var body = popEl.querySelector('.pk-body');
    var subtabs = popEl.querySelector('.pk-subtabs');
    if (!body || !subtabs) return;

    // Обновляем состояние чипов-подвкладок
    var chips = subtabs.querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute('aria-pressed', chips[i].dataset.action === 'ast-stab' ? 'true' : 'false');
    }

    // Удаляем всё ниже .pk-subtabs и рисуем секцию аудиостикеров
    var node = subtabs.nextSibling;
    while (node) {
      var next = node.nextSibling;
      body.removeChild(node);
      node = next;
    }

    var customHtml = customTracks.length
      ? '<div class="ast-picker-head">' +
          '<span class="ast-picker-head__title">Мои аудиостикеры <span class="ast-picker-head__count">' + customTracks.length + '</span></span>' +
          '<span class="ast-picker-head__hint">Звук — справа сверху</span>' +
        '</div>' +
        '<div class="ast-grid">' +
          customTracks.map(function (t) {
            return cardHtml(t, { variant: 'picker', key: 'picker:' + t.id });
          }).join('') +
        '</div>'
      : '';

    var wrap = document.createElement('div');
    wrap.className = 'ast-panel';
    wrap.innerHTML =
      '<div class="ast-picker-tools">' +
        '<button type="button" class="btn btn--primary btn--sm ast-create-btn" data-action="ast-create">' + ICON_PLUS + 'Создать аудиостикер</button>' +
      '</div>' +
      customHtml +
      '<div class="ast-picker-head">' +
        '<span class="ast-picker-head__title">' + (customTracks.length ? 'Подборка' : 'Аудиостикеры') + ' <span class="ast-picker-head__count">' + TRACKS.length + '</span></span>' +
        '<span class="ast-picker-head__hint">' + (customTracks.length ? '' : 'Звук — справа сверху') + '</span>' +
      '</div>' +
      '<div class="ast-grid">' +
        TRACKS.map(function (t) {
          return cardHtml(t, { variant: 'picker', key: 'picker:' + t.id });
        }).join('') +
      '</div>';

    body.appendChild(wrap);
    syncCards();
  }

  function enhancePickerPopover(popEl) {
    if (!popEl) return;
    var subtabs = popEl.querySelector('.pk-subtabs');
    if (!subtabs) return; // сейчас открыта вкладка «Эмодзи»

    if (!subtabs.querySelector('[data-action="ast-stab"]')) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip ast-tab-chip';
      btn.dataset.action = 'ast-stab';
      btn.setAttribute('aria-pressed', audioTabActive ? 'true' : 'false');
      btn.innerHTML = ICON_TAB_MUSIC + 'Аудиостикеры';
      subtabs.appendChild(btn);
    }

    if (audioTabActive) {
      renderAudioPanel(popEl);
      return;
    }

    // Если аудиостикер попал в «Недавние» или «Избранные», красиво подменяем его и там
    var stkNodes = popEl.querySelectorAll('.pk-stk');
    for (var i = 0; i < stkNodes.length; i++) {
      var stkBtn = stkNodes[i].querySelector('.pk-stk__btn');
      var id = stkBtn && stkBtn.dataset.id;
      if (id && TRACK_BY_ID[id]) {
        stkNodes[i].innerHTML = cardHtml(TRACK_BY_ID[id], { variant: 'picker', key: 'picker:' + id });
      }
    }
    syncCards();
  }

  function patchPickerAndPopover() {
    if (N.ui && N.ui.picker && typeof N.ui.picker.open === 'function' && !N.ui.picker._astPatched) {
      var origPickerOpen = N.ui.picker.open;
      N.ui.picker.open = function (anchor, o) {
        pickerCtx = o || null;
        return origPickerOpen.call(N.ui.picker, anchor, o);
      };
      N.ui.picker._astPatched = true;
    }

    if (N.popover && typeof N.popover.open === 'function' && !N.popover._astPatched) {
      var origPopoverOpen = N.popover.open;
      N.popover.open = function (anchor, opts) {
        if (!opts || !opts.className || opts.className.indexOf('pk-pop') === -1) {
          return origPopoverOpen.call(N.popover, anchor, opts);
        }

        var origOnAction = opts.onAction;
        var origOnOpen = opts.onOpen;
        var origOnClose = opts.onClose;
        var wrappedOpts = Object.assign({}, opts, {
          onAction: function (action, t, e, handle) {
            if (action === 'ast-stab') {
              audioTabActive = true;
              renderAudioPanel(handle.el);
              handle.reposition();
              return;
            }
            if (action === 'ast-create') {
              if (e) e.stopPropagation();
              if (activeKey && activeKey.indexOf('picker:') === 0) stop();
              handle.close();
              openCreator();
              return;
            }
            if (action === 'ast-del') {
              if (e) e.stopPropagation();
              var delId = t.dataset.trackId;
              deleteCustomTrack(delId).then(function () {
                if (handle.isOpen()) {
                  renderAudioPanel(handle.el);
                  handle.reposition();
                }
                if (N.toast && N.toast.info) N.toast.info('Аудиостикер удалён', 'trash');
              });
              return;
            }
            if (action === 'ast-play') {
              if (e) e.stopPropagation();
              var tid = t.dataset.trackId;
              togglePlay('picker:' + tid, tid);
              return;
            }
            if (action === 'ast-send') {
              var track = TRACK_BY_ID[t.dataset.trackId];
              if (!track) return;
              if (activeKey && activeKey.indexOf('picker:') === 0) stop();
              handle.close();
              if (N.api && N.api.pushRecentSticker) N.api.pushRecentSticker(track.id);
              if (pickerCtx && pickerCtx.onSticker) {
                pickerCtx.onSticker({ id: track.id, name: track.name, src: track.src });
              }
              return;
            }
            if (action === 'pk-stab' || action === 'pk-tab') {
              audioTabActive = false;
              if (activeKey && activeKey.indexOf('picker:') === 0) stop();
            }
            if (origOnAction) return origOnAction(action, t, e, handle);
          },
          onOpen: function (handle) {
            enhancePickerPopover(handle.el);
            handle.reposition();
            handle.el.addEventListener('keydown', function (ev) {
              if (ev.key !== 'Enter' && ev.key !== ' ') return;
              var card = ev.target.closest('.ast-card--picker');
              if (!card || ev.target.closest('.ast-vol') || ev.target.closest('.ast-del')) return;
              ev.preventDefault();
              card.click();
            });
            if (origOnOpen) origOnOpen(handle);
          },
          onClose: function () {
            if (activeKey && activeKey.indexOf('picker:') === 0) stop();
            if (origOnClose) origOnClose();
          }
        });

        var handle = origPopoverOpen.call(N.popover, anchor, wrappedOpts);
        if (handle && typeof handle.setContent === 'function') {
          var origSetContent = handle.setContent;
          handle.setContent = function (html) {
            origSetContent.call(handle, html);
            enhancePickerPopover(handle.el);
          };
        }
        return handle;
      };
      N.popover._astPatched = true;
    }

    // Чтобы отправленные аудиостикеры корректно резолвились в «Недавних» и «Избранных»
    if (N.api && typeof N.api.getStickers === 'function' && !N.api._astPatched) {
      var origGetStickers = N.api.getStickers;
      N.api.getStickers = function () {
        return origGetStickers.apply(N.api, arguments).then(function (data) {
          if (!data || !N.store || !N.store.state || !N.store.state.stickers) return data;
          var st = N.store.state.stickers;
          var all = {};
          (data.packs || []).forEach(function (p) {
            (p.items || []).forEach(function (i) { all[i.id] = i; });
          });
          (data.mine || []).forEach(function (i) { all[i.id] = i; });
          allTracks().forEach(function (t) { all[t.id] = { id: t.id, name: t.name, src: t.src }; });
          return Object.assign({}, data, {
            favorites: (st.favorites || []).map(function (id) { return all[id]; }).filter(Boolean),
            recent: (st.recent || []).map(function (id) { return all[id]; }).filter(Boolean)
          });
        });
      };
      N.api._astPatched = true;
    }
  }

  /* ---------- Интеграция с лентой чата (без правок js/ui/chatView.js) ---------- */
  function resolveTrackForMessage(msgEl, msgMap) {
    var mid = msgEl.dataset.msgId;
    var msg = mid && msgMap[mid];
    if (msg && msg.type === 'sticker' && msg.attachment) {
      if (msg.attachment.stickerId && TRACK_BY_ID[msg.attachment.stickerId]) {
        return TRACK_BY_ID[msg.attachment.stickerId];
      }
      if (msg.attachment.src && TRACK_BY_SRC[msg.attachment.src]) {
        return TRACK_BY_SRC[msg.attachment.src];
      }
    }
    var img = msgEl.querySelector('img.msg__sticker');
    if (img) {
      var src = img.getAttribute('src') || '';
      if (TRACK_BY_SRC[src]) return TRACK_BY_SRC[src];
    }
    return null;
  }

  function hydrateChatFeed() {
    if (isHydrating) return;
    var chatViewEl = document.getElementById('chatView');
    if (!chatViewEl) return;

    isHydrating = true;
    try {
      var dlg = N.ui && N.ui.chatView && typeof N.ui.chatView.current === 'function'
        ? N.ui.chatView.current()
        : null;
      var curDlgId = dlg ? dlg.id : null;

      if (curDlgId !== lastDialogId) {
        lastDialogId = curDlgId;
        if (activeKey && activeKey.indexOf('msg:') === 0) stop();
      }

      var inner = chatViewEl.querySelector('#feedInner');
      if (!inner) return;

      var imgs = inner.querySelectorAll('img.msg__sticker');
      if (!imgs.length) return;

      var msgMap = {};
      if (dlg && Array.isArray(dlg.messages)) {
        dlg.messages.forEach(function (m) { msgMap[m.id] = m; });
      }

      var changed = false;
      for (var i = 0; i < imgs.length; i++) {
        var img = imgs[i];
        var msgEl = img.closest('.msg[data-msg-id]');
        if (!msgEl) continue;

        var track = resolveTrackForMessage(msgEl, msgMap);
        if (!track) continue;

        var mid = msgEl.dataset.msgId;
        var key = 'msg:' + mid;
        var holder = document.createElement('div');
        holder.innerHTML = cardHtml(track, { variant: 'chat', key: key });
        var cardEl = holder.firstElementChild;
        if (cardEl && img.parentNode) {
          if (isPlaying && activeKey === key && player && isFinite(player.currentTime)) {
            var vinyl = cardEl.querySelector('.ast-vinyl');
            if (vinyl) vinyl.style.animationDelay = '-' + (player.currentTime % 2.9).toFixed(2) + 's';
          }
          img.parentNode.replaceChild(cardEl, img);
          changed = true;
        }
      }

      if (changed) syncCards();
      if (chatObserver) chatObserver.takeRecords();
    } finally {
      isHydrating = false;
    }
  }

  function initChatObserver() {
    var chatViewEl = document.getElementById('chatView');
    if (!chatViewEl || chatViewEl._astObserved) return;
    chatViewEl._astObserved = true;

    // Клик по иконке громкости в правом верхнем углу (или по карточке аудиостикера в чате)
    chatViewEl.addEventListener('click', function (e) {
      var vol = e.target.closest('.ast-card--chat .ast-vol');
      var card = vol ? vol.closest('.ast-card--chat') : e.target.closest('.ast-card--chat');
      if (!card || !chatViewEl.contains(card)) return;
      e.stopPropagation();
      togglePlay(card.dataset.astKey, card.dataset.trackId);
    });

    if (window.MutationObserver) {
      chatObserver = new MutationObserver(function (mutations) {
        if (isHydrating) return;
        for (var i = 0; i < mutations.length; i++) {
          var t = mutations[i].target;
          if (!t || !t.closest || !t.closest('.ast-card')) {
            hydrateChatFeed();
            return;
          }
        }
      });
      chatObserver.observe(chatViewEl, { childList: true, subtree: true });
    }

    hydrateChatFeed();
  }

  function init() {
    patchPickerAndPopover();
    initChatObserver();
  }

  // Публичное API модуля (изолированное имя)
  N.audioStickerModule = {
    tracks: TRACKS,
    allTracks: allTracks,
    openCreator: openCreator,
    togglePlay: togglePlay,
    stop: stop
  };

  patchPickerAndPopover();
  if (document.getElementById('chatView')) {
    initChatObserver();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();
