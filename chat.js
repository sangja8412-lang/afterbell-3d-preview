/* ------------------------------------------------------------------ *
 *  장마감 대기실 — 종목방별 실시간 채팅
 *
 *  같은 테마(아이렌·반도체·테슬라) 방에 들어와 있는 사람끼리만 보이는
 *  익명 채팅. 작은 성당과 같은 Firebase Realtime Database(Spark, $0)를
 *  쓰되 데이터는 afterbell-chat/{room} 아래에만 두어 성당 데이터와
 *  섞이지 않는다. 부수기·파괴 상태는 지금처럼 내 화면에만 남는다.
 * ------------------------------------------------------------------ */

import {
  RULES,
  REPORT_REASONS,
  blockedEntries,
  blockUser,
  giveConsent,
  hasConsent,
  isBlocked,
  maskText,
  setReportSink,
  submitReport,
  unblockUser,
  wasMasked,
} from './safety.js?v=20261212e';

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
const REPORTS_PATH = 'afterbell-reports';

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
  const rulesButton = document.querySelector('#chat-rules-btn');
  const blockedButton = document.querySelector('#chat-blocked-btn');
  const blockedCount = document.querySelector('#chat-blocked-count');

  /* --- 안전장치 화면(규칙 동의·신고/차단·차단 관리) --- */
  const rulesLayer = document.querySelector('#rules');
  const rulesList = document.querySelector('#rules-list');
  const rulesCheck = document.querySelector('#rules-check');
  const rulesOk = document.querySelector('#rules-ok');
  const rulesClose = document.querySelector('#rules-close');
  const rulesLater = document.querySelector('#rules-later');
  const safetyLayer = document.querySelector('#safety-sheet');
  const safetyTitle = document.querySelector('#safety-title');
  const safetyWho = document.querySelector('#safety-who');
  const safetyReasons = document.querySelector('#safety-reasons');
  const safetyReport = document.querySelector('#safety-report');
  const safetyBlock = document.querySelector('#safety-block');
  const safetyClose = document.querySelector('#safety-close');
  const safetyDone = document.querySelector('#safety-done');
  const safetyDoneText = document.querySelector('#safety-done-text');
  const safetyDoneBlock = document.querySelector('#safety-done-block');
  const safetyDoneClose = document.querySelector('#safety-done-close');
  const blockedLayer = document.querySelector('#blocked-layer');
  const blockedListEl = document.querySelector('#blocked-list');
  const blockedEmpty = document.querySelector('#blocked-empty');
  const blockedClose = document.querySelector('#blocked-close');

  if (!wrap || !bar || !historyBox) return { setRoom() {}, open() {}, close() {}, toggle() {}, destroy() {} };

  const me = identity();
  const safety = { target: null, reason: 'abuse', mode: 'form' };
  const state = {
    room: ROOM_TITLE[room] ? room : 'IREN',
    messages: [],
    lastKey: '',
    unread: 0,
    open: false,
    historyOpen: false,
    typing: false,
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

    if (!mine) {
      const flag = document.createElement('button');
      flag.type = 'button';
      flag.className = 'chat-msg-flag';
      flag.title = '신고·차단';
      flag.setAttribute('aria-label', (message.n || '이 사용자') + ' 님 메시지 신고·차단');
      flag.innerHTML = '<span aria-hidden="true">🚩</span>';
      flag.addEventListener('click', (event) => {
        event.stopPropagation();
        openSafety({ id: message.s, name: message.n, text: message.m });
      });
      head.append(flag);
    }

    const body = document.createElement('p');
    body.className = 'chat-msg-text';
    body.textContent = maskText(message.m);

    item.append(head, body);
    return item;
  }

  function nearBottom() {
    return log.scrollHeight - log.scrollTop - log.clientHeight < 44;
  }

  function render(forceScroll = false) {
    const stick = forceScroll || nearBottom();
    log.replaceChildren();
    const visible = state.messages.filter((message) => !isBlocked(message.s, message.n));
    const hidden = state.messages.length - visible.length;
    if (hidden > 0) {
      const note = document.createElement('li');
      note.className = 'chat-blocked-note';
      const text = document.createElement('span');
      text.textContent = '차단한 사용자의 메시지 ' + hidden + '개를 숨겼어요 · ';
      const manage = document.createElement('button');
      manage.type = 'button';
      manage.textContent = '차단 관리';
      manage.addEventListener('click', openBlocked);
      note.append(text, manage);
      log.append(note);
    }
    if (!visible.length) {
      const empty = document.createElement('li');
      empty.className = 'chat-empty';
      empty.textContent = hidden > 0
        ? '차단한 사용자의 말만 있었어요. 차단을 풀면 다시 보여요.'
        : '아직 조용해요. ' + ROOM_TITLE[state.room] + '에 먼저 한마디 남겨 보세요.';
      log.append(empty);
    } else {
      for (const message of visible) log.append(node(message));
    }
    paintBlockedCount();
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
      // 신고는 Firebase(afterbell-reports)로 보낸다 — 실패하면 기기 안에 남는다.
      setReportSink((report) => state.dbMod.push(
        state.dbMod.ref(state.db, REPORTS_PATH + '/' + report.room),
        { by: report.by, bn: report.bn, to: report.to, n: report.n, r: report.r, m: report.m, t: report.t },
      ));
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
        if (isBlocked(message.s, message.n)) continue;
        if (state.bubbled.has(message.key)) continue;
        state.bubbled.add(message.key);
        document.dispatchEvent(new CustomEvent('afterbell:chat', {
          detail: { key: message.key, n: message.n, m: message.m, t: message.t, s: message.s },
        }));
      }
      if (state.bubbled.size > 120) state.bubbled.clear();
      if (appended && known !== '' && newest.s !== me.id && !isBlocked(newest.s, newest.n)) {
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
    if (!hasConsent()) { openRules(); return; }
    const raw = input.value.replace(/\s+/g, ' ').trim();
    if (!raw) return;
    if (raw.length > MAX_LEN) { say('조금 짧게 — ' + MAX_LEN + '자까지 보낼 수 있어요.'); return; }
    const text = maskText(raw);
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
      if (wasMasked(raw)) say('욕설·링크 같은 표현은 가려서 보냈어요.');
      log.scrollTop = log.scrollHeight;
      // 보내고 나면 키보드를 내려 접어 두었던 하단 도구·조이스틱을 원래대로 돌려놓는다.
      input.blur();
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
    if (!hasConsent()) { openRules(); return; }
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
    nameInput?.blur();
    setTyping(false);
  }

  function togglePanel() {
    if (state.open) close(); else open();
  }

  /* --- 이용 규칙 동의 (Guideline 1.2) ------------------------------ */

  function paintRules() {
    if (!rulesList) return;
    rulesList.replaceChildren();
    for (const line of RULES.items) {
      const item = document.createElement('li');
      item.textContent = line;
      rulesList.append(item);
    }
  }

  function openRules() {
    if (!rulesLayer) return;
    paintRules();
    if (rulesCheck) rulesCheck.checked = false;
    if (rulesOk) rulesOk.disabled = true;
    rulesLayer.hidden = false;
    rulesCheck?.focus({ preventScroll: true });
  }

  function closeRules() {
    if (rulesLayer) rulesLayer.hidden = true;
  }

  function acceptRules() {
    if (!rulesCheck?.checked) return;
    giveConsent();
    closeRules();
    open();
  }

  /* --- 신고·차단 시트 ---------------------------------------- */

  function paintReasons() {
    if (!safetyReasons) return;
    safetyReasons.replaceChildren();
    for (const reason of REPORT_REASONS) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'safety-chip';
      chip.dataset.reason = reason.id;
      chip.setAttribute('role', 'radio');
      chip.setAttribute('aria-checked', String(safety.reason === reason.id));
      chip.textContent = reason.label;
      chip.addEventListener('click', () => {
        safety.reason = reason.id;
        for (const other of safetyReasons.querySelectorAll('.safety-chip')) {
          other.setAttribute('aria-checked', String(other.dataset.reason === reason.id));
        }
      });
      safetyReasons.append(chip);
    }
  }

  function openSafety(target) {
    if (!safetyLayer) return;
    safety.target = target || null;
    safety.mode = 'form';
    if (safetyTitle) safetyTitle.textContent = '신고 · 차단';
    if (safetyWho) {
      safetyWho.textContent = (target?.name || '이 사용자') + ' 님이 보낸 말';
      safetyWho.hidden = false;
    }
    paintReasons();
    if (safetyDone) safetyDone.hidden = true;
    if (safetyReasons) safetyReasons.hidden = false;
    safetyReport?.removeAttribute('hidden');
    safetyBlock?.removeAttribute('hidden');
    safetyLayer.hidden = false;
    safetyReport?.focus({ preventScroll: true });
  }

  function closeSafety() {
    if (safetyLayer) safetyLayer.hidden = true;
    safety.mode = 'form';
  }

  async function reportCurrent() {
    const target = safety.target;
    if (!target) return;
    const label = REPORT_REASONS.find((reason) => reason.id === safety.reason)?.label || '기타';
    safetyReport?.setAttribute('disabled', 'true');
    await submitReport({
      room: state.room,
      targetId: target.id,
      targetName: target.name,
      reason: safety.reason,
      text: target.text,
      reporterId: me.id,
      reporterName: me.name,
    });
    safetyReport?.removeAttribute('disabled');
    safety.mode = 'done';
    if (safetyTitle) safetyTitle.textContent = '신고가 접수됐어요';
    if (safetyWho) {
      safetyWho.textContent = (target.name || '이 사용자') + ' 님 · ' + label + ' 사유로 운영자에게 전달했어요.';
    }
    if (safetyReasons) safetyReasons.hidden = true;
    safetyReport?.setAttribute('hidden', 'true');
    if (safetyBlock) safetyBlock.setAttribute('hidden', 'true');
    if (safetyDone) safetyDone.hidden = false;
    if (safetyDoneText) safetyDoneText.textContent = '같은 사람의 말이 더 보이지 않게 차단할까요? 차단은 나중에 풀 수 있어요.';
    document.dispatchEvent(new CustomEvent('afterbell:toast', { detail: { message: '🚩 신고가 접수됐어요' } }));
  }

  function blockTarget(target) {
    if (!target) return;
    blockUser({ id: target.id, name: target.name });
    closeSafety();
    render(true);
    say((target.name || '이 사용자') + ' 님을 차단했어요. 차단 관리는 이력의 🚫에서 풀 수 있어요.');
    document.dispatchEvent(new CustomEvent('afterbell:toast', { detail: { message: '🚫 ' + (target.name || '이 사용자') + ' 님을 차단했어요' } }));
  }

  /* --- 차단 관리 -------------------------------------------------- */

  function paintBlockedCount() {
    const count = blockedEntries().length;
    if (blockedCount) blockedCount.textContent = count > 9 ? '9+' : String(count);
    if (blockedButton) {
      blockedButton.hidden = count === 0;
      blockedButton.setAttribute('aria-label', '차단 관리 — ' + count + '명 차단 중');
    }
  }

  function paintBlockedList() {
    if (!blockedListEl) return;
    const entries = blockedEntries();
    blockedListEl.replaceChildren();
    if (blockedEmpty) blockedEmpty.hidden = entries.length > 0;
    for (const entry of entries) {
      const item = document.createElement('li');
      const name = document.createElement('b');
      name.textContent = entry.name || '이름 없는 사용자';
      const when = document.createElement('em');
      when.textContent = entry.at ? new Date(entry.at).toLocaleDateString('ko-KR') + ' 차단' : '차단됨';
      const free = document.createElement('button');
      free.type = 'button';
      free.textContent = '해제';
      free.setAttribute('aria-label', (entry.name || '이 사용자') + ' 님 차단 해제');
      free.addEventListener('click', () => {
        unblockUser(entry.id);
        paintBlockedList();
        render(true);
        say((entry.name || '이 사용자') + ' 님의 차단을 풀었어요.');
      });
      item.append(name, when, free);
      blockedListEl.append(item);
    }
  }

  function openBlocked() {
    if (!blockedLayer) return;
    paintBlockedList();
    blockedLayer.hidden = false;
  }

  function closeBlocked() {
    if (blockedLayer) blockedLayer.hidden = true;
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
  historyToggle.addEventListener('click', () => {
    // 입력 중에 이력을 펼치려면 먼저 키보드를 내린다 — 이력 패널이 3D 화면을 덮지 않게.
    if (state.typing) input.blur();
    setHistory(!state.historyOpen);
  });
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

  // 안전장치 화면 — 규칙 동의 · 신고/차단 · 차단 관리
  rulesCheck?.addEventListener('change', () => { if (rulesOk) rulesOk.disabled = !rulesCheck.checked; });
  rulesOk?.addEventListener('click', acceptRules);
  rulesClose?.addEventListener('click', closeRules);
  rulesLater?.addEventListener('click', closeRules);
  safetyClose?.addEventListener('click', closeSafety);
  safetyReport?.addEventListener('click', reportCurrent);
  safetyBlock?.addEventListener('click', () => blockTarget(safety.target));
  safetyDoneBlock?.addEventListener('click', () => blockTarget(safety.target));
  safetyDoneClose?.addEventListener('click', closeSafety);
  blockedClose?.addEventListener('click', closeBlocked);
  rulesButton?.addEventListener('click', openRules);
  blockedButton?.addEventListener('click', openBlocked);
  document.addEventListener('afterbell:blockchange', () => {
    render(true);
    if (blockedLayer && !blockedLayer.hidden) paintBlockedList();
  });

  // 키보드가 올라와도 앱이 화면 위로 밀려 나가지 않게 한다(iOS 앱·사파리).
  // · iOS WKWebView는 웹뷰 높이를 줄이는 대신 문서 전체를 키보드 위로 밀어 올려서
  //   상단 방 전환 바·캐릭터 머리·머리 위 말풍선이 화면 밖으로 잘려 나갔다(IMG_0756).
  // · 아이폰 앱(Capacitor Keyboard resize:native)에서는 네이티브가 이미 웹뷰 틀을 키보드 바로
  //   위까지 줄여 준다. 그래서 앱 안에서는 visualViewport 값을 쓰지 않고 웹뷰 높이(window.innerHeight)만
  //   따른다 — 여기에 키보드 높이를 또 빼면 입력바가 화면 한가운데로 떠오른다(IMG_0758).
  //   웹뷰 높이에 맞추면 --kb-inset은 0이고 입력바는 앱 아래 끝 6px = 키보드 바로 위에 앉는다.
  // · 사파리 같은 일반 모바일 웹에서는 지금 보이는 영역(visualViewport의 offsetTop~height)에
  //   #app을 맞춰 화면 밀림을 막고, 겹침값이 남을 때만 --kb-inset으로 더한다.
  // · 평상시(키보드 없음)에는 인라인 스타일을 지워 CSS(top:0, height:100dvh)로 돌린다.
  const viewport = window.visualViewport;
  // iOS 앱(Capacitor Keyboard 플러그인) — 있으면 네이티브가 웹뷰 틀을 줄여 준다.
  const nativeKeys = window.Capacitor?.Plugins?.Keyboard;
  const nativeApp = Boolean(nativeKeys);
  let keyboardFrame = 0;
  let tallestView = Math.round(window.innerHeight) || 0;
  let nativeKeyboard = 0; // iOS 앱(Capacitor)이 알려 주는 키보드 높이

  function applyViewport() {
    const innerH = Math.round(window.innerHeight);
    tallestView = Math.max(tallestView, innerH);
    // 문서(웹뷰 스크롤)가 키보드 위로 밀려 올라갔으면 먼저 제자리로 되돌린다.
    if (window.scrollY || document.scrollingElement?.scrollTop) window.scrollTo(0, 0);

    // ① 아이폰 앱 — 웹뷰 틀이 이미 키보드 위까지 줄어 있다. 그 높이를 그대로 쓴다(중복 축소 금지).
    if (nativeApp) {
      const shrunk = innerH < tallestView - 40; // 웹뷰 틀이 실제로 줄었나
      const kb = shrunk ? 0 : Math.min(nativeKeyboard, Math.max(0, innerH - 220));
      if (!shrunk && kb <= 0) {
        // 키보드 없음 — CSS(top:0·height:100dvh)로 돌린다.
        app.style.top = '';
        app.style.height = '';
        app.style.bottom = '';
      } else {
        // 줄어든 웹뷰 높이 그대로. (플러그인이 틀을 못 줄인 경우에만 키보드 높이만큼 우리가 줄인다.)
        app.style.top = '0px';
        app.style.height = (innerH - kb) + 'px';
        app.style.bottom = 'auto';
      }
      app.style.setProperty('--kb-inset', '0px');
      app.style.setProperty('--chat-kb', '0px');
      return;
    }

    // ② 일반 모바일 웹(사파리 등) — 보이는 영역에 앱을 맞춘다.
    let top = 0;
    let height = innerH;
    if (viewport) {
      const shown = Math.round(viewport.height);
      const offset = Math.max(0, Math.round(viewport.offsetTop));
      if (shown < innerH - 80) {
        // 사파리: 보이는 높이만 키보드 위로 줄어든다.
        top = offset;
        height = shown;
      } else if (offset > 0) {
        // iOS WKWebView: 화면이 위로 밀려 올라갔다 — 지금 보이는 띠에 앱을 다시 앉힌다.
        top = offset;
        height = Math.max(220, innerH - offset);
      }
    }

    const fit = top > 0 || height < innerH;
    app.style.top = fit ? top + 'px' : '';
    app.style.height = fit ? height + 'px' : '';
    app.style.bottom = fit ? 'auto' : '';

    const appBottom = app.getBoundingClientRect().bottom;
    const keyboardTop = viewport ? viewport.offsetTop + viewport.height : innerH;
    const inset = Math.max(0, Math.round(appBottom - keyboardTop));
    app.style.setProperty('--kb-inset', inset + 'px');
    app.style.setProperty('--chat-kb', inset + 'px');
  }

  function syncKeyboard() {
    cancelAnimationFrame(keyboardFrame);
    keyboardFrame = requestAnimationFrame(applyViewport);
  }

  function setTyping(on) {
    const next = Boolean(on) && state.open;
    if (state.typing === next) return;
    state.typing = next;
    if (next) {
      if (state.historyOpen) setHistory(false);
      app.dataset.typing = 'on';
    } else {
      delete app.dataset.typing;
    }
    syncKeyboard();
    // 키보드가 다 올라온 뒤 한 번 더 — iOS는 애니메이션이 끝난 뒤에야 최종 높이를 알려 준다.
    setTimeout(syncKeyboard, 340);
  }

  const onTypingStart = () => setTyping(true);
  const onTypingEnd = () => setTyping(false);
  input.addEventListener('focus', onTypingStart);
  input.addEventListener('blur', onTypingEnd);
  nameInput?.addEventListener('focus', onTypingStart);
  nameInput?.addEventListener('blur', onTypingEnd);

  viewport?.addEventListener('resize', syncKeyboard);
  viewport?.addEventListener('scroll', syncKeyboard);
  window.addEventListener('resize', syncKeyboard);
  window.addEventListener('orientationchange', syncKeyboard);

  // iOS 앱(Capacitor Keyboard 플러그인) — 키보드 높이를 받아 두고, 폼 보조 바(^ v ✓)를 끈다.
  // (앱에서는 웹뷰 틀이 키보드 위까지 줄어들므로 이 높이는 틀이 안 줄었을 때만 쓴다.)
  if (nativeKeys) {
    nativeKeys.addListener?.('keyboardWillShow', (info) => {
      nativeKeyboard = Math.round(Number(info?.keyboardHeight) || 0);
      syncKeyboard();
      setTimeout(syncKeyboard, 300);
    });
    nativeKeys.addListener?.('keyboardDidShow', () => syncKeyboard());
    nativeKeys.addListener?.('keyboardWillHide', () => {
      nativeKeyboard = 0;
      syncKeyboard();
    });
    try { nativeKeys.setAccessoryBarVisible?.({ isVisible: false }); } catch { /* 플러그인 없음 */ }
  }

  paintHead();
  setBadge(0);
  setStateLabel('연결 중', 'pending');
  paintBlockedCount();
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
      window.removeEventListener('resize', syncKeyboard);
      window.removeEventListener('orientationchange', syncKeyboard);
      input.removeEventListener('focus', onTypingStart);
      input.removeEventListener('blur', onTypingEnd);
      nameInput?.removeEventListener('focus', onTypingStart);
      nameInput?.removeEventListener('blur', onTypingEnd);
      cancelAnimationFrame(keyboardFrame);
      delete app.dataset.typing;
      app.style.top = '';
      app.style.height = '';
      app.style.bottom = '';
    },
  };
}
