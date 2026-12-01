// 장마감 대기실 — Three.js 공간 빌더.
// 각 방은 group / 충돌 박스 / 장비 지점 / 문 정보를 돌려주고, update(state)로 연출을 갱신한다.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function canvasTexture(THREE, width, height, draw, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = options.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = options.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (options.repeat) texture.repeat.set(options.repeat[0], options.repeat[1]);
  texture.anisotropy = 4;
  return texture;
}

function noise(ctx, w, h, count, alpha, light = 0) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = Math.random() * 2.4 + 0.4;
    ctx.fillStyle = light
      ? `rgba(255,255,255,${alpha * Math.random()})`
      : `rgba(0,0,0,${alpha * Math.random()})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ------------------------------- textures ------------------------------- */

function concreteTexture(THREE, tint = [26, 34, 38]) {
  return canvasTexture(THREE, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = `rgb(${tint[0]},${tint[1]},${tint[2]})`;
    ctx.fillRect(0, 0, w, h);
    const panel = 128;
    for (let y = 0; y < h; y += panel) {
      for (let x = 0; x < w; x += panel) {
        const shade = 8 + Math.random() * 14;
        ctx.fillStyle = `rgba(255,255,255,${shade / 255})`;
        ctx.fillRect(x + 1, y + 1, panel - 2, panel - 2);
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += panel) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 20 + Math.random() * 70;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(120,150,160,0.06)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    noise(ctx, w, h, 2600, 0.16);
    noise(ctx, w, h, 1200, 0.05, 1);
  }, { repeat: [4, 6] });
}

function wallTexture(THREE, base = '#1a252c') {
  return canvasTexture(THREE, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fillRect(x + 2, 0, 60, h);
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += 170) {
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y + 2); ctx.lineTo(w, y + 2); ctx.stroke();
    }
    noise(ctx, w, h, 1400, 0.12);
  }, { repeat: [3, 1] });
}

function rackDoorTexture(THREE) {
  return canvasTexture(THREE, 256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#12191d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    for (let y = 6; y < h; y += 12) {
      for (let x = 6; x < w; x += 12) {
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(160,220,235,0.10)';
    ctx.fillRect(0, 0, w, 6);
    ctx.fillRect(0, h - 8, w, 8);
    ctx.strokeStyle = 'rgba(150,200,215,0.22)';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);
  });
}

function screenTexture(THREE, seed = 1, accent = '#5fe9ff') {
  return canvasTexture(THREE, 512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#071216';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(95,233,255,0.06)';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = 'rgba(190,240,255,0.75)';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(seed === 1 ? 'IREN · RACK TELEMETRY' : seed === 2 ? 'POWER / COOLING' : 'NETWORK HEALTH', 14, 19);
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let y = 44; y < h - 26; y += 28) {
      ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(w - 10, y); ctx.stroke();
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 10; x < w - 10; x += 4) {
      const t = (x + seed * 70) / 46;
      const y = h * 0.62 - Math.sin(t) * 34 - Math.sin(t * 2.7) * 16 - Math.sin(t * 0.6 + seed) * 22;
      if (x === 10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(95,233,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 10; x < w - 10; x += 4) {
      const t = (x + seed * 33) / 61;
      const y = h * 0.8 - Math.sin(t * 1.7) * 18;
      if (x === 10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const bh = 18 + ((i * 37 + seed * 23) % 60);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,196,120,0.75)' : 'rgba(95,233,255,0.6)';
      ctx.fillRect(20 + i * 34, h - 22 - bh, 18, bh);
    }
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(120,220,255,0.08)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function skylineTexture(THREE, warm = false) {
  return canvasTexture(THREE, 1024, 512, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#06101c');
    sky.addColorStop(0.55, '#0d2133');
    sky.addColorStop(1, warm ? '#2a2436' : '#101f2c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(230,244,255,${0.15 + Math.random() * 0.6})`;
      ctx.fillRect(Math.random() * w, Math.random() * h * 0.5, 1.6, 1.6);
    }
    ctx.fillStyle = 'rgba(240,248,255,0.85)';
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.14, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(240,248,255,0.12)';
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.14, 52, 0, Math.PI * 2);
    ctx.fill();
    let x = -20;
    while (x < w + 40) {
      const bw = 34 + Math.random() * 74;
      const bh = 90 + Math.random() * 250;
      ctx.fillStyle = `rgba(${10 + Math.random() * 12},${18 + Math.random() * 14},${26 + Math.random() * 16},0.96)`;
      ctx.fillRect(x, h - bh, bw, bh);
      for (let wy = h - bh + 12; wy < h - 8; wy += 14) {
        for (let wx = x + 7; wx < x + bw - 7; wx += 11) {
          if (Math.random() > 0.62) {
            ctx.fillStyle = Math.random() > 0.7 ? 'rgba(255,196,120,0.6)' : 'rgba(120,205,255,0.5)';
            ctx.fillRect(wx, wy, 4, 5);
          }
        }
      }
      x += bw + 6 + Math.random() * 10;
    }
    const fog = ctx.createLinearGradient(0, h * 0.55, 0, h);
    fog.addColorStop(0, 'rgba(10,24,36,0)');
    fog.addColorStop(1, 'rgba(8,18,28,0.85)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, w, h);
  });
}

/* ------------------------------- helpers ------------------------------- */

function labelSprite(THREE, text, { color = '#d9f6ff', bg = 'rgba(8,20,26,0.82)', width = 256, height = 64, edge = 'rgba(95,233,255,0.7)' } = {}) {
  const texture = canvasTexture(THREE, width, height, (ctx, w, h) => {
    ctx.fillStyle = bg;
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
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width / height * 0.42, 0.42, 1);
  return sprite;
}

// 바닥 빛 웅덩이 — 천장 다운라이트가 바닥에 떨어뜨리는 부드러운 빛.
function lightPoolTexture(THREE) {
  return canvasTexture(THREE, 128, 128, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2 - 2);
    gradient.addColorStop(0, 'rgba(226,244,255,0.55)');
    gradient.addColorStop(0.38, 'rgba(180,226,246,0.26)');
    gradient.addColorStop(1, 'rgba(140,200,230,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }, { clamp: true });
}

function disposeTree(root) {
  root.traverse(object => {
    if (object.geometry) object.geometry.dispose();
    const materials = object.material ? (Array.isArray(object.material) ? object.material : [object.material]) : [];
    for (const material of materials) {
      for (const key of Object.keys(material)) {
        const value = material[key];
        if (value && value.isTexture) value.dispose();
      }
      material.dispose();
    }
  });
}

function addBox(parent, THREE, w, h, d, material, x, y, z, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  mesh.castShadow = options.cast ?? true;
  mesh.receiveShadow = options.receive ?? true;
  parent.add(mesh);
  return mesh;
}

function buildShell(THREE, { width, length, height, wallMaterial, floorMaterial, ceilingMaterial, ceiling = true, front = true, back = true }) {
  const group = new THREE.Group();
  const half = width / 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, length), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, length / 2);
  floor.receiveShadow = true;
  group.add(floor);
  if (ceiling) {
    const top = new THREE.Mesh(new THREE.PlaneGeometry(width, length), ceilingMaterial);
    top.rotation.x = Math.PI / 2;
    top.position.set(0, height, length / 2);
    group.add(top);
  }
  const side = new THREE.Mesh(new THREE.PlaneGeometry(length, height), wallMaterial);
  side.position.set(-half, height / 2, length / 2);
  side.rotation.y = Math.PI / 2;
  side.receiveShadow = true;
  group.add(side);
  const sideB = side.clone();
  sideB.position.x = half;
  sideB.rotation.y = -Math.PI / 2;
  group.add(sideB);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(width, height), wallMaterial);
  if (back) {
    backWall.position.set(0, height / 2, length);
    backWall.rotation.y = Math.PI;
    backWall.receiveShadow = true;
    group.add(backWall);
  }
  if (front) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), wallMaterial);
    face.position.set(0, height / 2, 0);
    face.receiveShadow = true;
    group.add(face);
  }
  return group;
}

/* -------------------------- IREN 관제실 -------------------------------- */

