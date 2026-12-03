// 부수기 시스템 — 방 안에 놓인 가구·장비를 캐릭터가 망치로 직접 부순다.
// 부서진 상태는 이 화면의 3D 지오메트리에만 남는다(예약·커피·배지 저장은 건드리지 않는다).

import { sfx } from './audio.js?v=20261203e';
import { buildWreck } from './tesla.js?v=20261203e';
import { buildCybertruck } from './cybertruck.js?v=20261203e';
import { buildCluster, buildFabLine } from './machines.js?v=20261203e';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const josa = (word, pair) => pair[(word.charCodeAt(word.length - 1) - 0xac00) % 28 === 0 ? 1 : 0];

export const BREAK_THEMES = {
  IREN: {
    name: '아이렌 서버실',
    short: 'IREN · 서버실',
    accent: '#7ef0d2',
    props: '서버 랙 · AI 클러스터 · 모니터 · 책상 · 캐비닛',
    tip: 'AURORA-X 슈퍼컴퓨터 클러스터는 부위마다 따로 망가져요. 유리문·블레이드·팬·냉각 파이프 순서를 골라 부수세요.',
  },
  SOXL: {
    name: 'SOXL 반도체 팹',
    short: 'SOXL · 팹',
    accent: '#d9b8ff',
    props: 'EUV 팹 라인 · 웨이퍼 · 카세트 · 검사 장비 · 가스통',
    tip: 'EUV-9 팹 라인은 20곳이 넘는 부위로 부서져요. 로봇팔·광학 모듈·OHT 레일을 차례로 부수세요.',
  },
  TSLA: {
    name: '테슬라 차고·쇼룸',
    short: 'TSLA · 차고',
    accent: '#ffba8c',
    props: '폐차 · 사이버트럭 · 보닛 · 유리 · 문 · 범퍼 · 바퀴',
    tip: '폐차와 사이버트럭은 부위마다 따로 망가져요. 창문부터? 문·범퍼부터? 순서에 따라 망가지는 모습이 달라요.',
  },
};

/* ------------------------------- 캔버스 질감 ------------------------------- */

function canvasTexture(THREE, width, height, draw, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = options.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (options.repeat) texture.repeat.set(options.repeat[0], options.repeat[1]);
  texture.anisotropy = 4;
  return texture;
}

function grunge(ctx, w, h, count, alpha, light = 0) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = Math.random() * 2.4 + 0.4;
    ctx.fillStyle = light ? `rgba(255,255,255,${alpha * Math.random()})` : `rgba(0,0,0,${alpha * Math.random()})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function meshBox(THREE, parent, w, h, d, material, x, y, z, options = {}) {
  const geometry = new THREE.BoxGeometry(w, h, d, options.segments?.[0] ?? 1, options.segments?.[1] ?? 1, options.segments?.[2] ?? 1);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  mesh.castShadow = options.cast ?? true;
  mesh.receiveShadow = options.receive ?? true;
  parent.add(mesh);
  return mesh;
}

function meshCylinder(THREE, parent, rt, rb, h, material, x, y, z, options = {}) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, options.segments ?? 16), material);
  mesh.position.set(x, y, z);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  mesh.castShadow = options.cast ?? true;
  mesh.receiveShadow = options.receive ?? true;
  parent.add(mesh);
  return mesh;
}

/* ------------------------------ 테마별 재질 ------------------------------ */

function themeMaterials(THREE, market) {
  const accent = market === 'SOXL' ? 0xd9b8ff : market === 'TSLA' ? 0xffba8c : 0x7ef0d2;
  const screenTint = market === 'SOXL' ? '#c9b0ff' : market === 'TSLA' ? '#ffb183' : '#6ff0d7';
  const std = (color, roughness = 0.6, metalness = 0.3, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  return {
    accent,
    steel: std(0x8b979f, 0.42, 0.72, { envMapIntensity: 1.2 }),
    steelDark: std(0x39434b, 0.5, 0.7),
    dark: std(0x1d2429, 0.62, 0.55),
    rubber: std(0x15181b, 0.92, 0.04),
    wood: std(market === 'TSLA' ? 0x8a6541 : 0x6d5334, 0.78, 0.08),
    woodDark: std(0x4a3622, 0.82, 0.06),
    cardboard: std(0xa9855a, 0.92, 0.02),
    plastic: std(0xcfc7b4, 0.7, 0.1),
    hazard: new THREE.MeshStandardMaterial({ color: 0xe8c04a, roughness: 0.7, metalness: 0.2 }),
    accentMat: new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }),
    screen: new THREE.MeshBasicMaterial({ color: 0x0a1a1f, toneMapped: false }),
    screenLit: new THREE.MeshBasicMaterial({ map: screenTexture(THREE, screenTint), toneMapped: false }),
    glass: new THREE.MeshPhysicalMaterial({
      color: market === 'SOXL' ? 0xcdbdf4 : market === 'TSLA' ? 0xffcdb4 : 0xbfe8ec,
      roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.32, envMapIntensity: 1.6,
    }),
    wafer: new THREE.MeshPhysicalMaterial({
      color: 0x9fb6d8, roughness: 0.06, metalness: 0.85, clearcoat: 1, clearcoatRoughness: 0.08,
      envMapIntensity: 1.8, iridescence: 0.7, iridescenceIOR: 1.6,
    }),
    screenTint,
  };
}

function screenTexture(THREE, tint = '#6ff0d7') {
  return canvasTexture(THREE, 256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#04100f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = `${tint}44`;
    ctx.lineWidth = 1;
    for (let y = 10; y < h; y += 14) {
      ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(w - 8, y); ctx.stroke();
    }
    ctx.fillStyle = `${tint}cc`;
    ctx.fillRect(12, 12, 62, 6);
    ctx.fillRect(12, 24, 34, 4);
    for (let i = 0; i < 14; i++) {
      const x = 16 + i * 16;
      const bar = 8 + Math.random() * 46;
      ctx.fillStyle = i % 3 === 0 ? `${tint}ee` : `${tint}88`;
      ctx.fillRect(x, h - 18 - bar, 9, bar);
    }
    ctx.strokeStyle = `${tint}55`;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  }, { clamp: true });
}

function woodTexture(THREE, base = '#6d5334') {
  return canvasTexture(THREE, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.12})`;
      ctx.lineWidth = 1 + Math.random() * 2;
      const y = Math.random() * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 24) ctx.lineTo(x, y + Math.sin(x * 0.05 + i) * 3);
      ctx.stroke();
    }
    grunge(ctx, w, h, 200, 0.1);
  }, { repeat: [2, 1] });
}

function hazardTexture(THREE) {
  return canvasTexture(THREE, 128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#1b1c1a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e7bd3f';
    for (let x = -h; x < w + h; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, h); ctx.lineTo(x + 17, h); ctx.lineTo(x + 17 + h, 0); ctx.lineTo(x + h, 0);
      ctx.closePath();
      ctx.fill();
    }
    grunge(ctx, w, h, 120, 0.22);
  }, { repeat: [4, 1] });
}

/* --------------------------------- 효과 --------------------------------- */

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

