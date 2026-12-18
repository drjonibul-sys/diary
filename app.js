'use strict';

/* ======================================================================
   Мысли — бумажный дневник в формате PWA
   Данные хранятся в IndexedDB на устройстве и пишутся только после ввода.
   ====================================================================== */

const APP_NAME = 'Мысли';
const APP_VERSION = '1.14.0';
const UPDATE_INTERVAL = 6 * 60 * 60 * 1000;

/* ---------- Даты ---------- */

const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const MOODS = [
  { id: 'joy', title: 'радостно' },
  { id: 'calm', title: 'спокойно' },
  { id: 'even', title: 'ровно' },
  { id: 'uneasy', title: 'тревожно' },
  { id: 'heavy', title: 'тяжело' }
];

const HINTS = [
  'Что хорошего случилось сегодня?',
  'За что благодарен?',
  'Что завтра сделаю иначе?',
  'Что я заметил вокруг?'
];

function pad2(number) {
  return String(number).padStart(2, '0');
}

function keyOf(date) {
  const value = date || new Date();
  return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
}

function dateOf(key) {
  const parts = String(key).split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function todayKey() {
  return keyOf(new Date());
}

function monthOf(key) {
  return String(key).slice(0, 7);
}

function currentMonth() {
  return monthOf(todayKey());
}

function shiftMonthKey(month, delta) {
  let parts = month.split('-').map(Number);
  let year = parts[0];
  let number = parts[1] + delta;
  while (number < 1) {
    number += 12;
    year -= 1;
  }
  while (number > 12) {
    number -= 12;
    year += 1;
  }
  return `${year}-${pad2(number)}`;
}

function monthTitle(month) {
  const parts = month.split('-').map(Number);
  return `${MONTHS_NOM[parts[1] - 1]} ${parts[0]}`;
}

function longDate(key) {
  const date = dateOf(key);
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS_GEN[date.getMonth()]}`;
}

function fullDate(key) {
  const date = dateOf(key);
  return `${date.getDate()} ${MONTHS_GEN[date.getMonth()]} ${date.getFullYear()}`;
}

function fullDay(key) {
  const date = dateOf(key);
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS_GEN[date.getMonth()]} ${date.getFullYear()}`;
}

function listDate(key) {
  const date = dateOf(key);
  if (date.getFullYear() === new Date().getFullYear()) {
    return longDate(key);
  }
  return fullDate(key);
}

function currentTime() {
  const date = new Date();
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function sameDayLastYear(key) {
  const date = dateOf(key);
  return keyOf(new Date(date.getFullYear() - 1, date.getMonth(), date.getDate()));
}

function addDaysKey(key, delta) {
  const date = dateOf(key);
  date.setDate(date.getDate() + delta);
  return keyOf(date);
}

function mondayOf(key) {
  const date = dateOf(key);
  const shift = (date.getDay() + 6) % 7;
  return addDaysKey(key, -shift);
}

function weekTitle(startKey) {
  const start = dateOf(startKey);
  const end = dateOf(addDaysKey(startKey, 6));
  const currentYear = new Date().getFullYear();

  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    const year = start.getFullYear() === currentYear ? '' : ` ${start.getFullYear()}`;
    return `Неделя \u00B7 ${start.getDate()}\u2013${end.getDate()} ${MONTHS_GEN[start.getMonth()]}${year}`;
  }

  const left = `${start.getDate()} ${MONTHS_GEN[start.getMonth()]}`
    + (start.getFullYear() === currentYear ? '' : ` ${start.getFullYear()}`);
  const right = `${end.getDate()} ${MONTHS_GEN[end.getMonth()]}`
    + (end.getFullYear() === currentYear ? '' : ` ${end.getFullYear()}`);
  return `Неделя \u00B7 ${left} \u2013 ${right}`;
}

function thoughtsWord(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'мысль';
  }
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) {
    return 'мысли';
  }
  return 'мыслей';
}

function daysWord(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'день';
  }
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) {
    return 'дня';
  }
  return 'дней';
}

/* ---------- Мелкие помощники ---------- */

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function esc(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

function uid() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

const ICON_PEN = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
const ICON_FEED = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14M5 12h14M5 17h9"/></svg>';
const ICON_CALENDAR = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/></svg>';
const ICON_SEARCH = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6"/><path d="M15.5 15.5L20 20"/></svg>';
const ICON_SETTINGS = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M4.5 7.5l2.5 1.5M17 15l2.5 1.5M4.5 16.5L7 15M17 9l2.5-1.5"/></svg>';
const ICON_SEARCH_SMALL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6"/><path d="M15.5 15.5L20 20"/></svg>';
const ICON_BOOKMARK = '<svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor"><path d="M6 4h12v16l-6-4-6 4z"/></svg>';

const TABS = [
  { id: 'today', title: 'Сегодня', icon: ICON_PEN },
  { id: 'feed', title: 'Лента', icon: ICON_FEED },
  { id: 'calendar', title: 'Календарь', icon: ICON_CALENDAR },
  { id: 'search', title: 'Поиск', icon: ICON_SEARCH },
  { id: 'settings', title: 'Настройки', icon: ICON_SETTINGS }
];

/* ---------- Состояние ---------- */

const state = {
  entries: {},
  view: 'today',
  tab: 'today',
  history: [],
  dayKey: null,
  tagName: null,
  calendarMonth: currentMonth(),
  weekStart: mondayOf(todayKey()),
  year: new Date().getFullYear(),
  calendarSelected: null,
  summaryMonth: currentMonth(),
  search: '',
  searchFrom: '',
  searchTo: '',
  searchMood: '',
  feedFilter: 'all',
  draft: null,
  hintIndex: 0,
  newTag: '',
  dayDraft: null,
  noteDraft: null,
  print: null,
  tagMenu: null,
  focusBind: null,
  weatherLoading: false,
  weatherError: null,
  backup: {
    supported: typeof window.showDirectoryPicker === 'function',
    handle: null,
    name: '',
    status: 'none',
    lastSavedAt: null
  },
  update: {
    checking: false,
    remote: null,
    available: false,
    checkedAt: null,
    lastCheckAt: 0,
    error: false
  },
  lock: {
    enabled: false,
    salt: '',
    hash: '',
    iterations: 150000,
    faceId: false,
    credentialId: '',
    faceIdAvailable: false,
    locked: false,
    busy: false,
    autoTried: false
  },
  passcodeDraft: null,
  lockAttempt: '',
  lockError: '',
  restoreSheet: false,
  canCapture: false
};

/* ---------- Хранилище на устройстве ---------- */

const DB_NAME = 'mysli';
const DB_VERSION = 1;
let dbPromise = null;

function openDb() {
  if (dbPromise) {
    return dbPromise;
  }
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('meta')) {
        database.createObjectStore('meta');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function idbGet(key) {
  try {
    const database = await openDb();
    return await new Promise((resolve) => {
      const transaction = database.transaction('meta', 'readonly');
      const request = transaction.objectStore('meta').get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(undefined);
    });
  } catch (error) {
    return undefined;
  }
}

async function idbSet(key, value) {
  try {
    const database = await openDb();
    await new Promise((resolve) => {
      const transaction = database.transaction('meta', 'readwrite');
      transaction.objectStore('meta').put(value, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
      transaction.onabort = () => resolve();
    });
    return true;
  } catch (error) {
    return false;
  }
}

async function loadState() {
  const stored = await idbGet('entries');
  if (stored && typeof stored === 'object') {
    state.entries = stored;
    Object.keys(state.entries).forEach((key) => {
      normalizeEntry(state.entries[key]);
    });
  }

  const handle = await idbGet('backupDir');
  if (handle) {
    state.backup.handle = handle;
    state.backup.name = handle.name || '';
    state.backup.status = 'ready';
  }

  const lastCheck = await idbGet('lastUpdateCheck');
  if (typeof lastCheck === 'number') {
    state.update.lastCheckAt = lastCheck;
  }

  const lastBackup = await idbGet('lastBackupAt');
  if (typeof lastBackup === 'number') {
    state.backup.lastSavedAt = lastBackup;
  }

  const record = await idbGet('lock');
  if (record && record.hash && record.salt) {
    state.lock.enabled = !!record.enabled;
    state.lock.salt = record.salt;
    state.lock.hash = record.hash;
    state.lock.iterations = record.iterations || 150000;
    state.lock.faceId = !!record.faceId;
    state.lock.credentialId = record.credentialId || '';
    state.lock.locked = !!record.enabled;
    state.lock.autoTried = false;
  }
}

/* ---------- Код-пароль и Face ID ---------- */

const ICON_LOCK = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return bytes;
}

function bytesToBase64(bytes) {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return window.btoa(binary);
}

function base64ToBytes(text) {
  const binary = window.atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function hashPasscode(passcode, salt, iterations) {
  if (!window.crypto || !window.crypto.subtle) {
    return null;
  }
  try {
    const encoder = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      encoder.encode(passcode),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await window.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: base64ToBytes(salt),
        iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );
    return bytesToBase64(new Uint8Array(bits));
  } catch (error) {
    return null;
  }
}

function lockRecord() {
  const lock = state.lock;
  if (!lock.salt || !lock.hash) {
    return null;
  }
  return {
    enabled: !!lock.enabled,
    salt: lock.salt,
    hash: lock.hash,
    iterations: lock.iterations,
    faceId: !!lock.faceId,
    credentialId: lock.credentialId || ''
  };
}

async function persistLock() {
  await idbSet('lock', lockRecord());
}

async function verifyPasscode(passcode) {
  const lock = state.lock;
  if (!lock.salt || !lock.hash) {
    return false;
  }
  const hash = await hashPasscode(passcode, lock.salt, lock.iterations);
  return !!hash && hash === lock.hash;
}

async function saveNewPasscode(passcode) {
  const salt = bytesToBase64(randomBytes(16));
  const iterations = 150000;
  const hash = await hashPasscode(passcode, salt, iterations);
  if (!hash) {
    return false;
  }
  const lock = state.lock;
  lock.salt = salt;
  lock.hash = hash;
  lock.iterations = iterations;
  lock.enabled = true;
  await persistLock();
  return true;
}

async function clearLock() {
  const lock = state.lock;
  lock.enabled = false;
  lock.salt = '';
  lock.hash = '';
  lock.faceId = false;
  lock.credentialId = '';
  lock.locked = false;
  lock.busy = false;
  lock.autoTried = false;
  state.lockAttempt = '';
  state.lockError = '';
  await idbSet('lock', null);
}

function lockApp() {
  const lock = state.lock;
  if (!lock.enabled) {
    return;
  }
  lock.locked = true;
  lock.autoTried = false;
  lock.busy = false;
  state.passcodeDraft = null;
  state.lockAttempt = '';
  state.lockError = '';
  render();
}

function unlockApp() {
  const lock = state.lock;
  lock.locked = false;
  lock.autoTried = false;
  lock.busy = false;
  state.lockAttempt = '';
  state.lockError = '';
  render();
}

async function refreshFaceIdAvailability() {
  let available = false;
  try {
    if (window.PublicKeyCredential
      && typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
      available = await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
  } catch (error) {
    available = false;
  }

  if (available !== state.lock.faceIdAvailable) {
    state.lock.faceIdAvailable = available;
    if (state.view === 'settings' && !(state.lock.enabled && state.lock.locked)) {
      render();
    }
  }
}

async function enableFaceId() {
  const lock = state.lock;
  if (lock.busy) {
    return;
  }
  if (!lock.faceIdAvailable) {
    showToast('Face ID здесь недоступен — дневник открывается кодом-паролем.');
    render();
    return;
  }

  lock.busy = true;
  render();

  try {
    if (!navigator.credentials || typeof navigator.credentials.create !== 'function') {
      throw new Error('unsupported');
    }
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { name: APP_NAME },
        user: {
          id: randomBytes(16),
          name: 'mysli',
          displayName: APP_NAME
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 }
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred'
        },
        timeout: 60000,
        attestation: 'none'
      }
    });
    if (!credential) {
      throw new Error('cancelled');
    }
    lock.credentialId = bytesToBase64(new Uint8Array(credential.rawId));
    lock.faceId = true;
    lock.busy = false;
    await persistLock();
    showToast('Face ID подключён.');
  } catch (error) {
    lock.faceId = false;
    lock.credentialId = '';
    lock.busy = false;
    showToast('Face ID не подключён.');
  }

  render();
}

async function disableFaceId() {
  const lock = state.lock;
  lock.faceId = false;
  lock.credentialId = '';
  await persistLock();
  render();
}

async function unlockWithFaceId() {
  const lock = state.lock;
  if (lock.busy) {
    return;
  }
  if (!lock.faceId || !lock.credentialId) {
    return;
  }
  lock.busy = true;
  state.lockError = '';
  render();

  try {
    if (!navigator.credentials || typeof navigator.credentials.get !== 'function') {
      throw new Error('unsupported');
    }
    const credential = await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        allowCredentials: [{
          type: 'public-key',
          id: base64ToBytes(lock.credentialId),
          transports: ['internal']
        }],
        userVerification: 'required',
        timeout: 60000
      }
    });
    lock.busy = false;
    if (credential) {
      unlockApp();
    } else {
      state.lockError = 'Face ID не подтвердил личность — введите код-пароль.';
      render();
    }
  } catch (error) {
    lock.busy = false;
    state.lockError = 'Face ID не подтвердил личность — введите код-пароль.';
    render();
  }
}

function autoFaceId() {
  const lock = state.lock;
  if (lock.busy || lock.autoTried) {
    return;
  }
  if (!lock.faceId || !lock.credentialId) {
    return;
  }
  if (!lock.locked) {
    return;
  }
  lock.autoTried = true;
  window.setTimeout(() => {
    if (state.lock.enabled && state.lock.locked) {
      unlockWithFaceId();
    }
  }, 350);
}

async function unlockWithPasscode() {
  const lock = state.lock;
  if (lock.busy) {
    return;
  }
  lock.busy = true;
  state.lockError = '';
  render();

  const ok = await verifyPasscode(String(state.lockAttempt || '').trim());
  lock.busy = false;

  if (ok) {
    unlockApp();
  } else {
    state.lockAttempt = '';
    state.lockError = 'Неверный код-пароль.';
    state.focusBind = 'lockInput';
    render();
  }
}

function openPasscode(purpose) {
  state.passcodeDraft = {
    purpose,
    step: purpose === 'set' ? 'first' : 'current',
    value: '',
    first: '',
    error: ''
  };
  state.focusBind = 'passcode';
  render();
}

