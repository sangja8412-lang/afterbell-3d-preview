// 테슬라 폐차 — 부위별 5단계 손상.
// 정상 → 외관 손상 → 기능 이상 → 부품 탈락 → 최종 붕괴.
// 때린 부위만 따로 망가지고, 어디부터 부수는지에 따라 중간 모습과 떨어지는 부품이 달라진다.

import { sfx } from './audio.js?v=20261203c';
import { makeModelYKit } from './rooms.js?v=20261203c';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const damp = (cur, goal, rate, dt) => cur + (goal - cur) * (1 - Math.exp(-rate * dt));

export const WRECK_STAGES = ['정상', '외관 손상', '기능 이상', '부품 탈락', '최종 붕괴'];

// 받침에 맞춰 조사를 고른다 — '앞유리가' / '보닛이'
const JOSA = (word, pair) => {
  const code = word.charCodeAt(word.length - 1);
  return pair[(code - 0xac00) % 28 === 0 ? 1 : 0];
};

/* ------------------------------ 질감 ------------------------------ */

function canvasTexture(THREE, width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  return texture;
}

// 유리 금 — 중심에서 방사형으로 번지는 금
function crackTexture(THREE) {
  return canvasTexture(THREE, 220, 220, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const x0 = w / 2 + rnd(-10, 10);
    const y0 = h / 2 + rnd(-10, 10);
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(226,246,255,0.85)';
    ctx.shadowBlur = 5;
    const arms = 7 + Math.floor(Math.random() * 5);
    for (let i = 0; i < arms; i += 1) {
      let angle = (i / arms) * Math.PI * 2 + rnd(-0.22, 0.22);
      let x = x0;
      let y = y0;
      const reach = w * (0.24 + Math.random() * 0.24);
      let travelled = 0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      while (travelled < reach) {
        const step = w * (0.028 + Math.random() * 0.04);
        angle += rnd(-0.5, 0.5);
        x += Math.cos(angle) * step;
        y += Math.sin(angle) * step;
        travelled += step;
        ctx.lineWidth = Math.max(0.5, 2.4 * (1 - travelled / reach));
        ctx.strokeStyle = `rgba(240,252,255,${0.5 + Math.random() * 0.45})`;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // 금 간 자리 유리 가루
    ctx.fillStyle = 'rgba(214,238,250,0.2)';
    for (let i = 0; i < 26; i += 1) {
      ctx.beginPath();
      ctx.arc(x0 + rnd(-26, 26), y0 + rnd(-26, 26), rnd(1, 3.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(8,14,18,0.5)';
    ctx.beginPath();
    ctx.arc(x0, y0, w * 0.045, 0, Math.PI * 2);
    ctx.fill();
  });
}

// 페인트가 벗겨진 자리 · 찌그러진 자리
function scuffTexture(THREE) {
  return canvasTexture(THREE, 160, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, w * 0.48);
    grad.addColorStop(0, 'rgba(228,238,246,0.52)');
    grad.addColorStop(0.42, 'rgba(150,166,178,0.34)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,30,36,0.42)';
    for (let i = 0; i < 7; i += 1) {
      ctx.lineWidth = rnd(0.7, 1.8);
      ctx.beginPath();
      let x = w / 2 + rnd(-16, 16);
      let y = h / 2 + rnd(-16, 16);
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k += 1) {
        x += rnd(-24, 24);
        y += rnd(-24, 24);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

// 잔불 연기 — 붕괴 뒤 피어오르는 회색 연기
function smokeTexture(THREE) {
  return canvasTexture(THREE, 96, 96, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(120,112,104,0.55)');
    grad.addColorStop(0.55, 'rgba(86,80,74,0.3)');
    grad.addColorStop(1, 'rgba(60,56,52,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

// 불에 그을린 자리 — 검게 타들어간 가장자리와 재
function scorchTexture(THREE) {
  return canvasTexture(THREE, 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(8,7,6,0.92)');
    grad.addColorStop(0.42, 'rgba(14,12,10,0.78)');
    grad.addColorStop(0.7, 'rgba(38,30,24,0.42)');
    grad.addColorStop(1, 'rgba(60,48,38,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, w * 0.5, h * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 40; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = w * (0.16 + Math.random() * 0.3);
      ctx.fillStyle = `rgba(${50 + Math.random() * 40},${36 + Math.random() * 28},${26 + Math.random() * 20},${0.18 + Math.random() * 0.3})`;
      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, rnd(1.5, 7), 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 9; i += 1) {
      ctx.strokeStyle = `rgba(12,10,9,${0.45 + Math.random() * 0.4})`;
      ctx.lineWidth = rnd(1, 3);
      let x = w / 2 + rnd(-30, 30);
      let y = h / 2 + rnd(-30, 30);
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k += 1) { x += rnd(-40, 40); y += rnd(-40, 40); ctx.lineTo(x, y); }
      ctx.stroke();
    }
  });
}

// 물풍선이 남긴 물자국 — 맺힌 방울과 흘러내린 자국
function wetTexture(THREE) {
  return canvasTexture(THREE, 160, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(w / 2, h * 0.42, 2, w / 2, h * 0.5, w * 0.5);
    grad.addColorStop(0, 'rgba(206,242,255,0.66)');
    grad.addColorStop(0.55, 'rgba(150,206,236,0.34)');
    grad.addColorStop(1, 'rgba(120,180,220,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.46, w * 0.4, h * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 22; i += 1) {
      const r = rnd(1.4, 5.4);
      ctx.fillStyle = `rgba(238,252,255,${rnd(0.4, 0.85)})`;
      ctx.beginPath();
      ctx.arc(w / 2 + rnd(-52, 52), h * 0.5 + rnd(-40, 40), r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 5; i += 1) {
      const x = w / 2 + rnd(-46, 46);
      const y = h * 0.55;
      ctx.fillStyle = 'rgba(196,232,250,0.22)';
      ctx.fillRect(x, y, rnd(1.6, 3.2), rnd(16, 48));
    }
  });
}

/* ------------------------------ 작은 도구들 ------------------------------ */

function box(THREE, w, h, d, material, segments) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d, ...(segments ?? [])), material);
}

function quadMesh(THREE, corners, material) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(corners.length * 3);
  corners.forEach((corner, index) => {
    positions[index * 3] = corner[0];
    positions[index * 3 + 1] = corner[1];
    positions[index * 3 + 2] = corner[2];
  });
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  return mesh;
}

function strut(THREE, from, to, width, depth, material) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const direction = new THREE.Vector3().subVectors(b, a);
  const length = direction.length();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, length, depth), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function makeDentable(mesh, baseRadius = 0.3) {
  const geometry = mesh.geometry;
  const rest = Float32Array.from(geometry.attributes.position.array);
  const normals = Float32Array.from(geometry.attributes.normal.array);
  return {
    mesh,
    dent(localPoint, amount = 0.04, radius = baseRadius) {
      const position = geometry.attributes.position;
      const array = position.array;
      for (let i = 0; i < position.count; i += 1) {
        const x = array[i * 3];
        const y = array[i * 3 + 1];
        const z = array[i * 3 + 2];
        const distance = Math.hypot(x - localPoint.x, y - localPoint.y, z - localPoint.z);
        if (distance >= radius) continue;
        const weight = Math.pow(1 - distance / radius, 2);
        array[i * 3] -= normals[i * 3] * amount * weight;
        array[i * 3 + 1] -= normals[i * 3 + 1] * amount * weight;
        array[i * 3 + 2] -= normals[i * 3 + 2] * amount * weight;
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    },
    bend(angle) {
      // 앞쪽(보닛·문)을 경첩 쪽으로 조금씩 말아 올린다.
      const position = geometry.attributes.position;
      const array = position.array;
      for (let i = 0; i < position.count; i += 1) {
        const z = rest[i * 3 + 2];
        const lift = Math.max(0, z) * Math.sin(angle);
        array[i * 3 + 1] = rest[i * 3 + 1] + lift;
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    },
    reset() {
      geometry.attributes.position.array.set(rest);
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    },
  };
}

/* ------------------------------- 폐차 제작 ------------------------------- */

export function buildWreck(THREE, options = {}) {
  const { color = 0xe9e5da, fx, reduced = false, index = 0 } = options;
  const group = new THREE.Group();
  const shell = new THREE.Group();
  group.add(shell);

  const materials = {
    paint: new THREE.MeshPhysicalMaterial({
      color, metalness: 0.52, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.09, envMapIntensity: 1.5,
    }),
    trim: new THREE.MeshStandardMaterial({ color: 0x14171b, roughness: 0.74, metalness: 0.3 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xc8d2d8, roughness: 0.22, metalness: 1 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x5d7f93, roughness: 0.05, metalness: 0.42, transparent: true, opacity: 0.66,
      envMapIntensity: 2.6, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1,
    }),
    tire: new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.92, metalness: 0.04 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x9aa4ab, roughness: 0.34, metalness: 0.92 }),
    lens: new THREE.MeshBasicMaterial({ color: 0xf2fbff, toneMapped: false }),
    lensDead: new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.4, metalness: 0.5 }),
    tail: new THREE.MeshBasicMaterial({ color: 0xff3b2b, toneMapped: false }),
    rimFace: new THREE.MeshStandardMaterial({ color: 0x2a2f34, roughness: 0.45, metalness: 0.6 }),
    bay: new THREE.MeshStandardMaterial({ color: 0x0c0f12, roughness: 0.92, metalness: 0.2 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1b2126, roughness: 0.8, metalness: 0.35 }),
  };
  const M = materials;

  const crackTextures = [crackTexture(THREE), crackTexture(THREE), crackTexture(THREE)];
  const scuffTextures = [scuffTexture(THREE), scuffTexture(THREE)];
  const wetMap = wetTexture(THREE);

  const parts = [];
  const decals = [];
  const wetMarks = [];
  const tweens = [];
  const homes = new Map();
  const debris = [];

  function addPart(def) {
    const part = {
      progress: 0,
      stage: 0,
      done: false,
      hitCount: 0,
      gain: 1,
      ...def,
    };
    parts.push(part);
    return part;
  }

  function tween(duration, step, done, delay = 0) {
    tweens.push({ t: 0, delay, duration: Math.max(0.001, duration), step, done });
  }

  function detach(object, { velocity = [0, 1, 0], spin = [0, 0, 0], radius = 0.14 } = {}) {
    if (!homes.has(object)) {
      homes.set(object, {
        parent: object.parent,
        position: object.position.clone(),
        quaternion: object.quaternion.clone(),
        visible: object.visible,
      });
    }
    if (!debris.includes(object)) debris.push(object);
    fx?.debris.fall(object, { velocity, spin, radius });
  }

  function burst(point, normal, count, tint, power = 1) {
    fx?.burst(point, normal, count, tint, power);
    if (!reduced) fx?.flash(point, 0.45 * power);
  }

  function shards(point, count, tint) {
    if (!fx) return;
    for (let i = 0; i < count; i += 1) {
      const shard = new THREE.Mesh(
        new THREE.BoxGeometry(rnd(0.05, 0.13), rnd(0.008, 0.026), rnd(0.04, 0.11)),
        new THREE.MeshStandardMaterial({
          color: tint, roughness: 0.15, metalness: 0.55, transparent: true, opacity: 0.88,
        }),
      );
      shard.position.copy(point).add(new THREE.Vector3(rnd(-0.3, 0.3), rnd(-0.15, 0.35), rnd(-0.3, 0.3)));
      shard.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
      (fx.parent ?? fx.group).add(shard);
      debris.push(shard);
      fx.debris.fall(shard, {
        velocity: [rnd(-1.7, 1.7), rnd(0.5, 2.4), rnd(-1.5, 1.7)],
        spin: [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)],
        radius: 0.03,
      });
    }
  }

  // 차체 좌표계에 붙는 흔적(금·스크래치·물자국)
  function decal(texture, localPoint, localNormal, size, { opacity = 0.92, spin = true } = {}) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false, toneMapped: false, opacity,
        polygonOffset: true, polygonOffsetFactor: -2,
      }),
    );
    mesh.position.copy(localPoint).addScaledVector(localNormal, 0.014);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), localNormal.clone().normalize());
    if (spin) mesh.rotateZ(Math.random() * Math.PI * 2);
    mesh.renderOrder = 3;
    shell.add(mesh);
    decals.push(mesh);
    while (decals.length > 22) {
      const oldest = decals.shift();
      oldest.parent?.remove(oldest);
      oldest.geometry.dispose();
      oldest.material.dispose();
    }
    return mesh;
  }

  /* --------------------------- 차체 · 캐빈 --------------------------- */

  const kit = makeModelYKit(THREE);
  const bodyMesh = new THREE.Mesh(kit.body.clone(), M.paint);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  shell.add(bodyMesh);
  const bodyDent = makeDentable(bodyMesh, 0.36);

  // 앞유리 · 옆유리 · 뒷유리 (각각 따로 깨진다)
  const windshield = quadMesh(THREE, [
    [-0.70, 1.03, 1.00], [0.70, 1.03, 1.00], [0.64, 1.585, 0.36], [-0.64, 1.585, 0.36],
  ], M.glass);
  const rearGlass = quadMesh(THREE, [
    [0.66, 1.06, -1.78], [-0.66, 1.06, -1.78], [-0.64, 1.58, -0.82], [0.64, 1.58, -0.82],
  ], M.glass);
  const glassL = quadMesh(THREE, [
    [-0.735, 1.075, 0.96], [-0.735, 1.10, -1.50], [-0.735, 1.565, -0.80], [-0.735, 1.565, 0.34],
  ], M.glass);
  const glassR = quadMesh(THREE, [
    [0.735, 1.075, 0.96], [0.735, 1.565, 0.34], [0.735, 1.565, -0.80], [0.735, 1.10, -1.50],
  ], M.glass);
  for (const pane of [windshield, rearGlass, glassL, glassR]) {
    pane.renderOrder = 1;
    shell.add(pane);
  }

  // 기둥 · 지붕
  const cabin = new THREE.Group();
  shell.add(cabin);
  for (const side of [-1, 1]) {
    cabin.add(strut(THREE, [side * 0.70, 1.02, 0.99], [side * 0.645, 1.585, 0.35], 0.075, 0.10, M.paint));
    cabin.add(strut(THREE, [side * 0.728, 1.03, -0.20], [side * 0.728, 1.575, -0.20], 0.085, 0.11, M.trim));
    cabin.add(strut(THREE, [side * 0.645, 1.578, -0.81], [side * 0.665, 1.05, -1.78], 0.075, 0.10, M.paint));
    cabin.add(strut(THREE, [side * 0.655, 1.585, 0.34], [side * 0.648, 1.585, -0.82], 0.07, 0.09, M.paint));
    const belt = box(THREE, 0.03, 0.05, 2.42, M.trim);
    belt.position.set(side * 0.938, 1.03, -0.28);
    shell.add(belt);
  }
  const roof = box(THREE, 1.32, 0.075, 1.14, M.paint, [4, 1, 4]);
  roof.position.set(0, 1.598, -0.235);
  const roofDent = makeDentable(roof, 0.5);
  shell.add(roof);

  // 실내 — 유리가 깨져도 빈 껍데기로 보이지 않게 대시보드·시트·핸들을 넣는다.
  const interior = new THREE.Group();
  const dash = box(THREE, 1.28, 0.17, 0.34, M.dark);
  dash.position.set(0, 0.99, 0.68);
  dash.rotation.x = -0.12;
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.024, 8, 18), M.trim);
  wheelRing.position.set(-0.34, 1.12, 0.5);
  wheelRing.rotation.x = 1.15;
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 8), M.dark);
  column.position.set(-0.34, 1.06, 0.6);
  column.rotation.x = 1.1;
  interior.add(dash, wheelRing, column);
  for (const sx of [-1, 1]) {
    const seat = box(THREE, 0.42, 0.2, 0.44, M.dark);
    seat.position.set(sx * 0.33, 0.86, -0.02);
    const back = box(THREE, 0.42, 0.52, 0.12, M.dark);
    back.position.set(sx * 0.33, 1.06, -0.26);
    back.rotation.x = 0.14;
    interior.add(seat, back);
  }
  const rear = box(THREE, 1.16, 0.22, 0.46, M.dark);
  rear.position.set(0, 0.9, -0.98);
  interior.add(rear);
  const pan = box(THREE, 1.3, 0.05, 2.0, M.bay);
  pan.position.set(0, 0.8, -0.2);
  interior.add(pan);
  shell.add(interior);

  // 보닛 — 눌려 들어가고, 끝내 뜯겨 나간다.
  const bonnet = box(THREE, 1.62, 0.07, 1.28, M.paint, [12, 1, 10]);
  bonnet.position.set(0, 1.072, 1.48);
  bonnet.rotation.x = -0.045;
  bonnet.castShadow = true;
  const bonnetDent = makeDentable(bonnet, 0.4);
  shell.add(bonnet);
  const bonnetHinge = new THREE.Group();
  bonnetHinge.position.set(0, 1.06, 0.86);
  // 보닛이 뜯기면 드러나는 엔진룸 — 검은 바닥과 테두리, 모터 덩어리
  const bayGroup = new THREE.Group();
  const bay = box(THREE, 1.42, 0.03, 1.08, M.bay);
  bay.position.set(0, 1.048, 1.5);
  const bayEdge = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.05, 1.12), M.dark);
  bayEdge.position.set(0, 1.05, 1.5);
  const motor = box(THREE, 0.62, 0.13, 0.5, M.dark);
  motor.position.set(0, 1.09, 1.62);
  const motorTop = box(THREE, 0.4, 0.06, 0.3, M.trim);
  motorTop.position.set(0, 1.16, 1.62);
  const hose = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 6, 12, Math.PI), M.trim);
  hose.position.set(0.42, 1.1, 1.42);
  hose.rotation.y = Math.PI / 2;
  bayGroup.add(bayEdge, bay, motor, motorTop, hose);
  bayGroup.visible = false;
  shell.add(bayGroup);
  // 보닛 이음선
  for (const side of [-1, 1]) {
    const seam = box(THREE, 0.012, 0.012, 1.26, M.dark);
    seam.position.set(side * 0.815, 1.066, 1.48);
    seam.rotation.x = -0.045;
    shell.add(seam);
  }

  // 헤드라이트
  const headlights = [];
  for (const side of [-1, 1]) {
    const housing = box(THREE, 0.44, 0.16, 0.14, M.trim);
    housing.position.set(side * 0.60, 0.885, 2.27);
    const lensMat = M.lens.clone();
    const lens = box(THREE, 0.40, 0.105, 0.07, lensMat);
    lens.position.set(side * 0.60, 0.885, 2.335);
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.2),
      new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.18, toneMapped: false, depthWrite: false }),
    );
    glow.position.set(side * 0.60, 0.885, 2.38);
    glow.renderOrder = 2;
    shell.add(housing, lens, glow);
    headlights.push({ side, housing, lens, lensMat, glow, seed: side > 0 ? 1.7 : 4.1 });
  }

  // 테일 바
  const tailBar = box(THREE, 1.52, 0.075, 0.05, M.tail);
  tailBar.position.set(0, 1.0, -2.37);
  shell.add(tailBar);

  // 범퍼
  const bumpers = [];
  for (const side of [1, -1]) {
    const bumper = box(THREE, 1.84, 0.25, 0.30, M.trim, [6, 2, 2]);
    bumper.position.set(0, 0.45, side * 2.31);
    const lip = box(THREE, 1.62, 0.09, 0.2, M.chrome);
    lip.position.set(0, 0.31, side * 2.34);
    const group2 = new THREE.Group();
    group2.add(bumper, lip);
    shell.add(group2);
    bumpers.push({ group: group2, box: bumper, side });
  }
  const bumperF = bumpers[0];
  const bumperR = bumpers[1];

  // 문 — 경첩이 앞쪽(차 앞)에 있어 뒤쪽이 벌어진다.
  const doors = [];
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(side * 0.947, 0.70, 1.00);
    const skin = box(THREE, 0.055, 0.66, 1.44, M.paint, [1, 6, 10]);
    skin.position.set(0, 0, -0.72);
    skin.castShadow = true;
    const handle = box(THREE, 0.03, 0.045, 0.20, M.chrome);
    handle.position.set(side * 0.045, 0.14, -0.52);
    const trimLine = box(THREE, 0.012, 0.42, 0.02, M.dark);
    trimLine.position.set(side * 0.03, -0.04, -0.06);
    hinge.add(skin, handle, trimLine);
    shell.add(hinge);
    doors.push({
      side, hinge, skin, handle, trimLine,
      dent: makeDentable(skin, 0.32),
      baseY: hinge.rotation.y,
    });
  }

  // 바퀴 — 하나씩 빠지고 그 코너가 주저앉는다.
  const wheels = [];
  const wells = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    // 휠하우스 — 차체 옆면에 검은 아치를 그려 바퀴가 들어갈 자리를 만든다.
    const well = new THREE.Mesh(new THREE.CircleGeometry(0.44, 22), M.bay);
    well.position.set(sx * 0.948, 0.39, sz * 1.44);
    well.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    shell.add(well);
    wells.push(well);

    const wheel = new THREE.Group();
    wheel.position.set(sx * 0.875, 0.375, sz * 1.44);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.375, 0.27, 22), M.tire);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.278, 18), M.rim);
    rim.rotation.z = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.215, 18), M.rimFace);
    face.position.x = sx * 0.142;
    face.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.29, 12), M.dark);
    hub.rotation.z = Math.PI / 2;
    wheel.add(tire, rim, face, hub);
    shell.add(wheel);
    wheels.push({ sx, sz, wheel, tire, rim, hub, face, dent: makeDentable(tire, 0.3) });
  }

  /* ------------------------- 최종 붕괴 뒤 남는 섀시 ------------------------- */

  // 4단계에서 껍데기가 전부 뜯겨 나가면 이 바닥 프레임만 남는다.
  const chassis = new THREE.Group();
  chassis.visible = false;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b434a, roughness: 0.68, metalness: 0.7 });
  const burntMat = new THREE.MeshStandardMaterial({ color: 0x14110f, roughness: 0.95, metalness: 0.24 });
  const panMesh = box(THREE, 1.76, 0.1, 4.34, frameMat);
  panMesh.position.set(0, 0.46, 0);
  chassis.add(panMesh);
  for (const side of [-1, 1]) {
    const sill = box(THREE, 0.12, 0.16, 3.7, frameMat);
    sill.position.set(side * 0.79, 0.52, -0.1);
    chassis.add(sill);
    const rail = box(THREE, 0.1, 0.13, 4.5, frameMat);
    rail.position.set(side * 0.72, 0.38, 0);
    chassis.add(rail);
  }
  for (const z of [-1.9, -0.95, 0, 0.95, 1.9]) {
    const cross = box(THREE, 1.56, 0.09, 0.12, frameMat);
    cross.position.set(0, 0.4, z);
    chassis.add(cross);
  }
  // 배터리 팩 — 바닥 아래 검게 그을린 덩어리
  const batteryPack = box(THREE, 1.3, 0.18, 2.9, burntMat);
  batteryPack.position.set(0, 0.33, -0.1);
  chassis.add(batteryPack);
  // 앞·뒤 서브프레임과 모터 마운트
  for (const z of [1.95, -1.95]) {
    const sub = box(THREE, 1.44, 0.1, 0.5, frameMat);
    sub.position.set(0, 0.42, z);
    chassis.add(sub);
  }
  const motorMount = box(THREE, 0.74, 0.24, 0.5, burntMat);
  motorMount.position.set(0, 0.38, -1.55);
  chassis.add(motorMount);
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.55, 12), frameMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.375, sz * 1.44);
    chassis.add(axle);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 16), burntMat);
    disc.rotation.z = Math.PI / 2;
    disc.position.set(sx * 0.66, 0.375, sz * 1.44);
    chassis.add(disc);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 12), frameMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(sx * 0.72, 0.375, sz * 1.44);
    chassis.add(hub);
  }
  // 그을은 자국 — 섀시 위 검은 반점
  const scorchMap = scorchTexture(THREE);
  for (let i = 0; i < 4; i += 1) {
    const stain = new THREE.Mesh(
      new THREE.PlaneGeometry(rnd(0.7, 1.4), rnd(0.7, 1.4)),
      new THREE.MeshBasicMaterial({ map: scorchMap, transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false }),
    );
    stain.rotation.x = -Math.PI / 2;
    stain.position.set(rnd(-0.5, 0.5), 0.515, rnd(-1.8, 1.8));
    chassis.add(stain);
  }
  group.add(chassis);

  // 바닥에 남는 검댕이와 그을린 자리
  const groundScorch = new THREE.Mesh(
    new THREE.PlaneGeometry(6.2, 7.4),
    new THREE.MeshBasicMaterial({
      map: scorchTexture(THREE), transparent: true, opacity: 0.96, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -2,
    }),
  );
  groundScorch.rotation.x = -Math.PI / 2;
  groundScorch.position.set(0, 0.035, 0);
  groundScorch.visible = false;
  group.add(groundScorch);

  // 잔불 연기 — 붕괴 뒤 잠깐 피어오른다
  const smokeMap = smokeTexture(THREE);
  const puffs = [];
  function puff(x, y, z, scale = 1.2, life = 2.2) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: smokeMap, transparent: true, depthWrite: false, opacity: 0.55, color: 0xffffff,
    }));
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    sprite.renderOrder = 3;
    group.add(sprite);
    puffs.push({ sprite, life, max: life, vy: rnd(0.35, 0.75), grow: rnd(0.5, 1.1) });
  }

  /* ------------------------------ 부위 정의 ------------------------------ */

  const centerOf = (object) => {
    const v = new THREE.Vector3();
    const box3 = new THREE.Box3().setFromObject(object);
    box3.getCenter(v);
    shell.worldToLocal(v);
    return v;
  };

  const bonnetPart = addPart({
    id: 'bonnet', label: '보닛', kind: 'metal',
    need: [1.3, 2.8, 4.4], meshes: [bonnet], dent: bonnetDent,
    center: centerOf(bonnet),
  });
  const windshieldPart = addPart({
    id: 'windshield', label: '앞유리', kind: 'glass', need: [1.1, 2.3, 3.5],
    meshes: [windshield], pane: windshield, center: centerOf(windshield),
  });
  const glassLPart = addPart({
    id: 'glassL', label: '왼쪽 유리', kind: 'glass', need: [1.1, 2.3, 3.5],
    meshes: [glassL], pane: glassL, center: centerOf(glassL),
  });
  const glassRPart = addPart({
    id: 'glassR', label: '오른쪽 유리', kind: 'glass', need: [1.1, 2.3, 3.5],
    meshes: [glassR], pane: glassR, center: centerOf(glassR),
  });
  const rearGlassPart = addPart({
    id: 'rearGlass', label: '뒷유리', kind: 'glass', need: [1.1, 2.3, 3.5],
    meshes: [rearGlass], pane: rearGlass, center: centerOf(rearGlass),
  });
  const headParts = headlights.map((lamp, i) => addPart({
    id: i === 0 ? 'headL' : 'headR',
    label: i === 0 ? '왼쪽 헤드라이트' : '오른쪽 헤드라이트',
    kind: 'light', need: [0.95, 2.0, 3.0], meshes: [lamp.lens, lamp.housing], lamp,
    center: centerOf(lamp.lens),
  }));
  const doorParts = doors.map((door, i) => addPart({
    id: i === 0 ? 'doorL' : 'doorR',
    label: i === 0 ? '왼쪽 문' : '오른쪽 문',
    kind: 'metal', need: [1.5, 3.0, 4.5, 6.0], meshes: [door.skin, door.handle], door,
    dent: door.dent, center: centerOf(door.skin),
  }));
  const bumperFParts = addPart({
    id: 'bumperF', label: '앞범퍼', kind: 'plastic', need: [1.3, 2.7, 3.9],
    meshes: [bumperF.box, ...bumperF.group.children], bumper: bumperF, center: centerOf(bumperF.box),
  });
  const bumperRParts = addPart({
    id: 'bumperR', label: '뒤범퍼', kind: 'plastic', need: [1.3, 2.7, 3.9],
    meshes: [bumperR.box, ...bumperR.group.children], bumper: bumperR, center: centerOf(bumperR.box),
  });
  const wheelParts = wheels.map((wheel, i) => addPart({
    id: `wheel${['FL', 'FR', 'RL', 'RR'][i]}`,
    label: `바퀴 ${['앞 왼쪽', '앞 오른쪽', '뒤 왼쪽', '뒤 오른쪽'][i]}`,
    kind: 'rubber', need: [1.3, 2.6, 3.9], meshes: [wheel.tire, wheel.rim, wheel.hub],
    wheel, dent: wheel.dent, center: centerOf(wheel.tire),
  }));
  const bodyPart = addPart({
    id: 'body', label: '차체', kind: 'car', need: [2.6, 5.2, 9.5],
    meshes: [bodyMesh, roof, tailBar, ...cabin.children], dent: bodyDent,
    center: new THREE.Vector3(0, 0.75, 0),
  });
  bodyPart.isBody = true;

  const meshToPart = new Map();
  for (const part of parts) {
    for (const mesh of part.meshes) if (mesh) meshToPart.set(mesh, part);
  }

  /* ------------------------------ 손상 처리 ------------------------------ */

  let time = 0;
  let stage = 0;
  let collapsed = false;
  let lastPart = null;
  let lastStageLabel = '';
  let wheelSag = { FL: 0, FR: 0, RL: 0, RR: 0 };

  const stageOfPart = (part) => {
    if (part.progress >= part.need[2]) return 3;
    if (part.progress >= part.need[1]) return 2;
    if (part.progress >= part.need[0]) return 1;
    return 0;
  };

  function damage() {
    let sum = 0;
    for (const part of parts) {
      const cap = part.need[part.need.length - 1];
      sum += clamp(part.progress, 0, cap) / cap;
    }
    return sum / parts.length;
  }

  function stageFromDamage() {
    const ratio = damage();
    let next = 0;
    if (ratio >= 0.06) next = 1;
    if (ratio >= 0.22) next = 2;
    if (ratio >= 0.45) next = 3;
    if (ratio >= 0.7) next = 4;
    return Math.max(stage, next);
  }

  function toast(message, kind = 'break') {
    document.dispatchEvent(new CustomEvent('afterbell:toast', { detail: { message, kind } }));
  }

  function setStage(next) {
    if (next <= stage) return;
    stage = next;
    document.dispatchEvent(new CustomEvent('afterbell:wreck-stage', {
      detail: { stage, label: WRECK_STAGES[stage], damage: Math.round(damage() * 100) },
    }));
    if (stage === 4) collapse();
  }

  function sound(kind, power, tool) {
    if (tool === 'fist') {
      sfx.punch?.();
      if (power > 1.6) sfx.smashCar?.();
      return;
    }
    if (tool === 'blaster') { sfx.blasterHit?.(); return; }
    if (tool === 'balloon') { sfx.splash?.(); return; }
    if (kind === 'glass') sfx.smashGlass?.();
    else if (kind === 'light') sfx.glassTap?.();
    else if (kind === 'rubber') sfx.smashRubber?.();
    else if (kind === 'plastic') sfx.smashBumper?.();
    else sfx.smashCar?.();
  }

  function paneCenter(pane) {
    const box3 = new THREE.Box3().setFromObject(pane);
    return box3.getCenter(new THREE.Vector3());
  }

  // 부위별 단계 연출
  function applyStage(part, local, localNormal, power) {
    lastPart = part;
    lastStageLabel = WRECK_STAGES[part.stage];
    const worldPoint = shell.localToWorld(local.clone());
    const worldNormal = localNormal.clone().applyQuaternion(shell.getWorldQuaternion(new THREE.Quaternion())).normalize();

    if (part.stage === 1) {
      dentAt(part, worldPoint, 0.035 + 0.02 * power, part.kind === 'glass' ? 0.2 : 0.34);
      if (part.kind === 'glass') decal(crackTextures[0], local, localNormal, 0.5, { opacity: 0.85 });
      else if (part.kind === 'light') decal(crackTextures[2], local, localNormal, 0.24, { opacity: 0.8 });
      else decal(scuffTextures[0], local, localNormal, 0.4);
      burst(worldPoint, worldNormal, 8, kindTint(part.kind), 0.7);
      sound(part.kind, power, part.tool);
      toast(`${icon(part)} ${part.label} · 외관 손상`);
    } else if (part.stage === 2) {
      dentAt(part, worldPoint, 0.05 + 0.03 * power, 0.4);
      if (part.kind === 'glass') decal(crackTextures[1], local, localNormal, 0.62, { opacity: 0.9 });
      else decal(scuffTextures[1], local, localNormal, 0.5);
      burst(worldPoint, worldNormal, 12, kindTint(part.kind), 0.95);
      sound(part.kind, power, part.tool);
      if (part.kind === 'glass') {
        shards(worldPoint, 3, 0xcfe8ff);
        toast(`🌫️ ${part.label}${JOSA(part.label, ['에', '에'])} 금이 번졌어요`);
      } else if (part.kind === 'light') {
        toast('💡 헤드라이트가 깜빡이기 시작했어요');
      } else if (part.kind === 'metal' && part.id === 'bonnet') {
        tween(0.4, p => { bonnet.rotation.x = -0.045 + 0.035 * p; });
        toast('🔧 보닛이 들썩여요');
      } else if (part.kind === 'metal') {
        tween(0.45, p => { part.door.hinge.rotation.y = part.door.baseY + part.door.side * -0.10 * p; });
        toast('🚪 문이 안쪽으로 찌그러졌어요');
      } else if (part.kind === 'plastic') {
        tween(0.5, p => {
          part.bumper.group.position.y = -0.09 * p;
          part.bumper.group.rotation.x = 0.2 * p;
        });
        toast('🪛 범퍼가 축 처졌어요');
      } else if (part.kind === 'rubber') {
        tween(0.5, p => { part.wheel.wheel.scale.set(1.06, 0.8, 1.06); });
        part.wheel.wobble = 1;
        wheelSag[part.id.slice(5)] = 0.06;
        toast('🛞 바퀴가 펑크 나서 덜컹거려요');
      }
    } else if (part.stage >= 3) {
      detachStage(part, worldPoint, worldNormal, power);
    }
  }

  function detachStage(part, worldPoint, worldNormal, power) {
    if (part.kind === 'glass') {
      part.pane.visible = false;
      part.done = true;
      shards(worldPoint, 16, 0xd6ecff);
      burst(worldPoint, worldNormal, 18, [0.78, 0.94, 1], 1.3);
      sfx.smashSiliconBreak?.();
      if (!reduced) fx?.shake(0.16);
      toast(`💥 ${part.label}${JOSA(part.label, ['이', '가'])} 산산조각 났어요`);
      return;
    }
    if (part.kind === 'light') {
      part.lamp.lens.material = M.lensDead;
      part.lamp.glow.material.opacity = 0;
      part.done = true;
      detach(part.lamp.lens, { velocity: [0, 1.2, 1.4], spin: [5, 2, 4], radius: 0.05 });
      burst(worldPoint, worldNormal, 10, [1, 0.92, 0.7], 1);
      sfx.glassTap?.();
      if (!reduced) fx?.shake(0.12);
      toast(`💡 ${part.label}${JOSA(part.label, ['이', '가'])} 꺼지고 빠졌어요`);
      return;
    }
    if (part.id === 'bonnet') {
      part.done = true;
      bayGroup.visible = true;
      const hingeAt = shell.localToWorld(new THREE.Vector3(0, 1.06, 0.9));
      detach(bonnet, { velocity: [0, 2.2, -0.6], spin: [3.4, 0.6, 1.2], radius: 0.1 });
      burst(hingeAt, new THREE.Vector3(0, 1, 0), 14, [0.9, 0.85, 0.7], 1.5);
      sfx.smashBumper?.();
      if (!reduced) fx?.shake(0.3);
      toast('💥 보닛이 뜯겨 나갔어요');
      return;
    }
    if (part.id === 'doorL' || part.id === 'doorR') {
      if (!part.opened) {
        part.opened = true;
        const door = part.door;
        const target = door.baseY + door.side * -1.05;
        tween(0.55, p => {
          const ease = 1 - Math.pow(1 - p, 2.2);
          door.hinge.rotation.y = door.baseY + (target - door.baseY) * ease;
        }, () => { sfx.creak?.(); });
        burst(worldPoint, worldNormal, 10, [0.9, 0.86, 0.72], 1);
        if (!reduced) fx?.shake(0.2);
        toast(`🚪 ${part.label}${JOSA(part.label, ['이', '가'])} 벌어졌어요`);
        return;
      }
      part.done = true;
      detach(part.door.hinge, { velocity: [part.door.side * 1.6, 0.9, 0.4], spin: [1.4, 3.2, 1.0], radius: 0.14 });
      sfx.smashBumper?.();
      toast(`💥 ${part.label}${JOSA(part.label, ['이', '가'])} 떨어져 나갔어요`);
      return;
    }
    if (part.kind === 'plastic') {
      part.done = true;
      detach(part.bumper.group, {
        velocity: [rnd(-0.5, 0.5), 1.1, part.bumper.side * 1.9], spin: [3.2, rnd(-1, 1), 1.6], radius: 0.14,
      });
      sfx.smashBumper?.();
      if (!reduced) fx?.shake(0.34);
      toast(`💥 ${part.label}${JOSA(part.label, ['이', '가'])} 떨어졌어요`);
      return;
    }
    if (part.kind === 'rubber') {
      part.done = true;
      detach(part.wheel.wheel, {
        velocity: [part.wheel.sx * 1.4, 1.0, rnd(-0.6, 0.6)], spin: [2.6, 4.2, 1.8], radius: 0.3,
      });
      wheelSag[part.id.slice(5)] = 0.16;
      const corner = shell.localToWorld(part.center.clone());
      burst(corner, new THREE.Vector3(0, 1, 0), 14, [0.75, 0.75, 0.78], 1.2);
      sfx.smashRubberBreak?.();
      if (!reduced) fx?.shake(0.32);
      toast('🛞 바퀴가 빠지고 차가 주저앉았어요');
      return;
    }
    // 차체는 떨어지지 않고 더 눌린다
    dentAt(part, worldPoint, 0.07, 0.5);
    burst(worldPoint, worldNormal, 14, [1, 0.78, 0.4], 1.2);
    sfx.smashMetalBreak?.();
    if (!reduced) fx?.shake(0.3);
  }

  function dentAt(part, worldPoint, amount, radius) {
    if (!part?.dent) return;
    const local = part.dent.mesh.worldToLocal(worldPoint.clone());
    // 패널 두께를 뚫지 않도록 한 번에 들어가는 깊이를 제한한다.
    part.dent.dent(local, Math.min(0.055, Math.max(0.012, amount)), radius);
  }

  function kindTint(kind) {
    if (kind === 'glass') return [0.72, 0.94, 1];
    if (kind === 'light') return [1, 0.95, 0.75];
    if (kind === 'rubber') return [0.62, 0.62, 0.64];
    if (kind === 'plastic') return [0.9, 0.86, 0.74];
    return [1, 0.78, 0.38];
  }

  function icon(part) {
    if (part.kind === 'glass') return '🔍';
    if (part.kind === 'light') return '💡';
    if (part.kind === 'rubber') return '🛞';
    if (part.id === 'bonnet') return '🔧';
    if (part.kind === 'metal') return '🚪';
    return '🪛';
  }

  function addWet(local, localNormal) {
    const mark = new THREE.Mesh(
      new THREE.PlaneGeometry(0.74, 0.74),
      new THREE.MeshBasicMaterial({
        map: wetMap, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false,
        side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3,
      }),
    );
    mark.position.copy(local).addScaledVector(localNormal, 0.02);
    mark.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), localNormal.clone().normalize());
    mark.rotateZ(Math.random() * Math.PI * 2);
    mark.renderOrder = 3;
    shell.add(mark);
    wetMarks.push({ mesh: mark, life: 4.6 });
    while (wetMarks.length > 8) {
      const oldest = wetMarks.shift();
      oldest.mesh.parent?.remove(oldest.mesh);
    }
  }

  /* ------------------------------- 붕괴 ------------------------------- */

  const baseTilt = { x: 0, z: 0 };
  let revealed = false;
  const fireGlow = new THREE.PointLight(0xff7a2e, 0, 6, 2);
  fireGlow.position.set(0, 0.7, 0);
  group.add(fireGlow);

  // 예약 실행 — 부품이 시차를 두고 떨어져 나가도록
  function after(delay, run) {
    tween(Math.max(0.02, delay), () => {}, run);
  }

  // 껍데기를 걷어 내고 바닥 섀시와 그을린 자국만 남긴다.
  function revealChassis() {
    if (revealed) return;
    revealed = true;
    const at = shell.localToWorld(new THREE.Vector3(0, 0.7, 0));
    burst(at, new THREE.Vector3(0, 1, 0), 30, [0.55, 0.5, 0.44], 1.5);
    if (!reduced) { fx?.shake(0.5); try { navigator.vibrate?.(30); } catch {} }
    sfx.smashMetalBreak?.();
    shell.visible = false;
    bodyPart.done = true;
    bodyPart.stage = 3;
    chassis.visible = true;
    groundScorch.visible = true;
    fireGlow.intensity = 16;
    for (let i = 0; i < 16; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.5;
      puff(Math.cos(a) * r, rnd(0.35, 0.85), Math.sin(a) * r * 1.9, rnd(0.9, 1.9), rnd(1.6, 2.9));
    }
    toast('🛠️ 차체가 납작하게 으스러지고, 바닥 섀시와 그을린 자국만 남았어요');
    after(0.25, () => burst(shell.localToWorld(new THREE.Vector3(0, 0.4, 0)), new THREE.Vector3(0, 1, 0), 10, [1, 0.52, 0.2], 0.9));
    after(0.7, () => burst(shell.localToWorld(new THREE.Vector3(0.2, 0.35, -0.4)), new THREE.Vector3(0, 1, 0), 8, [1, 0.45, 0.16], 0.7));
  }

  function collapse() {
    if (collapsed) return;
    collapsed = true;
    stage = 4;
    document.dispatchEvent(new CustomEvent('afterbell:wreck-stage', {
      detail: { stage: 4, label: WRECK_STAGES[4], damage: Math.round(damage() * 100) },
    }));
    sfx.collapse?.();
    const origin = shell.localToWorld(new THREE.Vector3(0, 1.05, 0));
    burst(origin, new THREE.Vector3(0, 1, 0), 46, [1, 0.76, 0.42], 2.1);
    fx?.flash(origin, 1.6);
    if (!reduced) {
      fx?.shake(1.05);
      try { navigator.vibrate?.([32, 60, 40, 50, 60]); } catch {}
    }

    // 1) 유리 네 장 모두 산산조각 — 파편이 사방으로
    for (const part of [windshieldPart, rearGlassPart, glassLPart, glassRPart]) {
      if (part.done) continue;
      part.done = true;
      part.stage = 3;
      part.pane.visible = false;
      const spot = paneCenter(part.pane);
      shards(spot, 22, 0xd8ecff);
      burst(spot, new THREE.Vector3(0, 1, 0), 16, [0.78, 0.94, 1], 1.3);
    }
    sfx.smashSiliconBreak?.();

    // 2) 바퀴 네 개 — 시차를 두고 튕겨 나가 바닥을 굴러간다
    wheelParts.forEach((part, i) => {
      if (part.done) return;
      part.done = true;
      part.stage = 3;
      const wheel = part.wheel;
      const corner = shell.localToWorld(part.center.clone());
      after(0.04 + i * 0.09, () => {
        detach(wheel.wheel, {
          velocity: [wheel.sx * 3.3, 2.6, wheel.sz * 1.4 + rnd(-0.6, 0.6)],
          spin: [5.5, 3.4, 4.6], radius: 0.375,
        });
        burst(corner, new THREE.Vector3(0, 1, 0), 14, [0.78, 0.78, 0.8], 1.2);
        sfx.smashRubberBreak?.();
      });
    });

    // 3) 문 · 범퍼 · 보닛 · 헤드라이트 — 남은 부품 전부 날아간다
    doorParts.forEach((part, i) => {
      if (part.done) return;
      part.done = true;
      part.stage = 3;
      const door = part.door;
      after(0.1 + i * 0.1, () => {
        if (door.hinge.parent === shell) {
          detach(door.hinge, {
            velocity: [door.side * (2.6 + rnd(0, 0.8)), 1.9, rnd(0.4, 1.6)],
            spin: [2.4, 3.8, 1.8], radius: 0.16,
          });
        }
        burst(shell.localToWorld(part.center.clone()), new THREE.Vector3(door.side, 0.4, 0), 14, [0.9, 0.86, 0.72], 1.4);
        sfx.smashBumper?.();
      });
    });
    for (const part of [bumperFParts, bumperRParts]) {
      if (part.done) continue;
      part.done = true;
      part.stage = 3;
      const bumper = part.bumper;
      after(0.14 + (bumper.side > 0 ? 0 : 0.08), () => {
        detach(bumper.group, {
          velocity: [rnd(-0.7, 0.7), 1.7, bumper.side * 3.1],
          spin: [3.4, rnd(-1.4, 1.4), 2.2], radius: 0.18,
        });
        burst(shell.localToWorld(part.center.clone()), new THREE.Vector3(0, 0.4, bumper.side), 14, [0.9, 0.86, 0.74], 1.4);
        sfx.smashBumper?.();
      });
    }
    if (!bonnetPart.done) {
      bonnetPart.done = true;
      bonnetPart.stage = 3;
      bayGroup.visible = true;
      after(0.22, () => {
        detach(bonnet, { velocity: [0, 2.8, -2.2], spin: [3.8, 0.9, 2.4], radius: 0.12 });
        burst(shell.localToWorld(new THREE.Vector3(0, 1.2, 1.5)), new THREE.Vector3(0, 1, 0), 18, [0.9, 0.85, 0.7], 1.5);
        sfx.smashBumper?.();
      });
    }
    for (const part of headParts) {
      if (part.done) continue;
      part.done = true;
      part.stage = 3;
      part.lamp.lens.material = M.lensDead;
      part.lamp.glow.material.opacity = 0;
      const lens = part.lamp.lens;
      const side = part.lamp.side;
      after(0.08, () => detach(lens, { velocity: [side * 1.6, 1.8, 2.0], spin: [5, 2.4, 4], radius: 0.05 }));
    }

    // 4) 지붕·필러가 와다닥 납작하게 으스러지고 옆면도 크게 찌그러진다
    roofDent.dent(new THREE.Vector3(0, 0, 0), 0.14, 0.8);
    for (let i = 0; i < 5; i += 1) {
      bodyDent.dent(new THREE.Vector3(rnd(-0.75, 0.75), rnd(0.25, 0.8), rnd(-1.7, 1.8)), 0.08, 0.46);
    }
    // 바닥으로 퍼지는 먼지 고리 — 붕괴의 무게를 보여 준다
    const dust = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.15, 44),
      new THREE.MeshBasicMaterial({ color: 0x8d8276, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }),
    );
    dust.rotation.x = -Math.PI / 2;
    dust.position.y = 0.05;
    group.add(dust);
    tween(reduced ? 0.02 : 1.15, p => {
      dust.scale.setScalar(1 + p * 4.4);
      dust.material.opacity = 0.5 * (1 - p);
    }, () => { group.remove(dust); dust.geometry.dispose(); dust.material.dispose(); });
    // 네 모서리에서 튀는 파편
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      shards(shell.localToWorld(new THREE.Vector3(sx * 0.8, 0.9, sz * 1.5)), 7, 0xc8d2da);
    }
    tween(reduced ? 0.02 : 1.55, p => {
      const ease = 1 - Math.pow(1 - p, 2.4);
      roof.position.y = 1.598 - 0.63 * ease;
      roof.scale.y = 1 - 0.84 * ease;
      roof.rotation.x = 0.05 * ease;
      roof.rotation.z = 0.1 * ease;
      cabin.scale.y = 1 - 0.55 * ease;
      shell.scale.y = 1 - 0.36 * ease;
      shell.scale.x = 1 - 0.07 * ease;
      shell.scale.z = 1 - 0.05 * ease;
      shell.position.y = -0.16 * ease;
      shell.rotation.z = baseTilt.z + 0.055 * ease;
      shell.rotation.x = baseTilt.x - 0.032 * ease;
      interior.scale.y = 1 - 0.45 * ease;
    }, revealChassis);

    toast('💥 폐차가 최종 붕괴! 바퀴·문·범퍼·지붕이 전부 날아가고 있어요 — 🔄 다시 채우기로 되살릴 수 있어요');
  }

  /* ------------------------------- 타격 ------------------------------- */

  function pickPart(mesh) {
    let part = mesh ? meshToPart.get(mesh) : null;
    if (part && !part.done) return part;
    if (part && part.done) return bodyPart;
    return bodyPart;
  }

  function strike({ point, normal, mesh, power = 1, tool = 'fist' }) {
    if (collapsed) return { kind: 'done', stage, label: WRECK_STAGES[stage] };
    let part = pickPart(mesh);
    if (part.done) part = bodyPart;
    const local = shell.worldToLocal(point.clone());
    const localNormal = normal.clone().applyQuaternion(shell.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();

    // 흔들림 방지: 같은 부위를 연타해도 파편이 쌓이지 않게 소량만
    const gain = clamp(part.gain * (tool === 'hammer' ? 1.15 : tool === 'balloon' ? 0.55 : 1), 0.2, 3);
    part.progress += power * gain;
    part.hitCount += 1;
    part.tool = tool;

    // 물풍선은 유리에 물자국을 남긴다
    if (tool === 'balloon') {
      addWet(local, localNormal);
      burst(shell.localToWorld(local.clone()), localNormal, 14, [0.62, 0.85, 1], 0.9);
      sfx.splash?.();
      if (!reduced) fx?.shake(0.05);
    } else if (tool === 'blaster') {
      burst(shell.localToWorld(local.clone()), localNormal, 7, [0.85, 1, 0.75], 0.55);
      sfx.blasterHit?.();
    } else {
      if (part.dent && !part.isBody) {
        dentAt(part, shell.localToWorld(local.clone()), (tool === 'hammer' ? 0.045 : 0.028) * clamp(power, 0.6, 1.7), tool === 'hammer' ? 0.42 : 0.3);
      }
      if (part.kind === 'glass' && part.hitCount % 2 === 1) {
        decal(crackTextures[part.hitCount % 3], local, localNormal, 0.3 + power * 0.08, { opacity: 0.7 });
      } else if (part.kind !== 'glass') {
        decal(scuffTextures[part.hitCount % 2], local, localNormal, 0.28 + power * 0.05, { opacity: 0.6 });
      }
      burst(shell.localToWorld(local.clone()), localNormal, 6 + Math.round(power * 3), kindTint(part.kind), 0.55 + power * 0.2);
      sound(part.kind, power, tool);
      if (tool === 'hammer' && power > 1.9 && !reduced) fx?.shake(0.22);
    }

    const nextStage = stageOfPart(part);
    if (nextStage > part.stage) {
      part.stage = nextStage;
      applyStage(part, local, localNormal, power);
    } else if (part.opened && !part.done && part.progress >= part.need[3]) {
      // 벌어진 문을 더 때리면 경첩에서 떨어져 나간다.
      detachStage(part, shell.localToWorld(local.clone()), localNormal, power);
    }
    setStage(stageFromDamage());

    const result = {
      kind: part.stage === 3 && part.done ? 'detach' : 'hit',
      part: part.id,
      label: part.label,
      stage: part.stage,
      carStage: stage,
      carLabel: WRECK_STAGES[stage],
      damage: damage(),
      done: part.done,
    };
    if (collapsed) result.kind = 'collapse';
    return result;
  }

  function nearestPartTo(point) {
    let best = null;
    let bestDistance = Infinity;
    for (const part of parts) {
      if (part.done) continue;
      const world = shell.localToWorld(part.center.clone());
      const distance = world.distanceTo(point);
      if (distance < bestDistance) { bestDistance = distance; best = part; }
    }
    return best;
  }

  function nextTarget(fromX, fromZ) {
    let best = null;
    let bestDistance = Infinity;
    const from = new THREE.Vector3(fromX, 0.9, fromZ);
    for (const part of parts) {
      if (part.done) continue;
      const world = shell.localToWorld(part.center.clone());
      const distance = Math.hypot(world.x - fromX, world.z - fromZ) + Math.abs(world.y - 0.9) * 0.4;
      if (distance < bestDistance) { bestDistance = distance; best = part; }
    }
    if (!best) return null;
    const world = shell.localToWorld(best.center.clone());
    const normal = new THREE.Vector3(from.x - world.x, 0.15, from.z - world.z).normalize();
    const point = world.clone().addScaledVector(normal, 0.28);
    return { part: best, point, normal, mesh: best.meshes[0] };
  }

  /* ------------------------------- 업데이트 ------------------------------- */

  function update(dt) {
    time += dt;
    for (let i = tweens.length - 1; i >= 0; i -= 1) {
      const animation = tweens[i];
      if (animation.delay > 0) {
        animation.delay -= dt;
        continue;
      }
      animation.t += dt;
      const p = Math.min(1, animation.t / animation.duration);
      animation.step(p);
      if (p >= 1) { tweens.splice(i, 1); animation.done?.(); }
    }
    if (fireGlow.intensity > 0) fireGlow.intensity = Math.max(0, fireGlow.intensity - dt * 5.5);
    for (let i = puffs.length - 1; i >= 0; i -= 1) {
      const cloud = puffs[i];
      cloud.life -= dt;
      cloud.sprite.position.y += cloud.vy * dt;
      cloud.sprite.scale.addScalar(cloud.grow * dt);
      cloud.sprite.material.opacity = 0.5 * Math.max(0, cloud.life / cloud.max);
      if (cloud.life <= 0) {
        group.remove(cloud.sprite);
        cloud.sprite.material.dispose();
        puffs.splice(i, 1);
      }
    }

    // 헤드라이트 — 손상되면 깜빡이고, 빠지면 꺼진다.
    for (const lamp of headlights) {
      const part = headParts.find(item => item.lamp === lamp);
      if (!part) continue;
      if (part.done) {
        lamp.glow.material.opacity = 0;
        continue;
      }
      if (part.stage === 0) {
        lamp.glow.material.opacity = 0.18 + Math.sin(time * 2 + lamp.seed) * 0.03;
        lamp.lensMat.color.setHex(0xf2fbff);
        continue;
      }
      const rate = part.stage === 1 ? 9 : 22;
      const on = Math.sin(time * rate + lamp.seed) > (part.stage === 1 ? -0.55 : 0.35);
      lamp.lensMat.color.setHex(on ? 0xf2fbff : 0x6f7d86);
      lamp.glow.material.opacity = on ? 0.5 : 0.02;
    }

    // 펑크 난 바퀴는 축에서 덜컹거린다.
    for (const wheel of wheels) {
      if (!wheel.wobble) continue;
      wheel.wheel.rotation.x = Math.sin(time * 17 + wheel.sx + wheel.sz) * 0.06 * wheel.wobble;
      wheel.wheel.rotation.z = Math.sin(time * 13 + wheel.sz) * 0.03 * wheel.wobble;
    }

    // 바퀴 펑크·탈락 → 그 코너가 내려앉는다.
    const sag = wheelSag;
    const targetZ = ((sag.FL + sag.RL) - (sag.FR + sag.RR)) * 0.22;
    const targetX = ((sag.FL + sag.FR) - (sag.RL + sag.RR)) * 0.18;
    baseTilt.z = damp(baseTilt.z, targetZ, 6, dt);
    baseTilt.x = damp(baseTilt.x, targetX, 6, dt);
    if (!collapsed) {
      shell.rotation.z = baseTilt.z;
      shell.rotation.x = baseTilt.x;
    }

    for (const mark of wetMarks) {
      mark.life -= dt;
      mark.mesh.material.opacity = clamp(mark.life / 2.2, 0, 1) * 0.85;
      if (mark.life <= 0) {
        mark.mesh.parent?.remove(mark.mesh);
        mark.mesh.geometry.dispose();
        mark.mesh.material.dispose();
      }
    }
    for (let i = wetMarks.length - 1; i >= 0; i -= 1) if (wetMarks[i].life <= 0) wetMarks.splice(i, 1);
  }

  /* ------------------------------- 되돌리기 ------------------------------- */

  function reset() {
    for (const part of parts) {
      part.progress = 0;
      part.stage = 0;
      part.done = false;
      part.opened = false;
      part.hitCount = 0;
      part.tool = null;
    }
    stage = 0;
    collapsed = false;
    revealed = false;
    lastPart = null;
    wheelSag = { FL: 0, FR: 0, RL: 0, RR: 0 };
    baseTilt.x = 0;
    baseTilt.z = 0;
    shell.position.set(0, 0, 0);
    shell.rotation.set(0, 0, 0);
    shell.scale.set(1, 1, 1);
    shell.visible = true;
    roof.scale.set(1, 1, 1);
    cabin.scale.set(1, 1, 1);
    interior.scale.set(1, 1, 1);
    chassis.visible = false;
    groundScorch.visible = false;
    fireGlow.intensity = 0;
    for (const cloud of puffs) { group.remove(cloud.sprite); cloud.sprite.material.dispose(); }
    puffs.length = 0;
    tweens.length = 0;
    bodyDent.reset();
    roofDent.reset();
    bonnetDent.reset();
    for (const door of doors) { door.dent.reset(); door.hinge.rotation.y = door.baseY; }
    for (const wheel of wheels) {
      wheel.dent.reset();
      wheel.wheel.scale.set(1, 1, 1);
      wheel.wheel.rotation.set(0, 0, 0);
      wheel.wobble = 0;
    }
    bonnet.rotation.x = -0.045;
    bayGroup.visible = false;
    roof.rotation.set(0, 0, 0);
    roof.position.set(0, 1.598, -0.235);
    for (const lamp of headlights) {
      lamp.lensMat.color.setHex(0xf2fbff);
      lamp.lens.material = lamp.lensMat;
      lamp.lens.visible = true;
      lamp.glow.material.opacity = 0.18;
      if (lamp.lens.parent !== shell) shell.add(lamp.lens);
    }
    for (const bumper of bumpers) {
      bumper.group.position.set(0, 0, 0);
      bumper.group.rotation.set(0, 0, 0);
    }
    for (const pane of [windshield, rearGlass, glassL, glassR]) pane.visible = true;
    const restored = new Set();
    for (const [object, home] of homes) {
      if (home.parent) home.parent.add(object);
      object.position.copy(home.position);
      object.quaternion.copy(home.quaternion);
      object.visible = home.visible;
      restored.add(object);
    }
    homes.clear();
    for (const item of debris) if (!restored.has(item)) item.parent?.remove(item);
    debris.length = 0;
    for (const item of decals) {
      item.parent?.remove(item);
      item.geometry.dispose();
      item.material.dispose();
    }
    decals.length = 0;
    for (const mark of wetMarks) {
      mark.mesh.parent?.remove(mark.mesh);
      mark.mesh.geometry.dispose();
      mark.mesh.material.dispose();
    }
    wetMarks.length = 0;
    document.dispatchEvent(new CustomEvent('afterbell:wreck-stage', {
      detail: { stage: 0, label: WRECK_STAGES[0], damage: 0 },
    }));
  }

  const hitMeshes = [];
  for (const part of parts) {
    for (const mesh of part.meshes) if (mesh && !hitMeshes.includes(mesh)) hitMeshes.push(mesh);
  }

  function localDistance(x, z) {
    const local = shell.worldToLocal(new THREE.Vector3(x, 0.9, z));
    const dx = Math.max(0, Math.abs(local.x) - 0.98);
    const dz = Math.max(0, Math.abs(local.z) - 2.42);
    return Math.hypot(dx, dz);
  }

  return {
    group,
    label: 'Model Y 폐차',
    kind: 'car',
    size: { w: 1.96, d: 4.82, h: 1.72 },
    localDistance,
    parts,
    hitMeshes,
    meshToPart,
    strike,
    update,
    reset,
    damage,
    stage: () => stage,
    stageLabel: () => WRECK_STAGES[stage],
    collapsed: () => collapsed,
    hits: () => parts.reduce((sum, part) => sum + part.hitCount, 0),
    nextTarget,
    info: () => ({
      stage,
      label: WRECK_STAGES[stage],
      damage: Number(damage().toFixed(3)),
      collapsed,
      chassis: chassis.visible,
      shell: shell.visible,
      parts: parts.map(part => ({
        id: part.id, label: part.label, stage: part.stage, progress: Number(part.progress.toFixed(2)), done: part.done,
      })),
    }),
    partScreen: (id) => {
      const part = parts.find(item => item.id === id);
      if (!part) return null;
      const world = shell.localToWorld(part.center.clone());
      return world;
    },
  };
}
