// 장마감 대기실 — 두 공간(부수는 방 · 쉬는 공간) 3D 엔진.
// 화면 스와이프로 시점 회전, 조이스틱·바닥 탭으로 걷기, 망치 모드에서는 손 닿는 물건을 연달아 부순다.

import * as THREE from './vendor/three.module.js?v=20261203e';
import { createCapybara } from './character.js?v=20261203e';
import { makeBreakRoom } from './breakroom.js?v=20261203e';
import { makeRestRoom } from './restroom.js?v=20261203e';
import { BREAK_THEMES } from './smash.js?v=20261203e';
import { sfx } from './audio.js?v=20261203e';
import { TOOLS } from './tools.js?v=20261203e';
import { createProjectiles } from './tools.js?v=20261203e';
import { createWalkNpc } from './npc.js?v=20261203e';
import { startLive } from './live.js?v=20261203e';
import { createChillFx } from './chill.js?v=20261203e';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));
// 받침에 맞춰 조사를 고른다 — '망치를' / '주먹을'
const josa = (word, pair) => pair[(word.charCodeAt(word.length - 1) - 0xac00) % 28 === 0 ? 1 : 0];

const canvas = document.querySelector('#room-view');
const placeLabel = document.querySelector('#place');
const hint = document.querySelector('#walk-hint');
const sceneEl = document.querySelector('.scene');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const smashTitle = document.querySelector('#smash-title');
const smashState = document.querySelector('#smash-state');
const smashFill = document.querySelector('#smash-fill');
const smashPercent = document.querySelector('#smash-percent');
const smashHud = document.querySelector('#smash-hud');
const appEl = document.querySelector('#app');
const smashStage = document.querySelector('#smash-stage');

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b161c, 0.0085);
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 220);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
} catch (error) {
  canvas.hidden = true;
  const loading = document.querySelector('#scene-loading');
  if (loading) loading.textContent = '이 브라우저에서는 3D 장면을 열 수 없어요.';
}
if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

/* --------------------------------- 조명 --------------------------------- */

const hemi = new THREE.HemisphereLight(0xcfe9f7, 0x2b241d, 1.25);
scene.add(hemi);
const ambient = new THREE.AmbientLight(0x33464f, 0.6);
scene.add(ambient);
const key = new THREE.DirectionalLight(0xe4f4ff, 1.05);
key.position.set(7, 13, 5);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -18;
key.shadow.camera.right = 18;
key.shadow.camera.top = 18;
key.shadow.camera.bottom = -18;
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 60;
key.shadow.bias = -0.0009;
key.shadow.normalBias = 0.02;
scene.add(key);
const lamp = new THREE.PointLight(0xffd9ab, 4.4, 8, 2);
scene.add(lamp);

// 환경 반사 — 실내 천장 라인이 비치는 큐브맵
function buildEnvironment() {
  const canvasEl = document.createElement('canvas');
  canvasEl.width = 1024;
  canvasEl.height = 512;
  const ctx = canvasEl.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#2a4350');
  gradient.addColorStop(0.42, '#1d3340');
  gradient.addColorStop(0.55, '#16242a');
  gradient.addColorStop(1, '#0a1116');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 7; i++) {
    const x = 60 + i * 145;
    const light = ctx.createLinearGradient(x, 90, x, 210);
    light.addColorStop(0, 'rgba(200,246,255,0)');
    light.addColorStop(0.45, 'rgba(214,248,255,0.9)');
    light.addColorStop(1, 'rgba(120,200,225,0)');
    ctx.fillStyle = light;
    ctx.fillRect(x, 90, 26, 140);
  }
  ctx.fillStyle = 'rgba(255,190,140,0.4)';
  ctx.fillRect(740, 250, 170, 80);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(texture);
  texture.dispose();
  pmrem.dispose();
  return target.texture;
}
if (renderer) scene.environment = buildEnvironment();

/* -------------------------------- 캐릭터 -------------------------------- */

const capybara = createCapybara(THREE);
capybara.root.scale.setScalar(0.94);
scene.add(capybara.root);

/* -------------------------------- 상태 -------------------------------- */

let market = 'IREN';
let space = 'break';
let room;
let doorLock = 0;
let clock = 0;

const player = { x: 0, z: 21.9 };
const target = { x: 0, z: 21.9 };
let charYaw = Math.PI;
let speed = 0;
let activeAction;

const view = { yaw: Math.PI, pitch: 0.3, distance: 5.6 };
const cameraLook = new THREE.Vector3();
let camPosition = new THREE.Vector3();
let shake = 0;

// 커피 마시기·열 식히기 동안 쓰는 카메라 큐 — 캐릭터 정면 대각선으로 부드럽게 돌아
// 마시는 표정·선풍기를 보여 준다.
const drinkCam = { blend: 0, yaw: 0, active: false, preset: null };
const DRINK_CAM = { yaw: 0.5, pitch: 0.14, distance: 2.9, lookY: 1.16 };
// 열 식히기 — 조금 더 멀찍·비스듬하게 잡아야 냉기 폭발이 화면에 들어온다.
const CHILL_CAM = { yaw: 0.62, pitch: 0.12, distance: 3.9, lookY: 1.22 };
const angleDelta = (from, to) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

function updateDrinkCamera(dt, mode) {
  const preset = mode === 'chill' ? CHILL_CAM : DRINK_CAM;
  if (mode && !reducedMotion && (!drinkCam.active || drinkCam.preset !== preset)) {
    drinkCam.active = true;
    drinkCam.preset = preset;
    // 캐릭터가 바라보는 쪽(정면)에서 살짝 비스듬한 자리로 돌린다.
    drinkCam.yaw = angleDelta(view.yaw, charYaw - Math.PI + preset.yaw);
  }
  const goal = mode && !reducedMotion ? 1 : 0;
  drinkCam.blend = damp(drinkCam.blend, goal, goal ? (mode === 'chill' ? 5.4 : 3.6) : 2.2, dt);
  if (!mode && drinkCam.blend < 0.002) {
    drinkCam.blend = 0;
    drinkCam.active = false;
  }
}

// 도구 모드 — 손에 든 도구(주먹·망치·블라스터·물풍선)에 따라 조작·자세·타격음이 달라진다.
const combat = {
  tool: 'hammer',
  on: false,
  cooldown: 0,
  swing: 0,
  swingTime: 0.42,
  impactAt: 0.17,
  impactDone: true,
  pending: null,
  punchSide: 0,
  charging: false,
  charge: 0,
  chargeSource: null,
  chargePointer: null,
  chargeCued: false,
  charged: false,
  lastAim: null,
  poseName: 'swing',
};
// 멀리서 탭한 부위로 걸어가면, 닿는 순간 그 부위를 먼저 때린다.
let queuedAim = null;
// 다른 사람을 탭하면 그 앞까지 걸어가 닿는 순간 때린다(난투).
let queuedAvatar = null;
// 여의도 존버맨을 탭하면 그 앞까지 걸어가 닿는 순간 때린다.
let queuedNpc = null;
// 원거리 도구로 사람을 탭했는데 아직 쿨다운이면, 풀리는 순간 대신 발사한다.
let queuedShot = null;
// 허공 발사·헛스윙 검증용 기록 — 최근 12발과 헛스윙 횟수.
const shotLog = [];
let whiffCount = 0;
const npcTalk = document.querySelector('#npc-talk');
const REACH = 1.55;
let shakeEnabled = !reducedMotion;
// 오함마 강타 때 뛰어오르는 높이 — 착지와 동시에 내리찍는다.
const slamHop = { t: -1, duration: 0.44, height: 0.62 };
const projectiles = renderer ? createProjectiles(THREE, scene) : null;
// 열 식히기 연출 — 팬 눈보라·얼음 결정·바람 링·바닥 서리
const chillFx = renderer ? createChillFx(THREE, scene) : null;
const chill = { t: -1, step: 0, nextSpray: 0, bursts: 0 };
const chargeFill = document.querySelector('#charge-fill');
// 오른쪽 아래 전용 기 모으기 버튼 — 조이스틱과 짝을 이루는 원형 버튼.
const chargePad = document.querySelector('#charge-pad');
const chargeBtn = document.querySelector('#charge-btn');
const chargeArc = document.querySelector('#charge-arc');
const chargeIcon = document.querySelector('#charge-icon');
const chargeCaption = document.querySelector('#charge-caption');
const CHARGE_RING = 2 * Math.PI * 43;
const CHARGE_TIME = 0.9; // 꾹 눌러 0→100%까지
const chargeStrikes = [];

const actions = {
  cool: { pose: 'chill', duration: 2900 },
  gloves: { pose: 'gloves', duration: 1500 },
  drink: { pose: 'drink', duration: 2800 },
  offer: { pose: 'offer', duration: 1300 },
  charge: { pose: 'charge', duration: 1650 },
};

/* --------------------- 동시접속 · 난투 · 장투 NPC --------------------- */

// 맞으면 잠깐 밀려나고 경직된다. 조작이 영구히 먹통이 되지 않도록 0.3~0.6초만.
const impact = { stun: 0, x: 0, z: 0 };
const NPC_SPOT = { x: -2.9, z: 23.4 };

const npc = renderer ? createWalkNpc(THREE, {
  market,
  onSay: (text, ms) => {
    sfx.npcTalk?.();
    live?.bubbles.show('npc', {
      name: npc.name,
      text,
      getPos: () => npc.bubblePos(),
      seconds: ms ?? 5200,
      tone: 'npc',
    });
  },
}) : null;

let live = null;
if (renderer && npc) {
  scene.add(npc.root);
  npc.place(NPC_SPOT.x, NPC_SPOT.z, Math.PI);
  live = startLive({
    THREE,
    scene,
    camera,
    player,
    getMarket: () => market,
    getSpace: () => space,
    getYaw: () => charYaw,
    getTool: () => combat.tool,
    isToolOn: () => combat.on,
    getSpeed: () => speed,
    onHit: applyRemoteHit,
  });
  document.querySelector('#npc-talk')?.addEventListener('click', () => {
    if (space !== 'break') return;
    const near = Math.hypot(player.x - npc.position().x, player.z - npc.position().z);
    if (near > 5.5) {
      document.dispatchEvent(new CustomEvent('afterbell:toast', { detail: { message: '👔 여의도 존버맨에게 더 가까이 가 보세요.' } }));
      return;
    }
    npc.interact();
  });
}

/* ------------------------------ 충돌 처리 ------------------------------ */

function colliders() {
  if (!room) return [];
  const list = room.colliders ?? [];
  return list.filter(item => !item.breakable || !item.breakable.broken());
}

function blocked(x, z, radius = 0.34) {
  if (!room) return true;
  const b = room.bounds;
  if (x < b.minX + radius || x > b.maxX - radius || z < b.minZ + radius || z > b.maxZ - radius) return true;
  for (const c of colliders()) {
    if (x > c.minX - radius && x < c.maxX + radius && z > c.minZ - radius && z < c.maxZ + radius) return true;
  }
  if (space === 'break' && npc && npc.root.visible && npc.blocks(x, z, radius)) return true;
  return false;
}

function moveStep(dx, dz) {
  if (!dx && !dz) return;
  if (!blocked(player.x + dx, player.z + dz)) {
    player.x += dx;
    player.z += dz;
    return;
  }
  if (!blocked(player.x + dx, player.z)) {
    player.x += dx;
    return;
  }
  if (!blocked(player.x, player.z + dz)) {
    player.z += dz;
    return;
  }
  target.x = player.x;
  target.z = player.z;
}

/* ------------------------------ 카메라 ------------------------------ */

const lookTarget = new THREE.Vector3();
const desired = new THREE.Vector3();
const cameraProbe = new THREE.Vector3();

// 카메라가 캐릭터를 가리지 않도록 보장하는 최소 거리
const CAM_MIN = 2.0;

function outsideRoom(x, y, z, margin = 0.26) {
  const b = room?.bounds;
  if (!b) return true;
  if (x < b.minX + margin || x > b.maxX - margin || z < b.minZ + margin || z > b.maxZ - margin) return true;
  return y > (b.height ?? 4) - 0.2 || y < 0.32;
}

// 카메라가 소품 속에 들어앉는 자리인지 — 벽은 카메라 거리로 피하고, 소품은 투명하게 만든다.
function insidePropAt(x, y, z, margin = 0.1) {
  for (const c of colliders()) {
    if (y > (c.h ?? 3) + 0.25) continue;
    if (x > c.minX - margin && x < c.maxX + margin && z > c.minZ - margin && z < c.maxZ + margin) return true;
  }
  return false;
}

