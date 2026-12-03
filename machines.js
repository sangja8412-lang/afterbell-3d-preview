// machines.js — 초대형 구조물 두 대
//   · 아이렌: AI 슈퍼컴퓨터 클러스터 「AURORA-X」 + 냉각기·변압기 (부위 20곳)
//   · SOXL : 초대형 웨이퍼 팹 라인 「EUV-9」 + OHT 이송 레일·로봇팔·가스 탱크 (부위 22곳)
// 부위마다 손상 → 기능 이상 → 탈락의 3단계를 거치고, 다 부서지면 최종 붕괴로
// 철골·배관 잔해만 남는다. staged.js 엔진을 쓴다.

import {
  createStaged, canvasTexture, grunge, box, cylinder, quad, makeDentable,
} from './staged.js?v=20261203e';

const rnd = (a, b) => a + Math.random() * (b - a);

/* ------------------------------- 재질 ------------------------------- */

function clusterMaterials(THREE) {
  const std = (color, roughness, metalness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  return {
    frame: std(0x2f3a42, 0.42, 0.86),
    frameDark: std(0x151b20, 0.55, 0.7),
    panel: std(0x415059, 0.44, 0.7),
    panelSide: std(0x38454d, 0.46, 0.72),
    blade: std(0x1d262c, 0.6, 0.5),
    bladeFace: std(0x27323a, 0.5, 0.45),
    steel: std(0x8f9aa2, 0.34, 0.92),
    rubber: std(0x12161a, 0.92, 0.05),
    copper: std(0x9a6034, 0.45, 0.85),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xa9dcea, roughness: 0.05, metalness: 0.08, transparent: true, opacity: 0.2,
      envMapIntensity: 1.9, side: THREE.DoubleSide, depthWrite: false,
    }),
    led: new THREE.MeshBasicMaterial({ color: 0x54f0cf, toneMapped: false }),
    ledWarm: new THREE.MeshBasicMaterial({ color: 0xffb35e, toneMapped: false }),
    ledRed: new THREE.MeshBasicMaterial({ color: 0xff6b57, toneMapped: false }),
    dark: std(0x0c1013, 0.9, 0.2),
    burnt: std(0x1a1512, 0.95, 0.25),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a3a, toneMapped: false }),
    hazard: new THREE.MeshStandardMaterial({
      map: canvasTexture(THREE, 128, 64, (ctx, w, h) => {
        ctx.fillStyle = '#1b1c1a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#e7bd3f';
        for (let x = -h; x < w + h; x += 30) {
          ctx.beginPath();
          ctx.moveTo(x, h); ctx.lineTo(x + 15, h); ctx.lineTo(x + 15 + h, 0); ctx.lineTo(x + h, 0);
          ctx.closePath(); ctx.fill();
        }
        grunge(ctx, w, h, 60, 0.24);
      }, { repeat: [4, 1] }),
      roughness: 0.8, metalness: 0.15,
    }),
  };
}

function fabMaterials(THREE) {
  const std = (color, roughness, metalness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  return {
    shell: std(0xd3d8dd, 0.36, 0.4),
    shellTop: std(0xc3cad0, 0.4, 0.42),
    panel: std(0xbfc6cc, 0.42, 0.35),
    frame: std(0x5d666e, 0.38, 0.86),
    frameDark: std(0x2a3138, 0.5, 0.7),
    steel: std(0x9aa4ab, 0.32, 0.92),
    dark: std(0x11161a, 0.85, 0.25),
    shaft: std(0xa8b2ba, 0.28, 0.95),
    rubber: std(0x14181b, 0.92, 0.05),
    copper: std(0xa06a3a, 0.42, 0.9),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xcdbdf4, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.26,
      envMapIntensity: 1.9, side: THREE.DoubleSide, depthWrite: false,
    }),
    wafer: new THREE.MeshPhysicalMaterial({
      color: 0x9fb6d8, roughness: 0.06, metalness: 0.85, clearcoat: 1, iridescence: 0.7,
      envMapIntensity: 1.8, side: THREE.DoubleSide,
    }),
    led: new THREE.MeshBasicMaterial({ color: 0xd9b8ff, toneMapped: false }),
    ledAmber: new THREE.MeshBasicMaterial({ color: 0xffc35c, toneMapped: false }),
    ledRed: new THREE.MeshBasicMaterial({ color: 0xff5a48, toneMapped: false }),
    ledGreen: new THREE.MeshBasicMaterial({ color: 0x62f0a0, toneMapped: false }),
    hazard: new THREE.MeshStandardMaterial({
      map: canvasTexture(THREE, 128, 64, (ctx, w, h) => {
        ctx.fillStyle = '#1b1c1a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#e7bd3f';
        for (let x = -h; x < w + h; x += 30) {
          ctx.beginPath();
          ctx.moveTo(x, h); ctx.lineTo(x + 15, h); ctx.lineTo(x + 15 + h, 0); ctx.lineTo(x + h, 0);
          ctx.closePath(); ctx.fill();
        }
        grunge(ctx, w, h, 60, 0.24);
      }, { repeat: [3, 1] }),
      roughness: 0.8, metalness: 0.15,
    }),
    burnt: std(0x1a1512, 0.95, 0.25),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a3a, toneMapped: false }),
  };
}

function labelPlane(THREE, text, { color = '#eafcff', edge = 'rgba(160,230,255,0.7)', w = 512, h = 128, font = 'bold 52px system-ui, sans-serif' } = {}) {
  const texture = canvasTexture(THREE, w, h, (ctx, cw, ch) => {
    ctx.clearRect(0, 0, cw, ch);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, cw - 8, ch - 8);
    ctx.fillStyle = 'rgba(4,12,16,0.62)';
    ctx.fillRect(6, 6, cw - 12, ch - 12);
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cw / 2, ch / 2 + 2);
  }, { clamp: true });
  return new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: false });
}

/* ====================================================================== */
/*  아이렌 — AI 슈퍼컴퓨터 클러스터                                        */
/* ====================================================================== */