function buildRack(THREE, context, { spot, side, z }) {
  const { materials, flashLight } = context;
  const x = side * 2.75;
  const rack = new THREE.Group();
  rack.position.set(x, 0, z);

  const w = 1.15;      // x 폭(깊이)
  const d = 1.75;      // z 폭
  const h = 2.34;
  const frontX = -side * (w / 2 + 0.001);

  // 몸체 — 앞면이 유리 도어라 서버 유닛과 LED가 보이도록 껍데기만 세운다.
  addBox(rack, THREE, 0.05, h, d, materials.rackBody, side * (w / 2 - 0.03), h / 2, 0);          // 뒷판
  addBox(rack, THREE, w, h, 0.05, materials.rackBody, 0, h / 2, -d / 2 + 0.03);                  // 옆판
  addBox(rack, THREE, w, h, 0.05, materials.rackBody, 0, h / 2, d / 2 - 0.03);
  addBox(rack, THREE, w, 0.06, d, materials.rackBody, 0, h - 0.03, 0, { cast: false });         // 천장판
  addBox(rack, THREE, w, 0.09, d, materials.rackBody, 0, 0.045, 0);                             // 바닥판
  addBox(rack, THREE, w + 0.06, 0.09, d + 0.06, materials.rackTrim, 0, 0.045, 0);
  addBox(rack, THREE, w + 0.06, 0.07, d + 0.06, materials.rackTrim, 0, h - 0.02, 0);
  addBox(rack, THREE, w + 0.02, 0.05, d + 0.02, materials.rackTrim, 0, h * 0.5, 0);

  // 앞면 프레임
  const frameX = frontX;
  addBox(rack, THREE, 0.05, h, 0.07, materials.rackFrame, frameX, h / 2, -d / 2 + 0.05);
  addBox(rack, THREE, 0.05, h, 0.07, materials.rackFrame, frameX, h / 2, d / 2 - 0.05);
  addBox(rack, THREE, 0.05, 0.07, d, materials.rackFrame, frameX, h - 0.06, 0);
  addBox(rack, THREE, 0.05, 0.07, d, materials.rackFrame, frameX, 0.1, 0);

  // 유리 도어
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.024, h - 0.2, d - 0.14), materials.rackGlass);
  door.position.set(frontX + side * 0.012, h / 2, 0);
  rack.add(door);
  const perforation = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.18, h - 0.22), materials.rackMesh);
  perforation.position.set(frontX + side * 0.03, h / 2, 0);
  perforation.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  rack.add(perforation);

  // 내부 서버 유닛 + LED
  // LED는 도어 바로 뒤(문 안쪽 4cm)에 유닛마다 3개씩, 랙 전면 폭에 고르게 펼친다.
  const unitCount = 13;
  const ledPerUnit = 3;
  const ledX = frontX + side * 0.04;
  const unitGeo = new THREE.BoxGeometry(0.52, 0.1, d - 0.24);
  const unitMesh = new THREE.InstancedMesh(unitGeo, materials.serverUnit, unitCount);
  const ledMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.024, 0.022, 0.07), materials.ledBase, unitCount * ledPerUnit);
  const matrix = new THREE.Matrix4();
  const colors = [];
  const palette = [new THREE.Color(0x39e2ff), new THREE.Color(0x42f6b0), new THREE.Color(0x9fe3ff), new THREE.Color(0xffc26b)];
  for (let i = 0; i < unitCount; i++) {
    const y = 0.24 + i * (h - 0.5) / unitCount;
    matrix.makeTranslation(side * 0.2, y, 0);
    unitMesh.setMatrixAt(i, matrix);
    for (let l = 0; l < ledPerUnit; l++) {
      const idx = i * ledPerUnit + l;
      matrix.makeTranslation(ledX, y + 0.02, (l - 1) * 0.55);
      ledMesh.setMatrixAt(idx, matrix);
      const color = palette[(i + l * 2 + (spot % 4)) % palette.length].clone();
      color.multiplyScalar(0.8 + Math.random() * 0.5);
      ledMesh.setColorAt(idx, color);
      colors.push({ base: color.clone(), level: 1, phase: Math.random() * Math.PI * 2 });
    }
  }
  unitMesh.castShadow = false;
  ledMesh.frustumCulled = false;
  rack.add(unitMesh, ledMesh);

  // 도어 가장자리 상태등 라인 — 어두운 통로에서 랙 윤곽을 읽게 한다.
  const edgeGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, h - 0.34, 0.035),
    new THREE.MeshBasicMaterial({ color: 0x4fd3f5, toneMapped: false, transparent: true, opacity: 0.5 }),
  );
  edgeGlow.position.set(frontX + side * 0.03, h / 2, -d / 2 + 0.1);
  rack.add(edgeGlow);
  const edgeGlowB = edgeGlow.clone();
  edgeGlowB.position.z = d / 2 - 0.1;
  rack.add(edgeGlowB);

  // 상단 상태등 3개
  const statusLights = [];
  for (let i = 0; i < 3; i++) {
    const material = new THREE.MeshBasicMaterial({ color: i === 0 ? 0x49f0a2 : i === 2 ? 0xffb35e : 0x8ee8ff });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), material);
    lamp.position.set(frontX + side * 0.05, h - 0.16, -0.22 + i * 0.22);
    rack.add(lamp);
    statusLights.push(lamp);
  }
  // 번호 라벨
  const label = labelSprite(THREE, String(spot), { width: 128, height: 128, color: '#eafcff' });
  label.scale.set(0.34, 0.34, 1);
  label.position.set(frontX + side * 0.16, h - 0.42, 0.52);
  rack.add(label);

  // 스파크 입자
  const COUNT = 110;
  const positions = new Float32Array(COUNT * 3);
  const sparkColors = new Float32Array(COUNT * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3));
  const sparkMap = canvasTexture(THREE, 64, 64, (ctx, w, h) => {
    const glow = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.32, 'rgba(255,224,178,0.7)');
    glow.addColorStop(1, 'rgba(255,150,70,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  });
  const sparks = new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 0.055, map: sparkMap, vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true, opacity: 0.95,
  }));
  sparks.frustumCulled = false;
  sparks.renderOrder = 3;
  rack.add(sparks);

  return {
    spot, side, z, x, group: rack, ledMesh, colors, statusLights, sparks,
    velocities: new Float32Array(COUNT * 3),
    life: new Float32Array(COUNT),
    frontX: x + frontX,
    frontLocal: frontX,
    shutdownAt: Number.POSITIVE_INFINITY,
    lastLed: -1,
    flashLight,
  };
}