// 캐릭터 → 카메라 사이에서 처음 막히는 지점까지의 비율(0~1)
// 벽·천장만 카메라를 끌어당긴다. 소품은 통과하되 시야를 가리면 반투명해진다(updateOccluders).
function cameraCollide(from, to) {
  const steps = 26;
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    if (outsideRoom(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t)) {
      return Math.max(0.06, (i - 1) / steps);
    }
  }
  return 1;
}

// 막혔을 때 각도를 조금씩 돌려 가며 비켜 설 자리를 찾는다 — 캐릭터를 숨기지 않는다.
const CAM_CANDIDATES = [
  [0, 0], [0, 0.14], [0, 0.3], [0, 0.48], [0, 0.7],
  [-0.28, 0.06], [0.28, 0.06], [-0.5, 0.16], [0.5, 0.16], [-0.78, 0.26], [0.78, 0.26],
];
let camOffset = { yaw: 0, pitch: 0 };

function probeCamera(camYaw, camPitch, camDistance, lookHeight, dy, dp) {
  const yaw = camYaw + dy;
  const pitch = clamp(camPitch + dp, -0.14, 1.15);
  const horizontal = Math.cos(pitch) * camDistance;
  const b = room?.bounds;
  // 벽에 닿으면 카메라를 벽 밖으로 밀어내지 않고 벽을 따라 미끄러뜨린다(위로 올라간 시점이 유지된다).
  cameraProbe.set(
    clamp(player.x - Math.sin(yaw) * horizontal, (b?.minX ?? -10) + 0.3, (b?.maxX ?? 10) - 0.3),
    clamp(lookHeight + Math.sin(pitch) * camDistance + 0.55, 0.5, (b?.height ?? 5) - 0.25),
    clamp(player.z - Math.cos(yaw) * horizontal, (b?.minZ ?? 1.5) + 0.3, (b?.maxZ ?? 28) - 0.3),
  );
  const distance = cameraProbe.distanceTo(cameraLook);
  const frac = cameraCollide(cameraLook, cameraProbe);
  // 카메라가 물건 속에 들어앉는 자리는 쓰지 않는다 — 위로 올라가거나 각도를 더 튼다.
  const inside = insidePropAt(cameraProbe.x, cameraProbe.y, cameraProbe.z);
  const clear = inside ? Math.min(distance * frac, 0.6) : distance * frac;
  // 각도를 크게 바꿀수록 손해 — 트인 거리가 같다면 원래 시점을 지킨다.
  const cost = Math.abs(dy) * 0.8 + Math.max(0, dp) * 1.15;
  return { dy, dp, point: cameraProbe.clone(), clear, cost, inside };
}

function solveCamera(camYaw, camPitch, camDistance, lookHeight) {
  cameraLook.set(player.x, lookHeight, player.z);
  const probes = CAM_CANDIDATES.map(([dy, dp]) => probeCamera(camYaw, camPitch, camDistance, lookHeight, dy, dp));
  // 캐릭터가 보이는 거리(2m)를 확보한 후보 중에서 시점을 가장 조금 바꾸는 쪽을 고른다.
  let best = null;
  for (const probe of probes) {
    if (probe.clear < CAM_MIN) continue;
    if (!best || probe.cost < best.cost - 1e-6 || (Math.abs(probe.cost - best.cost) < 1e-6 && probe.clear > best.clear)) best = probe;
  }
  if (!best) {
    best = probes.reduce((a, b) => (b.clear > a.clear ? b : a), probes[0]);
  }
  // 지금 쓰는 각도가 충분히 트여 있으면 그대로 유지해 화면이 흔들리지 않게 한다.
  if (camOffset.yaw || camOffset.pitch) {
    const current = probeCamera(camYaw, camPitch, camDistance, lookHeight, camOffset.yaw, camOffset.pitch);
    if (current.clear >= Math.min(CAM_MIN * 1.05, best.clear * 0.9)) best = current;
  }
  camOffset = { yaw: best.dy, pitch: best.dp };
  return best;
}

// 시야를 가리는 근접 물체를 반투명하게 — 카메라와 캐릭터 사이에 끼인 물건만.
const occludeRay = new THREE.Ray();
const occludeBox = new THREE.Box3();
const occludePoint = new THREE.Vector3();
function updateOccluders(dt) {
  const props = room?.breakables?.props ?? [];
  const camDistance = camPosition.distanceTo(cameraLook);
  occludeRay.origin.copy(cameraLook);
  occludeRay.direction.copy(camPosition).sub(cameraLook);
  if (occludeRay.direction.lengthSq() < 0.0001) return;
  occludeRay.direction.normalize();
  for (const prop of props) {
    let target = 0;
    if (prop.setGhost && camDistance > 0.9) {
      occludeBox.min.set(prop.center.x - prop.size.x / 2, Math.max(0.04, prop.center.y - prop.size.y / 2), prop.center.z - prop.size.z / 2);
      occludeBox.max.set(prop.center.x + prop.size.x / 2, prop.center.y + prop.size.y / 2, prop.center.z + prop.size.z / 2);
      const hit = occludeRay.intersectBox(occludeBox, occludePoint);
      if (hit) {
        const fromCamera = camPosition.distanceTo(hit);
        if (fromCamera < camDistance - 0.12) target = 0.72;
      }
    }
    prop.ghost = damp(prop.ghost ?? 0, target, 9, dt);
    if (prop.ghost < 0.004) prop.ghost = 0;
    prop.setGhost?.(prop.ghost);
  }
}

/* -------------------------------- 공간 전환 -------------------------------- */

function clearRoom() {
  if (!room) return;
  scene.remove(room.group);
  room.dispose();
  room = undefined;
}

function fovFor(aspect) {
  return aspect < 0.55 ? 68 : aspect < 0.75 ? 63 : 56;
}

function enterSpace(next, announce = true) {
  if (!renderer) return;
  space = next === 'rest' ? 'rest' : 'break';
  clearRoom();
  room = space === 'rest' ? makeRestRoom(THREE, market, { reducedMotion }) : makeBreakRoom(THREE, market, { reducedMotion });
  scene.add(room.group);
  room.group.traverse(object => {
    if (object.isMesh) object.frustumCulled = true;
  });

  const atmosphere = room.atmosphere ?? {};
  scene.fog = new THREE.FogExp2(atmosphere.fog?.[0] ?? 0x0b161c, atmosphere.fog?.[1] ?? 0.01);
  hemi.color.set(atmosphere.hemi?.[0] ?? 0xcfe9f7);
  hemi.groundColor.set(atmosphere.hemi?.[1] ?? 0x2b241d);
  hemi.intensity = atmosphere.hemi?.[2] ?? 1.2;
  ambient.color.set(atmosphere.ambient?.[0] ?? 0x33464f);
  ambient.intensity = atmosphere.ambient?.[1] ?? 0.6;
  key.intensity = atmosphere.key ?? 1;
  if (renderer) renderer.toneMappingExposure = atmosphere.exposure ?? 1.2;

  player.x = room.spawn.x;
  player.z = room.spawn.z;
  target.x = player.x;
  target.z = player.z;
  charYaw = room.spawn.yaw;
  const tall = camera.aspect < 0.62;
  view.yaw = room.view?.yaw ?? 0;
  view.pitch = (room.view?.pitch ?? 0.22) + (tall ? 0.03 : 0);
  view.distance = (room.view?.distance ?? 4.6) * (tall ? 1.18 : 1);
  speed = 0;
  setActiveAction(undefined);
  chill.t = -1;
  chillFx?.clear();
  doorLock = 0.7;
  camera.fov = fovFor(camera.aspect);
  camera.updateProjectionMatrix();

  if (space !== 'break' && combat.on) setToolMode(false);

  placeLabel.textContent = space === 'rest' ? '쉬는 공간' : '부수는 방';
  // 장투 NPC는 부수는 방에만 서 있다.
  if (npc) {
    const showNpc = space === 'break';
    npc.root.visible = showNpc;
    if (showNpc) {
      npc.setMarket(market);
      npc.place(NPC_SPOT.x, NPC_SPOT.z, Math.PI);
    } else if (npcTalk) {
      npcTalk.hidden = true;
    }
  }
  hint.textContent = space === 'rest'
    ? '화면을 끌어 시점 회전 · 조이스틱이나 바닥을 눌러 이동 · 커피를 마시며 노을을 봐요'
    : '화면을 끌어 시점 회전 · 조이스틱으로 걷기 · 도구를 골라 물건과 폐차를 부숴요';
  snapCamera();
  refreshSmashHud(true);
  syncChargePad();
  if (announce && !reducedMotion) {
    sceneEl.classList.remove('scene-flash');
    void sceneEl.offsetWidth;
    sceneEl.classList.add('scene-flash');
  }
  document.dispatchEvent(new CustomEvent('afterbell:space', {
    detail: {
      space,
      market,
      title: space === 'rest' ? '노을 테라스' : BREAK_THEMES[market].name,
      hint: hint.textContent,
    },
  }));
}

function snapCamera() {
  cameraLook.set(player.x, 1.0, player.z);
  const horizontal = Math.cos(view.pitch) * view.distance;
  camPosition.set(
    player.x - Math.sin(view.yaw) * horizontal,
    1.0 + Math.sin(view.pitch) * view.distance + 0.55,
    player.z - Math.cos(view.yaw) * horizontal,
  );
  camera.position.copy(camPosition);
  camera.lookAt(cameraLook);
  camera.updateMatrixWorld(true);
}

/* ------------------------------ 포인터 입력 ------------------------------ */

const pointers = new Map();
let drag = null;
let pinchStart = 0;
let pinchDistance = 0;

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top, w: rect.width, h: rect.height };
}

function raycasterFrom(event) {
  const point = canvasPoint(event);
  const ndc = new THREE.Vector2((point.x / point.w) * 2 - 1, -(point.y / point.h) * 2 + 1);
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);
  return raycaster;
}

function approachPoint(prop) {
  const dx = player.x - prop.center.x;
  const dz = player.z - prop.center.z;
  const length = Math.hypot(dx, dz) || 1;
  const b = room.bounds;
  return {
    x: clamp(prop.center.x + (dx / length) * (prop.size.x / 2 + 0.62), b.minX + 0.4, b.maxX - 0.4),
    z: clamp(prop.center.z + (dz / length) * (prop.size.z / 2 + 0.62), b.minZ + 0.4, b.maxZ - 0.4),
  };
}

