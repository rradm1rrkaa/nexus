/* Nexus — запись голосовых и видеосообщений-кружков из композера.
   Голос: панель записи поверх поля ввода — таймер, живая волна, расшифровка на лету (если браузер умеет).
   Кружок: окно с круглым превью камеры, лимит 60 с, просмотр перед отправкой.
   Если микрофона/камеры нет (или открыто по file:// без разрешений) — демо-запись, чтобы показать сценарий. */
(function (N) {
  'use strict';
  var MAX_VOICE = 300, MAX_CIRCLE = 60;

  /* ---------- голосовое ---------- */
  /** startVoice(host, { onSend(voicePayload), onClose() }) — host: элемент, поверх которого рисуется панель. */
  function startVoice(host, o) {
    var bar = document.createElement('div');
    bar.className = 'rec-bar';
    bar.innerHTML = '<button type="button" class="icon-btn icon-btn--danger" data-rec="cancel" aria-label="Удалить запись" data-tip="Удалить">' + N.icon('trash', 20) + '</button>' +
      '<span class="rec-bar__dot" aria-hidden="true"></span><span class="rec-bar__time" aria-live="off">0:00</span>' +
      '<div class="rec-bar__wave" aria-hidden="true"></div>' +
      '<span class="rec-bar__text" aria-live="polite"></span>' +
      '<button type="button" class="send-btn rec-bar__send" data-rec="send" aria-label="Отправить голосовое">' + N.icon('send', 18) + '<span class="send-btn__label">Отправить</span></button>';
    host.appendChild(bar);
    var waveEl = N.$('.rec-bar__wave', bar), timeEl = N.$('.rec-bar__time', bar), textEl = N.$('.rec-bar__text', bar);
    var levels = [], session = null, demo = false, t0 = Date.now(), demoTimer = null, closed = false;

    function pushLevel(l) {
      levels.push(l);
      if (levels.length % 3) return; // прореживаем
      var b = document.createElement('i'); b.style.setProperty('--h', Math.max(0.12, l).toFixed(2));
      waveEl.appendChild(b);
      while (waveEl.children.length > 60) waveEl.removeChild(waveEl.firstChild);
    }
    function tick(sec) { timeEl.textContent = N.fmtDuration(sec); if (sec >= MAX_VOICE) send(); }
    function close() {
      if (closed) return; closed = true;
      clearInterval(demoTimer);
      document.removeEventListener('keydown', onKey, true);
      if (bar.parentNode) bar.parentNode.removeChild(bar);
      if (o.onClose) o.onClose();
    }
    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); cancel(); } else if (e.key === 'Enter') { e.preventDefault(); send(); } }
    document.addEventListener('keydown', onKey, true);

    function startDemo(reason) {
      demo = true;
      bar.classList.add('is-demo');
      textEl.textContent = reason;
      demoTimer = setInterval(function () {
        var sec = (Date.now() - t0) / 1000;
        pushLevel(0.25 + Math.abs(Math.sin(sec * 3.1)) * 0.5 + Math.random() * 0.25);
        tick(sec);
      }, 60);
    }

    if (N.media.canRecord()) {
      N.media.start({ onLevel: pushLevel, onTick: tick, onText: function (t) { textEl.textContent = t; } }).then(function (s) {
        if (closed) { s.cancel(); return; }
        session = s; t0 = Date.now();
        if (!N.media.speechSupported()) textEl.textContent = '';
      }).catch(function () { if (!closed) startDemo('Микрофон недоступен — демо-запись'); });
    } else startDemo('Запись недоступна в этом браузере — демо-запись');

    function cancel() {
      if (session) session.cancel();
      close();
    }
    function send() {
      if (closed) return;
      var dur = Math.max(1, Math.round((Date.now() - t0) / 1000));
      if (demo || !session) {
        var wf = compress(levels);
        close();
        o.onSend({ duration: dur, waveform: wf, media: null, transcriptText: null, demo: true });
        return;
      }
      bar.classList.add('is-saving');
      session.stop().then(function (r) {
        if (!r) { close(); return; }
        N.media.put(r.blob).then(function (key) {
          close();
          o.onSend({ duration: r.duration, waveform: r.waveform, media: key, transcriptText: r.transcript || null });
        });
      });
    }
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rec]'); if (!b) return;
      if (b.dataset.rec === 'cancel') cancel(); else send();
    });
    return { cancel: cancel };
  }

  function compress(levels) {
    if (!levels.length) return N.data.wave(3);
    var out = [], step = levels.length / 32;
    for (var i = 0; i < 32; i++) {
      var m = 0;
      for (var j = Math.floor(i * step); j < Math.max(Math.floor(i * step) + 1, Math.floor((i + 1) * step)) && j < levels.length; j++) m = Math.max(m, levels[j]);
      out.push(Math.round(Math.max(0.12, m) * 100) / 100);
    }
    return out;
  }

  /* ---------- кружок ---------- */
  /** startCircle({ onSend(videoNotePayload) }) */
  function startCircle(o) {
    var st = { session: null, t0: 0, timer: null, result: null, url: null, demo: false, text: '' };
    var h = N.modal.open({
      title: 'Видеосообщение', icon: 'circleVideo', size: 'sm',
      html: '<div class="circle-rec"><div class="circle-rec__view"><video class="circle-rec__video" data-role="cv" playsinline muted autoplay></video>' +
        '<svg class="circle-rec__ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48"/></svg>' +
        '<div class="circle-rec__state" data-role="cstate">Включаем камеру…</div></div>' +
        '<div class="circle-rec__time" data-role="ctime">0:00 / 1:00</div><div class="circle-rec__text" data-role="ctext"></div></div>',
      foot: '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>' +
        '<button type="button" class="btn btn--soft" data-action="c-retake" hidden>' + N.icon('refresh', 16) + 'Переснять</button>' +
        '<button type="button" class="btn btn--primary" data-action="c-rec" disabled>' + N.icon('circleVideo', 16) + 'Записать</button>' +
        '<button type="button" class="btn btn--primary" data-action="c-send" hidden>' + N.icon('send', 16) + 'Отправить</button>',
      onAction: function (a, t, e, hh) {
        if (a === 'c-rec') { if (st.session && !st.result) stop(); else record(); }
        if (a === 'c-retake') retake();
        if (a === 'c-send') send();
      },
      onClose: function () { cleanup(); }
    });
    var video = N.$('[data-role="cv"]', h.el), stateEl = N.$('[data-role="cstate"]', h.el), timeEl = N.$('[data-role="ctime"]', h.el), textEl = N.$('[data-role="ctext"]', h.el);
    var ring = N.$('.circle-rec__ring circle', h.el);
    var btnRec = N.$('[data-action="c-rec"]', h.el), btnSend = N.$('[data-action="c-send"]', h.el), btnRetake = N.$('[data-action="c-retake"]', h.el);
    var preview = null;

    function setBtn(rec) {
      btnRec.disabled = false;
      btnRec.innerHTML = rec ? N.icon('stop', 16) + 'Остановить' : N.icon('circleVideo', 16) + 'Записать';
    }
    function cleanup() {
      clearInterval(st.timer);
      if (preview) preview.getTracks().forEach(function (tr) { tr.stop(); });
      if (st.session && !st.result) st.session.cancel();
    }

    // превью камеры до записи
    if (N.media.canRecord()) {
      navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 480 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false }).then(function (s) {
        if (!h.isOpen()) { s.getTracks().forEach(function (tr) { tr.stop(); }); return; }
        preview = s; video.srcObject = s; stateEl.textContent = ''; setBtn(false);
      }).catch(function () { demoMode('Камера недоступна — можно отправить демо-кружок'); });
    } else demoMode('Запись видео недоступна в этом браузере — демо-кружок');

    function demoMode(msg) {
      st.demo = true;
      stateEl.textContent = msg;
      video.poster = N.data.media.CIRCLE_POSTER;
      N.$('.circle-rec__view', h.el).classList.add('is-demo');
      setBtn(false);
    }
    function progress(sec) {
      timeEl.textContent = N.fmtDuration(sec) + ' / 1:00';
      ring.style.strokeDashoffset = String(301.6 * (1 - Math.min(1, sec / MAX_CIRCLE)));
      if (sec >= MAX_CIRCLE) stop();
    }
    function record() {
      st.t0 = Date.now(); setBtn(true);
      N.$('.circle-rec__view', h.el).classList.add('is-rec');
      if (st.demo) { st.timer = setInterval(function () { progress((Date.now() - st.t0) / 1000); }, 100); st.session = { demo: true }; return; }
      if (preview) { preview.getTracks().forEach(function (tr) { tr.stop(); }); preview = null; }
      N.media.start({ video: true, onTick: progress, onText: function (t) { st.text = t; textEl.textContent = t; } }).then(function (s) {
        st.session = s; video.srcObject = s.stream; video.muted = true; video.play().catch(function () {});
      }).catch(function () { demoMode('Камера недоступна — демо-кружок'); record(); });
    }
    function stop() {
      clearInterval(st.timer);
      N.$('.circle-rec__view', h.el).classList.remove('is-rec');
      var dur = Math.max(1, Math.round((Date.now() - st.t0) / 1000));
      btnRec.hidden = true; btnRetake.hidden = false; btnSend.hidden = false;
      if (st.demo || !st.session || st.session.demo) { st.result = { duration: dur, demo: true }; stateEl.textContent = 'Демо-кружок готов'; return; }
      st.session.stop().then(function (r) {
        st.result = r;
        video.srcObject = null; video.muted = false; video.controls = false; video.loop = true;
        st.url = URL.createObjectURL(r.blob); video.src = st.url; video.play().catch(function () {});
      });
    }
    function retake() {
      if (st.url) { URL.revokeObjectURL(st.url); st.url = null; }
      st.result = null; st.session = null; st.text = ''; textEl.textContent = '';
      btnRec.hidden = false; btnRetake.hidden = true; btnSend.hidden = true;
      progress(0);
      video.src = '';
      if (!st.demo) navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 480 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false }).then(function (s) { preview = s; video.srcObject = s; setBtn(false); });
      else setBtn(false);
    }
    function send() {
      var r = st.result; if (!r) return;
      btnSend.disabled = true;
      if (r.demo) { h.close(); o.onSend({ duration: r.duration, media: null, poster: N.data.media.CIRCLE_POSTER, demo: true }); return; }
      // постер — первый кадр
      var c = document.createElement('canvas'); c.width = c.height = 240;
      var poster = null;
      try { var vw = video.videoWidth, vh = video.videoHeight, m = Math.min(vw, vh); c.getContext('2d').drawImage(video, (vw - m) / 2, (vh - m) / 2, m, m, 0, 0, 240, 240); poster = c.toDataURL('image/jpeg', 0.7); } catch (e) { poster = null; }
      N.media.put(r.blob).then(function (key) {
        h.close();
        o.onSend({ duration: r.duration, media: key, poster: poster, transcriptText: r.transcript || st.text || null });
      });
    }
  }

  N.ui.recorder = { startVoice: startVoice, startCircle: startCircle };
})(window.Nexus);