async function passcodeNext() {
  const draft = state.passcodeDraft;
  if (!draft) {
    return;
  }
  const value = String(draft.value || '').trim();

  if (!/^\d{4,8}$/.test(value)) {
    draft.error = 'Код-пароль — от 4 до 8 цифр.';
    state.focusBind = 'passcode';
    render();
    return;
  }

  if (draft.purpose === 'remove') {
    const ok = await verifyPasscode(value);
    if (!ok) {
      draft.value = '';
      draft.error = 'Неверный код-пароль.';
      state.focusBind = 'passcode';
      render();
      return;
    }
    await clearLock();
    state.passcodeDraft = null;
    showToast('Замок снят.');
    render();
    return;
  }

  if (draft.purpose === 'change' && draft.step === 'current') {
    const ok = await verifyPasscode(value);
    if (!ok) {
      draft.value = '';
      draft.error = 'Неверный код-пароль.';
      state.focusBind = 'passcode';
      render();
      return;
    }
    draft.step = 'first';
    draft.value = '';
    draft.first = '';
    draft.error = '';
    state.focusBind = 'passcode';
    render();
    return;
  }

  if (draft.step === 'first') {
    draft.first = value;
    draft.step = 'second';
    draft.value = '';
    draft.error = '';
    state.focusBind = 'passcode';
    render();
    return;
  }

  if (value !== draft.first) {
    draft.step = 'first';
    draft.first = '';
    draft.value = '';
    draft.error = 'Коды не совпали — задайте код-пароль заново.';
    state.focusBind = 'passcode';
    render();
    return;
  }

  const saved = await saveNewPasscode(value);
  if (!saved) {
    draft.value = '';
    draft.error = 'Не удалось сохранить код-пароль — нужен защищённый адрес (https).';
    state.focusBind = 'passcode';
    render();
    return;
  }

  state.passcodeDraft = null;
  state.lock.locked = false;
  state.lockError = '';
  state.lockAttempt = '';
  showToast('Код-пароль задан, замок включён.');
  render();
}

/* Сохранение данных на устройстве — только после ввода новой информации. */
async function persist() {
  await idbSet('entries', state.entries);
  if (state.backup.handle) {
    await writeBackup(false);
  }
}

/* ---------- Записи ---------- */

function newEntry(key) {
  return {
    date: key,
    title: '',
    text: '',
    mood: '',
    important: false,
    weather: { temperature: null, condition: '', manual: false },
    tags: [],
    photos: [],
    notes: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function newThought() {
  return {
    id: uid(),
    time: currentTime(),
    title: '',
    text: '',
    tags: [],
    photos: [],
    createdAt: Date.now()
  };
}

function isThoughtEmpty(thought) {
  if (!thought) {
    return true;
  }
  return String(thought.title || '').trim() === ''
    && String(thought.text || '').trim() === ''
    && !(thought.tags && thought.tags.length)
    && !(thought.photos && thought.photos.length);
}

function sortedThoughts(entry) {
  return (entry.thoughts || []).slice().sort((left, right) => {
    const byTime = String(left.time || '').localeCompare(String(right.time || ''));
    if (byTime !== 0) {
      return byTime;
    }
    return (left.createdAt || 0) - (right.createdAt || 0);
  });
}

/* Все темы дня — из его мыслей. */
function entryTags(entry) {
  const all = [];
  (entry.thoughts || []).forEach((thought) => {
    (thought.tags || []).forEach((tag) => {
      all.push(tag);
    });
  });
  return sortedTags(uniqueTags(all));
}

function isEmpty(entry) {
  if (!entry) {
    return true;
  }
  const weather = entry.weather || {};
  const hasWeather = weather.temperature !== null && weather.temperature !== undefined && weather.temperature !== ''
    || String(weather.condition || '').trim() !== '';
  const hasThought = (entry.thoughts || []).some((thought) => !isThoughtEmpty(thought));
  return String(entry.title || '').trim() === ''
    && !hasThought
    && !(entry.notes && entry.notes.length)
    && !entry.mood
    && !entry.important
    && !hasWeather;
}

/* Старые записи с одним текстом на день превращаются в одну мысль дня. */
function normalizeEntry(entry) {
  if (!entry || typeof entry !== 'object') {
    return entry;
  }

  if (!Array.isArray(entry.thoughts)) {
    entry.thoughts = [];
  }
  if (!Array.isArray(entry.notes)) {
    entry.notes = [];
  }
  if (!entry.weather || typeof entry.weather !== 'object') {
    entry.weather = { temperature: null, condition: '', manual: false };
  }

  const legacyText = String(entry.text || '');
  const legacyTags = Array.isArray(entry.tags) ? entry.tags : [];
  const legacyPhotos = Array.isArray(entry.photos) ? entry.photos : [];

  if (entry.thoughts.length === 0 && (legacyText.trim() || legacyTags.length || legacyPhotos.length)) {
    const created = entry.createdAt ? new Date(entry.createdAt) : dateOf(entry.date);
    entry.thoughts.push({
      id: 'legacy-' + entry.date,
      time: `${pad2(created.getHours())}:${pad2(created.getMinutes())}`,
      title: '',
      text: legacyText,
      tags: legacyTags.slice(),
      photos: legacyPhotos.slice(),
      createdAt: entry.createdAt || Date.now()
    });
  }

  delete entry.text;
  delete entry.tags;
  delete entry.photos;
  return entry;
}

function sortedTags(tags) {
  return (tags || []).slice().sort((left, right) => left.localeCompare(right, 'ru', { sensitivity: 'base' }));
}

function sortNotes(notes) {
  return (notes || []).slice().sort((left, right) => String(left.time).localeCompare(String(right.time)));
}

function uniqueTags(tags) {
  const seen = {};
  const result = [];
  (tags || []).forEach((raw) => {
    const cleaned = String(raw || '').replace(/#/g, '').trim();
    if (!cleaned) {
      return;
    }
    const key = cleaned.toLowerCase();
    if (seen[key]) {
      return;
    }
    seen[key] = true;
    result.push(cleaned);
  });
  return result;
}

function normalizeTemp(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const number = typeof value === 'number' ? value : parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(number) ? number : null;
}

function weatherSummary(entry) {
  const weather = entry.weather || {};
  const condition = String(weather.condition || '').trim();
  const temperature = normalizeTemp(weather.temperature);
  if (temperature !== null) {
    const value = `\u00B0`;
    return condition ? `${Math.round(temperature)}${value}, ${condition}` : `${Math.round(temperature)}${value}`;
  }
  return condition;
}

function moodTitle(moodId) {
  const mood = MOODS.find((item) => item.id === moodId);
  return mood ? mood.title : '';
}

function metaLine(entry) {
  const parts = [];
  const mood = moodTitle(entry.mood);
  if (mood) {
    parts.push(mood);
  }
  const weather = weatherSummary(entry);
  if (weather) {
    parts.push(weather);
  }
  return parts.join('  \u00B7  ');
}

function rowMeta(entry) {
  const parts = [];
  const mood = moodTitle(entry.mood);
  if (mood) {
    parts.push(mood);
  }
  const tags = entryTags(entry);
  if (tags.length) {
    parts.push(tags.map((tag) => `#${tag}`).join('  '));
  }
  return parts.join('  \u00B7  ');
}

function previewText(entry) {
  const thoughts = sortedThoughts(entry).filter((thought) => !isThoughtEmpty(thought));
  for (const thought of thoughts) {
    const text = String(thought.text || '').trim();
    if (text) {
      return text;
    }
    const title = String(thought.title || '').trim();
    if (title) {
      return title;
    }
  }
  const note = sortNotes(entry.notes)[0];
  return note ? String(note.text || '').trim() : '';
}

function writtenEntries() {
  return Object.values(state.entries)
    .filter((entry) => entry && !isEmpty(entry))
    .sort((left, right) => right.date.localeCompare(left.date));
}

function hintForDate(key) {
  const date = dateOf(key);
  const start = new Date(date.getFullYear(), 0, 1);
  const dayOfYear = Math.round((date - start) / 86400000) + 1;
  return HINTS[(dayOfYear - 1) % HINTS.length];
}

/* ---------- Погода (Open-Meteo) ---------- */

function weatherText(code) {
  const map = {
    0: 'ясно',
    1: 'почти ясно',
    2: 'переменная облачность',
    3: 'пасмурно',
    45: 'туман',
    48: 'туман',
    51: 'морось',
    53: 'морось',
    55: 'морось',
    56: 'ледяная морось',
    57: 'ледяная морось',
    61: 'дождь',
    63: 'дождь',
    65: 'дождь',
    66: 'ледяной дождь',
    67: 'ледяной дождь',
    71: 'снег',
    73: 'снег',
    75: 'снег',
    77: 'снежная крупа',
    80: 'ливень',
    81: 'ливень',
    82: 'ливень',
    85: 'снегопад',
    86: 'снегопад',
    95: 'гроза',
    96: 'гроза с градом',
    99: 'гроза с градом'
  };
  return map[code] || 'погода без описания';
}

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      maximumAge: 600000,
      timeout: 15000
    });
  });
}

async function fetchWeather() {
  if (!state.dayDraft || state.weatherLoading) {
    return;
  }
  state.weatherLoading = true;
  state.weatherError = null;
  render();

  try {
    const position = await getPosition();
    const url = 'https://api.open-meteo.com/v1/forecast?latitude='
      + position.coords.latitude.toFixed(4)
      + '&longitude=' + position.coords.longitude.toFixed(4)
      + '&current=temperature_2m,weather_code&timezone=auto';
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('bad');
    }
    const data = await response.json();
    if (!state.dayDraft) {
      return;
    }
    state.dayDraft.weather = {
      temperature: data.current.temperature_2m,
      condition: weatherText(data.current.weather_code),
      manual: false
    };
  } catch (error) {
    state.weatherError = error && error.code === 1
      ? 'Нет доступа к геопозиции — погоду можно вписать вручную.'
      : 'Не удалось определить погоду — можно вписать вручную.';
  }

  state.weatherLoading = false;
  render();
}

/* ---------- Резервная копия в папку пользователя ---------- */

function backupPayload() {
  return JSON.stringify({
    app: APP_NAME,
    version: APP_VERSION,
    savedAt: new Date().toISOString(),
    entries: state.entries
  }, null, 2);
}

async function pickBackupFolder() {
  if (!state.backup.supported) {
    download('mysli-backup.json', backupPayload(), 'application/json');
    showToast('Папку здесь выбрать нельзя — копия скачалась файлом.');
    return;
  }
  try {
    const handle = await window.showDirectoryPicker({ id: 'mysli-backup', mode: 'readwrite' });
    state.backup.handle = handle;
    state.backup.name = handle.name || '';
    state.backup.status = 'ready';
    await idbSet('backupDir', handle);
    const saved = await writeBackup(false);
    showToast(saved
      ? `Копия сохраняется в папку «${handle.name}»`
      : 'Папка выбрана, но записать копию не удалось.');
  } catch (error) {
    /* выбор папки отменён */
  }
  render();
}

async function writeBackup(promptForPermission) {
  const handle = state.backup.handle;
  if (!handle) {
    return false;
  }
  try {
    let permission = await handle.queryPermission({ mode: 'readwrite' });
    if (permission !== 'granted' && promptForPermission) {
      permission = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (permission !== 'granted') {
      state.backup.status = 'permission';
      return false;
    }
    const file = await handle.getFileHandle('mysli-backup.json', { create: true });
    const writable = await file.createWritable();
    await writable.write(backupPayload());
    await writable.close();
    state.backup.status = 'ready';
    state.backup.lastSavedAt = Date.now();
    idbSet('lastBackupAt', state.backup.lastSavedAt);
    return true;
  } catch (error) {
    state.backup.status = 'error';
    return false;
  }
}

async function backupNow() {
  if (!state.backup.handle) {
    await pickBackupFolder();
    return;
  }
  const saved = await writeBackup(true);
  showToast(saved ? `Копия сохранена в папку «${state.backup.name}»` : 'Записать копию не удалось.');
  render();
}

function backupStatusText() {
  const backup = state.backup;
  if (!backup.supported && !backup.handle) {
    return 'Здесь папку выбрать нельзя. Копия скачается файлом по кнопке.';
  }
  if (!backup.handle) {
    return 'Папка не выбрана. Копия сохраняется в неё при каждой записи.';
  }
  const when = backup.lastSavedAt ? ` Последняя копия: ${new Date(backup.lastSavedAt).toLocaleString('ru-RU')}.` : '';
  if (backup.status === 'permission') {
    return `Папка «${backup.name}»: нужно разрешение на запись в неё.${when}`;
  }
  if (backup.status === 'error') {
    return `Папка «${backup.name}»: записать копию не удалось.${when}`;
  }
  return `Папка «${backup.name}»: копия обновляется при каждой записи.${when}`;
}

/* ---------- Обновления с репозитория ---------- */

function compareVersions(left, right) {
  const a = String(left || '0').split('.').map((part) => parseInt(part, 10) || 0);
  const b = String(right || '0').split('.').map((part) => parseInt(part, 10) || 0);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const first = a[index] || 0;
    const second = b[index] || 0;
    if (first !== second) {
      return first > second ? 1 : -1;
    }
  }
  return 0;
}