function tapWorld(event) {
  if (!room) return;
  const raycaster = raycasterFrom(event);
  const propHit = room.breakables?.pick(raycaster) ?? null;
  const avatarHit = live?.pick(raycaster) ?? null;
  const npcHit = space === 'break' && npc && npc.root.visible ? rayHitsNpc(raycaster) : null;
  const ranked = [];
  if (propHit) ranked.push({ kind: 'prop', distance: camera.position.distanceTo(propHit.point), hit: propHit });
  if (avatarHit) ranked.push({ kind: 'avatar', distance: avatarHit.distance, hit: avatarHit });
  if (npcHit) ranked.push({ kind: 'npc', distance: npcHit.distance, hit: npcHit });
  ranked.sort((a, b) => a.distance - b.distance);
  const first = ranked[0];

  // 장투 NPC — 도구를 들지 않았으면 말 걸기, 들었으면 그대로 때리거나 쏜다.
  if (first?.kind === 'npc') {
    if (!combat.on) {
      npc.interact();
      return;
    }
    const spec = toolSpec();
    const point = first.hit.point.clone();
    if (spec.kind === 'ranged') {
      if (!fireRanged({ point, npc: true })) {
        // 방금 쏜 직후라면 쿨다운이 풀리는 대로 이 탭을 살려서 쏜다.
        queuedShot = { point, npc: true, until: performance.now() + 1500 };
      }
      return;
    }
    const distance = Math.hypot(point.x - player.x, point.z - player.z);
    if (distance <= spec.reach + 0.7) beginAttack({ point, npc: true });
    else walkToNpc();
    return;
  }
  // 다른 사람 — 때리러 걸어가거나, 원거리 도구면 바로 쏜다.
  if (first?.kind === 'avatar') {
    const avatar = first.hit;
    const spec = toolSpec();
    const point = new THREE.Vector3(avatar.x, 1.0, avatar.z);
    if (combat.on && spec.kind === 'ranged') {
      fireRanged({ point, avatarId: avatar.id });
      return;
    }
    const dx = player.x - avatar.x;
    const dz = player.z - avatar.z;
    const length = Math.hypot(dx, dz) || 1;
    target.x = clamp(avatar.x + (dx / length) * 1.05, room.bounds.minX + 0.4, room.bounds.maxX - 0.4);
    target.z = clamp(avatar.z + (dz / length) * 1.05, room.bounds.minZ + 0.4, room.bounds.maxZ - 0.4);
    queuedAim = null;
    queuedAvatar = combat.on ? { id: avatar.id, point } : null;
    faceTo(avatar.x, avatar.z);
    if (!combat.on) {
      document.dispatchEvent(new CustomEvent('afterbell:toast', { detail: { message: '👊 ' + avatar.name + ' 님에게 인사하러 갑니다. 도구를 들면 때릴 수 있어요!' } }));
    }
    return;
  }
  if (first?.kind === 'prop') {
    const hit = first.hit;
    const spec = toolSpec();
    const reach = spec.reach === Infinity ? 99 : spec.reach + 0.6;
    if (combat.on && hit.prop.distanceTo(player.x, player.z) < reach) {
      beginAttack({ prop: hit.prop, point: hit.point, normal: hit.normal, mesh: hit.mesh });
    } else {
      const spot = approachPoint(hit.prop);
      target.x = spot.x;
      target.z = spot.z;
      if (combat.on && spec.kind === 'melee') {
        // 걸어가서 닿는 순간, 탭한 바로 그 부위를 먼저 때린다.
        queuedAim = { prop: hit.prop, point: hit.point, normal: hit.normal, mesh: hit.mesh };
        faceTo(hit.prop.center.x, hit.prop.center.z);
      }
    }
    return;
  }
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const point = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  if (!point) return;
  const b = room.bounds;
  target.x = clamp(point.x, b.minX + 0.5, b.maxX - 0.5);
  target.z = clamp(point.z, b.minZ + 0.5, b.maxZ - 0.5);
}

let hold = null;

canvas.addEventListener('pointerdown', event => {
  canvas.setPointerCapture?.(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 1) {
    drag = { x: event.clientX, y: event.clientY, moved: 0, at: performance.now() };
    // 도구를 들고 있으면 화면을 꾹 누르고 있는 동안에도 기가 찬다(전용 버튼과 같은 동작).
    if (combat.on && combat.tool) {
      hold = { id: event.pointerId, x: event.clientX, y: event.clientY, at: performance.now() };
      if (!startCharge('canvas')) hold = null;
    }
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
    pinchDistance = view.distance;
    drag = null;
  }
});

canvas.addEventListener('pointermove', event => {
  if (!pointers.has(event.pointerId)) return;
  const previous = pointers.get(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchStart > 0 && distance > 4) {
      view.distance = clamp(pinchDistance * (pinchStart / distance), 2.4, 9.5);
    }
    return;
  }
  if (!drag) return;
  const dx = event.clientX - previous.x;
  const dy = event.clientY - previous.y;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  if (hold && (Math.abs(event.clientX - hold.x) > 6 || Math.abs(event.clientY - hold.y) > 6)) {
    hold = null;
    if (combat.chargeSource === 'canvas') cancelCharge();
  }
  if (drag.moved > 6) {
    view.yaw -= dx * 0.0062;
    view.pitch = clamp(view.pitch + dy * 0.0042, -0.16, 0.86);
    event.preventDefault();
  }
});

function endPointer(event) {
  const wasDrag = drag;
  const held = hold && hold.id === event.pointerId ? hold : null;
  hold = null;
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchStart = 0;
  drag = null;
  const wasCharging = combat.charging;
  if (!wasDrag) return;
  if (held) {
    const stillOn = Math.abs(event.clientX - held.x) < 14 && Math.abs(event.clientY - held.y) < 14;
    if (stillOn) {
      const aim = pickTargetAt(event);
      // 화면을 꾹 누르고 있었으면 떼는 순간 기를 모아 친다.
      if (wasCharging && combat.chargeSource === 'canvas') {
        if (aim) combat.lastAim = aim;
        releaseCharge(aim);
        return;
      }
      const spec = toolSpec();
      // 근접 도구인데 닿지 않으면 먼저 그 앞으로 걸어간다.
      if (aim && spec.kind === 'melee' && aim.prop.distanceTo(player.x, player.z) > spec.reach + 0.45) {
        const spot = approachPoint(aim.prop);
        target.x = spot.x;
        target.z = spot.z;
        queuedAim = aim;
        faceTo(aim.prop.center.x, aim.prop.center.z);
        return;
      }
      if (aim) {
        beginAttack(aim);
      } else {
        tapWorld(event);
      }
      return;
    }
  }
  if (wasDrag.moved < 8 && performance.now() - wasDrag.at < 460) {
    tapWorld(event);
  }
  // 화면을 꾹 누르다 살짝 미끄러지면 기를 놓친 셈으로 본다.
  if (combat.charging && combat.chargeSource === 'canvas') cancelCharge();
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', event => {
  if (pointers.size === 1 && drag && drag.moved < 8) return;
  pointers.delete(event.pointerId);
});
canvas.addEventListener('contextmenu', event => event.preventDefault());

const directions = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
function nudge(keyName) {
  const [sx, sz] = directions[keyName] ?? [0, 0];
  const forwardX = Math.sin(view.yaw);
  const forwardZ = Math.cos(view.yaw);
  const dx = forwardX * sz - forwardZ * sx;
  const dz = forwardZ * sz + forwardX * sx;
  const length = Math.hypot(dx, dz) || 1;
  target.x = clamp(player.x + (dx / length) * 1.5, room.bounds.minX + 0.5, room.bounds.maxX - 0.5);
  target.z = clamp(player.z + (dz / length) * 1.5, room.bounds.minZ + 0.5, room.bounds.maxZ - 0.5);
}
sceneEl.addEventListener('keydown', event => {
  if (!Object.hasOwn(directions, event.key)) return;
  event.preventDefault();
  nudge(event.key);
});

/* ------------------------------- 조이스틱 ------------------------------- */

const joystick = { x: 0, y: 0, mag: 0, id: null };
const joystickPad = document.querySelector('#joystick');
const joystickKnob = document.querySelector('#stick');

function releaseJoystick() {
  joystick.x = 0;
  joystick.y = 0;
  joystick.mag = 0;
  joystick.id = null;
  if (joystickKnob) joystickKnob.style.transform = 'translate(0px, 0px)';
}

if (joystickPad && joystickKnob) {
  const follow = event => {
    if (joystick.id === null || event.pointerId !== joystick.id) return;
    const rect = joystickPad.getBoundingClientRect();
    const radius = rect.width * 0.33;
    let dx = event.clientX - (rect.left + rect.width / 2);
    let dy = event.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy);
    if (length > radius) {
      dx = (dx / length) * radius;
      dy = (dy / length) * radius;
    }
    joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joystick.x = dx / radius;
    joystick.y = dy / radius;
    joystick.mag = Math.min(1, length / radius);
    event.preventDefault();
  };
  joystickPad.addEventListener('pointerdown', event => {
    event.preventDefault();
    joystick.id = event.pointerId;
    joystickPad.setPointerCapture?.(event.pointerId);
    follow(event);
  });
  joystickPad.addEventListener('pointermove', follow);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    joystickPad.addEventListener(type, releaseJoystick);
  }
}

/* ------------------------- 전용 기 모으기 버튼 ------------------------- */

if (chargeBtn) {
  const begin = event => {
    event.preventDefault();
    event.stopPropagation();
    if (!combat.on || space !== 'break') return;
    chargeBtn.setPointerCapture?.(event.pointerId);
    combat.chargePointer = event.pointerId;
    if (!startCharge('pad')) combat.chargePointer = null;
  };
  const finish = event => {
    if (combat.chargePointer !== null && event.pointerId !== combat.chargePointer) return;
    combat.chargePointer = null;
    event.preventDefault();
    releaseCharge();
  };
  chargeBtn.addEventListener('pointerdown', begin);
  chargeBtn.addEventListener('pointerup', finish);
  chargeBtn.addEventListener('pointercancel', () => { combat.chargePointer = null; cancelCharge(); });
  chargeBtn.addEventListener('contextmenu', event => event.preventDefault());
  // 키보드 — 스페이스/엔터를 누르고 있으면 같게 동작한다.
  chargeBtn.addEventListener('keydown', event => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!combat.charging) startCharge('key');
  });
  chargeBtn.addEventListener('keyup', event => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    releaseCharge();
  });
  chargeBtn.addEventListener('blur', () => { if (combat.charging) cancelCharge(); });
}

function stickStep(dt) {
  const forward = -joystick.y;
  const side = joystick.x;
  const forwardX = Math.sin(view.yaw);
  const forwardZ = Math.cos(view.yaw);
  const rightX = -Math.cos(view.yaw);
  const rightZ = Math.sin(view.yaw);
  let dx = forwardX * forward + rightX * side;
  let dz = forwardZ * forward + rightZ * side;
  const length = Math.hypot(dx, dz);
  if (length < 0.001) return;
  dx /= length;
  dz /= length;
  const walkSpeed = (combat.on ? 2.7 : 3.3) * clamp(joystick.mag, 0.42, 1);
  moveStep(dx * walkSpeed * dt, dz * walkSpeed * dt);
  speed = damp(speed, walkSpeed, 10, dt);
  charYaw = dampAngle(charYaw, Math.atan2(dx, dz), 12, dt);
  target.x = player.x;
  target.z = player.z;
}

function dampAngle(current, targetAngle, rate, dt) {
  let diff = targetAngle - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-rate * dt));
}

/* ------------------------------- 도구 · 공격 ------------------------------- */

function faceTo(x, z) {
  charYaw = Math.atan2(x - player.x, z - player.z);
}

function toolSpec() {
  return TOOLS[combat.tool] ?? TOOLS.hammer;
}

function nearestMesh(prop, point) {
  let bestMesh = prop.hitMeshes?.[0] ?? null;
  let bestDistance = Infinity;
  const vector = new THREE.Vector3();
  for (const mesh of prop.hitMeshes ?? []) {
    if (!mesh) continue;
    mesh.getWorldPosition(vector);
    const distance = vector.distanceTo(point);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestMesh = mesh;
    }
  }
  return bestMesh;
}

// 물건 → 이번 타격이 들어갈 지점. 폐차는 가장 가까운 부위를 고른다.
function resolveTarget(prop, x, z) {
  if (prop.targetFor) {
    const target = prop.targetFor(x, z);
    if (target) return { prop, point: target.point, normal: target.normal, mesh: target.mesh };
  }
  const point = prop.strikePoint(x, z);
  const normal = new THREE.Vector3(x - prop.center.x, 0.35, z - prop.center.z).normalize();
  return { prop, point, normal, mesh: nearestMesh(prop, point) };
}

function pickTargetAt(event) {
  if (!room) return null;
  const raycaster = raycasterFrom(event);
  const hit = room.breakables?.pick(raycaster) ?? null;
  const avatarHit = live?.pick(raycaster) ?? null;
  const npcHit = space === 'break' && npc && npc.root.visible ? rayHitsNpc(raycaster) : null;
  const propDistance = hit ? camera.position.distanceTo(hit.point) : Infinity;
  if (avatarHit && avatarHit.distance < propDistance && (!npcHit || avatarHit.distance < npcHit.distance)) {
    return { point: new THREE.Vector3(avatarHit.x, 1.0, avatarHit.z), avatarId: avatarHit.id };
  }
  if (npcHit && npcHit.distance < propDistance) {
    return { point: npcHit.point.clone(), npc: true };
  }
  return hit ? { prop: hit.prop, point: hit.point, normal: hit.normal, mesh: hit.mesh } : null;
}

function rayHitsNpc(raycaster) {
  if (!npc) return null;
  const hits = raycaster.intersectObject(npc.root, true);
  if (!hits.length) return null;
  return { distance: hits[0].distance, point: hits[0].point.clone() };
}

// 여의도 존버맨도 표적이다 — 가슴 높이를 노린다.
function npcTarget(point = null) {
  if (!npc || space !== 'break' || !npc.root.visible) return null;
  const pos = npc.position();
  return { point: point ? point.clone() : new THREE.Vector3(pos.x, 1.0, pos.z), npc: true };
}

