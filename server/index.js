/* STEP Nexus — сервер WhatsApp.
 *
 * Что делает:
 *  • Вход по номеру: Nexus становится «связанным устройством» вашего WhatsApp (как WhatsApp Web).
 *    Сервер запрашивает у WhatsApp код привязки, вы вводите его на телефоне:
 *    WhatsApp → Настройки → Связанные устройства → Привязать устройство → «Связать по номеру телефона».
 *  • Старые чаты НЕ переносятся (история не синхронизируется): в Nexus появляются только новые сообщения.
 *  • Всё, что вы пишете в Nexus, уходит собеседнику в WhatsApp с вашего номера и видно у вас в телефоне.
 *  • Всё, что собеседник присылает (текст, голосовые, кружки, стикеры, фото, файлы), приходит в Nexus.
 *
 * Запуск:   cd server && npm install && npm start          (http://localhost:3000)
 * Без WhatsApp (проверить интерфейс): npm run mock
 *
 * Переменные окружения:
 *   PORT=3000                 порт
 *   HOST=0.0.0.0              интерфейс
 *   ALLOWED_ORIGINS=https://nexus.sitevo.kz,http://localhost:3000   откуда можно обращаться к API (или *)
 *   DATA_DIR=./data           где хранятся ключи сессий WhatsApp, токены и медиа (НЕ публиковать!)
 *   STATIC_DIR=..             папка фронтенда — сервер раздаёт и сам Nexus (пусто — не раздавать)
 *   WA_MOCK=1                 режим без WhatsApp: код привязки и ответы собеседника имитируются
 *
 * Важно: это неофициальный протокол WhatsApp Web (библиотека Baileys). Для массовых рассылок WhatsApp
 * может ограничить номер. Для крупного бизнеса — официальный WhatsApp Business Cloud API.
 */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const MOCK = process.env.WA_MOCK === '1';
const DATA_DIR = path.resolve(__dirname, process.env.DATA_DIR || 'data');
const STATIC_DIR = process.env.STATIC_DIR === '' ? null : path.resolve(__dirname, process.env.STATIC_DIR || '..');
const ALLOWED = (process.env.ALLOWED_ORIGINS || '*').split(',').map((s) => s.trim()).filter(Boolean);
const MAX_BODY = 30 * 1024 * 1024;
const INBOX_LIMIT = 500;

for (const d of ['auth', 'media', 'inbox']) fs.mkdirSync(path.join(DATA_DIR, d), { recursive: true });

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const digitsOf = (s) => String(s || '').replace(/\D/g, '');
const now = () => new Date().toISOString();

/* ---------------- хранилище аккаунтов (номер → токен) ---------------- */
const ACC_FILE = path.join(DATA_DIR, 'accounts.json');
let accounts = {};
try { accounts = JSON.parse(fs.readFileSync(ACC_FILE, 'utf8')); } catch { accounts = {}; }
const saveAccounts = () => fsp.writeFile(ACC_FILE, JSON.stringify(accounts, null, 2));
const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');
function accountByToken(token) {
  if (!token) return null;
  const h = hashToken(token);
  return Object.values(accounts).find((a) => a.tokenHash === h) || null;
}

/* ---------------- входящие события: буфер на диске для повторной доставки ---------------- */
const inboxes = new Map(); // phone → { seq, events: [] }
function inbox(phone) {
  if (!inboxes.has(phone)) {
    let v = { seq: 0, events: [] };
    try { v = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'inbox', phone + '.json'), 'utf8')); } catch { /* пусто */ }
    inboxes.set(phone, v);
  }
  return inboxes.get(phone);
}
const inboxSaveTimers = new Map();
function pushEvent(phone, ev) {
  const box = inbox(phone);
  ev.seq = ++box.seq;
  box.events.push(ev);
  if (box.events.length > INBOX_LIMIT) box.events.splice(0, box.events.length - INBOX_LIMIT);
  clearTimeout(inboxSaveTimers.get(phone));
  inboxSaveTimers.set(phone, setTimeout(() => fsp.writeFile(path.join(DATA_DIR, 'inbox', phone + '.json'), JSON.stringify(box)), 300));
  const s = sessions.get(phone);
  if (s) for (const res of s.clients) sse(res, ev);
}
function sse(res, ev) { res.write('id: ' + (ev.seq || 0) + '\nevent: ' + ev.type + '\ndata: ' + JSON.stringify(ev) + '\n\n'); }

