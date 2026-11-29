import { equipBadge, playAction, updateStationProgress, visitStation, setRackFailure } from './walk.js?v=20261130d';

const start = document.querySelector('#mission-start');
const panel = document.querySelector('#mission-panel');
const waferBadge = document.querySelector('#wafer-badge');
const chargeBadge = document.querySelector('#charge-badge');
const waferBadgeKey = 'afterbell.wafer-inspector';
// The previous badge stored '1' here, which already represents one perfect charge.
const chargeCountKey = 'afterbell.perfect-charge';
const chargeTiers = [
  { count:1, label:'브론즈 번개', color:'#e9aa80' },
  { count:3, label:'실버 번개', color:'#d4e2ef' },
  { count:5, label:'골드 번개', color:'#ffcf69' },
  { count:10, label:'충전 마스터', color:'#c8fff5' },
];
let perfectCharges = 0;

function awardWaferBadge() {
  if (!waferBadge.hidden) return false;
  waferBadge.hidden = false;
  equipBadge('wafer');
  try {
    localStorage.setItem(waferBadgeKey,'1');
  } catch {}
  return true;
}

function readChargeCount() {
  try {
    const saved = Number(localStorage.getItem(chargeCountKey));
    if (Number.isSafeInteger(saved) && saved >= 0) perfectCharges = Math.max(perfectCharges,saved);
  } catch {}
}

function updateChargeBadge() {
  const tier = chargeTiers.findLast(item => perfectCharges >= item.count);
  if (!tier) return;
  chargeBadge.hidden = false;
  chargeBadge.textContent = '⚡ ' + tier.label + ' · ' + perfectCharges + '회';
  chargeBadge.style.setProperty('--charge-badge-color',tier.color);
  chargeBadge.classList.toggle('charge-master',tier.count === 10);
  equipBadge('charge',tier.color,tier.count === 10);
}

function chargeProgress() {
  const next = chargeTiers.find(item => item.count > perfectCharges);
  return '⚡ 퍼펙트 ' + perfectCharges + '회' +
    (next ? ' · ' + next.label + '까지 ' + (next.count-perfectCharges) + '회' : ' · 충전 마스터');
}

try {
  if (localStorage.getItem(waferBadgeKey) === '1') {
    waferBadge.hidden = false;
    equipBadge('wafer');
  }
} catch {}
readChargeCount();
updateChargeBadge();

const missions = {
  IREN: {
    name:'서버 랙 냉각',
    instructions:'위에 나온 색과 같은 칸을 고르세요. 10번 연속 맞히면 성공! 틀리거나 시간이 지나면 랙 전체가 꺼져요.',
    success:'서버 랙 냉각 완료. 관제실 정상 가동!',
  },
  SOXL: {
    name:'웨이퍼 검사',
    instructions:'칩 25개 중 오른쪽 아래 패턴이 끊긴 칩 4개를 찾으세요. 정상 칩을 3번 고르면 검사 실패예요.',
    success:'불량 칩 4개 분리 완료. 웨이퍼 검사 통과!',
  },
};
let room;
let current;
let notify;
let claim;
let heldSpot;

function element(tag,text,className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text,action) {
  const node = element('button',text);
  node.type = 'button';
  node.onclick = action;
  return node;
}

function resetPanel() {
  panel.hidden = true;
  panel.replaceChildren();
  start.hidden = !current;
  start.disabled = false;
  if (current) start.textContent = current.name;
}

export function configureMission(market,showMessage,requestSpots) {
  heldSpot = undefined;
  claim = requestSpots;
  room = market;
  current = missions[market];
  notify = showMessage;
  resetPanel();
}

function releaseMission() {
  if (heldSpot === undefined) return;
  heldSpot = undefined;
  claim('release',room).catch(() => {});
}

export function updateMissionSpots(spots) {
  if (heldSpot === undefined || spots.some(item => item.mine && item.spot === heldSpot)) return;
  heldSpot = undefined;
  resetPanel();
  notify('작업 자리 예약이 끝났어요. 다시 시작해 주세요.');
}

