// 아이렌 관제실 → SOXL·테슬라로 이어지는 3D 이동·상호작용 엔진.
// 화면 스와이프로 시점 회전, 바닥 탭으로 걸어 이동, 랙·벽 충돌과 카메라 가림 방지까지 담당한다.

import * as THREE from './vendor/three.module.js?v=20261130c';
import { createCapybara } from './character.js?v=20261130c';
import { buildRoom } from './rooms.js?v=20261130c';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

const canvas = document.querySelector('#room-view');
const placeLabel = document.querySelector('#place');
const doorsBar = document.querySelector('#doors');
const hint = document.querySelector('#walk-hint');
const sceneEl = document.querySelector('.scene');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a141a, 0.0105);
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 160);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
} catch (error) {
  canvas.hidden = true;
  const loading = document.querySelector('#scene-loading');
  if (loading) loading.textContent = '이 브라우저에서는 3D 장면을 열 수 없어요. 미니게임과 방 기능은 그대로 쓸 수 있습니다.';
}
if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

/* --------------------------------- 조명 --------------------------------- */

// 관제실 실내 조도 — 천장 반사광(hemi)과 바닥 반사 받침(ambient)을 함께 올려
// 랙 사이 통로가 어둠에 잠기지 않게 한다.
const hemi = new THREE.HemisphereLight(0xcfe9f7, 0x2c2720, 1.35);
scene.add(hemi);
const ambient = new THREE.AmbientLight(0x354d59, 0.75);
scene.add(ambient);
const key = new THREE.DirectionalLight(0xe4f4ff, 1.35);
key.position.set(7, 12, 4);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -13;
key.shadow.camera.right = 13;
key.shadow.camera.top = 13;
key.shadow.camera.bottom = -13;
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 45;
key.shadow.bias = -0.0009;
key.shadow.normalBias = 0.02;
scene.add(key);
const fill = new THREE.PointLight(0x9fe2ff, 58, 26, 2);
fill.position.set(0, 3.2, 9);
scene.add(fill);
const lamp = new THREE.PointLight(0xffd9ab, 4.4, 7.5, 2);
scene.add(lamp);

// 환경 반사 — 어두운 관제실에 천장 라인이 비치는 실내 큐브맵을 절차적으로 만든다
function buildEnvironment() {
  const canvasEl = document.createElement('canvas');
  canvasEl.width = 1024;
  canvasEl.height = 512;
  const ctx = canvasEl.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#254250');
  gradient.addColorStop(0.42, '#1c3340');
  gradient.addColorStop(0.55, '#142229');
  gradient.addColorStop(1, '#0a1116');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 7; i++) {
    const x = 60 + i * 145;
    const light = ctx.createLinearGradient(x, 90, x, 210);
    light.addColorStop(0, 'rgba(200,246,255,0)');
    light.addColorStop(0.45, 'rgba(214,248,255,0.95)');
    light.addColorStop(1, 'rgba(120,200,225,0)');
    ctx.fillStyle = light;
    ctx.fillRect(x, 90, 26, 140);
    ctx.fillStyle = 'rgba(150,232,255,0.3)';
    ctx.fillRect(x - 34, 116, 94, 84);
  }
  ctx.fillStyle = 'rgba(255,206,150,0.34)';
  ctx.fillRect(740, 250, 170, 80);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);  const target = pmrem.fromEquirectangular(texture);
  texture.dispose();
  pmrem.dispose();
  return target.texture;
}
scene.environment = buildEnvironment();

/* -------------------------------- 캐릭터 -------------------------------- */

const capybara = createCapybara(THREE);
capybara.root.scale.setScalar(0.94);
capybara.root.position.y = 0.02;
scene.add(capybara.root);

const badgeGroup = new THREE.Group();
badgeGroup.position.set(0.38, 1.78, 0);
capybara.root.add(badgeGroup);
const equippedBadges = new Map();

