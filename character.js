// 주황 목도리 카피바라 — 장마감 대기실의 캐릭터를 프리미티브로 리깅한다.
// 대기 / 걷기 / 조작 / 커피 / 냉각 / 망치 자세를 목표 각도로 보간한다.

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const damp = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

export function createCapybara(THREE) {
  const skin = (color, roughness = 0.85, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.06, ...extra });
  const mats = {
    fur: skin(0xc9a072, 0.9),
    furLight: skin(0xd9b487, 0.88),
    furDark: skin(0xa87f52, 0.9),
    coat: skin(0xb98a52, 0.78),
    coatDark: skin(0x9a6d3b, 0.8),
    scarf: skin(0xe07d1f, 0.92),
    scarfDark: skin(0xb95d10, 0.92),
    boot: skin(0x6d4a2b, 0.72),
    sole: skin(0x3b2818, 0.9),
    eye: skin(0x1b1310, 0.28),
    nose: skin(0x54382a, 0.72),
    cup: skin(0xf7f0e4, 0.55),
    cupBand: skin(0xd8c3a4, 0.7),
  };

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const sphere = (radius, material, wSeg = 20, hSeg = 14) =>
    new THREE.Mesh(new THREE.SphereGeometry(radius, wSeg, hSeg), material);
  const capsule = (radius, length, material) =>
    new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 6, 14), material);
  const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);

  // --- 다리 -------------------------------------------------------------
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(0.145 * side, 0.44, 0);
    const thigh = capsule(0.088, 0.16, mats.coatDark);
    thigh.position.y = -0.14;
    const shin = capsule(0.072, 0.1, mats.fur);
    shin.position.y = -0.3;
    const boot = box(0.17, 0.14, 0.26, mats.boot);
    boot.position.set(0, -0.4, 0.03);
    const sole = box(0.18, 0.045, 0.27, mats.sole);
    sole.position.set(0, -0.465, 0.03);
    leg.add(thigh, shin, boot, sole);
    body.add(leg);
    legs.push(leg);
  }

  // --- 몸통 -------------------------------------------------------------
  const torso = new THREE.Group();
  torso.position.y = 0.52;
  body.add(torso);

  const trunk = capsule(0.285, 0.26, mats.coat);
  trunk.position.y = 0.24;
  trunk.scale.set(1.04, 1, 0.92);
  const belly = sphere(0.24, mats.furLight, 18, 12);
  belly.position.set(0, 0.2, 0.14);
  belly.scale.set(0.86, 1.05, 0.66);
  const pocket = box(0.16, 0.13, 0.03, mats.coatDark);
  pocket.position.set(0.11, 0.1, 0.28);
  const pocket2 = pocket.clone();
  pocket2.position.x = -0.11;
  torso.add(trunk, belly, pocket, pocket2);

  // --- 목도리 -----------------------------------------------------------
  const scarf = new THREE.Group();
  scarf.position.set(0, 0.5, 0.01);
  const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.062, 10, 22), mats.scarf);
  wrap.rotation.x = Math.PI / 2;
  wrap.scale.set(1.06, 1, 0.94);
  const wrap2 = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.05, 10, 20), mats.scarfDark);
  wrap2.rotation.x = Math.PI / 2;
  wrap2.position.y = -0.055;
  const tail = new THREE.Group();
  tail.position.set(0.1, -0.04, 0.19);
  const tailA = box(0.13, 0.26, 0.035, mats.scarf);
  tailA.position.y = -0.12;
  const tailB = box(0.11, 0.16, 0.03, mats.scarfDark);
  tailB.position.set(-0.03, -0.3, 0.005);
  tail.add(tailA, tailB);
  scarf.add(wrap, wrap2, tail);
  torso.add(scarf);

  // --- 머리 -------------------------------------------------------------
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0.02);
  torso.add(head);

  const skull = sphere(0.255, mats.fur, 24, 18);
  skull.scale.set(1.02, 0.94, 1.1);
  const cheeks = sphere(0.19, mats.furLight, 18, 14);
  cheeks.position.set(0, -0.06, 0.11);
  cheeks.scale.set(0.98, 0.86, 0.9);
  const snout = box(0.2, 0.15, 0.16, mats.furLight);
  snout.position.set(0, -0.055, 0.235);
  const snoutTop = sphere(0.1, mats.furLight, 14, 10);
  snoutTop.position.set(0, 0.02, 0.25);
  snoutTop.scale.set(1.05, 0.72, 1);
  const nose = sphere(0.048, mats.nose, 12, 10);
  nose.position.set(0, 0.012, 0.318);
  nose.scale.set(1.25, 0.85, 0.9);
  const mouth = box(0.06, 0.014, 0.02, mats.nose);
  mouth.position.set(0, -0.055, 0.315);
  head.add(skull, cheeks, snout, snoutTop, nose, mouth);

  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = sphere(0.047, mats.eye, 14, 12);
    eye.position.set(0.135 * side, 0.075, 0.2);
    eye.scale.set(0.9, 1.05, 0.7);
    const glint = sphere(0.014, new THREE.MeshBasicMaterial({ color: 0xfff6e6 }), 8, 6);
    glint.position.set(0.135 * side + 0.014, 0.096, 0.235);
    head.add(eye, glint);
    eyes.push(eye);
    const ear = sphere(0.068, mats.fur, 12, 10);
    ear.position.set(0.196 * side, 0.2, -0.03);
    ear.scale.set(0.95, 1, 0.6);
    const earIn = sphere(0.036, mats.furDark, 10, 8);
    earIn.position.set(0.198 * side, 0.205, 0.005);
    earIn.scale.set(0.9, 1, 0.4);
    head.add(ear, earIn);
    const brow = box(0.07, 0.016, 0.02, mats.furDark);
    brow.position.set(0.14 * side, 0.145, 0.21);
    brow.rotation.z = -0.18 * side;
    head.add(brow);
  }

  // --- 팔 ---------------------------------------------------------------
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.29 * side, 0.42, 0.02);
    const upper = capsule(0.075, 0.16, mats.coat);
    upper.position.y = -0.11;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.04, 12), mats.coatDark);
    cuff.position.y = -0.21;
    const paw = sphere(0.082, mats.fur, 14, 10);
    paw.position.y = -0.26;
    paw.scale.set(0.95, 1, 1.1);
    shoulder.add(upper, cuff, paw);
    torso.add(shoulder);
    arms.push({ shoulder, paw, side });
  }

  // 오른손에 쥐는 망치 — 망치 모드에서만 보인다.
  const hammer = new THREE.Group();
  const handleMat = skin(0x8a5a30, 0.72);
  const gripMat = skin(0x2f2a26, 0.9);
  const headMat = new THREE.MeshStandardMaterial({ color: 0x9aa6ae, roughness: 0.34, metalness: 0.92, envMapIntensity: 1.2 });
  const headDark = new THREE.MeshStandardMaterial({ color: 0x5d666e, roughness: 0.42, metalness: 0.8 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.031, 0.6, 12), handleMat);
  shaft.position.y = -0.3;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.16, 12), gripMat);
  grip.position.y = -0.1;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.05, 12), headDark);
  collar.position.y = -0.58;
  const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.115, 0.28), headMat);
  hammerHead.position.y = -0.63;
  const hammerFace = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.1, 0.06), headDark);
  hammerFace.position.set(0, -0.63, 0.15);
  const hammerSpike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 8), headDark);
  hammerSpike.position.set(0, -0.63, -0.18);
  hammerSpike.rotation.x = -Math.PI / 2;
  hammer.add(shaft, grip, collar, hammerHead, hammerFace, hammerSpike);
  hammer.position.set(0.02, -0.27, 0.06);
  hammer.rotation.x = -0.12;
  hammer.rotation.z = -0.08;
  hammer.scale.setScalar(1.35);
  hammer.visible = false;
  arms[1].shoulder.add(hammer);

  // 오른손에 쥐는 커피 컵
  const cup = new THREE.Group();
  const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.042, 0.11, 12), mats.cup);
  const cupBand = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.05, 0.035, 12), mats.cupBand);
  cupBand.position.y = 0.01;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.016, 12), mats.cup);
  lid.position.y = 0.062;
  cup.add(cupBody, cupBand, lid);
  cup.position.set(0, -0.3, 0.07);
  cup.visible = false;
  arms[1].shoulder.add(cup);

  // --- 접지 그림자 -------------------------------------------------------
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  root.add(shadow);

  body.traverse(object => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = false;
    }
  });

  const rest = {
    bodyY: 0, bodyX: 0, headX: 0, headY: 0, headZ: 0,
    armLx: 0.08, armLz: 0.16, armRx: 0.08, armRz: -0.16,
    legLx: 0, legRx: 0,
  };
  const pose = { ...rest };
  const target = { ...rest };
  let walkPhase = 0;
  let poseName = 'idle';
  let poseHold = 0;
  let hammerOn = false;
  let swingHold = 0;

  function setPoseState(next) {
    if (next === poseName) return;
    poseName = next;
    poseHold = 0;
  }

  const SWING_TIME = 0.42;
  const easeOut = v => 1 - Math.pow(1 - Math.min(1, Math.max(0, v)), 3);

  function targetsFor(name, t, speed) {
    const out = { ...rest };
    if (name === 'swing') {
      const p = Math.min(1, swingHold / SWING_TIME);
      let arm;
      if (p < 0.4) arm = -0.3 - 1.75 * easeOut(p / 0.4);
      else if (p < 0.72) arm = -2.05 + 3.15 * easeOut((p - 0.4) / 0.32);
      else arm = 1.1 - 1.4 * easeOut((p - 0.72) / 0.28);
      out.armRx = arm;
      out.armRz = -0.1 - Math.sin(p * Math.PI) * 0.22;
      out.armLx = -0.15 - Math.sin(p * Math.PI) * 0.75;
      out.armLz = 0.3;
      out.bodyX = p < 0.42 ? -0.12 : 0.2;
      out.headX = p < 0.42 ? -0.14 : 0.2;
      out.legLx = p < 0.42 ? -0.12 : 0.16;
      out.legRx = p < 0.42 ? 0.12 : -0.16;
      return out;
    }
    if (name === 'walk' || speed > 0.35) {
      const swing = Math.sin(walkPhase) * 0.62;
      out.legLx = swing;
      out.legRx = -swing;
      out.armLx = -swing * 0.5;
      out.armRx = swing * 0.5;
      out.armLz = 0.18;
      out.armRz = -0.18;
      out.bodyY = Math.abs(Math.sin(walkPhase)) * 0.035;
      out.bodyX = 0.06;
      out.headX = -0.05;
      out.headZ = Math.sin(walkPhase) * 0.05;
      return out;
    }
    if (name === 'operate') {
      out.armRx = -1.15 + Math.sin(t * 6) * 0.16;
      out.armRz = -0.16;
      out.armLx = -0.55;
      out.armLz = 0.3;
      out.headX = 0.24;
      out.bodyX = 0.1;
      out.bodyY = -0.015;
      return out;
    }
    if (name === 'cool') {
      out.armLx = -1.5 + Math.sin(t * 12) * 0.35;
      out.armRx = -1.5 + Math.sin(t * 12 + 1.2) * 0.35;
      out.armLz = 0.55 + Math.sin(t * 12) * 0.12;
      out.armRz = -0.55 - Math.sin(t * 12) * 0.12;
      out.headX = -0.16;
      out.headZ = Math.sin(t * 5) * 0.08;
      return out;
    }
    if (name === 'drink') {
      out.armRx = -2.15;
      out.armRz = 0.5;
      out.headX = 0.16;
      out.headZ = -0.05;
      return out;
    }
    if (name === 'offer') {
      out.armRx = -1.15;
      out.armRz = 0.35;
      out.armLx = -0.2;
      out.headX = -0.05;
      return out;
    }
    if (name === 'gloves') {
      out.armLx = -0.9;
      out.armRx = -0.9;
      out.armLz = 0.35;
      out.armRz = -0.35;
      out.headX = 0.3;
      out.bodyX = 0.12;
      return out;
    }
    if (name === 'charge') {
      out.armRx = -1.35;
      out.armRz = -0.05;
      out.headX = 0.18;
      out.bodyX = 0.08;
      return out;
    }
    // idle
    out.bodyY = Math.sin(t * 1.7) * 0.012;
    out.headZ = Math.sin(t * 0.9) * 0.035;
    out.armLx = 0.06 + Math.sin(t * 1.7) * 0.05;
    out.armRx = 0.06 + Math.sin(t * 1.7 + 0.6) * 0.05;
    return out;
  }

  let cupVisible = false;

  function update(dt, time, state) {
    const speed = state?.speed ?? 0;
    const name = state?.pose ?? 'idle';
    setPoseState(name);
    poseHold += dt;
    walkPhase += dt * (5.4 + Math.min(4, speed * 1.2));
    const desired = targetsFor(name, time, speed);
    // 망치를 든 동안에는 오른팔이 망치를 놓지 않도록 자세를 덮어쓴다.
    if (hammerOn && name !== 'swing' && name !== 'drink' && name !== 'offer') {
      const bob = name === 'walk' ? Math.sin(walkPhase) * 0.12 : Math.sin(time * 1.7) * 0.04;
      desired.armRx = -0.52 + bob;
      desired.armRz = -0.46;
    }
    const rate = name === 'idle' ? 6 : 12;
    for (const key of Object.keys(rest)) {
      pose[key] = damp(pose[key], desired[key], rate, dt);
    }
    body.position.y = pose.bodyY;
    body.rotation.x = pose.bodyX * 0.5;
    torso.rotation.x = pose.bodyX * 0.45;
    head.rotation.x = pose.headX;
    head.rotation.z = pose.headZ;
    legs[0].rotation.x = pose.legLx;
    legs[1].rotation.x = pose.legRx;
    arms[0].shoulder.rotation.x = pose.armLx;
    arms[0].shoulder.rotation.z = pose.armLz;
    arms[1].shoulder.rotation.x = pose.armRx;
    arms[1].shoulder.rotation.z = pose.armRz;

    const hammerVisible = hammerOn && name !== 'drink' && name !== 'offer';
    if (hammer.visible !== hammerVisible) hammer.visible = hammerVisible;
    if (name === 'swing') swingHold += dt;

    const wantCup = name === 'drink' || name === 'offer';
    if (wantCup !== cupVisible) {
      cupVisible = wantCup;
      cup.visible = wantCup;
    }
    if (wantCup) {
      cup.position.set(0, name === 'drink' ? -0.24 : -0.3, name === 'drink' ? 0.02 : 0.12);
      cup.rotation.x = name === 'drink' ? 0.5 : 0;
    }

    // 목도리 끝자락이 걸음에 맞춰 살짝 흔들린다
    tail.rotation.x = Math.sin(time * (name === 'walk' ? 8 : 2.2)) * 0.1;
    scarf.rotation.z = Math.sin(time * 1.4) * 0.02;
    // 눈 깜빡임
    const blink = Math.sin(time * 0.7 + 1.3);
    for (const eye of eyes) eye.scale.y = blink > 0.985 ? 0.2 : 1.05;
  }

  return {
    root,
    update,
    setPose: setPoseState,
    setHammer(on) {
      hammerOn = Boolean(on);
      if (!hammerOn) swingHold = 0;
      hammer.visible = hammerOn;
    },
    swing() {
      swingHold = 0;
      poseName = 'swing';
      poseHold = 0;
    },
  };
}
