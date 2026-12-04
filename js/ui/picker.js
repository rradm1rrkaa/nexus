/* Nexus — эмодзи и стикеры в композере.
   Стикеры: «Недавние», «Избранные», «Мои» (созданы из картинки или импортированы .webp/.png), «Наборы» (встроенные).
   ПКМ или звёздочка — в избранное. Клик — отправить сразу (как в WhatsApp/Telegram).
   Создание стикера: картинка → квадрат 512×512, кадрирование, масштаб, удаление однотонного фона → PNG. */
(function (N) {
  'use strict';
  var EMOJI = [
    { id: 'smile', l: 'Смайлы', list: '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤪 🤗 🤭 🤫 🤔 🤐 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 😴 😷 🤒 🥵 🥶 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠' },
    { id: 'hands', l: 'Жесты', list: '👍 👎 👌 🤌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💪 🫶 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 ❣️ 💕 💯' },
    { id: 'study', l: 'Учёба и работа', list: '📚 📖 📝 ✏️ 🖊️ 📎 📌 📍 📅 📆 🗓️ ⏰ ⏳ ⌛ 🕐 🎓 🏫 🏆 🥇 🎯 💡 🔔 📣 📢 💻 🖥️ 📱 ☎️ 📞 📧 ✉️ 📄 📃 📑 🗂️ 📁 🧾 💳 💰 🧮 🔬 🎨 🎬 🎤 🎧' },
    { id: 'symbols', l: 'Символы', list: '✅ ☑️ ✔️ ❌ ❎ ⚠️ ❗ ❓ ‼️ ⁉️ 🔥 ⭐ 🌟 ✨ ⚡ 🎉 🎊 🎁 🎈 🚀 ➡️ ⬅️ ⬆️ ⬇️ 🔄 🆗 🆕 🆓 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪' }
  ];
  var tab = 'emoji', stab = 'packs', h = null, ctx = null, fileImport = null, fileCreate = null, fileAudio = null;

  function recentEmoji() { try { return JSON.parse(localStorage.getItem('nexus:emojiRecent') || '[]'); } catch (e) { return []; } }
  function pushEmoji(e) {
    var r = recentEmoji().filter(function (x) { return x !== e; }); r.unshift(e);
    try { localStorage.setItem('nexus:emojiRecent', JSON.stringify(r.slice(0, 24))); } catch (er) { /* ignore */ }
  }

  function emojiHtml() {
    var rec = recentEmoji(), out = '';
    if (rec.length) out += '<div class="pk-sec">Недавние</div><div class="pk-emoji">' + rec.map(btnE).join('') + '</div>';
    EMOJI.forEach(function (c) { out += '<div class="pk-sec">' + c.l + '</div><div class="pk-emoji">' + c.list.split(' ').map(btnE).join('') + '</div>'; });
    return out;
  }
  function btnE(e) { return '<button type="button" class="pk-e" data-action="pk-emoji" data-e="' + e + '" aria-label="' + e + '">' + e + '</button>'; }

  function stkBtn(s, favIds) {
    var fav = favIds.indexOf(s.id) !== -1, mine = s.id.indexOf('stm') === 0;
    return '<div class="pk-stk"><button type="button" class="pk-stk__btn" data-action="pk-sticker" data-id="' + s.id + '" title="' + N.esc(s.name) + ' · ПКМ — в избранное">' +
      '<img src="' + N.esc(s.src) + '" alt="' + N.esc(s.name) + '" loading="lazy"></button>' +
      '<button type="button" class="pk-stk__fav' + (fav ? ' is-on' : '') + '" data-action="pk-fav" data-id="' + s.id + '" aria-label="' + (fav ? 'Убрать из избранного' : 'В избранное') + '">' + N.icon(fav ? 'starFill' : 'star', 13) + '</button>' +
      (mine ? '<button type="button" class="pk-stk__del" data-action="pk-del" data-id="' + s.id + '" aria-label="Удалить стикер">' + N.icon('x', 12) + '</button>' : '') + '</div>';
  }

  function stickersHtml(data) {
    var subs = [['recent', 'Недавние'], ['fav', 'Избранные'], ['mine', 'Мои'], ['packs', 'Наборы'], ['audio', 'Аудио']];
    var head = '<div class="pk-subtabs">' + subs.map(function (s) {
      return '<button type="button" class="chip" data-action="pk-stab" data-s="' + s[0] + '" aria-pressed="' + (stab === s[0]) + '">' + s[1] + '</button>';
    }).join('') + '</div>';
    var body = '';
    var grid = function (items, empty) { return items.length ? '<div class="pk-grid">' + items.map(function (s) { return stkBtn(s, data.favIds); }).join('') + '</div>' : '<div class="pk-empty">' + empty + '</div>'; };
    if (stab === 'recent') body = grid(data.recent, 'Здесь появятся стикеры, которые вы отправляли');
    if (stab === 'fav') body = grid(data.favorites, 'Нажмите звёздочку или ПКМ на стикере, чтобы добавить в избранное');
    if (stab === 'mine') body = grid(data.mine, 'Создайте стикер из фото или импортируйте файлы стикеров WhatsApp (.webp)');
    if (stab === 'packs') body = data.packs.map(function (p) { return '<div class="pk-sec">' + N.esc(p.name) + ' <span>' + p.items.length + '</span></div>' + grid(p.items, ''); }).join('');
    if (stab === 'audio') {
      body = '<div class="pk-tools"><button type="button" class="btn btn--primary btn--sm" data-action="pk-audio-import">' + N.icon('upload', 14) + 'Импорт своего аудио</button></div>' +
        '<div class="pk-audio-grid">' + data.audioStickers.map(audioStickerBtn).join('') + '</div>';
    } else {
      body = '<div class="pk-tools"><button type="button" class="btn btn--primary btn--sm" data-action="pk-create">' + N.icon('plus', 14) + 'Создать стикер</button>' +
        '<button type="button" class="btn btn--soft btn--sm" data-action="pk-import">' + N.icon('upload', 14) + 'Импорт .webp/.png</button></div>' + body;
    }
    return head + body;
  }

  function audioStickerBtn(s) {
    var unavailable = !N.audioStickers.isPlayable(s);
    var playing = N.audioStickers.isPlaying(s.id);
    return '<div class="pk-audio' + (unavailable ? ' is-placeholder' : '') + '">' +
      '<button type="button" class="pk-audio__send" data-action="pk-audio-sticker" data-id="' + N.esc(s.id) + '"' + (unavailable ? ' disabled' : '') + ' aria-label="' +
      N.esc(unavailable ? 'Этот аудиостикер нельзя отправить без доступного аудиофайла' : 'Отправить аудиостикер «' + s.name + '»') + '">' +
      (s.cover ? '<img class="pk-audio__cover" src="' + N.esc(s.cover) + '" alt="" width="140" height="140">' : '<span class="pk-audio__cover pk-audio__cover--missing" aria-hidden="true"></span>') + '</button>' +
      '<button type="button" class="pk-audio__play" data-action="pk-audio-preview" data-id="' + N.esc(s.id) + '"' + (unavailable ? ' disabled' : '') +
      ' aria-label="' + N.esc(unavailable ? 'Воспроизведение недоступно для этого источника' : (playing ? 'Остановить' : 'Воспроизвести') + ' аудиостикер') + '">' + N.icon(playing ? 'pause' : 'volume', 17) + '</button>' +
      '</div>';
  }

  function paintAudioControls() {
    if (!h || !h.isOpen()) return;
    N.$$('[data-action="pk-audio-preview"]', h.el).forEach(function (button) {
      var playing = N.audioStickers.isPlaying(button.dataset.id);
      button.innerHTML = N.icon(playing ? 'pause' : 'volume', 17);
      button.setAttribute('aria-label', (playing ? 'Остановить' : 'Прослушать') + ' аудиостикер');
      button.classList.toggle('is-playing', playing);
    });
  }
  N.audioStickers.subscribe(paintAudioControls);

  function html(data) {
    return '<div class="pk"><div class="pk-tabs seg" role="tablist">' +
      '<button type="button" class="seg__btn" role="tab" aria-selected="' + (tab === 'emoji') + '" data-action="pk-tab" data-t="emoji">Эмодзи</button>' +
      '<button type="button" class="seg__btn" role="tab" aria-selected="' + (tab === 'stickers') + '" data-action="pk-tab" data-t="stickers">Стикеры</button></div>' +
      '<div class="pk-body">' + (tab === 'emoji' ? emojiHtml() : stickersHtml(data)) + '</div></div>';
  }

  function refresh() {
    if (!h || !h.isOpen()) return;
    N.api.getStickers().then(function (data) {
      var body = N.$('.pk-body', h.el), st = body ? body.scrollTop : 0;
      h.setContent(html(data));
      var nb = N.$('.pk-body', h.el); if (nb) nb.scrollTop = st;
    });
  }

  function findSticker(id) {
    return N.api.getStickers().then(function (data) {
      var all = data.mine.slice();
      data.packs.forEach(function (p) { all = all.concat(p.items); });
      return all.find(function (s) { return s.id === id; });
    });
  }

  /** open(anchor, { onEmoji(e), onSticker(sticker) }) */
  function open(anchor, o) {
    ctx = o;
    N.api.getStickers().then(function (data) {
      if (stab === 'recent' && !data.recent.length) stab = 'packs';
      h = N.popover.open(anchor, {
        html: html(data), placement: 'top-end', className: 'pk-pop', label: 'Эмодзи и стикеры', restoreFocus: false,
        onAction: function (a, t) {
          if (a === 'pk-tab') { tab = t.dataset.t; refresh(); }
          else if (a === 'pk-stab') { stab = t.dataset.s; refresh(); }
          else if (a === 'pk-emoji') { pushEmoji(t.dataset.e); if (ctx.onEmoji) ctx.onEmoji(t.dataset.e); }
          else if (a === 'pk-sticker') {
            findSticker(t.dataset.id).then(function (s) { if (!s) return; h.close(); N.api.pushRecentSticker(s.id); if (ctx.onSticker) ctx.onSticker(s); });
          }
          else if (a === 'pk-audio-sticker') {
            N.api.getStickers().then(function (data) {
              var sticker = data.audioStickers.find(function (item) { return item.id === t.dataset.id; });
              if (!sticker || sticker.placeholder) return;
              h.close(); if (ctx.onAudioSticker) ctx.onAudioSticker(sticker);
            });
          }
          else if (a === 'pk-audio-preview') {
            N.audioStickers.toggle(t.dataset.id).catch(function (error) {
              N.toast.info('Не удалось воспроизвести аудио', 'volume', error.message);
            });
          }
          else if (a === 'pk-audio-del') {
            N.api.removeAudioSticker(t.dataset.id).then(refresh).catch(function (error) { N.toast.info('Не удалось удалить аудиостикер', 'x', error.message); });
          }
          else if (a === 'pk-fav') N.api.toggleFavSticker(t.dataset.id).then(function (on) { N.toast.info(on ? 'Стикер в избранном' : 'Убран из избранного', on ? 'starFill' : 'star'); refresh(); });
          else if (a === 'pk-del') N.api.removeMySticker(t.dataset.id).then(refresh);
          else if (a === 'pk-create') { h.close(); fileCreate.click(); }
          else if (a === 'pk-import') { h.close(); fileImport.click(); }
          else if (a === 'pk-audio-import') { h.close(); fileAudio.click(); }
        },
        onOpen: function (hh) {
          hh.el.addEventListener('contextmenu', function (e) {
            var b = e.target.closest('.pk-stk__btn'); if (!b) return;
            e.preventDefault();
            N.api.toggleFavSticker(b.dataset.id).then(function (on) { N.toast.info(on ? 'Стикер в избранном' : 'Убран из избранного', on ? 'starFill' : 'star'); refresh(); });
          });
        }
      });
    });
  }

  /* ---------- импорт файлов стикеров ---------- */
  function readAsSticker(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas'); c.width = c.height = 512;
        var k = Math.min(512 / img.naturalWidth, 512 / img.naturalHeight), w = img.naturalWidth * k, hh = img.naturalHeight * k;
        c.getContext('2d').drawImage(img, (512 - w) / 2, (512 - hh) / 2, w, hh);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/webp', 0.86).indexOf('data:image/webp') === 0 ? c.toDataURL('image/webp', 0.86) : c.toDataURL('image/png'));
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }
  function importFiles(files) {
    var list = Array.prototype.slice.call(files || []), ok = 0, skip = 0;
    Promise.all(list.map(function (f) {
      if (!/^image\//.test(f.type) && !/\.(webp|png|jpe?g|gif)$/i.test(f.name)) { skip++; return null; }
      return readAsSticker(f).then(function (src) { if (!src) { skip++; return; } ok++; return N.api.addMySticker({ src: src, name: f.name.replace(/\.[^.]+$/, '') }); });
    })).then(function () {
      stab = 'mine';
      N.toast.info('Импортировано стикеров: ' + ok, 'sticker', skip ? 'Пропущено: ' + skip + ' (поддерживаются .webp, .png, .jpg)' : 'Они в разделе «Мои стикеры»');
    });
  }

  function importAudio(files) {
    var list = Array.prototype.slice.call(files || []);
    var valid = list.filter(function (f) { return f.size && (/^audio\//i.test(f.type) || /\.(mp3|wav|ogg|oga|m4a|aac|flac|webm)$/i.test(f.name || '')); });
    var skipped = list.length - valid.length;
    Promise.all(valid.map(function (file) {
      return N.api.addAudioSticker(file).catch(function (error) {
        N.toast.info('Не удалось добавить «' + file.name + '»', 'volume', error.message);
        return null;
      });
    })).then(function (added) {
      stab = 'audio';
      refresh();
      if (added.some(Boolean)) N.toast.info('Аудиостикеров добавлено: ' + added.filter(Boolean).length, 'volume');
      else if (!valid.length) N.toast.info('Выберите аудиофайл в поддерживаемом формате', 'volume');
      if (skipped) N.toast.info('Некоторые файлы пропущены', 'volume', 'Поддерживаются MP3, WAV, OGG, M4A, AAC, FLAC и WebM');
    });
  }

  /* ---------- создание стикера из картинки ---------- */
  function openCreator(file) {
    var url = URL.createObjectURL(file), img = new Image();
    var s = { zoom: 1, x: 0, y: 0, removeBg: false, tolerance: 40, outline: true, name: 'Мой стикер', fav: true };
    img.onload = function () {
      var mh = N.modal.open({
        title: 'Создать стикер', icon: 'sticker', size: 'md',
        html: '<div class="stk-creator"><div class="stk-creator__canvas"><canvas width="512" height="512" data-role="stk-canvas"></canvas></div>' +
          '<div class="stk-creator__controls">' +
          '<label class="field"><span>Название</span><input class="input input--sm" data-role="stk-name" value="' + N.esc(s.name) + '"></label>' +
          '<label class="field"><span>Масштаб</span><input type="range" min="0.5" max="3" step="0.05" value="1" data-role="stk-zoom"></label>' +
          '<label class="field"><span>Сдвиг по X</span><input type="range" min="-1" max="1" step="0.01" value="0" data-role="stk-x"></label>' +
          '<label class="field"><span>Сдвиг по Y</span><input type="range" min="-1" max="1" step="0.01" value="0" data-role="stk-y"></label>' +
          '<label class="check-row"><input type="checkbox" data-role="stk-bg"><span class="check-row__box">' + N.icon('check', 14) + '</span><span>Удалить однотонный фон</span></label>' +
          '<label class="field" data-role="stk-tol-wrap" hidden><span>Чувствительность</span><input type="range" min="5" max="120" value="40" data-role="stk-tol"></label>' +
          '<label class="check-row"><input type="checkbox" data-role="stk-outline" checked><span class="check-row__box">' + N.icon('check', 14) + '</span><span>Белая обводка</span></label>' +
          '<label class="check-row"><input type="checkbox" data-role="stk-fav" checked><span class="check-row__box">' + N.icon('check', 14) + '</span><span>Сразу в «Избранные»</span></label>' +
          '</div></div>',
        foot: '<span class="modal__foot-note">512×512, прозрачный фон — как стикеры WhatsApp</span><button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>' +
          '<button type="button" class="btn btn--primary" data-action="stk-save">' + N.icon('check', 16) + 'Сохранить стикер</button>',
        onInput: function (e, hh) {
          var r = e.target.dataset.role;
          if (r === 'stk-zoom') s.zoom = Number(e.target.value);
          if (r === 'stk-x') s.x = Number(e.target.value);
          if (r === 'stk-y') s.y = Number(e.target.value);
          if (r === 'stk-tol') s.tolerance = Number(e.target.value);
          if (r === 'stk-name') s.name = e.target.value;
          draw(hh);
        },
        onChange: function (e, hh) {
          var r = e.target.dataset.role;
          if (r === 'stk-bg') { s.removeBg = e.target.checked; N.$('[data-role="stk-tol-wrap"]', hh.el).hidden = !s.removeBg; }
          if (r === 'stk-outline') s.outline = e.target.checked;
          if (r === 'stk-fav') s.fav = e.target.checked;
          draw(hh);
        },
        onAction: function (a, t, e, hh) {
          if (a !== 'stk-save') return;
          var c = N.$('[data-role="stk-canvas"]', hh.el);
          var src = c.toDataURL('image/webp', 0.9);
          if (src.indexOf('data:image/webp') !== 0) src = c.toDataURL('image/png');
          N.api.addMySticker({ src: src, name: s.name.trim() || 'Мой стикер', favorite: s.fav }).then(function () {
            hh.close(); stab = 'mine';
            N.toast.info('Стикер создан и сохранён', 'sticker', 'Он в разделе «Мои стикеры»');
          });
        },
        onClose: function () { URL.revokeObjectURL(url); }
      });
      draw(mh);
    };
    img.onerror = function () { URL.revokeObjectURL(url); N.toast.info('Не удалось открыть изображение', 'image'); };
    img.src = url;

    function draw(hh) {
      var c = N.$('[data-role="stk-canvas"]', hh.el); if (!c) return;
      var g = c.getContext('2d'), size = 512, pad = s.outline ? 26 : 0;
      g.clearRect(0, 0, size, size);
      var base = Math.max((size - pad * 2) / img.naturalWidth, (size - pad * 2) / img.naturalHeight) * s.zoom;
      var w = img.naturalWidth * base, h2 = img.naturalHeight * base;
      var ox = (size - w) / 2 + s.x * size / 2, oy = (size - h2) / 2 + s.y * size / 2;
      // рисуем во временный холст, чтобы удалить фон и сделать обводку
      var t = document.createElement('canvas'); t.width = t.height = size;
      var tg = t.getContext('2d');
      tg.save(); tg.beginPath(); tg.rect(pad, pad, size - pad * 2, size - pad * 2); tg.clip();
      tg.drawImage(img, ox, oy, w, h2); tg.restore();
      if (s.removeBg) {
        var d = tg.getImageData(0, 0, size, size), px = d.data;
        var corner = [px[(pad * size + pad) * 4], px[(pad * size + pad) * 4 + 1], px[(pad * size + pad) * 4 + 2]];
        var tol = s.tolerance;
        for (var i = 0; i < px.length; i += 4) {
          var dist = Math.abs(px[i] - corner[0]) + Math.abs(px[i + 1] - corner[1]) + Math.abs(px[i + 2] - corner[2]);
          if (dist < tol) px[i + 3] = 0; else if (dist < tol * 1.6) px[i + 3] = Math.round(px[i + 3] * (dist - tol) / (tol * 0.6));
        }
        tg.putImageData(d, 0, 0);
      }
      if (s.outline) {
        // белая обводка: рисуем силуэт со смещениями
        var sil = document.createElement('canvas'); sil.width = sil.height = size;
        var sg = sil.getContext('2d');
        sg.drawImage(t, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#FFFFFF'; sg.fillRect(0, 0, size, size);
        for (var a = 0; a < 16; a++) { var ang = a / 16 * Math.PI * 2; g.drawImage(sil, Math.cos(ang) * 10, Math.sin(ang) * 10); }
      }
      g.drawImage(t, 0, 0);
    }
  }

  function mountInputs() {
    fileImport = document.createElement('input');
    fileImport.type = 'file'; fileImport.multiple = true; fileImport.accept = '.webp,.png,.jpg,.jpeg,.gif,image/*'; fileImport.hidden = true;
    fileImport.addEventListener('change', function () { importFiles(fileImport.files); fileImport.value = ''; });
    fileCreate = document.createElement('input');
    fileCreate.type = 'file'; fileCreate.accept = 'image/*'; fileCreate.hidden = true;
    fileCreate.addEventListener('change', function () { if (fileCreate.files[0]) openCreator(fileCreate.files[0]); fileCreate.value = ''; });
    fileAudio = document.createElement('input');
    fileAudio.type = 'file'; fileAudio.multiple = true; fileAudio.accept = 'audio/*,.mp3,.wav,.ogg,.oga,.m4a,.aac,.flac,.webm'; fileAudio.hidden = true;
    fileAudio.addEventListener('change', function () { importAudio(fileAudio.files); fileAudio.value = ''; });
    document.body.appendChild(fileImport); document.body.appendChild(fileCreate); document.body.appendChild(fileAudio);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountInputs); else mountInputs();

  N.ui.picker = { open: open, openCreator: openCreator, importFiles: importFiles };
})(window.Nexus);
