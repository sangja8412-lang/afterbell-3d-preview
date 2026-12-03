import { roomUpdate } from './api.js?v=20261203e';
import {
  enterBreak,
  enterRest,
  getSpace,
  getTool,
  isHammer,
  playAction,
  refillSmash,
  resetWalker,
  setMarket,
  setShakeEnabled,
  setTool,
  shakeOn,
  swingHammer,
  toggleHammer,
} from './walk.js?v=20261203e';
import { BREAK_THEMES } from './smash.js?v=20261203e';
import { TOOLS } from './tools.js?v=20261203e';
import { startChat } from './chat.js?v=20261203e';

const presence = document.querySelector('#presence');
const status = document.querySelector('#status');
const reaction = document.querySelector('#reaction');
const hero = document.querySelector('#title');
const place = document.querySelector('#place');
const app = document.querySelector('#app');
const visitor = crypto.randomUUID();

const hammerButton = document.querySelector('#hammer');
const hammerIcon = hammerButton.querySelector('.ico');
const hammerLabel = hammerButton.querySelector('.lbl');
const refillButton = document.querySelector('#refill');
const drinkButton = document.querySelector('#drink');
const coffeeButton = document.querySelector('#coffee');
const sighButton = document.querySelector('#sigh');
const spaceBar = document.querySelector('#spaces');
const toolBar = document.querySelector('#tools');
const shakeButton = document.querySelector('#shake-toggle');

const statusTimer = { id: 0 };
let reactionTimer;
let hitTimer;
let market = 'IREN';
let lastCoffee;
let chat;

function showStatus(message) {
  status.textContent = message;
  clearTimeout(statusTimer.id);
  statusTimer.id = setTimeout(() => { status.textContent = ''; }, 4200);
}

function showReaction(message) {
  clearTimeout(reactionTimer);
  reaction.textContent = message;
  reaction.classList.remove('play');
  void reaction.offsetWidth;
  reaction.classList.add('play');
  reactionTimer = setTimeout(() => { reaction.textContent = ''; }, 3600);
}

/* ------------------------------ 공간 · 테마 ------------------------------ */

function renderSpaces() {
  const current = getSpace();
  const items = [
    { space: 'break', icon: '🔨', label: '부수는 방' },
    { space: 'rest', icon: '🌅', label: '쉬는 공간' },
  ];
  spaceBar.replaceChildren();
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.space = item.space;
    button.setAttribute('aria-current', String(item.space === current));
    button.innerHTML = `<span aria-hidden="true">${item.icon}</span> ${item.label}`;
    button.addEventListener('click', () => {
      if (item.space === current) return;
      if (item.space === 'rest') enterRest();
      else enterBreak();
    });
    spaceBar.append(button);
  }
}

function paintTabs() {
  for (const button of document.querySelectorAll('[data-room]')) {
    button.setAttribute('aria-current', String(button.dataset.room === market));
  }
}

function applySpace(detail) {
  market = detail.market ?? market;
  app.dataset.theme = market;
  app.dataset.space = detail.space;
  const title = detail.space === 'rest' ? '노을 테라스' : BREAK_THEMES[market].name;
  hero.textContent = title;
  place.textContent = detail.space === 'rest' ? '쉬는 공간' : '부수는 방';
  document.title = title + ' · 장마감 대기실';
  paintTabs();
  renderSpaces();
  syncHammerUi();
  chat?.setRoom(market);
  const inBreak = detail.space === 'break';
  refillButton.hidden = !inBreak;
  hammerButton.hidden = !inBreak;
  sighButton.hidden = false;
  coffeeButton.hidden = false;
  drinkButton.hidden = false;
  sighButton.querySelector('.lbl').textContent = inBreak ? '열 식히기' : '한숨 돌리기';
  if (detail.hint) showStatus(detail.hint);
}