// 때리려면 존버맨 앞까지 걸어간다(1.15m 앞).
function walkToNpc() {
  if (!npc || !room) return;
  const pos = npc.position();
  const dx = player.x - pos.x;
  const dz = player.z - pos.z;
  const length = Math.hypot(dx, dz) || 1;
  target.x = clamp(pos.x + (dx / length) * 1.15, room.bounds.minX + 0.4, room.bounds.maxX - 0.4);
  target.z = clamp(pos.z + (dz / length) * 1.15, room.bounds.minZ + 0.4, room.bounds.maxZ - 0.4);
  queuedNpc = { point: new THREE.Vector3(pos.x, 1.0, pos.z) };
  queuedAim = null;
  queuedAvatar = null;
  faceTo(pos.x, pos.z);
}

/* --------------------------- 난투: 서로 때리기 --------------------------- */

/** point 둘레의 다른 사람과 NPC를 때린다. */
function hitPlayersAround(point, radius, power, tool) {
  if (!point) return 0;
  let count = live?.hitAround(point, radius, { tool, power }) ?? 0;
  if (space === 'break' && npc && npc.root.visible) {
    const pos = npc.position();
    if (Math.hypot(pos.x - point.x, pos.z - point.z) < radius + 0.35 && npc.hit()) count += 1;
  }
  return count;
}

/** 다른 사람에게 맞았을 때 — 밀려나고 잠깐 경직된다. */
function applyRemoteHit(payload = {}) {
  const tool = payload.tool || 'hammer';
  const power = clamp(Number(payload.power) || 1, 0.25, 2.4);
  impact.stun = Math.max(impact.stun, clamp(0.3 + power * 0.13, 0.3, 0.6));
  impact.x = (Number(payload.dx) || 0) * (2.2 + power * 2.4);
  impact.z = (Number(payload.dz) || 0) * (2.2 + power * 2.4);
  target.x = player.x;
  target.z = player.z;
  // 기를 모으던 중이면 풀린다 — 맞고도 계속 모으고 있으면 억울하니까.
  if (combat.charging) cancelCharge();
  shake = Math.max(shake, 0.36 + power * 0.16);
  if (shakeEnabled) { try { navigator.vibrate?.([18, 26, 16]); } catch { /* noop */ } }
  document.dispatchEvent(new CustomEvent('afterbell:hit-taken', {
    detail: { tool, power, from: payload.from || '누군가', emote: payload.emote || '으악!' },
  }));
  live?.bubbles.show('me:hurt', {
    name: '',
    text: payload.emote || '으악!',
    getPos: () => ({ x: player.x, y: 2.22, z: player.z }),
    seconds: 2400,
    tone: 'hurt',
  });
}

function targetAtPoint(point) {
  // 탄이 날아갈 자리에 남은 물건을 다시 찾는다(그 사이 부서졌을 수 있다).
  if (!point || !room?.breakables) return null;
  let best = null;
  let bestDistance = 1.2;
  for (const prop of room.breakables.props) {
    if (prop.broken()) continue;
    const distance = prop.distanceTo(point.x, point.z);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = prop;
    }
  }
  return best ? resolveTarget(best, point.x, point.z) : null;
}

function beginAttack(target = null, options = {}) {
  if (!combat.on) return false;
  if (combat.swing > 0) return false;
  const spec = toolSpec();
  if (spec.kind === 'ranged') return fireRanged(target);
  if (combat.cooldown > 0) return false;
  if (target?.prop && target.prop.distanceTo(player.x, player.z) > spec.reach + 0.75) return false;
  combat.swingTime = spec.swing;
  combat.impactAt = spec.impactAt;
  combat.swing = spec.swing;
  combat.impactDone = false;
  combat.cooldown = spec.cooldown;
  // 대상이 없어도 지금 보는 방향 그대로 휘두른다 — 뒤에 있는 물건으로 돌아서지 않는다.
  combat.pending = target
    ? { ...target, charge: options.charge ?? 1 }
    : { point: swingPoint(Math.min(spec.reach, 1.3)), whiff: true, charge: options.charge ?? 1 };
  if (target) combat.lastAim = target;
  combat.poseName = combat.tool === 'fist' ? (combat.punchSide ? 'punchR' : 'punchL') : 'swing';
  if (combat.tool === 'fist') {
    combat.punchSide = 1 - combat.punchSide;
    capybara.swing(combat.poseName);
  } else {
    capybara.swing('swing');
    sfx.whoosh?.();
  }
  if (target?.prop && speed < 0.4) faceTo(target.prop.center.x, target.prop.center.z);
  else if (!target?.prop && target?.point && speed < 0.4) faceTo(target.point.x, target.point.z);
  return true;
}

/* ------------------------ 기 모으기 · 도구별 필살기 ------------------------ */

function startCharge(source = 'pad') {
  if (!combat.on || space !== 'break' || !renderer) return false;
  // 연타 중이어도 기 모으기는 바로 시작한다(자가 연타는 기를 모으는 동안 멈춘다).
  combat.charging = true;
  combat.charge = 0;
  combat.chargeSource = source;
  combat.chargeCued = false;
  combat.charged = false;
  capybara.setChargePower(0, combat.tool);
  updateChargeUi();
  sfx.chargeStart?.(combat.tool);
  return true;
}

function cancelCharge() {
  if (!combat.charging) return;
  combat.charging = false;
  combat.charge = 0;
  combat.chargeSource = null;
  combat.chargeCued = false;
  capybara.setChargePower(0, combat.tool);
  updateChargeUi();
}

// 버튼을 짧게 톡 치면 평소 타격, 꾹 모았다 떼면 필살기.
function releaseCharge(aimOverride = null) {
  if (!combat.charging) return false;
  const ratio = combat.charge;
  combat.charging = false;
  combat.chargeSource = null;
  if (ratio >= 0.16) return chargedAttack(combat.tool, ratio, aimOverride);
  combat.charge = 0;
  capybara.setChargePower(0, combat.tool);
  updateChargeUi();
  const spec = toolSpec();
  if (spec.kind === 'ranged') return fireRanged(aimOverride ?? chooseAim());
  beginAttack(aimOverride ?? chooseAim());
  return true;
}

// 허공에 쏠 때 탄이 날아가 멈추는 거리(방 경계에 닿으면 그 앞).
const BLASTER_FORWARD = 9;
const BALLOON_FORWARD = 7.5;

// 보고 있는 방향 그대로 distance 앞 — 방 밖으로는 나가지 않고, 방향은 그대로 둔다.
function forwardPoint(distance, y = 1.0) {
  const b = room?.bounds;
  const sx = Math.sin(charYaw);
  const sz = Math.cos(charYaw);
  if (!b) return new THREE.Vector3(player.x + sx * distance, y, player.z + sz * distance);
  let d = distance;
  if (sx > 1e-4) d = Math.min(d, (b.maxX - 0.4 - player.x) / sx);
  else if (sx < -1e-4) d = Math.min(d, (b.minX + 0.4 - player.x) / sx);
  if (sz > 1e-4) d = Math.min(d, (b.maxZ - 0.4 - player.z) / sz);
  else if (sz < -1e-4) d = Math.min(d, (b.minZ + 0.4 - player.z) / sz);
  d = Math.max(0.6, d);
  return new THREE.Vector3(player.x + sx * d, y, player.z + sz * d);
}

function isInFront(point, halfAngle = Math.PI / 2.2) {
  if (!point) return true;
  const dx = point.x - player.x;
  const dz = point.z - player.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.6) return true;
  return (dx * Math.sin(charYaw) + dz * Math.cos(charYaw)) / length >= Math.cos(halfAngle);
}

// 보고 있는 방향 부채꼴 안에서 가장 가까운 표적 — 부술 물건·다른 유저·존버맨.
function forwardTarget(range, halfAngle = Math.PI / 3) {
  if (!room) return null;
  const fx = Math.sin(charYaw);
  const fz = Math.cos(charYaw);
  const cosLimit = Math.cos(halfAngle);
  let best = null;
  let bestDistance = Infinity;
  const consider = (x, z, distance, make) => {
    if (!(distance <= range) || distance >= bestDistance) return;
    if (distance > 0.55) {
      const dx = x - player.x;
      const dz = z - player.z;
      const length = Math.hypot(dx, dz);
      if (length > 0.001 && (dx * fx + dz * fz) / length < cosLimit) return;
    }
    best = make();
    bestDistance = distance;
  };
  for (const prop of room.breakables?.props ?? []) {
    if (prop.broken()) continue;
    consider(prop.center.x, prop.center.z, prop.distanceTo(player.x, player.z),
      () => resolveTarget(prop, player.x, player.z));
  }
  for (const peer of live?.peersHere?.() ?? []) {
    const x = peer.liveX ?? peer.x;
    const z = peer.liveZ ?? peer.z;
    consider(x, z, Math.hypot(x - player.x, z - player.z),
      () => ({ point: new THREE.Vector3(x, 1.0, z), avatarId: peer.id }));
  }
  if (npc && space === 'break' && npc.root.visible) {
    const pos = npc.position();
    consider(pos.x, pos.z, Math.hypot(pos.x - player.x, pos.z - player.z), () => npcTarget());
  }
  return best;
}

// 지금 기를 모아 때리면 맞을 대상 — 앞쪽에 있는 것만 고른다. 앞이 비면 null(허공으로 나간다).
function chooseAim() {
  if (!room?.breakables) return null;
  const spec = toolSpec();
  const last = combat.lastAim;
  if (last?.prop && !last.prop.broken()) {
    const reach = spec.kind === 'ranged' ? 30 : spec.reach + 1.4;
    if (last.prop.distanceTo(player.x, player.z) <= reach && isInFront(last.point ?? last.prop.center)) return last;
  }
  // 뒤에 남은 물건을 향해 돌아서지 않는다 — 보는 방향 앞쪽에서만 찾는다.
  if (spec.kind === 'ranged') return forwardTarget(combat.tool === 'blaster' ? 26 : 11, Math.PI / 3.4);
  return forwardTarget(spec.reach + 0.55, 0.92);
}

// 전방 1.3m 바닥 — 맞을 물건이 없어도 허공에 휘둘러 충격파는 보이게.
function swingPoint(distance = 1.3) {
  return forwardPoint(distance, 0.9);
}

function chargedAttack(tool, ratio, aimOverride = null) {
  const spec = TOOLS[tool];
  const c = spec.charged;
  if (!c || !combat.on) return false;
  const power = c.damage * (0.45 + 0.55 * clamp(ratio, 0, 1));
  const aim = aimOverride ?? chooseAim();
  combat.charge = ratio;
  combat.charged = true;
  capybara.setChargePower(ratio, tool);
  updateChargeUi();

  /* --- 원거리: 플라즈마 캐논 · 초대형 워터밤 --- */
  if (spec.kind === 'ranged') {
    if (!projectiles) return false;
    combat.cooldown = c.cooldown;
    combat.swingTime = c.swing;
    combat.swing = c.swing;
    combat.impactDone = true;
    combat.pending = null;
    combat.poseName = c.pose;
    capybara.swing(c.pose);
    if (aim && speed < 0.4) faceTo(aim.point.x, aim.point.z);
    const from = capybara.pawWorld(tool === 'balloon' ? 0 : 1, new THREE.Vector3());
    from.y = Math.max(from.y + 0.25, 1.02);
    const captured = aim ? { ...aim } : null;
    // 앞에 대상이 없으면 보는 방향 그대로 — 거대 탄도 방 끝에서 터진다.
    const to = captured
      ? captured.point.clone()
      : forwardPoint(tool === 'blaster' ? BLASTER_FORWARD + 0.4 : BALLOON_FORWARD + 0.5, 1.0);
    if (tool === 'blaster') {
      sfx.chargedShot?.('blaster');
      projectiles.firePlasma({
        from,
        to,
        onHit: point => chargedBlast('blaster', point, power, captured),
      });
    } else {
      sfx.chargedShot?.('balloon');
      capybara.setBalloonHeld(false);
      setTimeout(() => capybara.setBalloonHeld(true), 900);
      projectiles.throwWaterBomb({
        from,
        to,
        onHit: point => {
          projectiles.splash(point, new THREE.Vector3(0, 1, 0), 2.6, 3.6);
          chargedBlast('balloon', point, power, captured);
        },
      });
    }
    return true;
  }

  /* --- 근접: 오함마 강타 · 천둥 어퍼컷 --- */
  combat.swingTime = c.swing;
  combat.impactAt = c.impactAt;
  combat.swing = c.swing;
  combat.impactDone = false;
  combat.cooldown = c.cooldown;
  combat.poseName = c.pose;
  if (aim) {
    combat.pending = { ...aim, charged: true, chargedPower: power, charge: 1 };
    combat.lastAim = aim;
    if (aim.prop && speed < 0.4) faceTo(aim.prop.center.x, aim.prop.center.z);
    else if (!aim.prop && speed < 0.4) faceTo(aim.point.x, aim.point.z);
  } else {
    combat.pending = { point: swingPoint(1.35), charged: true, chargedPower: power, charge: 1 };
  }
  capybara.swing(c.pose);
  sfx.whoosh?.();
  if (tool === 'hammer') {
    // 뛰어올라 내리찍기 — 착지 순간이 타격 시점
    slamHop.t = reducedMotion ? -1 : 0;
    slamHop.duration = Math.max(0.2, c.impactAt);
  }
  if (tool === 'fist' && aim) {
    // 초고속 3연타 — 착탄 직후 두 번 더 몰아친다
    chargeStrikes.push({ t: c.impactAt + 0.09, target: aim, power: power * 0.9, tool });
    chargeStrikes.push({ t: c.impactAt + 0.19, target: aim, power: power * 0.8, tool });
  }
  return true;
}

