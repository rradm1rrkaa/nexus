/* Nexus — интеграции: WhatsApp Business Platform (Cloud API) и Telegram Bot API.
   Всё, что клиент пишет на номер WhatsApp или боту Telegram (текст, голосовые, кружки, стикеры, фото),
   приходит вебхуком в Nexus и появляется в диалоге. Ответ куратора уходит обратно в тот же мессенджер
   или остаётся внутри системы — переключатель канала в композере.
   В макете интеграции работают в режиме симуляции; ключи хранит только сервер. */
(function (N) {
  'use strict';

  function sw(name, on, label, hint) {
    return '<label class="int-row"><span class="int-row__text"><b>' + N.esc(label) + '</b>' + (hint ? '<small>' + N.esc(hint) + '</small>' : '') + '</span>' +
      '<input type="checkbox" class="sr-only" data-int="' + name + '"' + (on ? ' checked' : '') + '><span class="switch' + (on ? ' is-on' : '') + '" aria-hidden="true"></span></label>';
  }

  function html(it) {
    var wa = it.whatsapp, tg = it.telegram;
    return '<div class="int-grid">' +
      '<section class="int-card int-card--wa"><header class="int-card__head"><span class="int-card__logo int-card__logo--wa">' + N.icon('whatsapp', 22) + '</span>' +
      '<div><h3>WhatsApp Business</h3><span class="int-state' + (wa.enabled ? ' is-on' : '') + '">' + (wa.enabled ? (wa.mode === 'live' ? 'Подключено · реальная доставка' : 'Подключено · симуляция') : 'Выключено') + '</span></div></header>' +
      '<dl class="kv"><dt>Номер</dt><dd>' + N.esc(N.fmtPhone(wa.number)) + '</dd><dt>Профиль</dt><dd>' + N.esc(wa.businessName) + '</dd><dt>Вебхук</dt><dd class="ct-mono">/api/webhooks/whatsapp</dd></dl>' +
      sw('whatsapp.enabled', wa.enabled, 'Принимать и отправлять сообщения', 'Диалоги WhatsApp появляются в Nexus') +
      sw('whatsapp.media', wa.media, 'Голосовые, кружки, стикеры и фото', 'Медиа скачиваются и показываются в ленте') +
      '<div class="field"><span>Режим</span><div class="seg-pick">' +
      '<button type="button" class="seg-pick__opt" aria-checked="' + (wa.mode === 'simulation') + '" data-action="int-mode" data-m="simulation">' + N.icon('sparkles', 15) + 'Симуляция</button>' +
      '<button type="button" class="seg-pick__opt" aria-checked="' + (wa.mode === 'live') + '" data-action="int-mode" data-m="live">' + N.icon('globe', 15) + 'Live (Cloud API)</button></div></div>' +
      (wa.mode === 'live' ? '<p class="int-note">' + N.icon('info', 13) + 'Для реальной доставки сервер должен хранить токен WhatsApp Cloud API и ID номера. В макете сообщения по-прежнему не уходят наружу.</p>' : '') +
      '</section>' +

      '<section class="int-card int-card--tg"><header class="int-card__head"><span class="int-card__logo int-card__logo--tg">' + N.icon('telegram', 22) + '</span>' +
      '<div><h3>Telegram-бот</h3><span class="int-state' + (tg.enabled ? ' is-on' : '') + '">' + (tg.enabled ? 'Подключено · @' + N.esc(tg.bot) : 'Выключено') + '</span></div></header>' +
      '<dl class="kv"><dt>Бот</dt><dd>@' + N.esc(tg.bot) + '</dd><dt>Токен</dt><dd class="ct-mono">••••••••' + N.esc(tg.tokenTail || '') + '</dd><dt>Вебхук</dt><dd class="ct-mono">/api/webhooks/telegram</dd></dl>' +
      sw('telegram.enabled', tg.enabled, 'Принимать и отправлять сообщения', 'Клиент пишет боту — диалог появляется в Nexus') +
      sw('telegram.media', tg.media, 'Голосовые, кружки, стикеры и фото', '') +
      '<div class="field"><span>Подключить другого бота</span><div class="pop-custom__row"><input class="input input--sm" data-role="tg-token" placeholder="Токен от @BotFather" autocomplete="off" spellcheck="false">' +
      '<button type="button" class="btn btn--soft btn--sm" data-action="tg-connect">Подключить</button></div></div>' +
      '</section></div>' +

      '<section class="int-card int-card--wide"><header class="int-card__head"><span class="int-card__logo">' + N.icon('text', 20) + '</span><div><h3>Голосовые и кружки</h3><span class="int-state is-on">Транскрипция</span></div></header>' +
      sw('autoTranscribe', it.autoTranscribe, 'Расшифровывать входящие голосовые и кружки автоматически', 'Иначе — по кнопке «Расшифровать» под сообщением') +
      '<p class="int-note">' + N.icon('info', 13) + (N.media.speechSupported() ? 'Ваш браузер умеет распознавать речь: голосовые, записанные здесь, расшифровываются прямо во время записи.' : 'Распознавание речи при записи недоступно в этом браузере — расшифровку сделает сервер.') + '</p>' +
      '</section>';
  }

  function open() {
    N.api.getIntegrations().then(function (it) {
      N.modal.open({
        title: 'Интеграции', icon: 'plug', size: 'lg', html: html(it),
        foot: '<span class="modal__foot-note">' + N.icon('lock', 12) + ' Токены хранит только сервер, в браузер не передаются</span><button type="button" class="btn btn--primary" data-action="modal-close">Готово</button>',
        onChange: function (e, h) {
          var k = e.target.dataset.int; if (!k) return;
          var parts = k.split('.'), patch = {};
          if (parts.length === 2) { patch[parts[0]] = {}; patch[parts[0]][parts[1]] = e.target.checked; } else patch[k] = e.target.checked;
          N.api.updateIntegrations(patch).then(function (nit) { h.setBody(html(nit)); });
        },
        onAction: function (a, t, e, h) {
          if (a === 'int-mode') N.api.updateIntegrations({ whatsapp: { mode: t.dataset.m } }).then(function (nit) { h.setBody(html(nit)); });
          if (a === 'tg-connect') {
            var inp = N.$('[data-role="tg-token"]', h.el), v = inp.value.trim();
            if (!/^\d{6,}:[\w-]{20,}$/.test(v)) { inp.classList.add('is-invalid'); inp.focus(); N.toast.info('Токен выглядит так: 123456789:AA…', 'info'); return; }
            // TODO backend: POST /api/integrations/telegram { token } → getMe, setWebhook. Токен в браузере не храним.
            N.api.updateIntegrations({ telegram: { enabled: true, tokenTail: v.slice(-4) } }).then(function (nit) { h.setBody(html(nit)); N.toast.info('Telegram-бот подключён', 'telegram'); });
          }
        }
      });
    });
  }

  N.ui.integrations = { open: open };
})(window.Nexus);