/* ---------------- сессии WhatsApp ---------------- */
const sessions = new Map(); // phone → { phone, state, code, sock, clients:Set, sentIds:Set, name, loginSecret, lidToPn:Map }
let baileys = null;
async function lib() {
  if (!baileys) baileys = await import('@whiskeysockets/baileys');
  return baileys;
}
function session(phone) {
  if (!sessions.has(phone)) sessions.set(phone, { phone, state: 'closed', code: null, sock: null, clients: new Set(), sentIds: new Set(), name: null, loginSecret: null, lidToPn: new Map(), error: null });
  return sessions.get(phone);
}
function setState(s, state, extra) {
  s.state = state;
  Object.assign(s, extra || {});
  for (const res of s.clients) sse(res, { type: 'connection', state, name: s.name, phone: s.phone, error: s.error || null });
}
function finishLogin(s) {
  // аккаунт и токен создаются после успешной привязки
  if (!accounts[s.phone]) accounts[s.phone] = { phone: s.phone, createdAt: now() };
  const a = accounts[s.phone];
  a.name = s.name || a.name || null;
  a.linkedAt = now();
  if (s.loginSecret) {
    s.pendingToken = crypto.randomBytes(24).toString('base64url');
    a.tokenHash = hashToken(s.pendingToken);
  }
  saveAccounts();
}