function makeIrenRoom(THREE, options) {
  const group = new THREE.Group();
  const width = 12, length = 18, height = 4.0;
  const reduced = options?.reducedMotion ?? false;

  const floorMap = concreteTexture(THREE);
  const wallMap = wallTexture(THREE, '#243440');
  const materials = {
    floor: new THREE.MeshStandardMaterial({ map: floorMap, color: 0xc3d5dd, roughness: 0.2, metalness: 0.5, envMapIntensity: 1.7 }),
    wall: new THREE.MeshStandardMaterial({ map: wallMap, color: 0xb9ccd6, roughness: 0.78, metalness: 0.2 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0x223039, roughness: 0.85, metalness: 0.2 }),
    rackBody: new THREE.MeshStandardMaterial({ color: 0x3a4750, roughness: 0.45, metalness: 0.62, envMapIntensity: 1.3 }),
    rackTrim: new THREE.MeshStandardMaterial({ color: 0x4b5a63, roughness: 0.3, metalness: 0.9 }),
    rackFrame: new THREE.MeshStandardMaterial({ color: 0x1a2329, roughness: 0.36, metalness: 0.85 }),
    rackGlass: new THREE.MeshPhysicalMaterial({ color: 0x9fd6e4, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.18, envMapIntensity: 1.8 }),
    rackMesh: new THREE.MeshStandardMaterial({ map: rackDoorTexture(THREE), color: 0x2a353c, roughness: 0.5, metalness: 0.8, transparent: true, opacity: 0.62 }),
    serverUnit: new THREE.MeshStandardMaterial({ color: 0x1a2228, roughness: 0.55, metalness: 0.6 }),
    ledBase: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    strip: new THREE.MeshBasicMaterial({ color: 0xbdf4ff, toneMapped: false }),
    stripDim: new THREE.MeshStandardMaterial({ color: 0x1d2b31, roughness: 0.7, metalness: 0.4 }),
    warm: new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false }),
    screen: new THREE.MeshBasicMaterial({ map: screenTexture(THREE, 1), toneMapped: false }),
    screen2: new THREE.MeshBasicMaterial({ map: screenTexture(THREE, 2), toneMapped: false }),
    screen3: new THREE.MeshBasicMaterial({ map: screenTexture(THREE, 3), toneMapped: false }),
    door: new THREE.MeshStandardMaterial({ color: 0x2b373e, roughness: 0.4, metalness: 0.8 }),
    skyline: new THREE.MeshBasicMaterial({ map: skylineTexture(THREE), toneMapped: false }),
    plant: new THREE.MeshStandardMaterial({ color: 0x2f6b45, roughness: 0.9 }),
    pot: new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.85 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x3a2b21, roughness: 0.72 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x7d8b92, roughness: 0.32, metalness: 0.9 }),
  };

  const shell = buildShell(THREE, {
    width, length, height,
    wallMaterial: materials.wall,
    floorMaterial: materials.floor,
    ceilingMaterial: materials.ceiling,
    front: false,
  });
  group.add(shell);
  // 출입구가 있는 정면 벽
  addBox(group, THREE, 4.8, height, 0.12, materials.wall, -3.6, height / 2, 0.04, { cast: false });
  addBox(group, THREE, 4.8, height, 0.12, materials.wall, 3.6, height / 2, 0.04, { cast: false });
  addBox(group, THREE, 2.4, height - 2.5, 0.12, materials.wall, 0, 2.5 + (height - 2.5) / 2, 0.04, { cast: false });

  // 천장 격자 + 라이트
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x222c33, roughness: 0.8, metalness: 0.4 });
  for (let z = 1.5; z < length; z += 3) {
    addBox(group, THREE, width, 0.12, 0.16, beamMat, 0, height - 0.09, z, { cast: false });
  }
  for (const x of [-2.6, 2.6]) {
    addBox(group, THREE, 0.5, 0.09, 13.2, beamMat, x, height - 0.2, 9, { cast: false });
    addBox(group, THREE, 0.42, 0.04, 13.0, materials.strip, x, height - 0.26, 9, { cast: false });
  }
  for (const x of [-5.1, 5.1]) {
    addBox(group, THREE, 0.36, 0.07, 12.5, beamMat, x, height - 0.2, 9.4, { cast: false });
    addBox(group, THREE, 0.3, 0.03, 12.3, materials.strip, x, height - 0.24, 9.4, { cast: false });
  }

  // 통로 천장 다운라이트 — 실제 점광과 바닥 빛 웅덩이로 관제실을 밝힌다.
  const poolTexture = lightPoolTexture(THREE);
  const poolMaterial = new THREE.MeshBasicMaterial({
    map: poolTexture, transparent: true, opacity: 0.22, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const downlights = [];
  for (const z of [3.4, 7.4, 11.4, 15.4]) {
    const fixture = new THREE.Mesh(new THREE.CircleGeometry(0.3, 22), new THREE.MeshBasicMaterial({ color: 0xeaf7ff, toneMapped: false }));
    fixture.rotation.x = Math.PI / 2;
    fixture.position.set(0, height - 0.06, z);
    group.add(fixture);
    const light = new THREE.PointLight(0xd6efff, 34, 12, 2);
    light.position.set(0, height - 0.4, z);
    group.add(light);
    downlights.push(light);
    // 카메라 바로 앞 바닥까지 빛 웅더이를 깔면 과하게 밝으므로 앞쪽 두 줄만 깐다.
    if (z <= 12.2) {
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), poolMaterial);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.022, z);
      group.add(pool);
    }
  }

  // 출입구 웰컴 라이트 — 멀리서도 문과 사인을 읽게 한다.
  const entryLight = new THREE.PointLight(0xffe0b4, 16, 6, 2);
  entryLight.position.set(0, 2.5, 1.1);
  group.add(entryLight);

  // 바닥 냉기 통로 라인
  for (const x of [-1.22, 1.22]) {
    addBox(group, THREE, 0.06, 0.012, 11.6, materials.strip, x, 0.012, 8.6, { cast: false, receive: false });
  }
  const aisleGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 11.6),
    new THREE.MeshBasicMaterial({ color: 0x1d6f86, transparent: true, opacity: 0.16, depthWrite: false }),
  );
  aisleGlow.rotation.x = -Math.PI / 2;
  aisleGlow.position.set(0, 0.014, 8.6);
  group.add(aisleGlow);

  // 측벽 케이블 트레이와 캐비닛
  for (const side of [-1, 1]) {
    addBox(group, THREE, 0.5, 0.3, 16, beamMat, side * 5.6, 3.0, 9, { cast: false });
    for (let z = 3; z < 17; z += 2.4) {
      const cable = addBox(group, THREE, 0.1, 0.1, 2.3, new THREE.MeshStandardMaterial({ color: 0x101619, roughness: 0.9 }), side * 5.56, 2.86, z, { cast: false, rotation: [0, 0, 0] });
      cable.rotation.x = 0;
    }
    addBox(group, THREE, 0.26, 1.4, 1.1, materials.rackTrim, side * 5.86, 1.9, 3.1, { cast: false });
    addBox(group, THREE, 0.02, 0.5, 0.8, materials.screen3, side * 5.72, 2.1, 3.1, { cast: false });
  }

  // 뒷벽 비디오 월
  const display = new THREE.Group();
  display.position.set(0, 2.35, length - 0.06);
  display.rotation.y = Math.PI;
  const screenMats = [materials.screen, materials.screen2, materials.screen3];
  for (let i = 0; i < 3; i++) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), screenMats[i]);
    panel.position.set(-2.2 + i * 2.2, 0, 0.02);
    display.add(panel);
    const frame = addBox(display, THREE, 2.12, 1.37, 0.1, materials.rackFrame, -2.2 + i * 2.2, 0, -0.04, { cast: false });
    frame.receiveShadow = false;
  }
  addBox(display, THREE, 7.0, 0.08, 0.12, materials.strip, 0, 0.72, 0.01, { cast: false });
  group.add(display);

  // 출입문(정면) + 안내
  const entrance = new THREE.Group();
  entrance.position.set(0, 0, 0.03);
  addBox(entrance, THREE, 2.4, 0.18, 0.2, materials.rackFrame, 0, 2.42, 0, { cast: false });
  addBox(entrance, THREE, 0.2, 2.4, 0.2, materials.rackFrame, -1.15, 1.2, 0, { cast: false });
  addBox(entrance, THREE, 0.2, 2.4, 0.2, materials.rackFrame, 1.15, 1.2, 0, { cast: false });
  const panelA = addBox(entrance, THREE, 1.0, 2.3, 0.08, materials.door, -0.53, 1.15, 0.02, { cast: false });
  const panelB = addBox(entrance, THREE, 1.0, 2.3, 0.08, materials.door, 0.53, 1.15, 0.02, { cast: false });
  panelA.receiveShadow = panelB.receiveShadow = true;
  addBox(entrance, THREE, 0.34, 0.07, 0.02, materials.strip, 0, 1.55, 0.09, { cast: false });
  const sign = labelSprite(THREE, '관제실 A', { width: 320, height: 80 });
  sign.position.set(0, 2.95, 0.16);
  entrance.add(sign);
  group.add(entrance);

  // 뒷벽 문 2개 (휴게실 / 테라스)
  const doors = [];
  const doorDefs = [
    { zone: 1, x: -4.35, label: '휴게실', color: '#ffcd94' },
    { zone: 2, x: 4.35, label: '테라스', color: '#9fe6ff' },
  ];
  for (const def of doorDefs) {
    const portal = new THREE.Group();
    portal.position.set(def.x, 0, length - 0.04);
    addBox(portal, THREE, 1.5, 2.42, 0.16, materials.rackFrame, 0, 1.21, 0, { cast: false });
    addBox(portal, THREE, 1.24, 2.2, 0.07, materials.door, 0, 1.1, -0.08);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.16), new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color), transparent: true, opacity: 0.16 }));
    glow.position.set(0, 1.1, -0.14);
    glow.rotation.y = Math.PI;
    portal.add(glow);
    addBox(portal, THREE, 1.3, 0.05, 0.03, materials.strip, 0, 2.2, -0.02, { cast: false });
    const sprite = labelSprite(THREE, def.label, { width: 220, height: 74, color: def.color, edge: def.color });
    sprite.position.set(0, 2.72, -0.2);
    portal.add(sprite);
    group.add(portal);
    doors.push({ zone: def.zone, x: def.x, z: length, label: def.label, color: def.color });
  }

  // 관제 데스크 (오른쪽 앞)
  const desk = new THREE.Group();
  desk.position.set(4.3, 0, 1.9);
  desk.rotation.y = -Math.PI / 2;
  addBox(desk, THREE, 2.0, 0.06, 0.8, materials.wood, 0, 0.76, 0);
  for (const [x, z] of [[-0.86, -0.32], [0.86, -0.32], [-0.86, 0.32], [0.86, 0.32]]) {
    addBox(desk, THREE, 0.07, 0.74, 0.07, materials.metal, x, 0.37, z);
  }
  for (let i = 0; i < 2; i++) {
    const monitor = new THREE.Group();
    monitor.position.set(-0.42 + i * 0.78, 0.79, -0.08);
    addBox(monitor, THREE, 0.62, 0.42, 0.035, materials.rackFrame, 0, 0.3, 0);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.36), i === 0 ? materials.screen : materials.screen2);
    screen.position.set(0, 0.3, 0.021);
    monitor.add(screen);
    addBox(monitor, THREE, 0.05, 0.16, 0.05, materials.metal, 0, 0.08, 0);
    addBox(monitor, THREE, 0.24, 0.02, 0.16, materials.metal, 0, 0.01, 0);
    desk.add(monitor);
  }
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 12), new THREE.MeshStandardMaterial({ color: 0xf3ece0, roughness: 0.6 }));
  mug.position.set(0.62, 0.83, 0.15);
  desk.add(mug);
  group.add(desk);

  // 커피 머신과 화분
  const counter = new THREE.Group();
  counter.position.set(-4.6, 0, 1.4);
  addBox(counter, THREE, 1.4, 0.9, 0.6, materials.wood, 0, 0.45, 0);
  addBox(counter, THREE, 1.46, 0.05, 0.66, materials.rackTrim, 0, 0.92, 0);
  const machine = addBox(counter, THREE, 0.44, 0.56, 0.4, materials.rackBody, -0.32, 1.22, 0);
  addBox(counter, THREE, 0.3, 0.1, 0.02, materials.warm, -0.32, 1.24, 0.21, { cast: false });
  addBox(counter, THREE, 0.3, 0.26, 0.02, new THREE.MeshStandardMaterial({ color: 0x14191c, roughness: 0.5 }), -0.32, 1.42, 0.21, { cast: false });
  machine.castShadow = true;
  addBox(counter, THREE, 0.16, 0.22, 0.16, materials.pot, 0.34, 1.11, 0);
  const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), materials.plant);
  leaves.position.set(0.34, 1.34, 0);
  leaves.scale.set(1, 0.8, 1);
  counter.add(leaves);
  group.add(counter);

  const plant = new THREE.Group();
  plant.position.set(-4.9, 0, 15.6);
  addBox(plant, THREE, 0.5, 0.5, 0.5, materials.pot, 0, 0.25, 0);
  for (let i = 0; i < 5; i++) {
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), materials.plant);
    blob.position.set(Math.cos(i * 2.1) * 0.2, 0.72 + Math.sin(i) * 0.14, Math.sin(i * 2.1) * 0.2);
    blob.scale.set(1, 0.9, 1);
    plant.add(blob);
  }
  group.add(plant);

  // 천장 냉방기
  for (const z of [4.4, 12.6]) {
    addBox(group, THREE, 0.7, 0.5, 1.6, materials.rackTrim, -5.2, height - 0.42, z, { cast: false });
    addBox(group, THREE, 0.02, 0.3, 1.3, materials.stripDim, -4.84, height - 0.44, z, { cast: false });
  }

  // 랙 6대 — 문 쪽에서 들어다보면 세 줄이 모두 시야에 들어오게 간격을 맞췄다.
  const zRows = [5.0, 8.8, 12.6];
  const racks = [];
  const stations = [];
  let spot = 1;
  for (let row = 0; row < zRows.length; row++) {
    for (const side of [-1, 1]) {
      const rack = buildRack(THREE, { materials, flashLight: null }, { spot: spot, side, z: zRows[row] });
      group.add(rack.group);
      racks.push(rack);
      stations.push({
        spot,
        rackIndex: racks.length - 1,
        x: side * 1.62,
        z: zRows[row],
        face: side > 0 ? Math.PI / 2 : -Math.PI / 2,
      });
      spot++;
    }
  }
  // 스파크용 공용 점광
  const flashLight = new THREE.PointLight(0xffb066, 0, 7, 2);
  flashLight.position.set(0, 1.4, 9);
  group.add(flashLight);
  for (const rack of racks) rack.flashLight = flashLight;

  const colliders = racks.map(rack => {
    const side = rack.side;
    const cx = side * 2.75;
    return { minX: cx - 0.62, maxX: cx + 0.62, minZ: rack.z - 0.92, maxZ: rack.z + 0.92, h: 2.4 };
  });
  colliders.push(
    { minX: 3.2, maxX: 5.4, minZ: 1.1, maxZ: 2.7, h: 1.1 },      // 데스크
    { minX: -5.4, maxX: -3.8, minZ: 0.9, maxZ: 1.9, h: 1.35 },    // 커피 카운터
    { minX: -5.2, maxX: -4.6, minZ: 15.2, maxZ: 16.0, h: 1.2 },  // 화분
  );

  const state = { failureStart: -1, lastSparks: 0 };
  const tmpColor = new THREE.Color();

  function update(frame) {
    const { time } = frame;
    const failure = state.failureStart >= 0;
    const elapsed = failure ? time - state.failureStart : -1;

    for (const rack of racks) {
      const order = rack.spot - 1;
      const shutdownAt = failure ? order * 0.3 : Number.POSITIVE_INFINITY;
      const offAt = failure ? clamp((elapsed - shutdownAt) / 0.3, 0, 1) : 0;

      // LED 깜빡임
      if (time - rack.lastLed > 0.11) {
        rack.lastLed = time;
        for (let i = 0; i < rack.colors.length; i++) {
          const entry = rack.colors[i];
          const blink = 0.62 + Math.sin(time * 2.2 + entry.phase) * 0.22 + Math.random() * 0.16;
          const level = offAt > 0 ? Math.max(0, 1 - offAt) : 1;
          tmpColor.copy(entry.base).multiplyScalar(blink * level);
          rack.ledMesh.setColorAt(i, tmpColor);
        }
        rack.ledMesh.instanceColor.needsUpdate = true;
      }

      // 상태등
      rack.statusLights.forEach((lamp, index) => {
        if (offAt > 0) {
          const flicker = Math.random() > 0.4 ? 0.9 : 0.15;
          lamp.material.color.setRGB(1 * flicker, 0.24 * flicker, 0.16 * flicker);
          if (offAt >= 1) lamp.material.color.setRGB(0.02, 0.03, 0.035);
        } else {
          const base = index === 0 ? [0.29, 0.94, 0.64] : index === 2 ? [1.0, 0.7, 0.37] : [0.56, 0.91, 1.0];
          const pulse = 0.75 + Math.sin(time * 1.6 + index + rack.spot) * 0.12;
          lamp.material.color.setRGB(base[0] * pulse, base[1] * pulse, base[2] * pulse);
        }
      });

      // 스파크 — 상호작용 중인 랙의 도어 앞 통로 쪽에서 튀어 오른다.
      if (failure && rack.spot === frame.workingSpot && elapsed >= shutdownAt && elapsed < shutdownAt + 2.2) {
        const positions = rack.sparks.geometry.attributes.position.array;
        const colors = rack.sparks.geometry.attributes.color.array;
        if (!rack.burstAt || time - rack.burstAt > 0.055) {
          rack.burstAt = time;
          for (let i = 0; i < 14; i++) {
            const idx = Math.floor(Math.random() * (positions.length / 3));
            positions[idx * 3] = rack.frontLocal - rack.side * 0.06 + (Math.random() - 0.5) * 0.16;
            positions[idx * 3 + 1] = 0.35 + Math.random() * 1.7;
            positions[idx * 3 + 2] = (Math.random() - 0.5) * 1.5;
            rack.velocities[idx * 3] = -rack.side * (0.5 + Math.random() * 1.1);
            rack.velocities[idx * 3 + 1] = Math.random() * 1.8 + 0.5;
            rack.velocities[idx * 3 + 2] = (Math.random() - 0.5) * 1.2;
            rack.life[idx] = 0.35 + Math.random() * 0.5;
            colors[idx * 3] = 1;
            colors[idx * 3 + 1] = 0.72 + Math.random() * 0.25;
            colors[idx * 3 + 2] = 0.32;
          }
          rack.sparks.geometry.attributes.color.needsUpdate = true;
          if (rack.flashLight) {
            rack.flashLight.position.set(rack.frontX, 1.4, rack.z);
            rack.flashLight.intensity = 9;
          }
        }
        for (let i = 0; i < rack.life.length; i++) {
          if (rack.life[i] <= 0) {
            colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
            continue;
          }
          rack.life[i] -= frame.dt;
          rack.velocities[i * 3 + 1] -= 5.2 * frame.dt;
          positions[i * 3] += rack.velocities[i * 3] * frame.dt;
          positions[i * 3 + 1] += rack.velocities[i * 3 + 1] * frame.dt;
          positions[i * 3 + 2] += rack.velocities[i * 3 + 2] * frame.dt;
          if (positions[i * 3 + 1] < 0) { positions[i * 3 + 1] = 0; rack.life[i] = 0; }
          const fade = Math.max(0, Math.min(1, rack.life[i] * 2.2));
          colors[i * 3] = fade;
          colors[i * 3 + 1] = 0.7 * fade;
          colors[i * 3 + 2] = 0.3 * fade;
        }
        rack.sparks.geometry.attributes.position.needsUpdate = true;
        rack.sparks.geometry.attributes.color.needsUpdate = true;
      } else if (failure && elapsed >= shutdownAt + 0.9) {
        rack.life.fill(0);
        rack.sparks.geometry.attributes.color.needsUpdate = true;
      }
    }
    if (flashLight.intensity > 0) flashLight.intensity = Math.max(0, flashLight.intensity - frame.dt * 22);

    // 셧다운 순간 관제실 조명이 잠시 흔들린다(전력 강하 연출).
    const dip = failure && elapsed < 2.0 ? 0.28 + Math.random() * 0.4 : 1;
    for (const light of downlights) light.intensity = 34 * dip;

    // 진행 중인 랙 표시
    const working = frame.workingSpot;
    for (const station of stations) {
      const rack = racks[station.rackIndex];
      const progress = station.spot === working ? frame.stationProgress : 0;
      if (progress > 0 && !failure) {
        const tint = new THREE.Color().lerpColors(new THREE.Color(0x2b6b76), new THREE.Color(0x7dffd0), progress);
        rack.statusLights[2].material.color.copy(tint);
      }
    }
  }

  return {
    group, racks,
    bounds: { minX: -5.6, maxX: 5.6, minZ: 0.7, maxZ: 17.3, height },
    spawn: { x: 0, z: 12.3, yaw: Math.PI },
    view: { yaw: Math.PI, pitch: 0.26, distance: 4.5 },
    colliders,
    stations,
    doors,
    focusPoint: { x: 0, y: 1.9, z: 9 },
    lights: true,
    update,
    setRackFailure(active) {
      state.failureStart = active ? performance.now() / 1000 : -1;
    },
    resetFailure() { state.failureStart = -1; },
    dispose() { disposeTree(group); },
  };
}

