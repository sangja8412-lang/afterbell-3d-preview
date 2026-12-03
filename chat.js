/* ------------------------------------------------------------------ *
 *  장마감 대기실 — 종목방별 실시간 채팅
 *
 *  같은 테마(아이렌·반도체·테슬라) 방에 들어와 있는 사람끼리만 보이는
 *  익명 채팅. 작은 성당과 같은 Firebase Realtime Database(Spark, $0)를
 *  쓰되 데이터는 afterbell-chat/{room} 아래에만 두어 성당 데이터와
 *  섞이지 않는다. 부수기·파괴 상태는 지금처럼 내 화면에만 남는다.
 * ------------------------------------------------------------------ */

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAGpy_dxNeLMh2tUDCT6-sxjhaz32r1hbQ',
  authDomain: 'little-chapel-live.firebaseapp.com',
  databaseURL: 'https://little-chapel-live-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'little-chapel-live',
  storageBucket: 'little-chapel-live.firebasestorage.app',
  messagingSenderId: '821099455414',
  appId: '1:821099455414:web:52ae39ebdab0827a4e9717',
};

const ROOT = 'afterbell-chat';
const ROOM_TITLE = { IREN: '아이렌 방', SOXL: '반도체 방', TSLA: '테슬라 방' };
const ROOM_HINT = {
  IREN: '아이렌 서버실에 있는 사람들과만 보여요',
  SOXL: '반도체 팹에 있는 사람들과만 보여요',
  TSLA: '테슬라 차고에 있는 사람들과만 보여요',
};
const MAX_LEN = 120;
const KEEP = 50;
const COOLDOWN = 1200;

const NICKNAMES = [
  '존버하는 카피바라', '물타기 장인', '손절은 안 해', '개미 한 마리', '월급루팡',
  '파란불 수집가', '빨간불 기다림', '반도체 낭만', '차트는 무시', '달리는 테슬라',
  '전력 먹는 AI', '분할매수 중독', '오늘도 상한가', '장마감 인내왕', '커피와 존버',
  '퇴근길 투자자', '장중 잠수함', '삼전 사랑꾼', '현금 부자', '미련한 장기투자',
  '손가락만 얇아짐', '눈팅만 3년', '오늘도 관망', '계좌는 초록', '저점 매수 요정',
  '고점 매수 장인', '옆집 부자', '월배당 꿈나무', '카피바라 투자자', '노란 목도리',
  '장 마감이 두려움', '존버 끝에 봄', '무한 분할매수', '한 주만 더', '배당이 좋아',
  '야간 근무 개미', '출근길 차트', '퇴근 후 차트', '쉬는 날도 차트', '장기 보유 중',
];

/* ------------------------------- SDK -------------------------------- */
/* SDK는 Firebase 공식 CDN에서 불러온다(저장소를 가볍게). 한 곳이 막히면 다른 곳을 쓴다. */
const SDK_SOURCES = [
  ['https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js'],
  ['https://cdn.jsdelivr.net/npm/firebase@10.14.1/firebase-app.js',
    'https://cdn.jsdelivr.net/npm/firebase@10.14.1/firebase-database.js'],
];

async function loadSdk() {
  let last;
  for (const [appUrl, dbUrl] of SDK_SOURCES) {
    try {
      return await Promise.all([import(appUrl), import(dbUrl)]);
    } catch (error) {
      last = error;
    }
  }
  throw last;
}

/* ------------------------------- 신원 ------------------------------- */

const ID_KEY = 'afterbell-chat-v1';

function randomId() {
  try {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  } catch { /* fall through */ }
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
}

function pickName() {
  return NICKNAMES[Math.floor(Math.random() * NICKNAMES.length)];
}

/** 이 탭이 사는 동안 같은 닉네임을 쓴다. 새 탭은 새 사람. */
function identity() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(ID_KEY) || 'null');
    if (saved && saved.id && saved.name) return saved;
  } catch { /* private mode */ }
  const next = { id: randomId(), name: pickName() };
  try { sessionStorage.setItem(ID_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

/** 이 탭의 개인 식별자 — 동시접속·난투에서도 같은 사람으로 보인다. */
export function chatIdentity() {
  return identity();
}

function saveName(name) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(ID_KEY) || 'null') || identity();
    sessionStorage.setItem(ID_KEY, JSON.stringify({ id: saved.id, name }));
  } catch { /* ignore */ }
}

function hhmm(stamp) {
  const date = new Date(Number(stamp) || Date.now());
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return hours + ':' + minutes;
}