function syncHammerUi() {
  const on = isHammer();
  const tool = getTool();
  hammerButton.setAttribute('aria-pressed', String(on));
  hammerButton.classList.toggle('active', on);
  hammerIcon.textContent = TOOLS[tool]?.icon ?? '🔨';
  hammerLabel.textContent = on ? '내려놓기' : '도구 들기';
  hammerButton.disabled = getSpace() !== 'break';
  toolBar.hidden = getSpace() !== 'break';
  for (const button of toolBar.querySelectorAll('[data-tool]')) {
    button.setAttribute('aria-pressed', String(button.dataset.tool === tool));
  }
  app.dataset.tool = on ? tool : 'none';
  shakeButton.setAttribute('aria-pressed', String(shakeOn()));
}

/* ------------------------------ 접속 · 커피 ------------------------------ */

let requests = Promise.resolve();
function updateRoom(action) {
  const current = market;
  requests = requests.then(async () => {
    try {
      const data = await roomUpdate({ room: current, visitor, action });
      if (current !== market) return;
      // 동시접속(실시간 presence)이 붙어 있으면 그쪽이 인원을 보여 준다.
      if (document.documentElement.dataset.livePresence !== '1') {
        presence.textContent = data.count === 1 ? '혼자 쉬는 중' : data.count + '명 함께';
      }
      if (action === 'coffee') showReaction(data.sent ? '☕ 옆자리에 커피를 건넸어요' : '☕ 아직 커피를 받을 사람이 없어요');
      if (!action && data.coffee > (lastCoffee ?? 0)) showReaction('☕ 누군가 커피를 건넸어요');
      lastCoffee = data.coffee;
    } catch {
      if (current !== market) return;
      if (document.documentElement.dataset.livePresence !== '1') presence.textContent = '연결 다시 시도 중';
      if (action) showReaction('연결이 끊겼어요. 다시 눌러 주세요.');
    }
  });
}

/* -------------------------------- 버튼 -------------------------------- */

// 독 높이가 공간·도구 모드마다 달라진다 — 채팅 입력바가 항상 독 바로 위에 앉도록 재서 넘긴다.
const dockEl = document.querySelector('.dock');
if (dockEl && 'ResizeObserver' in window) {
  const paintDock = () => app.style.setProperty('--dock-h', Math.round(dockEl.getBoundingClientRect().height) + 'px');
  new ResizeObserver(paintDock).observe(dockEl);
  paintDock();
}

for (const button of document.querySelectorAll('[data-room]')) {
  button.addEventListener('click', () => {
    const next = button.dataset.room;
    if (!Object.hasOwn(BREAK_THEMES, next)) return;
    market = next;
    history.replaceState(null, '', '?room=' + next);
    setMarket(next);
    paintTabs();
    showStatus('🔨 ' + BREAK_THEMES[next].name + ' 테마로 이동했어요.');
  });
}

hammerButton.addEventListener('click', () => {
  toggleHammer();
});

for (const button of toolBar.querySelectorAll('[data-tool]')) {
  button.addEventListener('click', () => {
    setTool(button.dataset.tool);
    showStatus(TOOLS[button.dataset.tool].icon + ' ' + TOOLS[button.dataset.tool].label + ' — ' + TOOLS[button.dataset.tool].hint);
  });
}

shakeButton.addEventListener('click', () => {
  const next = !shakeOn();
  setShakeEnabled(next);
  shakeButton.setAttribute('aria-pressed', String(next));
  showStatus(next ? '📳 화면 흔들림을 켰어요.' : '📴 화면 흔들림을 껐어요(진동도 함께 꺼짐).');
});

// 망치를 든 채 화면 아래 망치 버튼을 길게 누르면 가까운 물건을 한 번 더 휘두른다.
hammerButton.addEventListener('dblclick', event => {
  event.preventDefault();
  swingHammer();
});

refillButton.addEventListener('click', () => {
  refillSmash();
});

const actionButtons = { drink: drinkButton, offer: coffeeButton, cool: sighButton };

// 방금 누른 몸짓 버튼만 동작하는 동안 민트색으로 켠다(걷기로 끊기거나 끝나면 바로 꺼진다).
function paintAction(type) {
  for (const [key, button] of Object.entries(actionButtons)) {
    const on = key === type;
    button.classList.toggle('playing', on);
    button.setAttribute('aria-pressed', String(on));
  }
}
paintAction(null);

