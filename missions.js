import { equipBadge, enterSmash, playAction, updateStationProgress, visitStation, setRackFailure } from './walk.js?v=20261203d';
import { audioMuted, sfx, startHum as startHumEngine, toggleMute, unlockAudio } from './audio.js?v=20261203d';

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
    name:'오버클럭 쿨링 러시',
    short:'쿨링 러시',
    instructions:'달아오른 랙을 눌러 -40°C 냉각을 터뜨리세요. 콤보가 이어지면 배율이 오르고, 15콤보에서 피버가 켜져요. 랙 3대가 과열되면 관제실 전체가 셧다운!',
    success:'❄️ 100% 쿨링 완료! 관제실 정상 가동',
  },
  SOXL: {
    name:'EUV 레이저 웨이퍼 스캔',
    short:'레이저 스캔',
    instructions:'웨이퍼를 훑는 레이저 아래에서 균열·단선 다이를 찾아 태우세요. 정상 다이를 3번 태우면 검사 실패, 못 찾은 불량은 수율을 깎아요.',
    success:'수율 99.9% · 웨이퍼 검사 통과!',
  },
};
let room;
let current;
let notify;
let claim;
let heldSpot;

function element(tag,text,className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text,action) {
  const node = element('button',text);
  node.type = 'button';
  node.onclick = action;
  return node;
}

function soundToggle() {
  const node = button(audioMuted() ? '🔇' : '🔊',() => {
    const nextMuted = toggleMute();
    node.textContent = nextMuted ? '🔇' : '🔊';
    node.setAttribute('aria-label',nextMuted ? '효과음 켜기' : '효과음 끄기');
    if (!nextMuted) sfx.paddle();
  });
  node.classList.add('sound-btn');
  node.setAttribute('aria-label',audioMuted() ? '효과음 켜기' : '효과음 끄기');
  return node;
}

function missionHeader(title,onClose) {
  const header = element('div','','mission-header');
  const close = button('닫기',onClose);
  close.classList.add('close-btn');
  const tools = element('div','','mission-tools');
  tools.append(soundToggle(),close);
  header.append(title,tools);
  return header;
}