export function buildCluster(THREE, options = {}) {
  const { fx, reduced = false } = options;
  const root = new THREE.Group();
  const shell = new THREE.Group();
  root.add(shell);
  const M = clusterMaterials(THREE);

  const W = 6.4;          // 본체 폭
  const D = 1.9;          // 깊이
  const H = 3.25;         // 높이
  const rowYs = [0.52, 0.94, 1.36, 1.78, 2.2, 2.62];

  /* ------------------------------ 본체 뼈대 ------------------------------ */

  const posts = [];
  for (const px of [-3.2, -1.07, 1.07, 3.2]) {
    for (const pz of [-0.92, 0.92]) {
      posts.push(box(THREE, shell, 0.14, H, 0.14, M.frame, px, H / 2, pz));
    }
  }
  const beams = [
    box(THREE, shell, W + 0.3, 0.16, 0.14, M.frame, 0, H - 0.08, -0.92),
    box(THREE, shell, W + 0.3, 0.16, 0.14, M.frame, 0, H - 0.08, 0.92),
    box(THREE, shell, W + 0.3, 0.12, 0.14, M.frame, 0, 0.1, 0.92),
    box(THREE, shell, W + 0.3, 0.12, 0.14, M.frame, 0, 0.1, -0.92),
  ];
  const plinth = box(THREE, shell, W + 0.32, 0.16, D + 0.16, M.frameDark, 0, 0.08, 0);
  const rear = box(THREE, shell, W, H - 0.2, 0.06, M.panel, 0, H / 2, -0.9, { segments: [6, 8, 1] });
  const topPlate = box(THREE, shell, W + 0.2, 0.07, D, M.panel, 0, H - 0.02, 0);
  const backVents = [];
  for (let i = 0; i < 4; i += 1) {
    backVents.push(box(THREE, shell, 1.2, 0.5, 0.03, M.frameDark, -2.3 + i * 1.55, 0.7, -0.94));
  }
  const archSign = quad(THREE, shell, 2.4, 0.34, labelPlane(THREE, 'AURORA-X  ·  AI CLUSTER', { color: '#a9f6e4', edge: 'rgba(84,240,207,0.75)', w: 640, h: 96, font: 'bold 44px system-ui, sans-serif' }), 0, H + 0.42, 0);

  /* ------------------------------ 유리문 3칸 ------------------------------ */

  const doors = [];
  for (let i = 0; i < 3; i += 1) {
    const cx = -2.13 + i * 2.13;
    const frameTop = box(THREE, shell, 2.04, 0.08, 0.1, M.frame, cx, 2.98, 0.96);
    const frameBottom = box(THREE, shell, 2.04, 0.08, 0.1, M.frame, cx, 0.32, 0.96);
    const frameL = box(THREE, shell, 0.06, 2.74, 0.1, M.frame, cx - 1.0, 1.65, 0.96);
    const frameR = box(THREE, shell, 0.06, 2.74, 0.1, M.frame, cx + 1.0, 1.65, 0.96);
    const pane = quad(THREE, shell, 1.94, 2.6, M.glass, cx, 1.66, 0.985);
    pane.renderOrder = 1;
    const handle = box(THREE, shell, 0.05, 0.28, 0.05, M.steel, cx + 0.82, 1.55, 1.02);
    doors.push({ pane, frame: [frameTop, frameBottom, frameL, frameR], handle, cx });
  }

  /* ----------------------------- 블레이드 6단 ----------------------------- */

  const trays = [];
  for (let i = 0; i < 6; i += 1) {
    const y = rowYs[i];
    const group = new THREE.Group();
    group.position.set(0, y, 0);
    const body = box(THREE, group, W - 0.5, 0.28, 1.34, M.blade, 0, 0, 0);
    const face = box(THREE, group, W - 0.54, 0.26, 0.05, M.bladeFace, 0, 0, 0.7, { segments: [10, 2, 1] });
    const leds = [];
    for (let l = 0; l < 12; l += 1) {
      leds.push(box(THREE, group, 0.045, 0.028, 0.012, l % 5 === 0 ? M.ledWarm : M.led, -2.6 + l * 0.47, 0.06, 0.732, { cast: false }));
    }
    const handleBar = box(THREE, group, 0.9, 0.03, 0.03, M.steel, 0, -0.07, 0.74, { cast: false });
    shell.add(group);
    const dent = makeDentable(face, { radius: 0.4, depth: 0.04 });
    trays.push({ group, body, face, leds, handleBar, dent, y });
  }

  /* ---------------------------- 상단 쿨링팬 3개 ---------------------------- */

  const fans = [];
  for (let i = 0; i < 3; i += 1) {
    const cx = -2.1 + i * 2.1;
    const group = new THREE.Group();
    group.position.set(cx, H + 0.12, 0);
    const housing = cylinder(THREE, group, 0.62, 0.62, 0.2, M.frameDark, 0, 0.1, 0, { segments: 22 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 24), M.steel);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.21;
    group.add(rim);
    const hub = cylinder(THREE, group, 0.1, 0.1, 0.1, M.steel, 0, 0.18, 0, { segments: 12 });
    const spinner = new THREE.Group();
    spinner.position.y = 0.13;
    const blades = [];
    for (let b = 0; b < 6; b += 1) {
      const blade = box(THREE, spinner, 0.5, 0.03, 0.17, M.panelSide, 0.3, 0, 0, { cast: false });
      blade.rotation.y = (b / 6) * Math.PI * 2;
      blade.rotation.z = 0.24;
      blades.push(blade);
    }
    group.add(spinner);
    const guard = box(THREE, group, 1.28, 0.03, 0.03, M.steel, 0, 0.26, 0, { cast: false });
    const guard2 = box(THREE, group, 0.03, 0.03, 1.28, M.steel, 0, 0.26, 0, { cast: false });
    shell.add(group);
    fans.push({ group, spinner, housing, hub, blades, guard, guard2, cx, spin: 3 + i * 0.6 });
  }

  /* ------------------------- 전력 케이블 · 냉각 파이프 ------------------------- */

  const cableStrands = [];
  for (let i = 0; i < 3; i += 1) {
    const points = [];
    for (let t = 0; t <= 8; t += 1) {
      const k = t / 8;
      points.push(new THREE.Vector3(-3.52 - i * 0.12, 3.0 - 3.0 * k + Math.sin(k * Math.PI) * 0.18, -0.5 + k * 0.9));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.055, 6, false), M.rubber);
    tube.castShadow = true;
    shell.add(tube);
    cableStrands.push(tube);
  }
  const cableClamp = box(THREE, shell, 0.34, 0.08, 0.34, M.steel, -3.5, 2.9, -0.5);

  const pipes = [];
  for (const side of [-1, 1]) {
    const group = new THREE.Group();
    const x = side * 3.56;
    const vertical = cylinder(THREE, group, 0.11, 0.11, 3.05, M.steel, x, 1.55, -0.2, { segments: 14 });
    const elbow = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.11, 8, 14, Math.PI / 2), M.steel);
    elbow.position.set(x - side * 0.0, 3.0, 0.1);
    elbow.rotation.y = side > 0 ? 0 : Math.PI;
    elbow.rotation.x = 0;
    group.add(elbow);
    const horizontal = cylinder(THREE, group, 0.11, 0.11, 0.62, M.steel, x - side * 0.02, 3.3, 0.4, { segments: 14, rotation: [Math.PI / 2, 0, 0] });
    const valve = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 14), M.ledWarm);
    valve.position.set(x, 1.7, 0.06);
    valve.rotation.y = Math.PI / 2;
    group.add(valve);
    const foot = cylinder(THREE, group, 0.16, 0.2, 0.12, M.frameDark, x, 0.06, -0.2, { segments: 12 });
    shell.add(group);
    pipes.push({ group, side, vertical, elbow, horizontal, valve, foot, x });
  }

  const radiators = [];
  for (const side of [-1, 1]) {
    const group = new THREE.Group();
    group.position.set(side * 4.12, 0, 0);
    const panel = box(THREE, group, 0.1, 2.75, 1.7, M.panelSide, 0, 1.42, 0, { segments: [1, 6, 4] });
    const fins = [];
    for (let i = 0; i < 9; i += 1) {
      fins.push(box(THREE, group, 0.16, 2.5, 0.06, M.frame, 0, 1.42, -0.72 + i * 0.18, { cast: false }));
    }
    const capTop = box(THREE, group, 0.2, 0.12, 1.8, M.steel, 0, 2.84, 0);
    const capBottom = box(THREE, group, 0.2, 0.12, 1.8, M.steel, 0, 0.08, 0);
    shell.add(group);
    const dent = makeDentable(panel, { radius: 0.5, depth: 0.05 });
    radiators.push({ group, panel, fins, capTop, capBottom, dent, side });
  }

  /* ------------------------------ 전력 변압기 ------------------------------ */

  const transformer = new THREE.Group();
  transformer.position.set(4.55, 0, 1.3);
  const tBody = box(THREE, transformer, 1.5, 1.05, 1.1, M.panelSide, 0, 0.62, 0, { segments: [3, 3, 2] });
  const tTop = box(THREE, transformer, 1.58, 0.1, 1.18, M.steel, 0, 1.19, 0);
  const tBase = box(THREE, transformer, 1.62, 0.16, 1.22, M.frameDark, 0, 0.08, 0);
  const tFins = [];
  for (let i = 0; i < 6; i += 1) {
    tFins.push(box(THREE, transformer, 0.06, 0.86, 1.0, M.frame, -0.68 + i * 0.27, 0.6, 0, { cast: false }));
  }
  const insulators = [];
  for (let i = 0; i < 3; i += 1) {
    insulators.push(cylinder(THREE, transformer, 0.07, 0.09, 0.34, M.burnt, -0.42 + i * 0.42, 1.4, 0, { segments: 10 }));
    insulators.push(cylinder(THREE, transformer, 0.1, 0.1, 0.04, M.steel, -0.42 + i * 0.42, 1.58, 0, { segments: 10 }));
  }
  const tSign = quad(THREE, transformer, 0.6, 0.24, M.hazard, 0, 0.62, 0.56);
  shell.add(transformer);
  const tDent = makeDentable(tBody, { radius: 0.55, depth: 0.05 });

  /* ------------------------------- LED 띠 ------------------------------- */

  const ledBar = box(THREE, shell, W - 0.2, 0.06, 0.05, M.led, 0, H + 0.28, 0.9, { cast: false });
  const statusLamps = [];
  for (let i = 0; i < 3; i += 1) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), [M.ledRed, M.ledWarm, M.led][i]);
    lamp.position.set(2.6 - i * 0.24, H + 0.28, 0.98);
    shell.add(lamp);
    statusLamps.push(lamp);
  }

  /* ------------------------------- 잔해 ------------------------------- */

  const remains = new THREE.Group();
  remains.visible = false;
  const bent = [];
  for (let i = 0; i < 7; i += 1) {
    const px = -3.1 + i * 1.04;
    const height = 0.9 + Math.random() * 1.6;
    const beam = box(THREE, remains, 0.16, height, 0.16, i % 3 === 0 ? M.burnt : M.frame, px + rnd(-0.1, 0.1), height / 2, rnd(-0.7, 0.7));
    beam.rotation.set(rnd(-0.34, 0.34), rnd(0, 1), rnd(-0.4, 0.4));
    bent.push(beam);
  }
  for (let i = 0; i < 5; i += 1) {
    const beam = box(THREE, remains, rnd(1.4, 2.6), 0.12, 0.14, i % 2 ? M.burnt : M.frame, rnd(-2.6, 2.6), 0.14, rnd(-1.1, 1.1));
    beam.rotation.set(rnd(-0.16, 0.16), rnd(0, Math.PI), rnd(-0.1, 0.1));
  }
  for (let i = 0; i < 4; i += 1) {
    const snake = box(THREE, remains, rnd(0.5, 1.3), 0.07, 0.07, M.rubber, rnd(-2.8, 2.8), 0.06, rnd(-1.2, 1.2));
    snake.rotation.y = rnd(0, Math.PI);
  }
  for (let i = 0; i < 9; i += 1) {
    const rubble = box(THREE, remains, rnd(0.12, 0.34), rnd(0.08, 0.24), rnd(0.12, 0.3), i % 3 === 0 ? M.burnt : M.frameDark, rnd(-3.2, 3.2), 0.1, rnd(-1.4, 1.4));
    rubble.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
  }
  // 꺼지지 않은 잔불
  const embers = [];
  for (let i = 0; i < 5; i += 1) {
    embers.push(box(THREE, remains, rnd(0.16, 0.4), 0.04, rnd(0.16, 0.4), M.ember, rnd(-2.6, 2.6), 0.05, rnd(-1.0, 1.0), { cast: false }));
  }
  root.add(remains);

  const groundScorch = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 6.4),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(THREE, 256, 256, (ctx, w, h) => {
        const glow = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
        glow.addColorStop(0, 'rgba(6,5,4,0.9)');
        glow.addColorStop(0.5, 'rgba(20,14,10,0.55)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
        grunge(ctx, w, h, 90, 0.2);
      }, { clamp: true }),
      transparent: true, depthWrite: false, toneMapped: false, opacity: 0.98,
      polygonOffset: true, polygonOffsetFactor: -2,
    }),
  );
  groundScorch.rotation.x = -Math.PI / 2;
  groundScorch.position.set(0, 0.03, 0.4);
  groundScorch.visible = false;
  root.add(groundScorch);

  const fireGlow = new THREE.PointLight(0xff7a2e, 0, 9, 2);
  fireGlow.position.set(0, 0.6, 0.2);
  root.add(fireGlow);

  /* ------------------------------- 부위 등록 ------------------------------- */

  const engine = createStaged(THREE, {
    fx, reduced, group: root, shell,
    label: 'AI 슈퍼컴퓨터 클러스터',
    kind: 'machine',
    size: { w: 9.6, d: 3.8, h: 3.9 },
    half: { x: 4.5, z: 1.55 },
    remains, groundScorch, fireGlow,
    collapseToast: '💥 AURORA-X 클러스터 최종 붕괴! 휘어진 철제 뼈대와 타버린 흔적만 남았어요 — 🔄 다시 채우기로 되살릴 수 있어요',
    onUpdate: (dt, state) => {
      const t = state.time;
      // 팬은 살아 있는 동안 돈다 — 망가질수록 느려지고 흔들린다.
      for (let i = 0; i < fans.length; i += 1) {
        const fan = fans[i];
        const part = fanParts[i];
        if (!fan.group.parent) continue;
        const rate = part.done ? 0.1 : part.stage === 2 ? 0.35 : part.stage === 1 ? 0.65 : 1;
        fan.spinner.rotation.y += dt * fan.spin * rate;
        if (part.stage >= 1 && !part.done) {
          fan.group.rotation.z = Math.sin(t * 9 + i) * 0.02 * part.stage;
          fan.spinner.position.y = 0.13 + Math.sin(t * 15 + i) * 0.004 * part.stage;
        }
      }
      // 상태 LED — 손상이 진행될수록 꺼졌다 켜진다.
      const ledPart = partById('led');
      if (ledPart) {
        if (ledPart.done) {
          ledMatOn(false);
        } else if (ledPart.stage === 0) {
          ledMatOn(true);
          ledBar.material.opacity = 1;
        } else {
          const flicker = Math.sin(t * (ledPart.stage === 1 ? 7 : 19)) > (ledPart.stage === 1 ? -0.4 : 0.35);
          ledBar.material.color.setHex(flicker ? 0x54f0cf : 0x16302c);
          for (let i = 0; i < statusLamps.length; i += 1) {
            statusLamps[i].visible = flicker ? true : i !== 1;
          }
        }
      }
      // 케이블이 끊겼으면 불티가 계속 튄다.
      const cablePart = partById('cables');
      if (cablePart && cablePart.stage >= 2 && !cablePart.done) {
        if (Math.random() < dt * 6) {
          const p = shell.localToWorld(new THREE.Vector3(-3.5, 1.6, 0.2));
          engine.burst(p, new THREE.Vector3(0, 0.6, 1), 6, [1, 0.72, 0.3], 0.7);
        }
      }
      // 잔불은 어른거린다.
      if (state.collapsed) fireGlow.intensity = 9 + Math.sin(t * 7) * 3 + Math.sin(t * 17) * 1.6;
    },
    onReset: () => {
      for (const fan of fans) {
        fan.group.rotation.set(0, 0, 0);
        fan.spinner.position.set(0, 0.13, 0);
        fan.spinner.rotation.set(0, 0, 0);
      }
      for (const door of doors) { door.pane.visible = true; door.handle.visible = true; }
      for (const tray of trays) {
        tray.group.position.z = 0;
        tray.group.rotation.set(0, 0, 0);
        tray.group.position.y = tray.y;
        for (const led of tray.leds) led.visible = true;
      }
      for (const rad of radiators) rad.group.rotation.set(0, 0, 0);
      for (const pipe of pipes) pipe.group.rotation.set(0, 0, 0);
      transformer.rotation.set(0, 0, 0);
      ledBar.material.color.setHex(0x54f0cf);
      for (const lamp of statusLamps) lamp.visible = true;
      for (const strand of cableStrands) strand.visible = true;
    },
  });

  const { addPart, centerOf } = engine;
  const partById = id => engine.parts.find(part => part.id === id);
  function ledMatOn(on) {
    ledBar.material.color.setHex(on ? 0x54f0cf : 0x16302c);
    for (const lamp of statusLamps) lamp.visible = on;
  }

  // 본체 뼈대
  const bodyPart = addPart({
    id: 'body', label: '메인 프레임', kind: 'metal', body: true,
    need: [1.6, 3.4, 5.6], gain: 0.8,
    meshes: [...posts, ...beams, plinth, rear, topPlate, ...backVents],
    dent: makeDentable(rear, { radius: 0.6, depth: 0.05 }),
    center: new THREE.Vector3(0, 1.5, -0.7),
    toast: { 1: '🔧 클러스터 뼈대가 찌그러졌어요', 2: '⚡ 프레임이 휘며 삐걱거려요', 3: '💥 메인 프레임이 크게 휘었어요' },
  });

  // 앞 유리문 3칸
  const glassParts = doors.map((door, i) => addPart({
    id: `glass${i}`,
    label: ['왼쪽 유리문', '가운데 유리문', '오른쪽 유리문'][i],
    kind: 'glass', need: [0.8, 1.8, 3.0],
    meshes: [door.pane, door.handle], pane: door.pane,
    center: new THREE.Vector3(door.cx, 1.66, 0.98),
    toast: { 1: `${['왼쪽', '가운데', '오른쪽'][i]} 유리에 금이 갔어요`, 2: `🌫️ ${['왼쪽', '가운데', '오른쪽'][i]} 유리가 새하얗게 번졌어요` },
    fx: {
      3: (ctx, part) => {
        door.pane.visible = false;
        door.handle.visible = false;
        engine.shards(ctx.world, 22, 0xd6ecff);
        engine.burst(ctx.world, ctx.localNormal, 20, [0.78, 0.94, 1], 1.3);
        part.toastDone = true;
        document.dispatchEvent(new CustomEvent('afterbell:toast', {
          detail: { message: `💥 ${part.label}${part.label.endsWith('문') ? '이' : '가'} 산산조각 났어요`, kind: 'break' },
        }));
      },
    },
  }));

  // 블레이드 트레이 6단
  const trayParts = trays.map((tray, i) => addPart({
    id: `tray${i + 1}`,
    label: `블레이드 트레이 ${i + 1}단`,
    kind: 'metal', need: [0.9, 2.0, 3.2], dent: tray.dent,
    meshes: [tray.body, tray.face, ...tray.leds, tray.handleBar],
    center: new THREE.Vector3(0, tray.y, 0.6),
    toast: { 1: `${i + 1}단 트레이가 삐져나왔어요`, 2: `⚡ ${i + 1}단 서버에서 불꽃이 튀어요`, 3: `💥 ${i + 1}단 트레이가 뽑혀 떨어졌어요` },
    fx: {
      1: () => engine.tween(0.3, p => { tray.group.position.z = 0.1 * p; }),
      2: () => engine.tween(0.4, p => {
        tray.group.position.z = 0.1 + 0.16 * p;
        tray.group.rotation.z = 0.03 * p;
        for (const led of tray.leds) led.visible = Math.random() > 0.4;
      }),
      3: (ctx) => {
        for (const led of tray.leds) led.visible = false;
        engine.detach(tray.group, { velocity: [rnd(-0.4, 0.4), 0.5, 2.0], spin: [0.8, 1.4, 1.8], radius: 0.2 });
        // 바닥에 떨어진 트레이는 세워진 채 서 있지 않게 눕혀 준다(검은 판이 서 있는 것처럼 보이지 않도록).
        engine.after(1.6, () => {
          if (!tray.group.parent) return;
          engine.tween(0.55, p => {
            tray.group.rotation.x += (0 - tray.group.rotation.x) * 0.25;
            tray.group.rotation.z += (0 - tray.group.rotation.z) * 0.25;
            tray.group.position.y += (0.16 - tray.group.position.y) * 0.25;
          });
        });
      },
    },
  }));

  // 상단 쿨링팬 3개
  const fanParts = fans.map((fan, i) => addPart({
    id: `fan${i + 1}`,
    label: `상단 쿨링팬 ${i + 1}호`,
    kind: 'metal', need: [0.9, 2.1, 3.3],
    meshes: [fan.housing, fan.hub, fan.guard, fan.guard2, ...fan.blades],
    center: new THREE.Vector3(fan.cx, H + 0.2, 0),
    toast: { 1: `${i + 1}호 팬이 덜컹거려요`, 2: `⚡ ${i + 1}호 팬 날개가 휘었어요`, 3: `💥 ${i + 1}호 팬이 뜯겨 날아갔어요` },
    fx: {
      2: () => {
        fan.blades[0].rotation.z = 0.6;
        fan.blades[3].rotation.z = -0.5;
        fan.guard.visible = false;
      },
      3: (ctx) => engine.detach(fan.group, { velocity: [rnd(-1.2, 1.2), 2.6, rnd(-0.8, 0.8)], spin: [6, 3, 5], radius: 0.3 }),
    },
  }));

  // 전력 케이블
  const cablePart = addPart({
    id: 'cables', label: '굵은 전력 케이블', kind: 'rubber', need: [0.8, 1.8, 3.0],
    meshes: [...cableStrands, cableClamp],
    center: new THREE.Vector3(-3.5, 1.6, 0),
    toast: { 1: '⚡ 전력 케이블에서 지직 소리가 나요', 2: '💡 케이블 피막이 타며 불티가 튀어요', 3: '💥 전력 케이블이 끊겨 바닥으로 떨어졌어요' },
    fx: {
      1: (ctx) => engine.burst(ctx.world, ctx.localNormal, 14, [1, 0.75, 0.3], 0.9),
      2: (ctx) => {
        cableStrands[0].visible = false;
        engine.burst(ctx.world, ctx.localNormal, 22, [1, 0.66, 0.24], 1.3);
        if (!reduced) fx?.flash(ctx.world, 0.9);
      },
      3: () => {
        for (const strand of cableStrands) engine.detach(strand, { velocity: [rnd(-1.4, -0.4), 0.4, rnd(-0.6, 0.6)], spin: [2, 1, 3], radius: 0.06 });
        engine.detach(cableClamp, { velocity: [-1.2, 1.0, 0.4], spin: [3, 2, 1], radius: 0.06 });
      },
    },
  });

  // 냉각 파이프 2개
  const pipeParts = pipes.map((pipe, i) => addPart({
    id: i === 0 ? 'pipeL' : 'pipeR',
    label: i === 0 ? '왼쪽 냉각 파이프' : '오른쪽 냉각 파이프',
    kind: 'metal', need: [0.9, 2.0, 3.1],
    meshes: [pipe.vertical, pipe.elbow, pipe.horizontal, pipe.valve, pipe.foot],
    center: new THREE.Vector3(pipe.x, 1.6, -0.2),
    toast: { 1: '🔧 냉각 파이프가 움푹 들어갔어요', 2: '💨 파이프 이음새에서 냉기가 새요', 3: '💥 냉각 파이프가 통째로 뜯겨 나갔어요' },
    fx: {
      2: () => engine.tween(0.4, p => { pipe.group.rotation.z = pipe.side * 0.05 * p; }),
      3: (ctx) => {
        engine.detach(pipe.vertical, { velocity: [pipe.side * 1.8, 0.9, 0.4], spin: [1.6, 2.2, 2.6], radius: 0.11 });
        engine.detach(pipe.horizontal, { velocity: [pipe.side * 2.2, 1.4, 1.2], spin: [2.6, 1.4, 2.0], radius: 0.1 });
        engine.detach(pipe.elbow, { velocity: [pipe.side * 1.6, 1.8, 0.8], spin: [3, 2, 1], radius: 0.1 });
      },
    },
  }));

  // 방열판 2개
  const radParts = radiators.map((rad, i) => addPart({
    id: i === 0 ? 'radL' : 'radR',
    label: i === 0 ? '왼쪽 방열판' : '오른쪽 방열판',
    kind: 'metal', need: [1.0, 2.2, 3.4], dent: rad.dent,
    meshes: [rad.panel, ...rad.fins, rad.capTop, rad.capBottom],
    center: new THREE.Vector3(rad.side * 4.12, 1.45, 0),
    toast: { 1: `${i === 0 ? '왼쪽' : '오른쪽'} 방열판이 찌그러졌어요`, 2: `🌡️ 방열판이 뜨거워지며 휘어요`, 3: `💥 ${i === 0 ? '왼쪽' : '오른쪽'} 방열판이 뜯겨 나갔어요` },
    fx: {
      2: () => engine.tween(0.5, p => { rad.group.rotation.z = -rad.side * 0.08 * p; }),
      3: () => engine.detach(rad.group, {
        velocity: [rad.side * 2.4, 1.2, rnd(-0.5, 0.5)], spin: [rad.side * 2.4, 1.6, 1.2], radius: 0.3,
      }),
    },
  }));

  // 전력 변압기
  const transformerPart = addPart({
    id: 'transformer', label: '전력 변압기', kind: 'metal', need: [1.1, 2.4, 3.8], dent: tDent,
    meshes: [tBody, tTop, tBase, ...tFins, ...insulators, tSign],
    center: new THREE.Vector3(4.55, 0.7, 1.3),
    toast: { 1: '🔧 변압기 외함이 찌그러졌어요', 2: '⚡ 변압기에서 스파크가 튀고 지직거려요', 3: '💥 변압기가 터지며 상판이 날아갔어요' },
    fx: {
      2: (ctx) => {
        quad(THREE, transformer, 0.9, 1.4, new THREE.MeshBasicMaterial({
          map: canvasTexture(THREE, 128, 128, (c, w, h) => {
            c.clearRect(0, 0, w, h);
            const g = c.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, 'rgba(12,10,8,0.9)');
            g.addColorStop(1, 'rgba(12,10,8,0.2)');
            c.fillStyle = g;
            c.fillRect(w * 0.3, 0, w * 0.4, h);
          }, { clamp: true }),
          transparent: true, depthWrite: false, toneMapped: false,
        }), 0, 0.6, 0.57);
        engine.burst(ctx.world, ctx.localNormal, 20, [1, 0.7, 0.28], 1.3);
      },
      3: (ctx) => {
        engine.detach(tTop, { velocity: [rnd(0.4, 1.6), 2.8, rnd(-0.6, 0.6)], spin: [4, 2, 3], radius: 0.14 });
        for (const insulator of insulators) engine.detach(insulator, { velocity: [rnd(-1.2, 1.2), rnd(1.4, 2.6), rnd(-0.6, 0.6)], spin: [4, 3, 2], radius: 0.05 });
        engine.burst(ctx.world, new THREE.Vector3(0, 1, 0), 30, [1, 0.6, 0.2], 1.8);
        if (!reduced) fx?.flash(ctx.world, 1.6);
      },
    },
  });

  // 상태 LED 띠
  const ledPart = addPart({
    id: 'led', label: '상태 LED 띠', kind: 'light', need: [0.6, 1.4, 2.4],
    meshes: [ledBar, ...statusLamps],
    center: new THREE.Vector3(0, H + 0.28, 0.9),
    toast: { 1: '💡 상태등이 깜빡이기 시작했어요', 2: '💡 상태등이 거의 꺼져 가요', 3: '💡 상태등이 완전히 꺼지고 유리만 남았어요' },
    fx: {
      3: (ctx) => {
        ledBar.material.color.setHex(0x1a2226);
        for (const lamp of statusLamps) lamp.visible = false;
        engine.shards(ctx.world, 10, 0xffd8a0);
      },
    },
  });

  // 손상 단계에서 한 번씩 불꽃이 튀도록 — 전자 계열
  for (const part of [cablePart, ledPart, transformerPart]) {
    const original = part.fx?.[2];
    part.fx = { ...(part.fx ?? {}) };
    part.fx[2] = (ctx, self) => {
      original?.(ctx, self);
      if (!reduced) fx?.shake(0.2);
      fx?.flash(ctx.world, 1.0);
    };
  }

  const api = engine.finish();
  api.partIds = { glassParts, trayParts, fanParts, pipeParts, radParts };
  void glassParts; void trayParts; void fanParts; void pipeParts; void radParts; void bodyPart;
  return api;
}