function createSparks(THREE, parent) {
  const COUNT = 260;
  const positions = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  const velocities = new Float32Array(COUNT * 3);
  const life = new Float32Array(COUNT);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 0.06, map: sparkSprite(THREE), vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, opacity: 0.95,
  }));
  points.frustumCulled = false;
  points.renderOrder = 4;
  parent.add(points);
  let cursor = 0;

  function burst(origin, normal, count, color, power = 1) {
    for (let i = 0; i < count; i++) {
      const idx = cursor;
      cursor = (cursor + 1) % COUNT;
      positions[idx * 3] = origin.x + rnd(-0.08, 0.08);
      positions[idx * 3 + 1] = origin.y + rnd(-0.08, 0.08);
      positions[idx * 3 + 2] = origin.z + rnd(-0.08, 0.08);
      const spread = 1.6 * power;
      velocities[idx * 3] = normal.x * 1.2 * power + rnd(-spread, spread);
      velocities[idx * 3 + 1] = normal.y * 1.2 * power + rnd(0.4, 2.0) * power;
      velocities[idx * 3 + 2] = normal.z * 1.2 * power + rnd(-spread, spread);
      life[idx] = rnd(0.28, 0.72);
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
      velocities[i * 3 + 1] -= 7.2 * dt;
      positions[i * 3] += velocities[i * 3] * dt;
      positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
      positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
      if (positions[i * 3 + 1] < 0.03) {
        positions[i * 3 + 1] = 0.03;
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

const MAX_DEBRIS = 110;

function createDebrisField(THREE, parent) {
  const items = [];

  function fall(mesh, { velocity = [0, 1, 0], spin = [0, 0, 0], radius = 0.14 } = {}) {
    if (mesh.parent !== parent) parent.attach(mesh);
    mesh.castShadow = true;
    // 연타해도 파편이 끝없이 쌓이지 않도록 상한을 두고 가장 오래된 것부터 치운다.
    while (items.length >= MAX_DEBRIS) {
      const old = items.shift();
      old.mesh.parent?.remove(old.mesh);
    }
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
      item.velocity.y -= 12.5 * dt;
      item.mesh.position.addScaledVector(item.velocity, dt);
      item.mesh.rotation.x += item.spin.x * dt;
      item.mesh.rotation.y += item.spin.y * dt;
      item.mesh.rotation.z += item.spin.z * dt;
      if (item.mesh.position.y < item.radius) {
        item.mesh.position.y = item.radius;
        if (Math.abs(item.velocity.y) < 1.5) {
          item.rest = true;
          item.velocity.set(0, 0, 0);
          item.mesh.rotation.x = Math.round(item.mesh.rotation.x / (Math.PI / 2)) * (Math.PI / 2);
          item.mesh.rotation.z = Math.round(item.mesh.rotation.z / (Math.PI / 2)) * (Math.PI / 2);
        } else {
          item.velocity.y = -item.velocity.y * 0.28;
          item.velocity.x *= 0.66;
          item.velocity.z *= 0.66;
          item.spin.multiplyScalar(0.5);
        }
      }
    }
  }

  function clear() {
    for (const item of items) item.mesh.parent?.remove(item.mesh);
    items.length = 0;
  }

  return { fall, update, clear, items };
}

function createFx(THREE, parent) {
  const sparks = createSparks(THREE, parent);
  const debris = createDebrisField(THREE, parent);
  const flashLight = new THREE.PointLight(0xffb478, 0, 8, 2);
  parent.add(flashLight);
  const animations = [];
  let shakeAmount = 0;

  // 필살기 충격파 — 바닥으로 퍼지는 고리들과 사방으로 튀는 파편·불티.
  const ringGeo = new THREE.RingGeometry(0.44, 0.86, 72);
  const shockRings = [];
  const chips_geo = new THREE.TetrahedronGeometry(0.075);
  const chips_mat = new THREE.MeshStandardMaterial({ color: 0xb9c0c4, roughness: 0.46, metalness: 0.68, flatShading: true });

  function shockwave(point, { power = 2, color = [1, 0.8, 0.42], rings = 3, scale = 1 } = {}) {
    const tint = new THREE.Color(color[0], color[1], color[2]);
    for (let i = 0; i < rings; i += 1) {
      const material = new THREE.MeshBasicMaterial({
        color: tint.clone().lerp(new THREE.Color(0xffffff), i === 0 ? 0.45 : 0.1),
        transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, toneMapped: false,
      });
      const mesh = new THREE.Mesh(ringGeo, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(point.x, 0.04 + i * 0.012, point.z);
      mesh.scale.setScalar(0.4);
      parent.add(mesh);
      shockRings.push({
        mesh, t: -i * 0.065, life: 0.62 + i * 0.18,
        reach: (2.0 + power * 1.0 + i * 0.85) * scale, maxOpacity: i === 0 ? 1 : Math.max(0.2, 0.72 - i * 0.11),
      });
    }
    // 바닥 먼지 고리 — 고리보다 느리게 번진다.
    sparks.burst(new THREE.Vector3(point.x, 0.22, point.z), new THREE.Vector3(0, 1, 0), Math.round(16 * scale), [0.62, 0.58, 0.5], 1.5 + power * 0.3);
  }

  function chips(point, count = 14, color = 0xa9b2b6) {
    for (let i = 0; i < count; i += 1) {
      const mesh = new THREE.Mesh(chips_geo, chips_mat.clone());
      mesh.material.color.setHex(color);
      const size = rnd(0.6, 1.5);
      mesh.scale.setScalar(size);
      mesh.position.set(point.x + rnd(-0.25, 0.25), Math.max(0.2, point.y + rnd(-0.2, 0.45)), point.z + rnd(-0.25, 0.25));
      parent.add(mesh);
      debris.fall(mesh, {
        velocity: [rnd(-4.6, 4.6), rnd(2.2, 6.4), rnd(-4.6, 4.6)],
        spin: [rnd(-11, 11), rnd(-11, 11), rnd(-11, 11)],
        radius: 0.06 * size,
      });
    }
  }

  return {
    sparks,
    debris,
    parent,
    burst(point, normal, count, color, power) { sparks.burst(point, normal, count, color, power); },
    shockwave,
    chips,
    flash(point, power = 1) {
      flashLight.position.copy(point);
      flashLight.intensity = Math.max(flashLight.intensity, 26 * power);
    },
    shake(amount) { shakeAmount = Math.max(shakeAmount, amount); },
    shakeAmount: () => shakeAmount,
    animate(duration, step, done) { animations.push({ t: 0, duration, step, done }); },
    update(dt) {
      sparks.update(dt);
      debris.update(dt);
      for (let i = shockRings.length - 1; i >= 0; i -= 1) {
        const ring = shockRings[i];
        ring.t += dt;
        if (ring.t < 0) continue;
        const p = Math.min(1, ring.t / ring.life);
        const ease = 1 - Math.pow(1 - p, 2.2);
        ring.mesh.scale.setScalar(0.4 + ease * ring.reach);
        ring.mesh.material.opacity = Math.max(0, ring.maxOpacity * (1 - p) * (p < 0.12 ? p / 0.12 : 1));
        if (p >= 1) {
          parent.remove(ring.mesh);
          ring.mesh.material.dispose();
          shockRings.splice(i, 1);
        }
      }
      if (flashLight.intensity > 0) {
        flashLight.intensity = Math.max(0, flashLight.intensity - dt * 120);
      }
      shakeAmount = Math.max(0, shakeAmount - dt * 2.4);
      for (let i = animations.length - 1; i >= 0; i -= 1) {
        const animation = animations[i];
        animation.t += dt;
        const progress = Math.min(1, animation.t / animation.duration);
        animation.step(progress);
        if (progress >= 1) {
          animations.splice(i, 1);
          animation.done?.();
        }
      }
    },
    clear() {
      sparks.clear();
      debris.clear();
      for (const ring of shockRings) { parent.remove(ring.mesh); ring.mesh.material.dispose(); }
      shockRings.length = 0;
      animations.length = 0;
      flashLight.intensity = 0;
      shakeAmount = 0;
    },
    get flashes() { return animations.length; },
  };
}

/* ----------------------------- 찌그러짐 · 금 ----------------------------- */

// 시야를 가리는 물체를 반투명하게 — 재질을 한 번만 복제해 다른 물건에 영향을 주지 않는다.
function makeGhost(root) {
  const entries = [];
  let active = false;
  function collect() {
    const seen = new Set();
    root.traverse(object => {
      if (!object.isMesh || !object.material) return;
      const list = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of list) {
        if (!material || seen.has(material) || material.isSpriteMaterial) continue;
        seen.add(material);
        const clone = material.clone();
        clone.transparent = true;
        entries.push({ material, clone, baseOpacity: material.opacity ?? 1 });
      }
    });
    const swap = material => entries.find(entry => entry.material === material)?.clone ?? material;
    root.traverse(object => {
      if (!object.isMesh || !object.material) return;
      object.material = Array.isArray(object.material) ? object.material.map(swap) : swap(object.material);
    });
  }
  return function setGhost(amount) {
    const target = clamp(amount, 0, 1);
    if (target <= 0.001 && !active) return;
    if (target > 0.001 && !entries.length) collect();
    active = target > 0.001;
    for (const entry of entries) {
      entry.clone.opacity = entry.baseOpacity * (1 - 0.86 * target);
      entry.clone.depthWrite = target < 0.35;
      entry.clone.transparent = true;
    }
  };
}

// 면이 넓은 메시를 맞은 자리 기준으로 움푹 눌러 넣는다.
function makeDentable(mesh, { radius = 0.3, depth = 0.045 } = {}) {
  const geometry = mesh.geometry;
  const rest = Float32Array.from(geometry.attributes.position.array);
  const normals = Float32Array.from(geometry.attributes.normal.array);
  return {
    mesh,
    dent(localPoint, amount = depth, r = radius) {
      const position = geometry.attributes.position;
      const array = position.array;
      for (let i = 0; i < position.count; i += 1) {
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
    reset() {
      geometry.attributes.position.array.set(rest);
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    },
  };
}

function dentTexture(THREE) {
  return canvasTexture(THREE, 128, 128, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w * 0.5, h * 0.52, 2, w * 0.5, h * 0.5, w / 2);
    gradient.addColorStop(0, 'rgba(6,9,12,0.6)');
    gradient.addColorStop(0.42, 'rgba(10,14,18,0.46)');
    gradient.addColorStop(0.72, 'rgba(24,30,36,0.22)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(214,232,244,0.22)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.5, w * 0.31, Math.PI * 0.12, Math.PI * 0.62);
    ctx.stroke();
  }, { clamp: true });
}

function crackTexture(THREE, seed = 0) {
  return canvasTexture(THREE, 160, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const x0 = w / 2 + rnd(-8, 8);
    const y0 = h / 2 + rnd(-8, 8);
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(200,245,255,0.9)';
    ctx.shadowBlur = 4;
    const arms = 6 + Math.floor(Math.random() * 4);
    for (let i = 0; i < arms; i += 1) {
      let angle = (i / arms) * Math.PI * 2 + rnd(-0.2, 0.2) + seed;
      let x = x0;
      let y = y0;
      const reach = w * (0.26 + Math.random() * 0.22);
      let travelled = 0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      while (travelled < reach) {
        const step = w * (0.03 + Math.random() * 0.04);
        angle += rnd(-0.42, 0.42);
        x += Math.cos(angle) * step;
        y += Math.sin(angle) * step;
        travelled += step;
        ctx.lineWidth = Math.max(0.6, 2.2 * (1 - travelled / reach));
        ctx.strokeStyle = `rgba(236,252,255,${0.5 + Math.random() * 0.45})`;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(10,16,20,0.42)';
    ctx.beginPath();
    ctx.arc(x0, y0, w * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }, { clamp: true });
}

function surfaceDecal(THREE, parent, texture, point, normal, size) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.9 }),
  );
  mesh.position.copy(point).addScaledVector(normal, 0.012);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
  mesh.rotateZ(Math.random() * Math.PI * 2);
  mesh.renderOrder = 3;
  parent.add(mesh);
  return mesh;
}

/* ------------------------------- 물건 만들기 ------------------------------- */

function base(kind, label, threshold, style) {
  return { kind, label, threshold, style };
}

function buildRack(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x44515b, roughness: 0.5, metalness: 0.52, envMapIntensity: 1.3 });
  const door = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 1.92, 12, 20),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(THREE, 256, 512, (ctx, w, h) => {
        ctx.fillStyle = opts.door ?? '#46545e';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        for (let y = 6; y < h; y += 14) for (let x = 6; x < w; x += 14) {
          ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(190,228,240,0.35)';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        grunge(ctx, w, h, 320, 0.16);
      }, { clamp: true }),
      color: 0xd2dee4, roughness: 0.45, metalness: 0.45, envMapIntensity: 1.4, side: THREE.DoubleSide,
    }),
  );
  door.position.set(0, 1.12, 0.42);
  door.castShadow = true;
  group.add(door);
  meshBox(THREE, group, 1.06, 2.24, 0.86, bodyMat, 0, 1.12, -0.02, { segments: [3, 6, 2] });
  meshBox(THREE, group, 1.12, 0.08, 0.94, M.steelDark, 0, 0.05, 0);
  meshBox(THREE, group, 1.12, 0.07, 0.94, M.steelDark, 0, 2.22, 0);
  const led = meshBox(THREE, group, 0.03, 0.5, 0.02, M.accentMat, 0.47, 1.5, 0.44, { cast: false });
  led.material = M.accentMat;
  for (let i = 0; i < 5; i += 1) {
    meshBox(THREE, group, 0.6, 0.02, 0.02, new THREE.MeshBasicMaterial({ color: 0x6ff0d7, toneMapped: false }), 0, 0.5 + i * 0.3, 0.445, { cast: false });
  }
  const dentables = [makeDentable(door, { radius: 0.3, depth: 0.055 }), makeDentable(group.children[1], { radius: 0.32, depth: 0.04 })];
  return {
    ...base('metal', opts.label ?? '서버 랙', opts.threshold ?? 6, 'topple'),
    group,
    hitMeshes: [door, group.children[1]],
    dentables,
    panels: [door],
    size: { w: 1.15, d: 0.95, h: 2.3 },
  };
}