function colorOf(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return 'hsl(' + (hash % 360) + ' 62% 70%)';
}

/* ------------------------------- 채팅 ------------------------------- */

export function startChat({ room = 'IREN' } = {}) {
  const app = document.querySelector('#app');
  const wrap = document.querySelector('#chat');
  const toggle = document.querySelector('#chat-toggle');
  const badge = document.querySelector('#chat-badge');
  const bar = document.querySelector('#chat-bar');
  const historyBox = document.querySelector('#chat-history');
  const historyToggle = document.querySelector('#chat-history-toggle');
  const historyClose = document.querySelector('#chat-history-close');
  const roomTitle = document.querySelector('#chat-room');
  const stateLabel = document.querySelector('#chat-state');
  const nickButton = document.querySelector('#chat-name');
  const nickLabel = document.querySelector('#chat-nick');
  const nameForm = document.querySelector('#chat-name-form');
  const nameInput = document.querySelector('#chat-name-input');
  const log = document.querySelector('#chat-log');
  const form = document.querySelector('#chat-bar');
  const input = document.querySelector('#chat-input');
  const hint = document.querySelector('#chat-hint');
  const closeButton = document.querySelector('#chat-close');
  const announce = document.querySelector('#chat-announce');

  if (!wrap || !bar || !historyBox) return { setRoom() {}, open() {}, close() {}, toggle() {}, destroy() {} };

  const me = identity();
  const state = {
    room: ROOM_TITLE[room] ? room : 'IREN',
    messages: [],
    lastKey: '',
    unread: 0,
    open: false,
    historyOpen: false,
    ready: false,
    connected: false,
    offRoom: null,
    db: null,
    dbMod: null,
    lastSent: 0,
    lastPrune: 0,
    bubbled: new Set(),
  };

  /* --- 화면 --- */

  function paintHead() {
    roomTitle.textContent = ROOM_TITLE[state.room];
    nickLabel.textContent = me.name;
    nickButton.title = me.name;
    hint.textContent = ROOM_HINT[state.room] + ' · ' + MAX_LEN + '자';
    hint.hidden = true;
  }

  function setStateLabel(text, tone) {
    stateLabel.textContent = text;
    stateLabel.dataset.tone = tone || '';
  }

  function node(message) {
    const mine = message.s === me.id;
    const item = document.createElement('li');
    item.className = 'chat-msg' + (mine ? ' mine' : '');
    item.style.setProperty('--who', colorOf(message.n || '지나가는 개미'));

    const head = document.createElement('div');
    head.className = 'chat-msg-head';
    const who = document.createElement('b');
    who.className = 'chat-msg-who';
    who.textContent = mine ? '나 · ' + (message.n || me.name) : (message.n || '지나가는 개미');
    const when = document.createElement('time');
    when.className = 'chat-msg-time';
    when.textContent = hhmm(message.t);
    head.append(who, when);

    const body = document.createElement('p');
    body.className = 'chat-msg-text';
    body.textContent = message.m;

    item.append(head, body);
    return item;
  }

  function nearBottom() {
    return log.scrollHeight - log.scrollTop - log.clientHeight < 44;
  }

  function render(forceScroll = false) {
    const stick = forceScroll || nearBottom();
    log.replaceChildren();
    if (!state.messages.length) {
      const empty = document.createElement('li');
      empty.className = 'chat-empty';
      empty.textContent = '아직 조용해요. ' + ROOM_TITLE[state.room] + '에 먼저 한마디 남겨 보세요.';
      log.append(empty);
    } else {
      for (const message of state.messages) log.append(node(message));
    }
    if (stick) log.scrollTop = log.scrollHeight;
  }

  function setBadge(count) {
    badge.hidden = count <= 0;
    badge.textContent = count > 9 ? '9+' : String(count);
    toggle.classList.toggle('has-unread', count > 0);
  }

  function preview(message) {
    const text = String(message.m || '').slice(0, 34);
    document.dispatchEvent(new CustomEvent('afterbell:toast', {
      detail: { message: '💬 ' + (message.n || '지나가는 개미') + ': ' + text },
    }));
  }

  /* --- 연결 --- */

  async function connect() {
    setStateLabel('연결 중', 'pending');
    try {
      const [appMod, dbMod] = await loadSdk();
      state.dbMod = dbMod;
      const firebaseApp = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);
      state.db = dbMod.getDatabase(firebaseApp);
      state.ready = true;
      dbMod.onValue(dbMod.ref(state.db, '.info/connected'), (snap) => {
        state.connected = snap.val() === true;
        setStateLabel(state.connected ? '실시간' : '다시 연결 중', state.connected ? 'live' : 'pending');
        if (state.connected) {
          listen();
          prune(true);
        }
      });
      listen();
      setInterval(() => { if (state.open) prune(); }, 600000);
    } catch (error) {
      state.ready = false;
      setStateLabel('연결 안 됨', 'down');
      console.warn('[afterbell] 채팅 연결에 실패했어요.', error);
    }
  }

  function listen() {
    if (!state.ready || !state.db || !state.dbMod) return;
    const { ref, query, limitToLast, onValue } = state.dbMod;
    if (state.offRoom) { try { state.offRoom(); } catch { /* already gone */ } }
    const roomRef = query(ref(state.db, ROOT + '/' + state.room), limitToLast(KEEP));
    state.offRoom = onValue(roomRef, (snap) => {
      const value = snap.val() || {};
      const keys = Object.keys(value).sort();
      const messages = keys.map((key) => ({
        key,
        n: String(value[key]?.n || '지나가는 개미').slice(0, 20),
        m: String(value[key]?.m || '').slice(0, MAX_LEN),
        t: Number(value[key]?.t) || 0,
        s: String(value[key]?.s || ''),
      })).filter((message) => message.m);
      const newest = messages[messages.length - 1];
      const known = state.lastKey;
      const appended = newest && newest.key !== known && (known === '' || newest.key > known);
      state.messages = messages;
      if (newest) state.lastKey = newest.key;
      render(Boolean(appended && newest.s === me.id));
      // 머리 위 말풍선·난투가 같은 대화를 함께 본다 — 방금 오간 줄만(처음 접속한 순간에도).
      for (const message of messages) {
        if (!message.t || Date.now() - message.t > 8000) continue;
        if (state.bubbled.has(message.key)) continue;
        state.bubbled.add(message.key);
        document.dispatchEvent(new CustomEvent('afterbell:chat', {
          detail: { key: message.key, n: message.n, m: message.m, t: message.t, s: message.s },
        }));
      }
      if (state.bubbled.size > 120) state.bubbled.clear();
      if (appended && known !== '' && newest.s !== me.id) {
        if (!state.open) {
          state.unread += 1;
          setBadge(state.unread);
          preview(newest);
        } else if (!state.historyOpen) {
          // 입력바만 떠 있을 때도 이력 버튼이 조용히 빛나 새 대화를 알린다.
          historyToggle.classList.add('has-new');
        }
        if (announce) announce.textContent = newest.n + ': ' + newest.m;
      }
    }, (error) => {
      setStateLabel('읽기 실패', 'down');
      console.warn('[afterbell] 채팅을 읽지 못했어요.', error);
    });
  }

  /** 오래된 대화는 1시간이 지난 것부터 조금씩 정리한다(규칙이 허용하는 범위). */
  async function prune(force = false) {
    const now = Date.now();
    if (!state.ready || (!force && now - state.lastPrune < 590000)) return;
    state.lastPrune = now;
    const base = FIREBASE_CONFIG.databaseURL + '/' + ROOT + '/' + state.room;
    try {
      const response = await fetch(base + '.json');
      if (!response.ok) return;
      const value = (await response.json()) || {};
      const keys = Object.keys(value).sort();
      if (keys.length <= 90) return;
      const old = keys.slice(0, keys.length - 70).filter((key) => now - (Number(value[key]?.t) || now) > 3600000);
      for (const key of old) fetch(base + '/' + key + '.json', { method: 'DELETE' }).catch(() => {});
    } catch { /* 정리는 실패해도 채팅에 지장 없다 */ }
  }

  /* --- 보내기 --- */

  function say(message) {
    hint.hidden = false;
    hint.textContent = message;
    clearTimeout(say.timer);
    say.timer = setTimeout(() => { hint.hidden = true; }, 3200);
  }

  async function send() {
    const text = input.value.replace(/\s+/g, ' ').trim();
    if (!text) return;
    if (text.length > MAX_LEN) { say('조금 짧게 — ' + MAX_LEN + '자까지 보낼 수 있어요.'); return; }
    if (!state.ready || !state.db) { say('아직 연결 중이에요. 잠시만요.'); return; }
    const now = performance.now();
    if (now - state.lastSent < COOLDOWN) { say('조금 천천히 보내 주세요.'); return; }
    state.lastSent = now;
    input.value = '';
    try {
      await state.dbMod.push(state.dbMod.ref(state.db, ROOT + '/' + state.room), {
        n: me.name,
        m: text,
        t: Date.now(),
        s: me.id,
      });
      log.scrollTop = log.scrollHeight;
    } catch (error) {
      input.value = text;
      say('보내지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
      console.warn('[afterbell] 채팅을 보내지 못했어요.', error);
    }
  }

  /* --- 열고 닫기 --- */

  // 이력 패널 — 기본은 접힘. '📜 이력'을 누를 때만 펼친다.
  function setHistory(on) {
    state.historyOpen = Boolean(on) && state.open;
    historyBox.hidden = !state.historyOpen;
    historyToggle.setAttribute('aria-expanded', String(state.historyOpen));
    historyToggle.setAttribute('aria-label', state.historyOpen ? '지난 대화 이력 접기' : '지난 대화 이력 펼치기');
    historyToggle.classList.remove('has-new');
    if (state.historyOpen) render(true);
  }

  function open() {
    state.open = true;
    state.unread = 0;
    setBadge(0);
    bar.hidden = false;
    historyBox.hidden = !state.historyOpen;
    wrap.dataset.open = 'true';
    app.dataset.chat = 'open';
    toggle.setAttribute('aria-expanded', 'true');
    toggle.hidden = true;
    render(true);
    // 화면 가운데를 가리지 않게 1줄 입력바만 띄운다 — 여는 순간 키보드는 올리지 않고,
    // 입력창을 누를 때만 올라온다. 하는 말은 캐릭터 머리 위 말풍선으로 바로 보인다.
  }

  function close() {
    state.open = false;
    state.historyOpen = false;
    bar.hidden = true;
    historyBox.hidden = true;
    historyToggle.setAttribute('aria-expanded', 'false');
    historyToggle.classList.remove('has-new');
    wrap.dataset.open = 'false';
    delete app.dataset.chat;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.hidden = false;
    nameForm.hidden = true;
    hint.hidden = true;
    input.blur();
  }

  function togglePanel() {
    if (state.open) close(); else open();
  }

  /* --- 방 바꾸기 --- */

  function setRoom(next) {
    if (!ROOM_TITLE[next] || next === state.room) return;
    state.room = next;
    state.messages = [];
    state.lastKey = '';
    state.unread = 0;
    setBadge(0);
    if (state.offRoom) { try { state.offRoom(); } catch { /* ignore */ } state.offRoom = null; }
    paintHead();
    render(true);
    listen();
  }

  /* --- 이벤트 --- */

  toggle.addEventListener('click', togglePanel);
  closeButton.addEventListener('click', close);
  historyToggle.addEventListener('click', () => setHistory(!state.historyOpen));
  historyClose.addEventListener('click', () => setHistory(false));
  form.addEventListener('submit', (event) => { event.preventDefault(); send(); });
  form.addEventListener('submit', () => { if (state.historyOpen) render(true); });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); }
  });
  input.addEventListener('input', () => {
    const left = MAX_LEN - input.value.length;
    if (left <= 20) say(left + '자 남았어요.');
  });

  nickButton.addEventListener('click', () => {
    nameForm.hidden = !nameForm.hidden;
    if (!nameForm.hidden) { nameInput.value = me.name; nameInput.focus({ preventScroll: true }); }
  });
  nameForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const next = nameInput.value.replace(/\s+/g, ' ').trim().slice(0, 14);
    if (!next) { nameInput.focus(); return; }
    me.name = next;
    saveName(next);
    paintHead();
    nameForm.hidden = true;
    render(true);
    say('이제 "' + next + '" 닉네임으로 보여요.');
    document.dispatchEvent(new CustomEvent('afterbell:nick', { detail: { name: next } }));
  });

  // 키보드가 올라오면 채팅 창도 함께 올린다(iOS).
  const viewport = window.visualViewport;
  const syncKeyboard = () => {
    const inset = viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
    app.style.setProperty('--chat-kb', Math.round(inset) + 'px');
  };
  viewport?.addEventListener('resize', syncKeyboard);
  viewport?.addEventListener('scroll', syncKeyboard);

  paintHead();
  setBadge(0);
  setStateLabel('연결 중', 'pending');
  render(true);
  connect();

  return {
    setRoom,
    open,
    close,
    toggle: togglePanel,
    destroy() {
      if (state.offRoom) { try { state.offRoom(); } catch { /* ignore */ } }
      viewport?.removeEventListener('resize', syncKeyboard);
      viewport?.removeEventListener('scroll', syncKeyboard);
    },
  };
}