function badgeSprite(label, color, glow) {
  const canvasEl = document.createElement('canvas');
  canvasEl.width = canvasEl.height = 128;
  const ctx = canvasEl.getContext('2d');
  if (glow) {
    const halo = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    halo.addColorStop(0, color);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(64, 64, 62, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(64, 64, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d2a27';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 68);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(0.28, 0.28, 1);
  return sprite;
}

export function equipBadge(badge, color = '#ffcf86', glow = false) {
  const previous = equippedBadges.get(badge);
  if (previous) {
    badgeGroup.remove(previous);
    previous.material.map.dispose();
    previous.material.dispose();
  }
  const sprite = badgeSprite(badge === 'wafer' ? '✓' : 'ϟ', color, glow);
  equippedBadges.set(badge, sprite);
  badgeGroup.add(sprite);
  let index = 0;
  for (const item of equippedBadges.values()) {
    item.position.y = index++ * 0.3;
  }
}

/* -------------------------------- 상태 -------------------------------- */

let market = 'IREN';
let zone = 0;
let room;
let roomDisposables = [];

const player = { x: 0, z: 2.4 };
const target = { x: 0, z: 2.4 };
let charYaw = 0;
let speed = 0;
let workingSpot;
let stationProgress = 0;
let stationTrip;
let chargeSpots = [];
let charging;
let activeAction;
let rackFailureAt;

const view = { yaw: 0, pitch: 0.2, distance: 4.9 };
const cameraLook = new THREE.Vector3();
let camPosition = new THREE.Vector3();
let shake = 0;

const actions = {
  cool: { pose: 'cool', duration: 1700 },
  gloves: { pose: 'gloves', duration: 1500 },
  charge: { pose: 'charge', duration: 1650 },
  drink: { pose: 'drink', duration: 1750 },
  offer: { pose: 'offer', duration: 1300 },
};

/* ------------------------------ 충돌 처리 ------------------------------ */

function blocked(x, z, radius = 0.34) {
  if (!room) return true;
  const b = room.bounds;
  if (x < b.minX + radius || x > b.maxX - radius || z < b.minZ + radius || z > b.maxZ - radius) return true;
  for (const c of room.colliders) {
    if (x > c.minX - radius && x < c.maxX + radius && z > c.minZ - radius && z < c.maxZ + radius) return true;
  }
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
const ray = new THREE.Ray();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function cameraCollide(from, to) {
  let best = 1;
  const b = room?.bounds;
  // 벽 안쪽으로 카메라를 유지
  const margin = 0.38;
  const minX = (b?.minX ?? -6) + margin, maxX = (b?.maxX ?? 6) - margin;
  const minZ = (b?.minZ ?? 0) + margin, maxZ = (b?.maxZ ?? 18) - margin;
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const z = from.z + (to.z - from.z) * t;
    let hit = x < minX || x > maxX || z < minZ || z > maxZ || y > (b?.height ?? 4) - 0.18 || y < 0.35;
    if (!hit && room) {
      for (const c of room.colliders) {
        if (y > (c.h ?? 3) + 0.2) continue;
        if (x > c.minX - 0.16 && x < c.maxX + 0.16 && z > c.minZ - 0.16 && z < c.maxZ + 0.16) {
          hit = true;
          break;
        }
      }
    }
    if (hit) {
      best = Math.max(0.12, (i - 1) / steps);
      break;
    }
  }
  return best;
}

/* -------------------------------- 방 전환 -------------------------------- */

function clearRoom() {
  if (!room) return;
  scene.remove(room.group);
  room.dispose();
  room = undefined;
  for (const item of roomDisposables) item?.();
  roomDisposables = [];
}

function enterZone(next, announce = true) {
  zone = next;
  clearRoom();
  room = buildRoom(THREE, market, zone, { reducedMotion });
  scene.add(room.group);
  room.group.traverse(object => {
    if (object.isMesh) object.frustumCulled = true;
  });
  if (room.setRackFailure && rackFailureAt !== undefined) room.setRackFailure(true);

  player.x = room.spawn.x;
  player.z = room.spawn.z;
  target.x = player.x;
  target.z = player.z;
  charYaw = room.spawn.yaw;
  // 방마다 첫 장면의 카메라 구도를 지정할 수 있다(없으면 기본 추적 시점).
  view.yaw = room.view?.yaw ?? 0;
  const tall = camera.aspect < 0.62;
  view.pitch = (room.view?.pitch ?? 0.2) + (tall ? 0.04 : 0);
  const baseDistance = room.view?.distance ?? (zone === 0 ? 4.9 : 4.2);
  view.distance = tall ? baseDistance * 1.22 : baseDistance;
  stationTrip = undefined;
  activeAction = undefined;
  speed = 0;
  fill.position.set(room.focusPoint.x, room.focusPoint.y + 1.6, room.focusPoint.z);
  fill.distance = market === 'TSLA' ? 34 : 26;
  fill.intensity = market === 'TSLA' ? 44 : 58;
  hemi.intensity = market === 'TSLA' ? 1.1 : 1.35;

  placeLabel.textContent = zone === 0 ? '메인' : zone === 1 ? '라운지' : '전망';

  // 문 버튼
  doorsBar.replaceChildren();
  for (const door of room.doors) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = (door.zone === 0 ? '↩ ' : '') + door.label + (door.zone === 0 ? '' : ' ›');
    button.addEventListener('click', () => {
      if (door.zone === 0) enterZone(0);
      else {
        target.x = door.x;
        target.z = door.z - 0.55;
      }
    });
    doorsBar.append(button);
  }
  if (announce && !reducedMotion) {
    sceneEl.classList.remove('scene-flash');
    void sceneEl.offsetWidth;
    sceneEl.classList.add('scene-flash');
  }
  hint.textContent = zone === 0
    ? '화면을 끌어 시점 회전 · 조이스틱이나 바닥을 눌러 이동 · 랙을 누르면 그 앞으로 걸어가요'
    : '화면을 끌어 시점 회전 · 조이스틱이나 바닥을 눌러 이동';
  snapCamera();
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
}

/* ------------------------------ 사용자 입력 ------------------------------ */

const pointers = new Map();
let drag = null;
let pinchStart = 0;
let pinchDistance = 0;
let lastTapAt = 0;

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top, w: rect.width, h: rect.height };
}