async function checkUpdate(manual) {
  if (state.update.checking) {
    return;
  }
  state.update.checking = true;
  state.update.error = false;
  if (manual) {
    render();
  }

  try {
    const response = await fetch(`version.json?ts=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error('bad');
    }
    const data = await response.json();
    state.update.remote = data.version || null;
    state.update.available = !!data.version && compareVersions(data.version, APP_VERSION) > 0;
    state.update.checkedAt = Date.now();
    state.update.lastCheckAt = Date.now();
    state.update.error = false;
    idbSet('lastUpdateCheck', state.update.lastCheckAt);
  } catch (error) {
    state.update.error = true;
  }

  state.update.checking = false;
  if (manual || (state.view === 'settings' && !state.draft && !state.noteDraft)) {
    render();
  }
}

function checkUpdateSoon(manual) {
  if (manual) {
    checkUpdate(true);
    return;
  }
  if (Date.now() - state.update.lastCheckAt < UPDATE_INTERVAL) {
    return;
  }
  checkUpdate(false);
}

async function applyUpdate() {
  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        await registration.update();
        if (registration.waiting) {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    }
  } catch (error) {
    /* перезагрузимся в любом случае */
  }
  window.setTimeout(() => window.location.reload(), 500);
}

function updateStatusText() {
  const update = state.update;
  if (update.checking) {
    return 'Проверяем обновление…';
  }
  if (update.error) {
    return 'Проверить обновление не удалось — нет связи.';
  }
  if (update.available && update.remote) {
    return `Доступно обновление ${update.remote}.`;
  }
  if (update.checkedAt) {
    return `Обновлений нет. Проверено ${new Date(update.checkedAt).toLocaleString('ru-RU')}.`;
  }
  return 'Проверка обновлений идёт при открытии приложения.';
}

/* ---------- Сервис-воркер ---------- */

function registerSW() {
  if (!('serviceWorker' in navigator)) {
    return;
  }
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) {
      return;
    }
    reloading = true;
    window.location.reload();
  });

  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
    .then((registration) => registration.update().catch(() => {}))
    .catch(() => {});
}

/* ---------- Уведомления ---------- */

let toastTimer = null;

function showToast(text) {
  const toast = document.getElementById('toast');
  if (!toast) {
    return;
  }
  toast.textContent = text;
  toast.hidden = false;
  if (toastTimer) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    toast.hidden = true;
  }, 3200);
}

/* ---------- Навигация ---------- */

function snapshot() {
  return {
    view: state.view,
    tab: state.tab,
    dayKey: state.dayKey,
    tagName: state.tagName,
    calendarMonth: state.calendarMonth,
    calendarSelected: state.calendarSelected,
    summaryMonth: state.summaryMonth,
    search: state.search,
    searchFrom: state.searchFrom,
    searchTo: state.searchTo,
    searchMood: state.searchMood,
    feedFilter: state.feedFilter,
    tagMenu: state.tagMenu
  };
}

function pushHistory() {
  state.history.push(snapshot());
}

function scrollTop() {
  const content = document.getElementById('content');
  if (content) {
    content.scrollTop = 0;
  }
}

function switchTab(id) {
  state.history = [];
  state.tab = id;
  state.view = id;
  state.draft = null;
  state.noteDraft = null;
  state.tagMenu = null;
  state.print = null;
  if (id === 'search') {
    state.focusBind = 'search';
  }
  render();
  scrollTop();
  if (id === 'settings') {
    checkUpdateSoon(true);
  }
}

function openDay(key) {
  pushHistory();
  state.dayKey = key;
  state.view = 'day';
  render();
  scrollTop();
}

function openTag(name) {
  pushHistory();
  state.tagName = name;
  state.view = 'tag';
  render();
  scrollTop();
}

function openSummary(month) {
  pushHistory();
  state.summaryMonth = month;
  state.view = 'summary';
  render();
  scrollTop();
}

function openWeek(dateKey) {
  pushHistory();
  state.weekStart = mondayOf(dateKey && validDayKey(dateKey) ? dateKey : todayKey());
  state.view = 'week';
  render();
  scrollTop();
}

function openYear(year) {
  pushHistory();
  const target = Number(year);
  state.year = Number.isFinite(target) && target > 1900 ? target : new Date().getFullYear();
  state.view = 'year';
  render();
  scrollTop();
}

function back() {
  const previous = state.history.pop();
  if (!previous) {
    state.view = state.tab;
    render();
    return;
  }
  Object.assign(state, previous);
  render();
  scrollTop();
}

/* ---------- Общие куски разметки ---------- */

/* Одна мысль дня: время и темы сверху, заголовок, текст и фотографии. */
function thoughtCard(entry, thought) {
  const title = String(thought.title || '').trim();
  const text = String(thought.text || '').trim();
  const tags = sortedTags(thought.tags || []);
  let html = '<div class="card thought-card">';

  html += '<div class="thought-head">';
  if (thought.time) {
    html += `<span class="thought-time">${esc(thought.time)}</span>`;
  }
  if (tags.length) {
    html += '<span class="thought-tags">'
      + tags.map((tag) => `<button class="thought-tag" data-action="open-tag" data-tag="${esc(tag)}">#${esc(tag)}</button>`).join('')
      + '</span>';
  }
  html += '</div>';

  html += `<button class="thought-body" data-action="edit-thought" data-date="${esc(entry.date)}" data-thought="${esc(thought.id)}">`;
  if (title) {
    html += `<span class="thought-title">${esc(title)}</span>`;
  }
  html += `<span class="entry-text${text ? '' : ' faint'}">${esc(text || 'Текст пока не написан.')}</span>`;
  html += '</button>';

  if (thought.photos && thought.photos.length) {
    html += '<div class="photo-strip">'
      + thought.photos.map((photo) => `<img class="photo" src="${esc(photo.src)}" alt="Фото дня">`).join('')
      + '</div>';
  }

  html += '</div>';
  return html;
}

function thoughtsBlock(entry) {
  return sortedThoughts(entry)
    .filter((thought) => !isThoughtEmpty(thought))
    .map((thought) => thoughtCard(entry, thought))
    .join('');
}

/* Строка «настроение · погода» с тихой правкой дня. */
function dayMetaRow(entry, key) {
  const meta = entry ? metaLine(entry) : '';
  return `<div class="meta-row">
      ${meta ? `<span>${esc(meta)}</span>` : ''}
      <button class="link small" data-action="edit-day-details" data-date="${esc(key)}">${meta ? 'изменить' : 'Настроение и погода'}</button>
    </div>`;
}

function notesList(entry, clickable) {
  const notes = sortNotes(entry.notes);
  if (!notes.length) {
    return '';
  }
  return '<div class="notes">' + notes.map((note, index) => {
    const hasText = String(note.text || '').trim() !== '';
    const inner = `<span class="note-time">${esc(note.time)}</span>`
      + `<span class="note-text${hasText ? '' : ' faint'}">${esc(hasText ? note.text : 'Заметка без текста.')}</span>`;
    const row = clickable
      ? `<button class="note-row" data-action="edit-note" data-date="${esc(entry.date)}" data-note="${esc(note.id)}">${inner}</button>`
      : `<div class="note-row">${inner}</div>`;
    return row + (index < notes.length - 1 ? '<div class="hairline"></div>' : '');
  }).join('') + '</div>';
}

function tagChips(tags) {
  return '<div class="chips" style="margin-top:14px">'
    + tags.map((tag) => `<button class="chip link-chip" data-action="open-tag" data-tag="${esc(tag)}">#${esc(tag)}</button>`).join('')
    + '</div>';
}

function yearAgoCard(entry) {
  const title = String(entry.title || '').trim();
  const text = title || previewText(entry);
  return `<button class="card year-card" data-action="open-day" data-date="${esc(entry.date)}">
      <span class="caption">ГОД НАЗАД</span>
      <span class="row-date">${esc(longDate(entry.date))}${entry.important ? ' ' + ICON_BOOKMARK : ''}</span>
      <span class="year-text">${esc(text)}</span>
    </button>`;
}

function emptyCard(main, detail) {
  return `<div class="empty-card">
      <p>${esc(main)}</p>
      <p class="faint">${esc(detail)}</p>
    </div>`;
}

/* ---------- «Вспомнить день» ---------- */

/** Прошлые дни не младше месяца назад — из них и выбирается день. */
function rememberCandidates() {
  const today = dateOf(todayKey());
  const year = today.getFullYear();
  const month = today.getMonth();
  const lastDay = new Date(year, month, 0).getDate();
  const cutoffKey = keyOf(new Date(year, month - 1, Math.min(today.getDate(), lastDay)));
  return writtenEntries()
    .filter((entry) => entry.date <= cutoffKey)
    .slice()
    .sort((left, right) => left.date.localeCompare(right.date));
}

function hashString(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Случайный прошлый день: свой для каждого дня и не повторяет вчерашний. */
function rememberEntry() {
  const candidates = rememberCandidates();
  if (!candidates.length) {
    return null;
  }

  const seed = (dayKey) => hashString(dayKey) % candidates.length;
  let index = seed(todayKey());

  if (candidates.length > 1) {
    const yesterdayIndex = seed(addDaysKey(todayKey(), -1));
    if (index === yesterdayIndex) {
      index = (index + 1) % candidates.length;
    }
  }

  return state.entries[candidates[index].date] || null;
}

function rememberCard(entry) {
  const preview = previewText(entry);
  return `<button class="card year-card" data-action="open-day" data-date="${esc(entry.date)}">
      <span class="caption">ВСПОМНИТЬ ДЕНЬ</span>
      <span class="row-date">${esc(longDate(entry.date))}${entry.important ? ' ' + ICON_BOOKMARK : ''}</span>
      <span class="year-text">${esc(preview || 'Текст пока не написан.')}</span>
    </button>`;
}

function entryRow(entry, options) {
  const showsMeta = !options || options.showsMeta !== false;
  const title = String(entry.title || '').trim();
  const preview = previewText(entry);
  let inner = `<span class="row-date">${esc(listDate(entry.date))}${entry.important ? ' ' + ICON_BOOKMARK : ''}</span>`;
  if (title) {
    inner += `<span class="row-title">${esc(title)}</span>`;
  }
  if (preview) {
    inner += `<span class="row-preview">${esc(preview)}</span>`;
  }
  if (showsMeta) {
    const meta = rowMeta(entry);
    if (meta) {
      inner += `<span class="row-meta">${esc(meta)}</span>`;
    }
  }
  return `<button class="row" data-action="open-day" data-date="${esc(entry.date)}">${inner}</button>`;
}

/* ---------- Серия дней подряд ---------- */

/** Дни подряд с записями, заканчивая сегодняшним или вчерашним днём. */
function streakCount() {
  let key = todayKey();
  if (!(state.entries[key] && !isEmpty(state.entries[key]))) {
    key = addDaysKey(key, -1);
  }
  let count = 0;
  while (state.entries[key] && !isEmpty(state.entries[key])) {
    count += 1;
    key = addDaysKey(key, -1);
  }
  return count;
}

/* ---------- Экран «Сегодня» ---------- */

function todayView() {
  const key = todayKey();
  const entry = state.entries[key];
  const has = entry && !isEmpty(entry);
  const parts = [];

  parts.push(`<div class="row-date">${esc(longDate(key))}`
    + (has && entry.important
      ? `<span class="dot-sep"></span><span class="mark">${ICON_BOOKMARK} важный день</span>`
      : '')
    + '<button class="link small week-link" data-action="open-week">Неделя</button>'
    + '</div>');

  const streak = streakCount();
  if (streak >= 2) {
    parts.push(`<div class="streak"><span class="streak-num">${streak}</span> ${esc(daysWord(streak))} подряд</div>`);
  }

  const title = has ? String(entry.title || '').trim() : '';
  parts.push(`<h1 class="headline${title ? '' : ' muted'}">${esc(title || 'Что запомнилось сегодня?')}</h1>`);

  if (has) {
    parts.push(thoughtsBlock(entry));
    if (entry.notes && entry.notes.length) {
      parts.push(notesList(entry, true));
    }
    parts.push(dayMetaRow(entry, key));
    const yearEntry = state.entries[sameDayLastYear(key)];
    if (yearEntry && !isEmpty(yearEntry)) {
      parts.push(yearAgoCard(yearEntry));
    }
  } else {
    parts.push(emptyCard('Здесь появится запись сегодняшнего дня.', 'Одна мысль, наблюдение или итог — как получится.'));
  }

  const remembered = rememberEntry();
  if (remembered) {
    parts.push(rememberCard(remembered));
  }

  parts.push(`<div class="add-row">
      <button class="quiet-btn" data-action="add-thought" data-date="${esc(key)}">+ Добавить мысль</button>
      <button class="quiet-btn" data-action="add-note" data-date="${esc(key)}">+ Добавить заметку</button>
    </div>`);
  return `<div class="stack">${parts.join('')}</div>`;
}

function todayWriteBar() {
  return `<div class="writebar"><button class="primary" data-action="add-thought" data-date="${todayKey()}">Написать</button></div>`;
}

/* ---------- Лента ---------- */

function feedFilters() {
  return [{ id: 'all', title: 'Все' }, { id: 'important', title: 'Важные' }]
    .concat(MOODS.map((mood) => ({ id: `mood:${mood.id}`, title: mood.title })));
}

function filteredFeed(written) {
  if (state.feedFilter === 'important') {
    return written.filter((entry) => entry.important);
  }
  if (state.feedFilter.startsWith('mood:')) {
    const mood = state.feedFilter.slice(5);
    return written.filter((entry) => entry.mood === mood);
  }
  return written;
}

function feedEmptyText(written) {
  if (!written.length) {
    return 'Записи прошлых дней появятся здесь — от новых к старым.';
  }
  if (state.feedFilter === 'important') {
    return 'Важных дней пока нет.';
  }
  return 'Записей с таким настроением пока нет.';
}

function feedView() {
  const written = writtenEntries();
  let html = '';

  if (written.length) {
    html += '<div class="chips scroll">'
      + feedFilters().map((filter) => `<button class="chip${state.feedFilter === filter.id ? ' active' : ''}" data-action="feed-filter" data-filter="${esc(filter.id)}">${esc(filter.title)}</button>`).join('')
      + '</div>';
  }

  const list = filteredFeed(written);
  if (!list.length) {
    html += `<div class="empty">${esc(feedEmptyText(written))}</div>`;
  } else {
    html += list.map((entry, index) => entryRow(entry) + (index < list.length - 1 ? '<div class="hairline"></div>' : '')).join('');
  }

  return `<div class="stack">${html}</div>`;
}

/* ---------- Календарь ---------- */

function daysWithEntries() {
  const result = {};
  writtenEntries().forEach((entry) => {
    result[entry.date] = true;
  });
  return result;
}

function calendarView() {
  const month = state.calendarMonth;
  const parts = month.split('-').map(Number);
  const year = parts[0];
  const number = parts[1];
  const firstWeekday = (new Date(year, number - 1, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, number, 0).getDate();
  const cells = [];

  for (let index = 0; index < firstWeekday; index += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${year}-${pad2(number)}-${pad2(day)}`);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  const withEntries = daysWithEntries();
  const today = todayKey();
  const grid = cells.map((key) => {
    if (!key) {
      return '<span class="cal-cell empty"></span>';
    }
    const isToday = key === today;
    const isSelected = key === state.calendarSelected;
    const hasEntry = !!withEntries[key];
    return `<button class="cal-cell" data-action="cal-day" data-date="${key}">
        <span class="cal-num${isSelected ? ' selected' : ''}${isToday && !isSelected ? ' today' : ''}">${dateOf(key).getDate()}</span>
        <span class="cal-dot${hasEntry ? ' on' : ''}"></span>
      </button>`;
  }).join('');

  return `<div class="stack">
      <div class="cal-head">
        <button class="icon-btn" data-action="cal-shift" data-delta="-1" aria-label="Предыдущий месяц">\u2039</button>
        <div class="cal-title-wrap">
          <span class="cal-title">${esc(monthTitle(month))}</span>
          <span class="cal-links">
            <button class="link small" data-action="open-summary" data-month="${esc(month)}">Итоги</button>
            <button class="link small" data-action="open-week"${state.calendarSelected ? ` data-date="${esc(state.calendarSelected)}"` : ''}>Неделя</button>
            <button class="link small" data-action="open-year" data-year="${year}">Год</button>
            <button class="link small" data-action="calendar-today">Сегодня</button>
          </span>
        </div>
        <button class="icon-btn" data-action="cal-shift" data-delta="1" aria-label="Следующий месяц">\u203A</button>
      </div>
      <div class="cal-weekdays">${WEEKDAYS_SHORT.map((day) => `<span>${day}</span>`).join('')}</div>
      <div class="cal-grid" id="cal-grid">${grid}</div>
    </div>`;
}

/* ---------- Страница дня ---------- */

function dayView() {
  const key = state.dayKey;
  const entry = state.entries[key];
  const has = entry && !isEmpty(entry);
  const parts = [];

  parts.push(`<div class="page-head">
      <button class="link" data-action="back">\u2039 Назад</button>
      ${has ? `<button class="link" data-action="edit-day-details" data-date="${esc(key)}">О дне</button>` : ''}
    </div>`);

  parts.push(`<div class="row-date">${esc(fullDay(key))}`
    + (has && entry.important
      ? `<span class="dot-sep"></span><span class="mark">${ICON_BOOKMARK} важный день</span>`
      : '')
    + '</div>');

  if (has) {
    const title = String(entry.title || '').trim();
    if (title) {
      parts.push(`<h1 class="headline">${esc(title)}</h1>`);
    }
    parts.push(thoughtsBlock(entry));
    if (entry.notes && entry.notes.length) {
      parts.push(notesList(entry, true));
    }
    const meta = metaLine(entry);
    if (meta) {
      parts.push(`<div class="meta-block">${esc(meta)}</div>`);
    }
    parts.push(`<div class="add-row">
        <button class="quiet-btn" data-action="add-thought" data-date="${esc(key)}">+ Добавить мысль</button>
        <button class="quiet-btn" data-action="add-note" data-date="${esc(key)}">+ Добавить заметку</button>
      </div>`);
    parts.push(`<button class="quiet-btn danger" data-action="delete-day" data-date="${esc(key)}">Удалить день</button>`);
  } else {
    parts.push(emptyCard('В этот день записи нет.', 'Можно написать её задним числом — день сохранит дату.'));
    parts.push(`<button class="primary narrow" data-action="add-thought" data-date="${esc(key)}">Написать</button>`);
  }

  return `<div class="stack">${parts.join('')}</div>`;
}

/* ---------- Экран «Неделя» ---------- */

function weekView() {
  const start = state.weekStart || mondayOf(todayKey());
  const today = todayKey();
  const parts = [];

  parts.push(`<div class="cal-head">
      <button class="icon-btn" data-action="week-shift" data-delta="-1" aria-label="Предыдущая неделя">\u2039</button>
      <span class="cal-title">${esc(weekTitle(start))}</span>
      <button class="icon-btn" data-action="week-shift" data-delta="1" aria-label="Следующая неделя">\u203A</button>
    </div>`);

  parts.push(`<div class="page-head" style="margin-bottom:2px">
      <button class="link" data-action="back">\u2039 Назад</button>
      <span></span>
    </div>`);

  const rows = [];
  let hasAny = false;

  for (let offset = 0; offset < 7; offset += 1) {
    const key = addDaysKey(start, offset);
    const entry = state.entries[key];
    const has = entry && !isEmpty(entry);
    if (has) {
      hasAny = true;
    }

    const thoughts = has ? sortedThoughts(entry).filter((thought) => !isThoughtEmpty(thought)) : [];
    const count = thoughts.length;
    const mood = has ? moodTitle(entry.mood) : '';
    const preview = has ? previewText(entry) : '';
    const isToday = key === today;

    let inner = '<span class="week-row-head">';
    inner += `<span class="week-day">${esc(longDate(key))}</span>`;
    if (isToday) {
      inner += '<span class="week-dot"></span>';
    }
    if (mood) {
      inner += `<span class="week-mood">${esc(mood)}</span>`;
    } else if (has && entry.important) {
      inner += '<span class="week-dot"></span>';
    }
    inner += '</span>';

    if (count > 0) {
      inner += `<span class="week-count">${count} ${esc(thoughtsWord(count))}</span>`;
    }
    if (preview) {
      inner += `<span class="week-preview">${esc(preview)}</span>`;
    }

    rows.push(`<button class="week-row" data-action="open-day" data-date="${esc(key)}">${inner}</button>`);
  }

  if (!hasAny) {
    parts.push('<div class="empty">На этой неделе записей нет.</div>');
  } else {
    parts.push(rows.join('<div class="hairline"></div>'));
  }

  return `<div class="stack">${parts.join('')}</div>`;
}

/* ---------- Экран «Год» ---------- */

function yearView() {
  const year = Number(state.year) || new Date().getFullYear();
  const parts = [];

  parts.push(`<div class="cal-head">
      <button class="icon-btn" data-action="year-shift" data-delta="-1" aria-label="Предыдущий год">\u2039</button>
      <span class="cal-title">${year} год</span>
      <button class="icon-btn" data-action="year-shift" data-delta="1" aria-label="Следующий год">\u203A</button>
    </div>`);

  parts.push(`<div class="page-head" style="margin-bottom:2px">
      <button class="link" data-action="back">\u2039 Назад</button>
      <span></span>
    </div>`);

  const entries = writtenEntries().filter((entry) => dateOf(entry.date).getFullYear() === year);

  if (!entries.length) {
    parts.push('<div class="empty">В этом году записей нет.</div>');
    return `<div class="stack">${parts.join('')}</div>`;
  }

  const monthRows = [];
  let hasAny = false;

  for (let month = 1; month <= 12; month += 1) {
    const monthKey = `${year}-${pad2(month)}`;
    const inMonth = entries.filter((entry) => monthOf(entry.date) === monthKey);
    if (inMonth.length) {
      hasAny = true;
    }

    let inner = `<span class="year-month">${esc(MONTHS_NOM[month - 1])}</span>`;
    if (inMonth.length) {
      inner += `<span class="year-count">${inMonth.length} ${esc(daysWord(inMonth.length))}</span>`;
      const days = [];
      inMonth.forEach((entry) => {
        if (!days.includes(entry.date)) {
          days.push(entry.date);
        }
      });
      days.sort();
      inner += '<span class="year-dots">'
        + days.slice(0, 5).map(() => '<span class="year-dot"></span>').join('')
        + '</span>';
    }

    monthRows.push(`<button class="year-row" data-action="open-summary" data-month="${esc(monthKey)}">${inner}</button>`);
  }

  if (hasAny) {
    parts.push(monthRows.join('<div class="hairline"></div>'));
  } else {
    parts.push('<div class="empty">В этом году записей нет.</div>');
  }

  return `<div class="stack">${parts.join('')}</div>`;
}

/* ---------- Поиск ---------- */

function searchEntries(needle) {
  const lowered = needle.toLowerCase();
  return writtenEntries().filter((entry) => {
    if (String(entry.title || '').toLowerCase().includes(lowered)) {
      return true;
    }
    if ((entry.thoughts || []).some((thought) => (
      String(thought.title || '').toLowerCase().includes(lowered)
      || String(thought.text || '').toLowerCase().includes(lowered)
      || (thought.tags || []).some((tag) => tag.toLowerCase().includes(lowered))
    ))) {
      return true;
    }
    return (entry.notes || []).some((note) => String(note.text || '').toLowerCase().includes(lowered));
  });
}

function matchingTags(needle) {
  const lowered = needle.toLowerCase();
  const seen = {};
  const result = [];
  writtenEntries().filter(inSearchScope).forEach((entry) => {
    (entry.thoughts || []).forEach((thought) => {
      (thought.tags || []).forEach((tag) => {
        if (!tag.toLowerCase().includes(lowered)) {
          return;
        }
        const key = tag.toLowerCase();
        if (seen[key]) {
          return;
        }
        seen[key] = true;
        result.push(tag);
      });
    });
  });
  return result.sort((left, right) => left.localeCompare(right, 'ru', { sensitivity: 'base' }));
}

function snippetParts(source, needle) {
  const text = String(source || '').trim();
  const windowLength = 150;
  const context = 50;
  if (!needle) {
    const short = text.length > windowLength ? text.slice(0, windowLength) + ' \u2026' : text;
    return { before: short, match: '', after: '' };
  }
  const offset = text.toLowerCase().indexOf(needle.toLowerCase());
  if (offset < 0) {
    const short = text.length > windowLength ? text.slice(0, windowLength) + ' \u2026' : text;
    return { before: short, match: '', after: '' };
  }
  let start = Math.max(0, offset - context);
  const end = Math.min(text.length, start + windowLength);
  if (end - start < windowLength) {
    start = Math.max(0, end - windowLength);
  }
  let before = text.slice(start, offset);
  const matched = text.slice(offset, offset + needle.length);
  let after = text.slice(offset + needle.length, end);
  if (start > 0) {
    before = '\u2026 ' + before;
  }
  if (end < text.length) {
    after += ' \u2026';
  }
  return { before, match: matched, after };
}

function snippetHTML(source, needle) {
  const parts = snippetParts(source, needle);
  if (!parts.match) {
    return esc(parts.before);
  }
  return `${esc(parts.before)}<mark>${esc(parts.match)}</mark>${esc(parts.after)}`;
}

function searchSource(entry, needle) {
  const lowered = needle.toLowerCase();

  for (const thought of sortedThoughts(entry)) {
    if (String(thought.text || '').toLowerCase().includes(lowered)) {
      return thought.text;
    }
  }
  for (const thought of sortedThoughts(entry)) {
    if (String(thought.title || '').toLowerCase().includes(lowered)) {
      return thought.title;
    }
  }

  const note = sortNotes(entry.notes).find((item) => String(item.text || '').toLowerCase().includes(lowered));
  if (note) {
    return note.text;
  }

  for (const thought of sortedThoughts(entry)) {
    const tag = sortedTags(thought.tags || []).find((item) => item.toLowerCase().includes(lowered));
    if (tag) {
      return '#' + tag;
    }
  }

  if (String(entry.title || '').toLowerCase().includes(lowered)) {
    return entry.title;
  }
  return previewText(entry);
}

/* Границы дат и настроение поиска: пустые значения не ограничивают. */
function inSearchScope(entry) {
  if (state.searchFrom && entry.date < state.searchFrom) {
    return false;
  }
  if (state.searchTo && entry.date > state.searchTo) {
    return false;
  }
  if (state.searchMood && entry.mood !== state.searchMood) {
    return false;
  }
  return true;
}

function syncSearchResults() {
  const results = document.getElementById('search-results');
  if (results) {
    results.innerHTML = searchResultsHTML();
  }
  const clear = document.querySelector('[data-action="search-clear"]');
  if (clear) {
    clear.hidden = !(state.search || state.searchFrom || state.searchTo || state.searchMood);
  }
}

function searchResultsHTML() {
  const needle = state.search.trim();
  const hasBounds = !!(state.searchFrom || state.searchTo);
  const scoped = writtenEntries().filter(inSearchScope);
  const hasAnyTag = scoped.some((entry) => entryTags(entry).length);
  let html = '';

  if (hasAnyTag) {
    html += `<div class="section-head">
        <span class="caption">ТЕМЫ</span>
        <button class="link small" data-action="open-tags">Все темы \u203A</button>
      </div>`;
    if (needle) {
      const tags = matchingTags(needle);
      if (tags.length) {
        html += '<div class="chips" style="padding-bottom:20px">'
          + tags.map((tag) => `<button class="chip link-chip" data-action="open-tag" data-tag="${esc(tag)}">#${esc(tag)}</button>`).join('')
          + '</div>';
      }
    }
  }

  const results = needle
    ? searchEntries(needle).filter(inSearchScope)
    : scoped.slice(0, 10);
  if (!results.length) {
    let message = 'Пока нет записей.';
    if (state.searchMood) {
      message = 'Записей с таким настроением пока нет.';
    } else if (hasBounds) {
      message = 'В этих днях ничего не нашлось.';
    } else if (needle) {
      message = 'Ничего не нашлось.';
    }
    html += `<div class="empty">${esc(message)}</div>`;
    return html;
  }

  html += `<div class="caption" style="padding:6px 0 4px">${needle ? 'НАЙДЕННЫЕ ЗАПИСИ' : 'НЕДАВНИЕ ЗАПИСИ'}</div>`;

  html += results.map((entry, index) => {
    let inner = `<span class="row-date">${esc(listDate(entry.date))}${entry.important ? ' ' + ICON_BOOKMARK : ''}</span>`;
    const title = String(entry.title || '').trim();
    if (title) {
      inner += `<span class="row-title">${esc(title)}</span>`;
    }
    if (needle) {
      inner += `<span class="row-preview">${snippetHTML(searchSource(entry, needle), needle)}</span>`;
    } else {
      const preview = previewText(entry);
      if (preview) {
        inner += `<span class="row-preview">${esc(preview)}</span>`;
      }
    }
    return `<button class="row" data-action="open-day" data-date="${esc(entry.date)}">${inner}</button>`
      + (index < results.length - 1 ? '<div class="hairline"></div>' : '');
  }).join('');

  return html;
}

function searchView() {
  return `<div class="stack">
      <div class="search-field">
        ${ICON_SEARCH_SMALL}
        <input id="search-input" type="search" data-bind="search" placeholder="Искать в записях" value="${esc(state.search)}" autocomplete="off">
        <button class="icon-btn small" data-action="search-clear"${state.search || state.searchFrom || state.searchTo || state.searchMood ? '' : ' hidden'} aria-label="Очистить поиск">\u00D7</button>
      </div>
      <div class="date-range">
        <label class="date-range-field">
          <span class="quiet">от</span>
          <input type="date" data-bind="searchFrom" value="${esc(state.searchFrom)}">
        </label>
        <label class="date-range-field">
          <span class="quiet">до</span>
          <input type="date" data-bind="searchTo" value="${esc(state.searchTo)}">
        </label>
      </div>
      <div class="chips scroll search-moods">
        <button class="chip${state.searchMood === '' ? ' active' : ''}" data-action="search-mood" data-mood="">Все</button>
        ${MOODS.map((mood) => `<button class="chip${state.searchMood === mood.id ? ' active' : ''}" data-action="search-mood" data-mood="${mood.id}">${esc(mood.title)}</button>`).join('')}
      </div>
      <div id="search-results">${searchResultsHTML()}</div>
    </div>`;
}

/* ---------- Экран темы ---------- */

function tagView() {
  const name = String(state.tagName || '');
  const lowered = name.toLowerCase();
  const tagged = writtenEntries().filter((entry) => (entry.thoughts || []).some((thought) => (
    (thought.tags || []).some((tag) => tag.toLowerCase() === lowered)
  )));

  let html = `<div class="page-head">
      <button class="link" data-action="back">\u2039 Назад</button>
      <span class="quiet">#${esc(name)}</span>
      <span></span>
    </div>`;

  if (!tagged.length) {
    html += '<div class="empty">Записей с этой темой пока нет.</div>';
  } else {
    html += tagged.map((entry, index) => entryRow(entry, { showsMeta: false }) + (index < tagged.length - 1 ? '<div class="hairline"></div>' : '')).join('');
  }
  return `<div class="stack">${html}</div>`;
}

/* ---------- Все темы ---------- */

function tagSummaries() {
  const counts = {};
  writtenEntries().forEach((entry) => {
    (entry.thoughts || []).forEach((thought) => {
      (thought.tags || []).forEach((tag) => {
        const key = tag.toLowerCase();
        if (!counts[key]) {
          counts[key] = { name: tag, count: 0 };
        }
        counts[key].count += 1;
      });
    });
  });
  return Object.values(counts).sort((left, right) => left.name.localeCompare(right.name, 'ru', { sensitivity: 'base' }));
}

function allTagsView() {
  const summaries = tagSummaries();
  let html = `<div class="page-head">
      <button class="link" data-action="back">\u2039 Назад</button>
      <span class="quiet">Темы</span>
      <span></span>
    </div>`;

  if (!summaries.length) {
    html += '<div class="empty">Тем пока нет.</div>';
    return `<div class="stack">${html}</div>`;
  }

  html += '<div>' + summaries.map((summary, index) => {
    const open = state.tagMenu === summary.name;
    let row = `<div class="tag-row">
        <button class="tag-open" data-action="open-tag" data-tag="${esc(summary.name)}">
          <span class="tag-name">#${esc(summary.name)}</span>
        </button>
        <span class="tag-count">${summary.count}</span>
        <button class="tag-more" data-action="tag-menu" data-tag="${esc(summary.name)}" aria-label="Действия с темой">\u00B7\u00B7\u00B7</button>
      </div>`;
    if (open) {
      row += `<div class="tag-actions">
          <button class="link small" data-action="tag-rename" data-tag="${esc(summary.name)}">Переименовать</button>
          <button class="link small danger" data-action="tag-delete" data-tag="${esc(summary.name)}">Удалить</button>
        </div>`;
    }
    return row + (index < summaries.length - 1 ? '<div class="hairline"></div>' : '');
  }).join('') + '</div>';

  return `<div class="stack">${html}</div>`;
}

/* ---------- Итоги месяца ---------- */

function monthEntries(month) {
  return writtenEntries().filter((entry) => monthOf(entry.date) === month);
}

function summaryView() {
  const month = state.summaryMonth;
  const list = monthEntries(month);
  const parts = [];

  parts.push(`<div class="cal-head">
      <button class="icon-btn" data-action="summary-shift" data-delta="-1" aria-label="Предыдущий месяц">\u2039</button>
      <span class="cal-title">${esc(monthTitle(month))}</span>
      <button class="icon-btn" data-action="summary-shift" data-delta="1" aria-label="Следующий месяц">\u203A</button>
    </div>`);

  parts.push(`<div class="page-head" style="margin-bottom:2px">
      <button class="link" data-action="back">\u2039 Назад</button>
      <span></span>
    </div>`);

  if (!list.length) {
    parts.push('<div class="empty">В этом месяце записей нет.</div>');
    return `<div class="stack">${parts.join('')}</div>`;
  }

  parts.push(`<div class="stack" style="gap:6px">
      <span style="font-size:30px;line-height:1.1">${list.length} ${esc(daysWord(list.length))}</span>
      <span class="faint" style="font-size:13px">с записями</span>
    </div>`);

  const moodCounts = MOODS.map((mood) => ({
    mood,
    count: list.filter((entry) => entry.mood === mood.id).length
  })).filter((item) => item.count > 0).sort((left, right) => right.count - left.count);

  if (moodCounts.length) {
    parts.push(`<div class="stack">
        <div class="caption" style="padding-bottom:10px">НАСТРОЕНИЕ</div>
        ${moodCounts.map((item, index) => `<div class="tag-row" style="padding:10px 0">
            <span style="flex:1;font-size:16px">${esc(item.mood.title)}</span>
            <span class="faint" style="font-size:13px">${item.count}</span>
          </div>` + (index < moodCounts.length - 1 ? '<div class="hairline"></div>' : '')).join('')}
      </div>`);
  }

  const counts = {};
  list.forEach((entry) => {
    (entry.thoughts || []).forEach((thought) => {
      (thought.tags || []).forEach((tag) => {
        const key = tag.toLowerCase();
        if (!counts[key]) {
          counts[key] = { name: tag, count: 0 };
        }
        counts[key].count += 1;
      });
    });
  });
  const topTags = Object.values(counts)
    .sort((left, right) => {
      if (left.count === right.count) {
        return left.name.localeCompare(right.name, 'ru', { sensitivity: 'base' });
      }
      return right.count - left.count;
    })
    .slice(0, 4);

  if (topTags.length) {
    parts.push(`<div class="stack" style="gap:12px">
        <div class="caption">ТЕМЫ</div>
        <div class="chips">
          ${topTags.map((tag) => `<span class="chip" style="cursor:default">#${esc(tag.name)} <span class="faint" style="font-size:12px">${tag.count}</span></span>`).join('')}
        </div>
      </div>`);
  }

  parts.push(`<div style="font-size:15px">Важных дней: ${list.filter((entry) => entry.important).length}</div>`);

  return `<div class="stack" style="gap:28px">${parts.join('')}</div>`;
}

/* ---------- Настройки ---------- */

function exportRow(title, action) {
  return `<button class="settings-row" data-action="${action}">
      <span>${esc(title)}</span>
      <span class="value">\u2191</span>
    </button>`;
}

function lockSection() {
  const lock = state.lock;
  const hasCode = !!lock.hash && !!lock.salt;
  const parts = ['<div class="settings-section"><div class="caption">ЗАМОК</div>'];

  if (!hasCode) {
    parts.push('<p class="note-line">Дневник закрывается код-паролем при возвращении в приложение и при открытии.</p>');
    parts.push('<div class="stack"><button class="link" data-action="passcode-set">Задать код-пароль</button></div>');
  } else {
    parts.push(`<label class="switch-row">
        <span>Закрывать приложение</span>
        <input type="checkbox" data-change="lock-enabled"${lock.enabled ? ' checked' : ''}>
      </label>`);

    if (lock.faceIdAvailable) {
      parts.push(`<label class="switch-row">
          <span>Открывать по Face ID</span>
          <input type="checkbox" data-change="lock-faceid"${lock.faceId ? ' checked' : ''}${lock.busy ? ' disabled' : ''}>
        </label>`);
    } else {
      parts.push('<p class="note-line">Face ID на этом устройстве недоступен — дневник открывается кодом-паролем.</p>');
    }

    parts.push(`<div class="stack">
        <button class="link" data-action="passcode-change">Изменить код-пароль</button>
        <button class="link danger" data-action="passcode-remove">Снять замок</button>
        ${lock.enabled ? '<button class="link" data-action="lock-now">Запереть сейчас</button>' : ''}
      </div>`);

    parts.push('<p class="note-line">Код-пароль хранится на устройстве в виде хэша. Face ID открывает дневник без ввода кода.</p>');
  }

  parts.push('</div>');
  return parts.join('');
}

function settingsView() {
  const backup = state.backup;
  const update = state.update;

  let backupButtons = `<button class="link" data-action="pick-folder">${backup.handle ? 'Выбрать другую папку' : 'Выбрать папку'}</button>
    <button class="link" data-action="backup-now">Сохранить копию сейчас</button>
    <button class="link" data-action="restore-open">Восстановить из копии</button>`;
  if (backup.status === 'permission') {
    backupButtons = `<button class="link" data-action="backup-permission">Разрешить запись в папку</button>` + backupButtons;
  }

  let updateBlock = `<p class="note-line">${esc(updateStatusText())}</p>
    <button class="link" data-action="check-update">${update.checking ? 'Проверяем…' : 'Проверить обновление'}</button>`;
  if (update.available && update.remote) {
    updateBlock += `<button class="badge" data-action="apply-update">Обновить до ${esc(update.remote)}</button>`;
  }

  return `<div class="stack" style="gap:32px">
      <div class="settings-section">
        <div class="caption">РЕЗЕРВНАЯ КОПИЯ</div>
        <p class="backup-status">${esc(backupStatusText())}</p>
        <div class="stack">
          ${backupButtons}
        </div>
        <p class="note-line">Данные хранятся на устройстве. Резервная копия пишется в выбранную вами папку при каждой новой записи.</p>
      </div>

      <div class="divider"></div>

      <div class="settings-section">
        <div class="caption">ОБНОВЛЕНИЕ</div>
        ${updateBlock}
        <p class="note-line">Установлена версия ${esc(APP_VERSION)}. Обновления проверяются при открытии приложения и по кнопке.</p>
      </div>

      <div class="divider"></div>

      <div class="settings-section">
        <div class="caption">ЗАПИСИ</div>
        <button class="settings-row" data-action="open-tags">
          <span>Темы</span>
          <span class="value">\u203A</span>
        </button>
        <div class="divider"></div>
      </div>

      ${lockSection()}

      <div class="settings-section">
        <div class="caption">ЭКСПОРТ</div>
        <div class="stack" style="gap:0">
          ${exportRow('PDF за сегодня', 'export-pdf-today')}
          <div class="hairline"></div>
          ${exportRow('PDF всех записей', 'export-pdf-all')}
          <div class="hairline"></div>
          ${exportRow('Текст всех записей', 'export-text')}
        </div>
      </div>
    </div>`;
}

/* ---------- Редактор мысли ---------- */

function editorView() {
  const draft = state.draft;
  if (!draft) {
    return '';
  }
  const hint = HINTS[state.hintIndex % HINTS.length];

  const photos = draft.photos && draft.photos.length
    ? `<div class="photo-strip">${draft.photos.map((photo, index) => `<span class="thumb"><img class="photo" src="${esc(photo.src)}" alt="Фото дня"><button class="thumb-remove" data-action="remove-photo" data-index="${index}" aria-label="Удалить фото">\u00D7</button></span>`).join('')}</div>`
    : '';

  const tags = draft.tags && draft.tags.length
    ? '<div class="chips">' + draft.tags.map((tag) => `<button class="chip tag-chip" data-action="remove-tag" data-tag="${esc(tag)}">#${esc(tag)} <span class="x">\u00D7</span></button>`).join('') + '</div>'
    : '';

  return `<div class="sheet-backdrop">
      <div class="sheet">
        <header class="sheet-bar">
          <span class="quiet">Мысль</span>
          <button class="link strong" data-action="save-entry">Готово</button>
        </header>
        <div class="sheet-body">
          <label class="time-row">
            <span class="quiet">Дата</span>
            <input type="date" data-bind="thoughtDate" value="${esc(draft.date || '')}">
          </label>

          <label class="time-row">
            <span class="quiet">Время</span>
            <input type="time" data-bind="thoughtTime" value="${esc(draft.time || '')}">
          </label>

          <input class="title-input medium" data-bind="title" placeholder="Заголовок мысли" value="${esc(draft.title || '')}">

          <div class="hint-row">
            <button class="hint-btn" data-action="hint"><span>${esc(hint)}</span></button>
            <button class="icon-btn small" data-action="hint-next" aria-label="Другая подсказка">\u21BB</button>
          </div>

          <div class="text-field">
            <textarea class="text-input" data-bind="text" placeholder="Пишите свободно, как на бумаге.">${esc(draft.text || '')}</textarea>
          </div>

          <div class="add-row">
            <button class="quiet-btn" data-action="save-thought-file">Сохранить мысль файлом</button>
            <button class="quiet-btn" data-action="share-thought">Поделиться</button>
          </div>

          <div class="divider"></div>

          <div class="section">
            <div class="caption">ФОТОГРАФИИ</div>
            ${photos}
            <label class="pill-btn">Добавить фото<input type="file" accept="image/*" multiple data-photo="draft" hidden></label>
            ${state.canCapture ? '<label class="pill-btn">Снять фото<input type="file" accept="image/*" capture="environment" data-photo="draft" hidden></label>' : ''}
          </div>

          <div class="section">
            <div class="caption">ТЕМЫ</div>
            ${tags}
            <div class="tag-add">
              <input class="plain-input" data-bind="newTag" placeholder="Добавить тему" value="${esc(state.newTag)}" autocomplete="off">
              <button class="link strong tag-add-btn" data-action="add-tag">Добавить</button>
            </div>
          </div>

          <div class="divider"></div>

          ${draft.isNew ? '' : '<button class="link danger" data-action="delete-thought">Удалить мысль</button>'}
        </div>
      </div>
    </div>`;
}

/* ---------- Мысль одной мыслью в PDF ---------- */

const PDF_CANVAS_WIDTH = 794;
const PDF_CANVAS_HEIGHT = 1123;
const PDF_PAGE_WIDTH = 595;
const PDF_PAGE_HEIGHT = 842;
const PDF_MARGIN_LEFT = 72;
const PDF_MARGIN_RIGHT = 72;
const PDF_MARGIN_TOP = 90;
const PDF_MARGIN_BOTTOM = 90;
const PDF_FONT_STACK = '"New York", "Iowan Old Style", Georgia, "Times New Roman", serif';

function breakLongWord(context, word, maxWidth) {
  if (context.measureText(word).width <= maxWidth) {
    return [word];
  }
  const pieces = [];
  let current = '';
  for (const character of word) {
    const candidate = current + character;
    if (current && context.measureText(candidate).width > maxWidth) {
      pieces.push(current);
      current = character;
    } else {
      current = candidate;
    }
  }
  if (current) {
    pieces.push(current);
  }
  return pieces;
}

function wrapCanvasLines(context, text, maxWidth) {
  const result = [];
  const paragraphs = String(text || '').replace(/\r\n?/g, '\n').split('\n');

  paragraphs.forEach((paragraph) => {
    const source = paragraph.trim();
    if (!source) {
      result.push('');
      return;
    }
    let line = '';
    source.split(/\s+/).forEach((word) => {
      breakLongWord(context, word, maxWidth).forEach((piece) => {
        const candidate = line ? `${line} ${piece}` : piece;
        if (line && context.measureText(candidate).width > maxWidth) {
          result.push(line);
          line = piece;
        } else {
          line = candidate;
        }
      });
    });
    if (line) {
      result.push(line);
    }
  });

  return result;
}

function buildThoughtPages(draft) {
  const pages = [];
  const contentLeft = PDF_MARGIN_LEFT;
  const contentWidth = PDF_CANVAS_WIDTH - PDF_MARGIN_LEFT - PDF_MARGIN_RIGHT;
  const top = PDF_MARGIN_TOP;
  const bottom = PDF_CANVAS_HEIGHT - PDF_MARGIN_BOTTOM;

  let canvas = null;
  let context = null;
  let cursor = 0;

  const newPage = () => {
    canvas = document.createElement('canvas');
    canvas.width = PDF_CANVAS_WIDTH;
    canvas.height = PDF_CANVAS_HEIGHT;
    context = canvas.getContext('2d');
    context.fillStyle = '#F7F2E8';
    context.fillRect(0, 0, PDF_CANVAS_WIDTH, PDF_CANVAS_HEIGHT);
    context.textBaseline = 'alphabetic';
    cursor = top;
    pages.push(canvas);
  };

  const ensureSpace = (height) => {
    if (cursor + height > bottom) {
      newPage();
    }
  };

  const drawLines = (lines, font, color, lineHeight, spacingAfter) => {
    lines.forEach((line) => {
      ensureSpace(lineHeight);
      context.font = font;
      context.fillStyle = color;
      if (line) {
        context.fillText(line, contentLeft, cursor + lineHeight * 0.8);
      }
      cursor += lineHeight;
    });
    cursor += spacingAfter || 0;
  };

  newPage();

  const headerDate = `${longDate(draft.date)} \u00B7 ${draft.time || currentTime()}`;
  drawLines([headerDate], `13px ${PDF_FONT_STACK}`, '#6F6759', 18, 14);

  const title = String(draft.title || '').trim();
  if (title) {
    const font = `600 28px ${PDF_FONT_STACK}`;
    context.font = font;
    drawLines(wrapCanvasLines(context, title, contentWidth), font, '#191510', 34, 12);
  }

  const tags = sortedTags(uniqueTags(draft.tags || []));
  if (tags.length) {
    const font = `15px ${PDF_FONT_STACK}`;
    context.font = font;
    const tagLine = tags.map((tag) => `#${tag}`).join('   ');
    drawLines(wrapCanvasLines(context, tagLine, contentWidth), font, '#2B3A55', 22, 14);
  }

  ensureSpace(20);
  context.fillStyle = '#DCD2BF';
  context.fillRect(contentLeft, cursor, contentWidth, 1);
  cursor += 20;

  const text = String(draft.text || '');
  if (text.trim()) {
    const font = `18px ${PDF_FONT_STACK}`;
    context.font = font;
    wrapCanvasLines(context, text, contentWidth).forEach((line) => {
      ensureSpace(29);
      context.font = font;
      context.fillStyle = '#191510';
      if (line) {
        context.fillText(line, contentLeft, cursor + 22);
      }
      cursor += 29;
    });
  }

  return pages;
}

function textBytes(text) {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index) & 0xFF;
  }
  return bytes;
}

function jpegBytesFromCanvas(canvas) {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
  const binary = window.atob(dataUrl.split(',')[1]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** Собирает PDF из страниц-картинок: A4, бумага и серифный текст видны как есть. */
function buildImagePDF(images) {
  const chunks = [];
  let size = 0;
  const offsets = [];

  const push = (value) => {
    const bytes = typeof value === 'string' ? textBytes(value) : value;
    chunks.push(bytes);
    size += bytes.length;
  };

  const addObject = (id, writer) => {
    offsets[id] = size;
    push(`${id} 0 obj\n`);
    writer();
    push('endobj\n');
  };

  push('%PDF-1.4\n');

  const pageIds = images.map((image, index) => 3 + index * 3);
  const kids = pageIds.map((id) => `${id} 0 R`).join(' ');

  addObject(1, () => push('<< /Type /Catalog /Pages 2 0 R >>\n'));
  addObject(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${images.length} >>\n`));

  images.forEach((image, index) => {
    const pageId = 3 + index * 3;
    const contentId = pageId + 1;
    const imageId = pageId + 2;
    const content = `q ${PDF_PAGE_WIDTH} 0 0 ${PDF_PAGE_HEIGHT} 0 0 cm /Im0 Do Q`;
    const contentBytes = textBytes(content);

    addObject(pageId, () => push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_PAGE_WIDTH} ${PDF_PAGE_HEIGHT}] `
      + `/Resources << /ProcSet [/PDF /ImageC] /XObject << /Im0 ${imageId} 0 R >> >> `
      + `/Contents ${contentId} 0 R >>\n`
    ));

    addObject(contentId, () => {
      push(`<< /Length ${contentBytes.length} >>\nstream\n`);
      push(contentBytes);
      push('\nendstream\n');
    });

    addObject(imageId, () => {
      push(
        `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} `
        + `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.jpeg.length} >>\nstream\n`
      );
      push(image.jpeg);
      push('\nendstream\n');
    });
  });

  const count = 2 + images.length * 3;
  const xrefOffset = size;
  push(`xref\n0 ${count + 1}\n`);
  push('0000000000 65535 f \n');
  for (let id = 1; id <= count; id += 1) {
    push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${count + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const result = new Uint8Array(size);
  let cursor = 0;
  chunks.forEach((chunk) => {
    result.set(chunk, cursor);
    cursor += chunk.length;
  });
  return result;
}

function saveThoughtFile() {
  const draft = state.draft;
  if (!draft) {
    return;
  }

  const title = String(draft.title || '').trim();
  const text = String(draft.text || '').trim();
  if (!title && !text) {
    return;
  }

  const pages = buildThoughtPages(draft);
  const images = pages.map((canvas) => ({
    width: canvas.width,
    height: canvas.height,
    jpeg: jpegBytesFromCanvas(canvas)
  }));

  const pdf = buildImagePDF(images);
  const date = dateOf(draft.date);
  const label = `${date.getDate()} ${MONTHS_GEN[date.getMonth()]}`;
  download(`Мысль — ${label}.pdf`, pdf, 'application/pdf');
  showToast(`Файл «Мысль — ${label}.pdf» готов.`);
}

/* ---------- Поделиться мыслью ---------- */

function copyTextFallback(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand('copy');
  } catch (error) {
    /* буфер обмена недоступен */
  }
  document.body.removeChild(area);
}

function thoughtShareText(draft) {
  const lines = [];
  lines.push(`${longDate(draft.date)} \u00B7 ${draft.time || currentTime()}`);

  const title = String(draft.title || '').trim();
  if (title) {
    lines.push('');
    lines.push(title);
  }

  const tags = sortedTags(uniqueTags(draft.tags || []));
  if (tags.length) {
    lines.push('');
    lines.push(tags.map((tag) => `#${tag}`).join('  '));
  }

  const text = String(draft.text || '').trim();
  if (text) {
    lines.push('');
    lines.push(text);
  }

  return lines.join('\n');
}

async function shareThought() {
  const draft = state.draft;
  if (!draft) {
    return;
  }

  const title = String(draft.title || '').trim();
  const text = String(draft.text || '').trim();
  if (!title && !text) {
    return;
  }

  const share = thoughtShareText(draft);

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: title || 'Мысль', text: share });
      return;
    } catch (error) {
      if (error && error.name === 'AbortError') {
        return;
      }
    }
  }

  // Где поделиться нельзя — текст идёт в буфер обмена.
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(share);
    } else {
      copyTextFallback(share);
    }
  } catch (error) {
    copyTextFallback(share);
  }
  showToast('Текст мысли скопирован в буфер обмена.');
}

