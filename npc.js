/* ------------------------------------------------------------------ *
 *  여의도 존버맨 — 아이렌 장투 전도사 NPC
 *
 *  정장에 선글라스, 서류가방을 든 카피바라가 방 안에 서 있다.
 *  가까이 가거나 콕 찍으면 말풍선으로 장투를 권한다. 때리면 튕기며
 *  "때려도 난 장투한다!"라고 받아친다. (이름은 '여의도 존버맨')
 * ------------------------------------------------------------------ */

import { createCapybara } from './character.js?v=20261203d';

const LINES = {
  IREN: [
    '아이렌은 장투해야 합니다.',
    '단기 흔들림에 팔면 안 됩니다, 2030년까지 홀딩!',
    '전력·데이터센터는 시간의 문제일 뿐입니다.',
    '오늘의 파란불은 내일의 빨간불일 뿐이죠.',
    '계좌를 안 열면 마음이 편합니다.',
    '손절? 제 사전에는 없는 단어입니다.',
    '여의도에서 30년 살았습니다. 존버는 제 직업입니다.',
    '아이렌은 AI 전력의 심장입니다. 심장은 쉽게 멈추지 않습니다.',
  ],
  SOXL: [
    '반도체는 사이클입니다. 사이클은 반드시 돌아옵니다.',
    'EUV 장비가 멈춰도 장투는 안 멈춥니다.',
    '웨이퍼는 한 장씩 쌓이지만 계좌는 한 번에 갑니다.',
    '반도체는 시간의 문제일 뿐입니다.',
  ],
  TSLA: [
    '테슬라는 차가 아니라 에너지 회사입니다.',
    '10년 뒤에 다시 이야기하죠.',
    '충전하듯 마음도 충전해야 오래 갑니다.',
    '오늘의 급락은 내일의 할인일 뿐입니다.',
  ],
};

