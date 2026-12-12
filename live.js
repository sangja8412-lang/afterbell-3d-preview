/* ------------------------------------------------------------------ *
 *  장마감 대기실 — 실시간 동시접속 · 난투 · 머리 위 말풍선
 *
 *  같은 종목방(IREN·SOXL·TSLA)에 들어와 있는 사람끼리만 서로 보인다.
 *  작은 성당과 같은 Firebase Realtime Database(Spark, $0)를 쓰되
 *  데이터는 afterbell-presence / afterbell-hits 아래에만 둔다.
 *
 *  - afterbell-presence/{room}/{playerId} : 닉네임·위치·방향·도구·공간
 *  - afterbell-hits/{room}/{hitId}        : 때린 사람 → 맞은 사람 한 방
 * ------------------------------------------------------------------ */

import { createCapybara } from './character.js?v=20261213a';
import { sfx } from './audio.js?v=20261213a';
import { chatIdentity } from './chat.js?v=20261213a';
import { blockUser, isBlocked } from './safety.js?v=20261213a';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAGpy_dxNeLMh2tUDCT6-sxjhaz32r1hbQ',
  authDomain: 'little-chapel-live.firebaseapp.com',
  databaseURL: 'https://little-chapel-live-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'little-chapel-live',
  storageBucket: 'little-chapel-live.firebasestorage.app',
  messagingSenderId: '821099455414',
  appId: '1:821099455414:web:52ae39ebdab0827a4e9717',
};

const SDK_SOURCES = [
  ['https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js'],
  ['https://cdn.jsdelivr.net/npm/firebase@10.14.1/firebase-app.js',
    'https://cdn.jsdelivr.net/npm/firebase@10.14.1/firebase-database.js'],
];

const PRESENCE = 'afterbell-presence';
const HITS = 'afterbell-hits';
const ROOM_TITLE = { IREN: '아이렌 방', SOXL: '반도체 방', TSLA: '테슬라 방' };
const MAX_PEERS = 14;
const BUBBLE_CHAT_MS = 5600;
const SEND_GAP = 120;
const HEARTBEAT = 4500;

// 맞았을 때 터지는 말 — 도구마다 다르게.
const EMOTES = {
  fist: ['으악!', '얼얼해!', '퍽!', '아야!'],
  hammer: ['손절각?!', '오함마?!', '으악!', '뼈 소리 났어'],
  blaster: ['피융!', '플라즈마?!', '따끔해!'],
  balloon: ['물타기!', '젖었어!', '참교육!'],
};
// 때린 사람 화면에 뜨는 한마디
const HIT_WORDS = {
  fist: ['퍽!', '정권!', '얼굴이 아니라 마음이 아파'],
  hammer: ['손절각!', '오함마 강타!', '존버의 맛!'],
  blaster: ['피융!', '명중!', '플라즈마 한 발!'],
  balloon: ['물타기!', '첨벙!', '워터밤!'],
};
const TOOL_ICON = { fist: '👊', hammer: '🔨', blaster: '🔫', balloon: '💧' };
const TOOL_NAME = { fist: '주먹', hammer: '망치', blaster: '블라스터', balloon: '물풍선' };

const now = () => performance.now();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const rand = (a, b) => a + Math.random() * (b - a);

function colorOf(text) {
  let hash = 0;
  for (let i = 0; i < String(text).length; i += 1) hash = (hash * 31 + String(text).charCodeAt(i)) >>> 0;
  return 'hsl(' + (hash % 360) + ' 68% 72%)';
}

async function loadSdk() {
  let last;
  for (const [appUrl, dbUrl] of SDK_SOURCES) {
    try {
      return await Promise.all([import(appUrl), import(dbUrl)]);
    } catch (error) {
      last = error;
    }
  }
  throw last;
}

/* ------------------------------ 이름표 스프라이트 ------------------------------ */