function resetPanel() {
  panel.hidden = true;
  panel.replaceChildren();
  start.hidden = !current;
  start.disabled = false;
  if (current) start.textContent = current.short ?? current.name;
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

let activeGame;

function showMission() {
  start.hidden = true;
  panel.hidden = false;
  panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  updateStationProgress(0);
  unlockAudio();
  const heading = element('h2',heldSpot + '번 · ' + current.name);
  heading.id = 'mission-title';
  const status = element('p','','mission-progress');
  status.setAttribute('role','status');
  const retry = button('한 번 더',beginMission);
  retry.hidden = true;

  function close() {
    activeGame?.stop();
    activeGame = undefined;
    releaseMission();
    updateStationProgress(0);
    panel.hidden = true;
    start.hidden = false;
    start.disabled = false;
    start.textContent = current.short ?? current.name;
    start.focus();
  }

  function finish(message, failed = false) {
    activeGame?.stop();
    activeGame = undefined;
    releaseMission();
    start.disabled = false;
    retry.hidden = false;
    for (const item of panel.querySelectorAll('.game button')) item.disabled = true;
    status.textContent = message;
    notify(message);
    // 실패 결과 화면에서도 바로 파쇄장으로 — 스트레스를 부수러 가는 길.
    if (failed && !panel.querySelector('.mission-smash')) {
      const smashBtn = button('💥 부수러 가기', () => enterSmash());
      smashBtn.className = 'mission-smash';
      panel.insertBefore(smashBtn, retry);
    }
    retry.focus({ preventScroll:true });
  }

  const header = missionHeader(heading,close);
  panel.replaceChildren(header,element('p',current.instructions));
  const game = room === 'IREN' ? coolingRush({ finish,status }) : waferRush({ finish,status });
  activeGame = game;
  panel.append(game.node,status,retry);
  game.start?.();
  panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/* --------------------------- IREN · 쿨링 러시 --------------------------- */

const RACK_LABELS = ['R1','R2','R3','R4','R5','R6'];

function coolingRush({ finish,status }) {
  const GOAL = 1200;
  const MAX_STRIKES = 3;
  const root = element('div','','game game-cool');
  const hud = element('div','','game-hud');
  const waveTag = element('span','WAVE 1','g-tag');
  const comboTag = element('span','','g-combo');
  const strikeTag = element('span','','g-strikes');
  const scoreTag = element('span','❄️ 0%','g-score');
  hud.append(waveTag,comboTag,strikeTag,scoreTag);
  const meter = element('div','','g-meter');
  const meterFill = element('i');
  meter.append(meterFill);
  const grid = element('div','','core-grid');
  const boost = button('❄️ 쿨런트 부스트',blastAll);
  boost.className = 'coolant';
  boost.disabled = true;
  root.append(hud,meter,grid,boost);

  const cores = RACK_LABELS.map((name) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'core';
    el.innerHTML = '<span class="core-head"><b>' + name + '</b><em>STABLE</em></span>' +
      '<strong class="core-temp">48°C</strong>' +
      '<span class="core-heat"><i></i></span>' +
      '<span class="core-steam" aria-hidden="true"></span>';
    el.setAttribute('aria-label',name + ' 랙 냉각');
    el.addEventListener('click',() => hit(core));
    grid.append(el);
    const core = {
      name, el,
      tempEl: el.querySelector('.core-temp'),
      stateEl: el.querySelector('.core-head em'),
      heatEl: el.querySelector('.core-heat i'),
      temp: 54 + Math.random() * 10,
      rate: 0.86 + Math.random() * 0.3,
      lock: 0,
      state: '',
    };
    return core;
  });

  let raf = 0;
  let last = 0;
  let score = 0;
  let combo = 0;
  let best = 0;
  let strikes = 0;
  let fever = 0;
  let wave = -1;
  let over = false;
  let started = false;
  let feverTimer = 0;
  const startedAt = performance.now();

  function updateCombo() {
    const mult = combo >= 12 ? 3 : combo >= 6 ? 2 : 1;
    comboTag.hidden = combo < 2;
    comboTag.textContent = 'COMBO ' + combo + (mult > 1 ? ' · x' + mult : '');
    comboTag.classList.toggle('hot',combo >= 6);
    comboTag.classList.toggle('max',combo >= 12);
  }

  function updateStrikes() {
    strikeTag.hidden = strikes === 0;
    strikeTag.textContent = '⚠ ' + strikes + '/' + MAX_STRIKES;
    strikeTag.classList.toggle('danger',strikes > 1);
  }

  function paint() {
    for (const core of cores) {
      const pct = Math.max(0,Math.min(1,(core.temp - 28) / 72));
      core.heatEl.style.width = (pct * 100).toFixed(1) + '%';
      core.el.style.setProperty('--heat',pct.toFixed(3));
      const label = Math.round(core.temp) + '°C';
      if (core.tempEl.textContent !== label) core.tempEl.textContent = label;
      const state = core.lock > 0 ? 'REBOOT' :
        core.temp >= 88 ? 'CRITICAL' : core.temp >= 74 ? 'HOT' : core.temp >= 56 ? 'WARM' : 'STABLE';
      if (core.state !== state) {
        core.state = state;
        core.stateEl.textContent = state;
      }
      core.el.classList.toggle('crit',core.lock <= 0 && core.temp >= 88);
      core.el.classList.toggle('hot',core.lock <= 0 && core.temp >= 74 && core.temp < 88);
      core.el.classList.toggle('locked',core.lock > 0);
    }
    meterFill.style.width = (score / GOAL * 100).toFixed(1) + '%';
    scoreTag.textContent = '❄️ ' + Math.round(score / GOAL * 100) + '%';
  }

  function floatText(core,text,className) {
    const label = element('span',text,'float-gain' + (className ? ' ' + className : ''));
    core.el.append(label);
    label.addEventListener('animationend',() => label.remove());
    return label;
  }

  function iceBurst(core) {
    for (let i = 0; i < 5; i += 1) {
      const shard = element('span','❄','ice-shard');
      shard.style.setProperty('--dx',(Math.random() * 68 - 34).toFixed(0) + 'px');
      shard.style.setProperty('--dy',(-18 - Math.random() * 44).toFixed(0) + 'px');
      shard.style.setProperty('--rot',(Math.random() * 220 - 110).toFixed(0) + 'deg');
      shard.style.left = (18 + Math.random() * 64).toFixed(0) + '%';
      shard.style.top = (24 + Math.random() * 48).toFixed(0) + '%';
      core.el.append(shard);
      shard.addEventListener('animationend',() => shard.remove());
    }
  }

  function bump(el) {
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  function triggerFever() {
    fever = 5.5;
    root.classList.add('fever');
    boost.disabled = false;
    sfx.fever();
    floatText(cores[0],'FEVER!','fever-label');
    clearTimeout(feverTimer);
    feverTimer = setTimeout(() => {
      root.classList.remove('fever');
      boost.disabled = true;
    },5500);
  }

  function hit(core) {
    if (over || core.lock > 0) return;
    if (!started) {
      started = true;
      status.textContent = '냉각 시작! 랙이 달아오르면 바로 눌러 식히세요.';
    }
    if (core.temp < 55) {
      if (combo > 0) {
        combo = 0;
        updateCombo();
      }
      core.el.classList.add('misfire');
      setTimeout(() => core.el.classList.remove('misfire'),260);
      sfx.misfire();
      return;
    }
    core.temp = Math.max(32,core.temp - 42);
    combo += 1;
    best = Math.max(best,combo);
    const mult = combo >= 12 ? 3 : combo >= 6 ? 2 : 1;
    const gain = Math.round(28 * mult * (fever > 0 ? 2 : 1));
    score = Math.min(GOAL,score + gain);
    iceBurst(core);
    floatText(core,'+' + gain,'gain-label');
    bump(core.el);
    sfx.ice();
    if (combo === 6 || combo === 12) sfx.combo(mult);
    if (combo > 0 && combo % 15 === 0) triggerFever();
    updateCombo();
    updateStationProgress(score / GOAL);
    if (score >= GOAL) win();
  }

  function blastAll() {
    if (over || boost.disabled) return;
    boost.disabled = true;
    fever = 0;
    clearTimeout(feverTimer);
    root.classList.remove('fever');
    score = Math.min(GOAL,score + 180);
    for (const core of cores) {
      if (core.lock > 0) continue;
      core.temp = Math.max(30,core.temp - 46);
      iceBurst(core);
      floatText(core,'-40°C','gain-label');
    }
    sfx.fanfare();
    updateStationProgress(score / GOAL);
    if (score >= GOAL) win();
  }

  function overheat(core) {
    core.temp = 100;
    core.lock = 2.8;
    strikes += 1;
    combo = 0;
    updateCombo();
    updateStrikes();
    core.el.classList.add('overheat');
    sfx.alarm();
    floatText(core,'OVERHEAT','danger');
    setTimeout(() => core.el.classList.remove('overheat'),900);
    if (strikes >= MAX_STRIKES) {
      fail();
      return;
    }
    status.textContent = '⚠ ' + core.name + ' 과열! ' + (MAX_STRIKES - strikes) + '번 더 과열되면 셧다운이에요.';
  }

  function frame(now) {
    if (over) return;
    if (!root.isConnected || panel.hidden) {
      stop();
      return;
    }
    const dt = last ? Math.min(0.06,(now - last) / 1000) : 0.016;
    last = now;
    const progress = score / GOAL;
    if (!started) {
      paint();
      raf = requestAnimationFrame(frame);
      return;
    }
    const nextWave = progress >= 0.68 ? 2 : progress >= 0.34 ? 1 : 0;
    if (nextWave !== wave) {
      wave = nextWave;
      waveTag.textContent = ['WAVE 1','WAVE 2','WAVE 3 · CRITICAL'][wave];
      waveTag.classList.toggle('crit',wave === 2);
      bump(waveTag);
      if (wave > 0) {
        sfx.wave();
        root.classList.add('wave-in');
        setTimeout(() => root.classList.remove('wave-in'),700);
      }
    }
    const base = [7.4,10.6,14.8][wave];
    for (const core of cores) {
      if (core.lock > 0) {
        core.lock -= dt;
        if (core.lock <= 0) {
          core.lock = 0;
          core.temp = 62;
          core.el.classList.remove('locked');
        }
        continue;
      }
      core.temp = Math.min(104,core.temp + base * core.rate * dt * (fever > 0 ? 1.12 : 1));
      if (core.temp >= 100) overheat(core);
      if (over) return;
    }
    fever = Math.max(0,fever - dt);
    paint();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    clearTimeout(feverTimer);
  }

  function win() {
    if (over) return;
    over = true;
    stop();
    root.classList.add('done');
    sfx.fanfare();
    sfx.sparkle();
    meterFill.style.width = '100%';
    paint();
    finish(current.success + ' · 최고 콤보 ' + best + ' · ' + Math.round((performance.now() - startedAt) / 1000) + '초');
  }

  function fail() {
    if (over) return;
    over = true;
    stop();
    root.classList.add('outage');
    for (const core of cores) core.el.classList.add('dead');
    setRackFailure(true);
    sfx.fail();
    paint();
    finish('서버 랙 전체 셧다운 · 냉각 ' + Math.round(score / GOAL * 100) + '%에서 멈췄어요', true);
  }

  status.textContent = '랙을 눌러 냉각을 시작하세요 · 74°C면 HOT, 88°C면 CRITICAL';

  return {
    node: root,
    start() {
      paint();
      updateCombo();
      updateStrikes();
      raf = requestAnimationFrame(frame);
    },
    stop,
  };
}

/* ----------------------- SOXL · 웨이퍼 레이저 스캔 ----------------------- */

const WAFER_WAVES = [
  { defects: 3, time: 18 },
  { defects: 4, time: 17 },
  { defects: 5, time: 16 },
];

function waferRush({ finish,status }) {
  const TOTAL = WAFER_WAVES.reduce((sum,wave) => sum + wave.defects,0);
  const root = element('div','','game game-wafer');
  const hud = element('div','','game-hud');
  const waveTag = element('span','WAVE 1/3','g-tag');
  const comboTag = element('span','','g-combo');
  const strikeTag = element('span','','g-strikes');
  const yieldTag = element('span','수율 90.0%','g-score');
  hud.append(waveTag,comboTag,strikeTag,yieldTag);
  const timer = element('div','','g-meter wafer-timer');
  const timerFill = element('i');
  timer.append(timerFill);
  const stage = element('div','','wafer-stage');
  const wafer = element('div','','wafer');
  wafer.append(element('span','','wafer-laser'),element('span','','wafer-trace'));
  stage.append(wafer);
  root.append(hud,timer,stage);

  const cells = [];
  const N = 9;
  for (let row = 0; row < N; row += 1) {
    for (let col = 0; col < N; col += 1) {
      const cx = (col + 0.5) / N;
      const cy = (row + 0.5) / N;
      if (Math.hypot(cx - 0.5,cy - 0.5) > 0.455) continue;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'die';
      el.style.left = (cx * 100).toFixed(2) + '%';
      el.style.top = (cy * 100).toFixed(2) + '%';
      el.style.setProperty('--crack',(Math.random() * 360).toFixed(0) + 'deg');
      el.append(element('i','','die-grid'));
      el.setAttribute('aria-label',(row + 1) + '행 ' + (col + 1) + '열 다이');
      const cell = { el, cx, cy, bad: false, fixed: false, missed: false };
      el.addEventListener('click',() => zap(cell));
      wafer.append(el);
      cells.push(cell);
    }
  }

  let wave = 0;
  let waveDefects = 0;
  let waveLeft = 0;
  let deadline = 0;
  let waveLength = 0;
  let fixed = 0;
  let strikes = 0;
  let combo = 0;
  let best = 0;
  let over = false;
  let raf = 0;
  let last = 0;

  function yieldValue() {
    return 90 + 9.9 * (fixed / TOTAL);
  }

  function paint() {
    yieldTag.textContent = '수율 ' + yieldValue().toFixed(1) + '%';
    const left = Math.max(0,deadline - performance.now());
    timerFill.style.width = Math.min(100,(left / waveLength) * 100).toFixed(1) + '%';
    timer.classList.toggle('urgent',left < 3000);
  }

  function reticle(cell,good) {
    const mark = element('span',good ? '✔' : '✖','wafer-mark ' + (good ? 'good' : 'bad'));
    mark.style.left = (cell.cx * 100).toFixed(2) + '%';
    mark.style.top = (cell.cy * 100).toFixed(2) + '%';
    wafer.append(mark);
    mark.addEventListener('animationend',() => mark.remove());
  }

  function startWave(index) {
    wave = index;
    const config = WAFER_WAVES[index];
    const pool = cells.filter(cell => !cell.bad && !cell.missed);
    for (let i = 0; i < config.defects; i += 1) {
      const at = Math.floor(Math.random() * pool.length);
      const [cell] = pool.splice(at,1);
      if (!cell) break;
      cell.bad = true;
      cell.el.classList.add('bad');
    }
    waveDefects = config.defects;
    waveLeft = config.defects;
    waveLength = config.time * 1000;
    deadline = performance.now() + waveLength;
    waveTag.textContent = 'WAVE ' + (index + 1) + '/' + WAFER_WAVES.length;
    waveTag.classList.toggle('crit',index === WAFER_WAVES.length - 1);
    sfx.wave();
    status.textContent = '불량 다이 ' + waveDefects + '개 · ' + config.time + '초 안에 모두 찾으세요.';
  }

  function zap(cell) {
    if (over || cell.fixed || cell.missed) return;
    if (cell.bad) {
      cell.fixed = true;
      cell.el.classList.add('fixed');
      cell.el.disabled = true;
      fixed += 1;
      waveLeft -= 1;
      combo += 1;
      best = Math.max(best,combo);
      reticle(cell,true);
      sfx.zap();
      if (combo % 3 === 0) sfx.combo(combo / 3);
      updateCombo();
      updateStationProgress(fixed / TOTAL);
      paint();
      if (waveLeft <= 0) {
        deadline = performance.now() + 520;
        status.textContent = '웨이브 ' + (wave + 1) + ' 클리어 · 수율 ' + yieldValue().toFixed(1) + '%';
      }
      return;
    }
    strikes += 1;
    combo = 0;
    cell.el.classList.add('wrong');
    setTimeout(() => cell.el.classList.remove('wrong'),460);
    reticle(cell,false);
    sfx.buzzer();
    updateCombo();
    updateStrikes();
    if (strikes >= 3) {
      fail('오검사 3회 · 웨이퍼 폐기');
      return;
    }
    status.textContent = '정상 다이를 태웠어요 · 오검사 ' + strikes + '/3';
  }

  function updateCombo() {
    comboTag.hidden = combo < 2;
    comboTag.textContent = 'COMBO ' + combo;
    comboTag.classList.toggle('hot',combo >= 4);
  }

  function updateStrikes() {
    strikeTag.hidden = strikes === 0;
    strikeTag.textContent = '⚠ ' + strikes + '/3';
    strikeTag.classList.toggle('danger',strikes > 1);
  }

  function endWave() {
    for (const cell of cells) {
      if (cell.bad && !cell.fixed && !cell.missed) {
        cell.missed = true;
        cell.el.classList.add('missed');
        cell.el.disabled = true;
      }
    }
    paint();
    if (wave + 1 < WAFER_WAVES.length) {
      startWave(wave + 1);
      return;
    }
    finalize();
  }

  function finalize() {
    if (over) return;
    if (fixed >= TOTAL) {
      over = true;
      stop();
      root.classList.add('done');
      sfx.fanfare();
      sfx.sparkle();
      const awarded = awardWaferBadge();
      finish('수율 99.9% PASS! · 불량 ' + TOTAL + '개 전부 검출 · 최고 콤보 ' + best +
        (awarded ? ' ✦ 웨이퍼 검사 인증 배지 획득!' : ''));
      return;
    }
    fail('미검출 ' + (TOTAL - fixed) + '개');
  }

  function fail(reason) {
    if (over) return;
    over = true;
    stop();
    root.classList.add('outage');
    sfx.fail();
    finish(reason + ' · 수율 ' + yieldValue().toFixed(1) + '%', true);
  }

  function frame(now) {
    if (over) return;
    if (!root.isConnected || panel.hidden) {
      stop();
      return;
    }
    const dt = last ? Math.min(0.06,(now - last) / 1000) : 0.016;
    last = now;
    paint();
    if (deadline - now <= 0) {
      if (waveLeft <= 0) {
        if (wave + 1 >= WAFER_WAVES.length) finalize();
        else startWave(wave + 1);
      } else {
        endWave();
      }
      if (over) return;
    }
    if (Math.random() < dt * 1.4) sfx.tick();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  return {
    node: root,
    start() {
      updateCombo();
      updateStrikes();
      startWave(0);
      raf = requestAnimationFrame(frame);
    },
    stop,
  };
}

async function beginMission() {
  if (start.disabled) return;
  const market = room;
  panel.hidden = true;
  start.hidden = false;
  start.disabled = true;
  start.textContent = '자리 확인…';
  unlockAudio();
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

/* ---------------------- TSLA · 슈퍼차저 부스트 펄스 ---------------------- */

const POWER_CURVE = [
  [0,325], [25,325], [45,268], [60,205], [70,160],
  [77,120], [83,96], [90,62], [100,34],
];

function kwAt(soc) {
  for (let i = 1; i < POWER_CURVE.length; i += 1) {
    const [x0,y0] = POWER_CURVE[i - 1];
    const [x1,y1] = POWER_CURVE[i];
    if (soc <= x1) return y0 + ((y1 - y0) * (soc - x0)) / (x1 - x0);
  }
  return 34;
}

export function showChargeGame(spot,finishCharging) {
  unlockAudio();
  const title = element('h2',spot + '번 · 슈퍼차저 부스트');
  title.id = 'mission-title';
  readChargeCount();
  updateChargeBadge();

  const root = element('div','','game game-charge');
  const hud = element('div','','game-hud');
  const stepTag = element('span','STEP 1 · 프리차지','g-tag');
  const kwTag = element('span','0 kW','g-kw');
  hud.append(stepTag,kwTag);
  const flow = element('div','','charge-flow');
  flow.setAttribute('aria-hidden','true');
  flow.append(element('span','⚡','flow-bolt'),element('span','','flow-wire'),element('span','🚙','flow-car'));
  const battery = element('div','','battery');
  const fill = element('div','','battery-fill');
  const sweet = element('div','','battery-sweet');
  const bull = element('div','','battery-bull');
  const pct = element('span','0%','battery-pct');
  battery.append(fill,sweet,bull,pct,element('span','','battery-pulse'));
  const scale = element('div','','battery-scale');
  for (const value of [0,50,80,100]) {
    const tick = element('span',value + '%',value === 80 ? 'bull-label' : '');
    tick.style.left = value + '%';
    scale.append(tick);
  }
  const meter = element('div','','kw-bar');
  const meterFill = element('i');
  meter.append(meterFill);
  const boost = element('button','','boost');
  boost.type = 'button';
  boost.innerHTML = '<b>⚡ BOOST</b><small>길게 눌러 충전</small>';
  const tip = element('p','길게 누르면 충전, 손을 떼면 그 자리에서 멈춰요. 스위트 스팟(77~83%)에서 떼면 성공!','charge-tip');
  const rewards = element('p',chargeProgress(),'mission-progress charge-rewards');
  root.append(hud,flow,battery,scale,meter,boost,tip);

  const status = element('p','','mission-progress');
  status.setAttribute('role','status');

  let soc = 0;
  let holding = false;
  let locked = false;
  let raf = 0;
  let last = 0;
  let hum;
  const pulseStart = performance.now();
  let lastPulse = -1;

  function pulseIndex(now) {
    return Math.floor((now - pulseStart) / 900);
  }

  function pulseHot(now) {
    return (now - pulseStart) % 900 < 190;
  }

  function paint() {
    const value = Math.max(0,Math.min(100,soc));
    const kw = kwAt(value);
    fill.style.width = value.toFixed(1) + '%';
    pct.textContent = value.toFixed(1) + '%';
    kwTag.textContent = Math.round(kw) + ' kW';
    meterFill.style.width = (kw / 325 * 100).toFixed(1) + '%';
    const step = value < 50 ? ['STEP 1 · 프리차지','#7fe0d2'] :
      value < 77 ? ['STEP 2 · 부스트','#ffd08a'] : ['STEP 3 · 스위트 스팟','#ffe36e'];
    stepTag.textContent = step[0];
    stepTag.style.color = step[1];
    root.classList.toggle('in-zone',value >= 77 && value <= 83);
  }

  function press(event) {
    if (locked) return;
    event.preventDefault();
    if (holding) return;
    unlockAudio();
    holding = true;
    boost.classList.add('held');
    root.classList.add('charging');
    sfx.tap();
    // 짧게 톡 치면 한 번에 들어오는 부스트 — 탭만으로도 스위트 스팟을 노릴 수 있다
    const surge = soc < 45 ? 5.6 : soc < 70 ? 3.6 : soc < 78 ? 1.6 : 1.2;
    soc = Math.min(100, soc + surge);
    paint();
    hum?.stop();
    hum = startHumEngine();
    hum.level(kwAt(soc) / 325);
    last = 0;
    raf = requestAnimationFrame(tick);
    boost.setPointerCapture?.(event.pointerId);
  }

  function release() {
    if (!holding) return;
    holding = false;
    boost.classList.remove('held');
    root.classList.remove('charging');
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    hum?.stop();
    hum = undefined;
    evaluate();
    paint();
  }

  function evaluate() {
    const value = Math.round(soc * 10) / 10;
    if (value >= 77 && value <= 83) {
      succeed(value);
      return;
    }
    if (soc > 83) {
      overcharge(value);
      return;
    }
    if (soc <= 0) return;
    status.textContent = '일시정지 · ' + value.toFixed(1) + '% · 스위트 스팟까지 ' + (77 - value).toFixed(1) + '%';
    sfx.paddle();
  }

  function succeed(value) {
    locked = true;
    holding = false;
    root.classList.add('perfect');
    const perfect = value >= 79 && value <= 81;
    const bullseye = Math.abs(value - 80) < 0.55;
    sfx.fanfare();
    sfx.sparkle();
    if (perfect) {
      readChargeCount();
      perfectCharges += 1;
      try {
        localStorage.setItem(chargeCountKey,String(perfectCharges));
      } catch {}
      updateChargeBadge();
      rewards.textContent = chargeProgress();
      const unlocked = chargeTiers.find(tier => tier.count === perfectCharges);
      status.textContent = (bullseye ? '⚡ BULLSEYE! ' : '⚡ PERFECT CHARGE! ') + value.toFixed(1) + '% · +1' +
        (unlocked ? ' · ' + unlocked.label + ' 획득!' : '');
    } else {
      status.textContent = '⚡ 충전 성공! ' + value.toFixed(1) + '% · 79~81%에서 끊으면 퍼펙트예요';
    }
    boost.innerHTML = '<b>충전 완료 ✓</b><small>' + value.toFixed(1) + '%</small>';
    boost.disabled = true;
    for (let i = 0; i < 8; i += 1) {
      const spark = element('span','✦','charge-spark');
      spark.style.setProperty('--x',(Math.random() * 260 - 130).toFixed(0) + 'px');
      spark.style.setProperty('--y',(-40 - Math.random() * 90).toFixed(0) + 'px');
      spark.style.animationDelay = (i * 45) + 'ms';
      root.append(spark);
      spark.addEventListener('animationend',() => spark.remove());
    }
    finishCharging(value);
  }

  function overcharge(value) {
    locked = true;
    holding = false;
    root.classList.add('overcharge');
    boost.disabled = true;
    sfx.overcharge();
    status.textContent = '⚡ 과충전 · ' + value.toFixed(1) + '%에서 배터리 보호 정지! 다시 시도하세요.';
    const retry = button('다시 시도',() => {
      root.classList.remove('overcharge','perfect');
      retry.remove();
      locked = false;
      holding = false;
      soc = 0;
      boost.disabled = false;
      boost.innerHTML = '<b>⚡ BOOST</b><small>길게 눌러 충전</small>';
      status.textContent = '';
      paint();
    });
    retry.className = 'charge-retry';
    // 과충전으로 실패한 자리에서도 바로 부수러 갈 수 있게 한다.
    const smashBtn = button('💥 부수러 가기', () => enterSmash());
    smashBtn.className = 'charge-retry charge-smash';
    root.append(retry, smashBtn);
  }

  function tick(now) {
    if (!holding || !root.isConnected || panel.hidden) {
      if (!root.isConnected || panel.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
        hum?.stop();
        hum = undefined;
        holding = false;
      }
      return;
    }
    const dt = last ? Math.min(0.06,(now - last) / 1000) : 0.016;
    last = now;
    const index = pulseIndex(now);
    const hot = pulseHot(now);
    if (hot && index !== lastPulse) {
      lastPulse = index;
      sfx.pulse();
    }
    root.classList.toggle('pulse-hot',hot);
    const kw = kwAt(soc);
    soc = Math.min(100,soc + (kw / 325) * 11 * dt * (hot ? 1.45 : 1));
    hum?.level(kw / 325);
    paint();
    if (soc > 84.5) {
      hum?.stop();
      hum = undefined;
      overcharge(Math.round(soc * 10) / 10);
      return;
    }
    raf = requestAnimationFrame(tick);
  }

  boost.addEventListener('pointerdown',press);
  boost.addEventListener('pointerup',release);
  boost.addEventListener('pointercancel',release);
  boost.addEventListener('pointerleave',release);
  boost.addEventListener('keydown',event => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) press(event);
    }
  });
  boost.addEventListener('keyup',event => {
    if (event.key === ' ' || event.key === 'Enter') release();
  });

  root.append(status,rewards);
  const header = missionHeader(title,() => hideChargeGame());
  panel.replaceChildren(header,root);
  panel.hidden = false;
  panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  paint();
}

export function hideChargeGame() {
  for (const node of panel.querySelectorAll('.boost')) node.classList.remove('held');
  panel.hidden = true;
  panel.replaceChildren();
}