function pickFloor(event) {
  const point = canvasPoint(event);
  const ndc = new THREE.Vector2((point.x / point.w) * 2 - 1, -(point.y / point.h) * 2 + 1);
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);
  // 랙·장비를 직접 누르면 그 앞으로 이동
  if (room) {
    const stationGroups = room.stations.map(station => room.racks?.[station.rackIndex]?.group).filter(Boolean);
    if (stationGroups.length) {
      const hits = raycaster.intersectObjects(stationGroups, true);
      if (hits.length && hits[0].distance < 16) {
        const nearest = room.stations.reduce((best, station) => {
          const d = Math.hypot(station.x - hits[0].point.x, station.z - hits[0].point.z);
          return d < best.d ? { station, d } : best;
        }, { station: null, d: Infinity });
        if (nearest.station) {
          target.x = nearest.station.x;
          target.z = nearest.station.z;
          return;
        }
      }
    }
  }
  const hit = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  if (!hit) return;
  const b = room?.bounds;
  target.x = clamp(hit.x, (b?.minX ?? -6) + 0.6, (b?.maxX ?? 6) - 0.6);
  target.z = clamp(hit.z, (b?.minZ ?? 0) + 0.6, (b?.maxZ ?? 18) - 0.6);
  cancelStationTrip();
}

canvas.addEventListener('pointerdown', event => {
  canvas.setPointerCapture?.(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 1) {
    drag = { x: event.clientX, y: event.clientY, moved: 0, at: performance.now() };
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
    if (pinchStart > 0) view.distance = clamp(pinchDistance * (pinchStart / distance), 2.6, 7.4);
    return;
  }
  if (!drag) return;
  const dx = event.clientX - previous.x;
  const dy = event.clientY - previous.y;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  if (drag.moved > 6) {
    view.yaw -= dx * 0.0062;
    view.pitch = clamp(view.pitch + dy * 0.0042, -0.16, 0.86);
    event.preventDefault();
  }
});

function endPointer(event) {
  const wasDrag = drag;
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchStart = 0;
  drag = null;
  if (!wasDrag) return;
  if (wasDrag.moved < 8 && performance.now() - wasDrag.at < 420) {
    lastTapAt = performance.now();
    pickFloor(event);
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', event => {
  if (pointers.size === 1 && drag && drag.moved < 8) return;
  pointers.delete(event.pointerId);
});
canvas.addEventListener('contextmenu', event => event.preventDefault());

const directions = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
function nudge(key) {
  const [sx, sz] = directions[key] ?? [0, 0];
  const forwardX = Math.sin(view.yaw);
  const forwardZ = Math.cos(view.yaw);
  const dx = forwardX * sz - forwardZ * sx;
  const dz = forwardZ * sz + forwardX * sx;
  const length = Math.hypot(dx, dz) || 1;
  target.x = clamp(player.x + (dx / length) * 1.5, room.bounds.minX + 0.5, room.bounds.maxX - 0.5);
  target.z = clamp(player.z + (dz / length) * 1.5, room.bounds.minZ + 0.5, room.bounds.maxZ - 0.5);
  cancelStationTrip();
}
sceneEl.addEventListener('keydown', event => {
  if (!Object.hasOwn(directions, event.key)) return;
  event.preventDefault();
  nudge(event.key);
});