/* --------------------------- SOXL 생산동 ------------------------------- */

function makeFabRoom(THREE) {
  const group = new THREE.Group();
  const width = 14, length = 18, height = 3.8;
  const floorTex = concreteTexture(THREE, [30, 26, 38]);
  const wallTex = wallTexture(THREE, '#221c2c');
  const materials = {
    floor: new THREE.MeshStandardMaterial({ map: floorTex, color: 0xa9a2bb, roughness: 0.3, metalness: 0.5, envMapIntensity: 0.9 }),
    wall: new THREE.MeshStandardMaterial({ map: wallTex, color: 0x9b93ab, roughness: 0.75, metalness: 0.2 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0x1d1826, roughness: 0.9 }),
    bench: new THREE.MeshStandardMaterial({ color: 0x403a52, roughness: 0.42, metalness: 0.7 }),
    benchTop: new THREE.MeshStandardMaterial({ color: 0x7d7590, roughness: 0.28, metalness: 0.85 }),
    accent: new THREE.MeshBasicMaterial({ color: 0xd9b8ff, toneMapped: false }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xcbb8e8, roughness: 0.05, transparent: true, opacity: 0.12, metalness: 0 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1a1722, roughness: 0.6, metalness: 0.4 }),
    wafer: new THREE.MeshStandardMaterial({ color: 0x9fb3c8, roughness: 0.12, metalness: 0.95, envMapIntensity: 1.2 }),
    machine: new THREE.MeshStandardMaterial({ color: 0x2d2a3a, roughness: 0.4, metalness: 0.7 }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xffd9a8, toneMapped: false }),
    door: new THREE.MeshStandardMaterial({ color: 0x342f42, roughness: 0.5, metalness: 0.6 }),
  };

  group.add(buildShell(THREE, {
    width, length, height,
    wallMaterial: materials.wall, floorMaterial: materials.floor, ceilingMaterial: materials.ceiling, front: false,
  }));
  addBox(group, THREE, 5.8, height, 0.12, materials.wall, -4.1, height / 2, 0.04, { cast: false });
  addBox(group, THREE, 5.8, height, 0.12, materials.wall, 4.1, height / 2, 0.04, { cast: false });
  addBox(group, THREE, 2.4, height - 2.4, 0.12, materials.wall, 0, 2.4 + (height - 2.4) / 2, 0.04, { cast: false });

  // 천장 조명
  for (const x of [-3.4, 3.4]) {
    addBox(group, THREE, 0.4, 0.06, 14, materials.accent, x, height - 0.12, 9, { cast: false });
  }

  // 유리벽 너머 팹 장비
  const fab = new THREE.Group();
  fab.position.set(0, 0, length + 0.4);
  for (let i = 0; i < 7; i++) {
    const machine = addBox(fab, THREE, 2.0, 1.7 + (i % 3) * 0.4, 1.5, materials.machine, -6.4 + i * 2.1, 0.9, 0, { cast: false });
    addBox(fab, THREE, 1.4, 0.08, 1.2, materials.accent, machine.position.x, 1.6 + (i % 2) * 0.3, -0.5, { cast: false });
    addBox(fab, THREE, 1.0, 0.5, 0.06, new THREE.MeshBasicMaterial({ color: 0x7fd8ff, toneMapped: false }), machine.position.x, 1.1, -0.78, { cast: false });
  }
  addBox(group, THREE, width - 1.0, 3.2, 0.05, materials.glass, 0, 1.7, length - 0.06, { cast: false });
  for (let i = 0; i < 6; i++) {
    addBox(group, THREE, 0.08, 3.2, 0.08, materials.bench, -5.8 + i * 2.32, 1.7, length - 0.1, { cast: false });
  }
  group.add(fab);

  // 6개 검사대
  const stations = [];
  const benches = [];
  const zRows = [5.4, 9.2, 13.0];
  let spot = 1;
  for (const z of zRows) {
    for (const side of [-1, 1]) {
      const bench = new THREE.Group();
      bench.position.set(side * 3.7, 0, z);
      bench.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      addBox(bench, THREE, 1.7, 0.08, 0.86, materials.benchTop, 0, 0.92, 0);
      addBox(bench, THREE, 1.74, 0.16, 0.9, materials.bench, 0, 0.82, 0);
      for (const [x, z2] of [[-0.76, -0.36], [0.76, -0.36], [-0.76, 0.36], [0.76, 0.36]]) {
        addBox(bench, THREE, 0.07, 0.78, 0.07, materials.bench, x, 0.4, z2);
      }
      // 웨이퍼
      const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 24), materials.wafer);
      platter.position.set(-0.42, 0.98, 0);
      bench.add(platter);
      // 검사 암 + 스캔 라인
      addBox(bench, THREE, 0.08, 0.72, 0.08, materials.bench, 0.5, 1.3, -0.3);
      addBox(bench, THREE, 0.72, 0.07, 0.1, materials.bench, 0.28, 1.66, -0.3);
      const scan = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.015, 0.05), new THREE.MeshBasicMaterial({ color: 0xe3c9ff, toneMapped: false }));
      scan.position.set(-0.42, 1.05, 0);
      bench.add(scan);
      const barMat = new THREE.MeshBasicMaterial({ color: 0xa77dff, toneMapped: false });
      const bar = addBox(bench, THREE, 0.02, 0.5, 0.06, barMat, 0.86, 1.35, 0.32, { cast: false });
      // 모니터
      addBox(bench, THREE, 0.46, 0.32, 0.04, materials.dark, 0.36, 1.12, 0.2, { cast: false });
      addBox(bench, THREE, 0.4, 0.26, 0.01, new THREE.MeshBasicMaterial({ color: 0x6a4bb0, toneMapped: false }), 0.36, 1.12, 0.23, { cast: false });
      addBox(bench, THREE, 0.05, 0.5, 0.16, materials.bench, 0.36, 0.86, 0.2, { cast: false });
      group.add(bench);
      benches.push({ bench, scan, bar, barMat, spot });
      stations.push({ spot, rackIndex: benches.length - 1, x: side * 2.5, z, face: side > 0 ? Math.PI / 2 : -Math.PI / 2 });
      spot++;
    }
  }

  // 팹 휴게실 천장등 — 어두운 생산동에서도 검사대와 통로가 보이게.
  for (const z of [4.2, 8.6, 13.0, 16.4]) {
    const fixture = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), new THREE.MeshBasicMaterial({ color: 0xe9dcff, toneMapped: false }));
    fixture.rotation.x = Math.PI / 2;
    fixture.position.set(0, height - 0.06, z);
    group.add(fixture);
    const light = new THREE.PointLight(0xd8c8ff, 30, 12, 2);
    light.position.set(0, height - 0.4, z);
    group.add(light);
  }

  const colliders = benches.map(item => {
    const side = item.bench.position.x > 0 ? 1 : -1;
    const z = item.bench.position.z;
    return { minX: side * 3.7 - 0.55, maxX: side * 3.7 + 0.55, minZ: z - 0.95, maxZ: z + 0.95, h: 1.8 };
  });

  const doors = [];
  const doorDefs = [
    { zone: 1, x: -4.7, label: '교대 휴게실', color: '#ffcd94' },
    { zone: 2, x: 4.7, label: '팹 전망 데크', color: '#d9b8ff' },
  ];
  for (const def of doorDefs) {
    const portal = new THREE.Group();
    portal.position.set(def.x, 0, length - 0.04);
    addBox(portal, THREE, 1.5, 2.4, 0.16, materials.bench, 0, 1.2, 0, { cast: false });
    addBox(portal, THREE, 1.24, 2.2, 0.07, materials.door, 0, 1.1, -0.08);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.16), new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color), transparent: true, opacity: 0.15 }));
    glow.position.set(0, 1.1, -0.14);
    glow.rotation.y = Math.PI;
    portal.add(glow);
    const sprite = labelSprite(THREE, def.label, { width: 280, height: 74, color: def.color, edge: def.color });
    sprite.position.set(0, 2.72, -0.2);
    portal.add(sprite);
    group.add(portal);
    doors.push({ zone: def.zone, x: def.x, z: length, label: def.label, color: def.color });
  }

  const entrance = new THREE.Group();
  entrance.position.set(0, 0, 0.03);
  addBox(entrance, THREE, 2.4, 0.18, 0.2, materials.bench, 0, 2.42, 0, { cast: false });
  addBox(entrance, THREE, 0.2, 2.4, 0.2, materials.bench, -1.15, 1.2, 0, { cast: false });
  addBox(entrance, THREE, 0.2, 2.4, 0.2, materials.bench, 1.15, 1.2, 0, { cast: false });
  addBox(entrance, THREE, 2.0, 2.28, 0.08, materials.door, 0, 1.14, 0.02, { cast: false });
  const sign = labelSprite(THREE, '웨이퍼 생산동', { width: 380, height: 80, color: '#efdcff', edge: '#c9a6ff' });
  sign.position.set(0, 2.95, 0.16);
  entrance.add(sign);
  group.add(entrance);

  function update(frame) {
    const working = frame.workingSpot;
    for (const item of benches) {
      const progress = item.spot === working ? frame.stationProgress : 0;
      item.scan.position.z = Math.sin(frame.time * 2.2 + item.spot) * 0.18;
      item.barMat.color.setRGB(0.55 + progress * 0.4, 0.35 + progress * 0.6, 0.95);
      item.scan.material.color.setRGB(0.7 + progress * 0.3, 0.6 + progress * 0.35, 1);
    }
  }

  return {
    group,
    bounds: { minX: -6.3, maxX: 6.3, minZ: 0.7, maxZ: 17.3, height },
    spawn: { x: 0, z: 11.6, yaw: Math.PI },
    view: { yaw: Math.PI, pitch: 0.26, distance: 4.6 },
    colliders, stations, doors,
    focusPoint: { x: 0, y: 1.7, z: 9 },
    update,
    setRackFailure() {},
    resetFailure() {},
    dispose() { disposeTree(group); },
  };
}

