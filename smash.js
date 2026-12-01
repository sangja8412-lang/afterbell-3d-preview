// 부수기 모드 — 파쇄 공간(3D)과 방마다 다른 부수는 물건·타격 연출.
// 파괴 상태는 이 모듈이 만든 지오메트리에만 남는다. 방 상태·예약·커피·배지 저장은 건드리지 않는다.

import { sfx } from './audio.js?v=20261201a';
import { makeModelYKit } from './rooms.js?v=20261201a';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const Y_AXIS = { x: 0, y: 1, z: 0 };

export const SMASH_SPACES = {
  IREN: {
    title: '아이렌 파쇄장',
    targets: '폐서버 랙 · 모니터',
    tip: '랙 문을 눌러 찌그러뜨려 보세요. 다 부수면 팬과 부품이 와르르 떨어져요.',
    accent: '#7ef0d2',
    span: 2.75,
    pad: 0.45,
    view: { target: { x: 0.0, y: 1.0, z: 0 }, yaw: Math.PI + 0.05, pitch: 0.12, distance: 4.6 },
  },
  SOXL: {
    title: '웨이퍼 파쇄장',
    targets: '불량 웨이퍼 · 빈 카세트',
    tip: '웨이퍼를 눌러 금을 퍼뜨려 보세요. 마지막엔 얇은 조각으로 쨍 하고 깨져요.',
    accent: '#d9b8ff',
    span: 2.6,
    pad: 0.5,
    view: { target: { x: 0.0, y: 0.92, z: 0 }, yaw: Math.PI - 0.04, pitch: 0.1, distance: 4.3 },
  },
  TSLA: {
    title: '테슬라 폐차장',
    targets: '폐차된 Model Y · 폐충전기',
    tip: '차체를 눌러 움푹 들어가게 하세요. 다 부수면 범퍼가 툭 떨어져요.',
    accent: '#ffba8c',
    span: 3.7,
    pad: 2.0,
    view: { target: { x: 0.05, y: 0.85, z: 0 }, yaw: Math.PI - 0.09, pitch: 0.17, distance: 5.9 },
  },
};

/* ------------------------------- 공용 도구 ------------------------------- */

function canvasTexture(THREE, width, height, draw, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (options.clamp) texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  if (options.repeat) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(options.repeat[0], options.repeat[1]);
  }
  texture.anisotropy = 4;
  return texture;
}

