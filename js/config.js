/* Nexus — настройки развёртывания.
   waServer — адрес сервера WhatsApp (папка server/). Пусто — тот же адрес, откуда открыт Nexus
   (так и есть, если Nexus раздаёт сам сервер: cd server && npm start → http://localhost:3000).
   Если фронтенд лежит на статическом хостинге (например, nexus.sitevo.kz), укажите здесь HTTPS-адрес сервера,
   а на сервере — ALLOWED_ORIGINS=https://nexus.sitevo.kz. Адрес можно поменять и на экране входа. */
window.NEXUS_CONFIG = {
  waServer: ''
};