/* --------------------------- TSLA 충전소 ------------------------------- */

/* --------------------------- 테슬라 충전소 ------------------------------ */

// Model Y 휠 페이스 — 인덕션 스타일 5스포크 터빈을 텍스처로 그린다.
function wheelFaceTexture(THREE) {
  return canvasTexture(THREE, 256, 256, (ctx, w, h) => {
    const c = w / 2;
    ctx.fillStyle = '#0b0d10';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#464c53';
    ctx.beginPath(); ctx.arc(c, c, 100, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#20242a';
    ctx.beginPath(); ctx.arc(c, c, 60, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c7d1d8';
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate((i * Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.moveTo(-8, -32);
      ctx.quadraticCurveTo(-26, -78, -4, -108);
      ctx.quadraticCurveTo(20, -82, 9, -34);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = '#a9b3ba';
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(c, c, 118, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#1a1e23';
    ctx.beginPath(); ctx.arc(c, c, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#909aa1';
    ctx.beginPath(); ctx.arc(c, c, 19, 0, Math.PI * 2); ctx.fill();
  }, { clamp: true });
}

function teslaBadgeTexture(THREE) {
  return canvasTexture(THREE, 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#cfd8dd';
    ctx.beginPath();
    ctx.moveTo(22, 24); ctx.lineTo(106, 24); ctx.lineTo(97, 39); ctx.lineTo(69, 39);
    ctx.lineTo(67, 106); ctx.lineTo(57, 106); ctx.lineTo(55, 39); ctx.lineTo(31, 39);
    ctx.closePath();
    ctx.fill();
  }, { clamp: true });
}

// Model Y 차체 키트 — 모든 차가 지오메트리를 공유한다. (부수기 모드 폐차장도 같은 키트를 쓴다)
export function makeModelYKit(THREE) {
  const smoothShape = (points, tail = []) => {
    const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const shape = new THREE.Shape(curve.getPoints(56));
    for (const [x, y] of tail) shape.lineTo(x, y);
    shape.closePath();
    return shape;
  };

  // 낮은 크로스오버 차체 — 앞범퍼에서 뒤 펜더까지 한 실루엣
  const bodyShape = smoothShape([
    [-2.34, 0.28], [-2.37, 0.48], [-2.38, 0.72], [-2.37, 0.92], [-2.30, 1.02],
    [-2.12, 1.06], [-1.60, 1.07], [-0.70, 1.07], [0.30, 1.06], [1.00, 1.04],
    [1.45, 1.01], [1.85, 0.97], [2.08, 0.92], [2.24, 0.84], [2.32, 0.70],
    [2.34, 0.54], [2.28, 0.40], [2.12, 0.32], [1.30, 0.28], [-1.30, 0.28], [-1.95, 0.30],
  ]);
  const body = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.8, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.03,
    bevelSegments: 3, curveSegments: 3, steps: 1,
  });
  body.translate(0, 0, -0.89);
  body.rotateY(-Math.PI / 2);
  body.computeVertexNormals();

  // 빠른 패스트백 루프 — 앞유리 → 지붕 → 해치로 이어지는 유리 캐빈
  const cabinShape = smoothShape([
    [-2.17, 1.04], [-2.06, 1.19], [-1.78, 1.38], [-1.36, 1.51], [-0.85, 1.60],
    [-0.25, 1.64], [0.30, 1.61], [0.72, 1.48], [0.95, 1.31], [1.06, 1.11], [1.08, 1.04],
  ], [[0.7, 1.03], [-0.6, 1.03]]);
  const cabin = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.52, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03,
    bevelSegments: 3, curveSegments: 3, steps: 1,
  });
  cabin.translate(0, 0, -0.77);
  cabin.rotateY(-Math.PI / 2);
  cabin.computeVertexNormals();

  const badgeMat = new THREE.MeshBasicMaterial({
    map: teslaBadgeTexture(THREE), transparent: true, toneMapped: false,
    depthWrite: false, side: THREE.DoubleSide,
  });

  return {
    body,
    cabin,
    badgeGeo: new THREE.PlaneGeometry(0.15, 0.15),
    badgeMat,
    tire: new THREE.CylinderGeometry(0.38, 0.38, 0.28, 20),
    rimFace: new THREE.CircleGeometry(0.262, 26),
    arch: new THREE.TorusGeometry(0.485, 0.042, 6, 18, Math.PI),
    headlamp: new THREE.BoxGeometry(0.38, 0.075, 0.12),
    portWell: new THREE.CircleGeometry(0.082, 18),
    portWellMat: new THREE.MeshBasicMaterial({ color: 0x07090b, toneMapped: false }),
    portLip: new THREE.RingGeometry(0.085, 0.102, 18),
  };
}

function makeTeslaRoom(THREE) {
  const group = new THREE.Group();
  const width = 17, length = 22, height = 4.6;
  const asphalt = canvasTexture(THREE, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1a1a22';
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 3000, 0.2);
    noise(ctx, w, h, 900, 0.05, 1);
  }, { repeat: [5, 6] });
  const materials = {
    floor: new THREE.MeshStandardMaterial({ map: asphalt, color: 0xa9a5b4, roughness: 0.45, metalness: 0.42, envMapIntensity: 0.8 }),
    wall: new THREE.MeshStandardMaterial({ color: 0x191a24, roughness: 0.9 }),
    paint: new THREE.MeshBasicMaterial({ color: 0xd9d2c4, toneMapped: false }),
    carGlass: new THREE.MeshPhysicalMaterial({ color: 0x16202a, roughness: 0.04, metalness: 0.6, transparent: true, opacity: 0.88, envMapIntensity: 2.6, clearcoat: 1, clearcoatRoughness: 0.03 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.88, metalness: 0.05 }),
    rimFace: new THREE.MeshStandardMaterial({ map: wheelFaceTexture(THREE), roughness: 0.34, metalness: 0.85, envMapIntensity: 1.3 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x14171b, roughness: 0.72, metalness: 0.28 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xc6d0d6, roughness: 0.2, metalness: 1 }),
    headlight: new THREE.MeshBasicMaterial({ color: 0xeaf7ff, toneMapped: false }),
    tailbar: new THREE.MeshBasicMaterial({ color: 0xff3b2b, toneMapped: false }),
    tailhousing: new THREE.MeshStandardMaterial({ color: 0x2a0b0d, roughness: 0.45, metalness: 0.5 }),
    charger: new THREE.MeshStandardMaterial({ color: 0xe8ecee, roughness: 0.35, metalness: 0.3 }),
    chargerDark: new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.5, metalness: 0.5 }),
    accent: new THREE.MeshBasicMaterial({ color: 0x7ef0d2, toneMapped: false }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xffd8a6, toneMapped: false }),
    sky: new THREE.MeshBasicMaterial({ map: skylineTexture(THREE, true), toneMapped: false, side: THREE.DoubleSide }),
    cable: new THREE.MeshStandardMaterial({ color: 0x101418, roughness: 0.8 }),
  };

  const shell = buildShell(THREE, {
    width, length, height, wallMaterial: materials.wall, floorMaterial: materials.floor,
    ceilingMaterial: materials.wall, ceiling: false, front: false,
  });
  group.add(shell);
  // 하늘
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(width * 3, height * 3), materials.sky);
  sky.position.set(0, height, length + 22);
  group.add(sky);

  // 주차선
  for (const z of [6, 10, 14]) {
    for (const side of [-1, 1]) {
      addBox(group, THREE, 2.6, 0.01, 0.09, materials.paint, side * 5.05, 0.012, z - 1.5, { cast: false });
      addBox(group, THREE, 2.6, 0.01, 0.09, materials.paint, side * 5.05, 0.012, z + 1.5, { cast: false });
    }
  }
  addBox(group, THREE, 0.1, 0.01, 18, materials.paint, 0, 0.012, 10, { cast: false });

  // 가로등
  for (const z of [4.5, 12.5, 19]) {
    for (const x of [-6.4, 6.4]) {
      addBox(group, THREE, 0.16, 4.2, 0.16, materials.chargerDark, x, 2.1, z);
      addBox(group, THREE, 0.7, 0.1, 0.24, materials.chargerDark, x - Math.sign(x) * 0.3, 4.1, z);
      addBox(group, THREE, 0.5, 0.05, 0.2, materials.lamp, x - Math.sign(x) * 0.36, 4.04, z, { cast: false });
    }
  }

  const cars = [];
  const chargers = [];
  const stations = [];
  const kit = makeModelYKit(THREE);
  const paints = [
    { name:'Pearl White', color:0xf2f3ee, metalness:0.45, roughness:0.30 },
    { name:'Deep Blue', color:0x1b3d6d, metalness:0.72, roughness:0.24 },
    { name:'Midnight Silver', color:0x39424a, metalness:0.74, roughness:0.26 },
    { name:'Ultra Red', color:0x8d1b23, metalness:0.55, roughness:0.22 },
    { name:'Quicksilver', color:0x99a1a6, metalness:0.92, roughness:0.20 },
    { name:'Solid Black', color:0x0d0f12, metalness:0.62, roughness:0.18 },
  ];
  const CAR_X = 5.05;
  const upAxis = new THREE.Vector3(0,1,0);

  function buildModelY(z, side, paint) {
    const car = new THREE.Group();
    car.position.set(side * CAR_X, 0, z);
    car.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;

    // 도장면 — 클리어코트가 있는 금속 페인트
    const shell = new THREE.MeshPhysicalMaterial({
      color: paint.color, metalness: paint.metalness, roughness: paint.roughness,
      clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.7,
    });

    const body = new THREE.Mesh(kit.body, shell);
    body.castShadow = true;
    body.receiveShadow = true;
    car.add(body);

    // 파노라믹 글라스 캐빈 — 앞유리에서 해치까지 한 장으로 이어지는 검은 유리
    const cabin = new THREE.Mesh(kit.cabin, materials.carGlass);
    car.add(cabin);

    // 도어 분할선 — 열린 면이 한 판으로 보이지 않게
    for (const sx of [-1, 1]) {
      for (const dz of [0.96, 0.16, -0.62]) {
        addBox(car, THREE, 0.012, 0.6, 0.012, materials.trim, sx * 0.951, 0.72, dz, { cast:false });
      }
    }

    // 록커 패널 · 휠 하우스 클래딩
    for (const sx of [-1, 1]) {
      addBox(car, THREE, 0.055, 0.22, 2.42, materials.trim, sx * 0.945, 0.38, 0, { cast:false });
    }

    for (const wz of [1.44, -1.44]) {
      for (const sx of [-1, 1]) {
        const arch = new THREE.Mesh(kit.arch, materials.trim);
        arch.position.set(sx * 0.945, 0.38, wz);
        arch.rotation.y = sx * Math.PI / 2;
        car.add(arch);
        const tire = new THREE.Mesh(kit.tire, materials.tire);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(sx * 0.86, 0.38, wz);
        tire.castShadow = true;
        car.add(tire);
        const face = new THREE.Mesh(kit.rimFace, materials.rimFace);
        face.position.set(sx * 1.0, 0.38, wz);
        face.rotation.y = sx * Math.PI / 2;
        car.add(face);
      }
    }

    // 플러시 도어 핸들
    for (const sx of [-1, 1]) {
      for (const hz of [0.6, -0.44]) {
        addBox(car, THREE, 0.018, 0.026, 0.19, materials.chrome, sx * 0.95, 0.94, hz, { cast:false });
      }
    }

    // 사이드 미러
    for (const sx of [-1, 1]) {
      addBox(car, THREE, 0.05, 0.045, 0.12, materials.trim, sx * 0.95, 1.14, 1.05, { cast:false });
      addBox(car, THREE, 0.1, 0.09, 0.15, shell, sx * 1.02, 1.15, 1.04);
    }

    // 앞 — 그릴 없는 EV 노즈와 가는 LED 헤드램프
    const frontBadge = new THREE.Mesh(kit.badgeGeo, kit.badgeMat);
    frontBadge.position.set(0, 0.86, 2.25);
    car.add(frontBadge);
    for (const sx of [-1, 1]) {
      const lamp = new THREE.Mesh(kit.headlamp, materials.headlight);
      lamp.position.set(sx * 0.54, 0.85, 2.26);
      lamp.rotation.y = sx * 0.24;
      car.add(lamp);
    }
    addBox(car, THREE, 1.14, 0.13, 0.06, materials.trim, 0, 0.47, 2.34, { cast:false });
    addBox(car, THREE, 1.5, 0.05, 0.09, materials.trim, 0, 0.34, 2.18, { cast:false });

    // 뒤 — 풀위드 LED 테일바
    addBox(car, THREE, 1.78, 0.15, 0.05, materials.tailhousing, 0, 1.0, -2.35, { cast:false });
    addBox(car, THREE, 1.68, 0.055, 0.035, materials.tailbar, 0, 1.0, -2.378, { cast:false });
    for (const sx of [-1, 1]) {
      addBox(car, THREE, 0.05, 0.2, 0.035, materials.tailbar, sx * 0.815, 0.94, -2.368, { cast:false });
    }
    addBox(car, THREE, 1.34, 0.11, 0.08, materials.trim, 0, 0.36, -2.30, { cast:false });
    const rearBadge = new THREE.Mesh(kit.badgeGeo, kit.badgeMat);
    rearBadge.position.set(0, 0.84, -2.392);
    rearBadge.rotation.y = Math.PI;
    car.add(rearBadge);

    // 충전구 — 뒤 왼쪽 펜더
    const port = new THREE.Group();
    port.position.set(0.94, 0.99, -1.8);
    port.rotation.y = Math.PI / 2;
    port.add(new THREE.Mesh(kit.portWell, kit.portWellMat));
    port.add(new THREE.Mesh(kit.portLip, materials.chrome));
    car.add(port);

    group.add(car);
    const portWorld = new THREE.Vector3(0.94, 0.99, -1.8).applyAxisAngle(upAxis, car.rotation.y).add(car.position);
    const normalWorld = new THREE.Vector3(1, 0, 0).applyAxisAngle(upAxis, car.rotation.y);
    return { car, port, portWorld, normalWorld };
  }

  let spot = 1;
  for (const z of [6, 10, 14]) {
    for (const side of [-1, 1]) {
      const built = buildModelY(z, side, paints[(spot - 1) % paints.length]);
      // 충전기
      const charger = new THREE.Group();
      charger.position.set(side * 2.55, 0, z);
      addBox(charger, THREE, 0.42, 1.5, 0.34, materials.charger, 0, 0.75, 0);
      addBox(charger, THREE, 0.46, 0.08, 0.38, materials.chargerDark, 0, 1.52, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 20), materials.accent.clone());
      ring.position.set(-side * 0.22, 1.18, 0);
      ring.rotation.y = Math.PI / 2;
      charger.add(ring);
      addBox(charger, THREE, 0.02, 0.28, 0.2, materials.chargerDark, -side * 0.22, 0.72, 0, { cast: false });
      group.add(charger);
      // 케이블 · 플러그는 월드 좌표로 그린다(충전구에 정확히 닿게)
      const cable = new THREE.Mesh(new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(0.01,0.01,0.01)]), 2, 0.028, 6, false), materials.cable);
      cable.visible = false;
      group.add(cable);
      const plug = new THREE.Group();
      addBox(plug, THREE, 0.09, 0.09, 0.14, materials.chargerDark, 0, 0, 0);
      addBox(plug, THREE, 0.11, 0.11, 0.03, materials.chrome, 0, 0, -0.08, { cast:false });
      plug.visible = false;
      group.add(plug);

      cars.push({ ...built, side, z, spot, ring, cable, plug });
      chargers.push({ ring, side, z, spot });
      stations.push({ spot, rackIndex: cars.length - 1, x: side * 2.0, z, face: side > 0 ? Math.PI / 2 : -Math.PI / 2 });
      spot++;
    }
  }

  const colliders = cars.map(item => ({
    minX: item.side * CAR_X - 2.4, maxX: item.side * CAR_X + 2.4,
    minZ: item.z - 1.05, maxZ: item.z + 1.05, h: 2.4,
  }));
  colliders.push(
    ...chargers.map(item => ({ minX: item.side * 2.55 - 0.3, maxX: item.side * 2.55 + 0.3, minZ: item.z - 0.28, maxZ: item.z + 0.28, h: 1.7 })),
    { minX: -6.6, maxX: -6.1, minZ: 4.2, maxZ: 4.8, h: 4.2 },
    { minX: 6.1, maxX: 6.6, minZ: 4.2, maxZ: 4.8, h: 4.2 },
    { minX: -6.6, maxX: -6.1, minZ: 12.2, maxZ: 12.8, h: 4.2 },
    { minX: 6.1, maxX: 6.6, minZ: 12.2, maxZ: 12.8, h: 4.2 },
    { minX: -6.6, maxX: -6.1, minZ: 18.7, maxZ: 19.3, h: 4.2 },
    { minX: 6.1, maxX: 6.6, minZ: 18.7, maxZ: 19.3, h: 4.2 },
  );

  const doors = [];
  for (const def of [
    { zone: 1, x: -5.2, label: '드라이버 라운지', color: '#ffcd94' },
    { zone: 2, x: 5.2, label: '야간 전망대', color: '#ffb389' },
  ]) {
    const portal = new THREE.Group();
    portal.position.set(def.x, 0, length - 0.06);
    addBox(portal, THREE, 1.6, 2.5, 0.18, materials.chargerDark, 0, 1.25, 0, { cast: false });
    addBox(portal, THREE, 1.3, 2.26, 0.08, materials.wall, 0, 1.13, -0.1);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 2.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color), transparent: true, opacity: 0.16 }));
    glow.position.set(0, 1.13, -0.16);
    glow.rotation.y = Math.PI;
    portal.add(glow);
    const sprite = labelSprite(THREE, def.label, { width: 300, height: 74, color: def.color, edge: def.color });
    sprite.position.set(0, 2.8, -0.22);
    portal.add(sprite);
    group.add(portal);
    doors.push({ zone: def.zone, x: def.x, z: length, label: def.label, color: def.color });
  }

  const entrance = new THREE.Group();
  entrance.position.set(0, 0, 0.05);
  addBox(entrance, THREE, 2.6, 0.18, 0.2, materials.chargerDark, 0, 2.45, 0, { cast: false });
  addBox(entrance, THREE, 2.3, 2.3, 0.08, materials.wall, 0, 1.15, 0, { cast: false });
  const sign = labelSprite(THREE, '야간 충전소', { width: 340, height: 80, color: '#ffd6b8', edge: '#ff9f70' });
  sign.position.set(0, 3.0, 0.18);
  entrance.add(sign);
  group.add(entrance);

  function update(frame) {
    for (const item of cars) {
      const stateSpot = frame.chargeSpots?.find(entry => entry.spot === item.spot);
      const active = Boolean(stateSpot);
      const charging = frame.charging?.spot === item.spot;
      let connection = stateSpot?.connected ? 1 : 0;
      if (charging) {
        if (frame.charging.phase === 'confirm') connection = 1;
        else if (frame.charging.phase === 'plug') connection = Math.min(0.98, frame.charging.progress ?? 0);
      }
      item.ring.material.color.setRGB(connection > 0.98 ? 0.45 : active ? 1 : 0.4, connection > 0.98 ? 0.95 : active ? 0.72 : 0.45, connection > 0.98 ? 0.75 : active ? 0.4 : 0.55);
      const inside = 1 - Math.min(1, connection);
      item.plug.visible = connection > 0.02;
      item.cable.visible = item.plug.visible;
      if (!item.plug.visible) {
        item.cableKey = '';
        continue;
      }
      const target = item.portWorld;
      const approach = target.clone().addScaledVector(item.normalWorld, 0.62);
      item.plug.position.lerpVectors(approach, target, 1 - inside);
      item.plug.rotation.y = Math.atan2(item.normalWorld.x, item.normalWorld.z);
      const key = connection.toFixed(2);
      if (item.cableKey === key) continue;
      item.cableKey = key;
      const from = new THREE.Vector3(item.side * 2.33, 1.16, item.z);
      const sag = new THREE.Vector3((from.x + target.x) / 2, 0.3, (from.z + target.z) / 2);
      const curve = new THREE.CatmullRomCurve3([
        from,
        from.clone().setY(0.72),
        sag,
        target.clone().addScaledVector(item.normalWorld, 0.34).setY(0.78),
        target,
      ]);
      item.cable.geometry.dispose();
      item.cable.geometry = new THREE.TubeGeometry(curve, 24, 0.028, 6, false);
    }
  }

  return {
    group,
    bounds: { minX: -7.6, maxX: 7.6, minZ: 0.8, maxZ: 21.2, height },
    spawn: { x: 0, z: 15.4, yaw: Math.PI },
    view: { yaw: Math.PI, pitch: 0.26, distance: 4.6 },
    colliders, stations, doors,
    focusPoint: { x: 0, y: 1.4, z: 10 },
    update,
    setRackFailure() {},
    resetFailure() {},
    dispose() { disposeTree(group); },
  };
}