function grunge(ctx, w, h, count, alpha, light = 0) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = Math.random() * 2.6 + 0.4;
    ctx.fillStyle = light ? `rgba(255,255,255,${alpha * Math.random()})` : `rgba(0,0,0,${alpha * Math.random()})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function floorTexture(THREE) {
  return canvasTexture(THREE, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#2a2f33';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 24; i++) {
      ctx.fillRect(Math.random() * w, Math.random() * h, 40 + Math.random() * 120, 2);
    }
    for (let i = 0; i < 18; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 26 + Math.random() * 90;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${60 + Math.random() * 40},${40 + Math.random() * 20},${20 + Math.random() * 14},0.16)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= w; i += 256) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    grunge(ctx, w, h, 2600, 0.2);
    grunge(ctx, w, h, 900, 0.05, 1);
  }, { repeat: [4, 4] });
}

function wallTexture(THREE) {
  return canvasTexture(THREE, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#2b343a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(150,172,184,${0.03 + Math.random() * 0.06})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 26, 90 + Math.random() * 260);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    for (let x = 0; x < w; x += 128) {
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    grunge(ctx, w, h, 1400, 0.16);
  }, { repeat: [3, 1] });
}

function hazardTexture(THREE) {
  return canvasTexture(THREE, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d8ab2c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#15161a';
    ctx.lineWidth = 0;
    for (let i = -h; i < w + h; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 32, 0);
      ctx.lineTo(i + 32 + h, h);
      ctx.lineTo(i + h, h);
      ctx.closePath();
      ctx.fill();
    }
    grunge(ctx, w, h, 700, 0.4);
  }, { repeat: [6, 1] });
}

function sparkSprite(THREE) {
  return canvasTexture(THREE, 64, 64, (ctx, w, h) => {
    const glow = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.34, 'rgba(255,236,200,0.72)');
    glow.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }, { clamp: true });
}

function labelSprite(THREE, text, { color = '#e8fbff', edge = 'rgba(126,240,210,0.75)', width = 300, height = 76 } = {}) {
  const texture = canvasTexture(THREE, width, height, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(8,16,20,0.86)';
    const r = 16;
    ctx.beginPath();
    ctx.moveTo(r, 0); ctx.lineTo(w - r, 0); ctx.quadraticCurveTo(w, 0, w, r);
    ctx.lineTo(w, h - r); ctx.quadraticCurveTo(w, h, w - r, h);
    ctx.lineTo(r, h); ctx.quadraticCurveTo(0, h, 0, h - r);
    ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 1);
  }, { clamp: true });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set((width / height) * 0.42, 0.42, 1);
  return sprite;
}

function box(parent, THREE, w, h, d, material, x, y, z, options = {}) {
  const geometry = new THREE.BoxGeometry(w, h, d, options.segments?.[0] ?? 1, options.segments?.[1] ?? 1, options.segments?.[2] ?? 1);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  mesh.castShadow = options.cast ?? true;
  mesh.receiveShadow = options.receive ?? true;
  parent.add(mesh);
  return mesh;
}

// 문·차체 패널처럼 면이 넓은 메시를 맞은 자리 기준으로 움푹 눌러 넣는다.
function makeDentable(mesh, { radius = 0.3, depth = 0.045 } = {}) {
  const geometry = mesh.geometry;
  const rest = Float32Array.from(geometry.attributes.position.array);
  const normals = Float32Array.from(geometry.attributes.normal.array);
  return {
    mesh,
    dent(localPoint, amount = depth, r = radius) {
      const position = geometry.attributes.position;
      const array = position.array;
      for (let i = 0; i < position.count; i++) {
        const x = array[i * 3];
        const y = array[i * 3 + 1];
        const z = array[i * 3 + 2];
        const distance = Math.hypot(x - localPoint.x, y - localPoint.y, z - localPoint.z);
        if (distance >= r) continue;
        const weight = Math.pow(1 - distance / r, 2);
        array[i * 3] -= normals[i * 3] * amount * weight;
        array[i * 3 + 1] -= normals[i * 3 + 1] * amount * weight;
        array[i * 3 + 2] -= normals[i * 3 + 2] * amount * weight;
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    },
    rest() {
      geometry.attributes.position.array.set(rest);
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    },
  };
}

// 차체처럼 되돌릴 수 없는 면에는 맞은 자리에 움푹 들어간 자국을 붙인다.
// 표면에 살짝 띄운 반투명 판이라 어느 각도에서도 찌그러진 자리가 보인다.
function dentTexture(THREE) {
  return canvasTexture(THREE, 128, 128, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w * 0.5, h * 0.52, 2, w * 0.5, h * 0.5, w / 2);
    gradient.addColorStop(0, 'rgba(6,9,12,0.62)');
    gradient.addColorStop(0.42, 'rgba(10,14,18,0.5)');
    gradient.addColorStop(0.72, 'rgba(24,30,36,0.28)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    ctx.fill();
    // 펴인 판의 아래쪽에 거스러진 빛
    ctx.strokeStyle = 'rgba(214,232,244,0.2)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.5, w * 0.31, Math.PI * 0.12, Math.PI * 0.62);
    ctx.stroke();
  }, { clamp: true });
}

function dentPatch(THREE, parent, point, normal, size, texture) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size * 2, size * 2 * 0.82),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.88 }),
  );
  mesh.position.copy(point).addScaledVector(normal, 0.01);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
  mesh.rotateZ(Math.random() * Math.PI * 2);
  mesh.renderOrder = 2;
  parent.add(mesh);
  return mesh;
}

// 금이 퍼지는 표면 — 캔버스에 금을 그려 텍스처를 갱신한다.
function crackSurface(THREE, size, drawBase) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  drawBase(ctx, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return {
    canvas,
    ctx,
    texture,
    crack(u, v, { lines = 5, spread = 0.5 } = {}) {
      const x0 = u * size;
      const y0 = (1 - v) * size;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(170,240,255,0.85)';
      ctx.shadowBlur = 5;
      for (let i = 0; i < lines; i++) {
        let angle = Math.random() * Math.PI * 2;
        let x = x0;
        let y = y0;
        const reach = size * spread * (0.4 + Math.random() * 0.7);
        let travelled = 0;
        ctx.beginPath();
        ctx.moveTo(x, y);
        while (travelled < reach) {
          const step = size * (0.018 + Math.random() * 0.03);
          angle += (Math.random() - 0.5) * 0.85;
          x += Math.cos(angle) * step;
          y += Math.sin(angle) * step;
          travelled += step;
          ctx.lineWidth = Math.max(0.7, 2.1 * (1 - travelled / reach));
          ctx.strokeStyle = `rgba(236,250,255,${0.55 + Math.random() * 0.4})`;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
      texture.needsUpdate = true;
    },
  };
}

/* ------------------------------- 불꽃·파편 ------------------------------- */

function createSparks(THREE, parent) {
  const COUNT = 240;
  const positions = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  const velocities = new Float32Array(COUNT * 3);
  const life = new Float32Array(COUNT);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 0.055, map: sparkSprite(THREE), vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, opacity: 0.96,
  }));
  points.frustumCulled = false;
  points.renderOrder = 4;
  parent.add(points);
  let cursor = 0;

  function burst(origin, normal, count, color) {
    for (let i = 0; i < count; i++) {
      const idx = cursor;
      cursor = (cursor + 1) % COUNT;
      positions[idx * 3] = origin.x + (Math.random() - 0.5) * 0.1;
      positions[idx * 3 + 1] = origin.y + (Math.random() - 0.5) * 0.1;
      positions[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.1;
      const spread = 1.5;
      velocities[idx * 3] = normal.x * 1.1 + (Math.random() - 0.5) * spread;
      velocities[idx * 3 + 1] = normal.y * 1.1 + Math.random() * 1.9 + 0.5;
      velocities[idx * 3 + 2] = normal.z * 1.1 + (Math.random() - 0.5) * spread;
      life[idx] = 0.32 + Math.random() * 0.5;
      colors[idx * 3] = color[0];
      colors[idx * 3 + 1] = color[1];
      colors[idx * 3 + 2] = color[2];
    }
    geometry.attributes.color.needsUpdate = true;
    geometry.attributes.position.needsUpdate = true;
  }

  function update(dt) {
    let dirty = false;
    for (let i = 0; i < COUNT; i++) {
      if (life[i] <= 0) continue;
      dirty = true;
      life[i] -= dt;
      velocities[i * 3 + 1] -= 6.2 * dt;
      positions[i * 3] += velocities[i * 3] * dt;
      positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
      positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
      if (positions[i * 3 + 1] < 0.02) {
        positions[i * 3 + 1] = 0.02;
        life[i] = 0;
      }
      if (life[i] <= 0) {
        colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
        geometry.attributes.color.needsUpdate = true;
      }
    }
    if (dirty) geometry.attributes.position.needsUpdate = true;
  }

  function clear() {
    life.fill(0);
    colors.fill(0);
    geometry.attributes.color.needsUpdate = true;
  }

  return { burst, update, clear };
}

function createDebrisField(THREE, parent) {
  const items = [];

  function fall(mesh, { velocity = [0, 1, 0], spin = [0, 0, 0], radius = 0.16 } = {}) {
    parent.attach(mesh);
    mesh.castShadow = true;
    items.push({
      mesh,
      velocity: new THREE.Vector3(velocity[0], velocity[1], velocity[2]),
      spin: new THREE.Vector3(spin[0], spin[1], spin[2]),
      radius,
      rest: false,
    });
  }

  function update(dt) {
    for (const item of items) {
      if (item.rest) continue;
      item.velocity.y -= 11.5 * dt;
      item.mesh.position.addScaledVector(item.velocity, dt);
      item.mesh.rotation.x += item.spin.x * dt;
      item.mesh.rotation.y += item.spin.y * dt;
      item.mesh.rotation.z += item.spin.z * dt;
      if (item.mesh.position.y < item.radius) {
        item.mesh.position.y = item.radius;
        if (Math.abs(item.velocity.y) < 1.4) {
          item.rest = true;
          item.velocity.set(0, 0, 0);
        } else {
          item.velocity.y = -item.velocity.y * 0.3;
          item.velocity.x *= 0.68;
          item.velocity.z *= 0.68;
          item.spin.multiplyScalar(0.55);
        }
      }
    }
  }

  function clear() {
    items.length = 0;
  }

  return { fall, update, clear, items };
}

/* -------------------------------- 파쇄 공간 -------------------------------- */

function buildShell(THREE, scene) {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 28),
    new THREE.MeshStandardMaterial({ map: floorTexture(THREE), color: 0xb6bec4, roughness: 0.66, metalness: 0.22 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const walls = new THREE.MeshStandardMaterial({ map: wallTexture(THREE), color: 0x9aa3a9, roughness: 0.85, metalness: 0.16 });
  // 카메라가 +z에서 -z를 보므로 뒤쪽 벽은 -z에 둔다.
  const back = new THREE.Mesh(new THREE.PlaneGeometry(28, 8), walls);
  back.position.set(0, 4, -6.4);
  group.add(back);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), walls);
    wall.position.set(side * 7.2, 4, 0);
    wall.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(wall);
  }
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 18),
    new THREE.MeshStandardMaterial({ color: 0x242a2e, roughness: 0.95, metalness: 0.1 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 4.5, 0);
  group.add(ceiling);

  // 위험 표시 테두리 — 파쇄 구역을 바닥에 그린다.
  const hazard = new THREE.MeshBasicMaterial({ map: hazardTexture(THREE), toneMapped: false, transparent: true, opacity: 0.42 });
  for (const def of [
    { w: 6.0, h: 0.3, x: 0, z: 2.05, r: 0 },
    { w: 6.0, h: 0.3, x: 0, z: -1.75, r: 0 },
    { w: 3.8, h: 0.3, x: -2.84, z: 0.15, r: Math.PI / 2 },
    { w: 3.8, h: 0.3, x: 2.84, z: 0.15, r: Math.PI / 2 },
  ]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(def.w, def.h), hazard);
    strip.rotation.set(-Math.PI / 2, 0, def.r);
    strip.position.set(def.x, 0.012, def.z);
    group.add(strip);
  }

  // 천장 조명
  const lampHousing = new THREE.MeshStandardMaterial({ color: 0x2f383e, roughness: 0.6, metalness: 0.5 });
  for (const def of [{ x: -2.1, z: -3.0 }, { x: 2.1, z: -4.2 }]) {
    box(group, THREE, 2.2, 0.18, 0.46, lampHousing, def.x, 4.28, def.z, { cast: false });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 0.3), new THREE.MeshBasicMaterial({ color: 0xa9bccb, toneMapped: false }));
    bar.position.set(def.x, 4.18, def.z);
    group.add(bar);
  }

  const sign = labelSprite(THREE, '파쇄장 · SMASH ZONE', { color: '#ffe3c6', edge: 'rgba(255,170,110,0.8)', width: 420, height: 84 });
  sign.scale.set(2.3, 0.46, 1);
  sign.position.set(0, 3.5, -6.1);
  group.add(sign);

  // 바닥 잡동사니 — 빈 파쇄장이 허전하지 않게.
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b5236, roughness: 0.85, metalness: 0.05 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x5d6770, roughness: 0.55, metalness: 0.6, envMapIntensity: 1.1 });
  for (const def of [{ x: -1.75, z: -1.3, r: 0.3 }, { x: 2.0, z: -1.6, r: -0.5 }]) {
    const pallet = new THREE.Group();
    pallet.position.set(def.x, 0, def.z);
    pallet.rotation.y = def.r;
    for (let i = 0; i < 3; i++) box(pallet, THREE, 1.0, 0.05, 0.14, wood, 0, 0.11, -0.32 + i * 0.32, { cast: false });
    for (let i = 0; i < 2; i++) box(pallet, THREE, 0.1, 0.1, 0.86, wood, -0.35 + i * 0.7, 0.05, 0, { cast: false });
    group.add(pallet);
  }
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.86, 16), steel);
  drum.position.set(2.35, 0.43, 0.6);
  drum.castShadow = true;
  group.add(drum);
  for (let i = 0; i < 9; i++) {
    const bit = box(group, THREE, 0.08 + Math.random() * 0.22, 0.05 + Math.random() * 0.06, 0.1 + Math.random() * 0.24, i % 3 === 0 ? wood : steel,
      (Math.random() - 0.5) * 4.6, 0.04, -1.6 + Math.random() * 3.4, { cast: false });
    bit.rotation.y = Math.random() * 3;
  }

  scene.add(group);
  return group;
}

function buildLights(THREE, scene) {
  scene.add(new THREE.HemisphereLight(0xdcecf7, 0x2a2420, 1.5));
  scene.add(new THREE.AmbientLight(0x46565f, 0.8));
  const key = new THREE.DirectionalLight(0xeef8ff, 2.0);
  key.position.set(4.5, 7.5, 5.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -6;
  key.shadow.camera.right = 6;
  key.shadow.camera.top = 6;
  key.shadow.camera.bottom = -6;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 28;
  key.shadow.bias = -0.0009;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const warm = new THREE.PointLight(0xffc890, 22, 11, 2);
  warm.position.set(-2.8, 2.6, 3.0);
  scene.add(warm);
  const cool = new THREE.PointLight(0xa8dcff, 20, 11, 2);
  cool.position.set(2.8, 2.4, 3.2);
  scene.add(cool);
  const rim = new THREE.PointLight(0xbfe4ff, 14, 10, 2);
  rim.position.set(0, 3.4, -2.2);
  scene.add(rim);
  return { key, warm, cool, rim };
}

/* ------------------------------ 아이렌 · 랙 ------------------------------ */

function buildIrenRack(ctx) {
  const { THREE, sparks, debris } = ctx;
  const group = new THREE.Group();
  group.position.set(0.42, 0, -0.42);
  group.rotation.y = 0.32;

  const metal = new THREE.MeshStandardMaterial({ color: 0x5c6870, roughness: 0.42, metalness: 0.55, envMapIntensity: 1.3 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x2b343a, roughness: 0.45, metalness: 0.7, envMapIntensity: 1.1 });
  const unitMat = new THREE.MeshStandardMaterial({ color: 0x1b2329, roughness: 0.55, metalness: 0.5 });

  const body = box(group, THREE, 1.06, 2.2, 0.04, new THREE.MeshStandardMaterial({ color: 0x2d353b, roughness: 0.8, metalness: 0.3 }), 0, 1.1, -0.44, { segments: [3, 6, 1] });
  const bodyDent = makeDentable(body, { radius: 0.34, depth: 0.05 });
  const sideL = box(group, THREE, 0.05, 2.2, 0.92, metal, -0.5, 1.1, 0, { segments: [1, 8, 4] });
  const sideR = box(group, THREE, 0.05, 2.2, 0.92, metal, 0.5, 1.1, 0, { segments: [1, 8, 4] });
  const sideDentL = makeDentable(sideL, { radius: 0.3, depth: 0.045 });
  const sideDentR = makeDentable(sideR, { radius: 0.3, depth: 0.045 });
  box(group, THREE, 1.12, 0.09, 0.98, trim, 0, 0.045, 0);
  box(group, THREE, 1.12, 0.08, 0.98, trim, 0, 2.18, 0);
  // 앞면 프레임 — 문이 떨어져 나가도 랙 모양이 남는다.
  box(group, THREE, 0.07, 2.2, 0.07, trim, -0.5, 1.1, 0.44);
  box(group, THREE, 0.07, 2.2, 0.07, trim, 0.5, 1.1, 0.44);
  box(group, THREE, 1.06, 0.07, 0.07, trim, 0, 2.15, 0.44);
  box(group, THREE, 1.06, 0.07, 0.07, trim, 0, 0.08, 0.44);

  // 문이 떨어졌을 때 드러나는 내부 유닛
  const interior = new THREE.Group();
  for (const railX of [-0.38, 0.38]) box(interior, THREE, 0.04, 1.9, 0.04, trim, railX, 1.1, 0.24, { cast: false });
  for (let i = 0; i < 9; i++) {
    box(interior, THREE, 0.8, 0.13, 0.68, unitMat, 0, 0.32 + i * 0.2, -0.06, { cast: false });
    const led = box(interior, THREE, 0.03, 0.03, 0.06, new THREE.MeshBasicMaterial({ color: 0x62e6ff, toneMapped: false }), 0.31, 0.32 + i * 0.2, 0.29, { cast: false });
    led.material.color.setHSL(0.5 + Math.random() * 0.12, 0.9, 0.6);
  }
  group.add(interior);

  // 팬 3개 — 마지막에 와르르 떨어질 부품
  const fans = [];
  const fanMat = new THREE.MeshStandardMaterial({ color: 0x6f7d86, roughness: 0.6, metalness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const fan = new THREE.Group();
    fan.position.set(0, 0.78 + i * 0.44, -0.06);
    fan.visible = false;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 22), trim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 12), fanMat);
    hub.rotation.x = Math.PI / 2;
    fan.add(ring, hub);
    const blades = new THREE.Group();
    for (let b = 0; b < 5; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.02, 0.06), fanMat);
      blade.position.set(0.08, 0, 0);
      blade.rotation.y = 0.5;
      blade.rotation.z = 0.2;
      const pivot = new THREE.Group();
      pivot.rotation.z = (b / 5) * Math.PI * 2;
      pivot.add(blade);
      blades.add(pivot);
    }
    fan.add(blades);
    fan.userData.blades = blades;
    group.add(fan);
    fans.push(fan);
  }

  // 손상 입는 랙 문
  const doorSurface = canvasTexture(THREE, 256, 512, (ctx2, w, h) => {
    ctx2.fillStyle = '#46545e';
    ctx2.fillRect(0, 0, w, h);
    ctx2.fillStyle = 'rgba(0,0,0,0.42)';
    for (let y = 6; y < h; y += 14) {
      for (let x = 6; x < w; x += 14) {
        ctx2.beginPath();
        ctx2.arc(x, y, 2.6, 0, Math.PI * 2);
        ctx2.fill();
      }
    }
    ctx2.strokeStyle = 'rgba(190,228,240,0.4)';
    ctx2.lineWidth = 4;
    ctx2.strokeRect(4, 4, w - 8, h - 8);
    grunge(ctx2, w, h, 400, 0.18);
  }, { clamp: true });
  const door = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 1.86, 14, 26),
    new THREE.MeshStandardMaterial({ map: doorSurface, color: 0xd2dee4, roughness: 0.42, metalness: 0.42, envMapIntensity: 1.4, side: THREE.DoubleSide }),
  );
  door.position.set(0, 1.12, 0.475);
  door.castShadow = true;
  group.add(door);
  const doorDent = makeDentable(door, { radius: 0.3, depth: 0.055 });

  const threshold = 9;
  let hits = 0;
  let broken = false;

  function hit(point, normal, mesh, uv) {
    if (broken) return { sound: 'none' };
    hits += 1;
    if (mesh === door) doorDent.dent(door.worldToLocal(point.clone()), 0.05 + Math.random() * 0.02, 0.28);
    else if (mesh === sideL) sideDentL.dent(sideL.worldToLocal(point.clone()), 0.04, 0.3);
    else if (mesh === sideR) sideDentR.dent(sideR.worldToLocal(point.clone()), 0.04, 0.3);
    else bodyDent.dent(body.worldToLocal(point.clone()), 0.03, 0.3);
    sparks.burst(point, normal, 10, [1, 0.72, 0.32]);
    sfx.smashMetal();
    if (hits >= threshold) {
      broken = true;
      breakApart(point, normal);
      return { sound: 'break' };
    }
    return { sound: 'hit' };
  }

  function breakApart(point, normal) {
    // 문이 앞으로 떨어지고, 팬·부품이 와르르
    const forward = new THREE.Vector3();
    group.getWorldDirection(forward);
    debris.fall(door, {
      velocity: [forward.x * 0.9, 0.6, forward.z * 0.9],
      spin: [1.6, Math.random() - 0.5, 2.4],
      radius: 0.42,
    });
    for (const fan of fans) {
      fan.visible = true;
      fan.userData.spin = 14;
    }
    ctx.animate(0.36, progress => {
      for (const fan of fans) fan.rotation.z = progress * 9;
    }, () => {
      for (const fan of fans) {
        debris.fall(fan, {
          velocity: [forward.x * (0.5 + Math.random() * 0.7), 0.4 + Math.random() * 0.5, forward.z * (0.3 + Math.random() * 0.6)],
          spin: [Math.random() * 3, Math.random() * 3, Math.random() * 3],
          radius: 0.18,
        });
        sparks.burst(fan.position.clone(), new THREE.Vector3(0, 1, 0), 8, [1, 0.78, 0.4]);
      }
      for (let i = 0; i < 10; i++) {
        const part = box(ctx.root, THREE, 0.1 + Math.random() * 0.2, 0.06 + Math.random() * 0.08, 0.16 + Math.random() * 0.2, unitMat,
          group.position.x + (Math.random() - 0.5) * 0.5, 0.6 + Math.random() * 1.0, group.position.z + 0.35);
        debris.fall(part, {
          velocity: [(Math.random() - 0.5) * 1.8 + forward.x * 0.5, 0.5 + Math.random(), Math.random() * 1.6],
          spin: [Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3],
          radius: 0.1,
        });
      }
      sparks.burst(new THREE.Vector3(group.position.x, 1.2, group.position.z + 0.4), new THREE.Vector3(0, 1, 0), 40, [1, 0.68, 0.28]);
      sfx.smashMetalBreak();
      ctx.flash(new THREE.Vector3(group.position.x, 1.3, group.position.z + 0.5), 1);
      ctx.shake(0.55);
    });
  }

  ctx.root.add(group);
  return {
    key: 'rack',
    label: '폐서버 랙',
    group,
    hitMeshes: [door, sideL, sideR],
    threshold,
    value: () => hits,
    hit,
    broken: () => broken,
  };
}

/* ----------------------------- 아이렌 · 모니터 ----------------------------- */

function buildIrenMonitor(ctx) {
  const { THREE, sparks, debris } = ctx;
  const group = new THREE.Group();
  group.position.set(-0.62, 0.74, 0.32);
  group.rotation.y = 0.46;

  const plastic = new THREE.MeshStandardMaterial({ color: 0xc3bba4, roughness: 0.68, metalness: 0.12 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b3136, roughness: 0.58, metalness: 0.35 });

  const body = box(group, THREE, 1.02, 0.8, 0.82, plastic, 0, 0, 0, { segments: [6, 5, 5] });
  const bodyDent = makeDentable(body, { radius: 0.34, depth: 0.05 });

  const face = crackSurface(THREE, 512, (ctx2, w, h) => {
    const gradient = ctx2.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#0d2b33');
    gradient.addColorStop(1, '#061418');
    ctx2.fillStyle = gradient;
    ctx2.fillRect(0, 0, w, h);
    ctx2.fillStyle = 'rgba(150,240,255,0.16)';
    ctx2.font = 'bold 34px system-ui, sans-serif';
    ctx2.fillText('RACK 04 · OFFLINE', 26, 150);
    ctx2.fillStyle = 'rgba(255,120,90,0.55)';
    ctx2.font = 'bold 26px system-ui, sans-serif';
    ctx2.fillText('NO SIGNAL', 26, 300);
    for (let y = 0; y < h; y += 4) {
      ctx2.fillStyle = 'rgba(0,0,0,0.18)';
      ctx2.fillRect(0, y, w, 1.4);
    }
  });
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.82, 0.6),
    new THREE.MeshBasicMaterial({ map: face.texture, toneMapped: false }),
  );
  screen.position.set(0, 0.02, 0.412);
  group.add(screen);

  // 받침대
  const stand = new THREE.Group();
  stand.position.set(0, -0.69, -0.02);
  box(stand, THREE, 0.26, 0.5, 0.26, dark, 0, 0.25, 0);
  box(stand, THREE, 0.68, 0.06, 0.52, dark, 0, -0.02, 0);
  group.add(stand);

  const threshold = 6;
  let hits = 0;
  let broken = false;

  function hit(point, normal, mesh, uv) {
    if (broken) return { sound: 'none' };
    hits += 1;
    if (mesh === screen && uv) {
      face.crack(uv.x, uv.y, { lines: 4, spread: 0.34 });
      sfx.smashGlass();
    } else {
      bodyDent.dent(body.worldToLocal(point.clone()), 0.045, 0.3);
      sparks.burst(point, normal, 10, [1, 0.72, 0.36]);
      sfx.smashMetal();
    }
    if (hits >= threshold) {
      broken = true;
      debris.fall(screen, { velocity: [0, 0.35, 0.5], spin: [2.4, 1.2, 1.8], radius: 0.2 });
      // 모니터는 뒤로 쓰러진다.
      ctx.animate(0.75, progress => {
        group.rotation.x = -progress * 1.15;
        group.position.y = 0.74 - progress * 0.2;
      });
      sfx.smashMetalBreak();
      ctx.flash(point, 0.8);
      ctx.shake(0.42);
      return { sound: 'break' };
    }
    return { sound: 'hit' };
  }

  ctx.root.add(group);
  return {
    key: 'monitor',
    label: '모니터',
    group,
    hitMeshes: [screen, body],
    threshold,
    value: () => hits,
    hit,
    broken: () => broken,
  };
}

/* ------------------------------ SOXL · 웨이퍼 ------------------------------ */

function buildWafer(ctx) {
  const { THREE, sparks, debris } = ctx;
  const group = new THREE.Group();
  group.position.set(0.34, 0.98, -0.3);
  group.rotation.set(-0.1, -0.16, 0.05);

  const face = crackSurface(THREE, 512, (ctx2, w, h) => {
    ctx2.fillStyle = '#6f7d8a';
    ctx2.fillRect(0, 0, w, h);
    const sheen = ctx2.createRadialGradient(w * 0.38, h * 0.32, 10, w * 0.5, h * 0.5, w * 0.68);
    sheen.addColorStop(0, 'rgba(226,240,250,0.92)');
    sheen.addColorStop(0.42, 'rgba(150,178,200,0.72)');
    sheen.addColorStop(1, 'rgba(64,78,92,0.95)');
    ctx2.fillStyle = sheen;
    ctx2.fillRect(0, 0, w, h);
    ctx2.strokeStyle = 'rgba(60,80,100,0.34)';
    ctx2.lineWidth = 1;
    for (let i = 8; i < w; i += 22) {
      ctx2.beginPath(); ctx2.moveTo(i, 0); ctx2.lineTo(i, h); ctx2.stroke();
      ctx2.beginPath(); ctx2.moveTo(0, i); ctx2.lineTo(w, i); ctx2.stroke();
    }
    // 웨이퍼 노치
    ctx2.fillStyle = '#12171c';
    ctx2.beginPath();
    ctx2.moveTo(w / 2 - 14, 0);
    ctx2.lineTo(w / 2 + 14, 0);
    ctx2.lineTo(w / 2, 22);
    ctx2.closePath();
    ctx2.fill();
    const rainbow = ctx2.createLinearGradient(0, h * 0.35, w, h * 0.8);
    rainbow.addColorStop(0, 'rgba(150,120,255,0.14)');
    rainbow.addColorStop(0.5, 'rgba(90,220,255,0.16)');
    rainbow.addColorStop(1, 'rgba(255,160,220,0.14)');
    ctx2.fillStyle = rainbow;
    ctx2.fillRect(0, 0, w, h);
  });

  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.6, 60),
    new THREE.MeshStandardMaterial({ map: face.texture, color: 0xf2f8fd, roughness: 0.24, metalness: 0.55, envMapIntensity: 1.1, side: THREE.DoubleSide }),
  );
  group.add(disc);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 0.6, 0.035, 60, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xa8b8c6, roughness: 0.22, metalness: 0.9, envMapIntensity: 1.3 }),
  );
  rim.rotation.x = Math.PI / 2;
  group.add(rim);
  const edge = new THREE.Mesh(
    new THREE.TorusGeometry(0.602, 0.012, 6, 64),
    new THREE.MeshStandardMaterial({ color: 0xe6f2fa, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.2 }),
  );
  group.add(edge);

  // 웨이퍼 받침
  const holder = new THREE.Group();
  holder.position.set(0, -0.98, 0);
  box(holder, THREE, 0.5, 0.06, 0.34, new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.6, metalness: 0.5 }), 0, 0.03, 0);
  box(holder, THREE, 0.07, 0.62, 0.07, new THREE.MeshStandardMaterial({ color: 0x39424a, roughness: 0.5, metalness: 0.7 }), -0.3, 0.34, 0);
  box(holder, THREE, 0.07, 0.62, 0.07, new THREE.MeshStandardMaterial({ color: 0x39424a, roughness: 0.5, metalness: 0.7 }), 0.3, 0.34, 0);
  group.add(holder);

  const threshold = 8;
  let hits = 0;
  let broken = false;

  const shardGeo = [];
  for (let i = 0; i < 4; i++) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.22 + Math.random() * 0.1, 0.05 + Math.random() * 0.08);
    shape.lineTo(0.16 + Math.random() * 0.08, 0.26 + Math.random() * 0.1);
    shape.closePath();
    shardGeo.push(new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false }));
  }
  const shardMat = new THREE.MeshStandardMaterial({ color: 0xd9e6ef, roughness: 0.12, metalness: 0.95, transparent: true, opacity: 0.92, side: THREE.DoubleSide });

  function hit(point, normal, mesh, uv) {
    if (broken) return { sound: 'none' };
    hits += 1;
    const u = uv ? uv.x : 0.5 + Math.random() * 0.2;
    const v = uv ? uv.y : 0.5 + Math.random() * 0.2;
    face.crack(u, v, { lines: 6, spread: 0.42 });
    sparks.burst(point, normal, 8, [0.82, 0.96, 1]);
    sfx.smashSilicon();
    if (hits >= threshold) {
      broken = true;
      shatter(point, normal);
      return { sound: 'break' };
    }
    return { sound: 'hit' };
  }

  function shatter(point, normal) {
    disc.visible = false;
    rim.visible = false;
    edge.visible = false;
    const center = new THREE.Vector3();
    group.getWorldPosition(center);
    for (let i = 0; i < 16; i++) {
      const shard = new THREE.Mesh(shardGeo[i % shardGeo.length], shardMat);
      const angle = (i / 16) * Math.PI * 2;
      shard.position.copy(center).add(new THREE.Vector3(Math.cos(angle) * 0.34, Math.sin(angle) * 0.34, 0));
      shard.rotation.set(Math.random() * 3, Math.random() * 3, angle);
      ctx.root.add(shard);
      debris.fall(shard, {
        velocity: [Math.cos(angle) * (0.9 + Math.random()), 0.4 + Math.random() * 0.8, Math.sin(angle) * 0.7 + 0.5],
        spin: [Math.random() * 9 - 4, Math.random() * 9 - 4, Math.random() * 9 - 4],
        radius: 0.06,
      });
      sparks.burst(shard.position.clone(), new THREE.Vector3(0, 1, 0), 3, [0.85, 0.97, 1]);
    }
    sparks.burst(center, normal, 34, [0.9, 0.98, 1]);
    ctx.flash(center, 1);
    ctx.shake(0.4);
    sfx.smashSiliconBreak();
  }

  ctx.root.add(group);
  return {
    key: 'wafer',
    label: '불량 웨이퍼',
    group,
    hitMeshes: [disc, rim],
    threshold,
    value: () => hits,
    hit,
    broken: () => broken,
  };
}

/* ---------------------------- SOXL · 카세트 ---------------------------- */

function buildCassette(ctx) {
  const { THREE, sparks, debris } = ctx;
  const group = new THREE.Group();
  group.position.set(-0.52, 0.34, 0.52);
  group.rotation.y = 0.3;

  const plastic = new THREE.MeshStandardMaterial({ color: 0x3a3550, roughness: 0.55, metalness: 0.35, envMapIntensity: 0.9 });
  const plasticLight = new THREE.MeshStandardMaterial({ color: 0x5c5580, roughness: 0.45, metalness: 0.4 });

  const shell = box(group, THREE, 1.0, 0.66, 0.82, plastic, 0, 0, 0, { segments: [5, 4, 5] });
  const shellDent = makeDentable(shell, { radius: 0.32, depth: 0.045 });

  // 웨이퍼 슬롯 — 빈 카세트의 갈비대
  for (let i = 0; i < 7; i++) {
    box(group, THREE, 0.86, 0.018, 0.02, plasticLight, 0, -0.24 + i * 0.08, 0.415, { cast: false });
    box(group, THREE, 0.02, 0.018, 0.66, plasticLight, -0.44, -0.24 + i * 0.08, 0, { cast: false });
    box(group, THREE, 0.02, 0.018, 0.66, plasticLight, 0.44, -0.24 + i * 0.08, 0, { cast: false });
  }
  box(group, THREE, 1.04, 0.05, 0.86, plasticLight, 0, 0.34, 0);
  box(group, THREE, 0.22, 0.1, 0.06, plasticLight, 0, 0.02, 0.43);

  const threshold = 7;
  let hits = 0;
  let broken = false;

  function hit(point, normal, mesh) {
    if (broken) return { sound: 'none' };
    hits += 1;
    shellDent.dent(shell.worldToLocal(point.clone()), 0.05, 0.3);
    sparks.burst(point, normal, 9, [0.84, 0.88, 1]);
    sfx.smashSilicon();
    if (hits >= threshold) {
      broken = true;
      breakApart(point, normal);
      return { sound: 'break' };
    }
    return { sound: 'hit' };
  }

  function breakApart(point, normal) {
    const top = box(ctx.root, THREE, 1.02, 0.14, 0.84, plasticLight, group.position.x, group.position.y + 0.36, group.position.z);
    debris.fall(top, { velocity: [0.6, 0.9, 0.5], spin: [2.4, 1.2, 3.2], radius: 0.3 });
    debris.fall(group, { velocity: [-0.2, 0.25, 0.9], spin: [1.4, 0.5, 1.2], radius: 0.4 });
    for (let i = 0; i < 10; i++) {
      const chip = box(ctx.root, THREE, 0.06 + Math.random() * 0.14, 0.02, 0.08 + Math.random() * 0.16, plasticLight,
        group.position.x + (Math.random() - 0.5) * 0.7, group.position.y + Math.random() * 0.5, group.position.z + 0.3);
      debris.fall(chip, {
        velocity: [(Math.random() - 0.5) * 2, 0.5 + Math.random() * 0.9, 0.4 + Math.random() * 1.2],
        spin: [Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4],
        radius: 0.05,
      });
    }
    sparks.burst(point, normal, 26, [0.86, 0.9, 1]);
    ctx.flash(point, 0.8);
    ctx.shake(0.35);
    sfx.smashSiliconBreak();
  }

  ctx.root.add(group);
  return {
    key: 'cassette',
    label: '빈 웨이퍼 카세트',
    group,
    hitMeshes: [shell],
    threshold,
    value: () => hits,
    hit,
    broken: () => broken,
  };
}

/* -------------------------- 테슬라 · 폐차 Model Y -------------------------- */

function buildWreckCar(ctx) {
  const { THREE, sparks, debris } = ctx;
  const kit = makeModelYKit(THREE);
  const car = new THREE.Group();
  car.position.set(0.2, -0.04, -0.55);
  car.rotation.y = 0.52;

  const paint = new THREE.MeshPhysicalMaterial({ color: 0x555c64, metalness: 0.72, roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.28, envMapIntensity: 1.2 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.75, metalness: 0.3 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xa9b4bb, roughness: 0.3, metalness: 1 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x18222c, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.9, envMapIntensity: 1.8 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x121418, roughness: 0.9, metalness: 0.05 });

  const body = new THREE.Mesh(kit.body, paint);
  body.castShadow = true;
  body.receiveShadow = true;
  car.add(body);
  const cabin = new THREE.Mesh(kit.cabin, glass);
  car.add(cabin);

  for (const [wz, sx] of [[1.44, -1], [1.44, 1], [-1.44, -1], [-1.44, 1]]) {
    const rubber = new THREE.Mesh(kit.tire, tire);
    rubber.rotation.z = Math.PI / 2;
    rubber.position.set(sx * 0.86, 0.36, wz);
    rubber.scale.set(1, wz === 1.44 ? 1 : 0.72, 1);
    rubber.castShadow = true;
    car.add(rubber);
    const face = new THREE.Mesh(kit.rimFace, new THREE.MeshStandardMaterial({ color: 0x7d868c, roughness: 0.5, metalness: 0.8 }));
    face.position.set(sx * 0.99, 0.36, wz);
    face.rotation.y = (sx * Math.PI) / 2;
    car.add(face);
    const arch = new THREE.Mesh(kit.arch, trim);
    arch.position.set(sx * 0.94, 0.36, wz);
    arch.rotation.y = (sx * Math.PI) / 2;
    car.add(arch);
  }

  // 록커 패널
  for (const sx of [-1, 1]) box(car, THREE, 0.06, 0.22, 2.42, trim, sx * 0.94, 0.36, 0, { cast: false });

  // 헤드램프 — 한쪽은 깨져 있다
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xd7e9f5, toneMapped: false });
  const deadLamp = new THREE.MeshStandardMaterial({ color: 0x1a1f24, roughness: 0.5, metalness: 0.4 });
  for (const sx of [-1, 1]) {
    const lamp = new THREE.Mesh(kit.headlamp, sx > 0 ? lampMat : deadLamp);
    lamp.position.set(sx * 0.54, 0.84, 2.26);
    lamp.rotation.y = sx * 0.24;
    car.add(lamp);
  }
  box(car, THREE, 1.7, 0.08, 0.05, new THREE.MeshBasicMaterial({ color: 0xff4433, toneMapped: false }), 0, 0.99, -2.38, { cast: false });

  // 떨어질 앞 범퍼
  const bumper = box(car, THREE, 1.74, 0.2, 0.26, trim, 0, 0.42, 2.32);
  bumper.castShadow = true;
  box(car, THREE, 1.52, 0.05, 0.1, chrome, 0, 0.33, 2.2, { cast: false });

  // 사이드 미러
  for (const sx of [-1, 1]) box(car, THREE, 0.1, 0.08, 0.15, paint, sx * 1.02, 1.12, 1.04);

  // 폐차 흔적 — 녹과 찍힌 자국
  const rust = canvasTexture(THREE, 128, 128, (ctx2, w, h) => {
    ctx2.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const r = 6 + Math.random() * 16;
      const x = 20 + Math.random() * (w - 40);
      const y = 20 + Math.random() * (h - 40);
      const g = ctx2.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, `rgba(${104 + Math.random() * 40},${54 + Math.random() * 20},${28 + Math.random() * 14},0.85)`);
      g.addColorStop(1, 'rgba(90,50,26,0)');
      ctx2.fillStyle = g;
      ctx2.beginPath();
      ctx2.arc(x, y, r, 0, Math.PI * 2);
      ctx2.fill();
    }
  }, { clamp: true });
  const rustMat = new THREE.MeshBasicMaterial({ map: rust, transparent: true, depthWrite: false, opacity: 0.9 });
  for (const def of [
    { x: 0.905, y: 0.55, z: 0.95, r: Math.PI / 2, s: 0.62 },
    { x: 0.905, y: 0.48, z: -0.6, r: Math.PI / 2, s: 0.5 },
    { x: -0.905, y: 0.5, z: 0.4, r: -Math.PI / 2, s: 0.55 },
  ]) {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(def.s, def.s * 0.7), rustMat);
    patch.position.set(def.x, def.y, def.z);
    patch.rotation.y = def.r;
    car.add(patch);
  }

  const threshold = 12;
  let hits = 0;
  let broken = false;
  let jolt = 0;

  function hit(point, normal, mesh) {
    if (broken) return { sound: 'none' };
    hits += 1;
    dentPatch(THREE, ctx.root, point, normal, 0.14 + Math.random() * 0.08, ctx.dentTexture);
    sparks.burst(point, normal, 11, [1, 0.78, 0.38]);
    jolt = 1;
    sfx.smashCar();
    if (hits >= threshold) {
      broken = true;
      breakApart(point, normal);
      return { sound: 'break' };
    }
    return { sound: 'hit' };
  }

  function breakApart(point, normal) {
    debris.fall(bumper, { velocity: [-0.6, 0.7, 1.5], spin: [2.2, 0.6, 1.4], radius: 0.16 });
    ctx.animate(0.5, progress => {
      car.position.y = -0.04 - progress * 0.1;
      car.rotation.z = progress * 0.035;
    });
    for (let i = 0; i < 12; i++) {
      const shard = new THREE.Mesh(
        new THREE.BoxGeometry(0.08 + Math.random() * 0.12, 0.012, 0.06 + Math.random() * 0.1),
        new THREE.MeshStandardMaterial({ color: 0x2a3a48, roughness: 0.1, metalness: 0.7, transparent: true, opacity: 0.85 }),
      );
      shard.position.copy(point);
      shard.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      ctx.root.add(shard);
      debris.fall(shard, {
        velocity: [(Math.random() - 0.5) * 1.8, 0.5 + Math.random(), (Math.random() - 0.5) * 1.4],
        spin: [Math.random() * 9 - 4, Math.random() * 9 - 4, Math.random() * 9 - 4],
        radius: 0.04,
      });
    }
    sparks.burst(point, normal, 30, [1, 0.76, 0.34]);
    ctx.flash(point, 1);
    ctx.shake(0.6);
    sfx.smashBumper();
  }

  ctx.root.add(car);
  return {
    key: 'car',
    label: '폐차된 Model Y',
    group: car,
    hitMeshes: [body, cabin, bumper],
    threshold,
    value: () => hits,
    hit,
    update(dt) {
      if (jolt > 0) {
        jolt = Math.max(0, jolt - dt * 4);
        car.rotation.z = Math.sin(performance.now() / 45) * 0.006 * jolt + (broken ? 0.035 : 0);
        car.position.x = 0.2 + Math.sin(performance.now() / 60) * 0.008 * jolt;
      }
    },
    broken: () => broken,
  };
}

/* -------------------------- 테슬라 · 폐충전기 -------------------------- */

function buildDeadCharger(ctx) {
  const { THREE, sparks, debris } = ctx;
  const group = new THREE.Group();
  group.position.set(-1.3, 0, 1.2);
  group.rotation.y = 0.5;

  const shellMat = new THREE.MeshStandardMaterial({ color: 0xb9c0c4, roughness: 0.6, metalness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.55, metalness: 0.5 });

  const shell = box(group, THREE, 0.62, 1.56, 0.5, shellMat, 0, 0.78, 0, { segments: [4, 8, 4] });
  const shellDent = makeDentable(shell, { radius: 0.3, depth: 0.05 });
  box(group, THREE, 0.68, 0.08, 0.56, darkMat, 0, 1.6, 0);
  box(group, THREE, 0.24, 0.3, 0.03, new THREE.MeshBasicMaterial({ color: 0x2b3b44, toneMapped: false }), 0, 1.1, 0.26, { cast: false });
  box(group, THREE, 0.5, 0.05, 0.04, new THREE.MeshBasicMaterial({ color: 0xef7a52, toneMapped: false }), 0, 0.55, 0.26, { cast: false });

  // 바닥에 늘어진 케이블
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, 0.9, 0.26),
    new THREE.Vector3(0.5, 0.3, 0.6),
    new THREE.Vector3(1.0, 0.06, 0.9),
    new THREE.Vector3(1.5, 0.05, 1.4),
  ]);
  const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 26, 0.03, 6, false), new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.85 }));
  group.add(cable);

  const threshold = 8;
  let hits = 0;
  let broken = false;
  let toppling = 0;

  function hit(point, normal, mesh) {
    if (broken) return { sound: 'none' };
    hits += 1;
    shellDent.dent(shell.worldToLocal(point.clone()), 0.05, 0.3);
    sparks.burst(point, normal, 12, [0.62, 0.92, 1]);
    sfx.smashMetal();
    if (hits >= threshold) {
      broken = true;
      toppling = 0.001;
      sparks.burst(new THREE.Vector3(group.position.x, 1.2, group.position.z), new THREE.Vector3(0, 1, 0), 30, [0.6, 0.92, 1]);
      ctx.flash(point, 1);
      ctx.shake(0.5);
      sfx.smashMetalBreak();
      return { sound: 'break' };
    }
    return { sound: 'hit' };
  }

  ctx.root.add(group);
  return {
    key: 'charger',
    label: '폐충전기 외장',
    group,
    hitMeshes: [shell],
    threshold,
    value: () => hits,
    hit,
    update(dt) {
      if (!toppling || toppling > 1) return;
      toppling = Math.min(1.4, toppling + dt * 1.6);
      const progress = clamp(toppling, 0, 1.4);
      const fall = Math.min(1, progress) * 1.45;
      group.rotation.z = -fall;
      group.position.y = Math.min(0.31, progress * 0.34) + Math.sin(Math.min(1, progress) * Math.PI) * 0.05;
      if (progress >= 1.4 && !group.userData.landed) {
        group.userData.landed = true;
        group.rotation.z = -1.45;
        group.position.y = 0.31;
        sparks.burst(new THREE.Vector3(group.position.x, 0.5, group.position.z), new THREE.Vector3(0, 1, 0), 16, [0.7, 0.94, 1]);
      }
    },
    broken: () => broken,
  };
}

/* -------------------------------- 파쇄장 -------------------------------- */

export function createSmashArena(THREE, market, options = {}) {
  const reduced = options.reducedMotion ?? false;
  const space = SMASH_SPACES[market] ?? SMASH_SPACES.IREN;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0f13);
  scene.fog = new THREE.FogExp2(0x0b0f13, 0.024);
  if (options.environment) scene.environment = options.environment;

  buildLights(THREE, scene);
  buildShell(THREE, scene);

  const root = new THREE.Group();
  scene.add(root);

  const sparks = createSparks(THREE, scene);
  const debris = createDebrisField(THREE, root);
  const hitLight = new THREE.PointLight(0xffb270, 0, 9, 2);
  scene.add(hitLight);

  const anims = [];
  let shakeAmount = 0;

  const ctx = {
    THREE,
    scene,
    root,
    sparks,
    debris,
    dentTexture: dentTexture(THREE),
    reducedMotion: reduced,
    animate(duration, step, done) {
      anims.push({ time: 0, duration: Math.max(0.001, duration), step, done });
    },
    flash(point, scale = 1) {
      hitLight.position.copy(point);
      hitLight.intensity = 7 * scale;
    },
    shake(amount) {
      if (!reduced) shakeAmount = Math.max(shakeAmount, amount);
    },
  };

  let targets = [];
  function buildTargets() {
    if (market === 'SOXL') return [buildWafer(ctx), buildCassette(ctx)];
    if (market === 'TSLA') return [buildWreckCar(ctx), buildDeadCharger(ctx)];
    return [buildIrenRack(ctx), buildIrenMonitor(ctx)];
  }
  targets = buildTargets();

  function hitMeshes() {
    const meshes = [];
    for (const target of targets) for (const mesh of target.hitMeshes) meshes.push(mesh);
    return meshes;
  }

  function pick(raycaster) {
    const hits = raycaster.intersectObjects(hitMeshes(), false);
    return hits[0];
  }

  function strike(intersection) {
    if (!intersection) return undefined;
    const mesh = intersection.object;
    const target = targets.find(item => item.hitMeshes.includes(mesh));
    if (!target) return undefined;
    const normal = intersection.face
      ? intersection.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)).normalize()
      : new THREE.Vector3(0, 1, 0);
    const result = target.hit(intersection.point.clone(), normal, mesh, intersection.uv);
    shakeAmount = Math.max(shakeAmount, result?.sound === 'break' ? 0.5 : 0.16);
    return { target, result };
  }

  function stats() {
    let value = 0;
    let total = 0;
    let broken = 0;
    for (const target of targets) {
      value += Math.min(target.threshold, target.value());
      total += target.threshold;
      if (target.broken()) broken += 1;
    }
    return {
      percent: Math.round((value / Math.max(1, total)) * 100),
      broken,
      total: targets.length,
      complete: broken === targets.length,
      lastLabel: targets.find(target => target.broken())?.label ?? '',
    };
  }

  function update(dt) {
    sparks.update(dt);
    debris.update(dt);
    for (const target of targets) target.update?.(dt);
    for (let i = anims.length - 1; i >= 0; i--) {
      const anim = anims[i];
      anim.time += dt;
      const progress = clamp(anim.time / anim.duration, 0, 1);
      anim.step(progress);
      if (progress >= 1) {
        anims.splice(i, 1);
        anim.done?.();
      }
    }
    if (hitLight.intensity > 0) hitLight.intensity = Math.max(0, hitLight.intensity - dt * 30);
    shakeAmount = Math.max(0, shakeAmount - dt * 2.4);
  }

  function reset() {
    debris.clear();
    sparks.clear();
    anims.length = 0;
    hitLight.intensity = 0;
    for (const target of targets) root.remove(target.group);
    for (const child of [...root.children]) {
      if (targets.some(target => target.group === child)) continue;
      root.remove(child);
      child.traverse?.(object => {
        object.geometry?.dispose?.();
        const materials = object.material ? (Array.isArray(object.material) ? object.material : [object.material]) : [];
        for (const material of materials) {
          for (const value of Object.values(material)) if (value && value.isTexture) value.dispose();
          material.dispose?.();
        }
      });
    }
    targets = buildTargets();
  }

  function dispose() {
    scene.traverse(object => {
      object.geometry?.dispose?.();
      const materials = object.material ? (Array.isArray(object.material) ? object.material : [object.material]) : [];
      for (const material of materials) {
        for (const value of Object.values(material)) if (value && value.isTexture) value.dispose();
        material.dispose?.();
      }
    });
    scene.clear();
  }

  return {
    scene,
    space,
    view: space.view,
    get targets() {
      return targets;
    },
    pick,
    strike,
    stats,
    update,
    reset,
    dispose,
    shake: () => shakeAmount,
  };
}
