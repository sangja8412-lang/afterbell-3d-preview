// 장마감 대기실 — 두 공간(부수는 방 · 쉬는 공간) 3D 엔진.
// 화면 스와이프로 시점 회전, 조이스틱·바닥 탭으로 걷기, 망치 모드에서는 손 닿는 물건을 연달아 부순다.

import * as THREE from './vendor/three.module.js?v=20261201c';
import { createCapybara } from './character.js?v=20261201c';
import { makeBreakRoom } from './breakroom.js?v=20261201c';
import { makeRestRoom } from './restroom.js?v=20261201c';
import { BREAK_THEMES } from './smash.js?v=20261201c';
import { sfx } from './audio.js?v=20261201c';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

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

// 커피를 마시는 동안만 쓰는 카메라 큐 — 캐릭터 정면 대각선으로 부드럽게 돌아 마시는 표정을 보여 준다.
const drinkCam = { blend: 0, yaw: 0, active: false };
const DRINK_CAM = { yaw: 0.5, pitch: 0.14, distance: 2.9, lookY: 1.16 };
const angleDelta = (from, to) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

function updateDrinkCamera(dt, drinking) {
  if (drinking && !drinkCam.active && !reducedMotion) {
    drinkCam.active = true;
    // 캐릭터가 바라보는 쪽(정면)에서 살짝 비스듬한 자리로 돌린다.
    drinkCam.yaw = angleDelta(view.yaw, charYaw - Math.PI + DRINK_CAM.yaw);
  }
  const goal = drinking && !reducedMotion ? 1 : 0;
  drinkCam.blend = damp(drinkCam.blend, goal, goal ? 3.6 : 2.2, dt);
  if (!drinking && drinkCam.blend < 0.002) {
    drinkCam.blend = 0;
    drinkCam.active = false;
  }
}

// 망치 모드 — 손에 망치를 들고 손 닿는 물건을 계속 부순다.
const hammer = { on: false, cooldown: 0, swing: 0, pending: null, impacted: false };
const SWING_TIME = 0.42;
const IMPACT_AT = 0.17;
const REACH = 1.55;

const actions = {
  cool: { pose: 'cool', duration: 1700 },
  gloves: { pose: 'gloves', duration: 1500 },
  drink: { pose: 'drink', duration: 2800 },
  offer: { pose: 'offer', duration: 1300 },
  charge: { pose: 'charge', duration: 1650 },
};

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

