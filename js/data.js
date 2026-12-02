/* Nexus — демо-данные (сиды). Все имена, номера и тексты вымышленные.
   Даты генерируются относительно Date.now(), чтобы «Сегодня/Вчера» всегда были правдой. */
(function (N) {
  'use strict';
  var D = N.data = {};
  var MIN = 60000;

  /* ---------- справочники ---------- */
  D.accounts = [
    { id: 'u_college', login: 'college', password: 'demo123', name: 'Әмина Бағдатқызы',
      role: 'Куратор колледжа', direction: 'college', directions: ['college', 'academy'], avatarColor: 0 },
    { id: 'u_academy', login: 'academy', password: 'demo123', name: 'Данияр Ермеков',
      role: 'Куратор академии', direction: 'academy', directions: ['college', 'academy'], avatarColor: 1 }
  ];

  D.staff = {
    college: [
      { id: 'u_college', name: 'Әмина Бағдатқызы', role: 'Куратор колледжа' },
      { id: 's_c2', name: 'Мадина Жумабаева', role: 'Куратор колледжа' },
      { id: 's_c3', name: 'Ерлан Касымов', role: 'Куратор колледжа' },
      { id: 's_c4', name: 'Алия Нурпеисова', role: 'Старший куратор' }
    ],
    academy: [
      { id: 'u_academy', name: 'Данияр Ермеков', role: 'Куратор академии' },
      { id: 's_a2', name: 'Камила Ахметжанова', role: 'Куратор академии' },
      { id: 's_a3', name: 'Руслан Абенов', role: 'Куратор академии' },
      { id: 's_a4', name: 'Сауле Мукашева', role: 'Старший куратор' }
    ]
  };

  D.directions = { college: { title: 'Колледж' }, academy: { title: 'Академия' } };
  D.leadSources = ['Instagram-рассылка', 'Instagram', '2ГИС', 'Сайт', 'WhatsApp-ссылка', 'Рекомендация', 'Звонок'];
  D.tracks = ['Design', 'Programming'];
  D.courses = [1, 2, 3];
  D.roles = [{ v: 'student', l: 'Студенты', one: 'Студент' }, { v: 'parent', l: 'Родители', one: 'Родитель' }];

  /** Варианты фильтров: используются поповером «Фильтры» и подсказками поиска. */
  D.filterOptions = function () {
    var o = [
      { kind: 'roles', value: 'student', label: 'Студенты', aliases: ['студент', 'студенты'] },
      { kind: 'roles', value: 'parent', label: 'Родители', aliases: ['родитель', 'родители', 'мама', 'папа'] },
      { kind: 'tracks', value: 'Design', label: 'Design', aliases: ['дизайн', 'design'] },
      { kind: 'tracks', value: 'Programming', label: 'Programming', aliases: ['программирование', 'programming', 'it'] }
    ];
    D.courses.forEach(function (c) { o.push({ kind: 'courses', value: c, label: 'Курс ' + c, aliases: ['курс ' + c, c + ' курс'] }); });
    D.leadSources.forEach(function (s) { o.push({ kind: 'sources', value: s, label: 'Источник: ' + s, aliases: [s.toLowerCase()] }); });
    o.push({ kind: 'statuses', value: 'closed', label: 'Закрытые', aliases: ['закрыт', 'закрытые'] });
    return o;
  };

  D.reactionsQuick = ['👍', '❤️', '😂', '😮', '🙏', '✅'];
  D.reactionsMore = ['🔥', '👏', '😊', '🎉', '🤝', '😢', '👌', '💯', '🙌', '😅', '🤔', '❗'];

  /* ---------- заглушки медиа (SVG data-URI) ---------- */
  function svgUri(svg) { return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg); }
  var PHOTO_DOC = svgUri('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220" viewBox="0 0 320 220"><rect width="320" height="220" fill="#E4E9FF"/><rect x="58" y="22" width="204" height="190" rx="8" fill="#fff"/><rect x="80" y="44" width="110" height="10" rx="5" fill="#7C4DFF"/><rect x="80" y="68" width="160" height="7" rx="3.5" fill="#D6DCF5"/><rect x="80" y="84" width="150" height="7" rx="3.5" fill="#D6DCF5"/><rect x="80" y="100" width="160" height="7" rx="3.5" fill="#D6DCF5"/><rect x="80" y="116" width="120" height="7" rx="3.5" fill="#D6DCF5"/><circle cx="210" cy="170" r="20" fill="none" stroke="#5B5FF5" stroke-width="3"/><path d="M200 170l7 7 13-14" stroke="#5B5FF5" stroke-width="3" fill="none" stroke-linecap="round"/></svg>');
  var PHOTO_SKETCH = svgUri('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240"><rect width="320" height="240" fill="#F3EEFF"/><rect x="24" y="24" width="128" height="192" rx="6" fill="#fff"/><rect x="168" y="24" width="128" height="192" rx="6" fill="#fff"/><path d="M40 190V120h20v70M66 190V90h22v100M94 190v-50h18v50M118 190V70h20v120" fill="#C9B6FF"/><circle cx="110" cy="56" r="14" fill="#FFD27A"/><path d="M184 190l30-60 26 40 16-22 24 42z" fill="#9DB8FF"/><circle cx="262" cy="60" r="16" fill="#7C4DFF" opacity=".6"/><rect x="186" y="40" width="60" height="8" rx="4" fill="#5B5FF5"/></svg>');
  var PHOTO_RECEIPT = svgUri('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="300" viewBox="0 0 240 300"><rect width="240" height="300" fill="#EAF1FF"/><path d="M50 20h140v250l-14-10-14 10-14-10-14 10-14-10-14 10-14-10-14 10-14-10-14 10z" fill="#fff"/><rect x="70" y="44" width="100" height="10" rx="5" fill="#22A06B"/><rect x="70" y="72" width="80" height="7" rx="3.5" fill="#D6DCF5"/><rect x="70" y="88" width="100" height="7" rx="3.5" fill="#D6DCF5"/><rect x="70" y="104" width="60" height="7" rx="3.5" fill="#D6DCF5"/><rect x="70" y="140" width="100" height="1.5" fill="#D6DCF5"/><rect x="70" y="156" width="50" height="12" rx="6" fill="#5B5FF5"/><rect x="130" y="156" width="40" height="12" rx="6" fill="#7C4DFF"/></svg>');
  var STICKER = svgUri('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#A78BFA"/><stop offset="1" stop-color="#60A5FA"/></linearGradient></defs><circle cx="80" cy="80" r="64" fill="url(#g)"/><circle cx="58" cy="68" r="8" fill="#1B1636"/><circle cx="102" cy="68" r="8" fill="#1B1636"/><circle cx="61" cy="65" r="2.5" fill="#fff"/><circle cx="105" cy="65" r="2.5" fill="#fff"/><path d="M52 94c8 14 48 14 56 0" stroke="#1B1636" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="42" cy="88" r="8" fill="#FF9EC7" opacity=".7"/><circle cx="118" cy="88" r="8" fill="#FF9EC7" opacity=".7"/><path d="M122 26l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#FFD27A"/></svg>');
  D.media = { PHOTO_DOC: PHOTO_DOC, PHOTO_SKETCH: PHOTO_SKETCH, PHOTO_RECEIPT: PHOTO_RECEIPT, STICKER: STICKER };

  /* ---------- конструкторы ---------- */
  /** Минут назад → ISO */
  function m(min) { return new Date(Date.now() - min * MIN).toISOString(); }
  /** days дней назад в hh:mm → ISO (для days ≥ 1) */
  function d(days, h, mm) { var x = new Date(); x.setDate(x.getDate() - days); x.setHours(h, mm || 0, 0, 0); return x.toISOString(); }
  /** Через N минут → ISO */
  function inMin(min) { return new Date(Date.now() + min * MIN).toISOString(); }
  function tomorrowAt(h, mm) { var x = new Date(); x.setDate(x.getDate() + 1); x.setHours(h, mm || 0, 0, 0); return x.toISOString(); }

  function I(at, text, o) { return Object.assign({ type: 'text', from: 'client', text: text, at: at }, o || {}); }
  function O(at, text, author, o) { return Object.assign({ type: 'text', from: 'staff', authorId: author, text: text, at: at, status: 'read' }, o || {}); }
  function SYS(at, text) { return { type: 'system', from: 'system', text: text, at: at }; }
  function IMG(at, from, src, caption, author) {
    return { type: 'image', from: from, authorId: author || null, text: caption || '', at: at, status: from === 'staff' ? 'read' : undefined,
      attachment: { kind: 'image', name: 'photo.jpg', size: 184000, src: src } };
  }
  function FILE(at, from, name, size, author) {
    return { type: 'file', from: from, authorId: author || null, text: '', at: at, status: from === 'staff' ? 'read' : undefined,
      attachment: { kind: 'file', name: name, size: size } };
  }
  function VOICE(at, from, dur) { return { type: 'voice', from: from, text: '', at: at, attachment: { kind: 'voice', duration: dur } }; }
  function STK(at, from) { return { type: 'sticker', from: from, text: '', at: at, attachment: { kind: 'sticker', src: STICKER } }; }
  function R(emoji, by) { return { reactions: [{ emoji: emoji, by: by }] }; }

  function C(o) {
    return Object.assign({
      direction: 'college', name: '', phone: '', role: 'student', childName: null, track: 'Programming', course: 1, group: '',
      leadSource: 'Сайт', firstContactAt: null, firstAcceptedBy: null, ownerId: null, status: 'open',
      pinned: false, unread: 0, awaitingReply: null, replyTimer: null, draft: '', messages: []
    }, o);
  }

  /* ---------- диалоги ---------- */
  D.buildDialogs = function () {
    var list = [
      /* ======================= КОЛЛЕДЖ (16) ======================= */
      C({ id: 'c_101', name: 'Нурланов Тимур Асетович', phone: '+77011234567', track: 'Programming', course: 2, group: '252Р',
        leadSource: '2ГИС', firstContactAt: '2026-09-02T10:15:00', ownerId: 'u_college', firstAcceptedBy: 'u_college', pinned: true, unread: 2,
        messages: [
          I(d(3, 10, 12), 'Здравствуйте! Мне нужна справка об обучении для военкомата.'),
          O(d(3, 10, 40), 'Здравствуйте, Тимур! Справку подготовим за 2 рабочих дня. Оформляем на ФИО как в удостоверении?', 'u_college'),
          I(d(3, 10, 52), 'Да, Нурланов Тимур Асетович. Спасибо!', R('🙏', 'u_college')),
          O(d(1, 16, 5), 'Справка готова, прикрепляю скан. Оригинал можно забрать в учебной части с 10:00 до 18:00.', 'u_college'),
          FILE(d(1, 16, 6), 'staff', 'Справка_Нурланов.pdf', 248000, 'u_college'),
          I(d(1, 17, 30), 'Отлично, завтра заберу'),
          I(m(42), 'Ещё вопрос: во вторник пара по алгоритмам будет в 305 кабинете или онлайн?'),
          I(m(40), 'И домашку по курсу 2 куда скидывать — в приложение?')
        ] }),
      C({ id: 'c_102', name: 'Ахметова Гульнара Сериковна', phone: '+77027654321', role: 'parent', childName: 'Ахметов Арман', track: 'Design', course: 1, group: '251D',
        leadSource: 'Instagram', firstContactAt: '2026-08-21T12:40:00', ownerId: 'u_college', firstAcceptedBy: 's_c2', pinned: true, unread: 1,
        messages: [
          I(d(2, 9, 15), 'Добрый день. Арман вчера не был на занятиях, он заболел. Справку от врача принесём в понедельник.'),
          SYS(d(2, 9, 50), 'Диалог передан автоматически: Мадина Жумабаева не ответила 30 мин → Әмина Бағдатқызы'),
          O(d(2, 9, 58), 'Здравствуйте, Гульнара Сериковна! Приняла, отмечу пропуск как уважительный после справки. Выздоравливайте!', 'u_college'),
          I(d(2, 10, 10), 'Спасибо большое!'),
          I(m(95), 'Здравствуйте. Подскажите, какая посещаемость у Армана за ноябрь? Классный руководитель сказал, что есть пропуски.')
        ] }),
      C({ id: 'c_103', name: 'Садыков Алихан Маратович', phone: '+77051112233', track: 'Programming', course: 3, group: '231Р',
        leadSource: 'Сайт', firstContactAt: '2025-06-14T09:00:00', ownerId: 'u_college', firstAcceptedBy: 's_c3', unread: 1,
        replyTimer: { dueAt: m(25), fired: true },
        messages: [
          I(d(4, 18, 2), 'Здравствуйте, когда будет график пересдач за первый семестр?'),
          O(d(4, 18, 30), 'Добрый вечер! График утверждают до конца недели, я сразу напишу.', 'u_college'),
          O(d(1, 11, 0), 'Алихан, график пересдач опубликован в учебном приложении, раздел «Расписание».', 'u_college'),
          I(d(1, 11, 20), 'Вижу, спасибо. А по базам данных можно пересдать раньше, 5 числа? Я 8-го на практике.'),
          I(m(70), 'Подскажите, пожалуйста, по пересдаче — к кому обратиться?')
        ] }),
      C({ id: 'c_104', name: 'Омарова Дана Ерлановна', phone: '+77074445566', track: 'Design', course: 2, group: '242D',
        leadSource: 'Instagram-рассылка', firstContactAt: '2025-08-30T15:20:00', ownerId: 's_c3', firstAcceptedBy: 's_c3', pinned: true, awaitingReply: false,
        messages: [
          I(d(5, 14, 20), 'Добрый день! Скиньте, пожалуйста, задание по композиции, я болела на прошлой неделе.'),
          O(d(5, 14, 45), 'Дана, здравствуйте! Задание: 3 эскиза плаката на тему «Город будущего», формат А3. Сдать до пятницы.', 's_c3'),
          IMG(d(2, 20, 10), 'client', PHOTO_SKETCH, 'Вот первые эскизы, так нормально?'),
          O(d(2, 20, 40), 'Отлично получается! Передам преподавателю.', 's_c3', R('❤️', 'client')),
          I(d(1, 9, 0), 'Спасибо!')
        ] }),
      C({ id: 'c_105', name: 'Ким Виктория Александровна', phone: '+77019998877', track: 'Design', course: 1, group: '251D',
        leadSource: 'WhatsApp-ссылка', firstContactAt: '2026-08-12T11:05:00', ownerId: 'u_college', firstAcceptedBy: 'u_college', unread: 3,
        messages: [
          I(d(6, 12, 0), 'Здравствуйте! Хочу уточнить по расписанию на первую неделю.'),
          O(d(6, 12, 15), 'Здравствуйте, Виктория! Расписание на неделю отправлю сегодня до 18:00.', 'u_college'),
          O(d(6, 17, 40), 'Расписание: пн–пт с 9:00, кабинет 210. Подробно — в учебном приложении.', 'u_college'),
          VOICE(m(30), 'client', 34),
          I(m(29), 'Записала голосовое, послушайте, пожалуйста'),
          I(m(25), 'Не могу понять, с какого числа начинается практика')
        ] }),
      C({ id: 'c_106', name: 'Беккалиев Ержан Болатович', phone: '+77473216549', role: 'parent', childName: 'Беккалиев Санжар', track: 'Programming', course: 2, group: '242Р',
        leadSource: 'Рекомендация', firstContactAt: '2025-07-03T16:30:00', ownerId: 'u_college', firstAcceptedBy: 's_c4',
        replyTimer: { dueAt: inMin(50), fired: false },
        messages: [
          I(d(3, 13, 0), 'Здравствуйте. Хотим оплатить второй семестр, можно ли в рассрочку?'),
          O(d(3, 13, 25), 'Здравствуйте, Ержан Болатович! Да, можно разбить на 4 платежа. Договор рассрочки оформляется в бухгалтерии.', 'u_college'),
          I(d(3, 13, 40), 'А нужно ли приходить лично?'),
          O(d(3, 14, 5), 'Да, нужен паспорт плательщика. Бухгалтерия работает с 9:00 до 17:00.', 'u_college'),
          I(m(55), 'Подскажите, первый платёж до какого числа нужно внести?')
        ] }),
      C({ id: 'c_107', name: 'Исмаилова Аружан Кайратовна', phone: '+77085553311', track: 'Programming', course: 1, group: '251Р',
        leadSource: 'Звонок', firstContactAt: '2026-08-25T10:00:00', ownerId: 's_c4', firstAcceptedBy: 's_c4', awaitingReply: false,
        messages: [
          I(d(2, 8, 30), 'Здравствуйте, не могу зайти в учебное приложение, пишет «неверный пароль».'),
          O(d(2, 8, 50), 'Здравствуйте! Сбросила пароль, новый пришёл вам в SMS. Попробуйте войти ещё раз.', 's_c4'),
          I(d(2, 9, 5), 'Получилось, спасибо огромное!', R('👍', 'u_college')),
          STK(d(2, 9, 6), 'client')
        ] }),
      C({ id: 'c_108', name: 'Жаксыбеков Нурсултан Ерикович', phone: '+77012223344', track: 'Programming', course: 2, group: '242Р',
        leadSource: '2ГИС', firstContactAt: '2025-08-19T13:00:00', ownerId: 'u_college', firstAcceptedBy: 'u_college', status: 'closed', awaitingReply: false,
        messages: [
          I(d(7, 10, 0), 'Добрый день, можно перевестись с вечерней формы на дневную?'),
          O(d(7, 10, 30), 'Здравствуйте! Да, нужно написать заявление в учебной части. Перевод возможен с начала следующего месяца.', 'u_college'),
          I(d(6, 11, 0), 'Заявление написал, всё понятно, спасибо!'),
          SYS(d(6, 11, 10), 'Диалог закрыт')
        ] }),
      C({ id: 'c_109', name: 'Мухамеджанова Айжан Муратовна', phone: '+77756667788', role: 'parent', childName: 'Мухамеджанов Ильяс', track: 'Design', course: 3, group: '231D',
        leadSource: 'Сайт', firstContactAt: '2024-09-01T09:30:00', ownerId: 'u_college', firstAcceptedBy: 's_c2', awaitingReply: false,
        messages: [
          I(d(1, 19, 20), 'Добрый вечер! Пришлите, пожалуйста, расписание Ильяса на следующую неделю, у них были изменения.'),
          O(d(1, 19, 45), 'Добрый вечер, Айжан Муратовна! Изменения ещё утверждают, расписание пришлю завтра утром.', 'u_college'),
          I(d(1, 19, 50), 'Хорошо, жду.'),
          O(d(1, 19, 52), 'Доброе утро! Расписание Ильяса на следующую неделю: пн, ср, пт — с 9:00 до 14:30, вт и чт — с 13:00 до 18:00. Кабинет 412.', 'u_college',
            { status: 'scheduled', scheduledAt: tomorrowAt(9, 0) })
        ] }),
      C({ id: 'c_110', name: 'Ли Артём Сергеевич', phone: '+77013334455', track: 'Design', course: 3, group: '231D',
        leadSource: 'Instagram', firstContactAt: '2024-08-28T14:10:00', ownerId: 'u_college', firstAcceptedBy: 'u_college', unread: 2,
        messages: [
          I(d(3, 15, 0), 'Здравствуйте! Хочу перейти из группы 231D в 232D — там удобнее время.'),
          O(d(3, 15, 30), 'Здравствуйте, Артём! Уточню, есть ли места в 232D, и вернусь с ответом.', 'u_college'),
          O(d(2, 10, 0), 'В 232D есть одно место. Нужно заявление на имя завуча и подпись куратора группы.', 'u_college', R('👍', 'client')),
          I(m(130), 'Заявление отнёс. Когда уже можно ходить с новой группой?'),
          I(m(128), 'И нужно ли что-то досдавать?')
        ] }),
      C({ id: 'c_111', name: 'Сейткали Мадияр Нурланович', phone: '+77087778899', track: 'Programming', course: 1, group: '251Р',
        leadSource: 'Instagram-рассылка', firstContactAt: '2026-08-15T10:20:00', ownerId: 'u_college', firstAcceptedBy: 'u_college', awaitingReply: false,
        messages: [
          I(d(4, 9, 10), 'Здравствуйте, я пропустил 3 дня по болезни. Справка от врача есть.'),
          O(d(4, 9, 30), 'Здравствуйте! Пропуск по болезни закрывается справкой от врача — пришлите фото, пожалуйста.', 'u_college'),
          FILE(d(4, 9, 45), 'client', 'Справка_врача_Сейткали.pdf', 512000),
          O(d(4, 10, 5), 'Получила, спасибо! Пропуски отметим как уважительные.', 'u_college')
        ] }),
      C({ id: 'c_112', name: 'Абдрахманова Сабина Талгатовна', phone: '+77071239876', role: 'parent', childName: 'Абдрахманов Даурен', track: 'Programming', course: 1, group: '251Р',
        leadSource: 'WhatsApp-ссылка', firstContactAt: '2026-08-10T17:45:00', ownerId: 's_c2', firstAcceptedBy: 's_c2', awaitingReply: false,
        messages: [
          I(d(5, 11, 0), 'Здравствуйте! Оплату за ноябрь внесли через Kaspi, куда отправить чек?'),
          O(d(5, 11, 20), 'Здравствуйте! Можно прямо сюда, я передам в бухгалтерию.', 's_c2'),
          IMG(d(5, 11, 25), 'client', PHOTO_RECEIPT, 'Чек об оплате'),
          O(d(5, 11, 40), 'Спасибо, оплата отмечена.', 's_c2')
        ] }),
      C({ id: 'c_113', name: 'Токтаров Бекзат Даниярович', phone: '+77015556677', track: 'Design', course: 2, group: '242D',
        leadSource: 'Рекомендация', firstContactAt: '2025-08-22T12:00:00', ownerId: 'u_college', firstAcceptedBy: 'u_college', awaitingReply: false,
        messages: [
          I(d(2, 13, 0), 'Добрый день, когда будет расписание экзаменов на зимнюю сессию?'),
          O(d(2, 13, 20), 'Здравствуйте, Бекзат! Расписание сессии опубликуют 10 декабря, я продублирую сюда.', 'u_college'),
          I(d(2, 13, 25), 'Спасибо!', R('❤️', 'u_college'))
        ] }),
      C({ id: 'c_114', name: 'Есенова Камила Асхатовна', phone: '+77029871234', track: 'Programming', course: 3, group: '231Р',
        leadSource: 'Сайт', firstContactAt: '2024-07-30T11:15:00', ownerId: 's_c3', firstAcceptedBy: 's_c3', awaitingReply: false,
        messages: [
          I(d(6, 10, 0), 'Здравствуйте! Подскажите, где взять направление на преддипломную практику?'),
          O(d(6, 10, 40), 'Здравствуйте, Камила! Направления выдают в учебной части, кабинет 104. Нужен договор с компанией.', 's_c3'),
          I(d(6, 11, 0), 'А если компания не даёт договор, только письмо?'),
          O(d(6, 11, 30), 'Письма-подтверждения достаточно, договор подпишем позже.', 's_c3'),
          I(d(1, 15, 0), 'Принесла письмо, спасибо.')
        ] }),
      C({ id: 'c_115', name: 'Рахимов Даниял Ерланович', phone: '+77761112299', role: 'parent', childName: 'Рахимова Алина', track: 'Design', course: 2, group: '241D',
        leadSource: 'Звонок', firstContactAt: '2025-09-05T18:00:00', ownerId: 'u_college', firstAcceptedBy: 'u_college', awaitingReply: false,
        messages: [
          I(d(3, 18, 0), 'Добрый вечер, Алина говорит, что у них отменили пары в четверг. Это правда?'),
          O(d(3, 18, 20), 'Добрый вечер! Да, в четверг занятия переносятся на субботу, с 10:00.', 'u_college'),
          I(d(3, 18, 22), 'Понял, спасибо.'),
          I(d(1, 8, 40), 'Алина сегодня опоздает на первую пару — врач.'),
          O(d(1, 9, 0), 'Приняла, предупрежу преподавателя.', 'u_college')
        ] }),
      C({ id: 'c_116', name: 'Кенжебаева Томирис Айдаровна', phone: '+77054443322', track: 'Design', course: 1, group: '251D',
        leadSource: '2ГИС', firstContactAt: null, ownerId: 'u_college', firstAcceptedBy: 'u_college', unread: 2,
        messages: [
          I(m(210), 'Здравствуйте! Я новенькая, подскажите, как получить доступ к учебному приложению?'),
          I(m(208), 'Логин мне не приходил')
        ] }),

      /* ======================= АКАДЕМИЯ (12) ======================= */
      C({ id: 'a_201', direction: 'academy', name: 'Сатыбалдин Нурлан Ерболович', phone: '+77011002030', track: 'Programming', course: 1, group: 'AP-25',
        leadSource: 'Instagram', firstContactAt: '2026-09-10T10:00:00', ownerId: 'u_academy', firstAcceptedBy: 'u_academy', pinned: true, unread: 1,
        messages: [
          I(d(2, 11, 0), 'Добрый день! Когда можно получить справку об обучении?'),
          O(d(2, 11, 30), 'Здравствуйте, Нурлан! Справка готовится 2 рабочих дня, заберёте в офисе академии.', 'u_academy'),
          I(d(2, 11, 35), 'Спасибо, а в электронном виде можно?'),
          O(d(1, 10, 0), 'Да, вот скан. Оригинал тоже лежит на ресепшене.', 'u_academy'),
          FILE(d(1, 10, 1), 'staff', 'Справка_Сатыбалдин.pdf', 231000, 'u_academy'),
          I(m(20), 'Получил, спасибо! А можно ещё одну справку — для работы?')
        ] }),
      C({ id: 'a_202', direction: 'academy', name: 'Байжанова Асель Нуриевна', phone: '+77023004050', role: 'parent', childName: 'Байжанов Тамерлан', track: 'Design', course: 2, group: 'AD-24',
        leadSource: '2ГИС', firstContactAt: '2025-09-01T12:00:00', ownerId: 's_a2', firstAcceptedBy: 's_a2', pinned: true,
        replyTimer: { dueAt: m(10), fired: true },
        messages: [
          I(d(3, 12, 0), 'Здравствуйте, по оплате за декабрь — можно ли перенести срок на неделю?'),
          O(d(3, 12, 30), 'Здравствуйте, Асель Нуриевна! Уточню у бухгалтерии и вернусь с ответом.', 's_a2'),
          I(m(80), 'Добрый день, есть ответ по переносу оплаты?')
        ] }),
      C({ id: 'a_203', direction: 'academy', name: 'Жумагалиев Арсен Каиратович', phone: '+77055006070', track: 'Design', course: 2, group: 'AD-24',
        leadSource: 'Сайт', firstContactAt: '2025-08-18T16:00:00', ownerId: 'u_academy', firstAcceptedBy: 'u_academy', unread: 2,
        messages: [
          I(d(5, 16, 0), 'Здравствуйте, в какой аудитории проходит курс по 3D-моделированию?'),
          O(d(5, 16, 10), 'Здравствуйте, Арсен! Аудитория 5.2, третий этаж.', 'u_academy', R('👍', 'client')),
          VOICE(m(15), 'client', 21),
          I(m(14), 'Прослушайте, пожалуйста, это по поводу пропущенного занятия')
        ] }),
      C({ id: 'a_204', direction: 'academy', name: 'Ташенова Лаура Маратовна', phone: '+77077008090', track: 'Programming', course: 3, group: 'AP-23',
        leadSource: 'Рекомендация', firstContactAt: '2024-09-03T10:00:00', ownerId: 'u_academy', firstAcceptedBy: 's_a3', awaitingReply: false,
        messages: [
          I(d(4, 10, 0), 'Здравствуйте! Пересдача по Python будет в эту субботу?'),
          O(d(4, 10, 20), 'Здравствуйте, Лаура! Да, в субботу в 11:00, аудитория 3.1.', 'u_academy'),
          IMG(d(4, 10, 25), 'client', PHOTO_DOC, 'Это моя ведомость, тут стоит другая дата'),
          O(d(4, 11, 0), 'Спасибо, что заметили! Верная дата — суббота, ведомость исправим.', 'u_academy'),
          I(d(4, 11, 5), 'Спасибо!', R('✅', 'u_academy'))
        ] }),
      C({ id: 'a_205', direction: 'academy', name: 'Мусин Ринат Талгатович', phone: '+77471009010', role: 'parent', childName: 'Мусина Диляра', track: 'Programming', course: 1, group: 'AP-25',
        leadSource: 'Звонок', firstContactAt: '2026-09-02T19:00:00', ownerId: 's_a3', firstAcceptedBy: 's_a3', pinned: true, awaitingReply: false,
        messages: [
          I(d(2, 19, 0), 'Добрый вечер. Как Диляра посещает занятия? Она говорит, что всё хорошо, но хочу уточнить.'),
          O(d(2, 19, 30), 'Добрый вечер, Ринат Талгатович! За ноябрь у Диляры 1 пропуск, по уважительной причине. Успеваемость хорошая.', 's_a3'),
          I(d(2, 19, 32), 'Отлично, спасибо!')
        ] }),
      C({ id: 'a_206', direction: 'academy', name: 'Абилова Жанель Сериковна', phone: '+77084005060', track: 'Design', course: 1, group: 'AD-25',
        leadSource: 'Instagram-рассылка', firstContactAt: '2026-09-15T09:30:00', ownerId: 'u_academy', firstAcceptedBy: 'u_academy', unread: 1,
        messages: [
          I(d(1, 9, 30), 'Здравствуйте! Не приходит код для входа в приложение.'),
          O(d(1, 9, 45), 'Здравствуйте, Жанель! Проверьте, пожалуйста, номер в профиле — код уходит на него. Если верный, сброшу вручную.', 'u_academy'),
          STK(d(1, 9, 50), 'client'),
          I(m(60), 'Номер верный, но код так и не пришёл')
        ] }),
      C({ id: 'a_207', direction: 'academy', name: 'Курманов Ильяс Бауржанович', phone: '+77016007080', track: 'Programming', course: 2, group: 'AP-24',
        leadSource: 'WhatsApp-ссылка', firstContactAt: '2025-09-10T14:00:00', ownerId: 'u_academy', firstAcceptedBy: 'u_academy', status: 'closed', awaitingReply: false,
        messages: [
          I(d(6, 14, 0), 'Здравствуйте, где посмотреть расписание на следующую неделю?'),
          O(d(6, 14, 10), 'Здравствуйте! В приложении, раздел «Расписание». Изменения публикуем в пятницу.', 'u_academy'),
          I(d(6, 14, 15), 'Нашёл, спасибо!'),
          SYS(d(6, 14, 20), 'Диалог закрыт')
        ] }),
      C({ id: 'a_208', direction: 'academy', name: 'Шайхина Мария Олеговна', phone: '+77028009000', track: 'Design', course: 3, group: 'AD-23',
        leadSource: 'Instagram', firstContactAt: '2024-08-20T17:00:00', ownerId: 's_a4', firstAcceptedBy: 's_a4', awaitingReply: false,
        messages: [
          I(d(3, 17, 0), 'Добрый день! Отправляю портфолио для защиты курсовой.'),
          FILE(d(3, 17, 1), 'client', 'Портфолио_Шайхина.pdf', 4800000),
          O(d(3, 17, 30), 'Здравствуйте, Мария! Получили, передам руководителю.', 's_a4'),
          O(d(1, 12, 0), 'Руководитель одобрил портфолио, защита 12 декабря в 14:00.', 's_a4')
        ] }),
      C({ id: 'a_209', direction: 'academy', name: 'Оспанов Ерболат Канатович', phone: '+77752003040', role: 'parent', childName: 'Оспанова Айым', track: 'Design', course: 2, group: 'AD-24',
        leadSource: 'Сайт', firstContactAt: '2025-09-12T10:00:00', ownerId: 'u_academy', firstAcceptedBy: 'u_academy', unread: 1,
        replyTimer: { dueAt: inMin(25), fired: false },
        messages: [
          I(d(2, 10, 0), 'Здравствуйте! Айым хочет перейти в группу выходного дня. Это возможно?'),
          O(d(2, 10, 30), 'Здравствуйте, Ерболат Канатович! Уточню наличие мест и условия перевода.', 'u_academy'),
          I(m(45), 'Добрый день, есть новости по переводу?')
        ] }),
      C({ id: 'a_210', direction: 'academy', name: 'Галиева Динара Руслановна', phone: '+77013005070', track: 'Programming', course: 1, group: 'AP-25',
        leadSource: '2ГИС', firstContactAt: '2026-09-08T20:00:00', ownerId: 'u_academy', firstAcceptedBy: 'u_academy', awaitingReply: false,
        messages: [
          I(d(4, 20, 0), 'Здравствуйте, домашнее задание по JavaScript нужно сдать до пятницы?'),
          O(d(4, 20, 15), 'Добрый вечер, Динара! Да, до пятницы 23:59, загрузка через приложение.', 'u_academy'),
          I(d(4, 20, 20), 'Спасибо!')
        ] }),
      C({ id: 'a_211', direction: 'academy', name: 'Нуржанов Алибек Маратович', phone: '+77079001020', track: 'Design', course: 2, group: 'AD-24',
        leadSource: 'Рекомендация', firstContactAt: '2025-09-04T15:00:00', ownerId: 'u_academy', firstAcceptedBy: 'u_academy', awaitingReply: false,
        messages: [
          I(d(1, 15, 0), 'Здравствуйте! Можно оплатить второй модуль частями?'),
          O(d(1, 15, 20), 'Здравствуйте, Алибек! Да, можно в 2 платежа. Отправлю реквизиты завтра утром.', 'u_academy'),
          O(d(1, 15, 22), 'Доброе утро! Реквизиты для оплаты второго модуля во вложении. Первый платёж — до 15 декабря.', 'u_academy',
            { status: 'scheduled', scheduledAt: tomorrowAt(9, 0) })
        ] }),
      C({ id: 'a_212', direction: 'academy', name: 'Смагулова Карина Ерлановна', phone: '+77027004010', role: 'parent', childName: 'Смагулов Ернур', track: 'Programming', course: 3, group: 'AP-23',
        leadSource: 'Звонок', firstContactAt: '2024-09-02T09:00:00', ownerId: 's_a2', firstAcceptedBy: 's_a2', awaitingReply: false,
        messages: [
          I(d(5, 9, 0), 'Здравствуйте, Ернур болеет, пропустит занятия до среды.'),
          O(d(5, 9, 20), 'Здравствуйте, Карина Ерлановна! Приняли, скорейшего выздоровления! Задания он сможет посмотреть в приложении.', 's_a2', R('🙏', 'client')),
          I(d(5, 9, 25), 'Спасибо большое!')
        ] })
    ];

    // Нормализация: id сообщений, реакции, awaitingReply, дата первого обращения.
    list.forEach(function (dl) {
      dl.messages.forEach(function (msg, i) {
        msg.id = dl.id + '_m' + i;
        msg.reactions = msg.reactions || [];
        if (msg.status === undefined) delete msg.status;
        if (!msg.replyTo) msg.replyTo = null;
      });
      if (!dl.firstContactAt) dl.firstContactAt = dl.messages[0].at;
      if (dl.awaitingReply === null) {
        var last = null;
        for (var i = dl.messages.length - 1; i >= 0; i--) {
          var mm = dl.messages[i];
          if (mm.type === 'note' || mm.type === 'system' || mm.status === 'scheduled') continue;
          last = mm; break;
        }
        dl.awaitingReply = dl.status === 'open' && !!last && last.from === 'client';
      }
      dl.messages.forEach(function (msg) {
        if (msg.type === 'system' && msg.text === 'Диалог закрыт') msg.event = 'closed';
      });
      dl.notes = [];
    });

    // Заметки чата (закреп как в Telegram): [автор, текст, индекс цитируемого сообщения | null, когда]
    var NOTES = {
      c_101: [['u_college', 'Справку для военкомата выдали 1 экз., второй — только по заявлению.', null, d(1, 16, 10)],
              ['s_c3', 'Просил дубликат справки — уточнить, нужен ли.', 0, m(35)]],
      c_102: [['u_college', 'Мама просит предупреждать её о пропусках Армана. Если отсутствует без причины больше 1 дня — звонить, не только писать.', null, d(2, 10, 5)],
              ['s_c2', 'Справку от врача принесут в понедельник — проверить.', 0, d(2, 10, 20)],
              ['u_college', 'Звонить только после 18:00, днём мама на работе.', null, d(1, 18, 30)]],
      c_103: [['u_college', 'Просит пересдачу по БД раньше — согласовать с преподавателем.', 3, d(1, 11, 30)]],
      c_106: [['s_c4', 'Договор рассрочки подготовлен, ждём оригинал паспорта.', null, d(3, 14, 20)]],
      c_110: [['u_college', 'Перевод в 232D согласован с завучем, ждём приказ.', null, d(2, 11, 0)],
              ['s_c2', 'Досдать 2 работы по композиции до конца месяца.', null, m(120)]],
      a_202: [['s_a2', 'Бухгалтерия обычно разрешает перенос до 10 дней один раз за семестр. Уточнить у Сауле.', null, d(3, 12, 35)],
              ['s_a4', 'Перенос одобрен до 20 числа.', 0, m(50)]],
      a_205: [['s_a3', 'Папа просит еженедельную сводку по посещаемости.', null, d(2, 19, 40)]],
      a_209: [['u_academy', 'В группе выходного дня есть 2 места, перевод с нового модуля.', 2, m(40)]]
    };
    Object.keys(NOTES).forEach(function (id) {
      var dl = list.find(function (x) { return x.id === id; });
      dl.notes = NOTES[id].map(function (n, i) {
        return { id: id + '_n' + i, authorId: n[0], text: n[1], quoteMessageId: n[2] === null ? null : dl.messages[n[2]].id, at: n[3] };
      });
    });
    return list;
  };

  /* ---------- быстрые ответы (по направлениям) ---------- */
  D.quickReplies = {
    college: [
      'Здравствуйте! Уточню и вернусь с ответом в течение 15 минут.',
      'Справку можно забрать в учебной части с 10:00 до 18:00.',
      'Расписание на неделю отправлю сегодня до 18:00.',
      'Пропуск по болезни закрывается справкой от врача — пришлите фото, пожалуйста.',
      'График пересдач опубликован в учебном приложении, раздел «Расписание».',
      'Спасибо за обращение! Если появятся вопросы — пишите.'
    ],
    academy: [
      'Здравствуйте! Уточню и вернусь с ответом в течение 15 минут.',
      'Справка об обучении готовится 2 рабочих дня, забрать можно на ресепшене академии.',
      'Расписание модулей опубликовано в учебном приложении.',
      'Оплатить можно через Kaspi или в офисе академии с 9:00 до 18:00.',
      'Пересдачи проходят по субботам, запись — у куратора группы.'
    ]
  };

  /* ---------- заготовки для демо-симуляции входящих ---------- */
  D.incomingPool = [
    'Здравствуйте! Подскажите, пожалуйста, во сколько завтра первая пара?',
    'Добрый день, а справку можно получить сегодня?',
    'Скиньте, пожалуйста, расписание на следующую неделю',
    'Я не могу зайти в приложение, пишет «неверный пароль»',
    'Когда будет пересдача по математике?',
    'Здравствуйте, ребёнок сегодня заболел, не придёт на занятия',
    'Можно оплатить частями?',
    'Домашнее задание нужно сдать до пятницы?',
    'Подскажите номер кабинета учебной части',
    'Спасибо большое за помощь!',
    'А в субботу занятия будут?',
    'Хотим перевестись в другую группу, к кому обратиться?'
  ];
})(window.Nexus);
