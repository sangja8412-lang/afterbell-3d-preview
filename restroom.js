// 쉬는 공간 — 노을 지는 전망 테라스. 경치를 보며 커피를 마시고 쉬는 곳.

const HALF = Math.PI / 2;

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

function plankTexture(THREE) {
  return canvasTexture(THREE, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4a382a';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) {
      ctx.fillStyle = `rgba(255,255,255,${0.03 + Math.random() * 0.05})`;
      ctx.fillRect(0, y + 1, w, 62);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      for (let i = 0; i < 5; i += 1) {
        ctx.strokeStyle = `rgba(20,12,6,${0.06 + Math.random() * 0.1})`;
        ctx.lineWidth = 1;
        const yy = y + 8 + Math.random() * 48;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        for (let x = 0; x <= w; x += 32) ctx.lineTo(x, yy + Math.sin(x * 0.04 + i) * 2);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 30; i += 1) {
      ctx.fillStyle = `rgba(0,0,0,${0.06 + Math.random() * 0.08})`;
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 4 + 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeat: [3, 3] });
}

function skyTexture(THREE) {
  return canvasTexture(THREE, 2048, 1024, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#150f2c');
    sky.addColorStop(0.32, '#33204a');
    sky.addColorStop(0.56, '#7b3550');
    sky.addColorStop(0.72, '#d86a4e');
    sky.addColorStop(0.82, '#f8a05e');
    sky.addColorStop(0.9, '#ffcf8a');
    sky.addColorStop(1, '#ffe9b8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 별
    for (let i = 0; i < 260; i += 1) {
      const y = Math.random() * h * 0.34;
      ctx.fillStyle = `rgba(235,245,255,${0.12 + Math.random() * 0.6 * (1 - y / (h * 0.4))})`;
      ctx.fillRect(Math.random() * w, y, 1.6, 1.6);
    }
    // 구름 — 길게 늘어진 노을 구름
    for (let i = 0; i < 26; i += 1) {
      const x = Math.random() * w;
      const y = h * (0.2 + Math.random() * 0.42);
      const cw = 160 + Math.random() * 520;
      const chh = 12 + Math.random() * 26;
      const cloud = ctx.createLinearGradient(0, y - chh, 0, y + chh);
      cloud.addColorStop(0, 'rgba(255,190,150,0.16)');
      cloud.addColorStop(0.6, 'rgba(255,146,120,0.3)');
      cloud.addColorStop(1, 'rgba(190,90,110,0.06)');
      ctx.fillStyle = cloud;
      ctx.beginPath();
      ctx.ellipse(x, y, cw / 2, chh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 해 — 원통에 감기며 가로로 늘어나므로 가로로 눌러 그려 둥글게 보이게 한다.
    const sunX = w * 0.5;
    const sunY = h * 0.78;
    const squash = 0.29;
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.scale(squash, 1);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 300);
    glow.addColorStop(0, 'rgba(255,244,206,0.96)');
    glow.addColorStop(0.14, 'rgba(255,206,140,0.78)');
    glow.addColorStop(0.5, 'rgba(255,150,96,0.22)');
    glow.addColorStop(1, 'rgba(255,120,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-320, -320, 640, 640);
    ctx.fillStyle = 'rgba(255,248,224,0.98)';
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 먼 산 — 세 겹
    const layers = [
      { y: 0.83, color: 'rgba(78,46,72,0.9)', amp: 52, step: 56 },
      { y: 0.87, color: 'rgba(50,30,52,0.94)', amp: 62, step: 74 },
      { y: 0.905, color: 'rgba(26,17,32,0.97)', amp: 40, step: 96 },
    ];
    for (const layer of layers) {
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      let x = 0;
      let up = true;
      while (x < w) {
        const peak = h * layer.y - Math.random() * layer.amp * (up ? 1 : 0.5);
        ctx.lineTo(x + layer.step / 2, peak);
        ctx.lineTo(x + layer.step, h * layer.y + Math.random() * 12);
        x += layer.step;
        up = !up;
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }

    // 호수 — 수평선과 잔물결 반사
    const waterTop = h * 0.905;
    const water = ctx.createLinearGradient(0, waterTop, 0, h);
    water.addColorStop(0, 'rgba(255,178,120,0.5)');
    water.addColorStop(0.24, 'rgba(120,70,90,0.86)');
    water.addColorStop(1, 'rgba(18,14,30,1)');
    ctx.fillStyle = water;
    ctx.fillRect(0, waterTop, w, h - waterTop);
    for (let i = 0; i < 240; i += 1) {
      const y = waterTop + Math.pow(Math.random(), 1.5) * (h - waterTop);
      const spread = 40 + (y - waterTop) * 5.2;
      const x = sunX + (Math.random() - 0.5) * spread;
      const alpha = 0.06 + Math.random() * 0.28 * (1 - (y - waterTop) / (h - waterTop));
      ctx.fillStyle = `rgba(255,206,150,${alpha})`;
      ctx.fillRect(x, y, 12 + Math.random() * 60, 1.6);
    }
    // 수평선 빛
    ctx.fillStyle = 'rgba(255,236,196,0.5)';
    ctx.fillRect(0, waterTop - 1.5, w, 3);
  }, { clamp: true });
}

function glowDot(THREE) {
  return canvasTexture(THREE, 32, 32, (ctx, w, h) => {
    const glow = ctx.createRadialGradient(w / 2, h / 2, 0.5, w / 2, h / 2, w / 2);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.35, 'rgba(255,236,196,0.85)');
    glow.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }, { clamp: true });
}

function moonSprite(THREE) {
  return canvasTexture(THREE, 128, 128, (ctx, w, h) => {
    const glow = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    glow.addColorStop(0, 'rgba(255,250,232,1)');
    glow.addColorStop(0.28, 'rgba(255,240,208,0.9)');
    glow.addColorStop(0.6, 'rgba(255,220,170,0.24)');
    glow.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }, { clamp: true });
}

function addBox(THREE, parent, w, h, d, material, x, y, z, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  mesh.castShadow = options.cast ?? true;
  mesh.receiveShadow = options.receive ?? true;
  parent.add(mesh);
  return mesh;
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

function woodMaterial(THREE, color = 0x7a5436) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.06 });
}