function makeTagSprite(THREE, name, tint) {
  const canvas = document.createElement('canvas');
  const width = 512;
  const height = 148;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const draw = (text) => {
    ctx.clearRect(0, 0, width, height);
    const font = '600 58px "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';
    ctx.font = font;
    const w = Math.min(width - 24, ctx.measureText(text).width + 68);
    const x = (width - w) / 2;
    ctx.beginPath();
    ctx.roundRect(x, 20, w, 96, 40);
    ctx.fillStyle = 'rgba(9, 20, 26, 0.78)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = tint;
    ctx.stroke();
    ctx.font = font;
    ctx.fillStyle = '#f3fbff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, 68);
  };
  draw(name);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.55, 0.45, 1);
  sprite.renderOrder = 30;
  sprite.userData.setText = (text) => {
    draw(text);
    texture.needsUpdate = true;
    sprite.scale.set(clamp(1.55 * (text.length / 8 + 0.55), 1.3, 2.4), 0.45, 1);
  };
  return sprite;
}

/* ------------------------------ 원격 캐릭터 ------------------------------ */

function buildAvatar(THREE, { name, tint }) {
  const capy = createCapybara(THREE);
  capy.root.scale.setScalar(0.92);
  const root = new THREE.Group();
  root.add(capy.root);

  // 발밑 링 — 누구인지 색으로 구분한다.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.55, 28),
    new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  root.add(ring);

  const tag = makeTagSprite(THREE, name, tint);
  tag.position.y = 1.72;
  root.add(tag);

  return {
    root,
    capy,
    ring,
    tag,
    x: 0,
    z: 0,
    yaw: 0,
    pose: 'idle',
    tool: 'none',
    space: 0,
    name,
    tint,
  };
}

/* ------------------------------ 말풍선 ------------------------------ */

function createBubbles(THREE, camera) {
  const layer = document.querySelector('#bubbles');
  const items = new Map();
  const vector = new THREE.Vector3();

  function element(key) {
    const el = document.createElement('div');
    el.className = 'speech';
    el.dataset.key = key;
    el.innerHTML = '<b class="speech-who"></b><span class="speech-text"></span><i class="speech-tail" aria-hidden="true"></i>';
    layer.append(el);
    return el;
  }

  function show(key, { name, text, getPos, seconds = BUBBLE_CHAT_MS, tone = '', tag = '' }) {
    if (!layer) return;
    let item = items.get(key);
    if (!item) {
      item = { el: element(key), key };
      items.set(key, item);
    }
    item.getPos = getPos;
    item.until = now() + seconds;
    item.text = String(text);
    item.el.dataset.tone = tone;
    item.el.classList.toggle('tag', tag === 'tag');
    item.el.classList.add('alive');
    item.el.querySelector('.speech-who').textContent = name || '';
    item.el.querySelector('.speech-who').style.color = colorOf(name || '개미');
    item.el.querySelector('.speech-who').hidden = !name;
    item.el.querySelector('.speech-text').textContent = item.text;
    item.born = now();
  }

  function hide(key) {
    const item = items.get(key);
    if (!item) return;
    item.el.classList.remove('alive');
    item.until = 0;
  }

  function update() {
    if (!layer) return;
    // 투영 기준은 화면(innerHeight)이 아니라 말풍선 레이어 자신의 크기다.
    // 키보드가 올라와 #app이 줄거나 위로 밀리면 레이어도 같이 따라간다.
    const width = layer.clientWidth || innerWidth;
    const height = layer.clientHeight || innerHeight;
    for (const [key, item] of items) {
      const age = now() - (item.born || 0);
      const left = (item.until || 0) - now();
      if (left <= 0 && age > 400) {
        item.el.classList.remove('alive');
        if (age > 900) {
          item.el.remove();
          items.delete(key);
        }
        continue;
      }
      const pos = item.getPos?.();
      if (!pos) { item.el.classList.remove('alive'); continue; }
      vector.set(pos.x, pos.y ?? 1.95, pos.z).project(camera);
      const behind = vector.z > 1;
      let x = (vector.x * 0.5 + 0.5) * width;
      let y = (-vector.y * 0.5 + 0.5) * height;
      if (behind) { x = width - x; y = height - 20; }
      const marginX = Math.min(140, width * 0.34);
      const clampedX = clamp(x, marginX, width - marginX);
      // 위쪽은 상단 HUD(방 전환 바)를 피해 — 화면이 아주 짧아질 때만 여백을 더 줄인다.
      const topGap = Math.min(92, Math.max(48, height - 120));
      const clampedY = clamp(y, topGap, Math.max(topGap + 20, height - 96));
      const edge = clampedX !== x || clampedY !== y || behind;
      const dist = pos.distance ? pos.distance(camera.position) : camera.position.distanceTo(new THREE.Vector3(pos.x, 1.9, pos.z));
      const scale = clamp(1.16 - dist * 0.035, 0.78, 1.08) * (edge ? 0.92 : 1);
      item.el.style.transform = 'translate(-50%, -100%) translate(' + Math.round(clampedX) + 'px, ' + Math.round(clampedY) + 'px) scale(' + scale.toFixed(2) + ')';
      item.el.style.left = '0px';
      item.el.style.top = '0px';
      item.el.classList.toggle('edge', edge);
      item.el.style.opacity = left <= 0 ? String(clamp(1 + left / 400, 0, 1)) : '1';
    }
  }

  return { show, hide, update, has: (key) => items.has(key) };
}

