/* Nexus — композер в духе Telegram: единая кнопка Tools в основном поле ввода (быстрые ответы, таймер, заметка),
   скрепка в поле, эмодзи, и одна круглая кнопка справа, которая меняется по ситуации:
   пусто — микрофон (ПКМ / удержание — меню, 2× ПКМ — сразу кружок), есть текст — «Отправить»
   (ПКМ / удержание — запланировать), режим заметки — «Закрепить». Черновики, ответ с цитатой. */
(function (N) {
  'use strict';
  var slot = null, d = null, ta = null, el = null, fileInput = null;
  var state = { mode: 'text', replyTo: null, attachments: [] };
  var attachmentsByDialog = {}, viaByDialog = {};
  var lpTimer = null, lpFired = false, lastActRmb = 0;
  var curRecMode = 'voice';
  function recMode() { return curRecMode; }
  function setRecMode(m) { curRecMode = m === 'circle' ? 'circle' : 'voice'; updateAction(); }
  var qr = { list: [], filter: '', edit: false, adding: false, editingId: null, slash: false, active: 0, handle: null };
  var draftTimer = null, lastSendAt = 0;
  function saveDraftDebounced(id, text) {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(function () { N.api.saveDraft(id, text); }, 300);
  }

  /* ---------- жизненный цикл ---------- */
  function mount(s, dialog) {
    slot = s; d = dialog;
    curRecMode = 'voice'; lastActRmb = 0;
    state = { mode: 'text', replyTo: null, attachments: attachmentsByDialog[d.id] || (attachmentsByDialog[d.id] = []), via: viaByDialog[d.id] || d.channel };
    render();
  }

  function unmount() { saveDraft(); slot = null; d = null; ta = null; el = null; }

  function saveDraft() { if (d && ta) N.api.saveDraft(d.id, ta.value); }

  function sync(dialog) { d = dialog; if (el) { renderBars(); applyClosed(); } }
  /* Закрытый диалог: писать нельзя — поле ввода и кнопки отключены, вместо них плашка «Диалог закрыт» и «Открыть диалог». */
  function applyClosed() {
    if (!el || !d) return;
    var closed = d.status === 'closed';
    el.classList.toggle('is-closed', closed);
    N.$$('.composer__row button, .composer__row textarea', el).forEach(function (x) { x.disabled = closed; });
    var bar = N.$('.composer__closed', el);
    if (closed && !bar) {
      bar = document.createElement('div');
      bar.className = 'composer__closed';
      bar.setAttribute('role', 'status');
      bar.innerHTML = '<span class="composer__closed-text">' + N.icon('lock', 18) + '<span><b>Диалог закрыт</b><small>Писать в закрытый диалог нельзя. Откройте его, чтобы ответить.</small></span></span>' +
        '<button type="button" class="btn btn--primary btn--sm" data-action="reopen-dialog">' + N.icon('rotateCcw', 16) + 'Открыть диалог</button>';
      N.$('.composer__inner', el).appendChild(bar);
    } else if (!closed && bar) bar.parentNode.removeChild(bar);
  }

  function render() {
    if (!slot || !d) return;
    slot.onclick = onClick;
    slot.innerHTML =
      '<div class="composer" id="composer">' +
      ' <div class="composer__inner">' +
      '  <div class="composer__bars" id="composerBars"></div>' +
      '  <div class="composer__row">' +
      '   <div class="composer__field">' +
      '     <span class="composer__lock" aria-hidden="true">' + N.icon('lock', 18) + '</span>' +
      '     <button type="button" class="icon-btn icon-btn--xs composer__tools-btn" data-action="tools" aria-label="Инструменты" aria-haspopup="menu" aria-expanded="false" data-tip="Инструменты" data-tip-pos="top-start">' + N.icon('wrench', 19) + '</button>' +
      '     <button type="button" class="icon-btn icon-btn--xs composer__attach" data-action="attach" aria-label="Прикрепить файл или фото" data-tip="Файл, фото или видео · Ctrl+V, перетаскивание" data-tip-pos="top-start">' + N.icon('paperclip', 20) + '</button>' +
      '     <button type="button" class="via-btn" data-action="via" aria-haspopup="menu" aria-expanded="false"></button>' +
      '     <label class="sr-only" for="composerInput">Сообщение</label>' +
      '     <textarea id="composerInput" rows="1" placeholder="Сообщение"></textarea>' +
      '     <button type="button" class="icon-btn icon-btn--xs composer__emoji" data-action="picker" aria-label="Эмодзи и стикеры" aria-haspopup="dialog" data-tip="Эмодзи и стикеры" data-tip-pos="top-end">' + N.icon('smile', 20) + '</button>' +
      '   </div>' +
      '   <button type="button" class="act-btn" id="actBtn" data-action="act" data-state="voice">' +
      '     <span class="act-btn__ic" data-ic="voice">' + N.icon('mic', 22) + '</span>' +
      '     <span class="act-btn__ic" data-ic="circle">' + N.icon('circleVideo', 22) + '</span>' +
      '     <span class="act-btn__ic" data-ic="send">' + N.icon('send', 20) + '</span>' +
      '     <span class="act-btn__ic" data-ic="note">' + N.icon('pin', 20) + '</span>' +
      '   </button>' +
      '  </div>' +
      ' </div>' +
      ' <input type="file" id="composerFile" multiple hidden accept="image/*,video/*,.pdf,.doc,.docx">' +
      '</div>';
    el = N.$('#composer', slot);
    ta = N.$('#composerInput', slot);
    if (placeholderRO) { placeholderRO.disconnect(); placeholderRO.observe(ta); }
    fileInput = N.$('#composerFile', slot);
    ta.value = d.draft || '';
    autosize();
    renderBars();
    setMode(state.mode);
    applyClosed();

    ta.addEventListener('input', onInput);
    ta.addEventListener('keydown', onKeydown);
    ta.addEventListener('paste', onPaste);
    fileInput.addEventListener('change', function () { addFiles(fileInput.files); fileInput.value = ''; });

    // На круглой кнопке: по умолчанию всегда микрофон; 1× ПКМ — меню отправки (запланировать / канал ответа); 2× ПКМ — переключить иконку микрофон ↔ видеокружок
    var act = N.$('#actBtn', slot);
    act.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.pointerType === 'mouse') return;
      lpFired = false; clearTimeout(lpTimer);
      lpTimer = setTimeout(function () { if (actState() !== 'note') { lpFired = true; openActMenu(act); } }, 450);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { act.addEventListener(ev, function () { clearTimeout(lpTimer); }); });
    act.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      clearTimeout(lpTimer);
      if (!d || d.status === 'closed') return;
      var st = actState();
      if (st === 'note') return;
      var now = Date.now();
      if (st !== 'send' && now - lastActRmb < 450) {
        lastActRmb = 0;
        N.popover.close();
        setRecMode(st === 'voice' ? 'circle' : 'voice');
        return;
      }
      lastActRmb = now;
      openActMenu(act);
    });
    updateAction();
  }

  /** Состояние круглой кнопки: заметка → закрепить, есть текст/вложение → отправить, иначе голосовое или кружок. */
  function actState() { return state.mode === 'note' ? 'note' : hasContent() ? 'send' : recMode(); }
  var ACT = {
    voice: ['Записать голосовое', 'Голосовое · ПКМ — меню · 2× ПКМ — видеокружок'],
    circle: ['Записать кружок', 'Кружок · ПКМ — меню · 2× ПКМ — микрофон'],
    send: ['Отправить', 'Отправить · ПКМ — запланировать и канал'],
    note: ['Закрепить заметку', 'Закрепить заметку']
  };
  function updateAction() {
    var b = slot && N.$('#actBtn', slot); if (!b) return;
    var st = actState();
    if (b.dataset.state === st && b.hasAttribute('aria-label')) return;
    b.dataset.state = st;
    b.setAttribute('aria-label', ACT[st][0]);
    b.setAttribute('data-tip', ACT[st][1]); b.setAttribute('data-tip-pos', 'top-end');
  }
  function openActMenu(anchor) {
    var st = actState();
    if (st === 'note' || (d && d.status === 'closed')) return;
    N.popover.open(anchor, {
      html: '<div class="menu" role="menu">' + N.ui.mi('schedule', 'clock', 'Запланировать сообщение', { hint: 'Отправится автоматически', chevron: true }) + '</div>',
      placement: 'top-end', role: 'menu', label: 'Варианты отправки',
      onAction: function (action, t, e, h) {
        if (action === 'schedule') { h.setContent(scheduleHtml()); return; }
        var at = pickSchedule(action, t, h);
        if (at) { h.close(); schedule(at.toISOString()); }
      }
    });
  }
  function onAct() {
    if (lpFired) { lpFired = false; return; }
    var st = actState();
    if (st === 'send' || st === 'note') send();
    else if (st === 'voice') recordVoice();
    else recordCircle();
  }

  /* ---------- полоски над полем: таймер, режим заметки, ответ, вложения ---------- */
  function renderBars() {
    var bars = slot && N.$('#composerBars', slot);
    if (!bars || !d) return;
    var html = '';
    if (d.replyTimer) {
      var over = new Date(d.replyTimer.dueAt).getTime() <= Date.now();
      var when = N.dayDiff(Date.now(), d.replyTimer.dueAt) === 0 ? N.fmtTime(d.replyTimer.dueAt) : N.fmtWhen(d.replyTimer.dueAt);
      html += '<div class="composer-bar' + (over ? ' is-overdue' : '') + '">' + N.icon('alarm', 16) +
        '<span class="composer-bar__text">' + (over ? 'Просрочено · ответить нужно было до ' : 'Ответить до ') + N.esc(when) + '</span>' +
        '<button type="button" class="link-btn" data-action="timer-clear">Снять</button></div>';
    }
    if (state.via === 'nexus' && state.mode !== 'note') {
      html += '<div class="composer-bar composer-bar--via">' + N.icon('chat', 16) + '<span class="composer-bar__text">Внутри Nexus · клиент увидит в личном кабинете, в мессенджер не уйдёт</span>' +
        '<button type="button" class="link-btn" data-action="via-reset">В ' + N.esc(N.channels.title(d.channel)) + '</button></div>';
    }
    if (state.mode === 'note') {
      html += '<div class="composer-bar composer-bar--note">' + N.icon('lock', 16) + '<span class="composer-bar__text">Заметка закрепится над лентой · видят только кураторы · Esc — выйти</span>' +
        '<button type="button" class="link-btn" data-action="note-off">Выйти</button></div>';
    }
    if (state.replyTo) {
      html += '<div class="composer-bar composer-bar--reply">' + N.icon('reply', 16) + '<span class="composer-bar__text"><b>' + N.esc(state.replyTo.name) + '</b> ' + N.esc(state.replyTo.text) + '</span>' +
        '<button type="button" class="icon-btn icon-btn--xs" data-action="reply-clear" aria-label="Отменить ответ">' + N.icon('x', 16) + '</button></div>';
    }
    if (state.attachments.length) {
      html += '<div class="attach-strip" aria-label="Вложения">' + state.attachments.map(function (a) {
        var inner = a.kind === 'image' && a.src ? '<img src="' + N.esc(a.src) + '" alt="">'
          : a.kind === 'video' && a.poster ? '<img src="' + N.esc(a.poster) + '" alt=""><span class="attach-item__play" aria-hidden="true">' + N.icon('play', 14) + '</span>'
          : N.icon(a.kind === 'video' ? 'video' : a.kind === 'image' ? 'image' : 'file', 22);
        var label = a.kind === 'video' && a.duration ? N.fmtDuration(a.duration) : a.name;
        return '<div class="attach-item' + (a.kind === 'video' ? ' attach-item--video' : '') + '" data-action="attach-preview" data-id="' + a.id + '" title="Предпросмотр: ' + N.esc(a.name + ' · ' + N.fmtSize(a.size)) + '">' + inner +
          (a.kind !== 'image' ? '<span class="attach-item__name">' + N.esc(label) + '</span>' : '') +
          '<button type="button" class="attach-item__x" data-action="attach-remove" data-id="' + a.id + '" aria-label="Убрать ' + N.esc(a.name) + '">' + N.icon('x', 12) + '</button></div>';
      }).join('') + '</div>';
    }
    bars.innerHTML = html;
    paintVia();
    paintTools();
    var cEl = slot && N.$('.composer', slot); if (cEl) cEl.classList.toggle('has-text', hasContent());
    updateAction();
  }

  function paintTools() {
    if (!slot || !d) return;
    var btn = N.$('[data-action="tools"]', slot);
    if (!btn) return;
    var note = state.mode === 'note';
    var hasT = !!d.replyTimer;
    var over = hasT && new Date(d.replyTimer.dueAt).getTime() <= Date.now();
    btn.classList.toggle('is-active', note || hasT);
    btn.classList.toggle('is-overdue', over);
    btn.setAttribute('data-tip', note ? 'Инструменты · режим заметки' : hasT ? 'Инструменты · таймер до ' + N.fmtWhen(d.replyTimer.dueAt) : 'Инструменты');
  }

  /* ---------- канал ответа: WhatsApp / Telegram / внутри Nexus ---------- */
  function viaOptions() {
    var out = [];
    if (d.kind === 'group') out.push(d.channel);
    else {
      if (d.phone) out.push('whatsapp');
      if (d.telegram || d.channel === 'telegram') out.push('telegram');
      if (out.indexOf(d.channel) === -1) out.unshift(d.channel);
    }
    out.push('nexus');
    return out;
  }
  function paintVia() {
    var b = slot && N.$('.via-btn', slot); if (!b || !d) return;
    b.className = 'via-btn via-btn--' + state.via;
    b.innerHTML = N.icon(N.channels.icon(state.via), 16) + '<span class="via-btn__label">' + (state.via === 'nexus' ? 'Nexus' : N.channels.title(state.via)) + '</span>' + N.icon('chevronDown', 12);
    b.setAttribute('aria-label', 'Канал ответа: ' + N.channels.title(state.via));
    b.hidden = state.mode === 'note';
    fitPlaceholder();
  }
  /** Канал и так виден на кнопке слева: если поле узкое (телефон, широкие боковые колонки), подсказка короткая. */
  function fitPlaceholder() {
    if (!ta || state.mode === 'note') return;
    var full = state.via === 'nexus' ? 'Сообщение внутри Nexus' : 'Сообщение в ' + N.channels.title(state.via);
    var w = ta.clientWidth || window.innerWidth;
    ta.placeholder = window.innerWidth <= 640 || w < 230 ? 'Сообщение' : full;
  }
  if (window.ResizeObserver) var placeholderRO = new ResizeObserver(function () { fitPlaceholder(); });
  function setVia(v) { state.via = v; viaByDialog[d.id] = v; renderBars(); if (ta) ta.focus(); }
  function openVia(anchor) {
    var hints = { whatsapp: d.phone ? N.fmtPhone(d.phone) : 'номер не указан', telegram: d.telegram ? '@' + d.telegram : 'через бота', nexus: 'личный кабинет, без мессенджера' };
    N.popover.open(anchor, {
      html: '<div class="pop-head"><span class="pop-title">Куда отправить ответ</span></div><div class="menu" role="menu">' + viaOptions().map(function (v) {
        return N.ui.mi('pick-via', N.channels.icon(v), N.channels.title(v) + (v === d.channel ? ' · основной' : ''), { hint: d.kind === 'group' && v !== 'nexus' ? 'групповой чат' : hints[v], check: state.via === v, data: { v: v } });
      }).join('') + '</div>',
      placement: 'top-start', role: 'menu', label: 'Канал ответа',
      onAction: function (a, t, e, h) { h.close(); setVia(t.dataset.v); }
    });
  }

  /* ---------- эмодзи, стикеры, голосовые, кружки ---------- */
  function openPicker(anchor) {
    N.ui.picker.open(anchor, {
      onEmoji: function (e) {
        var s0 = ta.selectionStart || ta.value.length, e0 = ta.selectionEnd || s0;
        ta.value = ta.value.slice(0, s0) + e + ta.value.slice(e0);
        ta.setSelectionRange(s0 + e.length, s0 + e.length);
        autosize(); saveDraftDebounced(d.id, ta.value);
      },
      onSticker: function (st) { N.api.sendMessage(d.id, { sticker: st, via: state.via, replyTo: state.replyTo }); state.replyTo = null; renderBars(); }
    });
  }
  function recordVoice() {
    if (!el || el.classList.contains('is-recording')) return;
    N.popover.close();
    el.classList.add('is-recording');
    var dialogId = d.id, via = state.via;
    N.ui.recorder.startVoice(N.$('.composer__row', slot), {
      onSend: function (v) {
        N.api.sendMessage(dialogId, { voice: v, via: via, replyTo: state.replyTo });
        state.replyTo = null; renderBars();
        if (v.demo) N.toast.info('Отправлено демо-голосовое', 'mic', 'Разрешите доступ к микрофону, чтобы записывать по-настоящему');
      },
      onClose: function () { if (el) el.classList.remove('is-recording'); if (ta) ta.focus(); }
    });
  }
  function recordCircle() {
    var dialogId = d.id, via = state.via;
    N.ui.recorder.startCircle({
      onSend: function (v) {
        N.api.sendMessage(dialogId, { videoNote: v, via: via });
        if (v.demo) N.toast.info('Отправлен демо-кружок', 'circleVideo', 'Разрешите доступ к камере, чтобы записывать по-настоящему');
      }
    });
  }

  function setMode(mode) {
    state.mode = mode;
    if (!el) return;
    var note = mode === 'note';
    el.classList.toggle('is-note', note);
    ta.placeholder = note ? 'Заметка для кураторов — клиент не увидит' : 'Сообщение';
    paintVia();
    N.$('label[for="composerInput"]', slot).textContent = note ? 'Заметка к чату' : 'Сообщение';
    N.$$('.composer__attach,.composer__emoji', slot).forEach(function (b) { b.hidden = note; });
    renderBars();
  }

  function autosize() {
    if (!ta) return;
    if (!ta.value) {
      ta.style.height = '';
      ta.style.overflowY = 'hidden';
    } else {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 142) + 'px';
      ta.style.overflowY = ta.scrollHeight > 142 ? 'auto' : 'hidden';
    }
    // на телефоне, как в Telegram: без текста — микрофон, с текстом — кнопка «Отправить»
    var c = slot && N.$('.composer', slot); if (c) c.classList.toggle('has-text', hasContent());
    updateAction();
  }

  /* ---------- ввод ---------- */
  function onInput() {
    if (Date.now() - lastSendAt < 150 && (ta.value === '\n' || ta.value === '\r\n')) {
      ta.value = '';
      autosize();
      return;
    }
    autosize();
    saveDraftDebounced(d.id, ta.value);
    var v = ta.value;
    if (state.mode === 'text' && v.charAt(0) === '/' && v.indexOf('\n') === -1) {
      qr.filter = v.slice(1);
      if (qr.handle && qr.handle.isOpen() && qr.slash) refreshQr(); else openQuickReplies(N.$('.composer__field', slot), true);
    } else if (qr.handle && qr.handle.isOpen() && qr.slash) {
      qr.handle.close();
    }
  }

  function onKeydown(e) {
    var slashOpen = qr.handle && qr.handle.isOpen() && qr.slash;
    if (slashOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      var n = filteredQr().length; if (!n) return;
      qr.active = (qr.active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      refreshQr();
      return;
    }
    if (slashOpen && (e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) {
      var list = filteredQr();
      if (list.length) { e.preventDefault(); insertQr(list[Math.min(qr.active, list.length - 1)].text); return; }
    }
    if ((e.key === 'Enter' || e.keyCode === 13) && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.stopPropagation(); send(); return; }
    if (e.key === 'Escape') {
      if (state.mode === 'note') { e.preventDefault(); setMode('text'); }
      else if (state.replyTo) { e.preventDefault(); state.replyTo = null; renderBars(); }
    }
  }

  function onPaste(e) {
    var files = Array.prototype.filter.call((e.clipboardData && e.clipboardData.files) || [], function (f) { return f.type.indexOf('image/') === 0; });
    if (files.length) { e.preventDefault(); addFiles(files); N.toast.info('Скриншот прикреплён', 'image'); }
  }

  /* ---------- вложения ---------- */
  function readImage(file, att) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      try { att.src = c.toDataURL('image/jpeg', 0.82); } catch (err) { att.src = null; }
      URL.revokeObjectURL(url);
      renderBars();
    };
    img.onerror = function () { URL.revokeObjectURL(url); att.kind = 'file'; renderBars(); };
    img.src = url;
  }

  function readVideo(file, att) {
    var url = URL.createObjectURL(file);
    var v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'metadata';
    var done = false;
    function finish() {
      if (done) return; done = true;
      URL.revokeObjectURL(url);
      renderBars();
    }
    v.onloadedmetadata = function () {
      if (isFinite(v.duration) && v.duration > 0) att.duration = Math.max(1, Math.round(v.duration));
      try { v.currentTime = Math.min(0.5, (v.duration || 1) / 3); } catch (e) { finish(); }
    };
    v.onseeked = function () {
      try {
        var vw = v.videoWidth || 320, vh = v.videoHeight || 180;
        var k = Math.min(1, 640 / Math.max(vw, vh));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(vw * k)); c.height = Math.max(1, Math.round(vh * k));
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        att.poster = c.toDataURL('image/jpeg', 0.78);
      } catch (e) { /* без постера */ }
      finish();
    };
    v.onerror = finish;
    setTimeout(finish, 3000);
    v.src = url;
  }

  function addFiles(fileList) {
    if (!d) return;
    Array.prototype.forEach.call(fileList || [], function (f) {
      var kind = f.type.indexOf('image/') === 0 ? 'image'
        : (f.type.indexOf('video/') === 0 || /\.(mp4|webm|mov|m4v|ogv)$/i.test(f.name || '')) ? 'video' : 'file';
      var att = { id: N.uid('att'), name: f.name || (kind === 'image' ? 'screenshot.png' : kind === 'video' ? 'video.mp4' : 'file'),
        size: f.size, kind: kind, src: null, poster: null, duration: null, mime: f.type || (kind === 'video' ? 'video/mp4' : null), media: null, _file: f };
      state.attachments.push(att);
      if (kind === 'image') readImage(f, att);
      else {
        if (kind === 'video') readVideo(f, att);
        att._ready = N.media.put(f).then(function (key) { att.media = key; }, function () { /* без IndexedDB файл уйдёт только как запись */ });
      }
    });
    renderBars();
    if (ta) ta.focus();
  }

  function snapshotAttachments() {
    var pending = state.attachments.map(function (a) { return a._ready; }).filter(Boolean);
    var copy = function () {
      return state.attachments.map(function (a) {
        var o = Object.assign({}, a); delete o._ready; delete o._file; return N.clone(o);
      });
    };
    return pending.length ? Promise.all(pending).then(copy) : Promise.resolve(copy());
  }

  /* ---------- отправка ---------- */
  function hasContent() { return !!(ta && (ta.value.trim() || state.attachments.length)); }

  function clearAfterSend() {
    clearTimeout(draftTimer);
    lastSendAt = Date.now();
    ta.value = ''; autosize();
    state.attachments.length = 0;
    state.replyTo = null;
    renderBars();
    ta.focus({ preventScroll: true });
  }

  function send() {
    if (!ta || !d || d.status === 'closed') return;
    if (state.mode === 'note') {
      if (!ta.value.trim()) { ta.focus({ preventScroll: true }); return; }
      var text = ta.value;
      clearTimeout(draftTimer);
      lastSendAt = Date.now();
      N.api.addNote(d.id, text).then(function () { N.toast.info('Заметка закреплена', 'pin'); });
      ta.value = ''; autosize(); N.api.saveDraft(d.id, '');
      setMode('text'); ta.focus({ preventScroll: true });
      return;
    }
    if (!hasContent()) { ta.focus({ preventScroll: true }); return; }
    var dialogId = d.id, txt = ta.value, replyTo = state.replyTo, via = state.via;
    var hasPending = state.attachments.some(function (a) { return !!a._ready; });
    if (!hasPending) {
      var atts = state.attachments.map(function (a) { var o = Object.assign({}, a); delete o._ready; delete o._file; return N.clone(o); });
      clearAfterSend();
      N.api.sendMessage(dialogId, { text: txt, attachments: atts, replyTo: replyTo, via: via });
      return;
    }
    snapshotAttachments().then(function (atts) {
      clearAfterSend();
      N.api.sendMessage(dialogId, { text: txt, attachments: atts, replyTo: replyTo, via: via });
    });
  }

  function schedule(at) {
    if (!hasContent()) { N.toast.info('Сначала напишите сообщение', 'info'); if (ta) ta.focus(); return; }
    var dialogId = d.id, txt = ta.value, replyTo = state.replyTo, via = state.via;
    snapshotAttachments().then(function (atts) {
      clearAfterSend();
      N.api.scheduleMessage(dialogId, { text: txt, attachments: atts, replyTo: replyTo, via: via }, at).then(function () {
        N.toast.show({ icon: 'clock', title: 'Сообщение запланировано', text: 'Будет отправлено ' + N.fmtWhen(at) });
      });
    });
  }

  /* ---------- поповер Tools ---------- */
  function openTools(anchor) {
    var note = state.mode === 'note';
    var html = '<div class="menu menu--tools" role="menu">' +
      N.ui.mi('quick', 'zap', 'Быстрые ответы', { hint: 'Шаблоны · или / в начале поля', chevron: true }) +
      N.ui.mi('timer', 'alarm', 'Таймер ответа', { hint: d.replyTimer ? 'Сейчас: ответить до ' + N.fmtWhen(d.replyTimer.dueAt) : 'Напомнить ответить позже', chevron: true }) +
      N.ui.mi('note', 'pin', note ? 'Выйти из режима заметки' : 'Заметка к чату', { hint: 'Закрепится над лентой · клиент не увидит', check: note }) +
      '</div>';
    N.popover.open(anchor, {
      html: html, role: 'menu', placement: 'top-start', label: 'Инструменты',
      onAction: function (action, t, e, h) {
        h.close();
        if (action === 'quick') openQuickReplies(anchor, false);
        else if (action === 'timer') openTimer(anchor);
        else if (action === 'note') { setMode(note ? 'text' : 'note'); ta.focus(); }
      }
    });
  }

  /* ---------- быстрые ответы ---------- */
  function filteredQr() {
    var f = qr.filter.trim().toLowerCase();
    return qr.list.filter(function (x) { return !f || x.text.toLowerCase().indexOf(f) !== -1; });
  }

  function editorHtml(id, text) {
    return '<div class="qr__editor"><textarea class="input" data-role="qr-text" rows="3" placeholder="Текст шаблона">' + N.esc(text || '') + '</textarea>' +
      '<div class="qr__editor-actions"><button type="button" class="btn btn--ghost btn--sm" data-action="qr-cancel">Отмена</button>' +
      '<button type="button" class="btn btn--primary btn--sm" data-action="qr-save" data-id="' + (id || '') + '">Сохранить</button></div></div>';
  }

  function qrListHtml() {
    var list = filteredQr();
    if (!list.length) return '<div class="qr__empty">' + (qr.filter ? 'Нет шаблонов по запросу «' + N.esc(qr.filter) + '»' : 'Шаблонов пока нет') + '</div>';
    return list.map(function (x, i) {
      if (qr.editingId === x.id) return editorHtml(x.id, x.text);
      if (qr.edit) {
        return '<div class="qr__item qr__item--edit"><span class="qr__text">' + N.esc(x.text) + '</span>' +
          '<button type="button" class="icon-btn icon-btn--xs" data-action="qr-edit-item" data-id="' + x.id + '" aria-label="Изменить шаблон">' + N.icon('edit', 16) + '</button>' +
          '<button type="button" class="icon-btn icon-btn--xs icon-btn--danger" data-action="qr-del" data-id="' + x.id + '" aria-label="Удалить шаблон">' + N.icon('trash', 16) + '</button></div>';
      }
      return '<button type="button" class="qr__item' + (qr.slash && i === qr.active ? ' is-active' : '') + '" role="option" aria-selected="' + (qr.slash && i === qr.active) + '" data-action="qr-insert" data-id="' + x.id + '">' +
        N.highlight(x.text, qr.filter) + '</button>';
    }).join('');
  }

  function qrHtml() {
    return '<div class="qr">' +
      '<div class="pop-head"><span class="pop-title">' + N.icon('zap', 16) + 'Быстрые ответы · ' + N.esc(N.app.dirTitle(d.direction)) + '</span>' +
      '<button type="button" class="link-btn" data-action="qr-edit-toggle">' + (qr.edit ? 'Готово' : 'Изменить') + '</button></div>' +
      (qr.slash ? '' : '<div class="pop-search">' + N.icon('search', 16) + '<input type="text" class="pop-search__input" data-role="qr-search" placeholder="Поиск по шаблонам" aria-label="Поиск по шаблонам" value="' + N.esc(qr.filter) + '"></div>') +
      '<div class="qr__list" role="listbox" aria-label="Шаблоны">' + qrListHtml() + '</div>' +
      '<div class="qr__foot">' + (qr.adding ? editorHtml('', '') : '<button type="button" class="menu-item" data-action="qr-add">' + N.icon('plus', 18) + '<span class="menu-item__body"><span class="menu-item__label">Добавить свой</span></span></button>') + '</div>' +
      '</div>';
  }

  function refreshQr() {
    if (!qr.handle || !qr.handle.isOpen()) return;
    var list = N.$('.qr__list', qr.handle.el);
    if (list) { list.innerHTML = qrListHtml(); qr.handle.reposition(); }
    var a = N.$('.qr__item.is-active', qr.handle.el); if (a) a.scrollIntoView({ block: 'nearest' });
  }

  function loadQr() {
    return N.api.listQuickReplies(d.direction).then(function (list) { qr.list = list; });
  }

  function openQuickReplies(anchor, slash) {
    qr.slash = slash; qr.edit = false; qr.adding = false; qr.editingId = null; qr.active = 0;
    if (!slash) qr.filter = '';
    loadQr().then(function () {
      qr.handle = N.popover.open(anchor, {
        html: qrHtml(), placement: 'top-start', className: 'qr-pop', label: 'Быстрые ответы', restoreFocus: false,
        focus: slash ? null : '[data-role="qr-search"]',
        onAction: onQrAction,
        onInput: function (e) {
          if (e.target.dataset.role === 'qr-search') { qr.filter = e.target.value; refreshQr(); }
        },
        onKeydown: function (e) {
          if (e.key === 'Enter' && !e.shiftKey && e.target.dataset && e.target.dataset.role === 'qr-text') {
            e.preventDefault();
            var btn = e.target.closest('.qr__editor').querySelector('[data-action="qr-save"]');
            if (btn) btn.click();
          }
        },
        onClose: function () { qr.handle = null; }
      });
    });
  }

  function insertQr(text) {
    if (qr.handle) qr.handle.close();
    if (qr.slash || !ta.value.trim()) ta.value = text;
    else ta.value = ta.value.replace(/\s+$/, '') + ' ' + text;
    autosize();
    saveDraftDebounced(d.id, ta.value);
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }

  function onQrAction(action, t, e, h) {
    var id = t.dataset.id;
    if (action === 'qr-insert') {
      var it = qr.list.find(function (x) { return x.id === id; }); if (it) insertQr(it.text);
      return;
    }
    if (action === 'qr-edit-toggle') { qr.edit = !qr.edit; qr.editingId = null; qr.adding = false; h.setContent(qrHtml()); return; }
    if (action === 'qr-add') { qr.adding = true; qr.editingId = null; h.setContent(qrHtml()); focusEditor(h); return; }
    if (action === 'qr-edit-item') { qr.editingId = id; qr.adding = false; h.setContent(qrHtml()); focusEditor(h); return; }
    if (action === 'qr-cancel') { qr.adding = false; qr.editingId = null; h.setContent(qrHtml()); return; }
    if (action === 'qr-del') {
      N.api.removeQuickReply(d.direction, id).then(loadQr).then(function () { h.setContent(qrHtml()); N.toast.info('Шаблон удалён', 'trash'); });
      return;
    }
    if (action === 'qr-save') {
      var area = t.closest('.qr__editor').querySelector('textarea');
      var text = area.value.trim();
      if (!text) { area.focus(); area.classList.add('is-invalid'); return; }
      var p = id ? N.api.updateQuickReply(d.direction, id, text) : N.api.addQuickReply(d.direction, text);
      p.then(loadQr).then(function () {
        N.toast.info(id ? 'Шаблон обновлён' : 'Шаблон добавлен', 'zap');
        qr.adding = false; qr.editingId = null;
        h.setContent(qrHtml());
      });
    }
  }

  function focusEditor(h) {
    var area = N.$('[data-role="qr-text"]', h.el);
    if (area) { area.focus(); area.setSelectionRange(area.value.length, area.value.length); }
  }

  /* ---------- таймер ответа ---------- */
  function openTimer(anchor) {
    var tomorrow10 = new Date(); tomorrow10.setDate(tomorrow10.getDate() + 1); tomorrow10.setHours(10, 0, 0, 0);
    var presets = [
      { l: 'Через 10 секунд', hint: 'для демонстрации', ms: 10000 },
      { l: 'Через 15 минут', ms: 15 * 60000 },
      { l: 'Через 30 минут', ms: 30 * 60000 },
      { l: 'Через 1 час', ms: 60 * 60000 },
      { l: 'Через 3 часа', ms: 180 * 60000 },
      { l: 'Завтра в 10:00', at: tomorrow10 }
    ];
    var html = '<div class="pop-head"><span class="pop-title">' + N.icon('alarm', 16) + 'Напомнить ответить</span></div><div class="menu" role="menu">' +
      presets.map(function (p) {
        return N.ui.mi('timer-set', null, p.l, { hint: p.hint, data: p.at ? { at: p.at.toISOString() } : { ms: p.ms } });
      }).join('') + '</div>' +
      '<div class="pop-custom"><label class="pop-custom__label" for="timerDt">Своё время</label><div class="pop-custom__row">' +
      '<input type="datetime-local" id="timerDt" class="input input--sm" data-role="timer-dt" min="' + N.toLocalInput(Date.now()) + '" value="' + N.toLocalInput(Date.now() + 3600000) + '">' +
      '<button type="button" class="btn btn--primary btn--sm" data-action="timer-custom">Поставить</button></div></div>' +
      (d.replyTimer ? '<div class="menu-sep"></div>' + N.ui.mi('timer-clear', 'x', 'Снять таймер', { danger: true }) : '');
    N.popover.open(anchor, {
      html: html, placement: 'top-start', className: 'timer-pop', label: 'Таймер ответа',
      onAction: function (action, t, e, h) {
        var at = null;
        if (action === 'timer-set') at = t.dataset.at ? new Date(t.dataset.at) : new Date(Date.now() + Number(t.dataset.ms));
        else if (action === 'timer-custom') {
          var v = N.$('[data-role="timer-dt"]', h.el).value;
          at = v ? new Date(v) : null;
          if (!at || at.getTime() <= Date.now()) { N.$('[data-role="timer-dt"]', h.el).classList.add('is-invalid'); return; }
        } else if (action === 'timer-clear') {
          h.close(); N.api.setTimer(d.id, null).then(function () { N.toast.info('Таймер снят', 'alarm'); }); return;
        }
        if (!at) return;
        h.close();
        N.api.setTimer(d.id, at).then(function () { N.toast.show({ icon: 'alarm', title: 'Таймер поставлен', text: 'Напомню ответить ' + N.fmtWhen(at.toISOString()) }); });
      }
    });
  }

  /* ---------- меню отправки и планировщик ---------- */
  function scheduleOptions() {
    var now = new Date(), out = [];
    var t18 = new Date(); t18.setHours(18, 0, 0, 0);
    if (t18 > now) out.push({ l: 'Сегодня в 18:00', at: t18 });
    var tm = new Date(); tm.setDate(tm.getDate() + 1); tm.setHours(9, 0, 0, 0);
    out.push({ l: 'Завтра в 09:00', at: tm });
    var mon = new Date(); mon.setHours(9, 0, 0, 0);
    do { mon.setDate(mon.getDate() + 1); } while (mon.getDay() !== 1);
    if (mon.getTime() !== tm.getTime()) out.push({ l: 'Понедельник, 09:00', hint: N.fmtDateSep(mon.toISOString()), at: mon });
    out.push({ l: 'Через 15 секунд', hint: 'для демонстрации', at: new Date(Date.now() + 15000), demo: true });
    return out;
  }

  function scheduleHtml(title) {
    return '<div class="pop-head"><span class="pop-title">' + N.icon('clock', 16) + N.esc(title || 'Запланировать отправку') + '</span></div><div class="menu" role="menu">' +
      scheduleOptions().map(function (o) {
        return N.ui.mi('sched-pick', o.demo ? 'sparkles' : 'calendar', o.l, { hint: o.hint, data: o.demo ? { ms: 15000 } : { at: o.at.toISOString() } });
      }).join('') + '</div>' +
      '<div class="pop-custom"><label class="pop-custom__label" for="schedDt">Выбрать дату и время</label><div class="pop-custom__row">' +
      '<input type="datetime-local" id="schedDt" class="input input--sm" data-role="sched-dt" min="' + N.toLocalInput(Date.now()) + '" value="' + N.toLocalInput(Date.now() + 3600000) + '">' +
      '<button type="button" class="btn btn--primary btn--sm" data-action="sched-custom">Готово</button></div></div>';
  }

  function pickSchedule(action, t, h) {
    if (action === 'sched-pick') return t.dataset.ms ? new Date(Date.now() + Number(t.dataset.ms)) : new Date(t.dataset.at);
    if (action === 'sched-custom') {
      var inp = N.$('[data-role="sched-dt"]', h.el), v = inp.value, at = v ? new Date(v) : null;
      if (!at || at.getTime() <= Date.now() + 5000) { inp.classList.add('is-invalid'); return null; }
      return at;
    }
    return null;
  }

  /** Используется лентой: «Изменить» у запланированного сообщения. */
  function openSchedulePicker(anchor, cb) {
    N.popover.open(anchor, {
      html: scheduleHtml('Перенести отправку'), placement: 'top-end', label: 'Перенести отправку',
      onAction: function (action, t, e, h) {
        var at = pickSchedule(action, t, h);
        if (at) { h.close(); cb(at.toISOString()); }
      }
    });
  }

  /* ---------- клики ---------- */
  function onClick(e) {
    var a = e.target.closest('[data-action]');
    if (!a || !slot || !slot.contains(a)) return;
    switch (a.dataset.action) {
      case 'reopen-dialog':
        N.api.reopenDialog(d.id).then(function () { N.toast.info('Диалог снова открыт', 'rotateCcw'); var t = N.$('#composerInput'); if (t) t.focus(); });
        break;
      case 'act': onAct(); break;
      case 'attach': fileInput.click(); break;
      case 'tools': openTools(a); break;
      case 'via': openVia(a); break;
      case 'via-reset': setVia(d.channel); break;
      case 'picker': openPicker(a); break;
      case 'timer-clear': N.api.setTimer(d.id, null).then(function () { N.toast.info('Таймер снят', 'alarm'); }); break;
      case 'note-off': setMode('text'); ta.focus(); break;
      case 'reply-clear': state.replyTo = null; renderBars(); ta.focus(); break;
      case 'attach-preview':
        var ap = state.attachments.find(function (x) { return x.id === a.dataset.id; });
        if (ap && N.ui.previewFile) N.ui.previewFile(ap);
        break;
      case 'attach-remove':
        var i = state.attachments.findIndex(function (x) { return x.id === a.dataset.id; });
        if (i !== -1) state.attachments.splice(i, 1);
        renderBars(); break;
    }
  }

  N.ui.composer = {
    mount: mount, unmount: unmount, sync: sync, saveDraft: saveDraft, addFiles: addFiles,
    openSchedulePicker: openSchedulePicker,
    focus: function () { if (ta) ta.focus({ preventScroll: true }); },
    /** Вставить готовый текст (поздравление и т. п.) — пользователь сам решает, отправлять ли. */
    insertText: function (text) {
      if (!ta || !d) return;
      ta.value = ta.value.trim() ? ta.value.replace(/\s+$/, '') + ' ' + text : text;
      autosize(); saveDraftDebounced(d.id, ta.value);
      ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
    },
    setReply: function (r) { state.replyTo = r; renderBars(); if (ta) ta.focus(); }
  };
})(window.Nexus);
