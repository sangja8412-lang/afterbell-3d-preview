import { chargingUpdate, roomUpdate } from './api.js?v=20261201a';
import { configureMission, hideChargeGame, showChargeGame, updateMissionSpots } from './missions.js?v=20261201a';
import { playAction, enterSmash, exitSmash, refillSmash, resetWalker, setChargingSpots, startCharging } from './walk.js?v=20261201a';

const rooms = {
  IREN: {
    title: '아이렌 관제실',
    action: 'cool',
    icon: '🌬️',
    gesture: '열 식히기',
    ownReaction: '🌬️ 잠깐 열을 식혔어요.',
    roomReaction: '🌬️ 누군가 관제실에서 열을 식히고 있어요.',
  },
  SOXL: {
    title: '반도체 팹 휴게실',
    action: 'gloves',
    icon: '🧤',
    gesture: '장갑 벗기',
    ownReaction: '🧤 장갑을 벗고 한숨 돌렸어요.',
    roomReaction: '🧤 누군가 장갑을 벗고 쉬러 왔어요.',
  },
  TSLA: {
    title: '테슬라 야간 충전소',
    action: 'charge',
    icon: '⚡',
    gesture: '충전 시작',
    ownReaction: '⚡ Model Y에 케이블을 연결했어요.',
    roomReaction: '⚡ 누군가 옆자리에서 충전을 시작했어요.',
  },
};
const presence = document.querySelector('#presence');
const status = document.querySelector('#status');
const reaction = document.querySelector('#reaction');
const visitor = crypto.randomUUID();
const chargeStatus = document.querySelector('#charge-status');
const gestureButton = document.querySelector('#sigh');
const gestureIcon = gestureButton.querySelector('.ico');
const gestureLabel = gestureButton.querySelector('.lbl');
const panel = document.querySelector('#mission-panel');
const scrim = document.querySelector('#mission-scrim');
const statusTimer = { id: 0 };
let ownSpot;
let chargeBusy = false;
let room;
let lastCoffee;
let lastSigh;
let reactionTimer;

function setGesture(icon, label) {
  if (gestureIcon) gestureIcon.textContent = icon;
  if (gestureLabel) gestureLabel.textContent = label;
}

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
  reactionTimer = setTimeout(() => { reaction.textContent = ''; }, 3500);
}

function switchRoom(next) {
  if (next === room) return;
  if (room) requestSpots('release',room).catch(() => {});
  room = next;
  ownSpot = undefined;
  chargeStatus.hidden = false;
  chargeStatus.textContent = '자리 확인 중';
  resetWalker(room);
  configureMission(room,showReaction,requestSpots);
  lastCoffee = undefined;
  lastSigh = undefined;
  reaction.textContent = '';
  status.textContent = '';
  const theme = rooms[room];
  document.querySelector('main').dataset.theme = room;
  document.querySelector('#title').textContent = theme.title;
  setGesture(theme.icon, theme.gesture);
  document.title = theme.title + ' · 장마감 대기실';
  presence.textContent = '대기실 연결 중';
  for (const button of document.querySelectorAll('[data-room]')) {
    button.setAttribute('aria-current', String(button.dataset.room === room));
  }
  updateRoom();
}

let requests = Promise.resolve();
function updateRoom(action) {
  const current = room;
  requests = requests.then(async () => {
    if (current !== room) return;
    try {
      const data = await roomUpdate({ room: current, visitor, action });
      if (current !== room) return;
      applySpots(data.charging ?? []);
      presence.textContent = data.count === 1 ? '혼자 쉬는 중' : data.count + '명 함께';
      if (action === 'coffee') showReaction(data.sent ? '☕ 옆자리에 커피를 건넸어요' : '☕ 아직 커피를 받을 사람이 없어요');
      if (action === 'sigh') showReaction(rooms[current].ownReaction);
      if (!action && data.coffee > (lastCoffee ?? 0)) showReaction('☕ 누군가 커피를 건넸어요');
      if (!action && lastSigh !== undefined && data.sigh > lastSigh) showReaction(rooms[current].roomReaction);
      lastCoffee = data.coffee;
      lastSigh = data.sigh;
    } catch {
      if (current !== room) return;
      presence.textContent = '연결 다시 시도 중';
      if (action) showReaction('연결이 끊겼어요. 다시 눌러 주세요.');
    }
  });
}