/* ====================================================================== */
/*  SOXL — 초대형 웨이퍼 팹 라인                                          */
/* ====================================================================== */

export function buildFabLine(THREE, options = {}) {
  const { fx, reduced = false } = options;
  const root = new THREE.Group();
  const shell = new THREE.Group();
  root.add(shell);
  const M = fabMaterials(THREE);

  const railY = 4.18;

  /* ------------------------------- 베이스 ------------------------------- */

  const plinth = box(THREE, shell, 9.8, 0.22, 2.85, M.frameDark, 0, 0.11, 0);
  const feet = [];
  for (const fx1 of [-4.6, -1.6, 1.6, 4.6]) {
    for (const fz of [-1.2, 1.2]) feet.push(box(THREE, shell, 0.3, 0.14, 0.3, M.steel, fx1, 0.07, fz));
  }
  const manifold = [];
  manifold.push(cylinder(THREE, shell, 0.13, 0.13, 9.2, M.copper, 0, 0.34, 1.32, { segments: 12, rotation: [0, 0, Math.PI / 2] }));
  manifold.push(cylinder(THREE, shell, 0.1, 0.1, 9.2, M.steel, 0, 0.34, -1.32, { segments: 12, rotation: [0, 0, Math.PI / 2] }));
  for (let i = 0; i < 5; i += 1) {
    manifold.push(cylinder(THREE, shell, 0.07, 0.07, 0.55, M.steel, -3.4 + i * 1.7, 0.55, 1.32, { segments: 10 }));
  }
  const plinthSign = quad(THREE, shell, 1.4, 0.2, M.hazard, -3.9, 0.14, 1.45, { rotation: [-Math.PI / 2, 0, 0] });

  /* ------------------------------- 본체 ------------------------------- */

  const bodyParts = [];
  // 앞면은 창이 뚫린 프레임으로 만든다 — 유리 너머로 웨이퍼 스테이지와 로봇팔이 보이도록.
  bodyParts.push(box(THREE, shell, 4.0, 0.92, 2.1, M.shell, 0, 0.46, 0, { segments: [6, 3, 3] }));
  bodyParts.push(box(THREE, shell, 4.0, 0.4, 2.1, M.shellTop, 0, 2.16, 0, { segments: [6, 2, 3] }));
  bodyParts.push(box(THREE, shell, 0.26, 1.06, 2.1, M.shell, 0, 1.45, 0));
  bodyParts.push(box(THREE, shell, 0.12, 1.06, 2.1, M.shell, -1.94, 1.45, 0));
  bodyParts.push(box(THREE, shell, 0.12, 1.06, 2.1, M.shell, 1.94, 1.45, 0));
  bodyParts.push(box(THREE, shell, 3.9, 1.06, 0.1, M.dark, 0, 1.45, -0.72));
  for (const side of [-1, 1]) {
    bodyParts.push(box(THREE, shell, 2.2, 2.95, 2.15, M.shell, side * 3.4, 1.6, 0, { segments: [4, 6, 3] }));
    bodyParts.push(box(THREE, shell, 2.26, 0.12, 2.2, M.shellTop, side * 3.4, 3.1, 0));
    bodyParts.push(box(THREE, shell, 0.06, 2.4, 1.9, M.panel, side * 4.49, 1.5, 0));
  }
  const bridge = box(THREE, shell, 2.6, 0.42, 1.5, M.shellTop, 0, 2.72, 0);
  bodyParts.push(bridge);
  const frontBand = box(THREE, shell, 9.0, 0.26, 0.08, M.frame, 0, 2.55, 1.06);
  bodyParts.push(frontBand);
  const frontLabel = quad(THREE, shell, 2.2, 0.3, labelPlane(THREE, 'EUV-9  ·  WAFER LINE', { color: '#e8d8ff', edge: 'rgba(217,184,255,0.8)', w: 640, h: 96, font: 'bold 46px system-ui, sans-serif' }), 0, 2.86, 0.78);

  // 웨이퍼 스테이지(창 너머로 보인다)
  const stage = box(THREE, shell, 2.5, 0.1, 0.95, M.dark, 0, 0.92, 0.15);
  const stageWafers = [];
  for (let i = 0; i < 3; i += 1) {
    stageWafers.push(cylinder(THREE, shell, 0.26, 0.26, 0.012, M.wafer, -0.62 + i * 0.62, 0.99, 0.15, { segments: 24 }));
  }
  bodyParts.push(stage, ...stageWafers);

  /* ------------------------------ 뷰포트 창 ------------------------------ */

  const viewports = [];
  for (let i = 0; i < 2; i += 1) {
    const cx = -1.05 + i * 2.1;
    const frameTop = box(THREE, shell, 1.95, 0.07, 0.09, M.frame, cx, 1.98, 1.08);
    const frameBottom = box(THREE, shell, 1.95, 0.07, 0.09, M.frame, cx, 0.9, 1.08);
    const frameL = box(THREE, shell, 0.07, 1.15, 0.09, M.frame, cx - 0.94, 1.44, 1.08);
    const frameR = box(THREE, shell, 0.07, 1.15, 0.09, M.frame, cx + 0.94, 1.44, 1.08);
    const pane = quad(THREE, shell, 1.84, 1.06, M.glass, cx, 1.44, 1.12);
    pane.renderOrder = 1;
    const label = quad(THREE, shell, 0.5, 0.12, labelPlane(THREE, i === 0 ? 'LOAD LOCK' : 'PROCESS', { color: '#e6d6ff', edge: 'rgba(217,184,255,0.6)', w: 320, h: 64, font: 'bold 30px system-ui, sans-serif' }), cx, 2.06, 1.13);
    viewports.push({ pane, cx, frame: [frameTop, frameBottom, frameL, frameR], label });
  }

  /* ------------------------------ 로봇팔 2개 ------------------------------ */

  const arms = [];
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? -1 : 1;
    const group = new THREE.Group();
    group.position.set(side * 1.55, 0.95, 0.2);
    const base = cylinder(THREE, group, 0.2, 0.24, 0.16, M.frame, 0, 0.08, 0, { segments: 16 });
    const shoulder = cylinder(THREE, group, 0.11, 0.11, 0.5, M.shaft, 0, 0.32, 0, { segments: 12 });
    const upper = box(THREE, group, 0.1, 0.62, 0.1, M.shaft, 0, 0.78, -side * 0.18, { rotation: [side * 0.32, 0, 0] });
    const elbow = cylinder(THREE, group, 0.08, 0.08, 0.16, M.frame, 0, 1.06, -side * 0.34, { segments: 10, rotation: [0, 0, Math.PI / 2] });
    const forearm = box(THREE, group, 0.08, 0.52, 0.08, M.shaft, side * 0.16, 1.02, -side * 0.5, { rotation: [side * 1.1, 0, side * -0.5] });
    const wrist = cylinder(THREE, group, 0.07, 0.07, 0.1, M.frame, side * 0.32, 0.86, -side * 0.62, { segments: 10 });
    const gripper = box(THREE, group, 0.26, 0.04, 0.18, M.steel, side * 0.36, 0.79, -side * 0.66);
    const cable = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 6, 12, Math.PI), M.dark);
    cable.position.set(0, 0.62, -side * 0.1);
    cable.rotation.y = Math.PI / 2;
    group.add(cable);
    shell.add(group);
    arms.push({ group, side, base, shoulder, upper, elbow, forearm, wrist, gripper, cable });
  }

  /* ---------------------------- 카세트 스테이지 ---------------------------- */

  const cassettes = [];
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? -1 : 1;
    const group = new THREE.Group();
    group.position.set(side * 3.4, 0.25, 1.35);
    const shelf = box(THREE, group, 0.9, 0.08, 0.6, M.frame, 0, 0.04, 0);
    const box1 = box(THREE, group, 0.72, 0.44, 0.52, M.panel, 0, 0.3, 0, { segments: [2, 2, 2] });
    const wafers = [];
    for (let w = 0; w < 3; w += 1) wafers.push(box(THREE, group, 0.66, 0.012, 0.44, M.wafer, 0, 0.16 + w * 0.11, 0, { cast: false }));
    const lid = box(THREE, group, 0.74, 0.05, 0.54, M.glass, 0, 0.53, 0);
    const tag = quad(THREE, group, 0.36, 0.1, labelPlane(THREE, i === 0 ? 'CST-A' : 'CST-B', { color: '#e6d6ff', edge: 'rgba(217,184,255,0.6)', w: 256, h: 64, font: 'bold 30px system-ui, sans-serif' }), 0, 0.34, 0.28);
    shell.add(group);
    cassettes.push({ group, side, shelf, box: box1, wafers, lid, tag });
  }

  /* ---------------------- 상단 광학 · 진공 돔 · 광원 ---------------------- */

  const optics = new THREE.Group();
  optics.position.set(-0.75, 2.93, 0);
  const optBody = box(THREE, optics, 1.5, 0.58, 1.15, M.shellTop, 0, 0.29, 0);
  const optRing = cylinder(THREE, optics, 0.34, 0.42, 0.24, M.steel, 0, 0.62, 0, { segments: 18 });
  const optLens = cylinder(THREE, optics, 0.3, 0.3, 0.06, new THREE.MeshPhysicalMaterial({ color: 0x8f7bd8, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.7, envMapIntensity: 2 }), 0, 0.76, 0, { segments: 20 });
  const optPipe = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 12, Math.PI * 1.2), M.copper);
  optPipe.position.set(-0.6, 0.5, 0);
  optics.add(optPipe);
  const optLed = box(THREE, optics, 0.5, 0.03, 0.03, M.led, 0, 0.32, 0.6, { cast: false });
  shell.add(optics);

  const dome = new THREE.Group();
  dome.position.set(1.15, 2.86, 0);
  const domeBase = cylinder(THREE, dome, 0.66, 0.72, 0.18, M.frame, 0, 0.09, 0, { segments: 22 });
  const domeShell = new THREE.Mesh(new THREE.SphereGeometry(0.62, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.shellTop);
  domeShell.position.y = 0.18;
  domeShell.castShadow = true;
  dome.add(domeShell);
  const domeRings = [];
  for (let i = 0; i < 2; i += 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62 - i * 0.16, 0.028, 6, 22), M.steel);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.18 + i * 0.16;
    dome.add(ring);
    domeRings.push(ring);
  }
  const domeGauge = cylinder(THREE, dome, 0.09, 0.09, 0.06, M.steel, 0.4, 0.56, 0.25, { segments: 10, rotation: [Math.PI / 2.4, 0, 0] });
  shell.add(dome);

  const source = new THREE.Group();
  source.position.set(-3.4, 3.16, 0);
  const srcBody = box(THREE, source, 1.25, 0.55, 1.05, M.shellTop, 0, 0.28, 0);
  const srcCap = box(THREE, source, 1.32, 0.08, 1.12, M.steel, 0, 0.59, 0);
  const srcCoil = [];
  for (let i = 0; i < 4; i += 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 14), M.copper);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(-0.55 + i * 0.32, 0.28, 0.56);
    source.add(ring);
    srcCoil.push(ring);
  }
  const srcLamp = box(THREE, source, 0.1, 0.05, 0.1, M.ledAmber, 0, 0.62, -0.4, { cast: false });
  shell.add(source);

  /* ----------------------------- OHT 이송 레일 ----------------------------- */

  const rails = [];
  for (let i = 0; i < 2; i += 1) {
    const z1 = i === 0 ? -1.0 : 1.0;
    const group = new THREE.Group();
    const beam = box(THREE, group, 10.2, 0.13, 0.13, M.frame, 0, railY, z1);
    const rail2 = box(THREE, group, 10.0, 0.06, 0.05, M.steel, 0, railY - 0.09, z1);
    const hangers = [];
    for (const hx of [-4.4, 4.4]) {
      hangers.push(box(THREE, group, 0.08, 0.72, 0.08, M.frameDark, hx, railY + 0.4, z1));
      hangers.push(box(THREE, group, 0.5, 0.06, 0.5, M.frameDark, hx, railY + 0.76, z1));
    }
    shell.add(group);
    rails.push({ group, beam, rail2, hangers, z: z1 });
  }

  const carriers = [];
  for (let i = 0; i < 2; i += 1) {
    const group = new THREE.Group();
    const x0 = i === 0 ? -1.7 : 1.9;
    group.position.set(x0, 0, i === 0 ? -1.0 : 1.0);
    const wire1 = box(THREE, group, 0.03, 0.42, 0.03, M.dark, -0.14, railY - 0.28, 0, { cast: false });
    const wire2 = box(THREE, group, 0.03, 0.42, 0.03, M.dark, 0.14, railY - 0.28, 0, { cast: false });
    const pod = box(THREE, group, 0.56, 0.4, 0.5, M.shellTop, 0, railY - 0.68, 0, { segments: [2, 2, 2] });
    const podTop = box(THREE, group, 0.62, 0.07, 0.56, M.frame, 0, railY - 0.46, 0);
    const podLamp = box(THREE, group, 0.07, 0.05, 0.07, M.ledGreen, 0, railY - 0.86, 0.26, { cast: false });
    const podLabel = quad(THREE, group, 0.34, 0.1, labelPlane(THREE, 'FOUP', { color: '#d8f6e4', edge: 'rgba(98,240,160,0.6)', w: 200, h: 64, font: 'bold 34px system-ui, sans-serif' }), 0, railY - 0.62, 0.26);
    shell.add(group);
    carriers.push({ group, pod, podTop, podLamp, wire1, wire2, x0, z: i === 0 ? -1.0 : 1.0, phase: i * 1.7, alive: true });
  }

  /* ------------------------------ 점검 문 ------------------------------ */

  const serviceDoors = [];
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? -1 : 1;
    const hinge = new THREE.Group();
    hinge.position.set(side * 4.5, 0, 0.86);
    const skin = box(THREE, hinge, 0.07, 2.2, 1.72, M.panel, 0, 1.5, -0.86, { segments: [1, 5, 5] });
    const handle = box(THREE, hinge, 0.05, 0.34, 0.08, M.steel, -side * 0.06, 1.4, -1.6);
    const hingePin = box(THREE, hinge, 0.1, 2.3, 0.1, M.frame, 0, 1.5, 0);
    const warn = quad(THREE, hinge, 0.5, 0.2, M.hazard, -side * 0.05, 1.9, -0.6, { rotation: [0, side * Math.PI / 2, 0] });
    shell.add(hinge);
    const dent = makeDentable(skin, { radius: 0.45, depth: 0.05 });
    serviceDoors.push({ hinge, skin, handle, hingePin, warn, side, dent, base: hinge.rotation.y });
  }

  /* ------------------------------ 화학가스 탱크 ------------------------------ */

  const tanks = [];
  const tankSpecs = [
    { x: -4.65, z: 2.05, color: 0x7fa88f, label: 'NF3' },
    { x: 4.55, z: 2.15, color: 0xa88f7f, label: 'SiH4' },
    { x: 5.55, z: 1.25, color: 0x7f8fa8, label: 'CF4' },
  ];
  for (const spec of tankSpecs) {
    const group = new THREE.Group();
    group.position.set(spec.x, 0, spec.z);
    const mat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.4, metalness: 0.72 });
    const bodyMesh = cylinder(THREE, group, 0.3, 0.3, 1.5, mat, 0, 0.85, 0, { segments: 20 });
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    top.position.y = 1.6;
    group.add(top);
    const foot = cylinder(THREE, group, 0.34, 0.36, 0.12, M.frameDark, 0, 0.06, 0, { segments: 18 });
    const valve = cylinder(THREE, group, 0.07, 0.07, 0.22, M.steel, 0, 1.78, 0, { segments: 10 });
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12), M.ledRed);
    wheel.position.set(0, 1.92, 0);
    wheel.rotation.x = Math.PI / 2;
    group.add(wheel);
    const band = quad(THREE, group, 0.34, 0.16, M.hazard, 0, 1.1, 0.303);
    const nameTag = quad(THREE, group, 0.4, 0.12, labelPlane(THREE, spec.label, { color: '#ffe9c6', edge: 'rgba(255,200,120,0.6)', w: 256, h: 64, font: 'bold 34px system-ui, sans-serif' }), 0, 0.62, 0.304);
    shell.add(group);
    const dent = makeDentable(bodyMesh, { radius: 0.34, depth: 0.05 });
    tanks.push({ group, body: bodyMesh, top, foot, valve, wheel, band, nameTag, dent, spec });
  }

  /* ------------------------------- 경고등 ------------------------------- */

  const beacon = new THREE.Group();
  beacon.position.set(3.4, 3.16, 0.6);
  const pole = cylinder(THREE, beacon, 0.035, 0.035, 0.34, M.steel, 0, 0.17, 0, { segments: 8 });
  const beaconBase = cylinder(THREE, beacon, 0.12, 0.14, 0.07, M.frameDark, 0, 0.36, 0, { segments: 12 });
  const beaconLamps = [
    cylinder(THREE, beacon, 0.1, 0.1, 0.11, M.ledGreen, 0, 0.45, 0, { segments: 12 }),
    cylinder(THREE, beacon, 0.1, 0.1, 0.11, M.ledAmber, 0, 0.58, 0, { segments: 12 }),
    cylinder(THREE, beacon, 0.1, 0.1, 0.11, M.ledRed, 0, 0.71, 0, { segments: 12 }),
  ];
  const beaconCap = cylinder(THREE, beacon, 0.1, 0.1, 0.04, M.frameDark, 0, 0.79, 0, { segments: 12 });
  shell.add(beacon);

  /* ------------------------------ 배기 덕트 ------------------------------ */

  const exhaust = new THREE.Group();
  exhaust.position.set(3.4, 0, -0.9);
  const ductVertical = cylinder(THREE, exhaust, 0.19, 0.19, 1.6, M.steel, 0, 3.7, 0, { segments: 14 });
  const ductElbow = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.19, 8, 14, Math.PI / 2), M.steel);
  ductElbow.position.set(0, 4.5, -0.34);
  ductElbow.rotation.set(0, Math.PI, Math.PI / 2);
  exhaust.add(ductElbow);
  const ductHorizontal = cylinder(THREE, exhaust, 0.19, 0.19, 2.4, M.steel, 0, 4.84, -1.5, { segments: 14, rotation: [Math.PI / 2, 0, 0] });
  const ductCollar = cylinder(THREE, exhaust, 0.24, 0.24, 0.1, M.frameDark, 0, 3.2, 0, { segments: 14 });
  const ductGrill = cylinder(THREE, exhaust, 0.2, 0.2, 0.04, M.dark, 0, 2.86, 0, { segments: 14 });
  shell.add(exhaust);

  /* ------------------------------- 잔해 ------------------------------- */

  const remains = new THREE.Group();
  remains.visible = false;
  for (const side of [-1, 1]) {
    const rail = box(THREE, remains, 9.0, 0.18, 0.18, side > 0 ? M.burnt : M.frame, 0, 0.16, side * 1.05);
    rail.rotation.y = rnd(-0.03, 0.03);
  }
  for (let i = 0; i < 6; i += 1) {
    const cross = box(THREE, remains, 0.16, 0.14, 2.2, i % 2 ? M.frame : M.burnt, -3.6 + i * 1.44, 0.16, 0);
    cross.rotation.x = rnd(-0.1, 0.1);
  }
  for (let i = 0; i < 5; i += 1) {
    const pipe = cylinder(THREE, remains, 0.12, 0.12, rnd(1.2, 3.2), M.copper, rnd(-3.6, 3.6), 0.14, rnd(-1.0, 1.0), {
      segments: 10, rotation: [Math.PI / 2, rnd(0, Math.PI), rnd(-0.2, 0.2)],
    });
    pipe.userData.debris = true;
  }
  for (let i = 0; i < 7; i += 1) {
    const beam = box(THREE, remains, rnd(0.6, 1.9), 0.12, 0.12, i % 3 === 0 ? M.burnt : M.steel, rnd(-4.2, 4.2), 0.2 + rnd(0, 0.5), rnd(-1.2, 1.2));
    beam.rotation.set(rnd(-0.5, 0.5), rnd(0, Math.PI), rnd(-0.4, 0.4));
  }
  for (let i = 0; i < 8; i += 1) {
    const rubble = box(THREE, remains, rnd(0.14, 0.4), rnd(0.08, 0.26), rnd(0.14, 0.34), i % 3 === 0 ? M.burnt : M.frameDark, rnd(-4.4, 4.4), 0.1, rnd(-1.5, 1.5));
    rubble.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
  }
  const embers = [];
  for (let i = 0; i < 6; i += 1) {
    embers.push(box(THREE, remains, rnd(0.16, 0.44), 0.04, rnd(0.16, 0.44), M.ember, rnd(-3.4, 3.4), 0.05, rnd(-1.1, 1.1), { cast: false }));
  }
  root.add(remains);

  const groundScorch = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 7),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(THREE, 256, 256, (ctx, w, h) => {
        const glow = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
        glow.addColorStop(0, 'rgba(6,5,4,0.9)');
        glow.addColorStop(0.5, 'rgba(20,14,10,0.55)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
        grunge(ctx, w, h, 90, 0.2);
      }, { clamp: true }),
      transparent: true, depthWrite: false, toneMapped: false, opacity: 0.98,
      polygonOffset: true, polygonOffsetFactor: -2,
    }),
  );
  groundScorch.rotation.x = -Math.PI / 2;
  groundScorch.position.set(0, 0.03, 0.4);
  groundScorch.visible = false;
  root.add(groundScorch);

  const fireGlow = new THREE.PointLight(0xff7a2e, 0, 10, 2);
  fireGlow.position.set(0, 0.7, 0.2);
  root.add(fireGlow);

  /* ------------------------------- 부위 등록 ------------------------------- */

  const engine = createStaged(THREE, {
    fx, reduced, group: root, shell,
    label: 'EUV 웨이퍼 팹 라인',
    kind: 'machine',
    size: { w: 10.2, d: 4.0, h: 4.9 },
    half: { x: 4.9, z: 1.5 },
    remains, groundScorch, fireGlow,
    collapseToast: '💥 EUV-9 팹 라인 최종 붕괴! 하단 베이스 프레임과 배관 잔해만 남았어요 — 🔄 다시 채우기로 되살릴 수 있어요',
    onUpdate: (dt, state) => {
      const t = state.time;
      const alive = !state.collapsed;
      // OHT 캐리어가 레일을 따라 오간다.
      for (const carrier of carriers) {
        if (!carrier.alive) continue;
        const x = Math.sin(t * 0.32 + carrier.phase) * 3.3;
        carrier.group.position.x = x;
      }
      // 광원 코일의 불빛이 맥동한다.
      const srcPart = engine.parts.find(p => p.id === 'source');
      if (srcPart) {
        const rate = srcPart.done ? 0 : srcPart.stage === 2 ? 14 : srcPart.stage === 1 ? 7 : 2.4;
        srcLamp.visible = rate > 0 && Math.sin(t * rate) > (srcPart.stage >= 2 ? 0.2 : -0.4);
      }
      // 경고등 — 정상일 때는 초록, 손상되면 빨강이 번쩍인다.
      const beaconPart = engine.parts.find(p => p.id === 'beacon');
      if (beaconPart) {
        if (beaconPart.done) {
          for (const lamp of beaconLamps) lamp.visible = false;
        } else if (beaconPart.stage >= 1) {
          beaconLamps[0].visible = false;
          beaconLamps[1].visible = Math.sin(t * 6) > 0;
          beaconLamps[2].visible = Math.sin(t * 6) > -0.2;
        } else {
          beaconLamps[0].visible = Math.sin(t * 2.2) > -0.7;
          beaconLamps[1].visible = false;
          beaconLamps[2].visible = false;
        }
      }
      // 광학 모듈이 망가지면 렌즈 불빛이 꺼진다.
      const opticsPart = engine.parts.find(p => p.id === 'optics');
      if (opticsPart) optLens.visible = !opticsPart.done;
      // 로봇팔 — 손상되면 떨리고, 탈락하면 움직이지 않는다.
      for (let i = 0; i < arms.length; i += 1) {
        const arm = arms[i];
        const part = engine.parts.find(p => p.id === (i === 0 ? 'armL' : 'armR'));
        if (!part || part.done || !alive) continue;
        const amp = part.stage === 0 ? 0.05 : part.stage === 1 ? 0.14 : 0.26;
        arm.group.rotation.y = Math.sin(t * (0.6 + part.stage * 0.8) + i) * amp;
      }
      if (state.collapsed) fireGlow.intensity = 9 + Math.sin(t * 7) * 3 + Math.sin(t * 16) * 1.6;
    },
    onReset: () => {
      for (const view of viewports) { view.pane.visible = view.pane.userData.visible !== false; view.pane.visible = true; }
      for (const arm of arms) { arm.group.rotation.set(0, 0, 0); arm.group.position.set(arm.side * 1.55, 0.95, 0.2); }
      for (const cassette of cassettes) { cassette.group.rotation.set(0, 0, 0); cassette.group.position.set(cassette.side * 3.4, 0.25, 1.35); cassette.lid.visible = true; for (const w of cassette.wafers) w.visible = true; }
      for (const door of serviceDoors) { door.hinge.rotation.y = door.base; }
      for (const tank of tanks) { tank.group.rotation.set(0, 0, 0); tank.group.position.set(tank.spec.x, 0, tank.spec.z); tank.top.visible = true; }
      for (const rail of rails) { rail.group.rotation.set(0, 0, 0); }
      for (const carrier of carriers) { carrier.alive = true; carrier.group.rotation.set(0, 0, 0); carrier.group.position.set(carrier.x0, 0, carrier.z); carrier.pod.visible = true; carrier.podTop.visible = true; carrier.podLamp.visible = true; }
      for (const lamp of beaconLamps) lamp.visible = true;
      for (const opt of [optBody, optRing, optLens, optLed]) opt.visible = true;
      source.visible = true;
      for (const ring of srcCoil) ring.visible = true;
      srcLamp.visible = true;
      for (const p of [domeBase, domeShell, domeGauge, ...domeRings]) p.visible = true;
      for (const p of [ductVertical, ductElbow, ductHorizontal, ductCollar, ductGrill]) p.visible = true;
    },
  });

  const { addPart } = engine;

  const bodyPart = addPart({
    id: 'body', label: 'EUV 본체', kind: 'metal', body: true,
    need: [2.0, 4.0, 6.4], gain: 0.8,
    meshes: bodyParts,
    dent: makeDentable(bodyParts[0], { radius: 0.8, depth: 0.06 }),
    center: new THREE.Vector3(0, 1.5, 0.4),
    toast: { 1: '🔧 EUV 본체가 움푹 들어갔어요', 2: '⚡ 본체가 삐걱이며 흔들려요', 3: '💥 본체 외장이 크게 찌그러졌어요' },
  });

  const basePart = addPart({
    id: 'base', label: '하단 베이스 프레임', kind: 'metal',
    need: [1.2, 2.6, 4.0],
    meshes: [plinth, ...feet, ...manifold, plinthSign],
    center: new THREE.Vector3(0, 0.3, 0),
    toast: { 1: '🔧 베이스 프레임이 찌그러졌어요', 2: '🛠️ 바닥 배관에서 가스가 샜어요', 3: '💥 베이스 배관이 터져 바닥으로 쏟아졌어요' },
    fx: {
      2: (ctx) => engine.burst(ctx.world, new THREE.Vector3(0, 0.4, 1), 18, [0.7, 0.85, 1], 1.1),
      3: (ctx) => {
        for (const pipe of manifold.slice(0, 2)) engine.detach(pipe, { velocity: [rnd(-1.4, 1.4), 0.6, rnd(0.4, 1.4)], spin: [2, 1, 3], radius: 0.12 });
        engine.chunks(ctx.world, 8, M.frameDark, 0.9);
      },
    },
  });

  const viewportParts = viewports.map((view, i) => addPart({
    id: `viewport${i}`,
    label: i === 0 ? '앞 뷰포트 창' : '앞 뷰포트 창 B',
    kind: 'glass', need: [0.8, 1.8, 3.0],
    meshes: [view.pane, ...view.frame],
    center: new THREE.Vector3(view.cx, 1.44, 1.12),
    toast: { 1: '뷰포트 유리에 금이 갔어요', 2: '🌫️ 뷰포트가 뿌옇게 번졌어요', 3: '💥 뷰포트 유리가 파쇄됐어요' },
    fx: {
      3: (ctx) => {
        view.pane.visible = false;
        engine.shards(ctx.world, 24, 0xdcd0ff);
        engine.burst(ctx.world, ctx.localNormal, 22, [0.82, 0.76, 1], 1.4);
      },
    },
  }));

  const armParts = arms.map((arm, i) => addPart({
    id: i === 0 ? 'armL' : 'armR',
    label: i === 0 ? '왼쪽 웨이퍼 로봇팔' : '오른쪽 웨이퍼 로봇팔',
    kind: 'metal', need: [0.9, 2.0, 3.2],
    meshes: [arm.base, arm.shoulder, arm.upper, arm.elbow, arm.forearm, arm.wrist, arm.gripper],
    center: new THREE.Vector3(arm.side * 1.55, 1.5, 0.1),
    toast: { 1: `${i === 0 ? '왼쪽' : '오른쪽'} 로봇팔이 어긋났어요`, 2: '⚙️ 로봇팔 관절이 꺾여 헛돌아요', 3: `💥 ${i === 0 ? '왼쪽' : '오른쪽'} 로봇팔이 뜯겨 떨어졌어요` },
    fx: {
      1: () => engine.tween(0.4, p => { arm.group.rotation.y = (i === 0 ? 0.22 : -0.22) * p; }),
      2: () => {
        arm.forearm.rotation.x += 0.5;
        arm.upper.rotation.z += 0.2;
        arm.gripper.visible = false;
      },
      3: () => engine.detach(arm.group, { velocity: [arm.side * 0.8, 1.2, 1.6], spin: [2.4, 3.0, 1.6], radius: 0.2 }),
    },
  }));

  const cassetteParts = cassettes.map((cassette, i) => addPart({
    id: i === 0 ? 'cassetteA' : 'cassetteB',
    label: i === 0 ? '웨이퍼 카세트 A' : '웨이퍼 카세트 B',
    kind: 'silicon', need: [0.8, 1.8, 2.9], dent: undefined,
    meshes: [cassette.shelf, cassette.box, ...cassette.wafers, cassette.lid, cassette.tag],
    center: new THREE.Vector3(cassette.side * 3.4, 0.6, 1.35),
    toast: { 1: '웨이퍼 카세트가 밀렸어요', 2: '🌫️ 카세트 안 웨이퍼가 어긋났어요', 3: '💥 카세트가 넘어져 웨이퍼가 쏟아졌어요' },
    fx: {
      1: () => engine.tween(0.3, p => { cassette.group.position.x = cassette.side * (3.4 + 0.05 * p); }),
      2: (ctx) => {
        cassette.lid.visible = false;
        engine.shards(ctx.world, 10, 0xcfe6ff);
      },
      3: (ctx) => {
        engine.detach(cassette.group, { velocity: [cassette.side * 0.9, 0.7, 1.4], spin: [2.2, 1.2, 2.6], radius: 0.2 });
        engine.shards(ctx.world, 16, 0xd6ecff);
      },
    },
  }));

  const opticsPart = addPart({
    id: 'optics', label: '상단 광학 모듈', kind: 'metal', need: [0.9, 2.0, 3.2],
    meshes: [optBody, optRing, optLens, optPipe, optLed],
    center: new THREE.Vector3(-0.75, 3.2, 0),
    toast: { 1: '상단 광학 모듈이 기울었어요', 2: '⚡ 광학 모듈에서 스파크가 튀어요', 3: '💥 광학 모듈이 뜯겨 나갔어요' },
    fx: {
      1: () => engine.tween(0.5, p => { optics.rotation.z = 0.05 * p; }),
      2: (ctx) => {
        optics.rotation.z = 0.09;
        optLens.visible = false;
        engine.burst(ctx.world, new THREE.Vector3(0, 1, 0), 18, [0.85, 0.7, 1], 1.2);
      },
      3: (ctx) => {
        engine.detach(optics, { velocity: [rnd(-1.4, -0.4), 2.2, rnd(-0.8, 0.8)], spin: [3.4, 2, 4], radius: 0.2 });
        engine.shards(ctx.world, 12, 0xd8c8ff);
      },
    },
  });

  const domePart = addPart({
    id: 'dome', label: '진공 돔', kind: 'metal', need: [0.9, 2.0, 3.1],
    meshes: [domeBase, domeShell, domeGauge, ...domeRings],
    center: new THREE.Vector3(1.15, 3.3, 0),
    toast: { 1: '진공 돔에 금이 갔어요', 2: '💨 진공 돔 압력이 떨어져요', 3: '💥 진공 돔이 깨져 떨어져 나갔어요' },
    fx: {
      2: (ctx) => {
        domeRings[0].visible = false;
        engine.burst(ctx.world, new THREE.Vector3(0, 1, 0), 16, [0.8, 0.9, 1], 1.2);
      },
      3: (ctx) => {
        domeShell.visible = false;
        engine.detach(domeBase, { velocity: [rnd(0.4, 1.2), 1.2, rnd(-0.6, 0.6)], spin: [2, 1.6, 2.4], radius: 0.16 });
        engine.shards(ctx.world, 18, 0xe0e8ff);
      },
    },
  });

  const sourcePart = addPart({
    id: 'source', label: '레이저 광원 모듈', kind: 'metal', need: [0.9, 2.1, 3.3],
    meshes: [srcBody, srcCap, srcLamp, ...srcCoil],
    center: new THREE.Vector3(-3.4, 3.4, 0),
    toast: { 1: '레이저 광원이 덜컹거려요', 2: '⚡ 광원 코일에서 불꽃이 튀어요', 3: '💥 레이저 광원이 뜯겨 날아갔어요' },
    fx: {
      1: () => engine.tween(0.4, p => { source.rotation.x = 0.06 * p; }),
      2: (ctx) => {
        for (const ring of srcCoil) ring.visible = false;
        engine.burst(ctx.world, new THREE.Vector3(0, 0.6, 1), 20, [1, 0.7, 0.3], 1.3);
        if (!reduced) fx?.flash(ctx.world, 1.1);
      },
      3: () => engine.detach(source, { velocity: [rnd(-2.2, -1.2), 1.8, rnd(-0.6, 0.6)], spin: [3, 2, 3.4], radius: 0.2 }),
    },
  });

  const railParts = rails.map((rail, i) => addPart({
    id: i === 0 ? 'railL' : 'railR',
    label: i === 0 ? 'OHT 이송 레일 A' : 'OHT 이송 레일 B',
    kind: 'metal', need: [1.0, 2.2, 3.4],
    meshes: [rail.beam, rail.rail2, ...rail.hangers],
    center: new THREE.Vector3(0, railY, rail.z),
    toast: { 1: '천장 OHT 레일이 휘었어요', 2: '⚡ OHT 레일 지지대가 흔들려요', 3: '💥 OHT 레일이 처져 내려왔어요' },
    fx: {
      1: () => engine.tween(0.5, p => { rail.group.rotation.z = 0.012 * p; }),
      2: () => engine.tween(0.6, p => { rail.group.rotation.z = 0.045 * p; rail.group.position.y = -0.12 * p; }),
      3: (ctx) => {
        engine.detach(rail.beam, { velocity: [0, -1.2, rail.z > 0 ? 0.4 : -0.4], spin: [0.8, 0.4, 1.6], radius: 0.1 });
        engine.detach(rail.rail2, { velocity: [0, -1.4, rail.z > 0 ? 0.6 : -0.6], spin: [1.4, 0.6, 2.2], radius: 0.06 });
        for (const hanger of rail.hangers) engine.detach(hanger, { velocity: [rnd(-0.6, 0.6), -0.8, rnd(-0.6, 0.6)], spin: [2, 1, 2], radius: 0.06 });
      },
    },
  }));

  const carrierParts = carriers.map((carrier, i) => addPart({
    id: i === 0 ? 'carrierA' : 'carrierB',
    label: i === 0 ? 'OHT 캐리어 A' : 'OHT 캐리어 B',
    kind: 'metal', need: [0.8, 1.7, 2.8],
    meshes: [carrier.pod, carrier.podTop, carrier.podLamp, carrier.wire1, carrier.wire2],
    center: new THREE.Vector3(carrier.x0, railY - 0.6, carrier.z),
    toast: { 1: 'OHT 캐리어가 흔들려요', 2: '⚡ 캐리어 고정이 풀렸어요', 3: '💥 OHT 캐리어가 떨어져 박살났어요' },
    fx: {
      1: () => engine.tween(0.4, p => { carrier.group.rotation.z = 0.05 * p; }),
      2: (ctx) => {
        carrier.podLamp.visible = false;
        engine.burst(ctx.world, new THREE.Vector3(0, 1, 0), 12, [1, 0.9, 0.6], 1);
      },
      3: (ctx) => {
        carrier.alive = false;
        engine.detach(carrier.pod, { velocity: [rnd(-1.2, 1.2), 0.4, rnd(-1.0, 1.0)], spin: [4, 2, 5], radius: 0.2 });
        engine.detach(carrier.podTop, { velocity: [rnd(-0.8, 0.8), 1.0, rnd(-0.6, 0.6)], spin: [3, 3, 2], radius: 0.1 });
        engine.detach(carrier.wire1, { velocity: [0, 0.6, 0], spin: [2, 1, 1], radius: 0.04 });
        engine.detach(carrier.wire2, { velocity: [0, 0.6, 0], spin: [1, 2, 1], radius: 0.04 });
        engine.chunks(ctx.world, 6, M.frameDark, 0.8);
      },
    },
  }));

  const doorParts = serviceDoors.map((door, i) => addPart({
    id: i === 0 ? 'doorL' : 'doorR',
    label: i === 0 ? '왼쪽 점검 문' : '오른쪽 점검 문',
    kind: 'metal', need: [0.8, 1.9, 3.0], dent: door.dent,
    meshes: [door.skin, door.handle, door.hingePin, door.warn],
    center: new THREE.Vector3(door.side * 4.5, 1.5, 0),
    toast: { 1: `${i === 0 ? '왼쪽' : '오른쪽'} 점검 문이 찌그러졌어요`, 2: `${i === 0 ? '왼쪽' : '오른쪽'} 점검 문이 벌어졌어요`, 3: `💥 ${i === 0 ? '왼쪽' : '오른쪽'} 점검 문이 탈락했어요` },
    fx: {
      2: () => engine.tween(0.5, p => { door.hinge.rotation.y = door.base + door.side * 0.5 * p; }),
      3: (ctx) => {
        door.hinge.rotation.y = door.base + door.side * 1.0;
        engine.detach(door.skin, { velocity: [door.side * 1.8, 1.2, rnd(0.4, 1.2)], spin: [2.2, 3.2, 1.8], radius: 0.16 });
        engine.detach(door.handle, { velocity: [door.side * 1.4, 1.6, 0.8], spin: [3, 2, 3], radius: 0.04 });
      },
    },
  }));

  const tankParts = tanks.map((tank, i) => addPart({
    id: `tank${i + 1}`,
    label: `화학가스 탱크 ${tank.spec.label}`,
    kind: 'metal', need: [0.8, 1.8, 2.9], dent: tank.dent,
    meshes: [tank.body, tank.top, tank.foot, tank.valve, tank.wheel, tank.band, tank.nameTag],
    center: new THREE.Vector3(tank.spec.x, 0.9, tank.spec.z),
    toast: { 1: `${tank.spec.label} 탱크가 찌그러졌어요`, 2: `💨 ${tank.spec.label} 탱크에서 가스가 새요`, 3: `💥 ${tank.spec.label} 탱크가 넘어져 터졌어요` },
    fx: {
      2: (ctx) => engine.burst(ctx.world, new THREE.Vector3(0, 1, 0.4), 16, [0.75, 1, 0.8], 1.1),
      3: (ctx) => {
        tank.top.visible = false;
        engine.detach(tank.valve, { velocity: [rnd(-1.4, 1.4), 2.0, rnd(-0.8, 0.8)], spin: [4, 3, 2], radius: 0.05 });
        engine.tween(0.6, p => {
          tank.group.rotation.z = -Math.sign(tank.spec.x) * 1.15 * p;
          tank.group.position.y = -0.02 * p;
        });
        engine.burst(ctx.world, new THREE.Vector3(0, 1, 0), 26, [0.8, 1, 0.86], 1.5);
      },
    },
  }));

  const beaconPart = addPart({
    id: 'beacon', label: '경고등', kind: 'light', need: [0.6, 1.4, 2.4],
    meshes: [pole, beaconBase, ...beaconLamps, beaconCap],
    center: new THREE.Vector3(3.4, 3.6, 0.6),
    toast: { 1: '💡 경고등이 깜빡여요', 2: '💡 경고등이 미친 듯이 번쩍여요', 3: '💡 경고등이 터져 꺼졌어요' },
    fx: {
      3: (ctx) => {
        for (const lamp of beaconLamps) lamp.visible = false;
        beaconCap.visible = false;
        engine.shards(ctx.world, 12, 0xffc0a0);
      },
    },
  });

  const exhaustPart = addPart({
    id: 'exhaust', label: '배기 덕트', kind: 'metal', need: [0.8, 1.9, 3.0],
    meshes: [ductVertical, ductElbow, ductHorizontal, ductCollar, ductGrill],
    center: new THREE.Vector3(3.4, 4.2, -1.0),
    toast: { 1: '배기 덕트가 움푹 들어갔어요', 2: '💨 덕트 이음새에서 연기가 새요', 3: '💥 배기 덕트가 뜯겨 내려왔어요' },
    fx: {
      2: (ctx) => engine.burst(ctx.world, new THREE.Vector3(0, 1, 0), 16, [0.9, 0.9, 0.9], 1.1),
      3: () => {
        engine.detach(ductHorizontal, { velocity: [0.4, -1.0, rnd(-1.4, -0.6)], spin: [2.4, 1.2, 2.8], radius: 0.19 });
        engine.detach(ductElbow, { velocity: [0.2, -0.6, -0.8], spin: [2, 1.6, 2], radius: 0.19 });
        ductVertical.visible = false;
        engine.chunks(new THREE.Vector3(3.4, 3.0, -1.0), 5, M.frameDark, 0.8);
      },
    },
  });

  const api = engine.finish();
  api.partIds = { viewportParts, armParts, cassetteParts, railParts, carrierParts, doorParts, tankParts, opticsPart, domePart, sourcePart, beaconPart, exhaustPart, basePart };
  void viewportParts; void armParts; void cassetteParts; void railParts; void carrierParts; void doorParts;
  void tankParts; void opticsPart; void domePart; void sourcePart; void beaconPart; void exhaustPart;
  void bodyPart; void basePart; void stage; void stageWafers; void frontBand; void frontLabel;
  return api;
}
