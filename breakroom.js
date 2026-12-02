// 부수는 방 — 테마별로 넓은 실내에 부술 만한 가구·장비를 가득 채운다.
// 방 자체(벽·바닥·조명·문)만 만들고, 부서지는 물건은 smash.js의 createBreakables가 얹는다.

import { createBreakables, BREAK_THEMES } from './smash.js?v=20261202g';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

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

function noise(ctx, w, h, count, alpha, light = 0) {
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = light ? `rgba(255,255,255,${alpha * Math.random()})` : `rgba(0,0,0,${alpha * Math.random()})`;
    ctx.beginPath();
    ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 2.4 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function floorTexture(THREE, tint) {
  return canvasTexture(THREE, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    const panel = 128;
    for (let y = 0; y < h; y += panel) {
      for (let x = 0; x < w; x += panel) {
        ctx.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.045})`;
        ctx.fillRect(x + 1, y + 1, panel - 2, panel - 2);
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += panel) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    for (let i = 0; i < 28; i += 1) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 16 + Math.random() * 70;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, 'rgba(150,180,190,0.05)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    noise(ctx, w, h, 2400, 0.14);
    noise(ctx, w, h, 900, 0.04, 1);
  }, { repeat: [6, 8] });
}

function wallTexture(THREE, base) {
  return canvasTexture(THREE, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = 'rgba(255,255,255,0.028)';
      ctx.fillRect(x + 2, 0, 60, h);
      ctx.strokeStyle = 'rgba(0,0,0,0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += 170) {
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y + 2); ctx.lineTo(w, y + 2); ctx.stroke();
    }
    noise(ctx, w, h, 1200, 0.1);
  }, { repeat: [4, 1] });
}

function skylineTexture(THREE, accent) {
  return canvasTexture(THREE, 1024, 512, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#050a12');
    sky.addColorStop(0.52, '#0b2130');
    sky.addColorStop(1, '#12303a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i += 1) {
      ctx.fillStyle = `rgba(200,240,255,${0.1 + Math.random() * 0.5})`;
      ctx.fillRect(Math.random() * w, Math.random() * h * 0.45, 1.4, 1.4);
    }
    for (let layer = 0; layer < 3; layer += 1) {
      ctx.fillStyle = `rgba(${6 + layer * 4},${14 + layer * 6},${20 + layer * 8},1)`;
      let x = 0;
      while (x < w) {
        const bw = 26 + Math.random() * 70;
        const bh = 60 + Math.random() * 190 * (1 - layer * 0.2);
        ctx.fillRect(x, h - bh - 40 - layer * 18, bw, bh);
        if (layer === 2) {
          for (let wy = h - bh - 30 - layer * 18; wy < h - 44; wy += 10) {
            for (let wx = x + 5; wx < x + bw - 5; wx += 9) {
              if (Math.random() > 0.68) {
                ctx.fillStyle = Math.random() > 0.7 ? `${accent}cc` : 'rgba(255,215,150,0.5)';
                ctx.fillRect(wx, wy, 2.4, 2.4);
                ctx.fillStyle = `rgba(6,18,24,1)`;
              }
            }
          }
        }
        x += bw + 6 + Math.random() * 12;
      }
    }
    ctx.fillStyle = 'rgba(4,10,14,0.9)';
    ctx.fillRect(0, h - 44, w, 44);
  }, { clamp: true });
}

function labelSprite(THREE, text, { color = '#e8fbff', edge = 'rgba(126,240,210,0.75)', width = 300, height = 76 } = {}) {
  const texture = canvasTexture(THREE, width, height, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(8,16,20,0.88)';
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
  sprite.scale.set((width / height) * 0.46, 0.46, 1);
  return sprite;
}

function wallSign(THREE, text, { color = '#e8fbff', edge = 'rgba(126,240,210,0.7)', w = 4.4, h = 0.86 } = {}) {
  const texture = canvasTexture(THREE, 640, 128, (ctx, cw, ch) => {
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = 'rgba(8,16,20,0.72)';
    const r = 18;
    ctx.beginPath();
    ctx.moveTo(r, 0); ctx.lineTo(cw - r, 0); ctx.quadraticCurveTo(cw, 0, cw, r);
    ctx.lineTo(cw, ch - r); ctx.quadraticCurveTo(cw, ch, cw - r, ch);
    ctx.lineTo(r, ch); ctx.quadraticCurveTo(0, ch, 0, ch - r);
    ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cw / 2, ch / 2 + 2);
  }, { clamp: true });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: false }),
  );
  mesh.renderOrder = 2;
  return mesh;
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

const THEME_STYLE = {
  IREN: {
    floor: '#20272c',
    wall: '#26333c',
    wallTop: '#1b252c',
    accent: 0x7ef0d2,
    accentCss: '#7ef0d2',
    beam: 0x1d272d,
    banner: 'IREN · 서버실',
    sub: 'SERVER HALL',
    hazard: true,
  },
  SOXL: {
    floor: '#242430',
    wall: '#2b2a3a',
    wallTop: '#1f1e2b',
    accent: 0xd9b8ff,
    accentCss: '#d9b8ff',
    beam: 0x211f2c,
    banner: 'SOXL · 반도체 팹',
    sub: 'FAB LINE',
    hazard: true,
  },
  TSLA: {
    floor: '#262423',
    wall: '#332b28',
    wallTop: '#241d1b',
    accent: 0xffba8c,
    accentCss: '#ffba8c',
    beam: 0x281f1c,
    banner: 'TESLA · 차고 쇼룸',
    sub: 'GARAGE & SHOWROOM',
    hazard: true,
  },
};

export function makeBreakRoom(THREE, market, options = {}) {
  const theme = BREAK_THEMES[market] ?? BREAK_THEMES.IREN;
  const style = THEME_STYLE[market] ?? THEME_STYLE.IREN;
  const group = new THREE.Group();
  const width = 24;
  const length = 33;
  const height = 5.2;
  const half = width / 2;

  const floorMap = floorTexture(THREE, style.floor);
  const wallMap = wallTexture(THREE, style.wall);
  const materials = {
    floor: new THREE.MeshStandardMaterial({ map: floorMap, color: 0xc6d4da, roughness: 0.32, metalness: 0.4, envMapIntensity: 1.3 }),
    wall: new THREE.MeshStandardMaterial({ map: wallMap, color: 0xbccad2, roughness: 0.82, metalness: 0.16 }),
    ceiling: new THREE.MeshStandardMaterial({ color: style.wallTop, roughness: 0.9, metalness: 0.2 }),
    beam: new THREE.MeshStandardMaterial({ color: style.beam, roughness: 0.8, metalness: 0.45 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x7d8b92, roughness: 0.32, metalness: 0.9 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1b2227, roughness: 0.7, metalness: 0.4 }),
    strip: new THREE.MeshBasicMaterial({ color: 0xdaf7ff, toneMapped: false }),
    accent: new THREE.MeshBasicMaterial({ color: style.accent, toneMapped: false }),
    hazard: new THREE.MeshStandardMaterial({
      map: canvasTexture(THREE, 128, 64, (ctx, w, h) => {
        ctx.fillStyle = '#1b1c1a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#e7bd3f';
        for (let x = -h; x < w + h; x += 34) {
          ctx.beginPath();
          ctx.moveTo(x, h); ctx.lineTo(x + 17, h); ctx.lineTo(x + 17 + h, 0); ctx.lineTo(x + h, 0);
          ctx.closePath();
          ctx.fill();
        }
        noise(ctx, w, h, 90, 0.2);
      }, { repeat: [10, 1] }),
      roughness: 0.8, metalness: 0.15,
    }),
    skyline: new THREE.MeshBasicMaterial({ map: skylineTexture(THREE, style.accentCss), toneMapped: false }),
  };

  // 바닥
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, length), materials.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, length / 2);
  floor.receiveShadow = true;
  group.add(floor);

  // 천장
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(width, length), materials.ceiling);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, height, length / 2);
  group.add(ceiling);

  // 옆벽·뒷벽
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(length, height), materials.wall);
    wall.position.set(side * half, height / 2, length / 2);
    wall.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    wall.receiveShadow = true;
    group.add(wall);
  }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(width, height), materials.wall);
  back.position.set(0, height / 2, length);
  back.rotation.y = Math.PI;
  back.receiveShadow = true;
  group.add(back);

  // 앞벽 — 가운데에 쉬는 공간으로 나가는 문
  const doorWidth = 3.2;
  const doorHeight = 2.8;
  for (const side of [-1, 1]) {
    const panelWidth = half - doorWidth / 2;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(panelWidth, height), materials.wall);
    panel.position.set(side * (doorWidth / 2 + panelWidth / 2), height / 2, 0.02);
    panel.receiveShadow = true;
    group.add(panel);
  }
  addBox(THREE, group, doorWidth, height - doorHeight, 0.16, materials.wall, 0, doorHeight + (height - doorHeight) / 2, 0.02, { cast: false });
  // 문틀
  for (const side of [-1, 1]) addBox(THREE, group, 0.16, doorHeight, 0.3, materials.metal, side * (doorWidth / 2 + 0.06), doorHeight / 2, 0.14);
  addBox(THREE, group, doorWidth + 0.3, 0.16, 0.3, materials.metal, 0, doorHeight + 0.06, 0.14);
  // 문 너머 빛 — 복도가 이어지는 것처럼 보이게
  const gateGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(doorWidth - 0.2, doorHeight - 0.05),
    new THREE.MeshBasicMaterial({ color: 0xffb877, transparent: true, opacity: 0.5, toneMapped: false, depthWrite: false }),
  );
  gateGlow.position.set(0, doorHeight / 2, 0.05);
  group.add(gateGlow);
  // 문 밖 복도 — 바닥·천장·벽과 따뜻한 조명
  const corridor = new THREE.Mesh(new THREE.PlaneGeometry(doorWidth + 1.4, 4.2), materials.wall);
  corridor.rotation.x = -Math.PI / 2;
  corridor.position.set(0, 0.01, -2.0);
  corridor.receiveShadow = true;
  group.add(corridor);
  const corridorBack = new THREE.Mesh(new THREE.PlaneGeometry(doorWidth + 1.6, doorHeight + 0.6), materials.wall);
  corridorBack.position.set(0, (doorHeight + 0.6) / 2, -4.0);
  group.add(corridorBack);
  const corridorLight = new THREE.PointLight(0xffc48a, 26, 7, 2);
  corridorLight.position.set(0, 2.3, -1.9);
  group.add(corridorLight);
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(4.2, doorHeight + 0.4), materials.wall);
    sideWall.position.set(side * (doorWidth / 2 + 0.7), (doorHeight + 0.4) / 2, -2.0);
    sideWall.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(sideWall);
  }
  const gateSign = labelSprite(THREE, '🌅 쉬는 공간', { color: '#ffe2c4', edge: 'rgba(255,190,140,0.8)' });
  gateSign.position.set(0, doorHeight + 0.5, 0.2);
  group.add(gateSign);

  // 바닥 위험 표시 · 통로 라인
  addBox(THREE, group, width - 2.4, 0.012, 1.1, materials.hazard, 0, 0.012, 2.0, { cast: false, receive: false });
  for (const x of [-6.2, 6.2]) {
    addBox(THREE, group, 0.08, 0.012, length - 5.5, materials.accent, x, 0.012, length / 2 + 0.8, { cast: false, receive: false });
  }
  addBox(THREE, group, width - 4.2, 0.01, 0.07, materials.accent, 0, 0.014, 17.4, { cast: false, receive: false });

  // 천장 트러스 · 조명
  for (let z = 2.6; z < length; z += 3.1) {
    addBox(THREE, group, width, 0.14, 0.18, materials.beam, 0, height - 0.12, z, { cast: false });
    addBox(THREE, group, 0.18, 0.3, 0.18, materials.beam, -half + 0.6, height - 0.3, z, { cast: false });
    addBox(THREE, group, 0.18, 0.3, 0.18, materials.beam, half - 0.6, height - 0.3, z, { cast: false });
  }
  const lightRows = [-9.4, -4.7, 0, 4.7, 9.4];
  const lights = [];
  for (const x of lightRows) {
    addBox(THREE, group, 0.34, 0.08, length - 6, materials.beam, x, height - 0.36, length / 2 + 1, { cast: false });
    addBox(THREE, group, 0.26, 0.035, length - 6.4, materials.strip, x, height - 0.42, length / 2 + 1, { cast: false });
  }
  for (let z = 3.2; z < length - 1; z += 4.2) {
    const light = new THREE.PointLight(0xd6efff, 42, 17, 2);
    light.position.set(0, height - 0.7, z);
    group.add(light);
    lights.push(light);
  }
  const warm = new THREE.PointLight(0xffcf9e, 18, doorWidth + 4, 2);
  warm.position.set(0, 2.4, 1.4);
  group.add(warm);

  // 벽면 파이프 · 케이블 트레이
  for (const side of [-1, 1]) {
    for (const y of [3.5, 3.9]) {
      addBox(THREE, group, 0.14, 0.14, length - 2.4, materials.metal, side * (half - 0.16), y, length / 2, { cast: false, receive: false });
    }
    for (let z = 2.4; z < length - 1; z += 2.6) {
      addBox(THREE, group, 0.06, 0.5, 0.06, materials.dark, side * (half - 0.22), 3.7, z, { cast: false });
    }
  }

  // 뒷벽 대형 창 — 도시 야경
  const window = new THREE.Mesh(new THREE.PlaneGeometry(width - 4.6, 2.6), materials.skyline);
  window.position.set(0, 2.5, length - 0.06);
  window.rotation.y = Math.PI;
  group.add(window);
  for (const x of [-6.4, -2.2, 2.2, 6.4]) addBox(THREE, group, 0.1, 2.6, 0.08, materials.metal, x, 2.5, length - 0.1, { cast: false });

  // 벽면 사인 — 테마 이름과 부술 수 있는 물건 안내
  for (const side of [-1, 1]) {
    const sign = wallSign(THREE, style.banner, { color: style.accentCss, edge: style.accentCss, w: 4.2, h: 0.82 });
    sign.position.set(side * (half - 0.06), 3.1, 9.4);
    sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(sign);
    const subSign = wallSign(THREE, style.sub, { color: '#c8d8dc', edge: 'rgba(255,255,255,0.26)', w: 3.2, h: 0.62 });
    subSign.position.set(side * (half - 0.06), 2.3, 9.4);
    subSign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(subSign);
  }
  const subSign = wallSign(THREE, theme.props, { color: '#d8e8ec', edge: 'rgba(255,255,255,0.3)', w: 5.6, h: 0.5 });
  subSign.position.set(0, 4.34, length - 0.12);
  subSign.rotation.y = Math.PI;
  group.add(subSign);

  // 코너 기둥
  for (const sx of [-1, 1]) {
    for (const sz of [0.7, length - 0.7]) {
      addBox(THREE, group, 0.5, height, 0.5, materials.wall, sx * (half - 0.25), height / 2, sz, { cast: false });
    }
  }

  const breakables = createBreakables(THREE, market, options);
  group.add(breakables.group);

  const bounds = { minX: -half + 0.5, maxX: half - 0.5, minZ: 1.5, maxZ: length - 1.2, height };

  return {
    kind: 'break',
    market,
    theme,
    group,
    bounds,
    spawn: { x: 0, z: 26.4, yaw: Math.PI },
    view: { yaw: Math.PI, pitch: 0.3, distance: 5.8 },
    colliders: breakables.colliders,
    doors: [{ space: 'rest', x: 0, z: 0.9, label: '쉬는 공간', accent: style.accentCss }],
    breakables,
    focusPoint: { x: 0, y: 2.2, z: length / 2 },
    atmosphere: {
      fog: [0x0d1a20, 0.0075],
      hemi: [0xd8eefb, 0x33302a, 1.85],
      ambient: [0x44575f, 0.85],
      key: 1.55,
      exposure: 1.3,
    },
    update(dt) {
      breakables.update(dt);
      const flicker = 0.94 + Math.sin(performance.now() / 900) * 0.03;
      for (const light of lights) light.intensity = 42 * flicker;
    },
    setRackFailure() {},
    resetFailure() {},
    dispose() {
      breakables.dispose();
      disposeTree(group);
    },
  };
}

export { BREAK_THEMES };