function cameraCollide(from, to) {
  let best = 1;
  const b = room?.bounds;
  const margin = 0.34;
  const minX = (b?.minX ?? -8) + margin, maxX = (b?.maxX ?? 8) - margin;
  const minZ = (b?.minZ ?? 0) + margin, maxZ = (b?.maxZ ?? 18) - margin;
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const z = from.z + (to.z - from.z) * t;
    let hit = x < minX || x > maxX || z < minZ || z > maxZ || y > (b?.height ?? 4) - 0.16 || y < 0.3;
    if (!hit && room) {
      for (const c of colliders()) {
        if (y > (c.h ?? 3) + 0.2) continue;
        if (x > c.minX - 0.14 && x < c.maxX + 0.14 && z > c.minZ - 0.14 && z < c.maxZ + 0.14) {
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
  activeAction = undefined;
  doorLock = 0.7;
  camera.fov = fovFor(camera.aspect);
  camera.updateProjectionMatrix();

  if (space === 'rest' && hammer.on) setHammer(false);

  placeLabel.textContent = space === 'rest' ? '쉬는 공간' : '부수는 방';
  hint.textContent = space === 'rest'
    ? '화면을 끌어 시점 회전 · 조이스틱이나 바닥을 눌러 이동 · 커피를 마시며 노을을 봐요'
    : '화면을 끌어 시점 회전 · 조이스틱으로 걷기 · 🔨 망치를 들면 손 닿는 물건을 연달아 부숴요';
  snapCamera();
  refreshSmashHud(true);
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
  if (room.breakables) {
    const hit = room.breakables.pick(raycaster);
    if (hit) {
      if (hammer.on && hit.prop.distanceTo(player.x, player.z) < 2.6) {
        beginSwing(hit.prop);
      } else {
        const spot = approachPoint(hit.prop);
        target.x = spot.x;
        target.z = spot.z;
        if (hammer.on) faceTo(hit.prop.center.x, hit.prop.center.z);
      }
      return;
    }
  }
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const point = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  if (!point) return;
  const b = room.bounds;
  target.x = clamp(point.x, b.minX + 0.5, b.maxX - 0.5);
  target.z = clamp(point.z, b.minZ + 0.5, b.maxZ - 0.5);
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
    if (pinchStart > 0 && distance > 4) {
      view.distance = clamp(pinchDistance * (pinchStart / distance), 2.4, 9.5);
    }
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
    tapWorld(event);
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
  const walkSpeed = (hammer.on ? 2.6 : 3.3) * clamp(joystick.mag, 0.42, 1);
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

/* ------------------------------- 망치 ------------------------------- */

function faceTo(x, z) {
  charYaw = Math.atan2(x - player.x, z - player.z);
}

function beginSwing(prop) {
  if (!hammer.on) return;
  if (hammer.swing > 0) return;
  hammer.swing = SWING_TIME;
  hammer.pending = prop ?? null;
  hammer.impacted = false;
  hammer.cooldown = 0.4;
  capybara.swing();
  sfx.whoosh();
  if (prop && speed < 0.4) faceTo(prop.center.x, prop.center.z);
}

function nearestMesh(prop, point) {
  let bestMesh = prop.hitMeshes[0];
  let bestDistance = Infinity;
  const vector = new THREE.Vector3();
  for (const mesh of prop.hitMeshes) {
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

function strikeProp(prop) {
  if (!room?.breakables || prop.broken()) return;
  const point = prop.strikePoint(player.x, player.z);
  const normal = new THREE.Vector3(player.x - prop.center.x, 0.35, player.z - prop.center.z).normalize();
  const mesh = nearestMesh(prop, point);
  const result = room.breakables.strike(prop, point, normal, mesh);
  if (!reducedMotion) shake = Math.max(shake, result === 'break' ? 0.42 : 0.16);
  refreshSmashHud(true);
  if (result === 'break') {
    const stats = room.breakables.stats();
    document.dispatchEvent(new CustomEvent('afterbell:toast', {
      detail: {
        message: stats.complete
          ? '💥 ' + stats.total + '개 전부 부쉈어요! 🔄 다시 채우기로 새로 채울 수 있어요'
          : '💥 ' + prop.label + ' 파괴! (' + stats.broken + '/' + stats.total + ')',
        kind: 'break',
      },
    }));
  }
}

function updateHammer(dt) {
  if (hammer.cooldown > 0) hammer.cooldown = Math.max(0, hammer.cooldown - dt);
  if (hammer.swing > 0) {
    hammer.swing = Math.max(0, hammer.swing - dt);
    const elapsed = SWING_TIME - hammer.swing;
    if (!hammer.impacted && elapsed >= IMPACT_AT) {
      hammer.impacted = true;
      // 망치를 휘두르면 손 닿는 물건이 한꺼번에 찌그러진다(가까울수록 두 대).
      const targets = room?.breakables
        ? room.breakables.props
            .filter(prop => !prop.broken() && prop.distanceTo(player.x, player.z) <= REACH + 0.35)
            .map(prop => ({ prop, distance: prop.distanceTo(player.x, player.z) }))
            .sort((a, b) => a.distance - b.distance)
            .slice(0, 3)
        : [];
      for (const item of targets) {
        strikeProp(item.prop);
        if (item.distance < 0.95 && !item.prop.broken()) strikeProp(item.prop);
      }
      if (!targets.length && hammer.pending && !hammer.pending.broken()) strikeProp(hammer.pending);
    }
    return;
  }
  if (!hammer.on || !room?.breakables) return;
  if (activeAction) return; // 커피 마시기 같은 몸짓을 하는 동안에는 자동 휘두르기를 멈춘다
  if (hammer.cooldown > 0) return;
  const near = room.breakables.nearest(player.x, player.z, REACH);
  if (near) beginSwing(near.prop);
}

export function setHammer(on) {
  const next = Boolean(on) && space === 'break' && Boolean(renderer);
  if (hammer.on === next) return;
  hammer.on = next;
  hammer.swing = 0;
  hammer.cooldown = 0;
  hammer.pending = null;
  capybara.setHammer(next);
  if (!next) capybara.setPose('idle');
  if (smashHud) smashHud.hidden = !next;
  document.querySelector('#app').dataset.mode = next ? 'hammer' : 'room';
  refreshSmashHud(true);
  document.dispatchEvent(new CustomEvent('afterbell:hammer', {
    detail: {
      on: next,
      message: next ? '🔨 망치를 들었어요. 걸어가면 손 닿는 물건을 연달아 부숴요.' : '🔨 망치를 내려놓았어요.',
    },
  }));
}

export function toggleHammer() {
  setHammer(!hammer.on);
  return hammer.on;
}

export function isHammer() {
  return hammer.on;
}

export function refillSmash() {
  if (!room?.breakables) return false;
  room.breakables.reset();
  refreshSmashHud(true);
  document.dispatchEvent(new CustomEvent('afterbell:toast', {
    detail: { message: '🔄 부서진 물건을 새로 채웠어요.', kind: 'refill' },
  }));
  return true;
}

export function swingHammer() {
  if (!hammer.on || !room?.breakables) return;
  const near = room.breakables.nearest(player.x, player.z, REACH + 0.4);
  beginSwing(near?.prop);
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
  if (smashTitle) smashTitle.textContent = BREAK_THEMES[market].props;
  smashHud?.classList.toggle('complete', stats.complete);
  document.dispatchEvent(new CustomEvent('afterbell:progress', { detail: stats }));
}

/* ------------------------------ 행동 · 이동 ------------------------------ */

export function playAction(type) {
  if (!actions[type]) return;
  activeAction = { type, started: clock * 1000 };
  target.x = player.x;
  target.z = player.z;
}

export function resetWalker(nextMarket) {
  market = Object.hasOwn(BREAK_THEMES, nextMarket) ? nextMarket : 'IREN';
  if (hammer.on) setHammer(false);
  enterSpace('break', false);
}

export function setMarket(nextMarket) {
  // 테마는 부수는 방의 것 — 테마를 고르면 부수는 방으로 돌아온다.
  if (!Object.hasOwn(BREAK_THEMES, nextMarket) || nextMarket === market) {
    if (nextMarket === market && space !== 'break') enterSpace('break');
    return;
  }
  market = nextMarket;
  if (hammer.on) setHammer(false);
  enterSpace('break', false);
}

export function enterRest() {
  if (hammer.on) setHammer(false);
  enterSpace('rest');
}

export function enterBreak() {
  enterSpace('break');
}

export function getSpace() {
  return space;
}

/* -------------------------------- 시뮬레이션 -------------------------------- */

function simulate(dt) {
  if (!clockFrozen) clock += dt;
  if (doorLock > 0) doorLock = Math.max(0, doorLock - dt);

  const stickHeld = joystick.mag > 0.12;
  if (stickHeld) {
    stickStep(dt);
  } else {
    const dx = target.x - player.x;
    const dz = target.z - player.z;
    const distance = Math.hypot(dx, dz);
    const walkSpeed = hammer.on ? 2.6 : 3.3;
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
    activeAction = undefined;
  }

  if (activeAction) {
    const action = actions[activeAction.type];
    if (clock * 1000 - activeAction.started >= action.duration) activeAction = undefined;
  }

  updateHammer(dt);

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

  // 캐릭터 자세 — 커피를 마시는 동안에는 얼굴이 보이도록 카메라가 정면 대각선으로 돈다.
  capybara.root.position.set(player.x, 0, player.z);
  capybara.root.rotation.y = charYaw;
  let pose = 'idle';
  if (activeAction) pose = actions[activeAction.type].pose;
  else if (hammer.on && hammer.swing > 0) pose = 'swing';
  else if (speed > 0.35) pose = 'walk';
  const actionTime = activeAction ? (clock * 1000 - activeAction.started) / 1000 : 0;
  capybara.update(dt, clock, { pose, speed, actionTime });

  updateDrinkCamera(dt, pose === 'drink');

  lamp.position.set(player.x, 2.2, player.z);
}

/* -------------------------------- 렌더 루프 -------------------------------- */

let previous = 0;
let frameCount = 0;
let clockFrozen = false;

function frame(nowMs) {
  frameCount += 1;
  const now = nowMs / 1000;
  const dt = previous ? Math.min(0.05, now - previous) : 0.016;
  previous = now;
  if (!renderer) return;

  simulate(dt);

  // 카메라 — 커피를 마시는 동안에는 정면 대각선으로 가까이
  const camBlend = drinkCam.blend;
  const lookHeight = 1.0 + (DRINK_CAM.lookY - 1.0) * camBlend;
  const camYaw = view.yaw + drinkCam.yaw * camBlend;
  const camPitch = view.pitch + (DRINK_CAM.pitch - view.pitch) * camBlend;
  const camDistance = view.distance + (DRINK_CAM.distance - view.distance) * camBlend;
  cameraLook.set(player.x, lookHeight, player.z);
  const horizontal = Math.cos(camPitch) * camDistance;
  desired.set(
    player.x - Math.sin(camYaw) * horizontal,
    lookHeight + Math.sin(camPitch) * camDistance + 0.55,
    player.z - Math.cos(camYaw) * horizontal,
  );
  const scale = cameraCollide(cameraLook, desired);
  desired.lerpVectors(cameraLook, desired, scale);
  const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 11);
  camPosition.lerp(desired, ease);
  camera.position.copy(camPosition);
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 1.6);
    camera.position.x += (Math.random() - 0.5) * shake * 0.14;
    camera.position.y += (Math.random() - 0.5) * shake * 0.14;
  }
  camera.lookAt(cameraLook);
  capybara.root.visible = camPosition.distanceTo(cameraLook) > 1.25;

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
  player,
  target,
  view,
  getRoom: () => room,
  getSpace: () => space,
  getMarket: () => market,
  frames: () => frameCount,
  hammerOn: () => hammer.on,
  setHammer,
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
      threshold: prop.threshold,
      broken: prop.broken(),
      distance: Number(prop.distanceTo(player.x, player.z).toFixed(2)),
      x: Math.round((projected.x * 0.5 + 0.5) * innerWidth),
      y: Math.round((-projected.y * 0.5 + 0.5) * innerHeight),
    };
  }) : []),
  stats: () => room?.breakables?.stats(),
  strikeNearest: () => {
    const near = room?.breakables?.nearest(player.x, player.z, REACH + 0.5);
    if (near) {
      beginSwing(near.prop);
      return near.prop.label;
    }
    return null;
  },
  // 느린 소프트웨어 렌더링에서도 걷기·타격 연출을 앞당겨 확인한다.
  step: seconds => {
    const step = 1 / 30;
    for (let t = 0; t < seconds; t += step) simulate(step);
  },
  camera: () => camera.position.toArray(),
  drink: () => playAction('drink'),
  actionTime: () => (activeAction ? (clock * 1000 - activeAction.started) / 1000 : 0),
  character: () => capybara,
  getPose: () => ({ ...capybara.getPose(), speed }),
  drinkCam,
  // 검증용 — 시계를 멈춰 놓고 마시는 순간을 정확히 잡는다.
  freezeClock: on => {
    clockFrozen = Boolean(on);
  },
  setActionTime: seconds => {
    if (activeAction) activeAction.started = clock * 1000 - seconds * 1000;
  },
};
