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

  /* ---------- Аудиоплеер ---------- */
  var player = null;
  var activeKey = null;
  var activeTrackId = null;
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
    var dur = player && player.duration && isFinite(player.duration) ? player.duration : 0;
    var cur = player && isFinite(player.currentTime) ? player.currentTime : 0;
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
    isPlaying = false;
    syncCards();
  }

  function togglePlay(key, trackId) {
    var track = TRACK_BY_ID[trackId];
    if (!track) return;

    if (activeKey === key && isPlaying) {
      stop();
      return;
    }

    stop();

    var audio = new Audio(track.audio);
    audio.preload = 'auto';
    player = audio;
    activeKey = key;
    activeTrackId = trackId;
    isPlaying = true;
    syncCards();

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

    tickTimer = setInterval(function () {
      if (player !== audio) return;
      syncCards();
    }, 120);

    var p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(function () {
        if (player === audio) stop();
      });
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

    var wrap = document.createElement('div');
    wrap.className = 'ast-panel';
    wrap.innerHTML =
      '<div class="ast-picker-head">' +
        '<span class="ast-picker-head__title">Аудиостикеры <span class="ast-picker-head__count">' + TRACKS.length + '</span></span>' +
        '<span class="ast-picker-head__hint">Звук — справа сверху</span>' +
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
              if (!card || ev.target.closest('.ast-vol')) return;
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
          TRACKS.forEach(function (t) { all[t.id] = { id: t.id, name: t.name, src: t.src }; });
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