/* ------------------------- 라운지 · 전망 공간 -------------------------- */

function makeLounge(THREE, palette) {
  const group = new THREE.Group();
  const width = 11, length = 13, height = 3.6;
  const wood = canvasTexture(THREE, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4a3527';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 42) {
      ctx.fillStyle = `rgba(${20 + Math.random() * 24},${12 + Math.random() * 16},${6 + Math.random() * 12},0.5)`;
      ctx.fillRect(0, y, w, 40);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    noise(ctx, w, h, 1800, 0.14);
  }, { repeat: [4, 5] });
  const materials = {
    floor: new THREE.MeshStandardMaterial({ map: wood, color: 0xc9b19c, roughness: 0.55, metalness: 0.1 }),
    wall: new THREE.MeshStandardMaterial({ color: palette.wall, roughness: 0.85 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0x2b2620, roughness: 0.9 }),
    sofa: new THREE.MeshStandardMaterial({ color: palette.sofa, roughness: 0.9 }),
    cushion: new THREE.MeshStandardMaterial({ color: palette.cushion, roughness: 0.95 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x5b4331, roughness: 0.6 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.35, metalness: 0.85 }),
    warm: new THREE.MeshBasicMaterial({ color: palette.warm, toneMapped: false }),
    plant: new THREE.MeshStandardMaterial({ color: 0x2f6b45, roughness: 0.9 }),
    sky: new THREE.MeshBasicMaterial({ map: skylineTexture(THREE, palette.warmView), toneMapped: false }),
    door: new THREE.MeshStandardMaterial({ color: palette.door, roughness: 0.5, metalness: 0.5 }),
    screen: new THREE.MeshBasicMaterial({ map: screenTexture(THREE, 2, palette.accent), toneMapped: false }),
  };

  group.add(buildShell(THREE, {
    width, length, height, wallMaterial: materials.wall, floorMaterial: materials.floor,
    ceilingMaterial: materials.ceiling, front: false,
  }));

  // 창밖 도시
  const windowFrame = new THREE.Group();
  windowFrame.position.set(0, 1.9, length - 0.06);
  windowFrame.rotation.y = Math.PI;
  const view = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 2.7), materials.sky);
  windowFrame.add(view);
  for (const x of [-3.7, -1.2, 1.2, 3.7]) {
    addBox(windowFrame, THREE, 0.1, 2.8, 0.12, materials.metal, x, 0, 0.06, { cast: false });
  }
  addBox(windowFrame, THREE, 7.5, 0.1, 0.12, materials.metal, 0, 1.4, 0.06, { cast: false });
  addBox(windowFrame, THREE, 7.5, 0.1, 0.12, materials.metal, 0, -1.4, 0.06, { cast: false });
  group.add(windowFrame);

  // 소파
  const sofa = new THREE.Group();
  sofa.position.set(0, 0, 8.6);
  addBox(sofa, THREE, 2.8, 0.42, 0.9, materials.sofa, 0, 0.34, 0);
  addBox(sofa, THREE, 2.8, 0.72, 0.28, materials.sofa, 0, 0.72, -0.32);
  for (const side of [-1, 1]) addBox(sofa, THREE, 0.26, 0.5, 0.9, materials.sofa, side * 1.28, 0.52, 0);
  for (const side of [-0.68, 0.68]) {
    const cushion = addBox(sofa, THREE, 0.62, 0.1, 0.62, materials.cushion, side, 0.6, 0.04);
    cushion.rotation.z = 0.04 * side;
  }
  group.add(sofa);

  const table = new THREE.Group();
  table.position.set(0, 0, 6.7);
  addBox(table, THREE, 1.5, 0.08, 0.8, materials.wood, 0, 0.42, 0);
  for (const [x, z] of [[-0.62, -0.3], [0.62, -0.3], [-0.62, 0.3], [0.62, 0.3]]) {
    addBox(table, THREE, 0.07, 0.4, 0.07, materials.metal, x, 0.2, z);
  }
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.11, 12), new THREE.MeshStandardMaterial({ color: 0xf1e7db, roughness: 0.6 }));
  mug.position.set(0.3, 0.52, 0.1);
  table.add(mug);
  group.add(table);

  // 조명 · 커피 머신 · 화분
  for (const [x, z] of [[-4.2, 3.4], [4.2, 3.4]]) {
    addBox(group, THREE, 0.06, 2.3, 0.06, materials.metal, x, 1.15, z);
    addBox(group, THREE, 0.5, 0.16, 0.5, materials.warm, x, 2.3, z, { cast: false });
  }
  const counter = new THREE.Group();
  counter.position.set(-4.2, 0, 1.6);
  addBox(counter, THREE, 1.5, 0.9, 0.6, materials.wood, 0, 0.45, 0);
  addBox(counter, THREE, 1.56, 0.05, 0.66, materials.metal, 0, 0.92, 0);
  addBox(counter, THREE, 0.44, 0.58, 0.4, new THREE.MeshStandardMaterial({ color: 0x2a2f34, roughness: 0.5, metalness: 0.5 }), -0.3, 1.23, 0);
  addBox(counter, THREE, 0.28, 0.1, 0.02, materials.warm, -0.3, 1.26, 0.21, { cast: false });
  group.add(counter);
  const plant = new THREE.Group();
  plant.position.set(4.4, 0, 1.8);
  addBox(plant, THREE, 0.5, 0.5, 0.5, new THREE.MeshStandardMaterial({ color: 0x5a4436, roughness: 0.9 }), 0, 0.25, 0);
  for (let i = 0; i < 4; i++) {
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), materials.plant);
    blob.position.set(Math.cos(i * 1.7) * 0.18, 0.7 + Math.sin(i) * 0.16, Math.sin(i * 1.7) * 0.18);
    plant.add(blob);
  }
  group.add(plant);
  addBox(group, THREE, 1.2, 0.7, 0.05, materials.screen, 4.5, 2.0, 0.06, { cast: false });

  // 돌아가는 문
  const portal = new THREE.Group();
  portal.position.set(0, 0, 0.05);
  addBox(portal, THREE, 2.2, 0.16, 0.18, materials.metal, 0, 2.36, 0, { cast: false });
  addBox(portal, THREE, 1.9, 2.26, 0.07, materials.door, 0, 1.14, 0);
  const sign = labelSprite(THREE, palette.backLabel, { width: 320, height: 80, color: palette.accent, edge: palette.accent });
  sign.position.set(0, 2.9, 0.14);
  portal.add(sign);
  group.add(portal);

  return {
    group,
    bounds: { minX: -5.1, maxX: 5.1, minZ: 0.7, maxZ: 12.3, height },
    spawn: { x: 0, z: 5.2, yaw: 0 },
    colliders: [
      { minX: -1.6, maxX: 1.6, minZ: 8.0, maxZ: 9.1, h: 1.1 },
      { minX: -0.9, maxX: 0.9, minZ: 6.2, maxZ: 7.2, h: 0.6 },
      { minX: -5.0, maxX: -3.4, minZ: 1.2, maxZ: 2.1, h: 1.4 },
      { minX: 3.9, maxX: 4.9, minZ: 1.3, maxZ: 2.3, h: 1.3 },
    ],
    stations: [],
    doors: [{ zone: 0, x: 0, z: 0, label: palette.backLabel, color: palette.accent }],
    focusPoint: { x: 0, y: 1.5, z: 6 },
    update() {},
    setRackFailure() {},
    resetFailure() {},
    dispose() { disposeTree(group); },
  };
}