/* ---------- Редактор дня: заголовок, настроение, погода, важный день ---------- */
function dayDetailsView() {
  const draft = state.dayDraft;
  if (!draft) {
    return '';
  }
  const weather = draft.weather || { temperature: null, condition: '', manual: false };

  const weatherBlock = weather.manual
    ? `<div class="weather-manual">
        <input class="plain-input short" data-bind="weatherTemp" inputmode="decimal" placeholder="Градусы" value="${esc(weather.temperature === null || weather.temperature === undefined ? '' : weather.temperature)}">
        <span class="faint">\u00B0</span>
        <input class="plain-input" data-bind="weatherCondition" placeholder="Например, облачно" value="${esc(weather.condition || '')}">
      </div>
      <button class="link" data-action="weather-auto">Определить по геолокации</button>`
    : `<div class="weather-row">
        <span class="${weatherSummary(draft) ? '' : 'faint'}">${esc(weatherSummary(draft) || 'Не указана')}</span>
        <span class="spacer"></span>
        <button class="link" data-action="weather-auto">${state.weatherLoading ? '\u2026' : 'Определить'}</button>
        <button class="link" data-action="weather-manual">Вручную</button>
      </div>`;

  return `<div class="sheet-backdrop">
      <div class="sheet">
        <header class="sheet-bar">
          <span class="quiet">О дне \u00B7 ${esc(longDate(draft.date))}</span>
          <button class="link strong" data-action="save-day-details">Готово</button>
        </header>
        <div class="sheet-body">
          <input class="title-input" data-bind="dayTitle" placeholder="Заголовок дня" value="${esc(draft.title || '')}">

          <div class="section">
            <div class="caption">НАСТРОЕНИЕ</div>
            <div class="chips">
              ${MOODS.map((mood) => `<button class="chip${draft.mood === mood.id ? ' active' : ''}" data-action="day-mood" data-mood="${mood.id}">${esc(mood.title)}</button>`).join('')}
            </div>
          </div>

          <div class="section">
            <div class="caption">ПОГОДА</div>
            ${weatherBlock}
            ${state.weatherError ? `<div class="hint-text">${esc(state.weatherError)}</div>` : ''}
          </div>

          <div class="divider"></div>

          <label class="switch-row">
            <span>Важный день</span>
            <input type="checkbox" data-change="day-important"${draft.important ? ' checked' : ''}>
          </label>
        </div>
      </div>
    </div>`;
}

