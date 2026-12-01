// 도구 4종 정의 — 주먹 · 망치 · 장난감 블라스터 · 물풍선.
// 원거리 도구의 탄(캡슐탄·물풍선)은 여기서 직접 날린다.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

export const TOOL_ORDER = ['fist', 'hammer', 'blaster', 'balloon'];

export const TOOLS = {
  fist: {
    id: 'fist', label: '주먹', icon: '👊',
    kind: 'melee', reach: 1.15, cooldown: 0.06, swing: 0.24, impactAt: 0.08,
    damage: 1, auto: true, hint: '좌우 주먹으로 빠르게 연타!',
  },
  hammer: {
    id: 'hammer', label: '망치', icon: '🔨',
    kind: 'melee', reach: 1.62, cooldown: 0.34, swing: 0.42, impactAt: 0.17,
    damage: 1.35, auto: true, charge: true, hint: '누르고 있다 떼면 큰 한 방!',
  },
  blaster: {
    id: 'blaster', label: '블라스터', icon: '🔫',
    kind: 'ranged', reach: Infinity, cooldown: 0.34, swing: 0.3,
    damage: 0.9, auto: false, hint: '멀리서 탭한 부위로 캡슐탄 발사.',
  },
  balloon: {
    id: 'balloon', label: '물풍선', icon: '💧',
    kind: 'ranged', reach: Infinity, cooldown: 0.55, swing: 0.44,
    damage: 0.55, auto: false, hint: '유리에 터지면 물자국이 남아요.',
  },
};

/* --------------------------- 탄 · 물풍선 --------------------------- */

function glowSprite(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(240,255,220,1)');
  grad.addColorStop(0.4, 'rgba(190,255,150,0.6)');
  grad.addColorStop(1, 'rgba(140,255,120,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function splashTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  grad.addColorStop(0, 'rgba(238,252,255,0.95)');
  grad.addColorStop(0.5, 'rgba(160,220,255,0.45)');
  grad.addColorStop(1, 'rgba(120,190,240,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createProjectiles(THREE, parent) {
  const items = [];
  const drops = [];
  const rings = [];
  const glow = glowSprite(THREE);
  const drop = splashTexture(THREE);
  const capsuleGeo = new THREE.CapsuleGeometry(0.035, 0.1, 4, 8);
  const capsuleMat = new THREE.MeshBasicMaterial({ color: 0xd8ff9a, toneMapped: false });
  const balloonGeo = new THREE.SphereGeometry(0.12, 14, 12);
  const balloonMat = new THREE.MeshPhysicalMaterial({
    color: 0x7fc4ff, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.72,
    clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.6,
  });

  function fireCapsule({ from, to, onHit }) {
    const mesh = new THREE.Mesh(capsuleGeo, capsuleMat);
    mesh.position.copy(from);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.9,
    }));
    sprite.scale.setScalar(0.34);
    mesh.add(sprite);
    parent.add(mesh);
    const distance = from.distanceTo(to);
    items.push({
      type: 'capsule', mesh, from: from.clone(), to: to.clone(),
      t: 0, duration: Math.max(0.07, distance / 30), onHit,
    });
  }

  function throwBalloon({ from, to, onHit }) {
    const mesh = new THREE.Mesh(balloonGeo, balloonMat);
    mesh.position.copy(from);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.08, 8), balloonMat);
    knot.position.y = -0.13;
    mesh.add(knot);
    parent.add(mesh);
    const distance = from.distanceTo(to);
    items.push({
      type: 'balloon', mesh, from: from.clone(), to: to.clone(),
      t: 0, duration: clamp(0.45 + distance * 0.07, 0.5, 1.15), onHit,
    });
  }

  function splash(point, normal, power = 1) {
    // 튀는 물방울
    for (let i = 0; i < 22; i += 1) {
      const particle = new THREE.Sprite(new THREE.SpriteMaterial({
        map: drop, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.9,
      }));
      const seed = new THREE.Vector3(rnd(-1, 1), rnd(-0.2, 1.2), rnd(-1, 1)).normalize();
      particle.position.copy(point).addScaledVector(seed, 0.04);
      const size = rnd(0.05, 0.14) * power;
      particle.scale.set(size, size, 1);
      parent.add(particle);
      drops.push({
        mesh: particle, life: rnd(0.32, 0.7),
        velocity: new THREE.Vector3(
          normal.x * 1.5 + rnd(-1.6, 1.6), rnd(0.6, 2.6), normal.z * 1.5 + rnd(-1.6, 1.6),
        ),
      });
    }
    // 표면에 퍼지는 물결
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.05, 0.09, 22),
      new THREE.MeshBasicMaterial({
        color: 0xcdeaff, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      }),
    );
    ring.position.copy(point).addScaledVector(normal, 0.03);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
    parent.add(ring);
    rings.push({ mesh: ring, life: 0.5 });
  }

  function update(dt) {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const item = items[i];
      item.t += dt;
      const p = Math.min(1, item.t / item.duration);
      if (item.type === 'capsule') {
        item.mesh.position.lerpVectors(item.from, item.to, p);
        item.mesh.lookAt(item.to);
      } else {
        const lift = Math.sin(Math.PI * p) * (0.9 + item.from.distanceTo(item.to) * 0.12);
        item.mesh.position.lerpVectors(item.from, item.to, p);
        item.mesh.position.y += lift;
      }
      if (p >= 1) {
        parent.remove(item.mesh);
        item.mesh.children.forEach(child => child.material?.dispose?.());
        items.splice(i, 1);
        item.onHit?.(item.to);
      }
    }
    for (let i = drops.length - 1; i >= 0; i -= 1) {
      const d = drops[i];
      d.life -= dt;
      d.velocity.y -= 8 * dt;
      d.mesh.position.addScaledVector(d.velocity, dt);
      d.mesh.material.opacity = clamp(d.life * 2.2, 0, 0.9);
      if (d.life <= 0) {
        parent.remove(d.mesh);
        d.mesh.material.dispose();
        drops.splice(i, 1);
      }
    }
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const r = rings[i];
      r.life -= dt;
      const p = 1 - r.life / 0.5;
      r.mesh.scale.setScalar(1 + p * 4.4);
      r.mesh.material.opacity = clamp(0.75 * (1 - p), 0, 0.75);
      if (r.life <= 0) {
        parent.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        rings.splice(i, 1);
      }
    }
  }

  function clear() {
    for (const item of items) parent.remove(item.mesh);
    for (const d of drops) parent.remove(d.mesh);
    for (const r of rings) parent.remove(r.mesh);
    items.length = 0;
    drops.length = 0;
    rings.length = 0;
  }

  return { fireCapsule, throwBalloon, splash, update, clear, count: () => items.length };
}
