// 도구 4종 정의 — 주먹 · 망치 · 장난감 블라스터 · 물풍선.
// 원거리 도구의 탄(캡슐탄·물풍선)은 여기서 직접 날린다.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

export const TOOL_ORDER = ['fist', 'hammer', 'blaster', 'balloon'];

// 기 모으기(차지) — 오른쪽 전용 버튼을 꾹 눌러 채우고 떼면 도구별 필살기가 나간다.
// power: 풀차지 데미지 배수 · radius: 광역으로 함께 휩쓰는 반경(m) · pose: 캐릭터 동작
// swing/impactAt: 필살기 동작 길이와 타격이 꽂히는 시점(초)
export const TOOLS = {
  fist: {
    id: 'fist', label: '주먹', icon: '👊',
    kind: 'melee', reach: 1.15, cooldown: 0.06, swing: 0.24, impactAt: 0.08,
    damage: 1, auto: true, hint: '좌우 주먹으로 빠르게 연타!',
    charged: {
      name: '천둥 어퍼컷', damage: 3.1, radius: 2.9, pose: 'uppercut',
      swing: 0.7, impactAt: 0.3, cooldown: 0.95, strikes: 3, color: [1, 0.55, 0.24],
      hint: '기를 모아 떼면 초고속 3연타 어퍼컷!',
    },
  },
  hammer: {
    id: 'hammer', label: '망치', icon: '🔨',
    kind: 'melee', reach: 1.62, cooldown: 0.34, swing: 0.42, impactAt: 0.17,
    damage: 1.35, auto: true, charge: true, hint: '누르고 있다 떼면 큰 한 방!',
    charged: {
      name: '오함마 강타', damage: 6.2, radius: 3.7, pose: 'sledge',
      swing: 0.86, impactAt: 0.44, cooldown: 1.1, color: [1, 0.72, 0.3],
      hint: '기를 가득 모아 뛰어올라 오함마로 내리찍기!',
    },
  },
  blaster: {
    id: 'blaster', label: '블라스터', icon: '🔫',
    kind: 'ranged', reach: Infinity, cooldown: 0.34, swing: 0.3,
    damage: 0.9, auto: false, hint: '멀리서 탭한 부위로 캡슐탄 발사.',
    charged: {
      name: '플라즈마 캐논', damage: 4.4, radius: 3.2, pose: 'chargeShoot',
      swing: 0.62, impactAt: 0.26, cooldown: 1.0, color: [0.55, 1, 0.82],
      hint: '총구에 에너지를 모아 거대 플라즈마탄 발사!',
    },
  },
  balloon: {
    id: 'balloon', label: '물풍선', icon: '💧',
    kind: 'ranged', reach: Infinity, cooldown: 0.55, swing: 0.44,
    damage: 0.55, auto: false, hint: '유리에 터지면 물자국이 남아요.',
    charged: {
      name: '초대형 워터밤', damage: 5.0, radius: 3.5, pose: 'bigThrow',
      swing: 0.74, impactAt: 0.4, cooldown: 1.1, color: [0.5, 0.82, 1],
      hint: '거대한 물폭탄을 던져 주변을 모두 적셔요!',
    },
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

  function splash(point, normal, power = 1, scale = 1) {
    // 튀는 물방울
    for (let i = 0; i < Math.round(22 * scale); i += 1) {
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
    for (let i = 0; i < Math.max(1, Math.round(scale)); i += 1) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.05 * (1 + i * 0.5), 0.09 * (1 + i * 0.5), 22),
        new THREE.MeshBasicMaterial({
          color: 0xcdeaff, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
        }),
      );
      ring.position.copy(point).addScaledVector(normal, 0.03 + i * 0.01);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
      parent.add(ring);
      rings.push({ mesh: ring, life: 0.5 + i * 0.12 });
    }
  }

  // 필살기 — 거대 플라즈마 탄환. 총구에서 응축된 빛덩어리가 빠르게 날아간다.
  function firePlasma({ from, to, onHit }) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xe6fff4, toneMapped: false }),
    );
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.44, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0x5cffc8, transparent: true, opacity: 0.42, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false,
      }),
    );
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: 0x9dffe0, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.95,
    }));
    halo.scale.setScalar(1.9);
    group.add(core, shell, halo);
    group.position.copy(from);
    const light = new THREE.PointLight(0x7dffd2, 12, 7, 2);
    group.add(light);
    parent.add(group);
    const distance = from.distanceTo(to);
    items.push({
      type: 'plasma', mesh: group, core, shell, halo,
      from: from.clone(), to: to.clone(),
      t: 0, duration: clamp(0.14 + distance / 46, 0.16, 0.6), onHit,
    });
  }

  // 필살기 — 초대형 워터밤. 크고 묵직하게 포물선으로 날아간다.
  function throwWaterBomb({ from, to, onHit }) {
    const group = new THREE.Group();
    const skin = new THREE.MeshPhysicalMaterial({
      color: 0x4fb8ff, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.86,
      clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.1, transmission: 0.35,
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.44, 24, 18), skin);
    ball.scale.set(1, 1.06, 1);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.2, 10), skin);
    knot.position.y = -0.48;
    const shine = new THREE.Sprite(new THREE.SpriteMaterial({
      map: drop, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      toneMapped: false, opacity: 0.7,
    }));
    shine.scale.setScalar(1.4);
    group.add(ball, knot, shine);
    group.position.copy(from);
    parent.add(group);
    const distance = from.distanceTo(to);
    items.push({
      type: 'waterbomb', mesh: group, core: ball, shell: shine,
      from: from.clone(), to: to.clone(),
      t: 0, duration: clamp(0.5 + distance * 0.06, 0.55, 1.2), onHit,
    });
  }

  function update(dt) {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const item = items[i];
      item.t += dt;
      const p = Math.min(1, item.t / item.duration);
      if (item.type === 'capsule') {
        item.mesh.position.lerpVectors(item.from, item.to, p);
        item.mesh.lookAt(item.to);
      } else if (item.type === 'plasma') {
        item.mesh.position.lerpVectors(item.from, item.to, p);
        const pulse = 1 + Math.sin(item.t * 40) * 0.12;
        item.shell.scale.setScalar(pulse);
        item.halo.scale.setScalar(1.9 * pulse);
        item.mesh.lookAt(item.to);
      } else if (item.type === 'waterbomb') {
        const lift = Math.sin(Math.PI * p) * (1.5 + item.from.distanceTo(item.to) * 0.16);
        item.mesh.position.lerpVectors(item.from, item.to, p);
        item.mesh.position.y += lift;
        item.core.rotation.y += dt * 4;
        item.core.rotation.x += dt * 2.4;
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

  return { fireCapsule, throwBalloon, firePlasma, throwWaterBomb, splash, update, clear, count: () => items.length };
}