function buildMonitor(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0x20262b, roughness: 0.58, metalness: 0.35 });
  const stand = meshCylinder(THREE, group, 0.05, 0.07, 0.22, M.steelDark, 0, 0.11, 0);
  meshCylinder(THREE, group, 0.22, 0.24, 0.03, M.steelDark, 0, 0.015, 0);
  const bezel = meshBox(THREE, group, 0.76, 0.48, 0.06, shell, 0, 0.44, 0, { segments: [3, 3, 1] });
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.69, 0.4),
    new THREE.MeshBasicMaterial({ map: screenTexture(THREE, M.screenTint), toneMapped: false }),
  );
  screen.position.set(0, 0.44, 0.033);
  group.add(screen);
  return {
    ...base('glass', opts.label ?? '모니터', opts.threshold ?? 5, 'shatter'),
    group,
    hitMeshes: [screen, bezel, stand],
    dentables: [makeDentable(bezel, { radius: 0.22, depth: 0.03 })],
    panels: [screen],
    size: { w: 0.8, d: 0.35, h: 0.72 },
  };
}

function buildDesk(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const topMat = new THREE.MeshStandardMaterial({ map: woodTexture(THREE, opts.wood ?? '#6d5334'), color: 0xd8c4a8, roughness: 0.7, metalness: 0.05 });
  const top = meshBox(THREE, group, 1.8, 0.07, 0.82, topMat, 0, 0.74, 0, { segments: [4, 1, 2] });
  for (const sx of [-0.78, 0.78]) {
    for (const sz of [-0.32, 0.32]) meshBox(THREE, group, 0.06, 0.72, 0.06, M.steelDark, sx, 0.36, sz);
  }
  meshBox(THREE, group, 1.5, 0.3, 0.06, M.steel, 0, 0.55, -0.34);
  meshBox(THREE, group, 0.4, 0.12, 0.3, M.dark, 0.5, 0.83, 0.1);
  return {
    ...base('wood', opts.label ?? '책상', opts.threshold ?? 6, 'collapse'),
    group,
    hitMeshes: [top],
    dentables: [makeDentable(top, { radius: 0.32, depth: 0.05 })],
    size: { w: 1.85, d: 0.85, h: 0.8 },
  };
}

function buildChair(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const fabric = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x3f4a52, roughness: 0.9, metalness: 0.1 });
  const seat = meshBox(THREE, group, 0.5, 0.1, 0.5, fabric, 0, 0.47, 0, { segments: [2, 1, 2] });
  const back = meshBox(THREE, group, 0.48, 0.52, 0.08, fabric, 0, 0.78, -0.22, { segments: [2, 2, 1] });
  meshCylinder(THREE, group, 0.04, 0.05, 0.36, M.steel, 0, 0.28, 0);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const foot = meshBox(THREE, group, 0.28, 0.045, 0.06, M.steelDark, Math.cos(angle) * 0.14, 0.05, Math.sin(angle) * 0.14);
    foot.rotation.y = -angle;
  }
  return {
    ...base('metal', opts.label ?? '의자', opts.threshold ?? 5, 'topple'),
    group,
    hitMeshes: [seat, back],
    dentables: [makeDentable(seat, { radius: 0.2, depth: 0.03 }), makeDentable(back, { radius: 0.2, depth: 0.035 })],
    size: { w: 0.6, d: 0.6, h: 1.0 },
  };
}

function buildCabinet(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const front = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 1.66, 0.06, 3, 6, 1),
    new THREE.MeshStandardMaterial({ color: opts.color ?? 0x59646c, roughness: 0.45, metalness: 0.6 }),
  );
  front.position.set(0, 0.84, 0.26);
  group.add(front);
  meshBox(THREE, group, 0.94, 1.7, 0.5, M.steelDark, 0, 0.85, 0);
  for (let i = 0; i < 4; i += 1) {
    meshBox(THREE, group, 0.3, 0.035, 0.035, M.steel, 0, 0.32 + i * 0.4, 0.3);
    meshBox(THREE, group, 0.86, 0.012, 0.008, M.dark, 0, 0.53 + i * 0.4, 0.295, { cast: false });
  }
  return {
    ...base('metal', opts.label ?? '캐비닛', opts.threshold ?? 6, 'topple'),
    group,
    hitMeshes: [front],
    dentables: [makeDentable(front, { radius: 0.26, depth: 0.045 })],
    size: { w: 0.98, d: 0.58, h: 1.72 },
  };
}

function buildCrate(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const tall = opts.tall ?? 0.62;
  const side = new THREE.MeshStandardMaterial({
    map: opts.cardboard ? null : woodTexture(THREE, opts.wood ?? '#7a5b38'),
    color: opts.cardboard ? 0xc3a074 : 0xd6bfa0, roughness: 0.88, metalness: 0.04,
  });
  const body = meshBox(THREE, group, 0.72, tall, 0.62, side, 0, tall / 2, 0, { segments: [2, 2, 2] });
  const band = meshBox(THREE, group, 0.75, 0.05, 0.65, M.steelDark, 0, tall * 0.62, 0, { cast: false });
  if (!opts.cardboard) {
    meshBox(THREE, group, 0.06, tall, 0.06, M.woodDark, -0.34, tall / 2, 0.3);
    meshBox(THREE, group, 0.06, tall, 0.06, M.woodDark, 0.34, tall / 2, 0.3);
  }
  return {
    ...base(opts.cardboard ? 'rubber' : 'wood', opts.label ?? (opts.cardboard ? '종이 박스' : '나무 상자'), opts.threshold ?? 4, 'scatter'),
    group,
    hitMeshes: [body, band],
    dentables: [makeDentable(body, { radius: 0.26, depth: 0.06 })],
    size: { w: 0.76, d: 0.66, h: tall },
  };
}

function buildCassette(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const body = meshBox(THREE, group, 0.44, 0.32, 0.36, M.plastic, 0, 0.17, 0, { segments: [2, 2, 2] });
  for (let i = 0; i < 3; i += 1) {
    meshBox(THREE, group, 0.4, 0.012, 0.3, M.wafer, 0, 0.1 + i * 0.07, 0, { cast: false });
  }
  const lid = meshBox(THREE, group, 0.46, 0.04, 0.38, M.glass, 0, 0.35, 0);
  return {
    ...base('silicon', opts.label ?? '웨이퍼 카세트', opts.threshold ?? 4, 'scatter'),
    group,
    hitMeshes: [body, lid],
    dentables: [makeDentable(body, { radius: 0.18, depth: 0.04 })],
    panels: [lid],
    size: { w: 0.48, d: 0.4, h: 0.4 },
  };
}

function buildWaferStand(THREE, M, opts = {}) {
  const group = new THREE.Group();
  meshCylinder(THREE, group, 0.16, 0.2, 0.05, M.steelDark, 0, 0.025, 0);
  meshCylinder(THREE, group, 0.03, 0.03, 0.5, M.steel, 0, 0.28, 0);
  const wafers = [];
  for (let i = 0; i < 5; i += 1) {
    const wafer = meshCylinder(THREE, group, 0.22, 0.22, 0.012, M.wafer, 0, 0.5, 0, { segments: 26 });
    wafer.rotation.x = 0.16;
    wafer.position.set(0, 0.5 + i * 0.035, -i * 0.018);
    wafers.push(wafer);
  }
  return {
    ...base('silicon', opts.label ?? '웨이퍼 보트', opts.threshold ?? 5, 'shatter'),
    group,
    hitMeshes: [...wafers, group.children[1]],
    dentables: [],
    panels: wafers,
    size: { w: 0.45, d: 0.45, h: 0.7 },
  };
}

function buildMachine(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: opts.color ?? 0xd6dbe0, roughness: 0.4, metalness: 0.35 });
  const body = meshBox(THREE, group, 1.5, 1.9, 0.92, skin, 0, 0.98, 0, { segments: [3, 4, 2] });
  meshBox(THREE, group, 1.54, 0.12, 0.96, M.steelDark, 0, 1.95, 0);
  meshBox(THREE, group, 1.34, 0.5, 0.06, M.dark, 0, 1.45, 0.48);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), new THREE.MeshBasicMaterial({ map: screenTexture(THREE, M.screenTint), toneMapped: false }));
  screen.position.set(0.46, 1.5, 0.52);
  group.add(screen);
  meshCylinder(THREE, group, 0.05, 0.05, 1.1, M.steel, -0.66, 2.0, 0.28, { cast: false });
  meshCylinder(THREE, group, 0.05, 0.05, 1.0, M.steel, -0.5, 2.05, 0.3, { cast: false });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), M.glass);
  glass.position.set(-0.2, 1.1, 0.47);
  group.add(glass);
  // 옆면 색 띠 · 바닥 받침 · 경고 라벨
  meshBox(THREE, group, 0.04, 1.7, 0.9, M.accentMat, -0.76, 0.98, 0, { cast: false });
  meshBox(THREE, group, 1.58, 0.12, 1.0, M.hazard, 0, 0.06, 0, { cast: false });
  const warn = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.22),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(THREE, 256, 128, (ctx, w, h) => {
        ctx.fillStyle = '#e8c04a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#1a1a12';
        ctx.beginPath();
        ctx.moveTo(52, 96); ctx.lineTo(84, 26); ctx.lineTo(116, 96); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e8c04a';
        ctx.fillRect(80, 46, 8, 30); ctx.fillRect(80, 82, 8, 7);
        ctx.fillStyle = '#1a1a12';
        ctx.font = 'bold 34px system-ui, sans-serif';
        ctx.fillText('CAUTION', 132, 76);
      }, { clamp: true }),
      toneMapped: false,
    }),
  );
  warn.position.set(-0.2, 0.72, 0.475);
  group.add(warn);
  meshBox(THREE, group, 0.5, 0.06, 0.34, M.steelDark, 0.2, 1.94, 0.2, { cast: false });
  return {
    ...base('metal', opts.label ?? '검사 장비', opts.threshold ?? 9, 'topple'),
    group,
    hitMeshes: [body, screen, glass],
    dentables: [makeDentable(body, { radius: 0.42, depth: 0.05 })],
    panels: [glass, screen],
    size: { w: 1.55, d: 0.96, h: 2.0 },
  };
}

function buildCylinder(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x5c8f7a, roughness: 0.4, metalness: 0.7 });
  const body = meshCylinder(THREE, group, 0.19, 0.19, 1.16, shell, 0, 0.6, 0, { segments: 20 });
  meshCylinder(THREE, group, 0.075, 0.075, 0.12, M.steelDark, 0, 1.22, 0, { segments: 12 });
  meshCylinder(THREE, group, 0.03, 0.03, 0.14, M.steel, 0, 1.32, 0, { segments: 8 });
  meshBox(THREE, group, 0.14, 0.06, 0.04, M.hazard, 0, 1.05, 0.19, { cast: false });
  return {
    ...base('metal', opts.label ?? '가스 실린더', opts.threshold ?? 5, 'topple'),
    group,
    hitMeshes: [body],
    dentables: [makeDentable(body, { radius: 0.3, depth: 0.05 })],
    size: { w: 0.4, d: 0.4, h: 1.36 },
  };
}