// 광역 타격 — 충격파에 휘쓸린 주변 물건과 부위까지 함께 부순다.
function sweepArea(tool, point, radius, power, skipProp = null) {
  const b = room?.breakables;
  if (!b) return 0;
  let extra = 0;
  for (const prop of b.props) {
    if (extra >= 9) break;
    if (prop === skipProp || prop.broken()) continue;
    const distance = prop.distanceTo(point.x, point.z);
    if (distance > radius) continue;
    const falloff = 1 - 0.5 * (distance / Math.max(0.001, radius));
    const angles = prop.wreck ? [0, 2.1, 4.2] : [0];
    for (const angle of angles) {
      if (prop.broken()) break;
      const px = point.x + Math.cos(angle) * 0.85;
      const pz = point.z + Math.sin(angle) * 0.85;
      const target = resolveTarget(prop, px, pz);
      if (!target) continue;
      strikeTarget(target, power * 0.45 * falloff, tool);
      extra += 1;
    }
  }
  return extra;
}

function chargedBlast(tool, point, power, target = null) {
  const c = TOOLS[tool].charged;
  const ratio = clamp(power / c.damage, 0.2, 1);
  // 필살기는 다른 사람도 크게 휘쓸어 난다.
  hitPlayersAround(point, 2.1 + ratio * 1.5, power * 0.9, tool);
  const ground = new THREE.Vector3(point.x, 0.06, point.z);
  room?.breakables?.blast(ground, {
    power: 1.8 + ratio * 3.0,
    color: c.color,
    rings: 5,
    scale: 1.15 + ratio * 0.5,
    chips: 26,
    sparks: 68,
    flash: 2.0 + ratio * 1.2,
    shake: 0.5 + ratio * 0.5,
  });
  sweepArea(tool, point, c.radius * (0.65 + ratio * 0.45), power, target?.prop ?? null);
  shake = Math.max(shake, (reducedMotion ? 0.3 : 1.15) + ratio * 0.45);
  if (shakeEnabled && !reducedMotion) {
    try { navigator.vibrate?.([38, 46, 70, 40, 110]); } catch { /* noop */ }
  }
  if (!reducedMotion) {
    appEl.classList.remove('slam-flash');
    void appEl.offsetWidth;
    appEl.classList.add('slam-flash');
  }
  sfx.chargedImpact?.(tool);
  refreshSmashHud(true);
}

function nearestMeleeTarget(reach) {
  if (!room?.breakables) return null;
  const near = room.breakables.nearest(player.x, player.z, reach);
  return near ? resolveTarget(near.prop, player.x, player.z) : null;
}

function fireRanged(target) {
  const spec = toolSpec();
  if (combat.cooldown > 0 || !projectiles) return false;
  // 앞이 비어 있어도 그대로 한 발 — 보는 방향으로 날아가 방 끝에서 멈춘다.
  const forward = !target;
  const aim = target ?? { point: forwardPoint(combat.tool === 'blaster' ? BLASTER_FORWARD : BALLOON_FORWARD, 1.0) };
  shotLog.push({
    tool: combat.tool,
    forward,
    yaw: Number(charYaw.toFixed(2)),
    to: [Number(aim.point.x.toFixed(2)), Number(aim.point.z.toFixed(2))],
    target: aim.prop?.label ?? (aim.avatarId ? 'user' : aim.npc ? 'npc' : null),
  });
  if (shotLog.length > 12) shotLog.shift();
  combat.cooldown = spec.cooldown;
  combat.swingTime = spec.swing;
  combat.swing = spec.swing;
  combat.impactDone = true;
  combat.pending = null;
  combat.poseName = combat.tool === 'blaster' ? 'shoot' : 'throw';
  capybara.swing(combat.poseName);
  if (!forward && speed < 0.4) faceTo(aim.point.x, aim.point.z);
  const from = capybara.pawWorld(combat.tool === 'balloon' ? 0 : 1, new THREE.Vector3());
  from.y = Math.max(from.y + 0.3, 0.95);
  const captured = { ...aim };
  const power = spec.damage;
  if (combat.tool === 'blaster') {
    sfx.blaster?.();
    projectiles.fireCapsule({
      from,
      to: aim.point.clone(),
      onHit: () => {
        hitPlayersAround(captured.point, 1.9, power, 'blaster');
        strikeTarget(targetAtPoint(captured.point) ?? captured, power, 'blaster');
      },
    });
  } else {
    sfx.throwBalloon?.();
    capybara.setBalloonHeld(false);
    setTimeout(() => capybara.setBalloonHeld(true), 700);
    projectiles.throwBalloon({
      from,
      to: aim.point.clone(),
      onHit: point => {
        projectiles.splash(point, captured.normal?.clone() ?? new THREE.Vector3(0, 1, 0), 1);
        hitPlayersAround(point, 2.0, power, 'balloon');
        strikeTarget(targetAtPoint(point) ?? captured, power, 'balloon');
      },
    });
  }
  refreshSmashHud(true);
  return true;
}

function strikeTarget(target, power = 1, tool = combat.tool) {
  if (!target?.prop || !room?.breakables) return null;
  if (target.prop.broken()) return null;
  const spec = toolSpec();
  const point = target.point ?? target.prop.strikePoint(player.x, player.z);
  const normal = target.normal ?? new THREE.Vector3(0, 1, 0);
  combat.lastAim = target;
  const result = room.breakables.strike(target.prop, point, normal, target.mesh, power, tool);
  const kind = typeof result === 'string' ? result : result?.kind;
  const heavy = kind === 'detach' || kind === 'break' || kind === 'collapse' || (tool === 'hammer' && power > 1.9);
  if (heavy && shakeEnabled) {
    shake = Math.max(shake, kind === 'collapse' ? 0.72 : kind === 'detach' ? 0.32 : 0.22);
    if (kind === 'collapse' || kind === 'detach') {
      try { navigator.vibrate?.(kind === 'collapse' ? [24, 50, 32] : 22); } catch {}
    }
  }
  refreshSmashHud(true);
  if (kind === 'break' && !target.prop.wreck) {
    const stats = room.breakables.stats();
    document.dispatchEvent(new CustomEvent('afterbell:toast', {
      detail: {
        message: stats.complete
          ? '💥 ' + stats.total + '개 전부 부쉈어요! 🔄 다시 채우기로 새로 채울 수 있어요'
          : '💥 ' + target.prop.label + ' 파괴! (' + stats.broken + '/' + stats.total + ')',
        kind: 'break',
      },
    }));
  }
  return result;
}

function applyImpact() {
  const spec = toolSpec();
  const pending = combat.pending;
  // 기를 모아 떼면 붙잡혀 있던 충격점까지 휩쓰는 광역 한 방.
  if (pending?.charged) {
    const point = pending.point ?? swingPoint(1.35);
    if (pending.prop && !pending.prop.broken()) strikeTarget(pending, pending.chargedPower, combat.tool);
    chargedBlast(combat.tool, point, pending.chargedPower, pending.prop ? pending : null);
    combat.pending = null;
    return;
  }
  const power = spec.damage * (pending?.charge ?? 1);
  const point = pending?.point ?? swingPoint(1.25);
  // 주먹·망치도 사람에게 맞는다(난투).
  hitPlayersAround(point, 1.45, power, combat.tool);
  if (pending?.prop && !pending.prop.broken()) {
    // 한 번 휘두르면 한 물건만 맞는다 — 여러 개가 한꺼번에 부서지지 않게.
    strikeTarget(pending, power, combat.tool);
    combat.pending = null;
    return;
  }
  if (pending?.avatarId || pending?.npc) {
    combat.pending = null;
    return;
  }
  // 허공 스윙 — 앞에 아무것도 없으면 뒤에 남은 물건을 찾아가지 않고 그냥 휘두른다.
  combat.pending = null;
  swingMiss(point);
}

// 빈 허공 스윙 — 먼지 한 줌과 바람 소리만 남기고 물건은 건드리지 않는다.
function swingMiss(point, spec = toolSpec()) {
  whiffCount += 1;
  const color = spec.charged?.color ?? [0.86, 0.84, 0.78];
  room?.breakables?.blast(new THREE.Vector3(point.x, 0.06, point.z), {
    power: 0.35, color, rings: 1, scale: 0.4, chips: 0, sparks: 0, flash: 0.2, shake: 0.03,
  });
  if (combat.tool === 'fist') sfx.whoosh?.();
}

function updateAttack(dt) {
  if (combat.cooldown > 0) combat.cooldown = Math.max(0, combat.cooldown - dt);
  // 탭한 사람에게 쏘려고 기다리고 있던 한 발
  if (queuedShot) {
    if (performance.now() > queuedShot.until) queuedShot = null;
    else if (combat.cooldown <= 0 && combat.on) {
      const shot = queuedShot;
      queuedShot = null;
      fireRanged({ point: shot.point, npc: shot.npc });
    }
  }
  if (combat.charging) {
    combat.charge = Math.min(1, combat.charge + dt / CHARGE_TIME);
    capybara.setChargePower(combat.charge, combat.tool);
    if (combat.charge >= 1 && !combat.chargeCued) {
      combat.chargeCued = true;
      sfx.chargeFull?.();
      try { navigator.vibrate?.(34); } catch { /* noop */ }
    }
    updateChargeUi();
  }
  // 예약해 둔 연타(주먹 3연타) — 화면 시계 기준으로 맞아 들어간다.
  for (let i = chargeStrikes.length - 1; i >= 0; i -= 1) {
    const item = chargeStrikes[i];
    item.t -= dt;
    if (item.t > 0) continue;
    chargeStrikes.splice(i, 1);
    if (!item.target?.prop || item.target.prop.broken()) continue;
    const point = item.target.prop.strikePoint(player.x, player.z);
    strikeTarget(item.target, item.power, item.tool);
    room?.breakables?.blast(new THREE.Vector3(point.x, 0.06, point.z), {
      power: 1.5, color: TOOLS[item.tool].charged.color, rings: 2, scale: 0.85,
      chips: 8, sparks: 18, flash: 0.6, shake: 0.22,
    });
    shake = Math.max(shake, 0.5);
  }
  if (combat.swing > 0) {
    const elapsed = combat.swingTime - combat.swing;
    combat.swing = Math.max(0, combat.swing - dt);
    if (!combat.impactDone && elapsed >= combat.impactAt) {
      combat.impactDone = true;
      applyImpact();
    }
    return;
  }
  if (combat.charged) {
    combat.charged = false;
    combat.charge = 0;
    capybara.setChargePower(0, combat.tool);
    updateChargeUi();
  }
  if (!combat.on || !room?.breakables) return;
  if (activeAction) return; // 커피 마시기 같은 몸짓을 하는 동안에는 자동 휘두르기를 멈춘다
  if (combat.charging) return; // 힘을 모으는 동안에는 자동으로 휘두르지 않는다
  const spec = toolSpec();
  if (!spec.auto || combat.cooldown > 0) return;
  if (queuedAim) {
    if (queuedAim.prop.broken()) {
      queuedAim = null;
    } else if (queuedAim.prop.distanceTo(player.x, player.z) <= spec.reach + 0.2) {
      beginAttack(queuedAim);
      queuedAim = null;
      return;
    }
  }
  // 탭한 상대 앞에 닿으면 그 사람을 때린다.
  if (queuedAvatar) {
    const distance = Math.hypot(queuedAvatar.point.x - player.x, queuedAvatar.point.z - player.z);
    if (distance <= spec.reach + 0.5) {
      beginAttack({ point: queuedAvatar.point.clone(), avatarId: queuedAvatar.id });
      queuedAvatar = null;
      return;
    }
    if (distance > 9) queuedAvatar = null;
  }
  // 탭한 여의도 존버맨 앞에 닿으면 그를 때린다.
  if (queuedNpc) {
    if (!npc || space !== 'break' || !npc.root.visible) {
      queuedNpc = null;
    } else {
      const distance = Math.hypot(queuedNpc.point.x - player.x, queuedNpc.point.z - player.z);
      if (distance <= spec.reach + 0.7) {
        beginAttack({ point: queuedNpc.point.clone(), npc: true });
        queuedNpc = null;
        return;
      }
      if (distance > 10) queuedNpc = null;
    }
  }
  const near = room.breakables.nearest(player.x, player.z, spec.reach);
  if (near) beginAttack(resolveTarget(near.prop, player.x, player.z));
}