async function connect(phone, { fresh = false } = {}) {
  const s = session(phone);
  if (MOCK) return mockConnect(s, fresh);
  const B = await lib();
  const authDir = path.join(DATA_DIR, 'auth', phone);
  if (fresh) await fsp.rm(authDir, { recursive: true, force: true });
  const { state, saveCreds } = await B.useMultiFileAuthState(authDir);
  let version;
  try { version = (await B.fetchLatestBaileysVersion()).version; } catch { version = undefined; }
  const pino = (await import('pino')).default;
  const sock = B.default({
    auth: state,
    version,
    logger: pino({ level: process.env.WA_LOG || 'warn' }),
    browser: B.Browsers.macOS('Chrome'),
    printQRInTerminal: false,
    markOnlineOnConnect: false,
    syncFullHistory: false,                    // старые чаты не переносим
    shouldSyncHistoryMessage: () => false,
    generateHighQualityLinkPreview: false
  });
  s.sock = sock;
  sock.ev.on('creds.update', saveCreds);

  let codeRequested = false;
  sock.ev.on('connection.update', async (u) => {
    const { connection, lastDisconnect, qr } = u;
    // QR приходит, когда сокет готов к привязке — в этот момент просим код по номеру
    if (qr && !state.creds.registered && !codeRequested) {
      codeRequested = true;
      try {
        const code = await sock.requestPairingCode(phone);
        setState(s, 'pairing', { code: code.match(/.{1,4}/g).join('-'), error: null });
        log('pairing code for', phone, s.code);
      } catch (e) {
        setState(s, 'error', { error: 'Не удалось получить код: ' + e.message });
      }
    }
    if (connection === 'open') {
      s.name = sock.user?.name || sock.user?.verifiedName || s.name;
      const wasPairing = s.state === 'pairing' || s.loginSecret;
      setState(s, 'open', { code: null, error: null });
      if (wasPairing) finishLogin(s);
      log('connected', phone, s.name || '');
    }
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      log('closed', phone, code);
      if (code === B.DisconnectReason.loggedOut) {
        await fsp.rm(authDir, { recursive: true, force: true });
        setState(s, 'loggedOut', { sock: null });
        return;
      }
      if (s.stopping) { setState(s, 'closed', { sock: null }); return; }
      // 515 после привязки, обрыв сети и т. п. — переподключаемся с теми же ключами
      if (state.creds.registered || code === B.DisconnectReason.restartRequired) {
        setState(s, 'reconnecting');
        setTimeout(() => connect(phone).catch((e) => log('reconnect failed', e.message)), 1500);
      } else {
        setState(s, 'error', { error: 'Привязка не завершена. Запросите новый код.', sock: null });
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;                    // только новые сообщения, без истории
    for (const m of messages) {
      try { await handleIncoming(s, m); } catch (e) { log('incoming error', e.message); }
    }
  });
  sock.ev.on('messages.update', (updates) => {
    for (const { key, update } of updates) {
      if (!key.fromMe || update.status == null) continue;
      const st = update.status >= 4 ? 'read' : update.status === 3 ? 'delivered' : update.status === 2 ? 'sent' : null;
      if (st) pushEvent(phone, { type: 'status', id: key.id, status: st, at: now() });
    }
  });
  sock.ev.on('lid-mapping.update', (arr) => {
    for (const x of [].concat(arr || [])) if (x?.lid && x?.pn) s.lidToPn.set(x.lid, x.pn);
  });
  return s;
}

/* ---------------- разбор входящих ---------------- */
function unwrap(msg) {
  let m = msg;
  for (let i = 0; i < 5 && m; i++) {
    const inner = m.ephemeralMessage?.message || m.viewOnceMessage?.message || m.viewOnceMessageV2?.message ||
      m.documentWithCaptionMessage?.message || m.editedMessage?.message;
    if (!inner) break;
    m = inner;
  }
  return m;
}
async function resolvePhone(s, key) {
  const B = MOCK ? null : await lib();
  const jid = key.remoteJid || '';
  if (jid.endsWith('@s.whatsapp.net')) return digitsOf(jid.split('@')[0].split(':')[0]);
  if (key.remoteJidAlt && key.remoteJidAlt.endsWith('@s.whatsapp.net')) return digitsOf(key.remoteJidAlt.split('@')[0]);
  if (s.lidToPn.has(jid)) return digitsOf(s.lidToPn.get(jid).split('@')[0]);
  try {
    const pn = await s.sock?.signalRepository?.lidMapping?.getPNForLID?.(jid);
    if (pn) return digitsOf(pn.split('@')[0].split(':')[0]);
  } catch { /* нет сопоставления */ }
  return B && B.isLidUser && B.isLidUser(jid) ? null : digitsOf(jid.split('@')[0]);
}
async function saveMedia(s, msg, ext) {
  const B = await lib();
  const buf = await B.downloadMediaMessage(msg, 'buffer', {}, { reuploadRequest: s.sock.updateMediaMessage });
  const name = crypto.randomBytes(10).toString('hex') + '.' + ext;
  await fsp.writeFile(path.join(DATA_DIR, 'media', name), buf);
  return name;
}
async function handleIncoming(s, m) {
  const jid = m.key.remoteJid || '';
  if (!jid || jid.endsWith('@g.us') || jid === 'status@broadcast' || jid.endsWith('@newsletter') || jid.endsWith('@broadcast')) return;
  if (m.key.fromMe && s.sentIds.has(m.key.id)) return;          // наше же сообщение из Nexus
  const msg = unwrap(m.message);
  if (!msg) return;
  const phone = await resolvePhone(s, m.key);
  const ev = { type: 'message', id: m.key.id, chatId: jid, phone, name: m.key.fromMe ? null : (m.pushName || null), fromMe: !!m.key.fromMe,
    at: new Date(Number(m.messageTimestamp || Date.now() / 1000) * 1000).toISOString(), kind: 'text', text: '' };
  if (msg.conversation || msg.extendedTextMessage) {
    ev.text = msg.conversation || msg.extendedTextMessage.text || '';
  } else if (msg.audioMessage) {
    ev.kind = msg.audioMessage.ptt ? 'voice' : 'audio';
    ev.seconds = msg.audioMessage.seconds || 0;
    ev.media = await saveMedia(s, m, 'ogg'); ev.mime = msg.audioMessage.mimetype;
  } else if (msg.ptvMessage || (msg.videoMessage && msg.videoMessage.ptv)) {
    const v = msg.ptvMessage || msg.videoMessage;
    ev.kind = 'video_note'; ev.seconds = v.seconds || 0;
    ev.media = await saveMedia(s, m, 'mp4'); ev.mime = v.mimetype;
    if (v.jpegThumbnail) ev.poster = 'data:image/jpeg;base64,' + Buffer.from(v.jpegThumbnail).toString('base64');
  } else if (msg.videoMessage) {
    ev.kind = 'video'; ev.seconds = msg.videoMessage.seconds || 0; ev.text = msg.videoMessage.caption || '';
    ev.media = await saveMedia(s, m, 'mp4'); ev.mime = msg.videoMessage.mimetype;
  } else if (msg.stickerMessage) {
    ev.kind = 'sticker'; ev.media = await saveMedia(s, m, 'webp'); ev.mime = 'image/webp';
  } else if (msg.imageMessage) {
    ev.kind = 'image'; ev.text = msg.imageMessage.caption || '';
    ev.media = await saveMedia(s, m, (msg.imageMessage.mimetype || 'image/jpeg').includes('png') ? 'png' : 'jpg'); ev.mime = msg.imageMessage.mimetype;
  } else if (msg.documentMessage) {
    const d = msg.documentMessage;
    ev.kind = 'file'; ev.fileName = d.fileName || 'файл'; ev.size = Number(d.fileLength || 0); ev.text = d.caption || '';
    ev.media = await saveMedia(s, m, (path.extname(ev.fileName).slice(1) || 'bin').replace(/[^\w]/g, '').slice(0, 8)); ev.mime = d.mimetype;
  } else if (msg.reactionMessage) {
    ev.kind = 'reaction'; ev.emoji = msg.reactionMessage.text; ev.targetId = msg.reactionMessage.key?.id;
  } else if (msg.locationMessage) {
    ev.text = '📍 Геопозиция: https://maps.google.com/?q=' + msg.locationMessage.degreesLatitude + ',' + msg.locationMessage.degreesLongitude;
  } else if (msg.contactMessage) {
    ev.text = '👤 Контакт: ' + (msg.contactMessage.displayName || '');
  } else if (msg.protocolMessage || msg.senderKeyDistributionMessage || msg.messageContextInfo && Object.keys(msg).length === 1) {
    return;                                                        // служебное
  } else {
    ev.text = '[сообщение этого типа пока не поддерживается в Nexus]';
  }
  pushEvent(s.phone, ev);
}

/* ---------------- отправка ---------------- */
function ffmpeg(args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args]);
    const out = []; let err = '';
    p.stdout.on('data', (c) => out.push(c));
    p.stderr.on('data', (c) => { err += c; });
    p.on('error', reject);
    p.on('close', (code) => code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(err || 'ffmpeg ' + code)));
    if (input) p.stdin.end(input); else p.stdin.end();
  });
}
let hasFfmpeg = null;
async function ffmpegOk() {
  if (hasFfmpeg === null) { try { await ffmpeg(['-version']); hasFfmpeg = true; } catch { hasFfmpeg = false; } }
  return hasFfmpeg;
}
/** Голосовое для WhatsApp должно быть OGG/Opus. Браузер пишет WebM/Opus — перекодируем. */
async function toOggOpus(buf, mime) {
  if (/ogg/.test(mime || '')) return buf;
  return ffmpeg(['-i', 'pipe:0', '-vn', '-ac', '1', '-c:a', 'libopus', '-b:a', '32k', '-f', 'ogg', 'pipe:1'], buf);
}
/** Кружок: квадрат 480×480 H.264 + AAC в MP4. */
async function toSquareMp4(buf) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'nx-'));
  const src = path.join(dir, 'in'), dst = path.join(dir, 'out.mp4');
  await fsp.writeFile(src, buf);
  try {
    await ffmpeg(['-y', '-i', src, '-vf', "crop='min(iw,ih)':'min(iw,ih)',scale=480:480", '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', dst]);
    return await fsp.readFile(dst);
  } finally { fsp.rm(dir, { recursive: true, force: true }); }
}