function buildDrum(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x6f7a4a, roughness: 0.55, metalness: 0.65 });
  const body = meshCylinder(THREE, group, 0.33, 0.33, 0.92, shell, 0, 0.46, 0, { segments: 22 });
  for (const y of [0.28, 0.64]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.022, 8, 24), M.steelDark);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    group.add(ring);
  }
  meshCylinder(THREE, group, 0.335, 0.335, 0.03, M.steelDark, 0, 0.93, 0);
  return {
    ...base('metal', opts.label ?? '드럼통', opts.threshold ?? 7, 'topple'),
    group,
    hitMeshes: [body],
    dentables: [makeDentable(body, { radius: 0.32, depth: 0.055 })],
    size: { w: 0.7, d: 0.7, h: 0.96 },
  };
}

function buildCart(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const frame = M.steelDark;
  for (const y of [0.35, 0.85]) meshBox(THREE, group, 0.86, 0.05, 0.54, M.steel, 0, y, 0);
  for (const sx of [-0.4, 0.4]) for (const sz of [-0.24, 0.24]) meshBox(THREE, group, 0.04, 0.85, 0.04, frame, sx, 0.43, sz);
  meshBox(THREE, group, 0.8, 0.08, 0.03, frame, 0, 0.92, -0.26);
  for (const sx of [-0.34, 0.34]) meshCylinder(THREE, group, 0.07, 0.07, 0.05, M.rubber, sx, 0.07, 0.22, { rotation: [Math.PI / 2, 0, 0], segments: 12 });
  meshBox(THREE, group, 0.3, 0.22, 0.26, M.plastic, 0.18, 0.98, 0.02);
  meshBox(THREE, group, 0.24, 0.12, 0.3, M.wood, -0.16, 0.93, 0);
  const top = group.children[0];
  return {
    ...base('metal', opts.label ?? '공구 카트', opts.threshold ?? 6, 'scatter'),
    group,
    hitMeshes: [top, group.children[1], group.children[8] ?? top],
    dentables: [makeDentable(top, { radius: 0.28, depth: 0.04 })],
    size: { w: 0.92, d: 0.6, h: 1.05 },
  };
}

function buildTires(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const count = opts.count ?? 3;
  const meshes = [];
  for (let i = 0; i < count; i += 1) {
    const tire = meshCylinder(THREE, group, 0.36, 0.36, 0.24, M.rubber, 0, 0.13 + i * 0.25, 0, { segments: 24 });
    meshes.push(tire);
    const rim = meshCylinder(THREE, group, 0.19, 0.19, 0.245, M.steel, 0, 0.13 + i * 0.25, 0, { segments: 18 });
    meshes.push(rim);
  }
  return {
    ...base('rubber', opts.label ?? '타이어 더미', opts.threshold ?? 6, 'scatter'),
    group,
    hitMeshes: meshes,
    dentables: [],
    panels: [],
    extra: meshes,
    size: { w: 0.76, d: 0.76, h: 0.28 * count },
  };
}

function buildCharger(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: opts.color ?? 0xdfe3e6, roughness: 0.34, metalness: 0.5 });
  const body = meshBox(THREE, group, 0.36, 1.46, 0.3, shell, 0, 0.73, 0, { segments: [2, 4, 2] });
  meshBox(THREE, group, 0.42, 0.09, 0.36, M.steelDark, 0, 0.05, 0);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.9), M.accentMat);
  glow.position.set(0, 0.82, 0.155);
  group.add(glow);
  meshBox(THREE, group, 0.1, 0.06, 0.06, M.dark, 0, 1.32, 0.2, { cast: false });
  const cable = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.026, 8, 18, Math.PI * 1.35), M.rubber);
  cable.position.set(0.23, 0.5, 0.1);
  cable.rotation.y = Math.PI / 2;
  group.add(cable);
  return {
    ...base('metal', opts.label ?? '슈퍼차저', opts.threshold ?? 8, 'topple'),
    group,
    hitMeshes: [body, glow],
    dentables: [makeDentable(body, { radius: 0.26, depth: 0.045 })],
    size: { w: 0.46, d: 0.4, h: 1.5 },
  };
}

// 폐차에서 뜯어다 놓은 문 · 범퍼 · 보닛 — 차와 같은 페인트로 만든 낱개 부품.
function buildLoosePart(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const kind = opts.part ?? 'door';
  const paint = new THREE.MeshPhysicalMaterial({
    color: opts.color ?? 0x8f2f2f, metalness: 0.5, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.12, envMapIntensity: 1.4,
  });
  let main;
  if (kind === 'bumper') {
    main = meshBox(THREE, group, 1.82, 0.26, 0.3, paint, 0, 0.34, 0, { segments: [6, 2, 2] });
    meshBox(THREE, group, 1.58, 0.09, 0.2, M.chrome, 0, 0.2, 0.02, { cast: false });
    for (const sx of [-0.62, 0.62]) meshBox(THREE, group, 0.2, 0.11, 0.05, M.lensDead, sx, 0.36, 0.17, { cast: false });
  } else if (kind === 'hood') {
    main = meshBox(THREE, group, 1.6, 0.07, 1.24, paint, 0, 0.42, 0, { segments: [8, 1, 8] });
    group.rotation.x = -0.34;
    main.position.y = 0.52;
    meshBox(THREE, group, 0.06, 0.06, 1.1, M.dark, -0.7, 0.52, 0, { cast: false });
  } else {
    main = meshBox(THREE, group, 1.34, 0.72, 0.075, paint, 0, 0.62, 0, { segments: [8, 6, 1] });
    group.rotation.z = 0.16;
    meshBox(THREE, group, 0.22, 0.05, 0.04, M.chrome, 0.4, 0.78, 0.05, { cast: false });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.5), M.glass);
    glass.position.set(0, 0.88, 0.045);
    group.add(glass);
  }
  return {
    ...base('car', opts.label ?? (kind === 'bumper' ? '뜯긴 범퍼' : kind === 'hood' ? '뜯긴 보닛' : '뜯긴 문'), opts.threshold ?? (kind === 'bumper' ? 4 : 5), 'collapse'),
    group,
    hitMeshes: [main, ...group.children],
    dentables: [makeDentable(main, { radius: 0.34, depth: 0.025 })],
    panels: group.children.filter(child => child !== main),
    size: kind === 'door' ? { w: 1.4, d: 0.24, h: 1.3 } : kind === 'hood' ? { w: 1.62, d: 1.26, h: 0.8 } : { w: 1.86, d: 0.34, h: 0.56 },
  };
}

// 테슬라 배터리 팩 — 두꺼운 금속 케이스에 주황 케이블.
function buildBattery(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const caseMat = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x2b3138, roughness: 0.48, metalness: 0.62 });
  const body = meshBox(THREE, group, 1.22, 0.34, 0.82, caseMat, 0, 0.2, 0, { segments: [4, 2, 3] });
  meshBox(THREE, group, 1.26, 0.06, 0.86, M.steelDark, 0, 0.4, 0, { cast: false });
  for (const sx of [-0.34, 0.34]) {
    const cable = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 6, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0xd5742a, roughness: 0.6, metalness: 0.2 }));
    cable.position.set(sx, 0.46, 0.2);
    cable.rotation.set(0, Math.PI / 2, 0);
    group.add(cable);
  }
  meshBox(THREE, group, 0.34, 0.07, 0.02, M.hazard, 0.36, 0.24, 0.415, { cast: false });
  meshBox(THREE, group, 0.1, 0.05, 0.03, new THREE.MeshBasicMaterial({ color: 0xff5a3c, toneMapped: false }), -0.4, 0.3, 0.42, { cast: false });
  return {
    ...base('metal', opts.label ?? '배터리 팩', opts.threshold ?? 6, 'shatter'),
    group,
    hitMeshes: [body, group.children[1]],
    dentables: [makeDentable(body, { radius: 0.36, depth: 0.045 })],
    size: { w: 1.28, d: 0.88, h: 0.48 },
  };
}

// 안전 콘 — 가볍고 금방 쓰러지지만 세 대는 때려야 한다.
function buildCone(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const orange = new THREE.MeshStandardMaterial({ color: 0xe8622a, roughness: 0.68, metalness: 0.05 });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.62, 18), orange);
  cone.position.y = 0.34;
  cone.castShadow = true;
  const basePlate = meshBox(THREE, group, 0.46, 0.05, 0.46, new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.9 }), 0, 0.025, 0);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.13, 0.1, 18), new THREE.MeshStandardMaterial({ color: 0xf2f4f5, roughness: 0.5 }));
  band.position.y = 0.38;
  group.add(cone, band);
  return {
    ...base('rubber', opts.label ?? '안전 콘', opts.threshold ?? 3, 'topple'),
    group,
    hitMeshes: [cone, band, basePlate],
    dentables: [],
    panels: [],
    size: { w: 0.48, d: 0.48, h: 0.66 },
  };
}

// 공구함 — 서랍이 여러 개 달린 무거운 철제 상자.
function buildToolbox(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: opts.color ?? 0xb03a2c, roughness: 0.42, metalness: 0.55 });
  const body = meshBox(THREE, group, 0.92, 0.86, 0.5, red, 0, 0.55, 0, { segments: [3, 4, 2] });
  for (let i = 0; i < 3; i += 1) {
    meshBox(THREE, group, 0.84, 0.2, 0.04, M.steelDark, 0, 0.3 + i * 0.25, 0.26, { cast: false });
    meshBox(THREE, group, 0.3, 0.035, 0.035, M.chrome, 0, 0.3 + i * 0.25, 0.29, { cast: false });
  }
  meshBox(THREE, group, 0.98, 0.06, 0.56, M.steelDark, 0, 0.12, 0, { cast: false });
  meshBox(THREE, group, 0.24, 0.08, 0.04, M.hazard, 0.28, 0.72, 0.27, { cast: false });
  for (const sx of [-0.36, 0.36]) meshCylinder(THREE, group, 0.06, 0.06, 0.05, M.rubber, sx, 0.05, 0.2, { rotation: [Math.PI / 2, 0, 0], segments: 10 });
  return {
    ...base('metal', opts.label ?? '공구함', opts.threshold ?? 6, 'collapse'),
    group,
    hitMeshes: [body],
    dentables: [makeDentable(body, { radius: 0.3, depth: 0.05 })],
    size: { w: 0.98, d: 0.6, h: 0.96 },
  };
}