drinkButton.addEventListener('click', () => {
  playAction('drink');
  showReaction('☕ 따뜻한 커피를 한 모금 마셨어요.');
  if (getSpace() === 'break') showStatus('커피를 마시며 잠깐 숨을 골라요. 🌅 쉬는 공간에서 노을을 봐도 좋아요.');
});

coffeeButton.addEventListener('click', () => {
  playAction('offer');
  updateRoom('coffee');
});

sighButton.addEventListener('click', () => {
  playAction('cool');
  updateRoom('sigh');
  showReaction('❄️ 후우—! 냉각 완료 🧊');
});

document.querySelector('#share').addEventListener('click', async () => {
  const link = new URL(location.href);
  link.searchParams.set('room', market);
  link.searchParams.set('space', getSpace());
  try {
    await navigator.clipboard.writeText(link.href);
    showStatus('이 공간의 링크를 복사했어요.');
  } catch {
    window.prompt('이 공간의 링크를 복사하세요.', link.href);
  }
});

/* ------------------------------- 이벤트 연결 ------------------------------- */

document.addEventListener('afterbell:space', event => applySpace(event.detail ?? {}));
document.addEventListener('afterbell:hammer', event => {
  syncHammerUi();
  if (event.detail?.message) showStatus(event.detail.message);
});
document.addEventListener('afterbell:tool', event => {
  syncHammerUi();
  if (event.detail?.hint) showStatus(TOOLS[event.detail.tool].icon + ' ' + event.detail.hint);
});
document.addEventListener('afterbell:action', event => paintAction(event.detail?.type ?? null));
document.addEventListener('afterbell:wreck-stage', event => {
  const stage = document.querySelector('#smash-stage');
  if (!stage) return;
  stage.hidden = false;
  stage.textContent = (event.detail.name ?? '폐차') + ' ' + event.detail.stage + '단계 · ' + event.detail.label;
  app.dataset.carStage = String(event.detail.stage);
});
document.addEventListener('afterbell:toast', event => {
  if (event.detail?.message) showReaction(event.detail.message);
});
document.addEventListener('afterbell:progress', event => {
  const stats = event.detail ?? {};
  refillButton.classList.toggle('complete', Boolean(stats.complete));
});

// 다른 사람에게 맞았을 때 — 화면이 붉게 번쩍이고, 맞은 도구와 한마디가 뜼다.
document.addEventListener('afterbell:hit-taken', event => {
  const detail = event.detail ?? {};
  const label = { fist: '👊 주먹', hammer: '🔨 망치', blaster: '🔫 블라스터', balloon: '💧 물풍선' }[detail.tool] ?? '💥';
  app.classList.remove('hit-taken');
  void app.offsetWidth;
  app.classList.add('hit-taken');
  clearTimeout(hitTimer);
  hitTimer = setTimeout(() => app.classList.remove('hit-taken'), 700);
  showReaction((detail.emote || '으악!') + ' ' + label + '에 맞았어요 — ' + (detail.from || '누군가'));
});

/* ----------------------------- 접속자 목록 ----------------------------- */

const roster = document.querySelector('#roster');
function closeRoster() {
  if (!roster || roster.hidden) return;
  roster.hidden = true;
  presence.setAttribute('aria-expanded', 'false');
}
if (roster) {
  presence.addEventListener('click', () => {
    const open = roster.hidden;
    roster.hidden = !open;
    presence.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (event) => {
    if (roster.hidden) return;
    if (roster.contains(event.target) || presence.contains(event.target)) return;
    closeRoster();
  });
}

/* -------------------------------- 시작 -------------------------------- */

const params = new URLSearchParams(location.search);
const requested = (params.get('room') ?? '').toUpperCase();
market = Object.hasOwn(BREAK_THEMES, requested) ? requested : 'IREN';
resetWalker(market);
app.dataset.theme = market;
paintTabs();
renderSpaces();
syncHammerUi();
if ((params.get('space') ?? '') === 'rest') enterRest();

// 같은 종목방 사람끼리만 오가는 채팅 — 테마를 바꾸면 그 방 대화로 따라간다.
chat = startChat({ room: market });

updateRoom();
setInterval(() => { if (!document.hidden) updateRoom(); }, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateRoom(); });