function updateChargeUi() {
  if (appEl) {
    appEl.dataset.charging = combat.charging ? 'on' : 'off';
    appEl.dataset.tool = combat.on ? combat.tool : 'none';
  }
  if (chargeFill) chargeFill.style.width = Math.round(combat.charge * 100) + '%';
  // 게이지는 '지금 모으고 있는 동안'만 보여 준다(떼고 나면 다시 빈 원).
  const p = combat.charging ? combat.charge : 0;
  if (chargeArc) chargeArc.style.strokeDashoffset = String(CHARGE_RING * (1 - p));
  if (chargeBtn) {
    chargeBtn.classList.toggle('full', combat.charging && p >= 0.999);
    chargeBtn.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  }
  if (chargeCaption) {
    chargeCaption.textContent = !combat.charging ? '꾹'
      : p >= 0.999 ? '놓아라!' : Math.max(0, Math.round(p * 100)) + '%';
  }
  if (chargeIcon) chargeIcon.textContent = TOOLS[combat.tool]?.icon ?? '🔨';
}

// 도구를 들었을 때만 오른쪽 기 모으기 버튼을 띄우고, 도구별 색·이름을 입힌다.
function syncChargePad() {
  if (!chargePad) return;
  const show = Boolean(renderer) && combat.on && space === 'break';
  chargePad.hidden = !show;
  if (!show) {
    if (combat.charging) cancelCharge();
    return;
  }
  const spec = TOOLS[combat.tool];
  if (chargeIcon) chargeIcon.textContent = spec.icon;
  if (chargeBtn) {
    chargeBtn.disabled = false;
    chargeBtn.setAttribute('aria-label', spec.label + ' 기 모으기 — 꾹 눌러 모으고 떼면 ' + spec.charged.name);
    chargeBtn.dataset.tool = combat.tool;
  }
  if (chargeCaption && !combat.charging && combat.charge < 0.02) chargeCaption.textContent = '꾹';
}

export function setTool(name) {
  if (!Object.hasOwn(TOOLS, name)) return combat.tool;
  queuedAim = null;
  queuedNpc = null;
  combat.tool = name;
  combat.swing = 0;
  combat.cooldown = 0;
  combat.pending = null;
  combat.charging = false;
  combat.charged = false;
  combat.charge = 0;
  combat.chargeSource = null;
  chargeStrikes.length = 0;
  capybara.setChargePower(0, name);
  if (space === 'break' && !combat.on) setToolMode(true);
  capybara.setGear(combat.on ? name : 'none');
  if (name === 'balloon') capybara.setBalloonHeld(true);
  updateChargeUi();
  syncChargePad();
  refreshSmashHud(true);
  document.dispatchEvent(new CustomEvent('afterbell:tool', {
    detail: { tool: name, on: combat.on, label: TOOLS[name].label, hint: TOOLS[name].hint },
  }));
  return combat.tool;
}

export function setToolMode(on) {
  const next = Boolean(on) && space === 'break' && Boolean(renderer);
  if (combat.on === next) return combat.on;
  combat.on = next;
  queuedAim = null;
  combat.swing = 0;
  combat.cooldown = 0;
  combat.pending = null;
  combat.charging = false;
  combat.charged = false;
  combat.charge = 0;
  combat.chargeSource = null;
  chargeStrikes.length = 0;
  capybara.setChargePower(0, combat.tool);
  capybara.setGear(next ? combat.tool : 'none');
  if (!next) capybara.setPose('idle');
  if (smashHud) smashHud.hidden = !next;
  if (appEl) appEl.dataset.mode = next ? 'hammer' : 'room';
  updateChargeUi();
  syncChargePad();
  refreshSmashHud(true);
  document.dispatchEvent(new CustomEvent('afterbell:hammer', {
    detail: {
      on: next,
      tool: combat.tool,
      label: TOOLS[combat.tool].label,
      message: next
        ? TOOLS[combat.tool].icon + ' ' + TOOLS[combat.tool].label + josa(TOOLS[combat.tool].label, ['을', '를']) + ' 들었어요. ' + TOOLS[combat.tool].hint
        : '도구를 내려놓았어요.',
    },
  }));
  return combat.on;
}

export function setHammer(on) {
  return setToolMode(on);
}

export function toggleHammer() {
  setToolMode(!combat.on);
  return combat.on;
}

export function isHammer() {
  return combat.on;
}

export function getTool() {
  return combat.tool;
}

export function setShakeEnabled(on) {
  shakeEnabled = Boolean(on);
  if (!shakeEnabled) shake = 0;
  return shakeEnabled;
}

export function shakeOn() {
  return shakeEnabled;
}

export function refillSmash() {
  if (!room?.breakables) return false;
  projectiles?.clear();
  room.breakables.reset();
  refreshSmashHud(true);
  document.dispatchEvent(new CustomEvent('afterbell:toast', {
    detail: { message: '🔄 부서진 물건과 폐차를 새로 채웠어요.', kind: 'refill' },
  }));
  return true;
}

export function swingHammer() {
  if (!combat.on || !room?.breakables) return;
  beginAttack(nearestMeleeTarget(toolSpec().reach + 0.4));
}

function refreshSmashHud(force = false) {
  if (!room?.breakables) {
    if (smashFill) smashFill.style.width = '0%';
    if (smashPercent) smashPercent.textContent = '0%';
    if (smashState) smashState.textContent = '';
    return;
  }
  const stats = room.breakables.stats();
  if (smashFill) smashFill.style.width = stats.percent + '%';
  if (smashPercent) smashPercent.textContent = stats.percent + '%';
  if (smashState) {
    smashState.textContent = stats.complete ? '전부 부숨 · 다시 채우기' : stats.broken + '/' + stats.total + ' 파괴';
  }
  const wreckProp = room.breakables.props
    .filter(prop => prop.wreck)
    .sort((a, b) => a.distanceTo(player.x, player.z) - b.distanceTo(player.x, player.z))[0];
  if (smashTitle) {
    smashTitle.textContent = wreckProp
      ? wreckProp.wreck.label + ' ' + wreckProp.wreck.stage() + '단계 · ' + wreckProp.wreck.stageLabel()
      : BREAK_THEMES[market].props;
  }
  const tag = document.querySelector('#smash-hud .smash-tag');
  if (tag) tag.textContent = TOOLS[combat.tool].icon + ' ' + TOOLS[combat.tool].label + ' 모드';
  smashHud?.classList.toggle('complete', stats.complete);
  document.dispatchEvent(new CustomEvent('afterbell:progress', { detail: stats }));
}

/* ------------------------------ 행동 · 이동 ------------------------------ */

/* --- 열 식히기 : 팬을 들고 미친 듯이 흔들며 냉기를 폭발시킨다 --- */

const CHILL_EMOTES = [
  { at: 0.26, text: '후우—!! ❄️' },
  { at: 0.96, text: '냉각 완료! 🧊' },
  { at: 1.94, text: '멘탈 복구 중 💨' },
];
const CHILL_BURSTS = [0.3, 0.98, 1.98];

function chillPoint() {
  return new THREE.Vector3(player.x, 1.02, player.z);
}

function emote(text, ms = 1100) {
  live?.bubbles.show('me:cool', {
    name: '',
    text,
    getPos: () => ({ x: player.x, y: 2.32, z: player.z }),
    seconds: ms,
    tone: 'cool',
  });
}

function startChill() {
  chill.t = 0;
  chill.step = 0;
  chill.nextSpray = 0.18;
  chill.bursts = 0;
  chillFx?.clear();
  sfx.coolBlast?.();
  shake = Math.max(shake, 0.26);
  if (shakeEnabled && !reducedMotion) {
    try { navigator.vibrate?.([12, 26, 12, 30, 20, 26, 34]); } catch { /* noop */ }
  }
  if (!reducedMotion) {
    // 서리·플래시는 연출이 끝날 때(2.4초) 같이 걷는다 — 기기 프레임이 느려도 어긋나지 않게.
    appEl.classList.remove('cold-flash');
    void appEl.offsetWidth;
    appEl.classList.add('cold-flash');
  }
  emote('후우—!! ❄️', 1300);
}

function updateChill(dt) {
  if (chill.t < 0) return;
  chill.t += dt;
  const t = chill.t;
  // 팬 날개 앞에서 계속 뿜어지는 눈보라
  if (chillFx && t > 0.2 && t < 2.05 && t >= chill.nextSpray) {
    chill.nextSpray = t + 0.055;
    const from = new THREE.Vector3();
    capybara.parts.fanRotor.getWorldPosition(from);
    const dir = new THREE.Vector3(Math.sin(charYaw), 0, Math.cos(charYaw));
    chillFx.spray(from, dir, { count: 2, power: 1.2 });
  }
  // 세 번 크게 터진다 — 결정 파편 + 바람 링 + 바닥 서리
  while (chill.bursts < CHILL_BURSTS.length && t >= CHILL_BURSTS[chill.bursts]) {
    const power = 0.85 + chill.bursts * 0.24;
    chillFx?.burst(chillPoint(), { count: 22 + chill.bursts * 7, power, up: 2.9 });
    chillFx?.shockwave(new THREE.Vector3(player.x, 0.1, player.z), { rings: 3, power, facing: camera.position });
    shake = Math.max(shake, 0.18 + power * 0.12);
    chill.bursts += 1;
  }
  while (chill.step < CHILL_EMOTES.length && t >= CHILL_EMOTES[chill.step].at) {
    emote(CHILL_EMOTES[chill.step].text, 1150);
    chill.step += 1;
  }
  if (t >= 2.4) appEl.classList.remove('cold-flash');
  if (t >= 2.95) chill.t = -1;
}

// 제자리 점프 두 번 — 뿌리를 박차고 떠오른다.
function chillLift() {
  if (chill.t < 0) return 0;
  const hump = (start, dur, height) => {
    const k = (chill.t - start) / dur;
    return k > 0 && k < 1 ? Math.sin(Math.PI * k) * height : 0;
  };
  return hump(0.48, 0.36, 0.19) + hump(1.04, 0.4, 0.27);
}

// 몸짓(커피 마시기·커피 건네기·열 식히기)은 한 곳에서만 바뀐다 — 바뀔 때마다 버튼 하이라이트에 알린다.
function setActiveAction(next) {
  const before = activeAction?.type ?? null;
  activeAction = next;
  const after = next?.type ?? null;
  if (before !== after) document.dispatchEvent(new CustomEvent('afterbell:action', { detail: { type: after } }));
}

export function playAction(type) {
  if (!actions[type]) return;
  setActiveAction({ type, started: clock * 1000 });
  target.x = player.x;
  target.z = player.z;
  if (type === 'cool') startChill();
}

export function resetWalker(nextMarket) {
  market = Object.hasOwn(BREAK_THEMES, nextMarket) ? nextMarket : 'IREN';
  if (combat.on) setToolMode(false);
  enterSpace('break', false);
}