// 케이블 릴 — 옆으로 누운 검은 드럼에 감긴 충전 케이블.
function buildCableReel(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const drum = meshCylinder(THREE, group, 0.34, 0.34, 0.44, M.steelDark, 0, 0.36, 0, { rotation: [0, 0, Math.PI / 2], segments: 20 });
  for (const sx of [-0.24, 0.24]) meshCylinder(THREE, group, 0.42, 0.42, 0.05, M.woodDark, sx, 0.36, 0, { rotation: [0, 0, Math.PI / 2], segments: 18 });
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 8, 22), M.rubber);
  coil.position.set(0, 0.36, 0);
  coil.rotation.y = Math.PI / 2;
  group.add(coil);
  meshBox(THREE, group, 0.16, 0.04, 0.16, M.hazard, 0.12, 0.76, 0, { cast: false });
  return {
    ...base('rubber', opts.label ?? '케이블 릴', opts.threshold ?? 5, 'scatter'),
    group,
    hitMeshes: [drum, coil],
    dentables: [makeDentable(drum, { radius: 0.26, depth: 0.04 })],
    extra: [coil],
    size: { w: 0.9, d: 0.86, h: 0.78 },
  };
}

function buildBench(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 0.72, 4, 1, 2), new THREE.MeshStandardMaterial({
    map: woodTexture(THREE, '#7b5c3c'), color: 0xe0cbb0, roughness: 0.68, metalness: 0.1,
  }));
  top.position.set(0, 0.9, 0);
  group.add(top);
  for (const sx of [-0.76, 0.76]) {
    meshBox(THREE, group, 0.08, 0.86, 0.62, M.steelDark, sx, 0.45, 0);
    meshBox(THREE, group, 0.42, 0.04, 0.5, M.steel, sx, 0.2, 0);
  }
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9, 4, 3), new THREE.MeshStandardMaterial({ color: 0x2f3a3f, roughness: 0.7, metalness: 0.4 }));
  board.position.set(0, 1.5, -0.3);
  group.add(board);
  for (let i = 0; i < 5; i += 1) {
    meshBox(THREE, group, 0.06, 0.24, 0.04, M.steel, -0.55 + i * 0.26, 1.62 + (i % 2) * 0.16, -0.27, { cast: false });
  }
  meshBox(THREE, group, 0.18, 0.26, 0.18, M.dark, 0.5, 1.05, 0.1);
  meshBox(THREE, group, 0.3, 0.12, 0.22, M.hazard, -0.4, 1.0, 0.05);
  return {
    ...base('wood', opts.label ?? '공구대', opts.threshold ?? 7, 'collapse'),
    group,
    hitMeshes: [top, board],
    dentables: [makeDentable(top, { radius: 0.34, depth: 0.055 })],
    size: { w: 1.75, d: 0.78, h: 1.7 },
  };
}

function buildShelf(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const height = opts.height ?? 2.0;
  for (const sx of [-0.78, 0.78]) for (const sz of [-0.24, 0.24]) meshBox(THREE, group, 0.06, height, 0.06, M.steelDark, sx, height / 2, sz);
  for (let i = 0; i < 4; i += 1) meshBox(THREE, group, 1.62, 0.05, 0.52, M.steel, 0, 0.16 + i * 0.6, 0);
  for (let i = 0; i < 3; i += 1) {
    meshBox(THREE, group, 0.42, 0.3, 0.4, i % 2 ? M.cardboard : M.plastic, -0.5 + i * 0.5, 0.34 + (i % 2) * 0.6, 0);
  }
  return {
    ...base('metal', opts.label ?? '선반', opts.threshold ?? 7, 'topple'),
    group,
    hitMeshes: group.children.slice(0, 6),
    dentables: [makeDentable(group.children[4], { radius: 0.3, depth: 0.04 })],
    size: { w: 1.68, d: 0.56, h: height },
  };
}

function buildCooler(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const body = meshBox(THREE, group, 0.42, 0.96, 0.4, M.plastic, 0, 0.48, 0, { segments: [2, 3, 2] });
  const bottle = meshCylinder(THREE, group, 0.16, 0.19, 0.46, M.glass, 0, 1.2, 0, { segments: 18 });
  meshCylinder(THREE, group, 0.05, 0.05, 0.08, M.steel, 0, 1.46, 0, { segments: 10 });
  meshBox(THREE, group, 0.05, 0.05, 0.05, new THREE.MeshBasicMaterial({ color: 0x6fd7ff, toneMapped: false }), 0.12, 0.86, 0.21, { cast: false });
  return {
    ...base('glass', opts.label ?? '정수기', opts.threshold ?? 5, 'shatter'),
    group,
    hitMeshes: [bottle, body],
    dentables: [makeDentable(body, { radius: 0.22, depth: 0.04 })],
    panels: [bottle],
    size: { w: 0.46, d: 0.44, h: 1.5 },
  };
}

function buildWallScreen(THREE, M, opts = {}) {
  const group = new THREE.Group();
  const frame = meshBox(THREE, group, 1.5, 0.92, 0.08, M.dark, 0, 0, 0, { segments: [3, 2, 1] });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.82), new THREE.MeshBasicMaterial({ map: screenTexture(THREE, M.screenTint), toneMapped: false }));
  screen.position.z = 0.05;
  group.add(screen);
  return {
    ...base('glass', opts.label ?? '전광판', opts.threshold ?? 4, 'shatter'),
    group,
    hitMeshes: [screen, frame],
    dentables: [makeDentable(frame, { radius: 0.3, depth: 0.04 })],
    panels: [screen],
    size: { w: 1.5, d: 0.2, h: 0.92 },
  };
}

/* ------------------------------- 배치 목록 ------------------------------- */