async function send(s, body) {
  const to = String(body.to || '');
  const jid = to.includes('@') ? to : digitsOf(to) + '@s.whatsapp.net';
  if (!/^\d{8,15}@s\.whatsapp\.net$/.test(jid) && !jid.endsWith('@lid')) throw httpError(400, 'Неверный номер получателя');
  const kind = body.kind || 'text';
  const data = body.data ? Buffer.from(String(body.data).replace(/^data:[^,]*,/, ''), 'base64') : null;
  if (kind !== 'text' && !data) throw httpError(400, 'Нет файла');
  if (MOCK) return mockSend(s, jid, body);
  if (!s.sock || s.state !== 'open') throw httpError(409, 'WhatsApp не подключён');
  if (jid.endsWith('@s.whatsapp.net')) {
    const [r] = await s.sock.onWhatsApp(jid).catch(() => [null]);
    if (r && r.exists === false) throw httpError(422, 'Этого номера нет в WhatsApp');
  }
  let content;
  if (kind === 'text') content = { text: String(body.text || '').slice(0, 65000) };
  else if (kind === 'voice') {
    if (await ffmpegOk()) content = { audio: await toOggOpus(data, body.mime), ptt: true, mimetype: 'audio/ogg; codecs=opus', seconds: body.seconds || undefined };
    else content = { audio: data, ptt: false, mimetype: body.mime || 'audio/webm' };
  } else if (kind === 'video_note') {
    content = (await ffmpegOk()) ? { video: await toSquareMp4(data), ptv: true, mimetype: 'video/mp4' } : { video: data, mimetype: body.mime || 'video/webm' };
  } else if (kind === 'sticker') content = { sticker: data, mimetype: 'image/webp' };
  else if (kind === 'image') content = { image: data, caption: body.text || undefined, mimetype: body.mime || 'image/jpeg' };
  else if (kind === 'file') content = { document: data, mimetype: body.mime || 'application/octet-stream', fileName: body.fileName || 'файл', caption: body.text || undefined };
  else throw httpError(400, 'Неизвестный тип сообщения');
  const sent = await s.sock.sendMessage(jid, content);
  s.sentIds.add(sent.key.id);
  if (s.sentIds.size > 5000) s.sentIds = new Set([...s.sentIds].slice(-2000));
  return { id: sent.key.id, status: 'sent', at: now() };
}

