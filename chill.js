/* ------------------------------------------------------------------ *
 *  장마감 대기실 — '열 식히기' 냉각 연출
 *
 *  팬에서 뿜는 눈보라, 사방으로 터지는 얼음 결정, 회전하는 바람 링,
 *  바닥에 번지는 서리판까지 한 번에 터뜨려 "속이 뻥" 뚫리는 손맛을 낸다.
 *  모든 조각은 풀로 재사용하고, 쓰이지 않을 때는 화면 밖(visible=false)이다.
 * ------------------------------------------------------------------ */

const rnd = (a, b) => a + Math.random() * (b - a);

function mistTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(240, 253, 255, 0.98)');
  grad.addColorStop(0.45, 'rgba(176, 231, 255, 0.5)');
  grad.addColorStop(1, 'rgba(120, 200, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function frostTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  grad.addColorStop(0, 'rgba(226, 250, 255, 0.85)');
  grad.addColorStop(0.5, 'rgba(168, 226, 255, 0.42)');
  grad.addColorStop(1, 'rgba(140, 205, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // 결정가루 — 바닥 서리판 위에 반짝이는 조각들
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  for (let i = 0; i < 90; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.pow(Math.random(), 0.6) * 118;
    const size = 0.7 + Math.random() * 2.1;
    ctx.beginPath();
    ctx.arc(128 + Math.cos(angle) * radius, 128 + Math.sin(angle) * radius, size, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createChillFx(THREE, parent) {
  const mist = mistTexture(THREE);
  const frost = frostTexture(THREE);

  /* --- 얼음 결정 : 팔방으로 터지는 다면체 조각 --- */
  const shardGeo = new THREE.OctahedronGeometry(0.075, 0);
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xbfeaff, roughness: 0.12, metalness: 0.32, transparent: true, opacity: 0.94,
    emissive: 0x2f9fd6, emissiveIntensity: 0.55, flatShading: true,
  });
  const shards = [];
  for (let i = 0; i < 64; i += 1) {
    const mesh = new THREE.Mesh(shardGeo, shardMat.clone());
    mesh.visible = false;
    parent.add(mesh);
    shards.push({ mesh, live: false, life: 0, age: 0, velocity: new THREE.Vector3(), spin: new THREE.Vector3() });
  }

  /* --- 냉기 덩어리 : 눈보라 스프라이트 --- */
  const puffs = [];
  for (let i = 0; i < 56; i += 1) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mist, color: 0xe8faff, transparent: true, depthWrite: false, toneMapped: false, opacity: 0,
    }));
    sprite.visible = false;
    parent.add(sprite);
    puffs.push({ sprite, live: false, life: 0, age: 0, velocity: new THREE.Vector3(), size: 0.2 });
  }

  /* --- 바람 링 : 사라지며 커지는 고리 --- */
  const rings = [];
  for (let i = 0; i < 8; i += 1) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1, 56),
      new THREE.MeshBasicMaterial({
        color: 0xd6f6ff, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, toneMapped: false,
      }),
    );
    mesh.visible = false;
    parent.add(mesh);
    rings.push({ mesh, live: false, life: 0, age: 0, grow: 3, tilt: 0 });
  }

  /* --- 바닥에 번지는 서리 --- */
  const frostPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: frost, transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
    }),
  );
  frostPlate.rotation.x = -Math.PI / 2;
  frostPlate.visible = false;
  parent.add(frostPlate);
  const frostState = { live: false, age: 0, life: 1.9, x: 0, z: 0 };

  /* --- 푸른 냉기 빛 --- */
  const light = new THREE.PointLight(0x8fdcff, 0, 6.5, 2);
  parent.add(light);
  const lightState = { power: 0 };

  let cursor = 0;
  let puffCursor = 0;

  function takeShard() {
    for (let i = 0; i < shards.length; i += 1) {
      const item = shards[(cursor + i) % shards.length];
      if (!item.live) {
        cursor = (cursor + i + 1) % shards.length;
        return item;
      }
    }
    return null;
  }

  function takePuff() {
    for (let i = 0; i < puffs.length; i += 1) {
      const item = puffs[(puffCursor + i) % puffs.length];
      if (!item.live) {
        puffCursor = (puffCursor + i + 1) % puffs.length;
        return item;
      }
    }
    return null;
  }

  /** 사방으로 결정을 터뜨린다. */
  function burst(point, { count = 26, power = 1, up = 2.4 } = {}) {
    for (let i = 0; i < count; i += 1) {
      const item = takeShard();
      if (!item) break;
      const angle = Math.random() * Math.PI * 2;
      const speed = rnd(2.2, 5.4) * power;
      item.mesh.position.set(
        point.x + Math.cos(angle) * rnd(0.05, 0.3),
        point.y + rnd(-0.15, 0.5),
        point.z + Math.sin(angle) * rnd(0.05, 0.3),
      );
      item.velocity.set(Math.cos(angle) * speed, rnd(0.5, up) * power, Math.sin(angle) * speed);
      item.spin.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9));
      const scale = rnd(0.55, 1.5) * (0.7 + power * 0.35);
      item.mesh.scale.setScalar(scale);
      item.mesh.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
      item.mesh.material.opacity = 0.95;
      item.mesh.visible = true;
      item.live = true;
      item.age = 0;
      item.life = rnd(0.8, 1.5);
    }
    for (let i = 0; i < Math.round(count * 0.8); i += 1) {
      const item = takePuff();
      if (!item) break;
      const angle = Math.random() * Math.PI * 2;
      const speed = rnd(1.2, 3.6) * power;
      item.sprite.position.set(
        point.x + Math.cos(angle) * rnd(0, 0.35),
        point.y + rnd(-0.2, 0.6),
        point.z + Math.sin(angle) * rnd(0, 0.35),
      );
      item.velocity.set(Math.cos(angle) * speed, rnd(0.2, 1.8), Math.sin(angle) * speed);
      item.size = rnd(0.34, 0.95) * (0.7 + power * 0.3);
      item.sprite.scale.setScalar(item.size * 0.4);
      item.sprite.material.opacity = 0.8;
      item.sprite.visible = true;
      item.live = true;
      item.age = 0;
      item.life = rnd(0.6, 1.3);
    }
  }

  /** 팬 앞에서 계속 뿜는 눈보라 — 짧게 수평으로 날아간다. */
  function spray(point, direction, { count = 2, power = 1 } = {}) {
    for (let i = 0; i < count; i += 1) {
      const item = takePuff();
      if (!item) return;
      const spread = 0.55;
      item.sprite.position.set(
        point.x + rnd(-0.12, 0.12),
        point.y + rnd(-0.12, 0.12),
        point.z + rnd(-0.12, 0.12),
      );
      item.velocity.set(
        direction.x * rnd(2.2, 4.4) * power + rnd(-spread, spread),
        rnd(0.1, 1.1),
        direction.z * rnd(2.2, 4.4) * power + rnd(-spread, spread),
      );
      item.size = rnd(0.22, 0.52);
      item.sprite.scale.setScalar(item.size * 0.5);
      item.sprite.material.opacity = 0.72;
      item.sprite.visible = true;
      item.live = true;
      item.age = 0;
      item.life = rnd(0.35, 0.7);
    }
  }

  /** 캐릭터를 감싸 도는 바람 링 + 바닥 서리 + 푸른 빛. facing을 주면 첫 고리는 카메라 쪽으로 선다. */
  function shockwave(point, { rings: ringCount = 3, power = 1, facing = null } = {}) {
    let made = 0;
    const toward = facing ? facing.clone().sub(point).setY(0).normalize() : null;
    for (const item of rings) {
      if (made >= ringCount) break;
      if (item.live) continue;
      item.mesh.position.set(point.x, point.y + 0.05 + made * 0.26, point.z);
      if (made === 0 && toward) {
        // 카메라를 향해 선 커다란 바람 고리 — 터지는 순간이 가장 잘 보인다.
        item.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), toward.clone());
      } else {
        item.mesh.rotation.set(-Math.PI / 2 + rnd(-0.14, 0.14), rnd(0, Math.PI), rnd(-0.1, 0.1));
      }
      item.mesh.scale.setScalar(0.42);
      item.mesh.material.opacity = 0.85;
      item.mesh.visible = true;
      item.live = true;
      item.age = 0;
      item.life = 0.75 + made * 0.14;
      item.grow = (3.1 + power * 0.7) * (1 - made * 0.12);
      item.tilt = rnd(-0.5, 0.5);
      made += 1;
    }
    frostState.live = true;
    frostState.age = 0;
    frostState.x = point.x;
    frostState.z = point.z;
    frostPlate.position.set(point.x, 0.03, point.z);
    frostPlate.scale.setScalar(1.2);
    frostPlate.material.opacity = 0.9;
    frostPlate.visible = true;
    lightState.power = 1.9 * power;
    light.position.set(point.x, point.y + 0.6, point.z);
  }

  function update(dt) {
    for (const item of shards) {
      if (!item.live) continue;
      item.age += dt;
      if (item.age >= item.life) {
        item.live = false;
        item.mesh.visible = false;
        continue;
      }
      item.velocity.y -= 7.4 * dt;
      item.mesh.position.addScaledVector(item.velocity, dt);
      item.mesh.position.x *= 0.999;
      item.mesh.position.z *= 0.999;
      item.mesh.rotation.x += item.spin.x * dt;
      item.mesh.rotation.y += item.spin.y * dt;
      item.mesh.rotation.z += item.spin.z * dt;
      if (item.mesh.position.y < 0.04) {
        item.mesh.position.y = 0.04;
        item.velocity.y *= -0.34;
        item.velocity.x *= 0.7;
        item.velocity.z *= 0.7;
      }
      const fade = 1 - Math.pow(item.age / item.life, 2);
      item.mesh.material.opacity = 0.95 * fade;
      item.mesh.scale.multiplyScalar(1 - dt * 0.5);
    }
    for (const item of puffs) {
      if (!item.live) continue;
      item.age += dt;
      if (item.age >= item.life) {
        item.live = false;
        item.sprite.visible = false;
        continue;
      }
      item.velocity.multiplyScalar(1 - dt * 1.9);
      item.sprite.position.addScaledVector(item.velocity, dt);
      const phase = item.age / item.life;
      item.sprite.scale.setScalar(item.size * (0.4 + phase * 1.5));
      item.sprite.material.opacity = Math.sin(Math.PI * Math.min(1, phase * 1.05)) * 0.72;
    }
    for (const item of rings) {
      if (!item.live) continue;
      item.age += dt;
      if (item.age >= item.life) {
        item.live = false;
        item.mesh.visible = false;
        continue;
      }
      const phase = item.age / item.life;
      item.mesh.scale.setScalar(0.42 + item.grow * Math.pow(phase, 0.65));
      item.mesh.rotation.z += item.tilt * dt;
      item.mesh.material.opacity = 0.85 * Math.pow(1 - phase, 1.6);
    }
    if (frostState.live) {
      frostState.age += dt;
      const phase = frostState.age / frostState.life;
      if (phase >= 1) {
        frostState.live = false;
        frostPlate.visible = false;
      } else {
        frostPlate.scale.setScalar(1.2 + phase * 3.4);
        frostPlate.material.opacity = 0.9 * Math.pow(1 - phase, 1.4);
      }
    }
    if (lightState.power > 0.001) {
      lightState.power *= Math.exp(-3.4 * dt);
      light.intensity = lightState.power;
    } else {
      light.intensity = 0;
    }
  }

  function clear() {
    for (const item of shards) { item.live = false; item.mesh.visible = false; }
    for (const item of puffs) { item.live = false; item.sprite.visible = false; }
    for (const item of rings) { item.live = false; item.mesh.visible = false; }
    frostState.live = false;
    frostPlate.visible = false;
    lightState.power = 0;
    light.intensity = 0;
  }

  return {
    burst,
    spray,
    shockwave,
    update,
    clear,
    counts: () => ({
      shards: shards.filter((i) => i.live).length,
      puffs: puffs.filter((i) => i.live).length,
      rings: rings.filter((i) => i.live).length,
      frost: frostState.live ? 1 : 0,
    }),
  };
}
