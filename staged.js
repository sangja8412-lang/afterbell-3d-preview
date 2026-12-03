// staged.js — 부위별 다단계 파괴 엔진
//
// 테슬라 폐차(buildWreck)에서 쓰던 방식을 초대형 구조물(아이렌 AI 클러스터,
// SOXL 팹 라인)과 사이버트럭까지 함께 쓰도록 일반화했다.
//   · 부위마다 손상 → 기능 이상 → 부품 탈락(3단계)
//   · 구조물 전체가 충분히 망가지면 최종 붕괴 — 껍데기를 걷어 내고
//     남는 뼈대(잔해)만 보여 준다.
//   · 다시 채우기(reset)로 모든 부위·파편·흔적을 원래대로 돌린다.
// 부서진 상태는 이 화면의 3D 지오메트리에만 남는다.

import { sfx } from './audio.js?v=20261203d';

export const STAGES = ['정상', '외관 손상', '기능 이상', '부품 탈락', '최종 붕괴'];

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rnd = (a, b) => a + Math.random() * (b - a);
export const josa = (word, pair) => pair[(word.charCodeAt(word.length - 1) - 0xac00) % 28 === 0 ? 1 : 0];

/* ------------------------------- 질감 ------------------------------- */

export function canvasTexture(THREE, width, height, draw, options = {}) {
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

export function grunge(ctx, w, h, count, alpha, light = 0) {
  for (let i = 0; i < count; i += 1) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = Math.random() * 2.4 + 0.4;
    ctx.fillStyle = light ? `rgba(255,255,255,${alpha * Math.random()})` : `rgba(0,0,0,${alpha * Math.random()})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function crackTexture(THREE, seed = 0) {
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

export function scuffTexture(THREE, tint = '210,228,240') {
  return canvasTexture(THREE, 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = `rgba(${tint},0.5)`;
    for (let i = 0; i < 16; i += 1) {
      ctx.lineWidth = 0.6 + Math.random() * 2.2;
      ctx.beginPath();
      const x = Math.random() * w;
      const y = Math.random() * h;
      ctx.moveTo(x, y);
      ctx.lineTo(x + rnd(-46, 46), y + rnd(-16, 16));
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    glow.addColorStop(0, 'rgba(6,9,12,0.5)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }, { clamp: true });
}

export function scorchTexture(THREE) {
  return canvasTexture(THREE, 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    glow.addColorStop(0, 'rgba(8,6,5,0.9)');
    glow.addColorStop(0.45, 'rgba(18,13,10,0.62)');
    glow.addColorStop(0.8, 'rgba(28,20,14,0.22)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    grunge(ctx, w, h, 90, 0.22);
  }, { clamp: true });
}

export function smokeTexture(THREE) {
  return canvasTexture(THREE, 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    glow.addColorStop(0, 'rgba(120,118,114,0.72)');
    glow.addColorStop(0.55, 'rgba(80,78,76,0.32)');
    glow.addColorStop(1, 'rgba(40,40,40,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }, { clamp: true });
}

export function glowTexture(THREE, color = '255,236,200') {
  return canvasTexture(THREE, 64, 64, (ctx, w, h) => {
    const glow = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.34, `rgba(${color},0.72)`);
    glow.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }, { clamp: true });
}

/* ----------------------------- 조각 · 찌그러짐 ----------------------------- */

export function makeDentable(mesh, { radius = 0.3, depth = 0.045 } = {}) {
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

/* ------------------------- 지오메트리 단축 함수 ------------------------- */

export function box(THREE, parent, w, h, d, material, x = 0, y = 0, z = 0, options = {}) {
  const segments = options.segments;
  const geometry = new THREE.BoxGeometry(w, h, d, segments?.[0] ?? 1, segments?.[1] ?? 1, segments?.[2] ?? 1);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  mesh.castShadow = options.cast ?? true;
  mesh.receiveShadow = options.receive ?? true;
  parent.add(mesh);
  return mesh;
}

export function cylinder(THREE, parent, rt, rb, h, material, x = 0, y = 0, z = 0, options = {}) {
  const geometry = new THREE.CylinderGeometry(rt, rb, h, options.segments ?? 16, 1, Boolean(options.open));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  mesh.castShadow = options.cast ?? true;
  mesh.receiveShadow = options.receive ?? true;
  parent.add(mesh);
  return mesh;
}

export function quad(THREE, parent, w, h, material, x = 0, y = 0, z = 0, options = {}) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  mesh.receiveShadow = options.receive ?? false;
  mesh.castShadow = false;
  if (options.double) mesh.material.side = THREE.DoubleSide;
  parent.add(mesh);
  return mesh;
}

/* ------------------------------- 엔진 ------------------------------- */

export function createStaged(THREE, config) {
  const {
    fx,
    reduced = false,
    group,
    shell,
    label = '구조물',
    kind = 'machine',
    size = { w: 3, d: 2, h: 3 },
    half = { x: size.w / 2, z: size.d / 2 },
    remains = null,
    groundScorch = null,
    fireGlow = null,
    collapseToast = '',
    collapseAt = 0.68,
    scale = 1,
    onUpdate = null,
    onReset = null,
    onCollapse = null,
  } = config;

  // 차체를 통째로 키울 때 쓴다(사이버트럭 대형화). 모델 좌표는 그대로 두고 root만 확대한다.
  if (scale !== 1) group.scale.setScalar(scale);
  const crackTex = [crackTexture(THREE, 0), crackTexture(THREE, 1.1), crackTexture(THREE, 2.2), crackTexture(THREE, 3.1)];
  const scuffTex = [scuffTexture(THREE), scuffTexture(THREE, '240,236,224')];
  const parts = [];
  const tweens = [];
  const decals = [];
  const debris = [];
  const homes = new Map();
  const meshToPart = new Map();
  const puffs = [];
  let time = 0;
  let stage = 0;
  let collapsed = false;
  let bodyPart = null;

  /* --- 부위 등록 --- */

  function addPart(def) {
    const part = {
      progress: 0,
      stage: 0,
      done: false,
      hitCount: 0,
      gain: 1,
      kind: 'metal',
      need: [1.0, 2.2, 3.4],
      fx: {},
      toast: {},
      ...def,
    };
    parts.push(part);
    for (const mesh of part.meshes ?? []) if (mesh) meshToPart.set(mesh, part);
    if (def.body) bodyPart = part;
    return part;
  }

  function centerOf(object, local = new THREE.Vector3()) {
    const box3 = new THREE.Box3().setFromObject(object);
    box3.getCenter(local);
    shell.worldToLocal(local);
    return local;
  }

  function tween(duration, step, done, delay = 0) {
    tweens.push({ t: 0, delay, duration: Math.max(0.001, duration), step, done });
  }

  function after(delay, run) {
    tween(Math.max(0.02, delay), () => {}, run);
  }

  function detach(object, { velocity = [0, 1, 0], spin = [0, 0, 0], radius = 0.14 } = {}) {
    if (!object) return;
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
    if (!reduced) fx?.flash(point, 0.5 * power);
  }

  function shards(point, count, tint) {
    if (!fx) return;
    for (let i = 0; i < count; i += 1) {
      const shard = new THREE.Mesh(
        new THREE.BoxGeometry(rnd(0.05, 0.13), rnd(0.008, 0.026), rnd(0.04, 0.11)),
        new THREE.MeshStandardMaterial({ color: tint, roughness: 0.15, metalness: 0.55, transparent: true, opacity: 0.88 }),
      );
      shard.position.copy(point).add(new THREE.Vector3(rnd(-0.3, 0.3), rnd(-0.15, 0.35), rnd(-0.3, 0.3)));
      shard.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
      (fx.parent ?? group).add(shard);
      debris.push(shard);
      fx.debris.fall(shard, {
        velocity: [rnd(-1.7, 1.7), rnd(0.5, 2.4), rnd(-1.5, 1.7)],
        spin: [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)],
        radius: 0.03,
      });
    }
  }

  function chunks(point, count, material, scale = 1) {
    if (!fx) return;
    for (let i = 0; i < count; i += 1) {
      const chunk = new THREE.Mesh(
        new THREE.BoxGeometry(rnd(0.1, 0.28) * scale, rnd(0.06, 0.18) * scale, rnd(0.1, 0.26) * scale),
        material,
      );
      chunk.position.copy(point).add(new THREE.Vector3(rnd(-0.3, 0.3), rnd(-0.1, 0.4), rnd(-0.3, 0.3)));
      chunk.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
      (fx.parent ?? group).add(chunk);
      debris.push(chunk);
      fx.debris.fall(chunk, {
        velocity: [rnd(-1.6, 1.6), rnd(0.8, 2.4), rnd(-1.4, 1.6)],
        spin: [rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)],
        radius: 0.06,
      });
    }
  }

  function decal(texture, local, localNormal, sizePx, { opacity = 0.88 } = {}) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(sizePx, sizePx),
      new THREE.MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false, toneMapped: false, opacity,
        polygonOffset: true, polygonOffsetFactor: -2,
      }),
    );
    mesh.position.copy(local).addScaledVector(localNormal, 0.016);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), localNormal.clone().normalize());
    mesh.rotateZ(Math.random() * Math.PI * 2);
    mesh.renderOrder = 3;
    shell.add(mesh);
    decals.push(mesh);
    while (decals.length > 26) {
      const oldest = decals.shift();
      oldest.parent?.remove(oldest);
      oldest.geometry.dispose();
      oldest.material.dispose();
    }
    return mesh;
  }

  function dentAt(part, worldPoint, amount, radius) {
    if (!part?.dent) return;
    const local = part.dent.mesh.worldToLocal(worldPoint.clone());
    part.dent.dent(local, Math.min(0.06, Math.max(0.012, amount)), radius);
  }

  function toast(message) {
    if (!message) return;
    document.dispatchEvent(new CustomEvent('afterbell:toast', { detail: { message, kind: 'break' } }));
  }

  function kindTint(tint) {
    if (tint === 'glass') return [0.72, 0.94, 1];
    if (tint === 'light') return [1, 0.95, 0.75];
    if (tint === 'rubber') return [0.62, 0.62, 0.64];
    if (tint === 'plastic') return [0.9, 0.86, 0.74];
    if (tint === 'silicon') return [0.8, 0.9, 1];
    return [1, 0.78, 0.38];
  }

  function sound(tint, power, tool) {
    if (tool === 'fist') { sfx.punch?.(); if (power > 1.6) sfx.smashMetal?.(); return; }
    if (tool === 'blaster') { sfx.blasterHit?.(); return; }
    if (tool === 'balloon') { sfx.splash?.(); return; }
    if (tint === 'glass' || tint === 'silicon') sfx.smashGlass?.();
    else if (tint === 'light') sfx.glassTap?.();
    else if (tint === 'rubber') sfx.smashRubber?.();
    else if (tint === 'plastic') sfx.smashBumper?.();
    else sfx.smashMetal?.();
  }

  /* --- 손상 계산 --- */

  const capOf = part => part.need[part.need.length - 1];

  function damage() {
    let sum = 0;
    for (const part of parts) sum += clamp(part.progress, 0, capOf(part)) / capOf(part);
    return sum / Math.max(1, parts.length);
  }

  function stageFromDamage() {
    const ratio = damage();
    let next = 0;
    if (ratio >= 0.04) next = 1;
    if (ratio >= 0.18) next = 2;
    if (ratio >= 0.42) next = 3;
    if (ratio >= collapseAt) next = 4;
    return Math.max(stage, next);
  }

  function setStage(next) {
    if (next <= stage) return;
    stage = next;
    document.dispatchEvent(new CustomEvent('afterbell:wreck-stage', {
      detail: { stage, label: STAGES[stage], name: label, damage: Math.round(damage() * 100) },
    }));
    if (stage === 4) collapse();
  }

  const stageOfPart = (part) => {
    if (part.progress >= part.need[2]) return 3;
    if (part.progress >= part.need[1]) return 2;
    if (part.progress >= part.need[0]) return 1;
    return 0;
  };

  /* --- 부위별 연출 --- */

  function contextOf(part, point, normal) {
    const world = point ? point.clone() : shell.localToWorld(part.center.clone());
    let localNormal;
    if (normal) {
      localNormal = normal.clone().applyQuaternion(shell.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
    } else {
      localNormal = new THREE.Vector3(0, 0.6, 1).normalize();
    }
    const local = shell.worldToLocal(world.clone());
    return { world, local, localNormal, power: 1, tool: 'hammer', part };
  }

  function applyStage(part, ctx) {
    const s = part.stage;
    const tint = kindTint(part.kind);
    if (!part.noDefault) {
      dentAt(part, ctx.world, s === 1 ? 0.03 : s === 2 ? 0.05 : 0.075, part.kind === 'glass' ? 0.26 : 0.44);
      if (part.kind === 'glass') decal(crackTex[(part.hitCount + s) % crackTex.length], ctx.local, ctx.localNormal, 0.36 + s * 0.18, { opacity: 0.85 });
      else if (!part.quietDecal) decal(scuffTex[s % 2], ctx.local, ctx.localNormal, 0.34 + s * 0.12, { opacity: 0.66 });
      burst(ctx.world, ctx.localNormal, 7 + s * 5, tint, 0.7 + s * 0.35);
      sound(part.kind, ctx.power, ctx.tool);
      if (!reduced) fx?.shake(0.06 + s * 0.05);
    }
    if (s === 3) part.done = true;
    const run = part.fx?.[s];
    if (run) run(ctx, part);
    if (part.toast?.[s]) toast(part.toast[s]);
  }

  /* --- 타격 --- */

  let lastStrike = null;

  function strike({ point, normal, mesh, power = 1, tool = 'fist' }) {
    if (collapsed) return { kind: 'done', stage, carStage: stage, carLabel: STAGES[stage], label, name: label, damage: damage() };
    let part = meshToPart.get(mesh) ?? bodyPart ?? parts[0];
    if (part.done) part = bodyPart ?? parts[0];
    const ctx = contextOf(part, point, normal);
    ctx.power = power;
    ctx.tool = tool;

    const gain = clamp(part.gain * (tool === 'hammer' ? 1.15 : tool === 'balloon' ? 0.5 : 1), 0.15, 3);
    part.progress += power * gain;
    part.hitCount += 1;

    if (tool === 'balloon') {
      burst(ctx.world, ctx.localNormal, 12, [0.62, 0.85, 1], 0.8);
      sfx.splash?.();
    } else if (tool === 'blaster') {
      burst(ctx.world, ctx.localNormal, 7, [0.85, 1, 0.75], 0.55);
      sfx.blasterHit?.();
    } else {
      dentAt(part, ctx.world, (tool === 'hammer' ? 0.042 : 0.026) * clamp(power, 0.6, 1.7), tool === 'hammer' ? 0.4 : 0.28);
      if (part.kind === 'glass' && part.hitCount % 2 === 1) {
        decal(crackTex[part.hitCount % crackTex.length], ctx.local, ctx.localNormal, 0.26 + power * 0.08, { opacity: 0.62 });
      }
      burst(ctx.world, ctx.localNormal, 5 + Math.round(power * 3), kindTint(part.kind), 0.5 + power * 0.2);
      sound(part.kind, power, tool);
      if (tool === 'hammer' && power > 1.9 && !reduced) fx?.shake(0.18);
    }

    const next = stageOfPart(part);
    if (next > part.stage) {
      part.stage = next;
      applyStage(part, ctx);
    }
    setStage(stageFromDamage());

    lastStrike = {
      kind: part.done ? 'detach' : 'hit',
      part: part.id,
      label: part.label,
      stage: part.stage,
      carStage: stage,
      carLabel: STAGES[stage],
      name: label,
      damage: damage(),
      done: part.done,
    };
    if (collapsed) lastStrike.kind = 'collapse';
    return lastStrike;
  }

  /* --- 최종 붕괴 --- */

  function collapse() {
    if (collapsed) return;
    collapsed = true;
    stage = 4;
    document.dispatchEvent(new CustomEvent('afterbell:wreck-stage', {
      detail: { stage: 4, label: STAGES[4], name: label, damage: Math.round(damage() * 100) },
    }));
    sfx.collapse?.();
    const origin = shell.localToWorld(new THREE.Vector3(0, Math.min(1.4, size.h * 0.45), 0));
    burst(origin, new THREE.Vector3(0, 1, 0), 44, [1, 0.76, 0.42], 2.1);
    fx?.flash(origin, 1.6);
    if (!reduced) {
      fx?.shake(1.0);
      try { navigator.vibrate?.([34, 60, 44, 50, 70]); } catch { /* noop */ }
    }

    let order = 0;
    for (const part of parts) {
      if (part.done) continue;
      part.done = true;
      part.stage = 3;
      const ctx = contextOf(part, null, null);
      ctx.power = 1.4;
      ctx.tool = 'hammer';
      const delay = 0.06 + order * 0.055;
      order += 1;
      after(delay, () => {
        try { part.fx?.[3]?.(ctx, part); } catch { /* 연출 하나가 실패해도 붕괴는 계속된다 */ }
        if (!reduced) fx?.flash(ctx.world, 0.7);
      });
    }

    onCollapse?.({ burst, shards, chunks, tween, after });

    const squash = reduced ? 0.02 : 1.5;
    tween(squash, p => {
      const ease = 1 - Math.pow(1 - p, 2.4);
      shell.scale.y = 1 - 0.42 * ease;
      shell.scale.x = 1 - 0.04 * ease;
      shell.rotation.z = 0.02 * ease;
      shell.position.y = -0.1 * ease;
    }, revealRemains);

    toast(collapseToast || `💥 ${label}${josa(label, ['이', '가'])} 무너졌어요 — 휘어진 철골과 잔해만 남았어요. 🔄 다시 채우기로 되살릴 수 있어요`);
  }

  function revealRemains() {
    shell.visible = false;
    if (remains) remains.visible = true;
    if (groundScorch) groundScorch.visible = true;
    if (fireGlow) fireGlow.intensity = 16;
    for (let i = 0; i < 16; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * Math.min(half.x, 3.4);
      puff(Math.cos(a) * r, rnd(0.3, 1.0), Math.sin(a) * r * 0.7, rnd(0.9, 2.0), rnd(1.8, 3.4));
    }
    if (fireGlow) {
      after(0.2, () => fireGlow.intensity = Math.max(fireGlow.intensity, 11));
    }
  }

  /* --- 되돌리기 --- */

  function reset() {
    for (const part of parts) {
      part.progress = 0;
      part.stage = 0;
      part.done = false;
      part.hitCount = 0;
    }
    stage = 0;
    collapsed = false;
    time = 0;
    shell.visible = true;
    shell.position.set(0, 0, 0);
    shell.rotation.set(0, 0, 0);
    shell.scale.set(1, 1, 1);
    if (remains) remains.visible = false;
    if (groundScorch) groundScorch.visible = false;
    if (fireGlow) fireGlow.intensity = 0;
    for (const cloud of puffs) { group.remove(cloud.sprite); cloud.sprite.material.dispose(); }
    puffs.length = 0;
    tweens.length = 0;
    for (const part of parts) {
      for (const dentable of part.dentables ?? []) dentable.reset();
      if (part.dent) part.dent.reset();
    }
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
    onReset?.();
    document.dispatchEvent(new CustomEvent('afterbell:wreck-stage', {
      detail: { stage: 0, label: STAGES[0], name: label, damage: 0 },
    }));
  }

  let smokeTex = null;
  function puff(x, y, z, scale = 1.2, life = 2.2) {
    if (!smokeTex) smokeTex = smokeTexture(THREE);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: smokeTex, transparent: true, depthWrite: false, opacity: 0.5, color: 0xffffff,
    }));
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    sprite.renderOrder = 3;
    group.add(sprite);
    puffs.push({ sprite, life, max: life, vy: rnd(0.35, 0.8), grow: rnd(0.5, 1.1) });
  }
  /* --- 근접 · 시점 --- */

  function localDistance(x, z) {
    const local = shell.worldToLocal(new THREE.Vector3(x, 0.9, z));
    const dx = Math.max(0, Math.abs(local.x) - half.x);
    const dz = Math.max(0, Math.abs(local.z) - half.z);
    // 로컬 좌표로 잰 거리를 실제 월드 거리로 되돌린다(확대한 차체에서도 사거리가 맞도록).
    return Math.hypot(dx, dz) * scale;
  }

  function nextTarget(fromX, fromZ) {
    let best = null;
    let bestDistance = Infinity;
    for (const part of parts) {
      if (part.done) continue;
      const world = shell.localToWorld(part.center.clone());
      const distance = Math.hypot(world.x - fromX, world.z - fromZ) + Math.abs(world.y - 1.0) * 0.35;
      if (distance < bestDistance) { bestDistance = distance; best = part; }
    }
    if (!best) return null;
    const world = shell.localToWorld(best.center.clone());
    const normal = new THREE.Vector3(fromX - world.x, 0.18, fromZ - world.z).normalize();
    const point = world.clone().addScaledVector(normal, 0.3);
    return { part: best, point, normal, mesh: best.meshes?.[0] };
  }

  function update(dt) {
    time += dt;
    for (let i = tweens.length - 1; i >= 0; i -= 1) {
      const animation = tweens[i];
      if (animation.delay > 0) { animation.delay -= dt; continue; }
      animation.t += dt;
      const p = Math.min(1, animation.t / animation.duration);
      animation.step(p);
      if (p >= 1) { tweens.splice(i, 1); animation.done?.(); }
    }
    if (fireGlow && fireGlow.intensity > 0 && !collapsed) fireGlow.intensity = Math.max(0, fireGlow.intensity - dt * 6);
    for (let i = puffs.length - 1; i >= 0; i -= 1) {
      const cloud = puffs[i];
      cloud.life -= dt;
      cloud.sprite.position.y += cloud.vy * dt;
      cloud.sprite.scale.addScalar(cloud.grow * dt);
      cloud.sprite.material.opacity = 0.48 * Math.max(0, cloud.life / cloud.max);
      if (cloud.life <= 0) {
        group.remove(cloud.sprite);
        cloud.sprite.material.dispose();
        puffs.splice(i, 1);
      }
    }
    onUpdate?.(dt, { time, stage, collapsed, parts });
  }

  function info() {
    return {
      label,
      stage,
      stageLabel: STAGES[stage],
      damage: Number(damage().toFixed(3)),
      collapsed,
      shell: shell.visible,
      remains: remains ? remains.visible : false,
      parts: parts.map(part => ({
        id: part.id, label: part.label, stage: part.stage, progress: Number(part.progress.toFixed(2)), done: part.done,
      })),
    };
  }

  function partScreen(id) {
    const part = parts.find(item => item.id === id);
    if (!part) return null;
    return shell.localToWorld(part.center.clone());
  }

  function finish() {
    const hitMeshes = [];
    for (const part of parts) {
      for (const mesh of part.meshes ?? []) if (mesh && !hitMeshes.includes(mesh)) hitMeshes.push(mesh);
    }
    return {
      group,
      label,
      kind,
      size,
      shell,
      remains,
      parts,
      hitMeshes,
      meshToPart,
      strike,
      update,
      reset,
      damage,
      info,
      nextTarget,
      partScreen,
      localDistance,
      stage: () => stage,
      stageLabel: () => STAGES[stage],
      collapsed: () => collapsed,
      hits: () => parts.reduce((sum, part) => sum + part.hitCount, 0),
      burst,
      shards,
      chunks,
      tween,
      after,
      addPart,
      centerOf,
      smoke: puff,
    };
  }

  return {
    addPart, centerOf, tween, after, detach, burst, shards, chunks, decal, dentAt, toast, finish,
    get parts() { return parts; },
    get bodyPart() { return bodyPart; },
  };
}
