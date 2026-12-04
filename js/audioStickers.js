/* Локальное хранилище аудио для аудиостикеров. */
(function (N) {
  'use strict';
  var DB_NAME = 'nexus-audio-stickers', STORE_NAME = 'audio';
  var dbPromise = null, urls = {}, activeId = null, player = null, generation = 0, listeners = [];

  var catalog = [
    { id: 'music_dynasty', name: 'Династия', artist: 'VILLIAN, madk1d', provider: 'youtube', mediaId: 'J7NFL-eOxiQ',
      trackUrl: 'https://www.youtube.com/watch?v=J7NFL-eOxiQ', cover: null, coverType: 'unconfirmed' },
    { id: 'music_sweater_weather', name: 'Sweater Weather', artist: 'The Neighbourhood', provider: 'spotify', mediaId: '2QjOHCTQ1Jl3zawyYOpxh6',
      trackUrl: 'https://open.spotify.com/track/2QjOHCTQ1Jl3zawyYOpxh6', cover: 'https://i.scdn.co/image/ab67616d0000e1a38265a736a1eb838ad5a0b921' },
    { id: 'music_take_me_there', name: 'Take Me There', artist: 'DA TI', provider: 'spotify', mediaId: '5Xlm6r0hBIxe0OvtfUG9UX',
      trackUrl: 'https://open.spotify.com/track/5Xlm6r0hBIxe0OvtfUG9UX', cover: 'https://i.scdn.co/image/ab67616d0000e1a31de2a89a3db47c711597f2d2' },
    { id: 'music_swim', name: 'Swim', artist: 'Chase Atlantic', provider: 'spotify', mediaId: '3M0lSi5WW79CXQamgSBIjx',
      trackUrl: 'https://open.spotify.com/track/3M0lSi5WW79CXQamgSBIjx', cover: 'https://i.scdn.co/image/ab67616d0000e1a35a0c2870f4f309e382d1fad6' },
    { id: 'music_friends', name: 'Friends', artist: 'Chase Atlantic', provider: 'spotify', mediaId: '7uDUb37h7Xdhza1eWMkoJv',
      trackUrl: 'https://open.spotify.com/track/7uDUb37h7Xdhza1eWMkoJv', cover: 'https://i.scdn.co/image/ab67616d0000e1a32b87612a35b00d1475a0d331' },
    { id: 'music_slow_down', name: 'Slow Down', artist: 'Chase Atlantic', provider: 'spotify', mediaId: '2VyaGJJI8dOiv36F8vHZIL',
      trackUrl: 'https://open.spotify.com/track/2VyaGJJI8dOiv36F8vHZIL', cover: 'https://i.scdn.co/image/ab67616d0000e1a37fc4b0598b8cbed5a492d370' },
    { id: 'music_consume', name: 'Consume (feat. Goon Des Garcons)', artist: 'Chase Atlantic', provider: 'spotify', mediaId: '0X2bh8NVQ8svDQIn2AdCbW',
      trackUrl: 'https://open.spotify.com/track/0X2bh8NVQ8svDQIn2AdCbW', cover: 'https://i.scdn.co/image/ab67616d0000e1a35a0c2870f4f309e382d1fad6' },
    { id: 'music_espresso', name: 'Espresso', artist: 'Sabrina Carpenter', provider: 'spotify', mediaId: '2qSkIjg1o9h3YT9RAgYN75',
      trackUrl: 'https://open.spotify.com/track/2qSkIjg1o9h3YT9RAgYN75', cover: 'https://i.scdn.co/image/ab67616d00001e02659cd4673230913b3918e0d5' },
    { id: 'music_golden_hour', name: 'golden hour', artist: 'JVKE', provider: 'spotify', mediaId: '4yNk9iz9WVJikRFle3XEvn',
      trackUrl: 'https://open.spotify.com/track/4yNk9iz9WVJikRFle3XEvn', cover: 'https://i.scdn.co/image/ab67616d00001e020af4476af141051c728ee8b9' }
  ];

  function openDb() {
    if (!window.indexedDB) return Promise.reject(new Error('Браузер не поддерживает локальное хранилище аудио'));
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      var request = window.indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = function () {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { dbPromise = null; reject(request.error || new Error('Не удалось открыть хранилище аудио')); };
      request.onblocked = function () { dbPromise = null; reject(new Error('Хранилище аудио заблокировано другой вкладкой')); };
    });
    return dbPromise;
  }

  function requestResult(request, message) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error || new Error(message)); };
    });
  }

  function revoke(id) {
    if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; }
  }

  function notify() {
    listeners.slice().forEach(function (fn) { fn(activeId, !!(player && !player.paused)); });
  }

  function stop() {
    generation++;
    if (player) {
      player.onended = null;
      player.onerror = null;
      player.pause();
      player = null;
    }
    activeId = null;
    notify();
  }

  function getUrl(id) {
    if (urls[id]) return Promise.resolve(urls[id]);
    return openDb().then(function (db) {
      var tx = db.transaction(STORE_NAME, 'readonly');
      return requestResult(tx.objectStore(STORE_NAME).get(id), 'Не удалось прочитать аудиофайл');
    }).then(function (record) {
      if (!record || !record.blob) throw new Error('Аудиофайл не найден. Возможно, он был удалён из хранилища.');
      urls[id] = URL.createObjectURL(record.blob);
      return urls[id];
    });
  }

  N.audioStickers = {
    catalog: function () { return catalog.map(function (item) { return Object.assign({}, item); }); },
    isPlayable: function (item) { return !!item && !item.provider && !item.placeholder; },
    cover: function () {
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#6558ee"/><stop offset="1" stop-color="#aa79ff"/></linearGradient></defs><rect width="160" height="160" rx="28" fill="url(#g)"/><circle cx="80" cy="80" r="42" fill="#fff" fill-opacity=".16"/><path d="M94 51v42a20 20 0 1 1-8-16V59l32-8v39a20 20 0 1 1-8-16V48z" fill="#fff"/></svg>';
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    },
    save: function (id, file) {
      return openDb().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put({ id: id, blob: file });
          tx.oncomplete = function () { revoke(id); resolve(true); };
          tx.onerror = function () { reject(tx.error || new Error('Не удалось сохранить аудиофайл')); };
          tx.onabort = function () { reject(tx.error || new Error('Сохранение аудиофайла отменено')); };
        });
      });
    },
    remove: function (id) {
      if (activeId === id) stop();
      return openDb().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).delete(id);
          tx.oncomplete = function () { revoke(id); resolve(true); };
          tx.onerror = function () { reject(tx.error || new Error('Не удалось удалить аудиофайл')); };
          tx.onabort = function () { reject(tx.error || new Error('Удаление аудиофайла отменено')); };
        });
      });
    },
    toggle: function (id) {
      if (activeId === id) {
        stop();
        return Promise.resolve(false);
      }

      stop();
      var token = generation, requestedId = id;
      activeId = requestedId;
      notify();
      return getUrl(requestedId).then(function (url) {
        if (token !== generation || activeId !== requestedId) return false;
        var audio = new Audio(url);
        player = audio;
        audio.onended = function () { if (player === audio) stop(); };
        audio.onerror = function () {
          if (player !== audio) return;
          stop();
          N.toast.info('Не удалось загрузить аудиофайл', 'volume', 'Проверьте файл и попробуйте снова');
        };
        return audio.play().then(function () {
          if (player === audio) notify();
          return true;
        });
      }).catch(function (error) {
        if (token === generation && activeId === requestedId) stop();
        throw error || new Error('Не удалось загрузить или воспроизвести аудио');
      });
    },
    stop: stop,
    isActive: function (id) { return activeId === id; },
    isPlaying: function (id) { return activeId === id && !!(player && !player.paused); },
    subscribe: function (fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (listener) { return listener !== fn; }); };
    }
  };
})(window.Nexus);