for (const button of document.querySelectorAll('[data-room]')) {
  button.addEventListener('click', () => {
    const next = button.dataset.room;
    history.replaceState(null, '', '?room=' + next);
    switchRoom(next);
  });
}
function applySpots(spots) {
  setChargingSpots(spots);
  if (room !== 'TSLA') {
    chargeStatus.textContent = `작업 자리 ${6-spots.length}/6 비어 있음`;
    updateMissionSpots(spots);
    return;
  }
  const previousSpot = ownSpot;
  ownSpot = spots.find(spot => spot.mine);
  if (previousSpot && !ownSpot) hideChargeGame();
  chargeStatus.textContent = ownSpot?.connected ?
    `⚡ ${ownSpot.spot}번 충전 중 · ${6-spots.length}자리 비어 있음` :
    ownSpot ? `${ownSpot.spot}번 자리로 이동 중` :
    `충전 자리 ${6-spots.length}/6 비어 있음`;
  setGesture('⚡', ownSpot?.connected ? '충전 종료' :
    ownSpot ? '충전 취소' : rooms.TSLA.gesture);
}

function requestSpots(action,market) {
  const task = requests.then(async () => {
    if (action !== 'release' && room !== market) return null;
    const data = await chargingUpdate({ visitor, action, room: market });
    if (room !== market) return null;
    applySpots(data.charging);
    return data.charging;
  });
  requests = task.catch(() => {});
  return task;
}

async function changeCharging(action,quiet = false) {
  try {
    const spots = await requestSpots(action,'TSLA');
    if (!spots || room !== 'TSLA') return;
    if (action === 'reserve') {
      if (ownSpot) startCharging(ownSpot.spot,() => changeCharging('connect'),() => changeCharging('release',true));
      else showReaction('충전 자리 6개가 모두 사용 중이에요.');
    }
    if (action === 'connect') {
      if (ownSpot?.connected) {
        showChargeGame(ownSpot.spot,result => showReaction('⚡ ' + result + '% 충전 미션 성공!'));
        updateRoom('sigh');
      }
      else showReaction('예약 시간이 지났어요. 다시 시작해 주세요.');
    }
    if (action === 'release' && !quiet) showReaction('충전 자리를 비웠어요.');
  } catch {
    if (room === 'TSLA' && !quiet) showReaction('충전소 연결이 끊겼어요. 다시 시도해 주세요.');
  } finally {
    if (!quiet) chargeBusy = false;
  }
}

gestureButton.onclick = () => {
  if (room === 'TSLA') {
    if (chargeBusy) return;
    chargeBusy = true;
    changeCharging(ownSpot ? 'release' : 'reserve');
    return;
  }
  playAction(rooms[room].action);
  updateRoom('sigh');
};
document.querySelector('#drink').onclick = () => {
  playAction('drink');
  showReaction('☕ 따뜻한 커피를 한 모금 마셨어요.');
};
document.querySelector('#coffee').onclick = () => {
  playAction('offer');
  updateRoom('coffee');
};
document.querySelector('#share').onclick = async () => {
  const theme = rooms[room];
  const link = new URL(location.href);
  link.searchParams.set('room', room);
  try {
    await navigator.clipboard.writeText(link.href);
    showStatus(theme.title + ' 링크를 복사했어요.');
  } catch {
    window.prompt('이 방의 링크를 복사하세요.', link.href);
  }
};

// 미션 시트: 배경을 누르면 닫기 버튼이 있는 패널만 닫는다(충전 게이지는 진행 상태 유지).
new MutationObserver(() => {
  scrim.hidden = panel.hidden;
}).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
scrim.onclick = () => {
  const close = panel.querySelector('.mission-header .close-btn');
  if (close) close.click();
};
scrim.hidden = panel.hidden;

/* ------------------------------- 부수기 모드 ------------------------------- */

document.querySelector('#smash-enter').onclick = () => enterSmash();
document.querySelector('#smash-exit').onclick = () => exitSmash();
document.querySelector('#smash-refill').onclick = () => refillSmash();

document.addEventListener('afterbell:smash', event => {
  const detail = event.detail ?? {};
  const theme = rooms[room] ?? rooms.IREN;
  document.querySelector('main').dataset.mode = detail.active ? 'smash' : 'room';
  document.querySelector('#title').textContent = detail.active ? detail.title : theme.title;
  document.querySelector('#place').textContent = detail.active ? '파쇄장' : '메인';
  document.title = (detail.active ? detail.title : theme.title) + ' · 장마감 대기실';
  if (!detail.active) {
    const startBtn = document.querySelector('#mission-start');
    if (startBtn) {
      startBtn.hidden = false;
      startBtn.disabled = false;
    }
  }
  if (detail.message) showStatus(detail.message);
});

document.addEventListener('afterbell:toast', event => {
  if (event.detail?.message) showReaction(event.detail.message);
});
const requested = new URLSearchParams(location.search).get('room');
switchRoom(Object.hasOwn(rooms, requested) ? requested : 'IREN');
setInterval(() => { if (!document.hidden) updateRoom(); }, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateRoom(); });