/* ------------------------------- 조이스틱 ------------------------------- */
// 작은 성당과 같은 원형 가상 조이스틱. 드래그 방향·세기대로 캐릭터를 계속 걷게 한다.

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
  const walkSpeed = 3.15 * clamp(joystick.mag, 0.42, 1);
  moveStep(dx * walkSpeed * dt, dz * walkSpeed * dt);
  speed = damp(speed, walkSpeed, 10, dt);
  charYaw = dampAngle(charYaw, Math.atan2(dx, dz), 12, dt);
  target.x = player.x;
  target.z = player.z;
}

function stopAutoMove() {
  cancelStationTrip();
  if (charging && charging.phase !== 'confirm') cancelCharging();
}

let stickActive = false;

/* -------------------------- 장비 · 행동 인터페이스 -------------------------- */

function cancelStationTrip() {
  if (!stationTrip) return;
  const { canceled } = stationTrip;
  stationTrip = undefined;
  canceled?.();
}

export function visitStation(spot, arrived, canceled) {
  const station = room.stations.find(item => item.spot === spot);
  if (!station) return;
  workingSpot = spot;
  stationProgress = 0;
  activeAction = undefined;
  if (zone === 0) {
    stationTrip = { station, arrived, canceled, keep: true, started: performance.now(), phase: 'approach' };
    target.x = station.x;
    target.z = station.z;
  } else {
    stationTrip = { station, arrived, canceled, keep: true, started: performance.now(), phase: 'return' };
    enterZone(0, false);
    stationTrip = { station, arrived, canceled, keep: true, started: performance.now(), phase: 'approach' };
    target.x = station.x;
    target.z = station.z;
  }
}

export function updateStationProgress(progress) {
  stationProgress = clamp(progress, 0, 1);
}

export function setRackFailure(failed) {
  rackFailureAt = failed ? performance.now() / 1000 : undefined;
  room?.setRackFailure?.(failed);
  if (failed && !reducedMotion) shake = 0.35;
}

export function playAction(type) {
  cancelStationTrip();
  if (charging && charging.phase !== 'confirm') cancelCharging();
  activeAction = { type, started: performance.now() };
  target.x = player.x;
  target.z = player.z;
}

export function setChargingSpots(spots) {
  chargeSpots = spots;
  const own = spots.find(spot => spot.mine);
  if (charging && (!own || own.connected) && charging.phase !== 'plug') {
    if (!own) {
      target.x = player.x;
      target.z = player.z;
      activeAction = undefined;
    }
    charging = undefined;
  }
}

function cancelCharging() {
  if (!charging || charging.phase === 'confirm') return;
  const cancel = charging.cancel;
  charging = undefined;
  cancel?.();
}

export function startCharging(spot, done, cancel) {
  const station = room.stations.find(item => item.spot === spot);
  if (!station || charging) return;
  charging = { spot, station, done, cancel, phase: zone === 0 ? 'approach' : 'return', progress: 0 };
  if (zone === 0) {
    target.x = station.x;
    target.z = station.z;
  } else {
    enterZone(0, false);
    charging.phase = 'approach';
    target.x = station.x;
    target.z = station.z;
  }
}

export function resetWalker(nextMarket) {
  market = Object.hasOwn({ IREN: 1, SOXL: 1, TSLA: 1 }, nextMarket) ? nextMarket : 'IREN';
  workingSpot = undefined;
  stationProgress = 0;
  stationTrip = undefined;
  charging = undefined;
  chargeSpots = [];
  activeAction = undefined;
  rackFailureAt = undefined;
  enterZone(0, false);
}

/* -------------------------------- 렌더 루프 -------------------------------- */

let previous = 0;
let stepped = 0;
let frameCount = 0;

function poseFor(now) {
  if (activeAction) return actions[activeAction.type].pose;
  const panel = document.querySelector('#mission-panel');
  if (panel && !panel.hidden && workingSpot !== undefined && Math.hypot(player.x - target.x, player.z - target.z) < 0.2) return 'operate';
  if (speed > 0.25) return 'walk';
  return 'idle';
}

