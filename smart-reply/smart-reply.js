/* ==========================================================================
   Nexus — Умный автоответчик для демонстрации диалогов (smart-reply/).
   Срабатывает ТОЛЬКО после того, как вы отправите сообщение в чат или группу:
   через ~10 секунд собеседник «печатает…» и отвечает по смыслу сообщения.
   Если вы не пишете — ничего не происходит. Остальные файлы не изменяет.
   ========================================================================== */
(function () {
  'use strict';
  var N = window.Nexus;
  if (!N || !N.api || typeof N.api.sendMessage !== 'function' || N.api._srPatched) return;

  var pendingByDialog = {};
  var lastReplyByDialog = {};

  function pick(list, dialogId) {
    if (!list || !list.length) return 'Понял(а), спасибо! 👍';
    var prev = lastReplyByDialog[dialogId];
    var pool = list.length > 1 ? list.filter(function (x) { return x !== prev; }) : list;
    var chosen = pool[Math.floor(Math.random() * pool.length)];
    lastReplyByDialog[dialogId] = chosen;
    return chosen;
  }

  function norm(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function hasAny(s, patterns) {
    for (var i = 0; i < patterns.length; i++) {
      var p = patterns[i];
      if (p instanceof RegExp) {
        if (p.test(s)) return true;
      } else if (s.indexOf(p) !== -1) {
        return true;
      }
    }
    return false;
  }

  function firstNameOf(fullName) {
    var parts = String(fullName || '').trim().split(/\s+/);
    if (parts.length >= 2) return parts[1];
    return parts[0] || '';
  }

  function isVisible(dialogId) {
    if (document.visibilityState !== 'visible' || !N.app || N.app.view !== 'chats' || N.app.activeId !== dialogId) {
      return false;
    }
    var appEl = document.getElementById('app');
    return window.innerWidth >= 900 || !!(appEl && appEl.classList.contains('mobile-chat'));
  }

  function wordRe(words) {
    return new RegExp('(^|[^a-zа-я0-9])(' + words + ')(?=$|[^a-zа-я0-9])');
  }

  var RE_GREET = wordRe('привет|приветик|прив|здравствуй|здравствуйте|добрый день|доброе утро|добрый вечер|салам|хай|ку|hello|hi|hey');
  var RE_BYE = wordRe('пока|до свидания|до встречи|до завтра|увидимся|удачи|всего доброго|bye|goodbye');
  var RE_THANKS = wordRe('спасибо|спс|благодарю|рахмет|thanks|thank you|thx');
  var RE_SORRY = wordRe('извини|извините|прости|простите|сорян|сорри|sorry');
  var RE_OK = /^(ок|окей|ok|хорошо|ладно|понял|поняла|принял|приняла|да|ага|угу|ясно|договорились|конечно|верно)[!.,\s😊👍]*$/;
  var RE_QSTART = /^(что|где|когда|почему|зачем|как|сколько|кто|куда|откуда|какой|какая|какие|есть ли)(?=$|[^a-zа-я0-9])/;
  var RE_PAIR = wordRe('пара|пары|пар|пару|паре');

  /** Подбирает осмысленный ответ на основе текста / медиа и контекста диалога. */
  function buildReply(payload, dlg, senderName) {
    var raw = String((payload && payload.text) || '').trim();
    var s = norm(raw);
    var isGroup = dlg && dlg.kind === 'group';
    var isParent = dlg && dlg.role === 'parent';
    var formal = isParent;
    var dialogId = dlg ? dlg.id : 'default';

    // 1. Специальные вложения (если текста нет)
    if (!s && payload) {
      if (payload.sticker) {
        var st = payload.sticker;
        if (st.id && st.id.indexOf('ast_') === 0) {
          var title = st.name ? '«' + st.name + '»' : 'этот трек';
          return pick([
            'Ооо, ' + title + ' — вообще кайфовый трек! 🔥🎧 Сейчас послушаю',
            'Классный аудиостикер! ' + title + ' прямо в настроение 🎵✨',
            'Вау, ' + title + ' — топ! Обожаю эту песню 🔥'
          ], dialogId);
        }
        return pick([
          'Классный стикер 😄👍',
          'Хаха, в точку! 😄',
          'Отличный стикер, подняли настроение 😊'
        ], dialogId);
      }
      if (payload.voice) {
        return pick([
          'Послушал(а) голосовое, всё понятно! Спасибо 👍',
          'Принял(а), только что прослушал(а) 🎧 Всё ясно!'
        ], dialogId);
      }
      if (payload.videoNote) {
        return pick([
          'Посмотрел(а) кружок — всё отлично видно и понятно! 👍',
          'Спасибо за кружок, всё понял(а) 😊'
        ], dialogId);
      }
      if (payload.attachments && payload.attachments.length) {
        var hasImg = payload.attachments.some(function (a) { return a.kind === 'image'; });
        return hasImg
          ? pick(['Фото получил(а), всё чётко видно, спасибо! 👀', 'Спасибо за фото, сейчас посмотрю 👍'], dialogId)
          : pick(['Файл получил(а), спасибо! Сейчас открою и посмотрю 📄', 'Документ дошёл, спасибо 👍'], dialogId);
      }
    }

    // 2. Приветствие + «как дела» в одном сообщении
    var isGreet = RE_GREET.test(s);
    var isHowAreYou = hasAny(s, [
      'как дела', 'как ты', 'как вы', 'как сам', 'как сама', 'как жизнь', 'как настроение',
      'что нового', 'че нового', 'как оно', 'как делишки', 'how are you', 'whats up', 'what\'s up'
    ]);

    if (isGreet && isHowAreYou) {
      return formal
        ? pick(['Здравствуйте! Всё хорошо, спасибо, что спросили 😊 Как ваши дела?', 'Добрый день! Спасибо, всё отлично. У вас как дела?'], dialogId)
        : pick(['Привет! Всё отлично, спасибо 😊 А у тебя как дела?', 'Привет! Всё супер, работаю понемногу 😄 Ты как?'], dialogId);
    }

    // 3. Как дела / настроение
    if (isHowAreYou) {
      return formal
        ? pick(['Спасибо, всё хорошо! Дела идут спокойно 😊 А у вас как?', 'Всё отлично, спасибо! Вы как?'], dialogId)
        : pick(['Всё отлично, спасибо! 😊 Как раз разбираюсь с делами. А у тебя как?', 'Хорошо, всё супер! Настроение боевое 🔥 Ты как?'], dialogId);
    }

    // 4. Что делаешь / чем занят
    if (hasAny(s, ['что делаешь', 'че делаешь', 'чем занят', 'чем занимаешься', 'что делаете', 'чем занимаетесь', 'what are you doing'])) {
      return isGroup
        ? pick(['Да вот заглянул(а) в чат посмотреть новости, параллельно делаю задания 💻', 'Сижу за ноутом, разбираю материалы по курсу 😊 А вы?'], dialogId)
        : pick(['Да вот за компьютером сижу, делами занимаюсь 💻 А у вас что нового?', 'Только освободился(ась), зашёл(ла) проверить сообщения 😊 Вы чем заняты?'], dialogId);
    }

    // 5. Спокойной ночи / прощание
    if (hasAny(s, ['спокойной ночи', 'доброй ночи', 'сладких снов', 'good night'])) {
      return pick(['Спокойной ночи! До завтра 🌙✨', 'Доброй ночи! Хорошего отдыха 🌙'], dialogId);
    }
    if (RE_BYE.test(s)) {
      return pick(['До связи! Хорошего дня 👋', 'Пока! Если что — пишите 👋', 'До встречи, удачи! 😊'], dialogId);
    }

    // 6. Приветствие (отдельно)
    if (isGreet) {
      if (s.indexOf('доброе утро') !== -1) return pick(['Доброе утро! ☀️ Чем могу помочь?', 'Доброе утро! На связи 😊'], dialogId);
      if (s.indexOf('добрый вечер') !== -1) return pick(['Добрый вечер! Слушаю вас 😊', 'Добрый вечер! На связи, пишите'], dialogId);
      if (isGroup) return pick(['Всем привет! 👋 На связи', 'Привет! Слушаем внимательно 😊'], dialogId);
      return formal
        ? pick(['Здравствуйте! Слушаю вас 😊', 'Добрый день! Чем могу помочь?'], dialogId)
        : pick(['Привет! 👋 Как дела? Что хотел(а) обсудить?', 'Привет! На связи, слушаю тебя 😊'], dialogId);
    }

    // 7. Благодарность
    if (RE_THANKS.test(s)) {
      return pick(['Пожалуйста! Рад(а) помочь 😊', 'Не за что! Обращайтесь в любое время 👍', 'Всегда пожалуйста! ✨'], dialogId);
    }

    // 8. Извинения
    if (RE_SORRY.test(s)) {
      return pick(['Ничего страшного, всё в порядке! 😊', 'Да не переживайте, всё хорошо 👍'], dialogId);
    }

    // 9. Кто ты / как зовут / ты бот?
    if (hasAny(s, ['как тебя зовут', 'как вас зовут', 'кто ты', 'кто это', 'ты бот', 'вы бот'])) {
      var who = firstNameOf(senderName || (dlg && dlg.name));
      return who
        ? 'Это ' + who + ', я на связи 😊 Чем могу помочь?'
        : 'Я на связи, слушаю вас внимательно 😊';
    }

    // 10. Встреча / созвон / перенос встречи
    if (hasAny(s, ['встреч', 'встрет', 'созвон', 'позвон'])) {
      if (hasAny(s, ['перенес', 'позже', 'другое время', 'отмен'])) {
        return pick([
          'Да, без проблем! На какое время вам удобно перенести? 👍',
          'Конечно, давайте перенесём — напишите, когда будет удобно 😊'
        ], dialogId);
      }
      return pick([
        'Да, мне удобно! Напишите точное время, и я буду на связи 👍',
        'Договорились! Подходит, буду ждать 😊'
      ], dialogId);
    }

    // 11. Учёба: расписание, пары, занятия, время
    if (hasAny(s, ['расписани', RE_PAIR, 'заняти', 'урок', 'во сколько', 'когда нач', 'перенес', 'отмен'])) {
      if (s.indexOf('?') !== -1) {
        return pick([
          'У меня в расписании всё стоит по обычному времени — а есть какие-то изменения?',
          'Понял(а), ориентируюсь на обычное время. Если что-то поменяется, напишите пожалуйста 👍'
        ], dialogId);
      }
      return pick([
        'Спасибо за информацию по расписанию! Записал(а), буду вовремя 👍',
        'Принял(а) по занятиям, спасибо что предупредили! 📅'
      ], dialogId);
    }

    // 11. Домашка, проект, экзамен, дедлайн, пересдача
    if (hasAny(s, ['домашк', 'дз', 'задани', 'проект', 'курсов', 'экзамен', 'пересдач', 'дедлайн', 'сдать', 'сдач'])) {
      return pick([
        'Понял(а)! Уже почти доделал(а), сегодня-завтра обязательно отправлю на проверку 💻',
        'Хорошо, спасибо за напоминание! Постараюсь всё закрыть в срок 👍'
      ], dialogId);
    }

    // 12. Оплата, чек, Kaspi, стоимость, рассрочка
    if (hasAny(s, ['оплат', 'оплач', 'чек', 'каспи', 'kaspi', 'стоимост', 'цен', 'рассрочк', 'тариф'])) {
      if (s.indexOf('?') !== -1) {
        return pick([
          'Да, оплату планирую через Kaspi — подскажите, реквизиты остались прежние?',
          'Спасибо! А чек потом сразу сюда в чат отправить?'
        ], dialogId);
      }
      return pick([
        'Понял(а) по оплате, спасибо! Как оплачу — сразу скину чек сюда 👍',
        'Хорошо, всё ясно по условиям, спасибо за уточнение 😊'
      ], dialogId);
    }

    // 13. Документы, справка, договор
    if (hasAny(s, ['справк', 'документ', 'договор', 'паспорт', 'удостоверен', 'заявлен'])) {
      return pick([
        'Хорошо, подготовлю документы и отправлю / занесу в ближайшее время 📄',
        'Понял(а), спасибо! Как справка будет готова — заберу 👍'
      ], dialogId);
    }

    // 14. Музыка / аудиостикеры / треки
    if (hasAny(s, ['музык', 'песн', 'трек', 'аудиостикер', 'слушаешь', 'плейлист', 'винил'])) {
      return pick([
        'Оо, люблю хорошую музыку! 🎧 Отправь какой-нибудь аудиостикер, послушаю 🔥',
        'Обожаю Chase Atlantic и The Neighbourhood 🎵 А у тебя какой любимый трек?'
      ], dialogId);
    }

    // 15. Встреча / созвон / позвонить / когда удобно
    if (hasAny(s, ['позвон', 'созвон', 'встрет', 'удобно', 'завтра', 'сегодня в', 'подойд'])) {
      return pick([
        'Да, мне удобно! Напишите точное время, и я буду на связи 👍',
        'Договорились! Подходит, буду ждать 😊'
      ], dialogId);
    }

    // 16. Смех / позитив / комплимент
    if (hasAny(s, ['хах', 'ахах', 'лол', 'кек', '😂', '🤣', 'смешн'])) {
      return pick(['Ахаха, реально смешно вышло 😂', 'Да уж, забавно 😄'], dialogId);
    }
    if (hasAny(s, ['молодец', 'круто', 'красив', 'супер', 'класс', 'топ', 'огонь', 'отлично', 'шикарн', '🔥'])) {
      return pick(['Спасибо большое, очень приятно! 😊🔥', 'Рад(а), что понравилось! ✨'], dialogId);
    }

    // 17. Просьба о помощи / «можно ли» / «подскажи»
    if (hasAny(s, ['можно', 'разреш', 'не против'])) {
      return pick(['Да, конечно, без проблем! 👍', 'Конечно можно, давайте 😊'], dialogId);
    }
    if (hasAny(s, ['помог', 'подскаж', 'объясн', 'не понял', 'не получ'])) {
      return pick([
        'Конечно, давайте разберёмся! Расскажите чуть подробнее, в чём именно вопрос 😊',
        'Без проблем, готов(а) помочь! Что именно нужно уточнить?'
      ], dialogId);
    }

    // 18. Короткое согласие («ок», «хорошо», «понял», «да», «ладно», «ага»)
    if (RE_OK.test(s)) {
      return pick(['Отлично, договорились! 👍', 'Супер, тогда на связи 😊', 'Хорошо, спасибо! 👍'], dialogId);
    }

    // 19. Если сообщение — вопрос (содержит «?» или вопросительные слова)
    if (s.indexOf('?') !== -1 || RE_QSTART.test(s)) {
      if (hasAny(s, ['где', 'куда', 'адрес', 'кабинет'])) {
        return pick(['Сейчас уточню точное место и напишу вам 👌', 'Если не ошибаюсь, в основном корпусе — сейчас проверю точнее и подтвержу 👍'], dialogId);
      }
      if (hasAny(s, ['когда', 'во сколько'])) {
        return pick(['Давайте ориентироваться на завтра, точнее напишу чуть позже — вам подойдёт?', 'В ближайшее время, буквально на днях. Как будет точное время — сразу напишу 👍'], dialogId);
      }
      return pick([
        'Хороший вопрос! Дайте пару минут, уточню детали и сразу отпишусь 👍',
        'Да, конечно! Если нужно что-то конкретное проверить — напишите, всё посмотрю 😊',
        'Понял(а) вопрос, сейчас проверю у себя и дам точный ответ 👌'
      ], dialogId);
    }

    // 20. Естественный ответ на обычное сообщение (без случайного бреда)
    if (isGroup) {
      return pick([
        'Принял(а), спасибо за информацию! 👍',
        'Понятно, будем иметь в виду 👌',
        'Отлично, спасибо что написали в группу! 😊'
      ], dialogId);
    }
    return pick([
      'Понял(а), спасибо что написали! 👍',
      'Хорошо, принял(а) к сведению 😊 Если появятся вопросы — напишу',
      'Ясно, спасибо! Буду на связи 👍'
    ], dialogId);
  }

  function scheduleReply(dialogId, payload) {
    // Отменяем предыдущий таймер для этого же диалога, если пользователь дописал ещё сообщение
    var prev = pendingByDialog[dialogId];
    if (prev) {
      clearTimeout(prev.typingTimer);
      clearTimeout(prev.replyTimer);
      if (prev.typingOn && N.app && N.app.setTyping) N.app.setTyping(dialogId, false);
    }

    var totalDelay = 4800 + Math.floor(Math.random() * 600); // ~5 секунд
    var waitBeforeTyping = 1200 + Math.floor(Math.random() * 400); // через ~1.2–1.6 с начинает печатать

    var entry = { typingTimer: null, replyTimer: null, typingOn: false };
    pendingByDialog[dialogId] = entry;

    entry.typingTimer = setTimeout(function () {
      if (pendingByDialog[dialogId] !== entry) return;
      entry.typingOn = true;
      if (N.app && N.app.setTyping) N.app.setTyping(dialogId, true);
    }, waitBeforeTyping);

    entry.replyTimer = setTimeout(function () {
      if (pendingByDialog[dialogId] !== entry) return;
      delete pendingByDialog[dialogId];
      if (N.app && N.app.setTyping) N.app.setTyping(dialogId, false);

      N.api.getDialog(dialogId).then(function (dlg) {
        if (!dlg || dlg.deleted) return;

        var resolveSender = dlg.kind === 'group' && dlg.groupId && N.api.groupMembers
          ? N.api.groupMembers(dlg.groupId).then(function (ms) {
              if (!ms || !ms.length) return null;
              return ms[Math.floor(Math.random() * ms.length)];
            })
          : Promise.resolve(null);

        resolveSender.then(function (member) {
          var senderName = member ? member.name : dlg.name;
          var replyText = buildReply(payload, dlg, senderName);
          var msg = { type: 'text', text: replyText };
          if (member) msg.senderId = member.id;

          N.api.receiveIncomingMessage(dialogId, msg).then(function () {
            if (isVisible(dialogId)) {
              N.api.markRead(dialogId);
              return;
            }
            if (N.app && N.app.quiet && N.app.quiet()) return;
            if (N.toast && N.toast.show) {
              var who = member ? member.name + ': ' : '';
              N.toast.show({
                avatarName: dlg.kind === 'group' ? null : dlg.name,
                icon: N.channels ? N.channels.icon(dlg.channel) : 'chat',
                title: dlg.name + (N.channels ? ' · ' + N.channels.title(dlg.channel) : ''),
                text: who + replyText,
                onClick: function () { if (N.app && N.app.openDialog) N.app.openDialog(dialogId); }
              });
            }
          });
        });
      });
    }, totalDelay);
  }

  /* ---------- Перехват только N.api.sendMessage ---------- */
  var origSendMessage = N.api.sendMessage;
  N.api.sendMessage = function (id, payload) {
    var result = origSendMessage.apply(N.api, arguments);
    if (payload && !payload.broadcastId) {
      var snap = {
        text: payload.text || '',
        sticker: payload.sticker ? Object.assign({}, payload.sticker) : null,
        voice: !!payload.voice,
        videoNote: !!payload.videoNote,
        attachments: Array.isArray(payload.attachments) ? payload.attachments.map(function (a) { return { kind: a.kind, name: a.name }; }) : []
      };
      Promise.resolve(result).then(function () {
        scheduleReply(id, snap);
      }, function () { /* отправка не удалась */ });
    }
    return result;
  };
  N.api._srPatched = true;

  N.smartReply = {
    buildReply: buildReply
  };
})();