function makeViewRoom(THREE, palette) {
  const group = new THREE.Group();
  const width = 12, length = 11, height = 3.4;
  const materials = {
    floor: new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.5, metalness: 0.3 }),
    wall: new THREE.MeshStandardMaterial({ color: palette.wall, roughness: 0.85 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0x211d1b, roughness: 0.9 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x8d949b, roughness: 0.32, metalness: 0.85 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x9fc4d8, roughness: 0.04, transparent: true, opacity: 0.1, metalness: 0 }),
    accent: new THREE.MeshBasicMaterial({ color: palette.accent, toneMapped: false }),
    sky: new THREE.MeshBasicMaterial({ map: skylineTexture(THREE, true), toneMapped: false }),
    bench: new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.7 }),
  };

  group.add(buildShell(THREE, {
    width, length, height, wallMaterial: materials.wall, floorMaterial: materials.floor,
    ceilingMaterial: materials.ceiling, front: false, back: false,
  }));

  // 통유리 전면
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 1.2, height - 0.4), materials.glass);
  glass.position.set(0, height / 2, length - 0.05);
  group.add(glass);
  for (let i = 0; i <= 6; i++) {
    addBox(group, THREE, 0.08, height, 0.1, materials.metal, -width / 2 + 0.6 + i * (width - 1.2) / 6, height / 2, length - 0.08, { cast: false });
  }
  addBox(group, THREE, width - 1.2, 0.08, 0.1, materials.metal, 0, 1.1, length - 0.08, { cast: false });
  // 난간
  for (const z of [length - 1.4, length - 1.1]) {
    addBox(group, THREE, width - 2.2, 0.05, 0.05, materials.metal, 0, 0.95, z, { cast: false });
  }
  // 도시
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(46, 20), materials.sky);
  sky.position.set(0, 7, length + 16);
  group.add(sky);
  // 벤치
  const bench = new THREE.Group();
  bench.position.set(0, 0, length - 2.6);
  addBox(bench, THREE, 3.0, 0.12, 0.6, materials.bench, 0, 0.46, 0);
  addBox(bench, THREE, 0.14, 0.44, 0.5, materials.metal, -1.3, 0.22, 0);
  addBox(bench, THREE, 0.14, 0.44, 0.5, materials.metal, 1.3, 0.22, 0);
  group.add(bench);
  // 바닥 조명
  for (const x of [-4.6, 4.6]) {
    addBox(group, THREE, 0.3, 0.05, 2.2, materials.accent, x, 0.03, 4, { cast: false });
  }

  const portal = new THREE.Group();
  portal.position.set(0, 0, 0.05);
  addBox(portal, THREE, 2.2, 0.16, 0.18, materials.metal, 0, 2.36, 0, { cast: false });
  addBox(portal, THREE, 1.9, 2.26, 0.07, materials.wall, 0, 1.14, 0);
  const sign = labelSprite(THREE, palette.backLabel, { width: 320, height: 80, color: palette.accent, edge: palette.accent });
  sign.position.set(0, 2.9, 0.14);
  portal.add(sign);
  group.add(portal);

  return {
    group,
    bounds: { minX: -5.6, maxX: 5.6, minZ: 0.7, maxZ: length - 1.7, height },
    spawn: { x: 0, z: 5.2, yaw: 0 },
    colliders: [
      { minX: -1.6, maxX: 1.6, minZ: length - 2.95, maxZ: length - 2.2, h: 0.6 },
    ],
    stations: [],
    doors: [{ zone: 0, x: 0, z: 0, label: palette.backLabel, color: palette.accent }],
    focusPoint: { x: 0, y: 1.5, z: 6 },
    update() {},
    setRackFailure() {},
    resetFailure() {},
    dispose() { disposeTree(group); },
  };
}

/* ------------------------------ 공개 API ------------------------------- */

const palettes = {
  IREN: { wall: '#3a3042', sofa: '#4a3b52', cushion: '#c9a06a', warm: '#ffd8a0', accent: '#a4e9df', door: '#39322f', warmView: false, backLabel: '관제실로' },
  SOXL: { wall: '#3b3548', sofa: '#4d465e', cushion: '#b9a6d6', warm: '#ffd8a8', accent: '#e2cffa', door: '#332e40', warmView: false, backLabel: '생산동으로' },
  TSLA: { wall: '#4a3230', sofa: '#553c3c', cushion: '#d9a084', warm: '#ffc9a0', accent: '#ffba8c', door: '#3b2b2b', warmView: true, backLabel: '충전소로' },
};

export function buildRoom(THREE, market, zone, options = {}) {
  if (zone === 1) return makeLounge(THREE, palettes[market] ?? palettes.IREN);
  if (zone === 2) return makeViewRoom(THREE, palettes[market] ?? palettes.IREN);
  if (market === 'SOXL') return makeFabRoom(THREE, options);
  if (market === 'TSLA') return makeTeslaRoom(THREE, options);
  return makeIrenRoom(THREE, options);
}
