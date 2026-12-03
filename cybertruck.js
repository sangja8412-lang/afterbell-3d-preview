// cybertruck.js — 테슬라 차고의 사이버트럭 한 대
// 각진 스테인리스 스틸 차체, 앞 라이트바, 방탄유리(전면·측면·루프), 프렁크,
// 적재함 토너 커버, 각진 도어, 오프로드 타이어 4개가 부위별로 3단계씩 망가지고
// 최종 붕괴하면 바퀴가 튕겨 나가며 각진 루프가 으스러져 바닥 섀시만 남는다.

import {
  createStaged, canvasTexture, box, cylinder, quad, makeDentable,
} from './staged.js?v=20261203c';

const rnd = (a, b) => a + Math.random() * (b - a);

function truckMaterials(THREE) {
  const std = (color, roughness, metalness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  return {
    steel: new THREE.MeshStandardMaterial({
      color: 0xc4c8c6, roughness: 0.28, metalness: 0.92, envMapIntensity: 1.5, flatShading: true,
    }),
    steelDark: std(0x6c7378, 0.34, 0.9),
    trim: std(0x14171b, 0.74, 0.3),
    chrome: std(0xc8d2d8, 0.22, 1),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x5d7f93, roughness: 0.05, metalness: 0.42, transparent: true, opacity: 0.6,
      envMapIntensity: 2.6, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1,
    }),
    tire: std(0x121417, 0.94, 0.04),
    rim: std(0x9aa4ab, 0.34, 0.92),
    rimFace: std(0x2a2f34, 0.45, 0.6),
    lens: new THREE.MeshBasicMaterial({ color: 0xf2fbff, toneMapped: false }),
    lensDead: std(0x3a4046, 0.4, 0.5),
    tail: new THREE.MeshBasicMaterial({ color: 0xff3b2b, toneMapped: false }),
    tailDead: std(0x46201a, 0.5, 0.3),
    bay: std(0x0c0f12, 0.92, 0.2),
    dark: std(0x1b2126, 0.8, 0.35),
    burnt: std(0x161210, 0.95, 0.24),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a3a, toneMapped: false }),
  };
}

