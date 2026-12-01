// 방 상태 API 클라이언트.
// 운영/로컬 서버에서는 /api/room · /api/charging 을 쓰고,
// 정적 미리보기(GitHub Pages)에서는 같은 규칙을 브라우저 저장소로 재현한다.

const LEASE = 22000;
const PRESENCE = 18000;
const localKey = 'afterbell.room-state.v1';
let mode = 'auto';

// GitHub Pages 같은 정적 호스팅에는 /api 가 없다 — 처음부터 브라우저 저장소 모드로 간다.
if (typeof location !== 'undefined' && /(^|\.)github\.io$/.test(location.hostname)) mode = 'local';

function readState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(localKey) ?? '{}');
    return {
      seats: parsed.seats ?? {},
      spots: parsed.spots ?? {},
    };
  } catch {
    return { seats: {}, spots: {} };
  }
}

function writeState(state) {
  try {
    localStorage.setItem(localKey, JSON.stringify(state));
  } catch {}
}

function chargingList(state, room, visitor, now) {
  state.spots[room] = (state.spots[room] ?? []).filter(item => item.expires > now);
  return state.spots[room]
    .slice()
    .sort((a, b) => a.spot - b.spot)
    .map(item => ({ spot: item.spot, connected: item.connected ? 1 : 0, mine: item.visitor === visitor ? 1 : 0 }));
}

function localCharging({ room, visitor, action }) {
  const now = Date.now();
  const state = readState();
  const spots = (state.spots[room] = (state.spots[room] ?? []).filter(item => item.expires > now));
  const mine = spots.find(item => item.visitor === visitor);
  if (action === 'reserve' && !mine) {
    const used = new Set(spots.map(item => item.spot));
    let slot = 0;
    for (let i = 1; i <= 6; i++) if (!used.has(i)) { slot = i; break; }
    if (slot) spots.push({ spot: slot, visitor, connected: 0, expires: now + LEASE });
  } else if (action === 'connect' && mine) {
    mine.connected = 1;
    mine.expires = now + LEASE;
  } else if (action === 'release' && mine) {
    state.spots[room] = spots.filter(item => item !== mine);
  }
  writeState(state);
  return { charging: chargingList(state, room, visitor, now) };
}

function localRoom({ room, visitor, action }) {
  const now = Date.now();
  const state = readState();
  const seats = (state.seats[room] = state.seats[room] ?? {});
  for (const [key, seat] of Object.entries(seats)) {
    if (now - seat.seen > 60000) delete seats[key];
  }
  const mine = (seats[visitor] = {
    seen: now,
    sigh: action === 'sigh' ? now : Math.max(seats[visitor]?.sigh ?? 0, 0),
    coffee: seats[visitor]?.coffee ?? 0,
  });
  let sent = false;
  if (action === 'coffee') {
    const others = Object.entries(seats)
      .filter(([key, seat]) => key !== visitor && now - seat.seen <= PRESENCE)
      .sort((a, b) => b[1].seen - a[1].seen || (a[0] < b[0] ? -1 : 1));
    if (others.length) {
      others[0][1].coffee = Math.max(others[0][1].coffee ?? 0, now);
      sent = true;
    }
  }
  const spots = (state.spots[room] = (state.spots[room] ?? []).filter(item => item.expires > now));
  const own = spots.find(item => item.visitor === visitor);
  if (own) own.expires = now + LEASE;
  const present = Object.entries(seats).filter(([, seat]) => now - seat.seen <= PRESENCE);
  const sigh = present.reduce((best, [key, seat]) => (key !== visitor ? Math.max(best, seat.sigh ?? 0) : best), 0);
  writeState(state);
  return {
    count: present.length,
    coffee: mine.coffee ?? 0,
    sigh,
    sent,
    charging: chargingList(state, room, visitor, now),
  };
}

async function callServer(path, payload) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error('Unavailable');
  const type = response.headers.get('content-type') ?? '';
  if (!type.includes('application/json')) throw new Error('Not an API');
  return response.json();
}

export async function roomUpdate(payload) {
  if (mode === 'local') return localRoom(payload);
  try {
    const data = await callServer('/api/room', payload);
    mode = 'server';
    return data;
  } catch (error) {
    if (mode === 'server') throw error;
    mode = 'local';
    return localRoom(payload);
  }
}

export async function chargingUpdate(payload) {
  if (mode === 'local') return localCharging(payload);
  try {
    const data = await callServer('/api/charging', payload);
    mode = 'server';
    return data;
  } catch (error) {
    if (mode === 'server') throw error;
    mode = 'local';
    return localCharging(payload);
  }
}

export function roomMode() {
  return mode;
}