/* ---------------- режим без WhatsApp (WA_MOCK=1) ---------------- */
function mockConnect(s, fresh) {
  if (!fresh && accounts[s.phone]) { setTimeout(() => setState(s, 'open', { name: accounts[s.phone].name || 'Демо WhatsApp' }), 200); return s; }
  setTimeout(() => setState(s, 'pairing', { code: 'NXS1-' + String(Math.floor(1000 + Math.random() * 9000)) }), 300);
  setTimeout(() => { s.name = 'Демо WhatsApp'; setState(s, 'open', { code: null }); finishLogin(s); }, 3500);
  return s;
}
function mockSend(s, jid, body) {
  const id = 'MOCK' + crypto.randomBytes(6).toString('hex').toUpperCase();
  const phone = digitsOf(jid.split('@')[0]);
  setTimeout(() => pushEvent(s.phone, { type: 'status', id, status: 'delivered', at: now() }), 800);
  setTimeout(() => pushEvent(s.phone, { type: 'status', id, status: 'read', at: now() }), 2000);
  setTimeout(() => pushEvent(s.phone, { type: 'message', id: 'MOCKIN' + crypto.randomBytes(5).toString('hex'), chatId: jid, phone, name: 'Собеседник ' + phone.slice(-4),
    fromMe: false, at: now(), kind: 'text', text: 'Получил в WhatsApp: ' + (body.kind === 'text' ? String(body.text || '').slice(0, 80) : { voice: 'голосовое', video_note: 'кружок', sticker: 'стикер', image: 'фото', file: 'файл' }[body.kind]) }), 3200);
  return { id, status: 'sent', at: now() };
}

/* ---------------- HTTP ---------------- */
function httpError(status, message) { const e = new Error(message); e.status = status; return e; }
function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && (ALLOWED.includes('*') || ALLOWED.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }
}
function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(httpError(413, 'Файл слишком большой (до 30 МБ)')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(httpError(400, 'Неверный JSON')); } });
    req.on('error', reject);
  });
}
function auth(req, url) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('token');
  const a = accountByToken(token);
  if (!a) throw httpError(401, 'Нужно войти заново');
  return a;
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json',
  '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };

async function serveFile(res, file, cache) {
  const st = await fsp.stat(file).catch(() => null);
  if (!st || !st.isFile()) return false;
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache || 'no-cache' });
  fs.createReadStream(file).pipe(res);
  return true;
}