export function buildCybertruck(THREE, options = {}) {
  // scale — 테슬라 차고의 주인공답게 일반 Model Y보다 확실히 큰 차체(기본 1.5배).
  const { fx, reduced = false, scale = 1.5 } = options;
  const root = new THREE.Group();
  const shell = new THREE.Group();
  root.add(shell);
  const M = truckMaterials(THREE);

  /* ------------------------------- 차체 ------------------------------- */

  const hull = box(THREE, shell, 1.94, 0.56, 4.62, M.steel, 0, 0.66, 0, { segments: [6, 3, 14] });
  hull.castShadow = true;
  const hullDent = makeDentable(hull, { radius: 0.44, depth: 0.05 });

  for (const side of [-1, 1]) {
    // 각진 옆면 스커트 — 바퀴 위로 꺾이는 삼각형 느낌
    box(THREE, shell, 0.06, 0.34, 4.4, M.steelDark, side * 0.975, 0.52, 0);
    box(THREE, shell, 0.05, 0.1, 4.44, M.trim, side * 0.985, 0.36, 0);
  }

  // 앞 페이스 · 프렁크
  const nosepanel = box(THREE, shell, 1.9, 0.36, 0.12, M.steel, 0, 0.82, 2.36, { rotation: [-0.14, 0, 0] });
  const frunk = box(THREE, shell, 1.9, 0.05, 1.66, M.steel, 0, 1.1, 1.44, { rotation: [-0.2, 0, 0], segments: [4, 1, 6] });
  const frunkDent = makeDentable(frunk, { radius: 0.42, depth: 0.05 });
  const frunkHinge = new THREE.Group();
  frunkHinge.position.set(0, 1.12, 0.62);
  // 프렁크가 뜯기면 드러나는 앞 트렁크
  const frunkBay = new THREE.Group();
  const bayFloor = box(THREE, frunkBay, 1.7, 0.04, 1.5, M.bay, 0, 1.02, 1.5);
  const bayWall = box(THREE, frunkBay, 1.74, 0.26, 0.05, M.dark, 0, 1.14, 0.76);
  const frunkBox = box(THREE, frunkBay, 0.6, 0.22, 0.4, M.trim, -0.32, 1.16, 1.6);
  frunkBay.add(bayFloor, bayWall, frunkBox);
  frunkBay.visible = false;
  shell.add(frunkBay);

  // 앞유리 · 루프글라스 · 측면유리
  const windshield = quad(THREE, shell, 1.84, 1.04, M.glass, 0, 1.48, 0.24, { rotation: [-0.52, 0, 0], double: true });
  const roofGlass = box(THREE, shell, 1.82, 0.05, 1.02, M.glass, 0, 1.79, -0.76);
  const sideGlassL = box(THREE, shell, 0.02, 0.38, 0.94, M.glass, -0.95, 1.62, -0.02, { rotation: [0, 0, 0.04] });
  const sideGlassR = box(THREE, shell, 0.02, 0.38, 0.94, M.glass, 0.95, 1.62, -0.02, { rotation: [0, 0, -0.04] });
  for (const pane of [windshield, roofGlass, sideGlassL, sideGlassR]) pane.renderOrder = 1;

  // 기둥 · 지붕 테두리
  const pillars = [];
  for (const side of [-1, 1]) {
    pillars.push(box(THREE, shell, 0.07, 0.72, 0.09, M.steel, side * 0.92, 1.52, 0.72, { rotation: [-0.52, 0, 0] }));
    pillars.push(box(THREE, shell, 0.07, 0.62, 0.09, M.steel, side * 0.92, 1.56, -1.28, { rotation: [0.55, 0, 0] }));
    pillars.push(box(THREE, shell, 0.05, 0.05, 1.06, M.steel, side * 0.92, 1.78, -0.76));
  }

  // 적재함(베드) · 토너 커버 · 테일게이트
  const bedFloor = box(THREE, shell, 1.72, 0.04, 1.5, M.bay, 0, 1.02, -1.94);
  const bedWallL = box(THREE, shell, 0.05, 0.34, 1.5, M.steel, -0.88, 1.2, -1.94);
  const bedWallR = box(THREE, shell, 0.05, 0.34, 1.5, M.steel, 0.88, 1.2, -1.94);
  const tonneau = box(THREE, shell, 1.86, 0.05, 1.26, M.steel, 0, 1.44, -1.76, { rotation: [0.56, 0, 0], segments: [4, 1, 8] });
  const tonneauDent = makeDentable(tonneau, { radius: 0.4, depth: 0.05 });
  const tailgate = box(THREE, shell, 1.86, 0.62, 0.08, M.steel, 0, 1.0, -2.36, { rotation: [-0.1, 0, 0], segments: [6, 4, 1] });
  const tailgateDent = makeDentable(tailgate, { radius: 0.4, depth: 0.05 });

  // 실내
  const dash = box(THREE, shell, 1.66, 0.16, 0.4, M.dark, 0, 1.2, 0.62);
  const screen = quad(THREE, shell, 0.36, 0.22, new THREE.MeshBasicMaterial({
    map: canvasTexture(THREE, 128, 96, (ctx, w, h) => {
      ctx.fillStyle = '#07131a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#79e8ff';
      ctx.fillRect(10, 16, 56, 5);
      ctx.fillStyle = '#b8f2c9';
      ctx.fillRect(10, 28, 34, 3);
      ctx.strokeStyle = 'rgba(120,230,255,0.5)';
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }, { clamp: true }),
    toneMapped: false,
  }), 0.4, 1.36, 0.56, { rotation: [0, 0.28, 0] });
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.026, 8, 18), M.trim);
  wheelRing.position.set(-0.42, 1.32, 0.56);
  wheelRing.rotation.x = 1.2;
  shell.add(wheelRing);
  for (const sx of [-0.42, 0.42]) {
    const seat = box(THREE, shell, 0.44, 0.16, 0.46, M.dark, sx, 1.06, 0.02);
    const back = box(THREE, shell, 0.44, 0.5, 0.12, M.dark, sx, 1.26, -0.24, { rotation: [0.16, 0, 0] });
    shell.add(seat, back);
  }
  shell.add(dash, screen);

  /* ------------------------------- 도어 ------------------------------- */

  const doors = [];
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(side * 0.975, 0.7, 1.02);
    const skin = box(THREE, hinge, 0.05, 0.62, 1.62, M.steel, 0, 0, -0.8, { segments: [1, 6, 10] });
    const handle = box(THREE, hinge, 0.03, 0.04, 0.22, M.chrome, side * 0.04, 0.16, -0.6);
    const seam = box(THREE, hinge, 0.012, 0.56, 0.02, M.dark, side * 0.03, 0, -1.58);
    hinge.add(skin, handle, seam);
    shell.add(hinge);
    doors.push({ side, hinge, skin, handle, dent: makeDentable(skin, { radius: 0.34, depth: 0.05 }), base: hinge.rotation.y });
  }

  /* ------------------------------- 바퀴 ------------------------------- */

  const wheels = [];
  const wheelSag = { FL: 0, FR: 0, RL: 0, RR: 0 };
  const wheelNames = ['FL', 'FR', 'RL', 'RR'];
  const wheelPos = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
  wheelPos.forEach(([sx, sz], i) => {
    const well = new THREE.Mesh(new THREE.CircleGeometry(0.48, 22), M.bay);
    well.position.set(sx * 0.972, 0.46, sz * 1.46);
    well.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    shell.add(well);

    const wheel = new THREE.Group();
    wheel.position.set(sx * 0.9, 0.44, sz * 1.46);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.34, 24), M.tire);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    // 오프로드 트레드 — 타이어 둘레에 각진 블록
    for (let t = 0; t < 12; t += 1) {
      const block = box(THREE, wheel, 0.36, 0.07, 0.11, M.trim, 0, Math.cos((t / 12) * Math.PI * 2) * 0.4, Math.sin((t / 12) * Math.PI * 2) * 0.4, { cast: false });
      block.rotation.x = -(t / 12) * Math.PI * 2;
    }
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.35, 6), M.rim);
    rim.rotation.z = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.26, 6), M.rimFace);
    face.position.x = sx * 0.18;
    face.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.37, 12), M.dark);
    hub.rotation.z = Math.PI / 2;
    wheel.add(tire, rim, face, hub);
    shell.add(wheel);
    wheels.push({ name: wheelNames[i], sx, sz, wheel, tire, rim, hub, face, dent: makeDentable(tire, 0.34), wobble: 0 });
  });

  /* ------------------------------ 범퍼 · 라이트 ------------------------------ */

  const bumpers = [];
  for (const side of [1, -1]) {
    const group = new THREE.Group();
    const body = box(THREE, group, 1.9, 0.26, 0.3, M.trim, 0, 0.56, side * 2.33, { segments: [6, 2, 2] });
    const lip = box(THREE, group, 1.74, 0.08, 0.2, M.steelDark, 0, 0.42, side * 2.36);
    group.add(lip);
    shell.add(group);
    bumpers.push({ group, box: body, lip, side, dent: makeDentable(body, 0.4) });
  }

  const headBar = box(THREE, shell, 1.72, 0.055, 0.05, M.lens, 0, 1.0, 2.41, { cast: false });
  const headGlow = quad(THREE, shell, 1.8, 0.2, new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.2, toneMapped: false, depthWrite: false }), 0, 1.0, 2.44);
  const tailBar = box(THREE, shell, 1.72, 0.055, 0.05, M.tail, 0, 1.02, -2.44, { cast: false });
  const tailGlow = quad(THREE, shell, 1.8, 0.2, new THREE.MeshBasicMaterial({ color: 0xff6a4a, transparent: true, opacity: 0.22, toneMapped: false, depthWrite: false }), 0, 1.02, -2.47);
  tailGlow.rotation.y = Math.PI;

  /* ------------------------------- 섀시 잔해 ------------------------------- */

  const chassis = new THREE.Group();
  chassis.visible = false;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b434a, roughness: 0.68, metalness: 0.7 });
  const burntMat = new THREE.MeshStandardMaterial({ color: 0x14110f, roughness: 0.95, metalness: 0.24 });
  const pan = box(THREE, chassis, 1.78, 0.1, 4.4, frameMat, 0, 0.44, 0);
  chassis.add(pan);
  for (const side of [-1, 1]) {
    chassis.add(box(THREE, chassis, 0.12, 0.16, 3.8, frameMat, side * 0.8, 0.5, -0.1));
    chassis.add(box(THREE, chassis, 0.1, 0.13, 4.6, frameMat, side * 0.72, 0.36, 0));
  }
  for (const z of [-1.9, -0.95, 0, 0.95, 1.9]) {
    chassis.add(box(THREE, chassis, 1.58, 0.09, 0.12, frameMat, 0, 0.38, z));
  }
  const batteryPack = box(THREE, chassis, 1.32, 0.2, 2.9, burntMat, 0, 0.31, -0.1);
  chassis.add(batteryPack);
  for (const z of [1.95, -1.95]) chassis.add(box(THREE, chassis, 1.46, 0.1, 0.5, frameMat, 0, 0.4, z));
  const motorMount = box(THREE, chassis, 0.76, 0.26, 0.52, burntMat, 0, 0.36, -1.55);
  chassis.add(motorMount);
  for (const [sx, sz] of wheelPos) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 12), frameMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.4, sz * 1.46);
    chassis.add(axle);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 16), burntMat);
    disc.rotation.z = Math.PI / 2;
    disc.position.set(sx * 0.68, 0.4, sz * 1.46);
    chassis.add(disc);
  }
  for (let i = 0; i < 5; i += 1) {
    const stain = quad(THREE, chassis, rnd(0.7, 1.4), rnd(0.7, 1.4), new THREE.MeshBasicMaterial({
      map: canvasTexture(THREE, 128, 128, (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(10,8,6,0.85)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }, { clamp: true }),
      transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false,
    }), rnd(-0.5, 0.5), 0.5, rnd(-1.9, 1.9), { rotation: [-Math.PI / 2, 0, 0] });
    stain.renderOrder = 2;
  }
  root.add(chassis);

  const groundScorch = quad(THREE, root, 6.4, 7.6, new THREE.MeshBasicMaterial({
    map: canvasTexture(THREE, 256, 256, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(6,5,4,0.88)');
      g.addColorStop(0.5, 'rgba(20,14,10,0.5)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }, { clamp: true }),
    transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2,
  }), 0, 0.035, 0, { rotation: [-Math.PI / 2, 0, 0] });
  groundScorch.visible = false;

  const fireGlow = new THREE.PointLight(0xff7a2e, 0, 7, 2);
  fireGlow.position.set(0, 0.6, 0);
  root.add(fireGlow);

  /* ------------------------------- 엔진 ------------------------------- */

  const shadowDent = hullDent;
  const baseTilt = { x: 0, z: 0 };

  const engine = createStaged(THREE, {
    fx, reduced, group: root, shell, scale,
    label: '사이버트럭',
    kind: 'car',
    size: { w: 1.98, d: 4.9, h: 1.86 },
    half: { x: 0.99, z: 2.45 },
    remains: chassis, groundScorch, fireGlow,
    collapseToast: '💥 사이버트럭 최종 붕괴! 바퀴가 튕겨 나가고 각진 루프가 으스러져 바닥 섀시만 남았어요 — 🔄 다시 채우기로 되살릴 수 있어요',
    onUpdate: (dt, state) => {
      const t = state.time;
      // 앞·뒤 라이트바 깜빡임
      const headPart = engine.parts.find(p => p.id === 'lightF');
      if (headPart) {
        if (headPart.done) { headGlow.material.opacity = 0; headBar.visible = false; }
        else if (headPart.stage === 0) { headGlow.material.opacity = 0.18 + Math.sin(t * 2) * 0.03; }
        else {
          const rate = headPart.stage === 1 ? 9 : 22;
          const on = Math.sin(t * rate) > (headPart.stage === 1 ? -0.55 : 0.35);
          headBar.visible = on;
          headGlow.material.opacity = on ? 0.5 : 0.02;
        }
      }
      const tailPart = engine.parts.find(p => p.id === 'lightR');
      if (tailPart) {
        if (tailPart.done) { tailGlow.material.opacity = 0; tailBar.visible = false; }
        else if (tailPart.stage === 0) { tailGlow.material.opacity = 0.22; }
        else {
          const on = Math.sin(t * (tailPart.stage === 1 ? 7 : 18)) > 0.2;
          tailGlow.material.opacity = on ? 0.5 : 0.03;
          tailBar.material = on ? M.tail : M.tailDead;
        }
      }
      // 펑크 난 바퀴는 덜컹거린다.
      for (const wheel of wheels) {
        if (!wheel.wobble) continue;
        wheel.wheel.rotation.x = Math.sin(t * 17 + wheel.sx + wheel.sz) * 0.07 * wheel.wobble;
        wheel.wheel.rotation.z = Math.sin(t * 13 + wheel.sz) * 0.03 * wheel.wobble;
      }
      // 바퀴가 빠지면 그 코너가 내려앉는다.
      const targetZ = ((wheelSag.FL + wheelSag.RL) - (wheelSag.FR + wheelSag.RR)) * 0.22;
      const targetX = ((wheelSag.FL + wheelSag.FR) - (wheelSag.RL + wheelSag.RR)) * 0.18;
      baseTilt.z += (targetZ - baseTilt.z) * Math.min(1, dt * 6);
      baseTilt.x += (targetX - baseTilt.x) * Math.min(1, dt * 6);
      if (!state.collapsed) {
        shell.rotation.z = baseTilt.z;
        shell.rotation.x = baseTilt.x;
      } else {
        fireGlow.intensity = 8 + Math.sin(t * 7) * 2.6 + Math.sin(t * 16) * 1.4;
      }
    },
    onReset: () => {
      for (const door of doors) door.hinge.rotation.y = door.base;
      for (const wheel of wheels) {
        wheel.wheel.scale.set(1, 1, 1);
        wheel.wheel.rotation.set(0, 0, 0);
        wheel.wobble = 0;
      }
      wheelSag.FL = wheelSag.FR = wheelSag.RL = wheelSag.RR = 0;
      baseTilt.x = 0;
      baseTilt.z = 0;
      windshield.visible = true;
      roofGlass.visible = true;
      sideGlassL.visible = true;
      sideGlassR.visible = true;
      frunk.visible = true;
      frunkBay.visible = false;
      tonneau.visible = true;
      tailgate.visible = true;
      headBar.visible = true;
      tailBar.visible = true;
      tailBar.material = M.tail;
      headGlow.material.opacity = 0.2;
      tailGlow.material.opacity = 0.22;
      for (const bumper of bumpers) { bumper.group.position.set(0, 0, 0); bumper.group.rotation.set(0, 0, 0); }
    },
  });

  const { addPart } = engine;

  const bodyPart = addPart({
    id: 'body', label: '스테인리스 차체', kind: 'car', body: true,
    need: [2.2, 4.6, 8.4], gain: 0.8,
    meshes: [hull, nosepanel, tailgate, ...pillars, bedFloor, bedWallL, bedWallR, dash, screen, wheelRing],
    dent: shadowDent,
    center: new THREE.Vector3(0, 0.9, 0),
    toast: { 1: '🔧 각진 차체가 움푹 들어갔어요', 2: '⚡ 스테인리스 패널이 삐걱거려요', 3: '💥 차체가 크게 찌그러졌어요' },
  });

  const glassParts = [
    addPart({
      id: 'windshield', label: '앞유리', kind: 'glass', need: [0.9, 1.9, 3.0],
      meshes: [windshield], pane: windshield,
      center: new THREE.Vector3(0, 1.5, 0.24),
      toast: { 1: '🔍 앞유리에 금이 갔어요', 2: '🌫️ 방탄유리에 금이 번져요', 3: '💥 앞유리가 산산조각 났어요' },
      fx: { 3: (ctx) => { windshield.visible = false; engine.shards(ctx.world, 20, 0xd6ecff); engine.burst(ctx.world, ctx.localNormal, 18, [0.78, 0.94, 1], 1.3); } },
    }),
    addPart({
      id: 'roofGlass', label: '루프 글라스', kind: 'glass', need: [0.9, 1.8, 2.9],
      meshes: [roofGlass], pane: roofGlass,
      center: new THREE.Vector3(0, 1.8, -0.76),
      toast: { 1: '🔍 루프 글라스에 금이 갔어요', 2: '🌫️ 루프 유리가 하얗게 번져요', 3: '💥 루프 글라스가 박살났어요' },
      fx: { 3: (ctx) => { roofGlass.visible = false; engine.shards(ctx.world, 18, 0xd6ecff); engine.burst(ctx.world, new THREE.Vector3(0, 1, 0), 16, [0.8, 0.94, 1], 1.2); } },
    }),
    addPart({
      id: 'glassL', label: '왼쪽 창문', kind: 'glass', need: [0.8, 1.7, 2.8],
      meshes: [sideGlassL], pane: sideGlassL,
      center: new THREE.Vector3(-0.95, 1.62, -0.02),
      toast: { 1: '🔍 왼쪽 창문에 금이 갔어요', 2: '🌫️ 왼쪽 창문이 번져요', 3: '💥 왼쪽 창문이 깨졌어요' },
      fx: { 3: (ctx) => { sideGlassL.visible = false; engine.shards(ctx.world, 14, 0xd6ecff); } },
    }),
    addPart({
      id: 'glassR', label: '오른쪽 창문', kind: 'glass', need: [0.8, 1.7, 2.8],
      meshes: [sideGlassR], pane: sideGlassR,
      center: new THREE.Vector3(0.95, 1.62, -0.02),
      toast: { 1: '🔍 오른쪽 창문에 금이 갔어요', 2: '🌫️ 오른쪽 창문이 번져요', 3: '💥 오른쪽 창문이 깨졌어요' },
      fx: { 3: (ctx) => { sideGlassR.visible = false; engine.shards(ctx.world, 14, 0xd6ecff); } },
    }),
  ];

  const frunkPart = addPart({
    id: 'frunk', label: '프렁크 리드', kind: 'metal', need: [1.0, 2.2, 3.4], dent: frunkDent,
    meshes: [frunk],
    center: new THREE.Vector3(0, 1.1, 1.44),
    toast: { 1: '🔧 프렁크 리드가 찌그러졌어요', 2: '🔧 프렁크가 들썩여요', 3: '💥 프렁크 리드가 뜯겨 나갔어요' },
    fx: {
      1: () => engine.tween(0.4, p => { frunk.rotation.x = -0.2 + 0.04 * p; }),
      2: () => engine.tween(0.5, p => { frunk.rotation.x = -0.16 + 0.1 * p; frunk.position.y = 1.1 + 0.05 * p; }),
      3: () => {
        frunkBay.visible = true;
        engine.detach(frunk, { velocity: [0, 1.6, 1.2], spin: [2.6, 0.8, 1.6], radius: 0.06 });
      },
    },
  });

  const tonneauPart = addPart({
    id: 'tonneau', label: '적재함 토너 커버', kind: 'metal', need: [1.0, 2.2, 3.4], dent: tonneauDent,
    meshes: [tonneau, tailgate],
    center: new THREE.Vector3(0, 1.4, -1.8),
    toast: { 1: '🔧 토너 커버가 찌그러졌어요', 2: '🔧 토너 커버가 들썩여요', 3: '💥 토너 커버가 뜯겨 적재함이 드러났어요' },
    fx: {
      1: () => engine.tween(0.4, p => { tonneau.rotation.x = 0.56 - 0.05 * p; }),
      2: () => engine.tween(0.5, p => { tonneau.position.y = 1.44 + 0.08 * p; tonneau.rotation.x = 0.5 - 0.1 * p; }),
      3: () => engine.detach(tonneau, { velocity: [rnd(-0.6, 0.6), 1.6, -1.4], spin: [1.8, 2.6, 2.2], radius: 0.08 }),
    },
  });

  const doorParts = doors.map((door, i) => addPart({
    id: i === 0 ? 'doorL' : 'doorR',
    label: i === 0 ? '왼쪽 도어' : '오른쪽 도어',
    kind: 'metal', need: [1.2, 2.6, 4.0], dent: door.dent,
    meshes: [door.skin, door.handle],
    center: new THREE.Vector3(door.side * 0.98, 0.95, 0.3),
    toast: { 1: `${i === 0 ? '왼쪽' : '오른쪽'} 도어가 찌그러졌어요`, 2: `${i === 0 ? '왼쪽' : '오른쪽'} 도어가 벌어졌어요`, 3: `💥 ${i === 0 ? '왼쪽' : '오른쪽'} 도어가 떨어져 나갔어요` },
    fx: {
      2: () => engine.tween(0.5, p => { door.hinge.rotation.y = door.base + door.side * 0.18 * p; }),
      3: () => engine.detach(door.hinge, { velocity: [door.side * 1.6, 0.9, 0.4], spin: [1.4, 3.2, 1.0], radius: 0.14 }),
    },
  }));

  const wheelParts = wheels.map((wheel) => addPart({
    id: `wheel${wheel.name}`,
    label: `바퀴 ${wheel.name}`,
    kind: 'rubber', need: [1.2, 2.4, 3.6], dent: wheel.dent,
    meshes: [wheel.tire, wheel.rim, wheel.hub, wheel.face],
    center: new THREE.Vector3(wheel.wheel.position.x, 0.44, wheel.wheel.position.z),
    toast: { 1: '🛞 바퀴가 찌그러졌어요', 2: '🛞 바퀴가 펑크 나서 덜컹거려요', 3: '💥 바퀴가 빠져 차가 주저앉았어요' },
    fx: {
      2: () => { wheel.wheel.scale.set(1.06, 0.82, 1.06); wheel.wobble = 1; wheelSag[wheel.name] = 0.07; },
      3: () => {
        wheelSag[wheel.name] = 0.17;
        engine.detach(wheel.wheel, { velocity: [wheel.sx * 1.6, 1.1, rnd(-0.7, 0.7)], spin: [2.6, 4.2, 1.8], radius: 0.4 });
      },
    },
  }));

  const bumperParts = bumpers.map((bumper, i) => addPart({
    id: i === 0 ? 'bumperF' : 'bumperR',
    label: i === 0 ? '앞범퍼' : '뒤범퍼',
    kind: 'plastic', need: [1.0, 2.2, 3.4], dent: bumper.dent,
    meshes: [bumper.box, bumper.lip],
    center: new THREE.Vector3(0, 0.58, bumper.side * 2.33),
    toast: { 1: '🪛 범퍼가 찌그러졌어요', 2: '🪛 범퍼가 축 처졌어요', 3: `💥 ${i === 0 ? '앞' : '뒤'}범퍼가 떨어졌어요` },
    fx: {
      2: () => engine.tween(0.5, p => { bumper.group.position.y = -0.08 * p; bumper.group.rotation.x = 0.18 * p; }),
      3: () => engine.detach(bumper.group, { velocity: [rnd(-0.5, 0.5), 1.1, bumper.side * 1.9], spin: [3.2, rnd(-1, 1), 1.6], radius: 0.14 }),
    },
  }));

  const lightParts = [
    addPart({
      id: 'lightF', label: '앞 라이트바', kind: 'light', need: [0.7, 1.6, 2.6],
      meshes: [headBar, headGlow],
      center: new THREE.Vector3(0, 1.0, 2.41),
      toast: { 1: '💡 앞 라이트바가 깜빡여요', 2: '💡 앞 라이트바가 거의 꺼졌어요', 3: '💡 앞 라이트바가 깨져 꺼졌어요' },
      fx: { 3: (ctx) => { headBar.visible = false; headGlow.material.opacity = 0; engine.shards(ctx.world, 10, 0xdfefff); } },
    }),
    addPart({
      id: 'lightR', label: '뒤 라이트바', kind: 'light', need: [0.7, 1.6, 2.6],
      meshes: [tailBar, tailGlow],
      center: new THREE.Vector3(0, 1.02, -2.44),
      toast: { 1: '💡 뒤 라이트바가 깜빡여요', 2: '💡 뒤 라이트바가 거의 꺼졌어요', 3: '💡 뒤 라이트바가 깨져 꺼졌어요' },
      fx: { 3: (ctx) => { tailBar.visible = false; tailGlow.material.opacity = 0; engine.shards(ctx.world, 10, 0xffb0a0); } },
    }),
  ];

  const api = engine.finish();
  api.partIds = { glassParts, frunkPart, tonneauPart, doorParts, wheelParts, bumperParts, lightParts, bodyPart };
  api.scale = scale;
  void glassParts; void frunkPart; void tonneauPart; void doorParts; void wheelParts; void bumperParts; void lightParts; void bodyPart;
  return api;
}