const HIT_LINES = [
  '때려도 난 장투한다!',
  '아파도 홀딩!',
  '그 손가락으로 팔 수 있겠나!',
  '한 대 맞았다고 팔면 개미지!',
  '오함마로 때려도 2030년이면 웃는다!',
];
const GREET_LINES = [
  '어서 오세요. 오늘도 홀딩하셨죠?',
  '여의도 존버맨입니다. 장투 상담은 무료입니다.',
  '마음이 흔들릴 땐 이 방에서 서버나 때리세요.',
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function signTexture(THREE, title, sub) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101c24';
  ctx.fillRect(0, 0, 512, 256);
  const gradient = ctx.createLinearGradient(0, 0, 512, 256);
  gradient.addColorStop(0, 'rgba(255, 214, 130, 0.22)');
  gradient.addColorStop(1, 'rgba(120, 240, 210, 0.12)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#f7d27a';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b8';
  ctx.font = '700 74px "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';
  ctx.fillText(title, 256, 118);
  ctx.fillStyle = '#9ff0dc';
  ctx.font = '600 40px "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';
  ctx.fillText(sub, 256, 190);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

export function createWalkNpc(THREE, { market = 'IREN', onSay } = {}) {
  const capy = createCapybara(THREE);
  capy.root.scale.setScalar(0.97);
  const root = new THREE.Group();
  root.add(capy.root);

  const suit = new THREE.MeshStandardMaterial({ color: 0x1d2a44, roughness: 0.52, metalness: 0.18 });
  const suitDark = new THREE.MeshStandardMaterial({ color: 0x131c2e, roughness: 0.6, metalness: 0.2 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.62 });
  const tie = new THREE.MeshStandardMaterial({ color: 0xc4342f, roughness: 0.55 });
  const lens = new THREE.MeshStandardMaterial({ color: 0x0b0f16, roughness: 0.16, metalness: 0.85 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf0c25c, roughness: 0.3, metalness: 0.9 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x5a3520, roughness: 0.58, metalness: 0.1 });

  const torso = capy.parts.torso;
  const head = capy.parts.head;

  // --- 정장 재킷 -------------------------------------------------------
  const jacket = new THREE.Mesh(new THREE.CapsuleGeometry(0.302, 0.2, 8, 20), suit);
  jacket.position.set(0, 0.08, 0);
  jacket.scale.set(1.03, 1, 0.96);
  torso.add(jacket);
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.03), suitDark);
    lapel.position.set(0.085 * side, 0.35, 0.235);
    lapel.rotation.z = 0.2 * side;
    lapel.rotation.x = -0.12;
    torso.add(lapel);
  }
  const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.28, 0.03), shirt);
  shirtFront.position.set(0, 0.34, 0.243);
  torso.add(shirtFront);
  const knot = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.06, 0.035), tie);
  knot.position.set(0, 0.42, 0.262);
  torso.add(knot);
  const tieBody = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.21, 0.028), tie);
  tieBody.position.set(0, 0.29, 0.262);
  torso.add(tieBody);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.018), gold);
  badge.position.set(-0.12, 0.34, 0.255);
  torso.add(badge);

  // --- 선글라스 --------------------------------------------------------
  const glasses = new THREE.Group();
  for (const side of [-1, 1]) {
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.062, 0.028), lens);
    glass.position.set(0.135 * side, 0.072, 0.238);
    glass.rotation.z = -0.06 * side;
    glasses.add(glass);
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.13), lens);
    temple.position.set(0.196 * side, 0.078, 0.17);
    glasses.add(temple);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.013, 0.02), gold);
  bridge.position.set(0, 0.084, 0.248);
  glasses.add(bridge);
  head.add(glasses);

  // --- 서류가방 --------------------------------------------------------
  const caseGroup = new THREE.Group();
  const caseBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.17, 0.075), leather);
  const caseHandle = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 8, 16), suitDark);
  caseHandle.position.y = 0.098;
  caseHandle.rotation.x = Math.PI / 2;
  const caseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.018, 0.08), gold);
  caseStripe.position.y = 0.02;
  caseGroup.add(caseBody, caseHandle, caseStripe);
  caseGroup.position.set(0.35, 0.16, 0.08);
  caseGroup.rotation.z = 0.08;
  torso.add(caseGroup);

  // --- 발밑 금빛 링 -----------------------------------------------------
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 32),
    new THREE.MeshBasicMaterial({ color: 0xf7d27a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.025;
  root.add(halo);

  // --- 옆에 세운 장투 팻말 ----------------------------------------------
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.0, 10), suitDark);
  post.position.set(0.72, 0.5, 0.12);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.5),
    new THREE.MeshBasicMaterial({ map: signTexture(THREE, '장투 전도사', '2030년까지 홀딩'), transparent: true, toneMapped: false }),
  );
  board.position.set(0.72, 1.18, 0.12);
  board.rotation.y = -0.32;
  root.add(post, board);

  // --- 이름표 -----------------------------------------------------------
  const nameCanvas = document.createElement('canvas');
  nameCanvas.width = 512;
  nameCanvas.height = 128;
  const nameCtx = nameCanvas.getContext('2d');
  nameCtx.font = '700 62px "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';
  nameCtx.textAlign = 'center';
  nameCtx.textBaseline = 'middle';
  nameCtx.fillStyle = 'rgba(10, 22, 30, 0.8)';
  nameCtx.beginPath();
  nameCtx.roundRect(26, 16, 460, 96, 40);
  nameCtx.fill();
  nameCtx.strokeStyle = '#f7d27a';
  nameCtx.lineWidth = 4;
  nameCtx.stroke();
  nameCtx.fillStyle = '#ffe9b8';
  nameCtx.fillText('여의도 존버맨', 256, 66);
  const nameTexture = new THREE.CanvasTexture(nameCanvas);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTexture, transparent: true, depthTest: false, depthWrite: false }));
  tag.scale.set(1.5, 0.37, 1);
  tag.position.y = 1.84;
  tag.renderOrder = 30;
  root.add(tag);

  const state = {
    x: 0,
    z: 0,
    yaw: 0,
    clock: 0,
    index: Math.floor(Math.random() * 8),
    lastSay: -9999,
    lastGreet: -9999,
    hop: -1,
    hopDuration: 0.62,
    spin: 0,
    said: 0,
    hits: 0,
    lastHitSay: -9999,
  };

  const say = (text, ms = 5200) => {
    state.lastSay = state.clock;
    state.said += 1;
    onSay?.(text, ms);
  };

  function nextLine() {
    const pool = LINES[market] || LINES.IREN;
    state.index = (state.index + 1) % pool.length;
    return pool[state.index];
  }

  function interact() {
    say(nextLine(), 5600);
    // 고개를 끄덕이며 팻말을 살짝 두드린다.
    board.rotation.z = 0.06;
    setTimeout(() => { board.rotation.z = 0; }, 260);
    return state.said;
  }

  function hit() {
    // 맞으면 언제든 폴짝 튀고 한 바퀴 돈다 — 근처에서 막 인사했더라도 반응은 보여 준다.
    state.hits += 1;
    state.hop = 0;
    state.spin = 0.5;
    // 받아치는 대사는 연타로 겹치지 않게 0.28초에 한 번만.
    if (state.clock - state.lastHitSay >= 0.28) {
      state.lastHitSay = state.clock;
      say(HIT_LINES[Math.floor(Math.random() * HIT_LINES.length)], 2600);
    }
    return true;
  }

  function place(x, z, yaw = 0) {
    state.x = x;
    state.z = z;
    state.yaw = yaw;
    root.position.set(x, 0, z);
    root.rotation.y = yaw;
  }

  function blocks(x, z, radius = 0.34) {
    return Math.hypot(x - state.x, z - state.z) < 0.6 + radius;
  }

  function update(dt, { playerX = 0, playerZ = 0 } = {}) {
    state.clock += dt;
    const distance = Math.hypot(playerX - state.x, playerZ - state.z);
    const t = state.clock;

    // 가까이 오면 천천히 이쪽으로 고개를 돌린다.
    const wantYaw = distance < 8 ? Math.atan2(playerX - state.x, playerZ - state.z) : state.yaw;
    let diff = wantYaw - root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    root.rotation.y += diff * (1 - Math.exp(-3.2 * dt));

    // 때리면 폴짝 튀어 오르며 한 바퀴 돈다.
    let hopY = 0;
    if (state.hop >= 0) {
      state.hop += dt;
      if (state.hop >= state.hopDuration) state.hop = -1;
      else hopY = Math.sin(Math.PI * (state.hop / state.hopDuration)) * 0.42;
    }
    if (state.spin > 0.001) {
      state.spin *= Math.exp(-4 * dt);
      capy.root.rotation.y = Math.sin(t * 26) * 0.28 * state.spin;
    } else {
      capy.root.rotation.y *= 0.9;
    }
    root.position.y = hopY;
    halo.material.opacity = 0.42 + Math.sin(t * 1.8) * 0.14;
    board.rotation.z = Math.sin(t * 1.4) * 0.012;
    tag.position.y = 1.84 + Math.sin(t * 1.2) * 0.03;

    capy.update(dt, t, { pose: 'idle', speed: 0, actionTime: 0 });

    // 다가오면 한 번 인사한다(같은 인사가 반복되지 않게 24초 간격).
    if (distance < 3.0 && t - state.lastGreet > 24 && t - state.lastSay > 6) {
      state.lastGreet = t;
      say(GREET_LINES[Math.floor(Math.random() * GREET_LINES.length)], 4200);
    }
    return { distance, talking: t - state.lastSay < 5.6 };
  }

  return {
    name: '여의도 존버맨',
    root,
    place,
    update,
    interact,
    hit,
    blocks,
    say,
    position: () => ({ x: state.x, z: state.z }),
    bubblePos: () => ({ x: state.x, y: 2.4, z: state.z }),
    chosenLine: () => (LINES[market] || LINES.IREN)[state.index],
    lines: () => [...(LINES[market] || LINES.IREN)],
    hitLines: () => [...HIT_LINES],
    setMarket(next) { market = next; state.index = 0; },
    get root_() { return root; },
    state,
  };
}
