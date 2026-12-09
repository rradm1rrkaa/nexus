/* Nexus — медиа: хранилище записей (IndexedDB), запись голоса и видео (MediaRecorder),
   распознавание речи в браузере (Web Speech API) для транскрипции.
   Записи не кладём в localStorage (квота ~5 МБ): там хранится только ключ вида "idb:<id>".
   TODO backend: POST /api/media (multipart) → { url }; тогда ключ заменяется на URL файла. */
(function (N) {
  'use strict';
  var DB = 'nexus-media', STORE = 'blobs', dbp = null, urls = {}, blobs = {};

  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('no idb')); return; }
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    });
    return dbp;
  }

  /** Сохранить Blob, вернуть ключ "idb:<id>" (или null, если IndexedDB недоступна). */
  function put(blob) {
    var id = N.uid('med'), key = 'idb:' + id;
    blobs[key] = blob;
    urls[key] = URL.createObjectURL(blob);
    return db().then(function (d) {
      return new Promise(function (resolve) {
        var tx = d.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(blob, id);
        tx.oncomplete = function () { resolve(key); };
        tx.onerror = function () { resolve(key); };
      });
    }).catch(function () { return key; });
  }

  /** URL для <audio>/<video> по ключу. */
  function url(key) {
    if (!key) return Promise.resolve(null);
    if (urls[key]) return Promise.resolve(urls[key]);
    if (key.indexOf('idb:') !== 0) return Promise.resolve(key);
    return db().then(function (d) {
      return new Promise(function (resolve) {
        var g = d.transaction(STORE).objectStore(STORE).get(key.slice(4));
        g.onsuccess = function () { if (g.result) { urls[key] = URL.createObjectURL(g.result); resolve(urls[key]); } else resolve(null); };
        g.onerror = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  /** Получить исходный Blob по ключу (для предпросмотра текстовых файлов и скачивания). */
  function getBlob(key) {
    if (!key) return Promise.resolve(null);
    if (blobs[key]) return Promise.resolve(blobs[key]);
    if (key.indexOf('idb:') !== 0) return Promise.resolve(null);
    return db().then(function (d) {
      return new Promise(function (resolve) {
        var g = d.transaction(STORE).objectStore(STORE).get(key.slice(4));
        g.onsuccess = function () { if (g.result) { blobs[key] = g.result; resolve(g.result); } else resolve(null); };
        g.onerror = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  /** Подставить src всем [data-media] внутри root (после перерисовки ленты). */
  function hydrate(root) {
    N.$$('[data-media]', root).forEach(function (el) {
      var key = el.getAttribute('data-media');
      if (el.dataset.hydrated === key) return;
      url(key).then(function (u) { if (u) { el.src = u; el.dataset.hydrated = key; } else el.classList.add('is-missing'); });
    });
  }

  /* ---------- распознавание речи (Chrome/Edge/Safari) ---------- */
  function speechSupported() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
  /** Запускает распознавание параллельно с записью. onText(текущий текст). Возвращает { stop() → итоговый текст }. */
  function listen(onText) {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    var rec, finalText = '', interim = '', stopped = false;
    try {
      rec = new SR();
      rec.lang = 'ru-RU'; rec.continuous = true; rec.interimResults = true;
      rec.onresult = function (e) {
        interim = '';
        for (var i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) finalText += e.results[i][0].transcript + ' ';
          else interim += e.results[i][0].transcript;
        }
        if (onText) onText((finalText + interim).trim());
      };
      rec.onerror = function () { /* нет доступа / нет сети — просто без расшифровки */ };
      rec.onend = function () { if (!stopped) { try { rec.start(); } catch (e) { /* ignore */ } } };
      rec.start();
    } catch (e) { return null; }
    return { stop: function () { stopped = true; try { rec.stop(); } catch (e) { /* ignore */ } return (finalText + interim).trim(); } };
  }

  /* ---------- запись ---------- */
  function canRecord() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }

  function pickMime(kind) {
    var list = kind === 'video' ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    for (var i = 0; i < list.length; i++) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(list[i])) return list[i];
    return '';
  }

  /**
   * start({ video:false|true, onLevel(0..1), onTick(sec), onText(str), maxSec })
   * → Promise<{ stream, stop() → Promise<{ blob, duration, waveform, transcript }>, cancel() }>
   */
  function start(o) {
    o = o || {};
    var constraints = o.video ? { audio: true, video: { width: { ideal: 480 }, height: { ideal: 480 }, facingMode: 'user' } } : { audio: true };
    return navigator.mediaDevices.getUserMedia(constraints).then(function (stream) {
      var mime = pickMime(o.video ? 'video' : 'audio');
      var rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000, videoBitsPerSecond: 350000 } : undefined);
      var chunks = [], t0 = Date.now(), levels = [], raf = null, tick = null, sr = null, liveText = '';
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.start(250);

      // уровень громкости → волна
      var ac = null, an = null, buf = null;
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        an = ac.createAnalyser(); an.fftSize = 512;
        ac.createMediaStreamSource(stream).connect(an);
        buf = new Uint8Array(an.fftSize);
      } catch (e) { an = null; }
      function loop() {
        if (an) {
          an.getByteTimeDomainData(buf);
          var peak = 0; for (var i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
          var lvl = Math.min(1, peak / 70);
          levels.push(lvl);
          if (o.onLevel) o.onLevel(lvl);
        }
        raf = requestAnimationFrame(loop);
      }
      loop();
      tick = setInterval(function () {
        var sec = (Date.now() - t0) / 1000;
        if (o.onTick) o.onTick(sec);
        if (o.maxSec && sec >= o.maxSec && o.onLimit) o.onLimit();
      }, 200);
      sr = listen(function (t) { liveText = t; if (o.onText) o.onText(t); });

      function cleanup() {
        cancelAnimationFrame(raf); clearInterval(tick);
        stream.getTracks().forEach(function (t) { t.stop(); });
        if (ac) { try { ac.close(); } catch (e) { /* ignore */ } }
      }
      function waveform() {
        if (!levels.length) return N.data.wave(Math.round((Date.now() - t0) / 1000) || 1);
        var out = [], step = levels.length / 32;
        for (var i = 0; i < 32; i++) {
          var s = 0, n = 0;
          for (var j = Math.floor(i * step); j < Math.floor((i + 1) * step) && j < levels.length; j++) { s = Math.max(s, levels[j]); n++; }
          out.push(Math.round(Math.max(0.12, n ? s : 0.12) * 100) / 100);
        }
        return out;
      }
      return {
        stream: stream,
        stop: function () {
          return new Promise(function (resolve) {
            var dur = (Date.now() - t0) / 1000, wf = waveform(), text = sr ? sr.stop() : liveText;
            rec.onstop = function () { cleanup(); resolve({ blob: new Blob(chunks, { type: rec.mimeType || mime || (o.video ? 'video/webm' : 'audio/webm') }), duration: Math.max(1, Math.round(dur)), waveform: wf, transcript: text || '' }); };
            try { rec.stop(); } catch (e) { cleanup(); resolve(null); }
          });
        },
        cancel: function () { if (sr) sr.stop(); try { rec.stop(); } catch (e) { /* ignore */ } cleanup(); }
      };
    });
  }

  N.media = { put: put, url: url, getBlob: getBlob, hydrate: hydrate, canRecord: canRecord, start: start, speechSupported: speechSupported };
})(window.Nexus);