export function setMarket(nextMarket) {
  // 테마는 부수는 방의 것 — 테마를 고르면 부수는 방으로 돌아온다.
  if (!Object.hasOwn(BREAK_THEMES, nextMarket) || nextMarket === market) {
    if (nextMarket === market && space !== 'break') enterSpace('break');
    return;
  }
  market = nextMarket;
  if (combat.on) setToolMode(false);
  enterSpace('break', false);
}

export function enterRest() {
  if (combat.on) setToolMode(false);
  enterSpace('rest');
}

export function enterBreak() {
  enterSpace('break');
}

export function getSpace() {
  return space;
}

/* -------------------------------- 시뮬레이션 -------------------------------- */

// 기를 모으는 동안의 몸짓 — 도구마다 다르다.
function chargePose() {
  if (combat.tool === 'fist') return 'coilFist';
  if (combat.tool === 'blaster') return 'aimBlaster';
  if (combat.tool === 'balloon') return 'hoistBalloon';
  return 'windup';
}

function simulate(dt) {
  if (!clockFrozen) clock += dt;
  if (doorLock > 0) doorLock = Math.max(0, doorLock - dt);

  // 맞고 나서 잠깐 밀려나는 힘 — 벽·물건에 막히면 그 자리에 멈춘다.
  if (impact.stun > 0) impact.stun = Math.max(0, impact.stun - dt);
  if (impact.x || impact.z) {
    moveStep(impact.x * dt, impact.z * dt);
    const decay = Math.exp(-6.4 * dt);
    impact.x *= decay;
    impact.z *= decay;
    if (Math.abs(impact.x) < 0.06) impact.x = 0;
    if (Math.abs(impact.z) < 0.06) impact.z = 0;
  }

  const stunned = impact.stun > 0;
  const stickHeld = joystick.mag > 0.12 && !stunned;
  if (stunned) {
    // 경직 중에는 조이스틱 입력을 받지 않는다(0.3~0.6초 뒤 바로 풀린다).
    target.x = player.x;
    target.z = player.z;
    speed = damp(speed, 0, 14, dt);
  } else if (stickHeld) {
    stickStep(dt);
  } else {
    const dx = target.x - player.x;
    const dz = target.z - player.z;
    const distance = Math.hypot(dx, dz);
    const walkSpeed = combat.on ? 2.7 : 3.3;
    if (distance > 0.02) {
      const step = Math.min(distance, walkSpeed * dt);
      moveStep((dx / distance) * step, (dz / distance) * step);
      speed = damp(speed, walkSpeed, 10, dt);
      charYaw = dampAngle(charYaw, Math.atan2(dx, dz), 12, dt);
    } else {
      speed = damp(speed, 0, 12, dt);
      if (speed < 0.05) speed = 0;
    }
  }

  if (activeAction && (stickHeld || Math.hypot(target.x - player.x, target.z - player.z) > 0.06)) {
    // 걷기 시작하면 하던 몸짓은 바로 끝난다(컵을 입에 댄 채 걷지 않도록).
    if (activeAction.type === 'cool') { chill.t = -1; appEl.classList.remove('cold-flash'); }   // 열 식히기 냉기도 함께 멎는다
    setActiveAction(undefined);
  }

  if (activeAction) {
    const action = actions[activeAction.type];
    if (clock * 1000 - activeAction.started >= action.duration) setActiveAction(undefined);
  }

  updateAttack(dt);
  projectiles?.update(dt);
  updateChill(dt);
  chillFx?.update(dt);

  // 문 앞에 닿으면 공간 전환
  if (room?.doors && doorLock <= 0) {
    for (const door of room.doors) {
      if (Math.hypot(player.x - door.x, player.z - door.z) < 1.25) {
        enterSpace(door.space);
        break;
      }
    }
  }

  if (room) {
    player.x = clamp(player.x, room.bounds.minX + 0.3, room.bounds.maxX - 0.3);
    player.z = clamp(player.z, room.bounds.minZ + 0.3, room.bounds.maxZ - 0.3);
    room.update(dt);
    if (room.breakables) shake = Math.max(shake, room.breakables.shake() * 0.5);
  }

  // 다른 사람·난투·말풍선·장투 NPC
  live?.update(dt);
  if (npc && npc.root.visible) {
    const info = npc.update(dt, { playerX: player.x, playerZ: player.z });
    if (npcTalk) {
      const show = info.distance < 5.2;
      if (npcTalk.hidden === show) npcTalk.hidden = !show;
    }
  } else if (npcTalk && !npcTalk.hidden) {
    npcTalk.hidden = true;
  }

  // 캐릭터 자세 — 커피를 마시는 동안에는 얼굴이 보이도록 카메라가 정면 대각선으로 돈다.
  if (slamHop.t >= 0) {
    slamHop.t += dt;
    if (slamHop.t >= slamHop.duration) slamHop.t = -1;
  }
  const hopOffset = (slamHop.t >= 0 ? Math.sin(Math.PI * (slamHop.t / slamHop.duration)) * slamHop.height : 0)
    + chillLift();
  capybara.root.position.set(player.x, hopOffset, player.z);
  capybara.root.rotation.y = charYaw;
  let pose = 'idle';
  if (activeAction) pose = actions[activeAction.type].pose;
  else if (combat.on && combat.swing > 0) pose = combat.poseName;
  else if (combat.on && combat.charging) pose = chargePose();
  else if (speed > 0.35) pose = 'walk';
  const actionTime = activeAction ? (clock * 1000 - activeAction.started) / 1000 : 0;
  capybara.update(dt, clock, { pose, speed, actionTime });

  updateDrinkCamera(dt, pose === 'drink' ? 'drink' : pose === 'chill' ? 'chill' : null);

  lamp.position.set(player.x, 2.2, player.z);
}

/* -------------------------------- 렌더 루프 -------------------------------- */

let previous = 0;
let frameCount = 0;
let clockFrozen = false;
let framesPaused = false;

function frame(nowMs) {
  frameCount += 1;
  const now = nowMs / 1000;
  const dt = previous ? Math.min(0.05, now - previous) : 0.016;
  previous = now;
  if (!renderer) return;

  if (!framesPaused) simulate(dt);

  // 카메라 — 커피를 마시는 동안에는 정면 대각선으로 가까이
  const camBlend = drinkCam.blend;
  const camPreset = drinkCam.preset ?? DRINK_CAM;
  const lookHeight = 1.0 + (camPreset.lookY - 1.0) * camBlend;
  const camYaw = view.yaw + drinkCam.yaw * camBlend;
  const camPitch = view.pitch + (camPreset.pitch - view.pitch) * camBlend;
  const camDistance = view.distance + (camPreset.distance - view.distance) * camBlend;
  const solved = solveCamera(camYaw, camPitch, camDistance, lookHeight);
  const solvedDistance = solved.point.distanceTo(cameraLook);
  const scale = solvedDistance > 0.001 ? clamp(solved.clear / solvedDistance, 0.05, 1) : 1;
  desired.copy(cameraLook).lerp(solved.point, scale);
  const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 11);
  camPosition.lerp(desired, ease);
  // 보간 중 벽·물건을 뚫고 지나가지 않게 확인하고, 막히면 트인 자리로 바로 붙인다.
  if (cameraCollide(cameraLook, camPosition) < 0.999) camPosition.copy(desired);
  camera.position.copy(camPosition);
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 1.6);
    camera.position.x += (Math.random() - 0.5) * shake * 0.14;
    camera.position.y += (Math.random() - 0.5) * shake * 0.14;
  }
  camera.lookAt(cameraLook);
  updateOccluders(dt);
  capybara.root.visible = camPosition.distanceTo(cameraLook) > 0.95;

  renderer.render(scene, camera);
  if (!scene.userData.ready) {
    scene.userData.ready = true;
    document.querySelector('#scene-loading')?.classList.add('ready');
  }
  requestAnimationFrame(frame);
}

/* -------------------------------- 크기 조절 -------------------------------- */

function resize() {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  camera.fov = fovFor(width / height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer?.setSize(width, height, false);
  if (room) snapCamera();
}

new ResizeObserver(resize).observe(canvas);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) previous = 0;
});

resize();
enterSpace('break', false);
if (renderer) requestAnimationFrame(frame);
else document.querySelector('#scene-loading')?.classList.remove('ready');

/* ------------------------------ 검증용 핸들 ------------------------------ */