/* ---------- Редактор заметки ---------- */

function noteEditorView() {
  const draft = state.noteDraft;
  if (!draft) {
    return '';
  }
  return `<div class="sheet-backdrop">
      <div class="sheet">
        <header class="sheet-bar">
          <span class="quiet">${esc(longDate(draft.date))}</span>
          <button class="link strong" data-action="save-note">Готово</button>
        </header>
        <div class="sheet-body">
          <label class="time-row">
            <span class="quiet">Время</span>
            <input type="time" data-bind="noteTime" value="${esc(draft.time)}">
          </label>
          <textarea class="text-input note-text-input" data-bind="noteText" placeholder="Короткая заметка.">${esc(draft.text || '')}</textarea>
          <div class="divider"></div>
          <button class="link" data-action="delete-note-current"${String(draft.text || '').trim() ? '' : ' hidden'}>Удалить заметку</button>
        </div>
      </div>
    </div>`;
}

/* ---------- Печать PDF ---------- */

function printView() {
  const entries = state.print === 'today'
    ? [state.entries[todayKey()]].filter((entry) => entry && !isEmpty(entry))
    : writtenEntries().slice().sort((left, right) => left.date.localeCompare(right.date));

  const blocks = entries.map((entry, index) => {
    let html = '';
    if (index > 0) {
      html += '<div class="print-line"></div>';
    }
    html += `<div class="print-date">${esc(fullDay(entry.date))}</div>`;
    const title = String(entry.title || '').trim();
    if (title) {
      html += `<div class="print-title">${esc(title)}</div>`;
    }
    const meta = metaLine(entry);
    if (meta) {
      html += `<div class="print-meta">${esc(meta)}</div>`;
    }
    sortedThoughts(entry)
      .filter((thought) => !isThoughtEmpty(thought))
      .forEach((thought) => {
        const title = String(thought.title || '').trim();
        const text = String(thought.text || '').trim();
        const tags = sortedTags(thought.tags || []);
        let line = '';
        if (thought.time) {
          line += `<span>${esc(thought.time)}</span> `;
        }
        if (title) {
          line += `<strong>${esc(title)}</strong>`;
        }
        if (tags.length) {
          line += (line ? ' ' : '') + tags.map((tag) => esc('#' + tag)).join(' ');
        }
        if (line) {
          html += `<div class="print-note">${line}</div>`;
        }
        if (text) {
          html += `<div class="print-text">${esc(text)}</div>`;
        }
      });
    sortNotes(entry.notes).forEach((note) => {
      if (String(note.text || '').trim()) {
        html += `<div class="print-note"><span>${esc(note.time)}</span> ${esc(note.text.trim())}</div>`;
      }
    });
    return `<section class="print-entry">${html}</section>`;
  }).join('');

  return `<div class="print-doc">${blocks || '<div class="print-empty">Записей нет.</div>'}</div>`;
}