function frame(nowMs) {
  frameCount += 1;
  const now = nowMs / 1000;
  const dt = previous ? Math.min(0.05, now - previous) : 0.016;
  previous = now;

  // 이동 — 조이스틱을 잡고 있으면 그 방향으로, 아니면 탭한 목표점으로 걷는다
  const stickHeld = joystick.mag > 0.12;
  if (stickHeld && !stickActive) stopAutoMove();
  stickActive = stickHeld;
  if (stickHeld) {
    stickStep(dt);
  } else {
    const dx = target.x - player.x;
    const dz = target.z - player.z;
    const distance = Math.hypot(dx, dz);
    const walkSpeed = 3.15;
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
  const distance = Math.hypot(target.x - player.x, target.z - player.z);

  // 장비 도착
  if (stationTrip?.phase === 'approach' && distance < 0.14) {
    const { station, arrived, canceled } = stationTrip;
    stationTrip = undefined;
    charYaw = station.face;
    speed = 0;
    arrived?.();
  }
  if (charging?.phase === 'approach' && distance < 0.14) {
    charging.phase = 'plug';
    charging.progress = 0;
    charYaw = charging.station.face;
    activeAction = { type: 'charge', started: performance.now() };
  }

  // 액션 종료
  if (activeAction) {
    const action = actions[activeAction.type];
    const elapsed = (performance.now() - activeAction.started) / 1000;
    if (activeAction.type === 'charge' && charging) charging.progress = clamp(elapsed / (action.duration / 1000), 0, 1);
    if (elapsed * 1000 >= action.duration) {
      if (activeAction.type === 'charge' && charging?.phase === 'plug') {
        charging.phase = 'confirm';
        charging.done?.();
      }
      activeAction = undefined;
    }
  }

  // 문 앞에 닿으면 공간 전환 — 문은 걷기 경계 바깥에 있어 반경을 넉넉히 둔다
  if (room?.doors.length) {
    for (const door of room.doors) {
      if (Math.hypot(player.x - door.x, player.z - door.z) < 1.35) {
        if (door.zone !== zone) {
          enterZone(door.zone === 0 ? 0 : door.zone);
        } else if (door.zone === 0 && zone !== 0) {
          enterZone(0);
        }
        break;
      }
    }
  }

  // 카메라
  const lookHeight = 1.0;
  cameraLook.set(player.x, lookHeight, player.z);
  const horizontal = Math.cos(view.pitch) * view.distance;
  desired.set(
    player.x - Math.sin(view.yaw) * horizontal,
    lookHeight + Math.sin(view.pitch) * view.distance + 0.5,
    player.z - Math.cos(view.yaw) * horizontal,
  );
  const scale = cameraCollide(cameraLook, desired);
  desired.lerpVectors(cameraLook, desired, scale);
  const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 11);
  camPosition.lerp(desired, ease);
  camera.position.copy(camPosition);
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 1.4);
    camera.position.x += (Math.random() - 0.5) * shake * 0.12;
    camera.position.y += (Math.random() - 0.5) * shake * 0.12;
  }
  camera.lookAt(cameraLook);

  // 캐릭터
  capybara.root.position.set(player.x, 0, player.z);
  capybara.root.rotation.y = charYaw;
  // 카메라가 벽에 물려 캐릭터에 바짝 붙으면 몸을 가려 시야를 가리지 않는다
  capybara.root.visible = camPosition.distanceTo(cameraLook) > 1.35;
  const pose = poseFor(now);
  capybara.update(dt, now, { pose, speed });
  badgeGroup.rotation.y = -charYaw;

  lamp.position.set(player.x, 2.2, player.z);
  lamp.intensity = 3.4;

  if (room) {
    room.update({
      time: now,
      dt,
      stationProgress,
      workingSpot,
      chargeSpots,
      charging: charging ? { spot: charging.spot, phase: charging.phase, progress: charging.progress } : undefined,
    });
  }

  renderer.render(scene, camera);
  if (!scene.userData.ready) {
    scene.userData.ready = true;
    document.querySelector('#scene-loading')?.classList.add('ready');
  }
  requestAnimationFrame(frame);
}

function dampAngle(current, targetAngle, rate, dt) {
  let diff = targetAngle - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-rate * dt));
}

/* -------------------------------- 크기 조절 -------------------------------- */

function resize() {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  const aspect = width / height;
  // 세로로 긴 폰 화면에서도 복도 폭이 잘리지 않도록 화각을 조금 넓힌다.
  camera.fov = aspect < 0.55 ? 66 : aspect < 0.75 ? 62 : 56;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer?.setSize(width, height, false);
  if (room) snapCamera();
}

new ResizeObserver(resize).observe(canvas);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) previous = 0;
});

resize();
enterZone(0, false);
if (renderer) requestAnimationFrame(frame);
else document.querySelector('#scene-loading')?.classList.remove('ready');

// 검증용 최소 디버그 핸들 — 위치·시점·방 상태를 읽기만 한다.
window.__afterbellDebug = { player, target, view, getRoom: () => room, getZone: () => zone, frames: () => frameCount };

export { scene, camera, renderer };
