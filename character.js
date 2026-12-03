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
    mug: skin(0xfbf1e2, 0.3),
    mugShade: skin(0xe8dcc6, 0.45),
    mugBand: skin(0xbf5f33, 0.6),
    coffee: new THREE.MeshStandardMaterial({ color: 0x5a3316, roughness: 0.3, metalness: 0.04 }),
    crema: new THREE.MeshStandardMaterial({ color: 0xb07c46, roughness: 0.5, metalness: 0.02 }),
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

  /* ---------------- 기 모으기 — 오함마 · 오라 · 총구 응축 ---------------- */

  // 오라 텍스처(부드러운 원형 빛)
  const auraTexture = (() => {
    const el = document.createElement('canvas');
    el.width = 96;
    el.height = 96;
    const ctx = el.getContext('2d');
    const grad = ctx.createRadialGradient(48, 48, 2, 48, 48, 46);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.32, 'rgba(255,220,170,0.55)');
    grad.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 96, 96);
    const texture = new THREE.CanvasTexture(el);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  })();
  const auraSprite = (color, size) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: auraTexture, color, transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0,
    }));
    sprite.scale.setScalar(size);
    sprite.visible = false;
    sprite.renderOrder = 6;
    return sprite;
  };

  // 거대 오함마(대형 슬레지해머) — 기를 모으면 망치 대신 이게 손에 들린다.
  const sledge = new THREE.Group();
  const sledgeSteel = new THREE.MeshStandardMaterial({ color: 0x8b959d, roughness: 0.22, metalness: 0.98, envMapIntensity: 1.9 });
  const sledgeChrome = new THREE.MeshStandardMaterial({ color: 0xd7dee3, roughness: 0.14, metalness: 1, envMapIntensity: 2.2 });
  const sledgeDark = new THREE.MeshStandardMaterial({ color: 0x2a2f33, roughness: 0.62, metalness: 0.5 });
  const sledgeGripMat = new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.9, metalness: 0.2 });
  // 날 부분이 기를 모을수록 붉게 달아오른다.
  const sledgeEdgeMat = new THREE.MeshBasicMaterial({ color: 0xffb45a, toneMapped: false });
  const HEAD_Y = -0.9;
  const sledgeShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 1.04, 14), sledgeSteel);
  sledgeShaft.position.y = -0.52;
  const sledgeGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 12), sledgeGripMat);
  sledgeGrip.position.y = -0.3;
  const sledgeWrap = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 14), sledgeDark);
  sledgeWrap.rotation.x = Math.PI / 2;
  sledgeWrap.position.y = -0.14;
  const sledgeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 14), sledgeDark);
  sledgeCollar.position.y = HEAD_Y + 0.13;
  // 머리 — 묵직한 원통 강철 머리에 크롬 때림면, 가운데는 기를 모으면 달아오르는 열 띠.
  const sledgeHead = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 20), sledgeSteel);
  sledgeHead.rotation.x = Math.PI / 2;
  sledgeHead.position.y = HEAD_Y;
  sledgeHead.castShadow = true;
  const sledgeFaceA = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.178, 0.06, 20), sledgeChrome);
  sledgeFaceA.rotation.x = Math.PI / 2;
  sledgeFaceA.position.set(0, HEAD_Y, 0.27);
  const sledgeFaceB = sledgeFaceA.clone();
  sledgeFaceB.position.z = -0.27;
  // 가운데 열 띠 — 기를 모을수록 붉게 빛난다.
  const sledgeEdgeA = new THREE.Mesh(new THREE.CylinderGeometry(0.181, 0.181, 0.07, 20), sledgeEdgeMat);
  sledgeEdgeA.rotation.x = Math.PI / 2;
  sledgeEdgeA.position.set(0, HEAD_Y, 0);
  const sledgeEdgeB = new THREE.Mesh(new THREE.TorusGeometry(0.183, 0.012, 8, 22), sledgeEdgeMat);
  sledgeEdgeB.rotation.y = Math.PI / 2;
  sledgeEdgeB.position.set(0, HEAD_Y, 0.12);
  const sledgeAura = auraSprite(0xffb058, 0.9);
  sledgeAura.position.set(0, HEAD_Y, 0);
  sledgeAura.material.depthTest = false;
  sledgeAura.renderOrder = 6;
  sledge.add(sledgeShaft, sledgeGrip, sledgeWrap, sledgeCollar, sledgeHead, sledgeFaceA, sledgeFaceB, sledgeEdgeA, sledgeEdgeB, sledgeAura);
  sledge.position.set(0.02, -0.22, 0.06);
  sledge.rotation.x = -0.08;
  sledge.scale.setScalar(0.9);
  sledge.visible = false;
  arms[1].shoulder.add(sledge);

  // 주먹 오라 — 양 앞발에 붉은 열기
  const fistAuras = arms.map(() => {
    const sprite = auraSprite(0xff7a3c, 0.34);
    return sprite;
  });
  arms[0].paw.add(fistAuras[0]);
  arms[1].paw.add(fistAuras[1]);

  // 캐릭터를 감싸는 기의 빛 — 도구별 색을 켠다.
  const chargeLight = new THREE.PointLight(0xffa04a, 0, 3.4, 2);
  chargeLight.position.set(0, 0.5, 0.12);
  torso.add(chargeLight);

  // 오른손에 쥐는 장난감 블라스터 — 원거리 도구
  const blaster = new THREE.Group();
  const blasterShell = new THREE.MeshStandardMaterial({ color: 0xff9a3c, roughness: 0.42, metalness: 0.25 });
  const blasterDark = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.6, metalness: 0.4 });
  const blasterGlow = new THREE.MeshBasicMaterial({ color: 0xa8ffcf, toneMapped: false });
  const blasterBody = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.3, 0.11), blasterShell);
  blasterBody.position.y = -0.02;
  const blasterBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.22, 12), blasterDark);
  blasterBarrel.position.y = -0.25;
  const blasterMuzzle = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 8, 14), blasterGlow);
  blasterMuzzle.rotation.x = Math.PI / 2;
  blasterMuzzle.position.y = -0.36;
  const blasterGrip = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.14, 0.075), blasterDark);
  blasterGrip.position.set(0, -0.04, 0.09);
  const blasterFin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.03), blasterGlow);
  blasterFin.position.set(0, 0.08, -0.07);
  blaster.add(blasterBody, blasterBarrel, blasterMuzzle, blasterGrip, blasterFin);
  blaster.position.set(0.02, -0.26, 0.08);
  blaster.rotation.x = -0.15;
  blaster.scale.setScalar(1.2);
  blaster.visible = false;
  arms[1].shoulder.add(blaster);

  // 왼손에 쥐는 물풍선
  const balloonGear = new THREE.Group();
  const balloonMat = new THREE.MeshPhysicalMaterial({
    color: 0x74c4ff, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.78,
    clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6,
  });
  const balloonBall = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), balloonMat);
  balloonBall.scale.set(1, 1.12, 1);
  const balloonKnot = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.08, 8), balloonMat);
  balloonKnot.position.y = -0.14;
  balloonGear.add(balloonBall, balloonKnot);
  balloonGear.position.set(0, -0.28, 0.02);
  balloonGear.visible = false;
  arms[0].shoulder.add(balloonGear);

  // 물풍선에 모이는 물빛
  const balloonAura = auraSprite(0x6cc8ff, 0.4);
  balloonGear.add(balloonAura);

  // 블라스터 총구에 응축되는 에너지
  const muzzleCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xbafff0, transparent: true, opacity: 0, toneMapped: false }),
  );
  muzzleCore.position.set(0, -0.46, 0);
  const muzzleRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.014, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0x7dffd6, transparent: true, opacity: 0, toneMapped: false }),
  );
  muzzleRing.rotation.x = Math.PI / 2;
  muzzleRing.position.set(0, -0.46, 0);
  const muzzleAura = auraSprite(0x7dffd0, 0.3);
  muzzleAura.position.set(0, -0.46, 0);
  blaster.add(muzzleCore, muzzleRing, muzzleAura);

  // 오른손에 쥐는 커피 머그컵 — 손잡이·갈색 커피면·올라가는 김까지.
  // 팔 회전에 휘둘리지 않도록 몸통(torso)에 매달고, 매 프레임 손(앞발) 위치와 입 앞 위치를
  // 오가도록 직접 배치한다. 그래야 컵이 배 앞에 어정쩡하게 남지 않는다.
  const CUP_R = 0.095;
  const CUP_H = 0.185;
  const cup = new THREE.Group();
  const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(CUP_R, CUP_R * 0.86, CUP_H, 24), mats.mug);
  const mugFoot = new THREE.Mesh(new THREE.CylinderGeometry(CUP_R * 0.84, CUP_R * 0.84, 0.012, 24), mats.mugShade);
  mugFoot.position.y = -CUP_H / 2 + 0.004;
  // 갈색 커피면 — 위에서 내려다보면 진한 커피와 크레마가 보인다.
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(CUP_R * 0.9, 26), mats.coffee);
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = CUP_H / 2 + 0.002;
  const crema = new THREE.Mesh(new THREE.RingGeometry(CUP_R * 0.52, CUP_R * 0.9, 26), mats.crema);
  crema.rotation.x = -Math.PI / 2;
  crema.position.y = CUP_H / 2 + 0.0025;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(CUP_R * 0.99, 0.0065, 8, 26), mats.mug);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = CUP_H / 2 + 0.002;
  // 손잡이 — 손(앞발) 쪽(+x)으로 뻗는다.
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 10, 20, Math.PI * 1.55), mats.mug);
  handle.position.set(CUP_R * 0.94, 0.0, 0);
  handle.rotation.z = -Math.PI * 0.27;
  handle.scale.set(0.85, 1, 1);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(CUP_R * 1.02, CUP_R * 0.98, 0.055, 24), mats.mugBand);
  sleeve.position.y = -0.006;
  cup.add(mugBody, mugFoot, coffee, crema, rim, handle, sleeve);

  // 김 — 위로 피어오르며 사라지는 작은 스프라이트 7개.
  const steamGroup = new THREE.Group();
  const steamTexture = (() => {
    const el = document.createElement('canvas');
    el.width = 64;
    el.height = 64;
    const ctx = el.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255,252,246,0.95)');
    grad.addColorStop(0.45, 'rgba(255,248,238,0.45)');
    grad.addColorStop(1, 'rgba(255,246,232,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(el);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  })();
  const steam = [];
  for (let i = 0; i < 7; i += 1) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: steamTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    }));
    sprite.userData.seed = i / 7 + Math.random() * 0.04;
    sprite.position.y = CUP_H / 2;
    steamGroup.add(sprite);
    steam.push(sprite);
  }
  steamGroup.position.y = CUP_H / 2 - 0.01;
  cup.add(steamGroup);

  cup.visible = false;
  torso.add(cup);

  /* ------------------------- 냉풍 선풍기 (열 식히기) ------------------------- */
  // 손에 드는 대형 냉풍 선풍기 — 날개가 빠르게 돌고 앞으로 냉기가 뿜어져 나온다.
  const chillFan = new THREE.Group();
  const fanShell = new THREE.MeshStandardMaterial({ color: 0xe6f4ff, roughness: 0.28, metalness: 0.5, envMapIntensity: 1.5 });
  const fanTrim = new THREE.MeshStandardMaterial({ color: 0x2fa4d8, roughness: 0.36, metalness: 0.68 });
  const fanGripMat = new THREE.MeshStandardMaterial({ color: 0x23343f, roughness: 0.72, metalness: 0.22 });
  const fanBladeMat = new THREE.MeshStandardMaterial({ color: 0xa9e6ff, roughness: 0.2, metalness: 0.35, transparent: true, opacity: 0.94 });
  const fanHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.3, 10), fanGripMat);
  fanHandle.position.y = -0.14;
  const fanGripBand = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 6, 14), fanTrim);
  fanGripBand.rotation.x = Math.PI / 2;
  fanGripBand.position.y = -0.21;
  const fanNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.08, 10), fanTrim);
  fanNeck.position.y = 0.03;
  const fanRim = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.024, 8, 26), fanTrim);
  fanRim.position.y = 0.15;
  const fanCage = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.007, 6, 22), fanShell);
  fanCage.position.set(0, 0.15, 0.035);
  const fanMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.098, 0.08, 14), fanShell);
  fanMotor.rotation.x = Math.PI / 2;
  fanMotor.position.set(0, 0.15, -0.06);
  const fanHub = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), fanTrim);
  fanHub.position.set(0, 0.15, 0.035);
  const fanRotor = new THREE.Group();
  fanRotor.position.set(0, 0.15, 0.045);
  for (let i = 0; i < 3; i += 1) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI * 2) / 3;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.012), fanBladeMat);
    blade.position.set(0.078, 0, 0);
    blade.rotation.y = 0.42;
    arm.add(blade);
    fanRotor.add(arm);
  }
  const fanGlow = auraSprite(0x9fe6ff, 0.7);
  fanGlow.position.set(0, 0.15, 0.12);
  const fanMist = [];
  for (let i = 0; i < 5; i += 1) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({
      map: auraTexture, color: 0xd8f6ff, transparent: true, depthWrite: false, toneMapped: false, opacity: 0,
    }));
    puff.position.set(0, 0.15, 0.14);
    puff.userData.seed = i / 5;
    fanMist.push(puff);
    chillFan.add(puff);
  }
  chillFan.add(fanHandle, fanGripBand, fanNeck, fanRim, fanCage, fanMotor, fanHub, fanRotor, fanGlow);
  chillFan.position.set(0.03, -0.34, 0.14);
  chillFan.rotation.set(-0.26, 0, 0.08);
  chillFan.scale.setScalar(1.8);
  chillFan.visible = false;
  arms[1].shoulder.add(chillFan);

  // 커피 마시기 타임라인 — 컵을 들어 입 앞에 대고 두 번 홀짝 마신 뒤 내린다.
  const smooth = value => {
    const t = clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  };
  function track(t, keys) {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i += 1) {
      if (t <= keys[i][0]) {
        const [t0, v0] = keys[i - 1];
        const [t1, v1] = keys[i];
        return v0 + (v1 - v0) * smooth((t - t0) / Math.max(0.0001, t1 - t0));
      }
    }
    return keys[keys.length - 1][1];
  }
  const DRINK = {
    cup: [[0, 0], [0.24, 0.45], [0.64, 1], [1.92, 1], [2.46, 0], [2.8, 0]],
    tilt: [[0, 0], [0.5, 0.06], [0.76, 0.3], [0.96, 0.16], [1.16, 0.04], [1.5, 0.34], [1.74, 0.14], [1.94, 0.03], [2.42, 0]],
    roll: [[0, 0], [0.5, 0.03], [0.76, 0.28], [0.96, 0.15], [1.16, 0.03], [1.5, 0.32], [1.74, 0.13], [1.94, 0.03], [2.42, 0]],
    headX: [[0, 0], [0.4, 0.16], [0.76, -0.34], [1.02, -0.06], [1.22, 0.1], [1.58, -0.36], [1.88, -0.04], [2.24, 0.05], [2.62, 0]],
    headY: [[0, 0], [0.3, 0.16], [1.1, 0.2], [1.8, 0.18], [2.4, 0.05], [2.8, 0]],
    headZ: [[0, 0], [0.72, 0.08], [1.3, 0.04], [1.84, 0.07], [2.4, 0]],
    armRx: [[0, 0.08], [0.24, -1.5], [0.66, -2.2], [1.9, -2.2], [2.46, 0.08], [2.8, 0.08]],
    armRz: [[0, -0.16], [0.24, -0.42], [0.66, -0.55], [1.9, -0.55], [2.46, -0.16], [2.8, -0.16]],
    bodyX: [[0, 0], [0.66, -0.06], [1.3, -0.03], [1.62, -0.07], [2.2, 0]],
    sip: [[0, 0], [0.62, 0], [0.74, 1], [0.94, 1], [1.06, 0], [1.42, 0], [1.54, 1], [1.7, 1], [1.82, 0], [2.8, 0]],
  };
  // 컵을 입 앞에 대는 자리(몸통 좌표) — 주둥이 바로 아래·옆.
  const cupAtMouth = new THREE.Vector3(0.118, 0.622, 0.342);
  const cupInHand = new THREE.Vector3();
  const pawPoint = new THREE.Vector3();
  const HAND_OFFSET = new THREE.Vector3(0.055, 0.06, 0.075);
  const cupTilt = { value: 0 };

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
    bodyY: 0, bodyX: 0, headX: 0, headY: 0, headZ: 0, twist: 0,
    armLx: 0.08, armLz: 0.16, armRx: 0.08, armRz: -0.16,
    legLx: 0, legRx: 0,
  };
  const pose = { ...rest };
  const target = { ...rest };
  let walkPhase = 0;
  let poseName = 'idle';
  let poseHold = 0;
  let gear = 'none';
  let balloonHeld = true;
  let swingHold = 0;
  let chargePower = 0;

  function setPoseState(next) {
    if (next === poseName) return;
    poseName = next;
    poseHold = 0;
  }

  const SWING_TIME = 0.42;
  const easeOut = v => 1 - Math.pow(1 - Math.min(1, Math.max(0, v)), 3);

  function targetsFor(name, t, speed, actionTime = 0) {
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
    if (name === 'chill') {
      // 열 식히기 — 팬을 번쩍 들고(0~0.36) 제자리 점프를 두 번 하며 미친 듯이 흔든 뒤(0.36~1.95),
      // 고개를 젖히고 길게 "후우—" 하고 불어 버린다(1.95~2.9).
      const t0 = actionTime;
      const p = Math.min(1, Math.max(0, t0 / 0.36));
      const blow = t0 >= 1.95;
      const wave = Math.sin(t0 * 17);
      out.armRx = -1.12 - 0.8 * p + (blow ? 0.42 : 0) + wave * (blow ? 0.06 : 0.34) * p;
      out.armRz = -0.18 - 0.34 * p + wave * 0.44 * p;
      out.armLx = -1.0 - 0.95 * p + Math.sin(t0 * 12 + 1.1) * (blow ? 0.12 : 0.38) * p;
      out.armLz = 0.4 + Math.abs(Math.sin(t0 * 12)) * (blow ? 0.1 : 0.32);
      out.headY = blow ? Math.sin(t0 * 6) * 0.14 : Math.sin(t0 * 16) * 0.36 * p;
      out.headX = blow ? -0.36 : -0.06 + Math.sin(t0 * 8) * 0.1 * p;
      out.headZ = Math.sin(t0 * 6.4) * 0.12 * p;
      out.twist = Math.sin(t0 * 8.5) * 0.12 * p;
      out.bodyY = track(t0, [[0, 0], [0.42, 0.02], [0.56, 0.11], [0.7, 0.02], [1.0, 0], [1.12, 0.12], [1.28, 0.02], [1.6, 0], [1.95, 0.03], [2.3, 0]]);
      out.bodyX = (blow ? -0.16 : 0.05) + Math.sin(t0 * 8.5) * 0.05 * p;
      out.legLx = -0.12 * p + Math.sin(t0 * 8.5) * 0.1 * p;
      out.legRx = 0.12 * p - Math.sin(t0 * 8.5) * 0.1 * p;
      return out;
    }
    if (name === 'windup') {
      // 오함마를 오른쪽 어깨 너머로 치켜들고 기를 모은다 — 카메라 쪽으로 머리가 오지 않게 옆으로.
      const wobble = Math.sin(t * 6) * 0.05;
      out.armRx = -2.5 + wobble;
      out.armRz = -0.92 - wobble * 0.4;
      out.armLx = -1.6;
      out.armLz = 0.5;
      out.bodyX = -0.16;
      out.headX = -0.12;
      out.twist = -0.1;
      out.legLx = -0.12;
      out.legRx = 0.14;
      return out;
    }
    // 기 모으기 자세 — 도구마다 몸을 웅크리고 힘을 쥔다.
    if (name === 'coilFist') {
      const shakeT = Math.sin(t * 26) * chargePower * 0.05;
      out.armLx = 0.5 + shakeT;
      out.armRx = 0.5 - shakeT;
      out.armLz = 0.34;
      out.armRz = -0.34;
      out.bodyX = 0.24;
      out.bodyY = -0.06 - chargePower * 0.03;
      out.headX = 0.18;
      out.legLx = -0.22;
      out.legRx = 0.22;
      return out;
    }
    if (name === 'aimBlaster') {
      out.armRx = -1.52 + Math.sin(t * 22) * chargePower * 0.04;
      out.armRz = -0.1;
      out.armLx = -1.2;
      out.armLz = 0.3;
      out.bodyX = 0.06;
      out.headX = 0.06;
      out.legLx = -0.14;
      out.legRx = 0.14;
      return out;
    }
    if (name === 'hoistBalloon') {
      const shakeT = Math.sin(t * 20) * chargePower * 0.05;
      out.armLx = -2.5 + shakeT;
      out.armLz = 0.24;
      out.armRx = -1.6 - shakeT;
      out.armRz = -0.3;
      out.bodyX = -0.2;
      out.headX = -0.22;
      out.legLx = -0.12;
      out.legRx = 0.14;
      return out;
    }
    // 오함마 내리찍기 — 두 손으로 머리 위까지 젖혔다가 힘껏 내리꽂는다.
    if (name === 'sledge') {
      const p = Math.min(1, swingHold / 0.86);
      const raise = easeOut(Math.min(1, p / 0.34));
      const slam = p < 0.34 ? 0 : easeOut(Math.min(1, (p - 0.34) / 0.26));
      const settle = p < 0.6 ? 0 : Math.min(1, (p - 0.6) / 0.4);
      // 오른쪽 어깨 위로 크게 치켜들었다(raise)가 정면 아래로 내리꽂는다(slam).
      let rx = 0.08 + (-2.55 - 0.08) * raise;
      rx += (1.12 - rx) * slam;
      rx += (0.18 - rx) * settle;
      let rz = -0.16 + (-0.98 + 0.16) * raise;
      rz += (-0.3 - rz) * slam;
      rz += (-0.16 - rz) * settle;
      out.armRx = rx;
      out.armRz = rz;
      out.armLx = rx * 0.85 - 0.2;
      out.armLz = 0.3;
      out.bodyX = -0.22 * raise + 0.6 * slam - 0.6 * settle;
      out.headX = -0.24 * raise + 0.42 * slam - 0.42 * settle;
      out.bodyY = 0.05 * raise - 0.09 * slam;
      out.legLx = -0.2 * raise + 0.34 * slam;
      out.legRx = 0.2 * raise - 0.34 * slam;
      out.twist = 0.14 * raise - 0.2 * slam;
      return out;
    }
    // 천둥 어퍼컷 — 웅크렸다가 폭발적으로 위로 뻗는다.
    if (name === 'uppercut') {
      const p = Math.min(1, swingHold / 0.7);
      const coil = p < 0.24 ? easeOut(p / 0.24) : 1 - easeOut(Math.min(1, (p - 0.24) / 0.18));
      const rise = p < 0.24 ? 0 : easeOut(Math.min(1, (p - 0.24) / 0.2));
      const settle = p < 0.48 ? 0 : Math.min(1, (p - 0.48) / 0.52);
      out.armRx = 0.55 * coil - 2.85 * rise + 2.3 * settle;
      out.armRz = -0.2 - 0.16 * rise;
      out.armLx = 0.2 * coil - 1.5 * rise + 1.3 * settle;
      out.armLz = 0.3;
      out.bodyY = -0.08 * coil + 0.14 * rise;
      out.bodyX = 0.2 * coil - 0.34 * rise + 0.16 * settle;
      out.headX = 0.16 * coil - 0.34 * rise;
      out.legLx = -0.24 * coil + 0.18 * rise;
      out.legRx = 0.24 * coil - 0.18 * rise;
      return out;
    }
    // 플라즈마 캐논 — 양팔로 버티다 발사 반동에 상체가 젖혀진다.
    if (name === 'chargeShoot') {
      const p = Math.min(1, swingHold / 0.62);
      const brace = easeOut(Math.min(1, p / 0.16));
      const kick = p < 0.2 ? 0 : Math.sin(Math.PI * Math.min(1, (p - 0.2) / 0.4));
      out.armRx = -1.62 + 0.12 * kick - 0.5 * (1 - brace);
      out.armRz = -0.08;
      out.armLx = -1.3 + 0.3 * kick;
      out.armLz = 0.26;
      out.bodyX = 0.06 - 0.34 * kick;
      out.headX = 0.04 - 0.18 * kick;
      out.legLx = -0.16 - 0.12 * kick;
      out.legRx = 0.16 + 0.12 * kick;
      out.twist = -0.08 * kick;
      return out;
    }
    // 초대형 워터밤 — 머리 위로 크게 젖혀 두 손으로 내던진다.
    if (name === 'bigThrow') {
      const p = Math.min(1, swingHold / 0.74);
      const wind = easeOut(Math.min(1, p / 0.42));
      const hurl = p < 0.42 ? 0 : easeOut(Math.min(1, (p - 0.42) / 0.18));
      const settle = p < 0.6 ? 0 : Math.min(1, (p - 0.6) / 0.4);
      out.armLx = -0.4 - 2.3 * wind + 2.7 * hurl - 2.2 * settle;
      out.armLz = 0.2;
      out.armRx = -0.5 - 1.9 * wind + 2.2 * hurl - 1.8 * settle;
      out.armRz = -0.28;
      out.bodyX = -0.26 * wind + 0.42 * hurl - 0.3 * settle;
      out.headX = -0.24 * wind + 0.3 * hurl;
      out.legLx = -0.18 * wind + 0.2 * hurl;
      out.legRx = 0.18 * wind - 0.2 * hurl;
      out.twist = 0.2 * wind - 0.24 * hurl;
      return out;
    }
    if (name === 'punchL' || name === 'punchR') {
      const p = Math.min(1, swingHold / 0.24);
      const jab = p < 0.42 ? easeOut(p / 0.42) : 1 - easeOut((p - 0.42) / 0.58);
      const left = name === 'punchL';
      if (left) {
        out.armLx = -0.2 - 1.75 * jab;
        out.armLz = 0.18 - 0.04 * jab;
        out.armRx = -0.5 + 0.12 * jab;
        out.armRz = -0.34;
      } else {
        out.armRx = -0.2 - 1.75 * jab;
        out.armRz = -0.18 + 0.04 * jab;
        out.armLx = -0.5 + 0.12 * jab;
        out.armLz = 0.34;
      }
      out.twist = (left ? 1 : -1) * 0.13 * jab;
      out.bodyX = 0.1 * jab;
      out.headX = 0.05;
      out.legLx = left ? -0.1 : 0.1;
      out.legRx = -out.legLx;
      return out;
    }
    if (name === 'shoot') {
      const p = Math.min(1, swingHold / 0.3);
      const kick = Math.sin(Math.PI * Math.min(1, p * 1.5)) * 0.32;
      out.armRx = -1.44;
      out.armRz = -0.12;
      out.armLx = -1.0;
      out.armLz = 0.3;
      out.bodyX = 0.05 - kick * 0.16;
      out.headX = 0.02;
      out.twist = -0.1;
      return out;
    }
    if (name === 'throw') {
      const p = Math.min(1, swingHold / 0.44);
      const arm = p < 0.45 ? -0.3 - 1.8 * easeOut(p / 0.45) : -2.1 + 3.0 * easeOut((p - 0.45) / 0.55);
      out.armLx = arm;
      out.armLz = 0.16;
      out.armRx = -0.3 + (p > 0.5 ? 0.2 : 0);
      out.armRz = -0.3;
      out.bodyX = p < 0.45 ? -0.16 : 0.16;
      out.headX = -0.04;
      out.twist = p < 0.45 ? 0.2 : -0.22;
      out.legLx = p < 0.45 ? 0.1 : -0.12;
      out.legRx = -out.legLx;
      return out;
    }
    if (name === 'drink') {
      out.armRx = track(actionTime, DRINK.armRx);
      out.armRz = track(actionTime, DRINK.armRz);
      out.headX = track(actionTime, DRINK.headX);
      out.headY = track(actionTime, DRINK.headY);
      out.headZ = track(actionTime, DRINK.headZ);
      out.bodyX = track(actionTime, DRINK.bodyX);
      out.armLx = -0.08 + Math.sin(t * 2.2) * 0.05;
      out.armLz = 0.22;
      return out;
    }
    if (name === 'offer') {
      out.armRx = -1.5;
      out.armRz = 0.12;
      out.armLx = -0.2;
      out.headX = -0.04;
      out.bodyX = 0.04;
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

  // 기를 모으는 동안 도구에 붙는 빛 — 오함마·주먹 오라·총구 응축·물빛.
  function applyChargeFx(t, name) {
    const p = Math.max(0, Math.min(1, chargePower));
    const live = p > 0.015 && name !== 'drink' && name !== 'offer';
    const pulse = 0.82 + Math.sin(t * (9 + p * 16)) * 0.18;
    // 오함마
    if (sledge.visible) {
      const grow = (0.9 + p * 0.3) * (1 + Math.sin(t * 11) * 0.02 * p);
      sledge.scale.setScalar(grow);
      sledge.rotation.x = -0.1 - p * 0.18;
      sledgeAura.material.opacity = live ? 0.22 + p * 0.5 : 0;
      sledgeAura.scale.setScalar((0.42 + p * 0.42) * pulse);
      sledgeEdgeMat.color.setRGB(1, 0.42 + 0.4 * p, 0.1 + 0.34 * p);
    }
    // 주먹
    for (const aura of fistAuras) {
      const on = live && gear === 'fist';
      aura.visible = on;
      if (on) {
        aura.material.opacity = 0.45 + p * 0.55;
        aura.scale.setScalar((0.26 + p * 0.62) * pulse);
      }
    }
    // 블라스터 총구
    const muzzleOn = live && gear === 'blaster';
    muzzleCore.material.opacity = muzzleOn ? 0.55 + p * 0.45 : 0;
    muzzleCore.scale.setScalar(muzzleOn ? (0.45 + p * 2.4) * pulse : 0.4);
    muzzleRing.material.opacity = muzzleOn ? 0.4 + p * 0.6 : 0;
    muzzleRing.scale.setScalar(muzzleOn ? (0.8 + p * 1.5) * pulse : 1);
    muzzleRing.rotation.z = t * (3 + p * 8);
    muzzleAura.visible = muzzleOn;
    if (muzzleOn) {
      muzzleAura.material.opacity = 0.4 + p * 0.55;
      muzzleAura.scale.setScalar((0.22 + p * 0.8) * pulse);
    }
    // 물풍선
    const balloonOn = live && gear === 'balloon';
    const grow = balloonOn ? 1 + p * 1.25 : 1;
    balloonBall.scale.set(grow, grow * 1.12, grow);
    balloonKnot.scale.setScalar(balloonOn ? 1 + p * 0.7 : 1);
    balloonKnot.position.y = -0.14 * (balloonOn ? 1 + p * 0.7 : 1);
    balloonAura.visible = balloonOn;
    if (balloonOn) {
      balloonAura.material.opacity = 0.3 + p * 0.55;
      balloonAura.scale.setScalar((0.3 + p * 1.1) * pulse);
    }
    // 캐릭터를 감싸는 빛 — 도구 색으로 번진다.
    chargeLight.intensity = live ? p * p * 2.4 : 0;
  }

  function update(dt, time, state) {
    const speed = state?.speed ?? 0;
    const name = state?.pose ?? 'idle';
    const actionTime = state?.actionTime ?? 0;
    setPoseState(name);
    poseHold += dt;
    walkPhase += dt * (5.4 + Math.min(4, speed * 1.2));
    const desired = targetsFor(name, time, speed, actionTime);
    // 들고 있는 도구에 따라 오른팔(혹은 왼팔) 자세를 덮어쓴다.
    const carry = gear === 'hammer' ? [-0.52, -0.46]
      : gear === 'blaster' ? [-0.78, -0.3]
      : gear === 'balloon' ? [-0.95, -0.34] : null;
    if (carry && name !== 'swing' && name !== 'drink' && name !== 'offer'
      && name !== 'punchL' && name !== 'punchR' && name !== 'shoot'
      && name !== 'throw' && name !== 'windup' && name !== 'sledge' && name !== 'uppercut'
      && name !== 'chargeShoot' && name !== 'bigThrow' && name !== 'chill') {
      const bob = name === 'walk' ? Math.sin(walkPhase) * 0.12 : Math.sin(time * 1.7) * 0.04;
      if (gear === 'balloon') {
        desired.armLx = carry[0] + bob;
        desired.armLz = -carry[1];
      } else {
        desired.armRx = carry[0] + bob;
        desired.armRz = carry[1];
      }
    }
    const rate = name === 'idle' ? 6 : 12;
    for (const key of Object.keys(rest)) {
      pose[key] = damp(pose[key], desired[key], rate, dt);
    }
    body.position.y = pose.bodyY;
    body.rotation.x = pose.bodyX * 0.5;
    torso.rotation.x = pose.bodyX * 0.45;
    head.rotation.x = pose.headX;
    head.rotation.y = pose.headY;
    head.rotation.z = pose.headZ;
    legs[0].rotation.x = pose.legLx;
    legs[1].rotation.x = pose.legRx;
    torso.rotation.y = pose.twist;
    arms[0].shoulder.rotation.x = pose.armLx;
    arms[0].shoulder.rotation.z = pose.armLz;
    arms[1].shoulder.rotation.x = pose.armRx;
    arms[1].shoulder.rotation.z = pose.armRz;

    const sledgeOn = gear === 'hammer' && chargePower > 0.02 && name !== 'drink' && name !== 'offer' && name !== 'chill';
    if (sledge.visible !== sledgeOn) sledge.visible = sledgeOn;
    const hammerVisible = gear === 'hammer' && !sledgeOn && name !== 'drink' && name !== 'offer' && name !== 'chill';
    if (hammer.visible !== hammerVisible) hammer.visible = hammerVisible;
    blaster.visible = gear === 'blaster' && name !== 'drink' && name !== 'offer' && name !== 'chill';
    balloonGear.visible = gear === 'balloon' && balloonHeld && name !== 'drink' && name !== 'offer' && name !== 'chill';

    // 냉풍 선풍기 — 열 식히기 자세일 때만 손에 들고 날개가 빠르게 돈다.
    const wantFan = name === 'chill';
    if (chillFan.visible !== wantFan) chillFan.visible = wantFan;
    if (wantFan) {
      fanRotor.rotation.z += dt * (36 + Math.sin(time * 3.1) * 5);
      fanRim.rotation.z = Math.sin(time * 2.2) * 0.05;
      fanGlow.material.opacity = 0.32 + Math.sin(time * 9) * 0.16;
      fanGlow.scale.setScalar(0.62 + Math.sin(time * 9) * 0.08);
      for (const puff of fanMist) {
        const phase = (time * 1.45 + puff.userData.seed) % 1;
        puff.position.z = 0.14 + phase * 0.46;
        puff.position.x = Math.sin(phase * 6 + puff.userData.seed * 9) * 0.09 * phase;
        puff.position.y = 0.15 + Math.cos(phase * 5 + puff.userData.seed * 7) * 0.07 * phase;
        const size = 0.16 + phase * 0.36;
        puff.scale.set(size, size, 1);
        puff.material.opacity = Math.sin(Math.PI * Math.min(1, phase * 1.05)) * 0.52;
      }
    } else {
      fanGlow.material.opacity = 0;
      for (const puff of fanMist) puff.material.opacity = 0;
    }
    applyChargeFx(time, name);
    if (name === 'swing' || name === 'punchL' || name === 'punchR' || name === 'shoot' || name === 'throw'
      || name === 'sledge' || name === 'uppercut' || name === 'chargeShoot' || name === 'bigThrow') swingHold += dt;

    const wantCup = name === 'drink' || name === 'offer';
    if (wantCup !== cupVisible) {
      cupVisible = wantCup;
      cup.visible = wantCup;
    }
    if (wantCup) {
      // 앞발 위치를 몸통 좌표로 환산해, 컵이 항상 손에 붙어 있게 한다.
      arms[1].paw.updateWorldMatrix(true, false);
      arms[1].paw.getWorldPosition(pawPoint);
      torso.worldToLocal(pawPoint);
      cupInHand.copy(pawPoint).add(HAND_OFFSET);
      if (name === 'drink') {
        const near = track(actionTime, DRINK.cup);
        cup.position.lerpVectors(cupInHand, cupAtMouth, near);
        cupTilt.value = track(actionTime, DRINK.tilt);
        cup.rotation.set(-cupTilt.value, 0.12, track(actionTime, DRINK.roll));
      } else {
        cup.position.copy(cupInHand);
        cupTilt.value = 0.16;
        cup.rotation.set(-cupTilt.value, 0.12, 0.05 * cupTilt.value);
      }
      steamGroup.rotation.x = cupTilt.value;
      for (const sprite of steam) {
        const phase = (time * 0.52 + sprite.userData.seed) % 1;
        sprite.position.y = 0.02 + phase * 0.28;
        sprite.position.x = Math.sin(phase * 5.2 + sprite.userData.seed * 9) * 0.04 * phase;
        sprite.position.z = Math.cos(phase * 4.4 + sprite.userData.seed * 7) * 0.022 * phase;
        const size = 0.06 + phase * 0.13;
        sprite.scale.set(size, size * 1.3, 1);
        sprite.material.opacity = Math.sin(Math.PI * Math.min(1, phase * 1.12)) * 0.62;
      }
    }

    // 목도리 끝자락이 걸음에 맞춰 살짝 흔들린다
    tail.rotation.x = Math.sin(time * (name === 'walk' ? 8 : 2.2)) * 0.1;
    scarf.rotation.z = Math.sin(time * 1.4) * 0.02;
    // 눈 깜빡임 · 커피를 마실 때는 눈을 지그시 감는다
    const blink = Math.sin(time * 0.7 + 1.3);
    const sip = name === 'drink' ? track(actionTime, DRINK.sip) : 0;
    const eyeOpen = blink > 0.985 ? 0.2 : 1.05;
    const eyeY = eyeOpen * (1 - sip) + 0.22 * sip;
    for (const eye of eyes) eye.scale.y = eyeY;
  }

  return {
    root,
    update,
    parts: { torso, head, cup, sledge, hammer, blaster, balloonGear, chillFan, fanRotor },
    setPose: setPoseState,
    getPose: () => ({ ...pose, name: poseName }),
    sledgeVisible: () => sledge.visible,
    sledgeScale: () => sledge.scale.x,
    auraVisible: () => sledgeAura.material.opacity > 0.05 || fistAuras.some(a => a.visible) || muzzleCore.material.opacity > 0.05 || balloonAura.visible,
    setGear(next) {
      gear = next ?? 'none';
      if (gear !== 'hammer') swingHold = 0;
      hammer.visible = gear === 'hammer';
      blaster.visible = gear === 'blaster';
      balloonGear.visible = gear === 'balloon' && balloonHeld;
    },
    // 기 모으기 세기(0~1) — 오함마 크기·오라·총구 응축이 함께 자란다.
    setChargePower(power, tool = gear) {
      chargePower = Math.max(0, Math.min(1, power || 0));
      if (tool === 'hammer') chargeLight.color.setHex(0xffa445);
      else if (tool === 'fist') chargeLight.color.setHex(0xff6a34);
      else if (tool === 'blaster') chargeLight.color.setHex(0x62ffcf);
      else if (tool === 'balloon') chargeLight.color.setHex(0x5cb8ff);
      if (chargePower <= 0.001) {
        sledge.visible = false;
        for (const aura of fistAuras) aura.visible = false;
        muzzleCore.material.opacity = 0;
        muzzleRing.material.opacity = 0;
        muzzleAura.visible = false;
        balloonAura.visible = false;
        chargeLight.intensity = 0;
      }
      return chargePower;
    },
    getChargePower: () => chargePower,
    setHammer(on) {
      this.setGear(on ? 'hammer' : 'none');
    },
    setBalloonHeld(held) {
      balloonHeld = Boolean(held);
      balloonGear.visible = gear === 'balloon' && balloonHeld;
    },
    pawWorld(side = 1, out = new THREE.Vector3()) {
      const arm = arms[side] ?? arms[1];
      arm.paw.updateWorldMatrix(true, false);
      arm.paw.getWorldPosition(out);
      return out;
    },
    swing(nextPose = 'swing') {
      swingHold = 0;
      poseName = nextPose;
      poseHold = 0;
    },
  };
}