function exportPDF(scope) {
  if (scope === 'today') {
    const entry = state.entries[todayKey()];
    if (!entry || isEmpty(entry)) {
      showToast('Сегодня ещё нет записи — сначала напишите день.');
      return;
    }
  } else if (!writtenEntries().length) {
    showToast('Пока нет записей для экспорта.');
    return;
  }
  state.print = scope;
  render();
  window.setTimeout(() => window.print(), 80);
}

function exportText() {
  const entries = writtenEntries().slice().sort((left, right) => left.date.localeCompare(right.date));
  if (!entries.length) {
    showToast('Пока нет записей для экспорта.');
    return;
  }
  const lines = [];
  entries.forEach((entry) => {
    lines.push(fullDay(entry.date));
    const title = String(entry.title || '').trim();
    if (title) {
      lines.push(title);
    }
    const meta = metaLine(entry);
    if (meta) {
      lines.push(meta);
    }
    sortedThoughts(entry)
      .filter((thought) => !isThoughtEmpty(thought))
      .forEach((thought) => {
        lines.push('');
        const head = [];
        if (thought.time) {
          head.push(thought.time);
        }
        const title = String(thought.title || '').trim();
        if (title) {
          head.push(title);
        }
        if (head.length) {
          lines.push(head.join('  '));
        }
        const tags = sortedTags(thought.tags || []);
        if (tags.length) {
          lines.push(tags.map((tag) => '#' + tag).join('  '));
        }
        const text = String(thought.text || '').trim();
        if (text) {
          lines.push(text);
        }
      });
    sortNotes(entry.notes).forEach((note) => {
      if (String(note.text || '').trim()) {
        lines.push('');
        lines.push(`${note.time}  ${note.text.trim()}`);
      }
    });
    lines.push('');
    lines.push('\u2014 \u2014 \u2014');
    lines.push('');
  });
  download('Мысли.txt', lines.join('\n'), 'text/plain;charset=utf-8');
}