function showMission() {
  start.hidden = true;
  panel.hidden = false;
  panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  updateStationProgress(0);
  const heading = element('h2',heldSpot + '번 · ' + current.name);
  heading.id = 'mission-title';
  const header = element('div','','mission-header');
  header.append(heading,button('닫기',() => {
    releaseMission();
    updateStationProgress(0);
    panel.hidden = true;
    start.hidden = false;
    start.disabled = false;
    start.textContent = current.name;
    start.focus();
  }));
  const status = element('p','','mission-progress');
  status.setAttribute('role','status');
  const controls = element('div','','mission-controls');
  const retry = button('한 번 더',beginMission);
  retry.hidden = true;
  panel.replaceChildren(header,element('p',current.instructions),controls,status,retry);

  function finish(message) {
    releaseMission();
    start.disabled = false;
    retry.hidden = false;
    for (const item of controls.querySelectorAll('button')) item.disabled = true;
    status.textContent = message;
    notify(message);
    retry.focus({ preventScroll:true });
  }

  if (room === 'IREN') {
    const goal = 10;
    const colors = [
      ['빨강','#fd777a'], ['주황','#ffad66'], ['노랑','#ffe978'],
      ['연두','#c4e76a'], ['초록','#4bd8a0'], ['하늘','#71ddf7'],
      ['파랑','#778cff'], ['보라','#c58bfa'], ['분홍','#ff9de3'],
    ];
    const prompt = element('p','시작하면 목표 색이 표시돼요.','rack-target');
    prompt.setAttribute('aria-live','polite');
    const clock = document.createElement('progress');
    clock.setAttribute('aria-label','남은 선택 시간');
    clock.max = 1;
    clock.value = 1;
    clock.className = 'rack-clock';
    controls.classList.add('rack-controls');
    status.textContent = '냉각 0/10';

    let hits = 0;
    let target;
    let deadline = 0;
    let duration = 0;
    let timer;
    let previousColor;
    const tiles = Array.from({ length:9 },() => {
      const tile = button('',() => {
        if (timer === undefined) return;
        if (performance.now() >= deadline) {
          end('시간 초과 · 서버 랙 전체 셧다운',true);
          return;
        }
        if (tile.dataset.color !== target) {
          end('색상 불일치 · 서버 랙 전체 셧다운',true);
          return;
        }
        hits++;
        playAction('cool');
        updateStationProgress(hits/goal);
        if (hits === goal) end(current.success,false);
        else nextRound();
      });
      tile.disabled = true;
      tile.setAttribute('aria-label','빈 색상 칸');
      return tile;
    });

    function nextRound() {
      const choices = colors.filter(([name]) => name !== previousColor);
      const [name,value] = choices[Math.floor(Math.random()*choices.length)];
      target = name;
      previousColor = name;
      prompt.textContent = '목표 색 · ' + name;
      prompt.style.setProperty('--rack-color',value);
      const order = [...colors];
      for (let i = order.length-1; i > 0; i--) {
        const j = Math.floor(Math.random()*(i+1));
        [order[i],order[j]] = [order[j],order[i]];
      }
      tiles.forEach((tile,index) => {
        const [color,paint] = order[index];
        tile.dataset.color = color;
        tile.style.setProperty('--rack-color',paint);
        tile.setAttribute('aria-label',color);
      });
      duration = 3000 - hits*170;
      deadline = performance.now()+duration;
      clock.value = 1;
      status.textContent = '냉각 ' + hits + '/10';
    }

    function end(message,failed) {
      clearInterval(timer);
      timer = undefined;
      if (failed) {
        clock.value = 0;
        controls.classList.add('rack-outage');
        setRackFailure(true);
        tiles.forEach((tile,index) => {
          tile.textContent = '✦';
          tile.style.setProperty('--spark-delay',index*55 + 'ms');
        });
      }
      finish(message + ' · ' + hits + '/10');
    }

    const ready = button('냉각 시작',() => {
      ready.disabled = true;
      setRackFailure(false);
      // 시작 버튼을 지운 자리로 같은 클릭이 새지 않게 다음 프레임에 칸을 연다
      requestAnimationFrame(() => {
        ready.remove();
        for (const tile of tiles) tile.disabled = false;
        nextRound();
        timer = setInterval(() => {
          if (!controls.isConnected || panel.hidden) {
            clearInterval(timer);
            timer = undefined;
            return;
          }
          const left = deadline-performance.now();
          clock.value = Math.max(0,left/duration);
          if (left <= 0) end('시간 초과 · 서버 랙 전체 셧다운',true);
        },50);
        tiles[0].focus({ preventScroll:true });
      });
    });
    controls.before(ready,prompt,clock);
    controls.append(...tiles);
  } else {
    controls.classList.add('wafer');
    const positions = Array.from({ length:25 },(_,index) => index);
    const defects = new Set(Array.from({ length:4 },() =>
      positions.splice(Math.floor(Math.random()*positions.length),1)[0]));
    let found = 0;
    let mistakes = 0;
    status.textContent = '발견 0/4 · 오검사 0/3';
    for (let index = 0; index < 25; index++) {
      const defective = defects.has(index);
      const chip = button('',() => {
        chip.disabled = true;
        chip.dataset.fixed = String(defective);
        chip.textContent = defective ? '✓' : '×';
        if (defective) found++;
        else mistakes++;
        playAction('gloves');
        updateStationProgress(found/4);
        status.textContent = '발견 ' + found + '/4 · 오검사 ' + mistakes + '/3';
        if (found === 4) {
          const awarded = awardWaferBadge();
          finish(current.success + (awarded ? ' ✦ 웨이퍼 검사 인증 배지 획득!' : ''));
        }
        else if (mistakes === 3) finish('정상 칩을 3개 골랐어요. 새 웨이퍼로 다시 시도해 보세요.');
      });
      const pattern = element('span','','chip-pattern');
      if (defective) pattern.classList.add('chip-break');
      pattern.setAttribute('aria-hidden','true');
      chip.setAttribute('aria-label',(index+1) + '번 ' + (defective ? '패턴이 끊긴 칩' : '패턴이 이어진 칩'));
      chip.append(pattern);
      controls.append(chip);
    }
  }
  controls.querySelector('button').focus({ preventScroll:true });
}