window.__afterbellDebug = {
  THREE,
  player,
  target,
  view,
  getRoom: () => room,
  getSpace: () => space,
  getMarket: () => market,
  frames: () => frameCount,
  hammerOn: () => combat.on,
  setHammer,
  setTool,
  v: '20261203e',
  getTool: () => combat.tool,
  setToolMode,
  setPlayer: (x, z) => {
    player.x = x;
    player.z = z;
    target.x = x;
    target.z = z;
  },
  walkTo: (x, z) => {
    target.x = x;
    target.z = z;
  },
  props: () => (room?.breakables ? room.breakables.props.map(prop => {
    const projected = prop.center.clone().project(camera);
    return {
      label: prop.label,
      type: prop.type,
      hits: prop.hits(),
      stage: prop.stage?.() ?? null,
      threshold: prop.threshold,
      broken: prop.broken(),
      distance: Number(prop.distanceTo(player.x, player.z).toFixed(2)),
      x: Math.round((projected.x * 0.5 + 0.5) * innerWidth),
      y: Math.round((-projected.y * 0.5 + 0.5) * innerHeight),
    };
  }) : []),
  stats: () => room?.breakables?.stats(),
  // 물건별 실제 크기·자리 — 통로와 겹침 검증에 쓴다.
  propBoxes: () => (room?.breakables?.props ?? []).map(prop => ({
    label: prop.label,
    type: prop.type,
    x: Number(prop.center.x.toFixed(2)),
    z: Number(prop.center.z.toFixed(2)),
    sx: Number(prop.size.x.toFixed(2)),
    sy: Number(prop.size.y.toFixed(2)),
    sz: Number(prop.size.z.toFixed(2)),
    hits: prop.hits?.() ?? 0,
    stage: prop.stage?.() ?? null,
    broken: prop.broken(),
    distance: Number(prop.distanceTo(player.x, player.z).toFixed(2)),
    wreck: Boolean(prop.wreck),
  })),
  strikeNearest: () => {
    const spec = toolSpec();
    const near = room?.breakables?.nearest(player.x, player.z, Math.min(spec.reach + 0.5, 30));
    if (near) {
      beginAttack(resolveTarget(near.prop, player.x, player.z));
      return near.prop.label;
    }
    return null;
  },
  tool: () => combat.tool,
  pickAt: (x, y) => {
    camera.updateMatrixWorld(true);
    const raycaster = raycasterFrom({ clientX: x, clientY: y });
    const hit = room?.breakables?.pick(raycaster);
    if (!hit) return null;
    const part = hit.prop.wreck ? hit.prop.wreck.meshToPart.get(hit.mesh) : null;
    return { label: hit.prop.label, part: part?.id ?? null, point: hit.point.toArray().map(v => +v.toFixed(2)) };
  },
  tapAt: (x, y) => {
    tapWorld({ clientX: x, clientY: y });
    return { on: combat.on, tool: combat.tool, swing: combat.swing, pending: combat.pending?.prop?.label ?? null };
  },
  toolOn: () => combat.on,
  charge: () => combat.charge,
  charging: () => combat.charging,
  // 검증용 — 전용 버튼 누르기/떼기와 같은 경로를 그대로 부른다.
  chargeStart: tool => {
    if (tool) setTool(tool);
    return startCharge('debug');
  },
  chargeRelease: () => releaseCharge(),
  setCharge: value => {
    combat.charging = true;
    combat.charge = clamp(value, 0, 1);
    capybara.setChargePower(combat.charge, combat.tool);
    updateChargeUi();
    return combat.charge;
  },
  chargeState: () => ({
    tool: combat.tool, charging: combat.charging, charge: Number(combat.charge.toFixed(3)),
    charged: combat.charged, swing: Number(combat.swing.toFixed(3)), pose: capybara.getPose().name,
    chargePower: Number(capybara.getChargePower().toFixed(3)),
    sledge: Boolean(capybara.sledgeVisible?.()),
    sledgeScale: Number((capybara.sledgeScale?.() ?? 0).toFixed(2)),
    aura: Boolean(capybara.auraVisible?.()),
    strikes: chargeStrikes.length,
  }),
  setView: ({ yaw, pitch, distance }) => {
    if (typeof yaw === 'number') view.yaw = yaw;
    if (typeof pitch === 'number') view.pitch = pitch;
    if (typeof distance === 'number') view.distance = distance;
    snapCamera();
  },
  // 검증용 — 느린 소프트웨어 렌더에서도 카메라를 즉시 안정된 자리에 앉힌다.
  camProbes: () => {
    cameraLook.set(player.x, 1.0, player.z);
    return CAM_CANDIDATES.map(([dy, dp]) => {
      const probe = probeCamera(view.yaw, view.pitch, view.distance, 1.0, dy, dp);
      return { dy, dp, clear: Number(probe.clear.toFixed(2)), score: Number(probe.score.toFixed(2)), point: probe.point.toArray().map(v => Number(v.toFixed(2))) };
    });
  },
  settleCamera: () => {
    camOffset = { yaw: 0, pitch: 0 };
    const solved = solveCamera(view.yaw, view.pitch, view.distance, 1.0);
    const d = solved.point.distanceTo(cameraLook);
    const scale = d > 0.001 ? clamp(solved.clear / d, 0.05, 1) : 1;
    camPosition.copy(cameraLook).lerp(solved.point, scale);
    camera.position.copy(camPosition);
    camera.lookAt(cameraLook);
    updateOccluders(0.6);
    return { distance: camPosition.distanceTo(cameraLook), ghosted: (room?.breakables?.props ?? []).filter(prop => (prop.ghost ?? 0) > 0.05).map(prop => prop.label) };
  },
  renderInfo: () => ({ calls: renderer?.info.render.calls ?? 0, triangles: renderer?.info.render.triangles ?? 0 }),
  nearestWreck: () => {
    const list = (room?.breakables?.props ?? []).filter(prop => prop.wreck);
    if (!list.length) return null;
    return list.sort((a, b) => a.distanceTo(player.x, player.z) - b.distanceTo(player.x, player.z))[0];
  },
  wreck: () => window.__afterbellDebug.nearestWreck()?.wreck ?? null,
  wreckInfo: () => window.__afterbellDebug.nearestWreck()?.wreck.info() ?? null,
  wreckOf: () => (room?.breakables ? room.breakables.props.filter(prop => prop.wreck).map(prop => prop.wreck.info()) : []),
  // 부위 하나를 지정해 정확히 때린다 — 검증에서 순서를 바꿔 가며 쓴다.
  hitProp: (index, power = 1.35, tool = 'hammer') => {
    const prop = room?.breakables?.props[index];
    if (!prop) return null;
    const point = prop.strikePoint(player.x, player.z);
    const normal = new THREE.Vector3(player.x - prop.center.x, 0.35, player.z - prop.center.z).normalize();
    return room.breakables.strike(prop, point, normal, prop.hitMeshes[0], power, tool);
  },
  propIndex: label => (room?.breakables?.props ?? []).findIndex(prop => prop.label === label),
  blocked: (x, z) => blocked(x, z),
  blockers: (x, z) => colliders().filter(c => x > c.minX - 0.34 && x < c.maxX + 0.34 && z > c.minZ - 0.34 && z < c.maxZ + 0.34).map(c => c.breakable?.label ?? 'wall'),
  cameraDistance: () => camPosition.distanceTo(cameraLook),
  ghosted: () => (room?.breakables?.props ?? []).filter(prop => (prop.ghost ?? 0) > 0.05).map(prop => prop.label),
  characterScreen: () => {
    const world = new THREE.Vector3(player.x, 0.7, player.z);
    camera.updateMatrixWorld(true);
    const projected = world.clone().project(camera);
    return {
      x: Math.round((projected.x * 0.5 + 0.5) * innerWidth),
      y: Math.round((-projected.y * 0.5 + 0.5) * innerHeight),
      visible: projected.z < 1 && Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1,
      distance: Number(camPosition.distanceTo(cameraLook).toFixed(2)),
    };
  },
  hitPart: (id, power = 1.35, tool = 'hammer') => {
    const prop = window.__afterbellDebug.nearestWreck();
    if (!prop) return null;
    const part = prop.wreck.parts.find(item => item.id === id);
    if (!part) return null;
    const point = prop.wreck.partScreen(id);
    const normal = new THREE.Vector3(player.x - point.x, 0.2, player.z - point.z).normalize();
    const result = room.breakables.strike(prop, point, normal, part.meshes[0], power, tool);
    refreshSmashHud(true);
    document.dispatchEvent(new CustomEvent('afterbell:progress', { detail: room.breakables.stats() }));
    return result;
  },
  partScreen: id => {
    const prop = window.__afterbellDebug.nearestWreck();
    if (!prop) return null;
    const world = prop.wreck.partScreen(id);
    if (!world) return null;
    camera.updateMatrixWorld(true);
    const projected = world.clone().project(camera);
    return {
      x: Math.round((projected.x * 0.5 + 0.5) * innerWidth),
      y: Math.round((-projected.y * 0.5 + 0.5) * innerHeight),
      visible: projected.z < 1 && Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1,
    };
  },
  carStage: () => {
    const prop = window.__afterbellDebug.nearestWreck();
    return prop ? { stage: prop.wreck.stage(), label: prop.wreck.stageLabel(), damage: Number(prop.wreck.damage().toFixed(3)) } : null;
  },
  // 느린 소프트웨어 렌더링에서도 걷기·타격 연출을 앞당겨 확인한다.
  step: seconds => {
    const step = 1 / 30;
    for (let t = 0; t < seconds; t += step) simulate(step);
  },
  camera: () => camera.position.toArray(),
  cameraObject: () => camera,
  sceneObject: () => scene,
  drink: () => playAction('drink'),
  cool: () => playAction('cool'),
  chillState: () => ({
    t: Number(chill.t.toFixed(2)),
    lift: Number(chillLift().toFixed(2)),
    pose: capybara.getPose().name,
    fan: capybara.parts.chillFan.visible,
    rotor: Number(capybara.parts.fanRotor.rotation.z.toFixed(2)),
    flash: appEl.classList.contains('cold-flash'),
    ...(chillFx?.counts() ?? { shards: 0, puffs: 0, rings: 0, frost: 0 }),
  }),
  fireAtNpc: () => {
    const pos = npc?.position();
    if (!pos) return false;
    return fireRanged({ point: new THREE.Vector3(pos.x, 1.0, pos.z), npc: true });
  },
  npcScreen: () => {
    if (!npc || !npc.root.visible) return null;
    const pos = npc.position();
    const v = new THREE.Vector3(pos.x, 1.05, pos.z).project(camera);
    return {
      x: Math.round((v.x * 0.5 + 0.5) * innerWidth),
      y: Math.round((-v.y * 0.5 + 0.5) * innerHeight),
      visible: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1,
      said: npc.state?.said ?? 0,
      hits: npc.state?.hits ?? 0,
      hop: npc.state?.hop ?? -1,
      lastSay: npc.state?.lastSay ?? -1,
    };
  },
  npcAim: () => (npcTarget() ? { point: npcTarget().point.toArray(), npc: true } : null),
  npcWalk: () => { walkToNpc(); return queuedNpc !== null; },
  actionTime: () => (activeAction ? (clock * 1000 - activeAction.started) / 1000 : 0),
  character: () => capybara,
  getPose: () => ({ ...capybara.getPose(), speed }),
  drinkCam,
  // 검증용 — 시계를 멈춰 놓고 마시는 순간을 정확히 잡는다.
  freezeClock: on => {
    clockFrozen = Boolean(on);
  },
  // 검증용 — 실제 프레임 루프의 시간 진행을 멈추고 step()으로만 웄직인다.
  pause: on => {
    framesPaused = Boolean(on);
    return framesPaused;
  },
  paused: () => framesPaused,
  setActionTime: seconds => {
    if (activeAction) activeAction.started = clock * 1000 - seconds * 1000;
  },
  /* --- 동시접속 · 난투 · NPC 검증용 --- */
  live: () => live,
  npc: () => npc,
  npcInteract: () => npc?.interact(),
  npcHit: () => npc?.hit(),
  npcSpot: () => (npc ? { ...npc.position(), visible: npc.root.visible } : null),
  npcLines: () => (npc ? npc.lines() : []),
  npcHitLines: () => (npc ? npc.hitLines() : []),
  liveState: () => ({
    count: live?.count?.() ?? 0,
    connected: live?.connected?.() ?? false,
    me: live?.myName?.() ?? '',
    id: live?.myId?.() ?? '',
    avatars: live?.avatars?.() ?? [],
    peers: (live?.peersHere?.() ?? []).map(peer => ({ name: peer.name, x: peer.x, z: peer.z, space: peer.space, tool: peer.tool })),
  }),
  takeHit: payload => applyRemoteHit(payload),
  impactState: () => ({ stun: Number(impact.stun.toFixed(2)), x: Number(impact.x.toFixed(2)), z: Number(impact.z.toFixed(2)) }),
  hitPlayers: (radius = 1.6, power = 1, tool = 'hammer') => hitPlayersAround(swingPoint(1.25), radius, power, tool),
  // 검증용 — 전방 조준·허공 발사·헛스윙 확인.
  yaw: () => Number(charYaw.toFixed(3)),
  setYaw: value => { charYaw = value; return charYaw; },
  faceNearest: () => {
    const near = room?.breakables?.nearest(player.x, player.z, 30);
    if (!near) return null;
    charYaw = Math.atan2(near.prop.center.x - player.x, near.prop.center.z - player.z);
    return { label: near.prop.label, yaw: Number(charYaw.toFixed(3)) };
  },
  forwardTarget: (range, halfAngle) => {
    const aim = forwardTarget(range, halfAngle);
    return aim ? { prop: aim.prop?.label ?? null, avatar: aim.avatarId ?? null, npc: Boolean(aim.npc), point: aim.point.toArray().map(v => Number(v.toFixed(2))) } : null;
  },
  aim: () => {
    const aim = chooseAim();
    return aim ? { prop: aim.prop?.label ?? null, avatar: aim.avatarId ?? null, npc: Boolean(aim.npc), point: aim.point.toArray().map(v => Number(v.toFixed(2))) } : null;
  },
  shotLog: () => shotLog.slice(),
  whiffs: () => whiffCount,
  refill: () => refillSmash(),
  pendingInfo: () => ({
    has: Boolean(combat.pending),
    whiff: Boolean(combat.pending?.whiff),
    prop: combat.pending?.prop?.label ?? null,
    avatar: combat.pending?.avatarId ?? null,
    npc: Boolean(combat.pending?.npc),
    point: combat.pending?.point ? combat.pending.point.toArray().map(v => Number(v.toFixed(2))) : null,
  }),
  impact: () => { capybara.swing('swing'); applyImpact(); return true; },
  projectiles: () => projectiles?.count?.() ?? 0,
  // 검증용 — 직전 조준·쿨다운·펜딩을 비운다.
  resetAim: () => {
    combat.lastAim = null;
    combat.cooldown = 0;
    combat.swing = 0;
    combat.pending = null;
    return true;
  },
  // 검증용 — 방 안 물건을 전부 부순 상태를 만든다.
  breakAll: () => {
    const b = room?.breakables;
    if (!b) return null;
    let guard = 0;
    let left = true;
    while (left && guard < 900) {
      left = false;
      for (const prop of b.props) {
        if (prop.broken()) continue;
        const meshes = prop.hitMeshes ?? [];
        const tries = Math.max(1, meshes.length);
        for (let i = 0; i < tries; i += 1) {
          guard += 1;
          if (guard > 9000) break;
          const point = prop.strikePoint(player.x, player.z);
          b.strike(prop, point, new THREE.Vector3(0, 1, 0), meshes[i % tries] ?? meshes[0], 12, 'hammer');
          if (prop.broken()) break;
        }
        if (!prop.broken()) left = true;
      }
    }
    refreshSmashHud(true);
    return {
      stats: b.stats(),
      strikes: guard,
      left: b.props.filter(prop => !prop.broken()).map(prop => prop.label + '/' + prop.type),
    };
  },
  bubbleShow: (key, name, text) => live?.bubbles.show(key, {
    name,
    text,
    getPos: () => ({ x: player.x, y: 1.95, z: player.z }),
    seconds: 5600,
  }),
  bubbleCount: () => document.querySelectorAll('#bubbles .speech.alive').length,
};