function lounger(THREE, materials, x, z, rotation) {
  const chair = new THREE.Group();
  chair.position.set(x, 0, z);
  chair.rotation.y = rotation;
  addBox(THREE, chair, 0.86, 0.1, 2.0, materials.wood, 0, 0.46, 0);
  const back = addBox(THREE, chair, 0.8, 0.08, 0.78, materials.cushion, 0, 0.62, -0.99);
  back.rotation.x = -0.82;
  for (const sx of [-0.36, 0.36]) {
    for (const sz of [-0.82, 0.82]) addBox(THREE, chair, 0.08, 0.44, 0.08, materials.woodDark, sx, 0.22, sz);
  }
  // 쿠션
  addBox(THREE, chair, 0.78, 0.12, 1.7, materials.cushion, 0, 0.56, 0.05);
  const pillow = addBox(THREE, chair, 0.56, 0.16, 0.3, materials.pillow, 0, 0.86, -0.62);
  pillow.rotation.x = -0.7;
  return chair;
}

export function makeRestRoom(THREE, market, options = {}) {
  const group = new THREE.Group();
  const width = 18;
  const length = 15;
  const deckEnd = 13.0;

  const materials = {
    deck: new THREE.MeshStandardMaterial({ map: plankTexture(THREE), color: 0xcbb39a, roughness: 0.72, metalness: 0.08 }),
    wood: woodMaterial(THREE),
    woodDark: woodMaterial(THREE, 0x4b3322),
    metal: new THREE.MeshStandardMaterial({ color: 0x8f9aa2, roughness: 0.3, metalness: 0.9 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x252b30, roughness: 0.5, metalness: 0.7 }),
    cushion: new THREE.MeshStandardMaterial({ color: 0xd9b98f, roughness: 0.92, metalness: 0.02 }),
    pillow: new THREE.MeshStandardMaterial({ color: 0xe8d3b4, roughness: 0.95 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xcfe6ef, roughness: 0.04, metalness: 0.05, transparent: true, opacity: 0.22, envMapIntensity: 1.7 }),
    plant: new THREE.MeshStandardMaterial({ color: 0x2f6b45, roughness: 0.92 }),
    pot: new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.85 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x3c3a38, roughness: 0.95 }),
    ember: new THREE.MeshBasicMaterial({ color: 0xff9a4c, toneMapped: false }),
    warm: new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false }),
    wall: new THREE.MeshStandardMaterial({ color: 0x3a302b, roughness: 0.85 }),
    sky: new THREE.MeshBasicMaterial({ map: skyTexture(THREE), toneMapped: false, fog: false }),
  };

  // 데크 바닥
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(width, deckEnd), materials.deck);
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(0, 0, deckEnd / 2);
  deck.receiveShadow = true;
  group.add(deck);
  // 데크 가장자리 돌
  addBox(THREE, group, width, 0.22, 0.5, materials.rock, 0, 0.11, deckEnd + 0.2, { cast: false });

  // 등받이 벽 (실내와 이어지는 쪽)
  addBox(THREE, group, width, 3.2, 0.3, materials.wall, 0, 1.6, 0.05, { cast: false });
  const doorWidth = 3.0;
  // 문 — 부수는 방으로 돌아가는 입구
  const gate = new THREE.Group();
  addBox(THREE, gate, doorWidth + 0.4, 0.16, 0.2, materials.darkMetal, 0, 2.62, 0);
  addBox(THREE, gate, 0.16, 2.7, 0.2, materials.darkMetal, -(doorWidth / 2 + 0.1), 1.35, 0);
  addBox(THREE, gate, 0.16, 2.7, 0.2, materials.darkMetal, doorWidth / 2 + 0.1, 1.35, 0);
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(doorWidth - 0.2, 2.5),
    new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0.2, toneMapped: false, depthWrite: false }),
  );
  glow.position.set(0, 1.3, 0.14);
  gate.add(glow);
  group.add(gate);
  const backSign = canvasTexture(THREE, 512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(8,16,20,0.8)';
    const r = 18;
    ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(w - r, 0); ctx.quadraticCurveTo(w, 0, w, r);
    ctx.lineTo(w, h - r); ctx.quadraticCurveTo(w, h, w - r, h);
    ctx.lineTo(r, h); ctx.quadraticCurveTo(0, h, 0, h - r);
    ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(143,230,255,0.7)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#d8f4ff';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🔨 부수는 방', w / 2, h / 2 + 2);
  }, { clamp: true });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: backSign, transparent: true, toneMapped: false }));
  sign.position.set(0, 3.06, 0.22);
  group.add(sign);

  // 유리 난간
  const railZ = deckEnd - 0.35;
  for (let i = 0; i <= 8; i += 1) {
    const x = -width / 2 + 0.6 + (i * (width - 1.2)) / 8;
    addBox(THREE, group, 0.08, 1.05, 0.08, materials.metal, x, 0.52, railZ);
  }
  addBox(THREE, group, width - 1.0, 0.07, 0.1, materials.metal, 0, 1.06, railZ);
  const glassRail = new THREE.Mesh(new THREE.PlaneGeometry(width - 1.2, 0.9), materials.glass);
  glassRail.position.set(0, 0.55, railZ);
  group.add(glassRail);
  // 난간 조명
  for (const x of [-6.2, 0, 6.2]) {
    const bulb = addBox(THREE, group, 0.1, 0.05, 0.1, materials.warm, x, 1.11, railZ, { cast: false });
    bulb.material = materials.warm;
  }

  // 하늘 — 360° 파노라마(원통 안쪽 면). 어느 쪽으로 돌아봐도 노을이 이어진다.
  const sky = new THREE.Mesh(
    new THREE.CylinderGeometry(80, 80, 70, 72, 1, true),
    new THREE.MeshBasicMaterial({ map: materials.sky.map, side: THREE.BackSide, toneMapped: false, fog: false }),
  );
  sky.position.set(0, 29, 0);
  sky.rotation.y = Math.PI;
  group.add(sky);

  // 데크 위 반딧불
  const sparkleGeo = new THREE.BufferGeometry();
  const sparkleCount = 54;
  const positions = new Float32Array(sparkleCount * 3);
  for (let i = 0; i < sparkleCount; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 15;
    positions[i * 3 + 1] = 0.5 + Math.random() * 2.1;
    positions[i * 3 + 2] = 2 + Math.random() * 10;
  }
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const sparkles = new THREE.Points(sparkleGeo, new THREE.PointsMaterial({
    color: 0xffd7a0, size: 0.05, map: glowDot(THREE), transparent: true, opacity: 0.75, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
  }));
  group.add(sparkles);

  // 꼬마전구 — 데크 위 두 줄
  const bulbs = [];
  for (const [x0, x1, y, z, sag] of [[-8.4, 8.4, 3.0, 9.6, 0.5], [-8.4, 8.4, 2.7, 4.6, 0.42]]) {
    const count = 22;
    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      const x = x0 + (x1 - x0) * t;
      const yy = y - Math.sin(t * Math.PI) * sag;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd2a0, toneMapped: false }));
      bulb.position.set(x, yy, z);
      group.add(bulb);
      bulbs.push(bulb);
      if (i > 0) {
        const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.8, 4), materials.darkMetal);
        wire.position.set(x - (x1 - x0) / count / 2, yy + 0.03, z);
        wire.rotation.z = HALF;
        group.add(wire);
      }
      if (i % 4 === 0) {
        const light = new THREE.PointLight(0xffc98f, 6, 4.6, 2);
        light.position.set(x, yy - 0.1, z);
        group.add(light);
      }
    }
  }

  // 라운지 체어 3개
  const chairs = [
    lounger(THREE, materials, -4.2, 9.3, 0.16),
    lounger(THREE, materials, 0, 9.7, 0),
    lounger(THREE, materials, 4.2, 9.3, -0.16),
  ];
  for (const chair of chairs) group.add(chair);

  // 낮은 테이블 + 커피잔
  const table = new THREE.Group();
  table.position.set(0, 0, 7.6);
  addBox(THREE, table, 1.5, 0.08, 0.8, materials.wood, 0, 0.44, 0);
  for (const sx of [-0.6, 0.6]) for (const sz of [-0.28, 0.28]) addBox(THREE, table, 0.07, 0.42, 0.07, materials.woodDark, sx, 0.21, sz);
  for (const [x, z] of [[-0.36, -0.12], [0.3, 0.14]]) {
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.1, 14), materials.pillow);
    mug.position.set(x, 0.53, z);
    mug.castShadow = true;
    table.add(mug);
    const steam = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.22),
      new THREE.MeshBasicMaterial({ color: 0xfff2e0, transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false }),
    );
    steam.position.set(x, 0.72, z);
    table.add(steam);
  }
  group.add(table);

  // 화로
  const pit = new THREE.Group();
  pit.position.set(5.9, 0, 11.2);
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), materials.rock);
    stone.position.set(Math.cos(angle) * 0.62, 0.12, Math.sin(angle) * 0.62);
    stone.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    stone.castShadow = true;
    pit.add(stone);
  }
  for (let i = 0; i < 7; i += 1) {
    const ember = new THREE.Mesh(new THREE.ConeGeometry(0.07 + Math.random() * 0.05, 0.3 + Math.random() * 0.2, 6), materials.ember);
    ember.position.set((Math.random() - 0.5) * 0.3, 0.2, (Math.random() - 0.5) * 0.3);
    ember.castShadow = false;
    pit.add(ember);
  }
  const fireLight = new THREE.PointLight(0xff9d55, 22, 6, 2);
  fireLight.position.set(0, 0.7, 0);
  pit.add(fireLight);
  group.add(pit);

  // 해먹
  const hammock = new THREE.Group();
  hammock.position.set(-6.6, 0, 5.8);
  for (const z of [-1.6, 1.6]) {
    addBox(THREE, hammock, 0.14, 2.3, 0.14, materials.woodDark, 0, 1.15, z);
  }
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 3.0, 12, 1, true, 0, Math.PI), materials.cushion);
  cloth.rotation.z = HALF;
  cloth.rotation.y = HALF;
  cloth.position.set(0, 0.86, 0);
  cloth.material.side = THREE.DoubleSide;
  hammock.add(cloth);
  group.add(hammock);

  // 화분 · 랜턴 · 망원경
  for (const [x, z, s] of [[-7.9, 2.4, 1], [7.9, 2.6, 1.15], [-7.7, 11.6, 0.9], [7.6, 12.0, 1]]) {
    const plant = new THREE.Group();
    plant.position.set(x, 0, z);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.22 * s, 0.44 * s, 12), materials.pot);
    pot.position.y = 0.22 * s;
    pot.castShadow = true;
    plant.add(pot);
    for (let i = 0; i < 7; i += 1) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.12 * s, 0.8 * s, 5), materials.plant);
      leaf.position.set((Math.random() - 0.5) * 0.3, 0.7 * s + Math.random() * 0.35, (Math.random() - 0.5) * 0.3);
      leaf.rotation.set((Math.random() - 0.5) * 0.6, Math.random() * 3, (Math.random() - 0.5) * 0.6);
      leaf.castShadow = true;
      plant.add(leaf);
    }
    group.add(plant);
  }
  const telescope = new THREE.Group();
  telescope.position.set(2.9, 0, 11.9);
  for (let i = 0; i < 3; i += 1) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 8), materials.darkMetal);
    const angle = (i / 3) * Math.PI * 2;
    leg.position.set(Math.cos(angle) * 0.22, 0.5, Math.sin(angle) * 0.22);
    leg.rotation.z = Math.cos(angle) * 0.22;
    leg.rotation.x = -Math.sin(angle) * 0.22;
    telescope.add(leg);
  }
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.9, 14), materials.metal);
  tube.position.set(0, 1.14, 0);
  tube.rotation.x = -0.7;
  tube.castShadow = true;
  telescope.add(tube);
  group.add(telescope);

  // 조명 — 노을 반사광과 난간 쪽 따뜻한 빛
  const warmLight = new THREE.PointLight(0xffb877, 34, 18, 2);
  warmLight.position.set(0, 3.1, 8.4);
  group.add(warmLight);
  const horizon = new THREE.DirectionalLight(0xff9e6a, 1.1);
  horizon.position.set(4, 6, length + 8);
  group.add(horizon);

  // 나뭇잎 그림자 느낌의 어둠 — 데크 가장자리
  const edging = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 1.6),
    new THREE.MeshBasicMaterial({ color: 0x120d14, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  edging.rotation.x = -Math.PI / 2;
  edging.position.set(0, 0.011, deckEnd - 0.9);
  group.add(edging);

  return {
    kind: 'rest',
    market,
    group,
    bounds: { minX: -width / 2 + 0.7, maxX: width / 2 - 0.7, minZ: 1.2, maxZ: railZ - 0.7, height: 3.2 },
    spawn: { x: 0, z: 6.6, yaw: 0 },
    view: { yaw: 0, pitch: 0.1, distance: 5.2 },
    colliders: [
      { minX: -4.75, maxX: -3.65, minZ: 8.3, maxZ: 10.3, h: 0.9 },
      { minX: -0.55, maxX: 0.55, minZ: 8.7, maxZ: 10.7, h: 0.9 },
      { minX: 3.65, maxX: 4.75, minZ: 8.3, maxZ: 10.3, h: 0.9 },
      { minX: -0.85, maxX: 0.85, minZ: 7.1, maxZ: 8.1, h: 0.6 },
      { minX: 5.2, maxX: 6.6, minZ: 10.5, maxZ: 11.9, h: 0.5 },
      { minX: -7.6, maxX: -5.6, minZ: 4.2, maxZ: 7.4, h: 1.4 },
    ],
    doors: [{ space: 'break', x: 0, z: 0.8, label: '부수는 방', accent: '#8fe6ff' }],
    focusPoint: { x: 0, y: 2.4, z: 8 },
    atmosphere: {
      fog: [0x2a1a24, 0.012],
      hemi: [0xffc9a0, 0x2a2030, 1.0],
      ambient: [0x50405a, 0.5],
      key: 0.5,
      exposure: 1.32,
    },
    update(dt) {
      const t = performance.now() / 1000;
      for (const bulb of bulbs) {
        const pulse = 0.82 + Math.sin(t * 1.6 + bulb.position.x) * 0.18;
        bulb.material.color.setRGB(1 * pulse, 0.82 * pulse, 0.62 * pulse);
      }
      fireLight.intensity = 20 + Math.sin(t * 7.3) * 4 + Math.sin(t * 3.1) * 2;
      sparkles.material.opacity = 0.62 + Math.sin(t * 0.9) * 0.16;
    },
    dispose() { disposeTree(group); },
  };
}