const LAYOUT = {
  IREN: [
    { t: 'rack', x: -7.4, z: 6.4, r: Math.PI / 2 },
    { t: 'rack', x: -7.4, z: 8.9, r: Math.PI / 2 },
    { t: 'rack', x: -7.4, z: 11.4, r: Math.PI / 2 },
    { t: 'rack', x: -2.6, z: 6.4, r: Math.PI / 2 },
    { t: 'rack', x: -2.6, z: 8.9, r: Math.PI / 2 },
    { t: 'rack', x: -2.6, z: 11.4, r: Math.PI / 2 },
    { t: 'rack', x: 2.6, z: 6.4, r: -Math.PI / 2 },
    { t: 'rack', x: 2.6, z: 8.9, r: -Math.PI / 2 },
    { t: 'rack', x: 2.6, z: 11.4, r: -Math.PI / 2 },
    { t: 'rack', x: 7.4, z: 6.4, r: -Math.PI / 2 },
    { t: 'rack', x: 7.4, z: 8.9, r: -Math.PI / 2 },
    { t: 'rack', x: 7.4, z: 11.4, r: -Math.PI / 2 },
    { t: 'desk', x: -5.6, z: 19.2, r: 0 },
    { t: 'desk', x: 0, z: 19.4, r: 0 },
    { t: 'desk', x: 5.6, z: 19.2, r: 0 },
    { t: 'monitor', x: -5.6, z: 19.1, r: 0, y: 0.79, label: '관제 모니터' },
    { t: 'monitor', x: 0, z: 19.3, r: 0, y: 0.79, label: '관제 모니터' },
    { t: 'monitor', x: 5.6, z: 19.1, r: 0, y: 0.79, label: '관제 모니터' },
    { t: 'chair', x: -5.6, z: 20.5, r: 0.2 },
    { t: 'chair', x: 0.1, z: 20.7, r: -0.3 },
    { t: 'chair', x: 5.5, z: 20.5, r: 0.4 },
    { t: 'cabinet', x: -8.9, z: 22.4, r: 0.1 },
    { t: 'cabinet', x: 8.9, z: 22.4, r: -0.1 },
    { t: 'crate', x: 9.2, z: 15.4, r: 0.2 },
    { t: 'crate', x: 9.2, z: 16.4, r: -0.2, cardboard: true, tall: 0.5 },
    { t: 'crate', x: -9.2, z: 15.2, r: -0.1 },
    { t: 'cooler', x: -9.3, z: 3.4, r: 0.3 },
    { t: 'w-screen', x: -11.84, z: 17.2, r: Math.PI / 2, y: 2.5, label: '상황 전광판' },
    // 초대형 AI 슈퍼컴퓨터 클러스터 — 방 한가운데의 보스
    { t: 'cluster', x: 0, z: 15.4, r: 0 },
    // 넓어진 양쪽 벽을 따라 보강한 랙·캐비닛·상자
    { t: 'rack', x: -10.6, z: 8.6, r: Math.PI / 2 },
    { t: 'rack', x: -10.6, z: 11.1, r: Math.PI / 2 },
    { t: 'rack', x: 10.6, z: 8.6, r: -Math.PI / 2 },
    { t: 'rack', x: 10.6, z: 11.1, r: -Math.PI / 2 },
    { t: 'cabinet', x: 10.9, z: 4.4, r: -Math.PI / 2 },
    { t: 'cabinet', x: -10.9, z: 20.6, r: Math.PI / 2 },
    { t: 'cabinet', x: 10.9, z: 20.2, r: -Math.PI / 2 },
    { t: 'cooler', x: 10.8, z: 3.3, r: -0.3 },
    { t: 'crate', x: -10.8, z: 5.6, r: 0.2 },
    { t: 'crate', x: 11.0, z: 13.6, r: -0.2, cardboard: true, tall: 0.5 },
    { t: 'crate', x: 11.0, z: 14.6, r: 0.15 },
    { t: 'monitor', x: -10.3, z: 24.2, r: 0, y: 0.79, label: '관제 모니터' },
    { t: 'desk', x: -10.3, z: 24.6, r: Math.PI / 2 },
    { t: 'chair', x: -9.2, z: 24.4, r: 1.4 },
  ],
  SOXL: [
    { t: 'machine', x: -5.6, z: 5.6, r: 0.15, color: 0xd9dde2, label: 'EUV 노광 장비' },
    { t: 'machine', x: 5.6, z: 5.6, r: -0.15, color: 0xcfd6dd, label: '식각 장비' },
    { t: 'machine', x: 0, z: 8.4, r: 0, color: 0xc8cfd6, label: '검사 장비' },
    { t: 'cassette', x: -7.0, z: 11.4, r: 0.2 },
    { t: 'cassette', x: -6.3, z: 11.9, r: -0.3 },
    { t: 'cassette', x: 6.6, z: 11.6, r: 0.4 },
    { t: 'cassette', x: 7.3, z: 11.1, r: -0.2 },
    { t: 'wafer', x: -7.6, z: 13.4, r: 0 },
    { t: 'wafer', x: 7.6, z: 13.4, r: 0 },
    { t: 'cylinder', x: -9.1, z: 8.2, r: 0, color: 0x5c8f7a },
    { t: 'cylinder', x: -9.1, z: 9.1, r: 0, color: 0x8f7a52 },
    { t: 'cylinder', x: -9.1, z: 10.0, r: 0, color: 0x6a6f9a },
    { t: 'cart', x: -8.6, z: 16.4, r: 0.3 },
    { t: 'cart', x: 8.6, z: 16.6, r: -0.4 },
    { t: 'cart', x: 0.2, z: 21.4, r: 1.1 },
    { t: 'cassette', x: -0.8, z: 11.9, r: 0.5 },
    { t: 'crate', x: 4.4, z: 18.2, r: 0.3 },
    { t: 'drum', x: -4.6, z: 20.4, r: 0, color: 0x6f7a4a },
    { t: 'drum', x: 9.0, z: 14.4, r: 0, color: 0x6f7a4a },
    { t: 'drum', x: 9.0, z: 15.3, r: 0, color: 0x7a5f4a },
    { t: 'crate', x: -8.9, z: 18.6, r: 0.1, cardboard: true, tall: 0.5 },
    { t: 'crate', x: -8.9, z: 19.5, r: -0.1 },
    { t: 'crate', x: 8.9, z: 19.2, r: 0.2 },
    { t: 'cabinet', x: 8.9, z: 22.9, r: 0 },
    { t: 'w-screen', x: -11.84, z: 15.2, r: Math.PI / 2, y: 2.5, label: '수율 현황판' },
    // 초대형 EUV 웨이퍼 팹 라인 — 방 한가운데의 보스
    { t: 'fab', x: 0, z: 15.4, r: 0 },
    // 넓어진 양쪽 벽을 따라 보강한 가스통·드럼·상자·카트
    { t: 'cylinder', x: -10.7, z: 8.0, r: 0, color: 0x6a6f9a },
    { t: 'cylinder', x: -10.7, z: 8.9, r: 0, color: 0x8f7a52 },
    { t: 'cylinder', x: -10.7, z: 9.8, r: 0, color: 0x5c8f7a },
    { t: 'drum', x: 10.7, z: 13.4, r: 0, color: 0x6f7a4a },
    { t: 'drum', x: 10.7, z: 14.3, r: 0, color: 0x7a5f4a },
    { t: 'drum', x: -10.7, z: 13.6, r: 0, color: 0x4a5f7a },
    { t: 'cart', x: -10.4, z: 6.2, r: 0.4 },
    { t: 'cart', x: 10.4, z: 6.4, r: -0.3 },
    { t: 'crate', x: 10.9, z: 20.4, r: 0.2 },
    { t: 'crate', x: 10.9, z: 21.3, r: -0.15, cardboard: true, tall: 0.5 },
    { t: 'crate', x: -10.9, z: 20.8, r: 0.1 },
    { t: 'cassette', x: 10.6, z: 10.6, r: 0.3 },
    { t: 'cassette', x: -10.6, z: 11.4, r: -0.2 },
    { t: 'w-screen', x: 11.84, z: 16.6, r: -Math.PI / 2, y: 2.5, label: 'EUV 상태판' },
  ],
  TSLA: [
    { t: 'car', x: -6.6, z: 7.0, r: 0.3, color: 0x8f2f2f, label: 'Model Y · 레드' },
    { t: 'car', x: 6.6, z: 7.2, r: -0.28, color: 0x2f6f8f, label: 'Model Y · 블루' },
    { t: 'charger', x: -9.1, z: 5.0, r: Math.PI / 2 },
    { t: 'charger', x: -9.1, z: 6.4, r: Math.PI / 2 },
    { t: 'charger', x: 9.1, z: 5.0, r: -Math.PI / 2 },
    { t: 'bench', x: -10.6, z: 17.6, r: 0.1 },
    { t: 'bench', x: 6.4, z: 15.8, r: -0.12 },
    { t: 'tires', x: -10.9, z: 9.6, r: 0 },
    { t: 'tires', x: 9.1, z: 12.6, r: 0, count: 2 },
    { t: 'tires', x: -2.2, z: 20.6, r: 0, count: 3 },
    { t: 'drum', x: 2.6, z: 21.0, r: 0, color: 0x7a6a4a },
    { t: 'drum', x: 3.5, z: 20.6, r: 0, color: 0x4a5f7a },
    { t: 'crate', x: -8.7, z: 20.0, r: 0.2 },
    { t: 'crate', x: -8.7, z: 20.9, r: -0.3, cardboard: true, tall: 0.52 },
    { t: 'crate', x: 8.8, z: 19.6, r: 0.1 },
    { t: 'shelf', x: 8.9, z: 16.9, r: -Math.PI / 2 },
    { t: 'cart', x: 2.7, z: 16.4, r: 0.4 },
    { t: 'car', x: 0, z: 10.6, r: 0.08, color: 0xe8e3d8, label: 'Model Y · 폐차' },
    { t: 'crate', x: -4.4, z: 18.4, r: 0.2 },
    { t: 'w-screen', x: -11.84, z: 17.6, r: Math.PI / 2, y: 2.5, label: '쇼룸 스크린' },
    // 사이버트럭 — 각진 스테인리스 차체, 부위별 다단계 파괴.
    // 일반 Model Y보다 1.5배 큰 차체라 앞뒤 7.4m를 비워 두고 왼쪽 벽 기둥 자리에 세운다.
    { t: 'cybertruck', x: -6.9, z: 13.6, r: 0.12, scale: 1.5 },
    // 색이 다른 폐차 한 대 더 — 스폰 오른쪽 벽을 따라
    { t: 'car', x: 7.15, z: 21.9, r: 0.1, color: 0x4f6b4a, label: 'Model Y · 올리브 폐차' },
    // 뜯겨 나온 문·범퍼·보닛 — 벽에 기대어 놓았다
    { t: 'part', part: 'door', x: -9.85, z: 14.2, r: Math.PI / 2, color: 0x8f2f2f, label: '뜯긴 문 · 레드' },
    { t: 'part', part: 'door', x: 9.85, z: 9.2, r: -Math.PI / 2, color: 0x2f6f8f, label: '뜯긴 문 · 블루' },
    { t: 'part', part: 'bumper', x: -10.7, z: 7.4, r: 0.12, color: 0x8f2f2f, label: '뜯긴 앞범퍼' },
    { t: 'part', part: 'bumper', x: 9.5, z: 14.5, r: -0.15, color: 0x2f6f8f, label: '뜯긴 뒷범퍼' },
    { t: 'part', part: 'hood', x: -6.6, z: 2.6, r: 0.06, color: 0xe8e3d8, label: '뜯긴 보닛' },
    // 배터리 팩 · 공구함 · 케이블 릴 · 안전 콘
    { t: 'battery', x: 4.9, z: 19.4, r: 0.18 },
    { t: 'battery', x: -3.5, z: 24.6, r: -0.2 },
    { t: 'battery', x: 8.5, z: 9.2, r: 0.1 },
    { t: 'toolbox', x: -10.5, z: 8.9, r: 0.2 },
    { t: 'toolbox', x: 8.55, z: 23.4, r: -0.25 },
    { t: 'reel', x: -2.7, z: 3.3, r: 0.3 },
    { t: 'reel', x: 2.8, z: 3.2, r: -0.2 },
    { t: 'cone', x: -4.7, z: 3.2, r: 0 },
    { t: 'cone', x: 4.7, z: 3.1, r: 0 },
    { t: 'cone', x: -3.7, z: 6.7, r: 0 },
    { t: 'cone', x: 3.7, z: 6.5, r: 0 },
    { t: 'cone', x: 0, z: 16.2, r: 0 },
    { t: 'cone', x: -1.9, z: 25.4, r: 0 },
    { t: 'cone', x: 2.1, z: 25.5, r: 0 },
    // 충전기 외장 추가 · 타이어·드럼·상자 더미
    { t: 'charger', x: 9.1, z: 6.4, r: -Math.PI / 2, color: 0xcfd6da },
    { t: 'charger', x: -9.1, z: 7.9, r: Math.PI / 2, color: 0xd7d2c8 },
    { t: 'tires', x: -10.9, z: 12.0, r: 0, count: 2 },
    { t: 'tires', x: 9.0, z: 18.9, r: 0, count: 3 },
    { t: 'drum', x: -4.9, z: 21.9, r: 0, color: 0x6f7a4a },
    { t: 'drum', x: 4.9, z: 22.6, r: 0, color: 0x7a5f4a },
    { t: 'drum', x: 9.0, z: 11.0, r: 0, color: 0x4a5f7a },
    { t: 'crate', x: -6.4, z: 25.9, r: 0.1 },
    { t: 'crate', x: 6.4, z: 25.6, r: -0.15, cardboard: true, tall: 0.55 },
    { t: 'crate', x: -9.2, z: 18.0, r: 0.3 },
    { t: 'cart', x: -2.9, z: 14.2, r: 0.35 },
    { t: 'cart', x: 3.1, z: 14.4, r: -0.4 },
    { t: 'shelf', x: -9.4, z: 21.6, r: Math.PI / 2 },
    // 넓어진 양쪽 벽을 따라 보강한 타이어·드럼·상자·콘·충전기
    { t: 'tires', x: 10.9, z: 10.4, r: 0, count: 2 },
    { t: 'tires', x: -10.9, z: 10.8, r: 0, count: 3 },
    { t: 'drum', x: 10.9, z: 17.8, r: 0, color: 0x7a6a4a },
    { t: 'drum', x: -10.9, z: 19.4, r: 0, color: 0x4a5f7a },
    { t: 'drum', x: 10.9, z: 24.4, r: 0, color: 0x6f7a4a },
    { t: 'crate', x: -10.9, z: 24.2, r: 0.2 },
    { t: 'crate', x: 10.9, z: 21.8, r: -0.2, cardboard: true, tall: 0.52 },
    { t: 'crate', x: 10.9, z: 25.8, r: 0.1 },
    { t: 'cone', x: -10.4, z: 13.8, r: 0 },
    { t: 'cone', x: 10.4, z: 13.9, r: 0 },
    { t: 'cone', x: -10.5, z: 26.2, r: 0 },
    { t: 'cone', x: 10.4, z: 27.8, r: 0 },
    { t: 'toolbox', x: -10.8, z: 6.4, r: 0.3 },
    { t: 'reel', x: 10.6, z: 3.6, r: -0.3 },
    { t: 'battery', x: -10.8, z: 3.2, r: 0.2 },
    { t: 'charger', x: 11.9, z: 8.2, r: -Math.PI / 2, color: 0xd7d2c8 },
    { t: 'shelf', x: 10.9, z: 26.4, r: -Math.PI / 2 },
  ],
};

const BUILDERS = {
  rack: buildRack,
  monitor: buildMonitor,
  desk: buildDesk,
  chair: buildChair,
  cabinet: buildCabinet,
  crate: buildCrate,
  cassette: buildCassette,
  wafer: buildWaferStand,
  machine: buildMachine,
  cylinder: buildCylinder,
  drum: buildDrum,
  cart: buildCart,
  tires: buildTires,
  charger: buildCharger,
  bench: buildBench,
  shelf: buildShelf,
  cooler: buildCooler,
  'w-screen': buildWallScreen,
  part: buildLoosePart,
  battery: buildBattery,
  cone: buildCone,
  toolbox: buildToolbox,
  reel: buildCableReel,
};