function download(fileName, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- Замок ---------- */

function lockScreenView() {
  const lock = state.lock;
  const parts = [];

  parts.push(`<span class="lock-icon">${ICON_LOCK}</span>`);
  parts.push('<h1 class="headline">Мысли</h1>');
  parts.push('<p class="faint">Дневник заперт</p>');
  parts.push(`<input class="lock-input" type="password" inputmode="numeric" autocomplete="off" data-bind="lockInput" placeholder="Код-пароль" value="${esc(state.lockAttempt)}" maxlength="8">`);
  parts.push(`<button class="primary" data-action="unlock-passcode"${lock.busy ? ' disabled' : ''}>Разблокировать</button>`);

  if (lock.faceId && lock.credentialId) {
    parts.push(`<button class="pill-btn" data-action="unlock-faceid"${lock.busy ? ' disabled' : ''}>По Face ID</button>`);
  }

  if (state.lockError) {
    parts.push(`<p class="hint-text">${esc(state.lockError)}</p>`);
  }

  return `<div class="lock-screen"><div class="lock-inner">${parts.join('')}</div></div>`;
}

function passcodeSheet() {
  const draft = state.passcodeDraft;
  if (!draft) {
    return '';
  }

  const heading = { set: 'Код-пароль', change: 'Смена кода-пароля', remove: 'Снять замок' }[draft.purpose] || 'Код-пароль';
  let prompt = 'Код-пароль';
  if (draft.purpose === 'set') {
    prompt = draft.step === 'second' ? 'Повторите код-пароль' : 'Новый код-пароль';
  } else if (draft.purpose === 'change') {
    if (draft.step === 'current') {
      prompt = 'Текущий код-пароль';
    } else if (draft.step === 'first') {
      prompt = 'Новый код-пароль';
    } else {
      prompt = 'Повторите новый код-пароль';
    }
  } else if (draft.purpose === 'remove') {
    prompt = 'Текущий код-пароль';
  }

  return `<div class="sheet-backdrop">
      <div class="sheet">
        <header class="sheet-bar">
          <span class="quiet">${esc(heading)}</span>
          <button class="link strong" data-action="passcode-next">Далее</button>
        </header>
        <div class="sheet-body">
          <p class="note-line">${esc(prompt)}</p>
          <input class="passcode-input" type="password" inputmode="numeric" autocomplete="off" data-bind="passcode" value="${esc(draft.value)}" maxlength="8">
          <p class="note-line">От 4 до 8 цифр.</p>
          ${draft.error ? `<p class="hint-text accent">${esc(draft.error)}</p>` : ''}
          <button class="link" data-action="passcode-cancel">Отмена</button>
        </div>
      </div>
    </div>`;
}

/* ---------- Восстановление из резервной копии ---------- */

function restoreSheetView() {
  if (!state.restoreSheet) {
    return '';
  }

  const handle = state.backup.handle;
  const parts = [];

  parts.push('<p class="note-line">Откуда взять файл mysli-backup.json</p>');

  if (handle) {
    parts.push(`<button class="link strong" data-action="restore-folder">Из папки «${esc(state.backup.name)}»</button>`);
  }

  parts.push('<label class="pill-btn">Из памяти устройства<input type="file" accept=".json,application/json" data-restore hidden></label>');
  parts.push('<button class="link" data-action="restore-cancel">Отмена</button>');

  return `<div class="sheet-backdrop">
      <div class="sheet">
        <header class="sheet-bar">
          <span class="quiet">Восстановить из копии</span>
          <span></span>
        </header>
        <div class="sheet-body">
          ${parts.join('')}
        </div>
      </div>
    </div>`;
}

async function restoreFromFile(file) {
  if (!file) {
    return;
  }
  let payload = null;
  try {
    payload = JSON.parse(await file.text());
  } catch (error) {
    payload = null;
  }
  await restoreFromPayload(payload);
}

async function restoreFromFolder() {
  const handle = state.backup.handle;
  if (!handle) {
    return;
  }
  try {
    let permission = await handle.queryPermission({ mode: 'read' });
    if (permission !== 'granted') {
      permission = await handle.requestPermission({ mode: 'read' });
    }
    if (permission !== 'granted') {
      state.restoreSheet = false;
      showToast('Нет разрешения читать выбранную папку.');
      render();
      return;
    }
    const fileHandle = await handle.getFileHandle('mysli-backup.json');
    const file = await fileHandle.getFile();
    await restoreFromFile(file);
  } catch (error) {
    state.restoreSheet = false;
    showToast('В выбранной папке нет файла mysli-backup.json.');
    render();
  }
}

/** Вливает дни из копии: при совпадении дня побеждает более поздняя правка. */
async function restoreFromPayload(payload) {
  state.restoreSheet = false;
  const entries = payload && typeof payload === 'object' ? payload.entries : null;

  if (!entries || typeof entries !== 'object') {
    showToast('Файл не похож на копию «Мыслей».');
    render();
    return;
  }

  const incoming = {};
  Object.keys(entries).forEach((key) => {
    if (!validDayKey(key) || !entries[key] || typeof entries[key] !== 'object') {
      return;
    }
    const entry = normalizeEntry(clone(entries[key]));
    entry.date = key;
    incoming[key] = entry;
  });

  const keys = Object.keys(incoming);
  if (!keys.length) {
    showToast('В копии нет записей.');
    render();
    return;
  }

  const confirmed = window.confirm(
    'Влить копию? Совпавшие дни заменятся более поздней правкой, недостающие дни добавятся.'
  );
  if (!confirmed) {
    render();
    return;
  }

  let added = 0;
  let updated = 0;

  keys.forEach((key) => {
    const incomingEntry = incoming[key];
    const current = state.entries[key];

    if (!current) {
      state.entries[key] = incomingEntry;
      added += 1;
      return;
    }

    const currentTime = current.updatedAt || 0;
    const incomingTime = incomingEntry.updatedAt || incomingEntry.createdAt || 0;
    if (incomingTime > currentTime) {
      state.entries[key] = incomingEntry;
      updated += 1;
    }
  });

  await persist();
  showToast(`Копия влита: добавлено дней — ${added}, обновлено — ${updated}.`);
  render();
}

/* ---------- Сборка экрана ---------- */

function tabButton(tab) {
  const active = state.tab === tab.id ? ' active' : '';
  return `<button class="tab${active}" data-action="tab" data-tab="${tab.id}">${tab.icon}<span>${esc(tab.title)}</span></button>`;
}

function currentContent() {
  switch (state.view) {
    case 'today':
      return todayView();
    case 'feed':
      return feedView();
    case 'calendar':
      return calendarView();
    case 'search':
      return searchView();
    case 'settings':
      return settingsView();
    case 'day':
      return dayView();
    case 'tag':
      return tagView();
    case 'tags':
      return allTagsView();
    case 'summary':
      return summaryView();
    case 'week':
      return weekView();
    case 'year':
      return yearView();
    default:
      return todayView();
  }
}

function shell() {
  if (state.lock.enabled && state.lock.locked) {
    return lockScreenView();
  }
  if (state.print) {
    return printView();
  }
  const writebar = state.view === 'today' ? todayWriteBar() : '';
  const tabs = '<nav class="tabs">' + TABS.map(tabButton).join('') + '</nav>';
  return `<div class="app">
      <div class="content" id="content">${currentContent()}</div>
      ${writebar}
      ${tabs}
    </div>
    ${editorView()}
    ${dayDetailsView()}
    ${noteEditorView()}
    ${passcodeSheet()}
    ${restoreSheetView()}`;
}

function render(preserveScroll) {
  const app = document.getElementById('app');
  const previous = document.getElementById('content');
  const scroll = preserveScroll !== false && previous ? previous.scrollTop : 0;
  app.innerHTML = shell();
  const content = document.getElementById('content');
  if (content) {
    content.scrollTop = scroll;
  }
  bindAfterRender();
}

function bindAfterRender() {
  if (state.focusBind) {
    const selector = `[data-bind="${state.focusBind}"]`;
    const field = document.querySelector(selector);
    state.focusBind = null;
    if (field) {
      field.focus();
      if (field.setSelectionRange && typeof field.value === 'string') {
        const position = field.selectionStart === 0 ? 0 : field.value.length;
        try {
          field.setSelectionRange(position, position);
        } catch (error) {
          /* у некоторых полей выделение не ставится */
        }
      }
    }
  }

  const grid = document.getElementById('cal-grid');
  if (grid) {
    let startX = 0;
    let startY = 0;
    grid.addEventListener('touchstart', (event) => {
      if (event.touches.length !== 1) {
        return;
      }
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    }, { passive: true });
    grid.addEventListener('touchend', (event) => {
      if (!event.changedTouches.length || !startX) {
        return;
      }
      const deltaX = event.changedTouches[0].clientX - startX;
      const deltaY = event.changedTouches[0].clientY - startY;
      startX = 0;
      startY = 0;
      if (Math.abs(deltaX) < 44 || Math.abs(deltaY) > Math.abs(deltaX)) {
        return;
      }
      state.calendarMonth = shiftMonthKey(state.calendarMonth, deltaX < 0 ? 1 : -1);
      render();
    }, { passive: true });
  }

  if (state.view === 'settings' && state.backup.handle && state.backup.status === 'ready') {
    const handle = state.backup.handle;
    handle.queryPermission({ mode: 'readwrite' }).then((permission) => {
      const next = permission === 'granted' ? 'ready' : 'permission';
      if (next !== state.backup.status) {
        state.backup.status = next;
        render();
      }
    }).catch(() => {});
  }
}

/* ---------- Действия ---------- */

/* Открывает редактор мысли: новую или уже записанную. */
function openEditor(date, thoughtId) {
  const entry = state.entries[date];
  const existing = entry && thoughtId
    ? (entry.thoughts || []).find((thought) => thought.id === thoughtId)
    : null;

  if (existing) {
    state.draft = Object.assign(clone(existing), { date, fromDate: date, isNew: false });
  } else {
    state.draft = Object.assign(newThought(), { date, fromDate: null, isNew: true });
  }

  state.hintIndex = 0;
  state.newTag = '';
  state.focusBind = 'text';
  render();
}

function validDayKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

async function saveThought() {
  const draft = state.draft;
  if (!draft) {
    return;
  }

  const origin = draft.fromDate || null;
  const currentDate = validDayKey(draft.date) ? draft.date : (origin || todayKey());
  const now = Date.now();
  state.draft = null;

  const thought = {
    id: draft.id,
    time: draft.time || currentTime(),
    title: String(draft.title || ''),
    text: String(draft.text || ''),
    tags: uniqueTags(draft.tags),
    photos: draft.photos || [],
    createdAt: draft.createdAt || now
  };

  if (isThoughtEmpty(thought)) {
    if (!draft.isNew && origin) {
      const source = state.entries[origin];
      if (source) {
        source.thoughts = (source.thoughts || []).filter((item) => item.id !== thought.id);
        source.updatedAt = now;
        if (isEmpty(source)) {
          delete state.entries[origin];
        }
        await persist();
      }
    }
    render();
    return;
  }

  // При переносе мысль убирается из прежнего дня; пустой прежний день удаляется.
  if (!draft.isNew && origin) {
    const source = state.entries[origin];
    if (source) {
      const before = (source.thoughts || []).length;
      source.thoughts = (source.thoughts || []).filter((item) => item.id !== thought.id);
      if (source.thoughts.length !== before) {
        source.updatedAt = now;
        if (isEmpty(source)) {
          delete state.entries[origin];
        }
      }
    }
  }

  const target = state.entries[currentDate] || newEntry(currentDate);
  target.thoughts = target.thoughts || [];
  const index = target.thoughts.findIndex((item) => item.id === thought.id);
  if (index >= 0) {
    target.thoughts[index] = thought;
  } else {
    target.thoughts.push(thought);
  }
  target.thoughts = sortedThoughts(target);
  target.updatedAt = now;
  state.entries[currentDate] = target;
  await persist();

  // После переноса открывается страница нового дня.
  if (origin && origin !== currentDate) {
    openDay(currentDate);
  } else {
    render();
  }
}

async function deleteThought() {
  const draft = state.draft;
  if (!draft) {
    return;
  }
  if (!window.confirm('Удалить мысль?')) {
    return;
  }

  const date = draft.date;
  const entry = state.entries[date];
  state.draft = null;

  if (entry) {
    entry.thoughts = (entry.thoughts || []).filter((item) => item.id !== draft.id);
    entry.updatedAt = Date.now();
    if (isEmpty(entry)) {
      delete state.entries[date];
    }
    await persist();
  }
  render();
}

/* Настроение, погода, заголовок и важный день — всё того же дня. */
function openDayDetails(date) {
  const existing = state.entries[date];
  const base = existing ? clone(existing) : newEntry(date);
  state.dayDraft = {
    date,
    title: String(base.title || ''),
    mood: base.mood || '',
    important: !!base.important,
    weather: base.weather || { temperature: null, condition: '', manual: false }
  };
  state.weatherError = null;
  state.weatherLoading = false;
  render();
}

async function saveDayDetails() {
  const draft = state.dayDraft;
  if (!draft) {
    return;
  }

  state.dayDraft = null;
  const date = draft.date;
  const existing = state.entries[date];
  const now = Date.now();

  const weather = {
    temperature: normalizeTemp(draft.weather && draft.weather.temperature),
    condition: String((draft.weather && draft.weather.condition) || '').trim(),
    manual: !!(draft.weather && draft.weather.manual)
  };

  if (!existing) {
    const entry = newEntry(date);
    entry.title = String(draft.title || '');
    entry.mood = draft.mood || '';
    entry.important = !!draft.important;
    entry.weather = weather;
    if (!isEmpty(entry)) {
      state.entries[date] = entry;
      await persist();
    }
    render();
    return;
  }

  existing.title = String(draft.title || '');
  existing.mood = draft.mood || '';
  existing.important = !!draft.important;
  existing.weather = weather;
  existing.updatedAt = now;
  if (isEmpty(existing)) {
    delete state.entries[date];
  }
  await persist();
  render();
}

function addDraftPhoto(photo) {
  if (!state.draft) {
    return;
  }
  state.draft.photos = (state.draft.photos || []).concat([photo]);
  render();
}

function removeDraftPhoto(index) {
  if (!state.draft || !state.draft.photos) {
    return;
  }
  state.draft.photos.splice(index, 1);
  render();
}

function addTagToDraft() {
  const draft = state.draft;
  if (!draft) {
    return;
  }
  const entries = uniqueTags((draft.tags || []).concat([state.newTag]));
  draft.tags = entries;
  state.newTag = '';
  state.focusBind = 'newTag';
  render();
}

function removeTagFromDraft(name) {
  if (!state.draft) {
    return;
  }
  const lowered = String(name || '').toLowerCase();
  state.draft.tags = (state.draft.tags || []).filter((tag) => tag.toLowerCase() !== lowered);
  render();
}

function insertHint() {
  const draft = state.draft;
  if (!draft) {
    return;
  }
  const question = HINTS[state.hintIndex % HINTS.length];
  const text = String(draft.text || '');
  draft.text = text.trim() ? question + '\n' + text : question + '\n';
  state.hintIndex = (state.hintIndex + 1) % HINTS.length;
  state.focusBind = 'text';
  render();
}

function nextHint() {
  state.hintIndex = (state.hintIndex + 1) % HINTS.length;
  render();
}

function openNoteEditor(date, noteId) {
  const entry = state.entries[date];
  const existing = entry && noteId ? (entry.notes || []).find((note) => note.id === noteId) : null;
  state.noteDraft = existing
    ? { date, id: existing.id, time: existing.time, text: existing.text }
    : { date, id: uid(), time: currentTime(), text: '' };
  state.focusBind = 'noteText';
  render();
}

async function saveNote() {
  const draft = state.noteDraft;
  if (!draft) {
    return;
  }
  state.noteDraft = null;

  const entry = state.entries[draft.date];
  const text = String(draft.text || '').trim();
  const time = draft.time || currentTime();
  let changed = false;

  if (text) {
    const target = entry || newEntry(draft.date);
    const note = { id: draft.id, time, text };
    target.notes = target.notes || [];
    const index = target.notes.findIndex((item) => item.id === draft.id);
    if (index >= 0) {
      target.notes[index] = note;
    } else {
      target.notes.push(note);
    }
    target.notes = sortNotes(target.notes);
    target.updatedAt = Date.now();
    state.entries[draft.date] = target;
    changed = true;
  } else if (entry) {
    const index = (entry.notes || []).findIndex((item) => item.id === draft.id);
    if (index >= 0) {
      entry.notes.splice(index, 1);
      entry.updatedAt = Date.now();
      if (isEmpty(entry)) {
        delete state.entries[draft.date];
      }
      changed = true;
    }
  }

  if (changed) {
    await persist();
  }
  render();
}

async function deleteDay(date) {
  if (!state.entries[date]) {
    return;
  }
  if (!window.confirm('Удалить день? Запись, заметки и фотографии этого дня будут удалены.')) {
    return;
  }
  delete state.entries[date];
  await persist();
  if (state.view === 'day') {
    back();
  } else {
    render();
  }
}

async function renameTag(oldName) {
  const next = window.prompt('Новое название темы', oldName);
  if (next === null) {
    return;
  }
  const cleaned = next.replace(/#/g, '').trim();
  const old = oldName.toLowerCase();
  if (!cleaned || cleaned.toLowerCase() === old) {
    state.tagMenu = null;
    render();
    return;
  }

  Object.values(state.entries).forEach((entry) => {
    (entry.thoughts || []).forEach((thought) => {
      if (!thought.tags || !thought.tags.length) {
        return;
      }
      if (!thought.tags.some((tag) => tag.toLowerCase() === old)) {
        return;
      }
      thought.tags = thought.tags.filter((tag) => tag.toLowerCase() !== old);
      if (!thought.tags.some((tag) => tag.toLowerCase() === cleaned.toLowerCase())) {
        thought.tags.push(cleaned);
      }
      entry.updatedAt = Date.now();
    });
  });

  state.tagMenu = null;
  if (state.tagName && state.tagName.toLowerCase() === old) {
    state.tagName = cleaned;
  }
  await persist();
  render();
}

async function deleteTag(name) {
  if (!window.confirm(`Удалить тему «#${name}»? Она будет снята со всех записей.`)) {
    return;
  }
  const lowered = name.toLowerCase();
  Object.values(state.entries).forEach((entry) => {
    let changed = false;
    (entry.thoughts || []).forEach((thought) => {
      if (!thought.tags || !thought.tags.length) {
        return;
      }
      const before = thought.tags.length;
      thought.tags = thought.tags.filter((tag) => tag.toLowerCase() !== lowered);
      if (thought.tags.length !== before) {
        changed = true;
      }
    });
    if (changed) {
      entry.updatedAt = Date.now();
    }
  });
  state.tagMenu = null;
  await persist();
  render();
}

/* ---------- Фотографии ---------- */

function processImage(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const max = 1400;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      try {
        resolve({ id: uid(), src: canvas.toDataURL('image/jpeg', 0.72) });
      } catch (error) {
        resolve(null);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    image.src = url;
  });
}

async function readPhotoFiles(files) {
  const result = [];
  for (const file of Array.prototype.slice.call(files)) {
    if (file.type && !file.type.startsWith('image/')) {
      continue;
    }
    const photo = await processImage(file);
    if (photo) {
      result.push(photo);
    }
  }
  return result;
}

/* ---------- События ---------- */

function onClick(event) {
  if (event.target.classList && event.target.classList.contains('sheet-backdrop')) {
    if (state.draft) {
      state.draft = null;
    }
    if (state.dayDraft) {
      state.dayDraft = null;
    }
    if (state.noteDraft) {
      state.noteDraft = null;
    }
    if (state.restoreSheet) {
      state.restoreSheet = false;
    }
    render();
    return;
  }

  const target = event.target.closest ? event.target.closest('[data-action]') : null;
  if (!target) {
    return;
  }
  const action = target.dataset.action;

  switch (action) {
    case 'tab':
      switchTab(target.dataset.tab);
      break;
    case 'write':
      openEditor(todayKey(), null);
      break;
    case 'add-thought':
    case 'edit-day':
      openEditor(target.dataset.date, null);
      break;
    case 'edit-thought':
      openEditor(target.dataset.date, target.dataset.thought);
      break;
    case 'save-entry':
      saveThought();
      break;
    case 'save-thought-file':
      saveThoughtFile();
      break;
    case 'share-thought':
      shareThought();
      break;
    case 'delete-thought':
      deleteThought();
      break;
    case 'edit-day-details':
      openDayDetails(target.dataset.date);
      break;
    case 'save-day-details':
      saveDayDetails();
      break;
    case 'day-mood': {
      if (!state.dayDraft) {
        break;
      }
      const mood = target.dataset.mood;
      state.dayDraft.mood = state.dayDraft.mood === mood ? '' : mood;
      render();
      break;
    }
    case 'hint':
      insertHint();
      break;
    case 'hint-next':
      nextHint();
      break;
    case 'add-tag':
      addTagToDraft();
      break;
    case 'remove-tag':
      removeTagFromDraft(target.dataset.tag);
      break;
    case 'remove-photo':
      removeDraftPhoto(Number(target.dataset.index));
      break;
    case 'weather-auto':
      fetchWeather();
      break;
    case 'weather-manual':
      if (state.dayDraft) {
        state.dayDraft.weather = {
          temperature: state.dayDraft.weather ? state.dayDraft.weather.temperature : null,
          condition: state.dayDraft.weather ? state.dayDraft.weather.condition : '',
          manual: true
        };
        render();
      }
      break;
    case 'open-day':
      openDay(target.dataset.date);
      break;
    case 'open-tag':
      openTag(target.dataset.tag);
      break;
    case 'open-tags':
      pushHistory();
      state.view = 'tags';
      state.tagMenu = null;
      render();
      scrollTop();
      break;
    case 'back':
      back();
      break;
    case 'delete-day':
      deleteDay(target.dataset.date);
      break;
    case 'add-note':
      openNoteEditor(target.dataset.date, null);
      break;
    case 'edit-note':
      openNoteEditor(target.dataset.date, target.dataset.note);
      break;
    case 'save-note':
      saveNote();
      break;
    case 'delete-note-current':
      if (state.noteDraft) {
        state.noteDraft.text = '';
        saveNote();
      }
      break;
    case 'feed-filter':
      state.feedFilter = target.dataset.filter || 'all';
      render();
      break;
    case 'cal-shift':
      state.calendarMonth = shiftMonthKey(state.calendarMonth, Number(target.dataset.delta) || 1);
      render();
      break;
    case 'calendar-today':
      state.calendarMonth = currentMonth();
      state.calendarSelected = todayKey();
      render();
      break;
    case 'cal-day':
      state.calendarSelected = target.dataset.date;
      openDay(target.dataset.date);
      break;
    case 'open-summary':
      openSummary(target.dataset.month);
      break;
    case 'open-week':
      openWeek(target.dataset.date);
      break;
    case 'week-shift':
      state.weekStart = addDaysKey(state.weekStart || mondayOf(todayKey()), (Number(target.dataset.delta) || 1) * 7);
      render();
      break;
    case 'open-year':
      openYear(target.dataset.year);
      break;
    case 'year-shift':
      state.year = (Number(state.year) || new Date().getFullYear()) + (Number(target.dataset.delta) || 1);
      render();
      break;
    case 'summary-shift':
      state.summaryMonth = shiftMonthKey(state.summaryMonth, Number(target.dataset.delta) || 1);
      render();
      break;
    case 'search-clear':
      state.search = '';
      state.searchFrom = '';
      state.searchTo = '';
      state.searchMood = '';
      state.focusBind = 'search';
      render();
      break;
    case 'search-mood': {
      const mood = target.dataset.mood || '';
      state.searchMood = state.searchMood === mood ? '' : mood;
      state.focusBind = 'search';
      render();
      break;
    }
    case 'tag-menu': {
      const name = target.dataset.tag;
      state.tagMenu = state.tagMenu === name ? null : name;
      render();
      break;
    }
    case 'tag-rename':
      renameTag(target.dataset.tag);
      break;
    case 'tag-delete':
      deleteTag(target.dataset.tag);
      break;
    case 'pick-folder':
      pickBackupFolder();
      break;
    case 'backup-now':
      backupNow();
      break;
    case 'restore-open':
      state.restoreSheet = true;
      render();
      break;
    case 'restore-folder':
      restoreFromFolder();
      break;
    case 'restore-cancel':
      state.restoreSheet = false;
      render();
      break;
    case 'backup-permission':
      (async () => {
        const saved = await writeBackup(true);
        showToast(saved ? `Копия сохранена в папку «${state.backup.name}»` : 'Записать копию не удалось.');
        render();
      })();
      break;
    case 'check-update':
      checkUpdate(true);
      break;
    case 'apply-update':
      applyUpdate();
      break;
    case 'passcode-set':
      openPasscode('set');
      break;
    case 'passcode-change':
      openPasscode('change');
      break;
    case 'passcode-remove':
      openPasscode('remove');
      break;
    case 'passcode-next':
      passcodeNext();
      break;
    case 'passcode-cancel':
      state.passcodeDraft = null;
      render();
      break;
    case 'unlock-passcode':
      unlockWithPasscode();
      break;
    case 'unlock-faceid':
      unlockWithFaceId();
      break;
    case 'lock-now':
      lockApp();
      break;
    case 'export-pdf-today':
      exportPDF('today');
      break;
    case 'export-pdf-all':
      exportPDF('all');
      break;
    case 'export-text':
      exportText();
      break;
    default:
      break;
  }
}

function onInput(event) {
  const element = event.target;
  if (!element || !element.dataset) {
    return;
  }
  const bind = element.dataset.bind;
  if (!bind) {
    return;
  }

  if (bind === 'search') {
    state.search = element.value;
    syncSearchResults();
    return;
  }

  if (bind === 'searchFrom' || bind === 'searchTo') {
    if (element.value === '' || validDayKey(element.value)) {
      if (bind === 'searchFrom') {
        state.searchFrom = element.value;
      } else {
        state.searchTo = element.value;
      }
      syncSearchResults();
    }
    return;
  }

  if (bind === 'lockInput') {
    state.lockAttempt = element.value;
    return;
  }

  if (bind === 'passcode' && state.passcodeDraft) {
    state.passcodeDraft.value = element.value;
    return;
  }

  if (state.draft) {
    if (bind === 'title') {
      state.draft.title = element.value;
    } else if (bind === 'text') {
      state.draft.text = element.value;
    } else if (bind === 'newTag') {
      state.newTag = element.value;
    } else if (bind === 'thoughtTime') {
      state.draft.time = element.value;
    } else if (bind === 'thoughtDate' && validDayKey(element.value)) {
      state.draft.date = element.value;
    }
    return;
  }

  if (state.dayDraft) {
    if (bind === 'dayTitle') {
      state.dayDraft.title = element.value;
    } else if (bind === 'weatherTemp') {
      state.dayDraft.weather = state.dayDraft.weather || { temperature: null, condition: '', manual: true };
      state.dayDraft.weather.temperature = element.value;
    } else if (bind === 'weatherCondition') {
      state.dayDraft.weather = state.dayDraft.weather || { temperature: null, condition: '', manual: true };
      state.dayDraft.weather.condition = element.value;
    }
    return;
  }

  if (state.noteDraft) {
    if (bind === 'noteText') {
      state.noteDraft.text = element.value;
      const remove = document.querySelector('[data-action="delete-note-current"]');
      if (remove) {
        remove.hidden = !element.value.trim();
      }
    } else if (bind === 'noteTime') {
      state.noteDraft.time = element.value;
    }
  }
}

function onChange(event) {
  const element = event.target;
  if (!element) {
    return;
  }

  if (element.dataset && element.dataset.change === 'lock-enabled') {
    const lock = state.lock;
    if (element.checked && (!lock.hash || !lock.salt)) {
      element.checked = false;
      openPasscode('set');
      return;
    }
    lock.enabled = element.checked;
    persistLock();
    render();
    return;
  }

  if (element.dataset && element.dataset.change === 'lock-faceid') {
    if (element.checked) {
      enableFaceId();
    } else {
      disableFaceId();
    }
    return;
  }

  if (element.dataset && element.dataset.change === 'day-important' && state.dayDraft) {
    state.dayDraft.important = element.checked;
    return;
  }

  if (element.dataset && element.dataset.bind === 'thoughtTime' && state.draft) {
    state.draft.time = element.value;
    return;
  }

  if (element.dataset && element.dataset.bind === 'noteTime' && state.noteDraft) {
    state.noteDraft.time = element.value;
    return;
  }

  if (element.dataset && element.dataset.photo) {
    const files = element.files;
    element.value = '';
    if (!files || !files.length) {
      return;
    }
    if (element.dataset.photo === 'draft') {
      readPhotoFiles(files).then((photos) => {
        if (!state.draft) {
          return;
        }
        state.draft.photos = (state.draft.photos || []).concat(photos);
        render();
      });
    }
  }

  if (element.dataset && element.dataset.restore) {
    const file = element.files && element.files[0];
    element.value = '';
    if (file) {
      restoreFromFile(file);
    }
  }
}

/* ---------- Запуск ---------- */

function init() {
  state.canCapture = typeof window.matchMedia === 'function'
    && window.matchMedia('(pointer: coarse)').matches;

  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') {
      return;
    }
    const tag = event.target && event.target.tagName;
    if (tag === 'BUTTON') {
      return;
    }
    if (state.lock.enabled && state.lock.locked) {
      event.preventDefault();
      unlockWithPasscode();
    } else if (state.passcodeDraft) {
      event.preventDefault();
      passcodeNext();
    }
  });

  window.addEventListener('afterprint', () => {
    if (state.print) {
      state.print = null;
      render();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (state.lock.enabled) {
        lockApp();
      }
      return;
    }
    if (document.visibilityState === 'visible') {
      checkUpdateSoon(false);
      if (state.lock.enabled && state.lock.locked) {
        if (!state.lock.busy) {
          state.lockError = '';
          render();
        }
        autoFaceId();
      }
    }
  });

  registerSW();
  refreshFaceIdAvailability();

  loadState().then(() => {
    render();
    checkUpdateSoon(false);
    autoFaceId();
  });
}

init();