const routes = {
  'GET /api/wa/health': async () => ({ ok: true, mock: MOCK, ffmpeg: await ffmpegOk(), version: 1 }),

  // 1) Начать вход: { phone } → { loginSecret, state }. Код привязки приходит в /api/wa/login/status.
  'POST /api/wa/login': async (req) => {
    const body = await readBody(req);
    const phone = digitsOf(body.phone);
    if (!/^\d{10,15}$/.test(phone)) throw httpError(400, 'Укажите номер полностью, с кодом страны');
    const s = session(phone);
    if (s.sock && s.state === 'open' && !MOCK) throw httpError(409, 'Этот номер уже подключён. Выйдите на старом устройстве Nexus или отвяжите его в WhatsApp.');
    if (s.sock) { s.stopping = true; try { s.sock.end(); } catch { /* ignore */ } s.sock = null; s.stopping = false; }
    s.loginSecret = crypto.randomBytes(16).toString('hex');
    s.pendingToken = null; s.code = null; s.error = null; s.state = 'starting';
    await connect(phone, { fresh: true });
    return { loginSecret: s.loginSecret, state: s.state };
  },
  // 2) Опрос входа: ?phone=&secret= → { state, code } … { state:'open', token, name }
  'GET /api/wa/login/status': async (req, url) => {
    const phone = digitsOf(url.searchParams.get('phone'));
    const s = sessions.get(phone);
    if (!s || !s.loginSecret || s.loginSecret !== url.searchParams.get('secret')) throw httpError(404, 'Вход не найден — начните заново');
    const out = { state: s.state, code: s.code, error: s.error, name: s.name };
    if (s.state === 'open' && s.pendingToken) {
      out.token = s.pendingToken; out.phone = phone;
      out.since = inbox(phone).seq;                                // новый вход: старые события не досылаем
      s.pendingToken = null; s.loginSecret = null;                // токен отдаём один раз
    }
    return out;
  },
  'GET /api/wa/me': async (req, url) => {
    const a = auth(req, url), s = session(a.phone);
    return { phone: a.phone, name: s.name || a.name, state: s.state };
  },
  'POST /api/wa/send': async (req, url) => {
    const a = auth(req, url);
    const body = await readBody(req);
    return send(session(a.phone), body);
  },
  'GET /api/wa/check': async (req, url) => {
    const a = auth(req, url), s = session(a.phone), p = digitsOf(url.searchParams.get('phone'));
    if (MOCK) return { exists: true };
    if (!s.sock || s.state !== 'open') throw httpError(409, 'WhatsApp не подключён');
    const [r] = await s.sock.onWhatsApp(p + '@s.whatsapp.net').catch(() => [null]);
    return { exists: !!(r && r.exists) };
  },
  'POST /api/wa/logout': async (req, url) => {
    const a = auth(req, url), s = session(a.phone);
    s.stopping = true;
    try { if (s.sock && !MOCK) await s.sock.logout(); } catch { /* уже отвязан */ }
    s.sock = null;
    await fsp.rm(path.join(DATA_DIR, 'auth', a.phone), { recursive: true, force: true });
    delete accounts[a.phone]; await saveAccounts();
    setState(s, 'loggedOut'); s.stopping = false;
    return { ok: true };
  }
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  cors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  try {
    const route = routes[req.method + ' ' + url.pathname];
    if (route) return json(res, 200, await route(req, url));

    // поток событий: входящие, статусы доставки, состояние подключения
    if (req.method === 'GET' && url.pathname === '/api/wa/events') {
      const a = auth(req, url), s = session(a.phone);
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 3000\n\n');
      const since = Number(req.headers['last-event-id'] || url.searchParams.get('since') || 0);
      for (const ev of inbox(a.phone).events) if (ev.seq > since) sse(res, ev);
      sse(res, { type: 'connection', state: s.state, name: s.name || a.name, phone: a.phone });
      s.clients.add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 25000);
      req.on('close', () => { clearInterval(ping); s.clients.delete(res); });
      if (!s.sock && s.state !== 'open') connect(a.phone).catch((e) => log('connect error', e.message));
      return;
    }
    // медиа из входящих (доступ по токену)
    if (req.method === 'GET' && url.pathname.startsWith('/api/wa/media/')) {
      auth(req, url);
      const name = path.basename(url.pathname);
      if (!/^[a-f0-9]{20}\.[a-z0-9]{1,8}$/.test(name) || !(await serveFile(res, path.join(DATA_DIR, 'media', name), 'private, max-age=31536000'))) throw httpError(404, 'Нет файла');
      return;
    }
    // фронтенд Nexus
    if (STATIC_DIR && req.method === 'GET' && !url.pathname.startsWith('/api/')) {
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/') rel = '/index.html';
      const file = path.resolve(STATIC_DIR, '.' + rel);
      const inside = file.startsWith(STATIC_DIR + path.sep);
      const blocked = /^\/(server|\.git|node_modules)(\/|$)/.test(rel) || /\/\./.test(rel);
      if (inside && !blocked && await serveFile(res, file)) return;
    }
    throw httpError(404, 'Не найдено');
  } catch (e) {
    if (!e.status) log('error', req.method, url.pathname, e.stack || e.message);
    if (!res.headersSent) json(res, e.status || 500, { error: e.status ? e.message : 'Ошибка сервера: ' + e.message });
  }
});

server.listen(PORT, HOST, () => {
  log(`Nexus WhatsApp server: http://localhost:${PORT}${MOCK ? '  (режим имитации WA_MOCK=1)' : ''}`);
  // восстановить ранее привязанные номера
  for (const phone of Object.keys(accounts)) {
    if (MOCK || fs.existsSync(path.join(DATA_DIR, 'auth', phone, 'creds.json'))) connect(phone).catch((e) => log('restore failed', phone, e.message));
  }
});