/* -------------------------------- 부수기 -------------------------------- */

const KIND_RULES = {
  metal: { sound: 'smashMetal', breakSound: 'smashMetalBreak', color: [1, 0.72, 0.32], crack: false, shake: 0.3 },
  glass: { sound: 'smashGlass', breakSound: 'smashSiliconBreak', color: [0.72, 0.94, 1], crack: true, shake: 0.22 },
  silicon: { sound: 'smashSilicon', breakSound: 'smashSiliconBreak', color: [0.8, 0.9, 1], crack: true, shake: 0.2 },
  wood: { sound: 'smashWood', breakSound: 'smashWoodBreak', color: [0.85, 0.66, 0.4], crack: false, shake: 0.3 },
  rubber: { sound: 'smashRubber', breakSound: 'smashRubberBreak', color: [0.6, 0.6, 0.62], crack: false, shake: 0.24 },
  car: { sound: 'smashCar', breakSound: 'smashBumper', color: [1, 0.78, 0.38], crack: false, shake: 0.42 },
};

export function createBreakables(THREE, market, options = {}) {
  const group = new THREE.Group();
  const M = themeMaterials(THREE, market);
  const fx = createFx(THREE, group);
  const dentTex = dentTexture(THREE);
  const crackTex = [crackTexture(THREE, 0), crackTexture(THREE, 0.8), crackTexture(THREE, 1.7)];
  const props = [];
  const meshToProp = new Map();
  const reduced = options.reducedMotion ?? false;

  const WRECK_BUILDERS = {
    car: spec => buildWreck(THREE, { color: spec.color, fx, reduced, index: props.length }),
    cybertruck: spec => buildCybertruck(THREE, { fx, reduced, scale: spec.scale ?? 1.5 }),
    cluster: () => buildCluster(THREE, { fx, reduced }),
    fab: () => buildFabLine(THREE, { fx, reduced }),
  };

  for (const spec of LAYOUT[market] ?? LAYOUT.IREN) {
    // 폐차·사이버트럭·초대형 구조물 — 부위별 다단계 손상을 가진 특수 물건.
    const makeWreck = WRECK_BUILDERS[spec.t];
    if (makeWreck) {
      const wreck = makeWreck(spec);
      const ruler = new THREE.Group();
      ruler.position.set(spec.x, 0, spec.z);
      ruler.rotation.y = spec.r ?? 0;
      ruler.add(wreck.group);
      group.add(ruler);
      // 바닥 그을음판·섀시 같은 숨은 판까지 상자 크기에 들어오지 않도록 차체 크기로 직접 잡는다.
      ruler.updateMatrixWorld(true);
      // 확대한 차체는 모델 좌표가 작으므로 배율을 곱해 실제 크기 상자를 만든다.
      const k = wreck.scale ?? 1;
      const box = new THREE.Box3(
        new THREE.Vector3(-wreck.size.w * k / 2, 0, -wreck.size.d * k / 2),
        new THREE.Vector3(wreck.size.w * k / 2, wreck.size.h * k, wreck.size.d * k / 2),
      ).applyMatrix4(ruler.matrixWorld);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const entry = {
        key: spec.t + ':' + props.length,
        type: spec.t,
        label: wreck.label,
        kind: wreck.kind ?? 'car',
        threshold: 1,
        group: ruler,
        hitMeshes: wreck.hitMeshes,
        center,
        size,
        wreck,
        hits: () => wreck.hits(),
        broken: () => wreck.collapsed(),
        progress: () => (wreck.collapsed() ? 1 : wreck.damage()),
        distanceTo(x, z) { return wreck.localDistance(x, z); },
        targetFor(fromX, fromZ) { return wreck.nextTarget(fromX, fromZ); },
        strikePoint(fromX, fromZ) {
          const target = wreck.nextTarget(fromX, fromZ);
          return target ? target.point : center.clone();
        },
        hit(point, normal, mesh, power = 1, tool = 'fist') {
          return wreck.strike({ point, normal, mesh, power, tool });
        },
        update(dt) { wreck.update(dt); },
        reset() { wreck.reset(); },
        setGhost: makeGhost(ruler),
        dispose() {},
      };
      for (const mesh of wreck.hitMeshes) meshToProp.set(mesh, entry);
      props.push(entry);
      continue;
    }
    const builder = BUILDERS[spec.t];
    if (!builder) continue;
    const prop = builder(THREE, M, spec);
    const ruler = new THREE.Group();
    ruler.position.set(spec.x, 0, spec.z);
    ruler.rotation.y = spec.r ?? 0;
    if (spec.y) ruler.position.y = spec.y;
    ruler.add(prop.group);
    group.add(ruler);

    const box = new THREE.Box3().setFromObject(ruler);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const rules = KIND_RULES[prop.kind] ?? KIND_RULES.metal;
    const state = {
      hits: 0,
      stage: 0,
      broken: false,
      jolt: 0,
      baseY: ruler.position.y,
      leanX: 0,
      leanZ: 0,
      decals: [],
      debris: [],
      detach: [],
    };

    const dentMap = new Map();
    for (const dentable of prop.dentables ?? []) {
      dentMap.set(dentable.mesh, dentable);
      dentMap.set(dentable.mesh.uuid, dentable);
    }

    // 떨어져 나가는 패널·범퍼는 원래 자리를 기억해 두었다가 다시 채우기에서 되돌린다.
    const homes = new Map();
    function detach(object, velocity, spin, radius) {
      if (!homes.has(object)) {
        homes.set(object, {
          parent: object.parent,
          position: object.position.clone(),
          quaternion: object.quaternion.clone(),
          visible: object.visible,
        });
      }
      state.debris.push(object);
      fx.debris.fall(object, { velocity, spin, radius });
    }

    function addHitMark(point, normal) {
      const local = ruler.worldToLocal(point.clone());
      const localNormal = normal.clone().applyQuaternion(ruler.getWorldQuaternion(new THREE.Quaternion()).invert());
      const size = clamp(Math.max(state.size?.x ?? 1, state.size?.z ?? 1) * 0.5, 0.22, 0.55);
      const texture = rules.crack ? crackTex[(state.hits + state.decals.length) % crackTex.length] : dentTex;
      state.decals.push(surfaceDecal(THREE, ruler, texture, local, localNormal, size));
      while (state.decals.length > 16) {
        const oldest = state.decals.shift();
        oldest.parent?.remove(oldest);
        oldest.geometry.dispose();
        oldest.material.dispose();
      }
    }

    function burst(point, normal, count, power = 1) {
      fx.burst(point, normal, count, rules.color, power);
      if (!reduced) fx.flash(point, 0.5 * power);
    }

    function spawnShards(point, count, material, color) {
      for (let i = 0; i < count; i += 1) {
        const shard = new THREE.Mesh(
          new THREE.BoxGeometry(rnd(0.05, 0.14), rnd(0.008, 0.03), rnd(0.04, 0.12)),
          material ?? new THREE.MeshStandardMaterial({ color: color ?? 0x9fb8c8, roughness: 0.2, metalness: 0.6, transparent: true, opacity: 0.9 }),
        );
        shard.position.copy(point).add(new THREE.Vector3(rnd(-0.2, 0.2), rnd(-0.2, 0.3), rnd(-0.2, 0.2)));
        shard.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
        group.add(shard);
        state.debris.push(shard);
        fx.debris.fall(shard, {
          velocity: [rnd(-1.9, 1.9), rnd(0.6, 2.6), rnd(-1.6, 1.9)],
          spin: [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)],
          radius: 0.03,
        });
      }
    }

    function spawnChunks(point, count, material, scale = 1) {
      for (let i = 0; i < count; i += 1) {
        const chunk = new THREE.Mesh(
          new THREE.BoxGeometry(rnd(0.1, 0.26) * scale, rnd(0.06, 0.16) * scale, rnd(0.1, 0.24) * scale),
          material,
        );
        chunk.position.copy(point).add(new THREE.Vector3(rnd(-0.25, 0.25), rnd(-0.1, 0.4), rnd(-0.25, 0.25)));
        chunk.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
        group.add(chunk);
        state.debris.push(chunk);
        fx.debris.fall(chunk, {
          velocity: [rnd(-1.6, 1.6), rnd(0.8, 2.4), rnd(-1.4, 1.6)],
          spin: [rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)],
          radius: 0.06,
        });
      }
    }

    const setGhost = makeGhost(ruler);

    // 단계마다 눈에 보이게 망가뜨린다 — 찌그러짐 → 기울고 불꽃 → 최종 파손.
    function stageCue(stage, point, normal) {
      const rule = rules;
      const away = new THREE.Vector3(center.x - point.x, 0, center.z - point.z);
      if (away.lengthSq() < 0.0001) away.set(0, 0, 1);
      away.normalize();
      const lean = stage === 1 ? 0.05 : 0.115;
      state.leanX = away.z * lean;
      state.leanZ = -away.x * lean;
      ruler.rotation.x = state.leanX;
      ruler.rotation.z = state.leanZ;
      if (!reduced) {
        fx.flash(point, 0.7 + stage * 0.5);
        fx.shake(rule.shake * (stage === 1 ? 0.3 : 0.62));
      }
      fx.burst(point, normal, stage === 1 ? 12 : 22, rule.color, stage === 1 ? 1.0 : 1.5);
      const particle = josa(prop.label, ['이', '가']);
      if (stage === 1) {
        document.dispatchEvent(new CustomEvent('afterbell:toast', {
          detail: { message: `\u{1F527} ${prop.label}${particle} 찌그러졌어요 — 한 대 더!`, kind: 'break' },
        }));
      } else {
        // 두 번째 단계 — 불꽃이 튀고 옆으로 기운다
        fx.burst(point, normal, 12, [1, 0.55, 0.2], 1.3);
        sfx.sparkle?.();
        document.dispatchEvent(new CustomEvent('afterbell:toast', {
          detail: { message: `\u26A1 ${prop.label}에서 불꽃이 튀며 심하게 망가졌어요 — 이제 한 대만 더!`, kind: 'break' },
        }));
      }
    }

    function breakApart(point, normal) {
      const rule = rules;
      sfx[rule.breakSound]?.();
      burst(point, normal, 26, 1.6);
      if (!reduced) fx.shake(rule.shake + 0.2);
      fx.flash(point, 1.2);
      const away = new THREE.Vector3(center.x - point.x, 0, center.z - point.z);
      if (away.lengthSq() < 0.01) away.set(0, 0, 1);
      away.normalize();
      const style = prop.style;

      if (style === 'topple') {
        const axis = Math.abs(away.x) > Math.abs(away.z) ? 'z' : 'x';
        const sign = axis === 'z' ? -Math.sign(away.x || 1) : Math.sign(away.z || 1);
        const tilt = (Math.PI / 2) * 0.94 * (reduced ? 1 : 1);
        const startY = ruler.rotation[axis];
        fx.animate(reduced ? 0.01 : 0.62, p => {
          const ease = 1 - Math.pow(1 - p, 2.2);
          ruler.rotation[axis] = startY + sign * tilt * ease;
          ruler.position.y = Math.max(0, state.baseY - 0.04 * ease);
        });
        for (const panel of prop.panels ?? []) {
          detach(panel,
            [away.x * 1.4 + rnd(-0.6, 0.6), rnd(0.4, 1.4), away.z * 1.4 + rnd(-0.6, 0.6)],
            [rnd(-4, 4), rnd(-4, 4), rnd(-4, 4)],
            0.12);
        }
        spawnChunks(new THREE.Vector3(center.x, Math.min(1.2, center.y), center.z), 6, M.steelDark, 0.9);
      } else if (style === 'collapse') {
        const startY = ruler.position.y;
        fx.animate(reduced ? 0.01 : 0.55, p => {
          const ease = 1 - Math.pow(1 - p, 2);
          ruler.scale.y = 1 - 0.42 * ease;
          ruler.position.y = startY;
          ruler.rotation.z = 0.04 * ease;
        });
        spawnChunks(new THREE.Vector3(center.x, center.y, center.z), 7, prop.kind === 'wood' ? M.wood : M.steel, 0.85);
      } else if (style === 'shatter') {
        for (const panel of prop.panels ?? []) {
          if (!homes.has(panel)) {
            homes.set(panel, { parent: panel.parent, position: panel.position.clone(), quaternion: panel.quaternion.clone(), visible: panel.visible });
          }
          panel.visible = false;
        }
        spawnShards(new THREE.Vector3(point.x, point.y, point.z), 16, undefined, prop.kind === 'glass' ? 0xbfe8ff : 0xc8d8ff);
        fx.animate(reduced ? 0.01 : 0.5, p => {
          ruler.rotation.z = 0.06 * p;
          ruler.position.y = state.baseY - 0.02 * p;
        });
        spawnChunks(new THREE.Vector3(center.x, Math.max(0.3, center.y - 0.3), center.z), 4, M.steelDark, 0.7);
      } else if (style === 'settle') {
        const bumper = prop.parts?.bumper;
        if (bumper) detach(bumper, [away.x * 1.2, 0.6, away.z * 1.2 + 1.2], [2.2, 0.6, 1.4], 0.16);
        fx.animate(reduced ? 0.01 : 0.6, p => {
          ruler.position.y = state.baseY - 0.1 * p;
          ruler.rotation.z = 0.035 * p;
        });
        spawnShards(new THREE.Vector3(point.x, point.y, point.z), 12, undefined, 0x2a3a48);
      } else { // scatter
        for (const part of prop.extra ?? []) {
          detach(part, [rnd(-1.8, 1.8), rnd(0.5, 2.0), rnd(-1.8, 1.8)], [rnd(-7, 7), rnd(-7, 7), rnd(-7, 7)], 0.12);
        }
        for (const panel of prop.panels ?? []) {
          if (!homes.has(panel)) {
            homes.set(panel, { parent: panel.parent, position: panel.position.clone(), quaternion: panel.quaternion.clone(), visible: panel.visible });
          }
          panel.visible = false;
        }
        spawnChunks(new THREE.Vector3(point.x, point.y, point.z), 8, prop.kind === 'wood' ? M.wood : M.steelDark, 0.8);
        fx.animate(reduced ? 0.01 : 0.45, p => {
          ruler.scale.setScalar(1 - 0.55 * p);
          ruler.position.y = state.baseY - 0.04 * p;
        });
      }
    }

    const entry = {
      key: spec.t + ':' + props.length,
      type: spec.t,
      label: prop.label,
      kind: prop.kind,
      threshold: prop.threshold,
      group: ruler,
      hitMeshes: prop.hitMeshes.filter(Boolean),
      center,
      size,
      hits: () => state.hits,
      broken: () => state.broken,
      stage: () => state.stage,
      progress: () => (state.broken ? 1 : state.hits / prop.threshold),
      distanceTo(x, z) {
        const dx = Math.max(0, Math.abs(x - center.x) - size.x / 2);
        const dz = Math.max(0, Math.abs(z - center.z) - size.z / 2);
        return Math.hypot(dx, dz);
      },
      strikePoint(fromX, fromZ) {
        const y = clamp(center.y, 0.6, 1.35);
        const dx = fromX - center.x;
        const dz = fromZ - center.z;
        const length = Math.hypot(dx, dz) || 1;
        return new THREE.Vector3(
          center.x + (dx / length) * (size.x / 2) * 0.92,
          y,
          center.z + (dz / length) * (size.z / 2) * 0.92,
        );
      },
      hit(point, normal, mesh, power = 1, tool = 'fist') {
        if (state.broken) return 'done';
        // 기를 모아 떼면 한 방에 여러 대가 꽂힌다 — 풀차지 앞에서는 얇은 물건이 그자리에서 부서진다.
        state.hits += Math.max(1, Math.round(power / 1.2));
        state.jolt = 1;
        const threshold = Math.max(3, prop.threshold);
        const nextStage = state.hits >= threshold ? 3
          : state.hits >= Math.ceil(threshold * 0.66) ? 2
            : state.hits >= Math.ceil(threshold * 0.34) ? 1 : 0;
        const dentable = dentMap.get(mesh) ?? dentMap.get(mesh?.uuid);
        if (dentable) {
          const local = dentable.mesh.worldToLocal(point.clone());
          const bite = (tool === 'hammer' ? 0.045 : 0.03) * clamp(power, 0.6, 2.2) * (1 + nextStage * 0.4);
          dentable.dent(local, 0.02 + Math.random() * 0.02 + Math.min(0.05, bite * 0.45), 0.22 + Math.random() * 0.1);
        }
        addHitMark(point, normal);
        burst(point, normal, 9 + nextStage * 6, 0.9 + nextStage * 0.25);
        sfx[rules.sound]?.();
        if (nextStage > state.stage && nextStage < 3) {
          state.stage = nextStage;
          stageCue(nextStage, point, normal);
        }
        if (state.hits >= threshold) {
          state.broken = true;
          state.stage = 3;
          setGhost(0);
          breakApart(point, normal);
          return 'break';
        }
        return 'hit';
      },
      setGhost,
      update(dt) {
        if (state.jolt > 0) {
          state.jolt = Math.max(0, state.jolt - dt * 5);
          const amount = state.jolt * 0.012;
          ruler.position.x = (ruler.userData.baseX ?? ruler.position.x) + Math.sin(performance.now() / 28) * amount;
          ruler.position.z = (ruler.userData.baseZ ?? ruler.position.z) + Math.cos(performance.now() / 33) * amount;
        }
      },
      reset() {
        state.hits = 0;
        state.stage = 0;
        state.broken = false;
        state.jolt = 0;
        state.leanX = 0;
        state.leanZ = 0;
        setGhost(0);
        ruler.position.set(spec.x, state.baseY, spec.z);
        ruler.rotation.set(0, spec.r ?? 0, 0);
        ruler.scale.set(1, 1, 1);
        for (const dentable of prop.dentables ?? []) dentable.reset();
        for (const decal of state.decals) {
          decal.parent?.remove(decal);
          decal.geometry.dispose();
          decal.material.dispose();
        }
        state.decals.length = 0;
        for (const [object, home] of homes) {
          if (home.parent) home.parent.add(object);
          object.position.copy(home.position);
          object.quaternion.copy(home.quaternion);
          object.visible = home.visible;
        }
        for (const item of state.debris) if (!homes.has(item)) item.parent?.remove(item);
        state.debris.length = 0;
        for (const panel of prop.panels ?? []) panel.visible = true;
      },
      dispose() { /* 그룹 단위로 정리한다 */ },
    };
    ruler.userData.baseX = ruler.position.x;
    ruler.userData.baseZ = ruler.position.z;
    state.size = size;
    for (const mesh of entry.hitMeshes) meshToProp.set(mesh, entry);
    props.push(entry);
  }

  const colliders = [];
  for (const prop of props) {
    // 벽에 걸린 전광판처럼 바닥에 닿지 않는 물건은 길을 막지 않는다.
    if (prop.center.y - prop.size.y / 2 > 0.4) continue;
    const halfW = prop.size.x / 2;
    const halfD = prop.size.z / 2;
    colliders.push({
      minX: prop.center.x - halfW + 0.02,
      maxX: prop.center.x + halfW - 0.02,
      minZ: prop.center.z - halfD + 0.02,
      maxZ: prop.center.z + halfD - 0.02,
      h: Math.max(0.6, prop.size.y),
      breakable: prop,
    });
  }

  function stats() {
    const broken = props.filter(prop => prop.broken()).length;
    return {
      broken,
      total: props.length,
      percent: Math.round((broken / Math.max(1, props.length)) * 100),
      complete: broken === props.length && props.length > 0,
    };
  }

  return {
    group,
    props,
    colliders,
    stats,
    // 필살기 폭발 연출 — 바닥 충격파 고리·파편·섬광·화면 흔들림을 한 번에.
    blast(point, options = {}) {
      fx.shockwave(point, options);
      if (options.sparks) {
        fx.sparks.burst(
          new THREE.Vector3(point.x, point.y + 0.2, point.z),
          new THREE.Vector3(0, 1, 0),
          options.sparks,
          options.color ?? [1, 0.8, 0.4],
          2.1 + (options.power ?? 1) * 0.5,
        );
      }
      fx.chips(point, options.chips ?? 12, options.chipColor);
      fx.flash(point, options.flash ?? 1.3);
      fx.shake(options.shake ?? 0.35);
    },
    strike(prop, point, normal, mesh, power = 1, tool = 'fist') {
      return prop.hit(point, normal, mesh, power, tool);
    },
    pick(raycaster) {
      const hits = raycaster.intersectObjects(props.flatMap(prop => prop.hitMeshes), false);
      for (const hit of hits) {
        const prop = meshToProp.get(hit.object);
        if (prop && !prop.broken()) {
          return { prop, point: hit.point, normal: hit.face?.normal?.clone().transformDirection(hit.object.matrixWorld) ?? new THREE.Vector3(0, 1, 0), mesh: hit.object };
        }
      }
      return null;
    },
    nearest(x, z, maxDistance = 1.5) {
      let best;
      for (const prop of props) {
        if (prop.broken()) continue;
        const distance = prop.distanceTo(x, z);
        if (distance <= maxDistance && (!best || distance < best.distance)) best = { prop, distance };
      }
      return best;
    },
    reset() {
      fx.clear();
      for (const prop of props) prop.reset();
    },
    get flashes() { return fx.flashes; },
    update(dt) {
      fx.update(dt);
      for (const prop of props) prop.update(dt);
    },
    shake() { return fx.shakeAmount(); },
    dispose() { fx.clear(); },
  };
}