/* ------------------------------ 본체 ------------------------------ */

export function startLive(ctx) {
  const { THREE, scene, camera, player } = ctx;
  const me = chatIdentity();
  const bubbles = createBubbles(THREE, camera);

  const state = {
    room: ctx.getMarket(),
    ready: false,
    connected: false,
    db: null,
    dbMod: null,
    peers: new Map(),
    avatars: new Map(),
    seenHits: new Set(),
    lastSend: 0,
    lastSig: '',
    lastBeat: 0,
    lastPrune: 0,
    count: 1,
    combo: 0,
    comboT: 0,
    lastPresence: null,
  };

  const myPos = () => ({ x: player.x, z: player.z });

  /* --- 작은 반짝임·충격 연출 --------------------------------------- */

  const bursts = [];
  const sparkGeo = new THREE.IcosahedronGeometry(0.09, 0);
  const colors = { fist: 0xffd27a, hammer: 0xffa04a, blaster: 0x74ffe0, balloon: 0x6cc6ff };

  function burst(x, y, z, tool = 'fist', power = 1) {
    const color = colors[tool] ?? 0xffd27a;
    const count = Math.round(7 + power * 7);
    for (let i = 0; i < count; i += 1) {
      const mesh = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, toneMapped: false }));
      mesh.position.set(x + rand(-0.2, 0.2), y + rand(-0.1, 0.4), z + rand(-0.2, 0.2));
      const angle = rand(0, Math.PI * 2);
      const speed = rand(1.4, 3.4) * (0.7 + power * 0.5);
      mesh.userData.v = new THREE.Vector3(Math.cos(angle) * speed, rand(0.6, 3.0), Math.sin(angle) * speed);
      mesh.userData.life = rand(0.34, 0.62);
      mesh.userData.age = 0;
      scene.add(mesh);
      bursts.push(mesh);
    }
    // 바닥에 퍼지는 링
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.3, 26),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.05, z);
    ring.userData.isRing = true;
    ring.userData.age = 0;
    ring.userData.life = 0.42;
    ring.userData.grow = 4.2;
    scene.add(ring);
    bursts.push(ring);
    if (burst.length > 220) {
      const extra = bursts.shift();
      scene.remove(extra);
    }
  }

  function updateBursts(dt) {
    for (let i = bursts.length - 1; i >= 0; i -= 1) {
      const mesh = bursts[i];
      mesh.userData.age += dt;
      const t = mesh.userData.age / mesh.userData.life;
      if (t >= 1) {
        scene.remove(mesh);
        if (mesh.material) mesh.material.dispose?.();
        bursts.splice(i, 1);
        continue;
      }
      if (mesh.userData.isRing) {
        mesh.scale.setScalar(1 + t * mesh.userData.grow);
        mesh.material.opacity = 0.8 * (1 - t);
      } else {
        mesh.userData.v.y -= 7.4 * dt;
        mesh.position.addScaledVector(mesh.userData.v, dt);
        mesh.material.opacity = 1 - t;
        mesh.scale.setScalar(1 - t * 0.55);
      }
    }
  }

  /* --- 원격 캐릭터 붙이고 떼기 ------------------------------------- */

  function addAvatar(peer) {
    if (state.avatars.has(peer.id) || state.avatars.size >= MAX_PEERS) return;
    const tint = colorOf(peer.name);
    const avatar = buildAvatar(THREE, { name: peer.name, tint });
    avatar.x = peer.x;
    avatar.z = peer.z;
    avatar.yaw = peer.yaw;
    avatar.root.position.set(peer.x, 0, peer.z);
    avatar.root.rotation.y = peer.yaw;
    avatar.root.visible = false;
    scene.add(avatar.root);
    state.avatars.set(peer.id, avatar);
    popIn(avatar);
  }

  function popIn(avatar) {
    avatar.root.scale.setScalar(0.02);
    avatar.grow = 0;
  }

  function removeAvatar(id) {
    const avatar = state.avatars.get(id);
    if (!avatar) return;
    scene.remove(avatar.root);
    avatar.root.traverse((object) => {
      object.geometry?.dispose?.();
      if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose?.());
      else object.material?.dispose?.();
    });
    state.avatars.delete(id);
    bubbles.hide(id);
    bubbles.hide(id + ':dmg');
  }

  /* --- 접속 상태 ---------------------------------------------------- */

  function signature() {
    const p = myPos();
    const space = ctx.getSpace() === 'rest' ? 1 : 0;
    return [
      Math.round(p.x * 8), Math.round(p.z * 8), Math.round((ctx.getYaw() || 0) * 10),
      space, ctx.isToolOn() ? ctx.getTool() : 'none', ctx.getSpeed() > 0.4 ? 1 : 0, me.name,
    ].join('|');
  }

  function presenceNode(room = state.room) {
    return PRESENCE + '/' + room + '/' + me.id;
  }

  function flush(force = false) {
    if (!state.ready || !state.db || !state.dbMod) return;
    if (!state.connected && !force) return;
    const t = now();
    const sig = signature();
    if (!force && sig === state.lastSig && t - state.lastBeat < HEARTBEAT) return;
    if (!force && t - state.lastSend < SEND_GAP) return;
    state.lastSig = sig;
    state.lastSend = t;
    state.lastBeat = t;
    const p = myPos();
    state.dbMod.set(state.dbMod.ref(state.db, presenceNode()), {
      n: me.name.slice(0, 20),
      x: Math.round(p.x * 100) / 100,
      z: Math.round(p.z * 100) / 100,
      f: Math.round((ctx.getYaw() || 0) * 1000) / 1000,
      s: ctx.getSpace() === 'rest' ? 1 : 0,
      k: ctx.isToolOn() ? ctx.getTool() : 'none',
      w: ctx.getSpeed() > 0.4 ? 1 : 0,
      t: Date.now(),
    }).catch(() => {});
  }

  function armDisconnect() {
    if (!state.ready || !state.dbMod) return;
    const { ref, onDisconnect } = state.dbMod;
    if (state.hook) { try { state.hook.cancel(); } catch { /* gone */ } state.hook = null; }
    state.hook = onDisconnect(ref(state.db, presenceNode()));
    state.hook.remove().then((hook) => { state.hook = hook; }).catch(() => {});
  }

  function listen() {
    if (!state.ready || !state.dbMod) return;
    const { ref, onValue } = state.dbMod;
    if (state.offRoom) { try { state.offRoom(); } catch { /* gone */ } }
    state.offRoom = onValue(ref(state.db, PRESENCE + '/' + state.room), (snap) => {
      applyPeers(snap.val() || {});
    }, () => {});
  }

  function applyPeers(value) {
    state.lastPresence = value || {};
    const fresh = new Map();
    for (const [id, entry] of Object.entries(value)) {
      if (!entry || typeof entry !== 'object') continue;
      if (id === me.id) continue;
      // 차단한 사용자는 캐릭터·이름표·목록에서도 바로 사라진다.
      if (isBlocked(id, entry.n)) continue;
      fresh.set(id, {
        id,
        name: String(entry.n || '지나가는 개미').slice(0, 20),
        x: Number(entry.x) || 0,
        z: Number(entry.z) || 0,
        yaw: Number(entry.f) || 0,
        space: Number(entry.s) ? 1 : 0,
        tool: String(entry.k || 'none'),
        walking: Number(entry.w) === 1,
        t: Number(entry.t) || 0,
        seen: now(),
      });
    }
    // 사라진 사람 정리
    for (const id of [...state.peers.keys()]) {
      if (!fresh.has(id)) {
        state.peers.delete(id);
        removeAvatar(id);
      }
    }
    const comes = [];
    for (const [id, peer] of fresh) {
      const before = state.peers.get(id);
      state.peers.set(id, peer);
      if (!before) comes.push(peer);
      const avatar = state.avatars.get(id);
      if (avatar) {
        avatar.target = { x: peer.x, z: peer.z };
        avatar.space = peer.space;
        avatar.tool = peer.tool;
        if (avatar.name !== peer.name) {
          avatar.name = peer.name;
          avatar.tag.userData.setText(peer.name);
        }
      } else {
        addAvatar(peer);
        const created = state.avatars.get(id);
        if (created) created.target = { x: peer.x, z: peer.z };
      }
    }
    for (const peer of comes) {
      if (peer.id !== me.id) bubbles.show('join:' + peer.id, {
        name: '',
        text: '👋 ' + peer.name + ' 님이 들어왔어요',
        getPos: () => ({ x: peer.x, y: 1.95, z: peer.z }),
        seconds: 2600,
        tone: 'join',
      });
    }
    state.count = fresh.size + 1;
    paintRoster();
  }

  /* --- 접속자 목록 -------------------------------------------------- */

  const presenceEl = document.querySelector('#presence');
  const rosterEl = document.querySelector('#roster');

  function paintRoster() {
    if (presenceEl && state.ready) {
      document.documentElement.dataset.livePresence = '1';
      presenceEl.textContent = state.count <= 1 ? '혼자 존버 중' : state.count + '명 함께';
      presenceEl.classList.toggle('multi', state.count > 1);
    }
    if (!rosterEl) return;
    rosterEl.replaceChildren();
    const head = document.createElement('li');
    head.className = 'roster-me';
    head.innerHTML = '<span class="roster-dot" style="--c:' + colorOf(me.name) + '"></span>'
      + '<b>나 · ' + me.name + '</b><em>' + (ctx.getSpace() === 'rest' ? '쉬는 공간' : '부수는 방') + '</em>';
    rosterEl.append(head);
    for (const peer of state.peers.values()) {
      const item = document.createElement('li');
      const icon = peer.tool !== 'none' ? TOOL_ICON[peer.tool] || '' : '🙂';
      const where = peer.space ? '쉬는 공간' : '부수는 방';
      const stale = Date.now() - peer.t > 30000;
      item.className = 'roster-peer' + (stale ? ' stale' : '');
      item.innerHTML = '<span class="roster-dot" style="--c:' + colorOf(peer.name) + '"></span>'
        + '<b></b><em></em>';
      item.querySelector('b').textContent = peer.name;
      item.querySelector('em').textContent = icon + ' ' + (peer.tool !== 'none' ? TOOL_NAME[peer.tool] || '' : '맨손') + ' · ' + where;
      const blockBtn = document.createElement('button');
      blockBtn.type = 'button';
      blockBtn.className = 'roster-block';
      blockBtn.textContent = '차단';
      blockBtn.setAttribute('aria-label', peer.name + ' 님 차단');
      blockBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        blockUser({ id: peer.id, name: peer.name });
      });
      item.append(blockBtn);
      rosterEl.append(item);
    }
    const note = document.createElement('li');
    note.className = 'roster-note';
    note.textContent = state.count <= 1
      ? '지금은 나뿐 — 친구에게 링크를 보내 함께 부숴요.'
      : '서로 때리면 넉백·스턴이 터져요. 도구를 들고 가까이 가 보세요!';
    rosterEl.append(note);
  }

  /* --- 난투: 때리기 ------------------------------------------------ */

  function peersHere() {
    const space = ctx.getSpace() === 'rest' ? 1 : 0;
    return [...state.peers.values()].filter((peer) => peer.space === space && Date.now() - peer.t < 20000)
      .map((peer) => ({ ...peer, liveX: state.avatars.get(peer.id)?.x ?? peer.x, liveZ: state.avatars.get(peer.id)?.z ?? peer.z }));
  }

  function nearest(x, z, radius) {
    let best = null;
    let bestDistance = radius;
    for (const peer of peersHere()) {
      const avatar = state.avatars.get(peer.id);
      const px = avatar ? avatar.x : peer.x;
      const pz = avatar ? avatar.z : peer.z;
      const distance = Math.hypot(px - x, pz - z);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { id: peer.id, name: peer.name, x: px, z: pz, distance };
      }
    }
    return best;
  }

  /** point 주변 radius 안의 사람들을 때린다. 때린 수를 돌려준다. */
  function hitAround(point, radius, { tool = 'hammer', power = 1 } = {}) {
    if (!point) return 0;
    let hits = 0;
    for (const peer of peersHere()) {
      const avatar = state.avatars.get(peer.id);
      const px = avatar ? avatar.x : peer.x;
      const pz = avatar ? avatar.z : peer.z;
      if (Math.hypot(px - point.x, pz - point.z) > radius) continue;
      const dx = px - player.x;
      const dz = pz - player.z;
      const length = Math.hypot(dx, dz) || 1;
      sendHit(peer, { dx: dx / length, dz: dz / length, tool, power });
      burst(px, 1.0, pz, tool, clamp(power, 0.4, 2.2));
      showDamage(peer.id, tool, power);
      hits += 1;
    }
    if (hits) {
      state.combo = now() - state.comboT < 2600 ? state.combo + hits : hits;
      state.comboT = now();
      const word = pickOne(HIT_WORDS[tool] || HIT_WORDS.hammer);
      bubbles.show('me:attack', {
        name: '',
        text: (state.combo > 1 ? state.combo + '연타! ' : '') + word,
        getPos: () => ({ x: player.x, y: 1.68, z: player.z }),
        seconds: 1200,
        tone: 'attack',
      });
      sfx.hitConfirm?.(tool);
    }
    return hits;
  }

  function showDamage(id, tool, power) {
    const base = { fist: 4, hammer: 7, blaster: 6, balloon: 5 }[tool] ?? 5;
    const damage = Math.max(1, Math.round(base * clamp(power, 0.35, 2.4) + rand(-1, 2)));
    const avatar = state.avatars.get(id);
    if (!avatar) return;
    bubbles.show(id + ':dmg', {
      name: '',
      text: '-' + damage + ' ' + (tool === 'balloon' ? '💦' : tool === 'blaster' ? '⚡' : '💥'),
      getPos: () => ({ x: avatar.x, y: 1.95, z: avatar.z }),
      seconds: 1100,
      tone: 'damage',
    });
  }

  function sendHit(peer, { dx, dz, tool, power }) {
    if (!state.ready || !state.dbMod) return;
    const { ref, push } = state.dbMod;
    const payload = {
      f: me.id,
      fn: me.name.slice(0, 20),
      to: peer.id,
      k: tool,
      p: Math.round(clamp(power, 0.2, 2.6) * 100) / 100,
      dx: Math.round(dx * 100) / 100,
      dz: Math.round(dz * 100) / 100,
      t: Date.now(),
    };
    push(ref(state.db, HITS + '/' + state.room), payload).catch(() => {});
  }

  /* --- 난투: 맞기 -------------------------------------------------- */

  function listenHits() {
    if (!state.ready || !state.dbMod) return;
    const { ref, query, limitToLast, onChildAdded } = state.dbMod;
    if (state.offHits) { try { state.offHits(); } catch { /* gone */ } }
    const hitsRef = query(ref(state.db, HITS + '/' + state.room), limitToLast(40));
    state.offHits = onChildAdded(hitsRef, (snap) => {
      const key = snap.key;
      if (state.seenHits.has(key)) return;
      state.seenHits.add(key);
      if (state.seenHits.size > 240) state.seenHits.clear();
      const value = snap.val() || {};
      if (value.to !== me.id || value.f === me.id) return;
      if (Date.now() - (Number(value.t) || 0) > 12000) return;
      const tool = String(value.k || 'hammer');
      const power = clamp(Number(value.p) || 1, 0.2, 2.6);
      const emote = pickOne(EMOTES[tool] || EMOTES.hammer);
      ctx.onHit?.({
        tool,
        power,
        dx: Number(value.dx) || 0,
        dz: Number(value.dz) || 0,
        from: String(value.fn || '누군가'),
        emote,
      });
      const p = myPos();
      burst(p.x, 1.15, p.z, tool, power);
      sfx.hurt?.(tool);
    }, () => {});
  }

  /** 오래된 타격 기록은 규칙이 허용하는 60초 뒤에 지운다. */
  async function prune(force = false) {
    if (!state.ready) return;
    const t = now();
    if (!force && t - state.lastPrune < 40000) return;
    state.lastPrune = t;
    const base = FIREBASE_CONFIG.databaseURL + '/' + HITS + '/' + state.room;
    try {
      const response = await fetch(base + '.json');
      if (!response.ok) return;
      const value = (await response.json()) || {};
      const nowMs = Date.now();
      for (const [key, entry] of Object.entries(value)) {
        if (nowMs - (Number(entry?.t) || nowMs) > 62000) {
          fetch(base + '/' + key + '.json', { method: 'DELETE' }).catch(() => {});
        }
      }
    } catch { /* 정리는 실패해도 된다 */ }
  }

  /* --- 원격 캐릭터 & 말풍선 갱신 ------------------------------------ */

  const clock = { t: 0 };

  function updateAvatars(dt) {
    clock.t += dt;
    const mySpace = ctx.getSpace() === 'rest' ? 1 : 0;
    for (const [id, avatar] of state.avatars) {
      const peer = state.peers.get(id);
      if (!peer) { removeAvatar(id); continue; }
      const here = peer.space === mySpace;
      avatar.root.visible = here;
      if (!here) {
        bubbles.hide(id);
        continue;
      }
      if (avatar.target) {
        const rate = 1 - Math.exp(-9 * dt);
        avatar.x += (avatar.target.x - avatar.x) * rate;
        avatar.z += (avatar.target.z - avatar.z) * rate;
      }
      let diff = peer.yaw - avatar.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      avatar.yaw += diff * (1 - Math.exp(-10 * dt));
      const distance = Math.hypot(avatar.target ? avatar.target.x - avatar.x : 0, avatar.target ? avatar.target.z - avatar.z : 0);
      const walking = distance > 0.08 || peer.walking;
      if (avatar.grow !== undefined && avatar.grow < 1) {
        avatar.grow = Math.min(1, avatar.grow + dt * 3.2);
        avatar.root.scale.setScalar(0.4 + 0.6 * avatar.grow);
      }
      avatar.root.position.set(avatar.x, 0, avatar.z);
      avatar.root.rotation.y = avatar.yaw;
      const pose = distance > 0.08 ? 'walk' : 'idle';
      avatar.capy.setGear(peer.tool && peer.tool !== 'none' ? peer.tool : 'none');
      avatar.capy.update(dt, clock.t, { pose, speed: walking ? 3 : 0, actionTime: 0 });
      avatar.ring.material.opacity = 0.5 + Math.sin(clock.t * 2 + avatar.x) * 0.12;
      avatar.tag.position.y = 1.72 + Math.sin(clock.t * 1.6 + avatar.z) * 0.02;
    }
    bubbles.update();
  }

  /** 검증·상호작용용: 화면 좌표 광선에 걸린 원격 캐릭터. */
  function pick(raycaster) {
    let best = null;
    for (const [id, avatar] of state.avatars) {
      if (!avatar.root.visible) continue;
      const hits = raycaster.intersectObject(avatar.root, true);
      if (!hits.length) continue;
      const distance = hits[0].distance;
      if (!best || distance < best.distance) best = { id, name: avatar.name, x: avatar.x, z: avatar.z, point: hits[0].point.clone(), distance };
    }
    return best;
  }

  /* --- 연결 -------------------------------------------------------- */

  async function connect() {
    try {
      const [appMod, dbMod] = await loadSdk();
      state.dbMod = dbMod;
      const firebaseApp = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);
      state.db = dbMod.getDatabase(firebaseApp);
      state.ready = true;
      dbMod.onValue(dbMod.ref(state.db, '.info/connected'), (snap) => {
        state.connected = snap.val() === true;
        if (state.connected) {
          armDisconnect();
          listen();
          listenHits();
          flush(true);
          prune(true);
          paintRoster();
        }
      });
      document.documentElement.dataset.livePresence = '1';
    } catch (error) {
      state.ready = false;
      console.warn('[afterbell] 동시접속 연결에 실패했어요.', error);
    }
  }

  function setRoom(next) {
    if (!ROOM_TITLE[next] || next === state.room) return;
    const old = state.room;
    state.room = next;
    if (state.ready && state.dbMod) {
      const { ref, remove } = state.dbMod;
      if (state.hook) { try { state.hook.cancel(); } catch { /* gone */ } state.hook = null; }
      remove(ref(state.db, presenceNode(old))).catch(() => {});
    }
    for (const id of [...state.avatars.keys()]) removeAvatar(id);
    state.peers.clear();
    state.count = 1;
    state.seenHits.clear();
    listen();
    listenHits();
    armDisconnect();
    flush(true);
    paintRoster();
  }

  function setNick(name) {
    me.name = name;
    flush(true);
    paintRoster();
  }

  /* --- 바깥에서 쓰는 API ------------------------------------------- */

  document.addEventListener('afterbell:chat', (event) => {
    const detail = event.detail || {};
    if (!detail.m) return;
    if (detail.t && Date.now() - detail.t > 15000) return;
    if (isBlocked(detail.s, detail.n)) return;
    if (detail.s === me.id) {
      bubbles.show('me', {
        name: '나 · ' + me.name,
        text: detail.m,
        getPos: () => ({ x: player.x, y: 1.68, z: player.z }),
        seconds: BUBBLE_CHAT_MS,
      });
      return;
    }
    const avatar = state.avatars.get(detail.s);
    if (avatar) {
      bubbles.show(detail.s, {
        name: detail.n || avatar.name,
        text: detail.m,
        getPos: () => ({ x: avatar.x, y: 1.95, z: avatar.z }),
        seconds: BUBBLE_CHAT_MS,
      });
    }
  });

  document.addEventListener('afterbell:nick', (event) => {
    if (event.detail?.name) setNick(event.detail.name);
  });

  // 차단·해제하면 캐릭터와 목록을 다시 그린다(마지막으로 받은 접속 정보 그대로).
  document.addEventListener('afterbell:blockchange', () => {
    applyPeers(state.lastPresence || {});
  });

  document.addEventListener('afterbell:space', (event) => {
    const detail = event.detail || {};
    if (detail.market && detail.market !== state.room) setRoom(detail.market);
    flush(true);
    paintRoster();
  });

  // 내 이름표 말풍선을 다른 사람이 3D에서도 볼 수 있도록: 내 캐릭터 위에도 잠깐 띄운다.
  paintRoster();
  connect();

  return {
    bubbles,
    hitAround,
    nearest,
    pick,
    setRoom,
    setNick,
    peersHere: () => [...state.peers.values()],
    count: () => state.count,
    connected: () => state.connected,
    avatars: () => [...state.avatars.values()].map((avatar) => ({
      name: avatar.name, x: Number(avatar.x.toFixed(2)), z: Number(avatar.z.toFixed(2)), yaw: Number(avatar.yaw.toFixed(2)),
      tool: avatar.tool, visible: avatar.root.visible,
    })),
    rosterPaint: paintRoster,
    update(dt) {
      flush();
      updateAvatars(dt);
      updateBursts(dt);
      prune();
    },
    /** 검증용 — 네트워크 없이도 말풍선을 띄워 본다. */
    say(key, name, text, pos) {
      bubbles.show(key, {
        name,
        text,
        getPos: () => pos || { x: player.x, y: 1.68, z: player.z },
        seconds: BUBBLE_CHAT_MS,
      });
    },
    myId: () => me.id,
    myName: () => me.name,
  };
}