async function beginMission() {
  if (start.disabled) return;
  const market = room;
  panel.hidden = true;
  start.hidden = false;
  start.disabled = true;
  start.textContent = '자리 확인…';
  try {
    const spots = await claim('reserve',market);
    if (market !== room || !spots) return;
    heldSpot = spots.find(item => item.mine)?.spot;
    if (heldSpot === undefined) {
      resetPanel();
      notify('작업 자리 6개가 모두 사용 중이에요.');
      return;
    }
    start.textContent = heldSpot + '번으로 이동';
    visitStation(heldSpot,() => {
      if (heldSpot !== undefined) showMission();
    },() => {
      releaseMission();
      resetPanel();
    });
  } catch {
    if (market !== room) return;
    resetPanel();
    notify('작업장 연결이 끊겼어요. 다시 시도해 주세요.');
  }
}

start.onclick = beginMission;

export function showChargeGame(spot,finishCharging) {
  const title = element('h2',spot + '번 · 80% 충전 챌린지');
  title.id = 'mission-title';
  const rules = element('p','게이지가 금색 구간(77~83%)에 들어오면 멈춰 보세요.');
  const dial = element('div','','charge-dial');
  dial.setAttribute('aria-hidden','true');
  const target = element('span','','dial-target');
  const needle = element('span','','dial-needle');
  const readout = element('strong','0%','dial-readout');
  dial.append(target,needle,readout,element('span','80%','dial-goal'));
  readChargeCount();
  updateChargeBadge();
  const rewards = element('p',chargeProgress(),'mission-progress');
  const status = element('p','','mission-progress');
  status.setAttribute('role','status');

  let running = false;
  let progress = 0;
  let previous = 0;
  let frame;
  const action = button('게이지 시작',() => {
    if (!running) {
      running = true;
      progress = 0;
      previous = 0;
      draw();
      status.textContent = '';
      action.textContent = '지금 멈추기';
      frame = requestAnimationFrame(tick);
      return;
    }
    running = false;
    cancelAnimationFrame(frame);
    const result = Math.round(progress);
    action.textContent = '다시 도전';
    const success = result >= 77 && result <= 83;
    if (result === 80) {
      readChargeCount();
      perfectCharges++;
      try {
        localStorage.setItem(chargeCountKey,String(perfectCharges));
      } catch {}
      updateChargeBadge();
      rewards.textContent = chargeProgress();
      const unlocked = chargeTiers.find(tier => tier.count === perfectCharges);
      status.textContent = '딱 80% · ⚡ +1' + (unlocked ? ' · ' + unlocked.label + ' 획득!' : '');
    } else {
      status.textContent = success ? result + '% · 충전 성공!' :
        result + '% · 금색 구간에서 다시 멈춰 보세요.';
    }
    if (success) finishCharging(result);
  });
  action.classList.add('charge-stop');

  const header = element('div','','mission-header');
  header.append(title, button('닫기',() => { hideChargeGame(); }));

  function draw() {
    dial.style.setProperty('--fill',progress*3.6 + 'deg');
    readout.textContent = Math.round(progress) + '%';
  }

  function tick(now) {
    if (!running || !dial.isConnected) return;
    const elapsed = previous ? Math.min(50,now-previous) : 0;
    previous = now;
    const pace = progress >= 72 && progress <= 88 ? .0055 : .028;
    progress = (progress+elapsed*pace)%100;
    draw();
    frame = requestAnimationFrame(tick);
  }

  panel.replaceChildren(header, rules, dial, action, status, rewards);
  panel.hidden = false;
  panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

export function hideChargeGame() {
  panel.hidden = true;
  panel.replaceChildren();
}
