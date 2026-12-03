// 아케이드 효과음 — 파일 없이 Web Audio API로 합성한다.
// 브라우저는 첫 제스처 전에는 소리를 못 내므로, 탭·키 입력에서 컨텍스트를 깨운다.

const MUTE_KEY = 'afterbell.sound';
let context;
let master;
let noiseBuffer;
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === 'off';
} catch {}

function ensure() {
  if (context !== undefined) return context;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) {
      context = null;
      return context;
    }
    context = new Audio();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.6;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 12;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.16;
    master.connect(limiter);
    limiter.connect(context.destination);
  } catch {
    context = null;
  }
  return context;
}

export function unlockAudio() {
  const ctx = ensure();
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
}

export function audioMuted() {
  return muted;
}

export function setMuted(next) {
  muted = Boolean(next);
  if (master && context) {
    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.setTargetAtTime(muted ? 0 : 0.6, context.currentTime, 0.02);
  }
  try {
    localStorage.setItem(MUTE_KEY, muted ? 'off' : 'on');
  } catch {}
  if (!muted) unlockAudio();
}

export function toggleMute() {
  setMuted(!muted);
  return muted;
}

addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
addEventListener('touchstart', unlockAudio, { once: true, capture: true, passive: true });
addEventListener('keydown', unlockAudio, { once: true, capture: true });

function ready() {
  if (muted) return undefined;
  const ctx = ensure();
  if (!ctx || ctx.state !== 'running') {
    if (ctx) ctx.resume().catch(() => {});
    if (!ctx || ctx.state !== 'running') return undefined;
  }
  return ctx;
}

function tone({ freq = 440, to = freq, type = 'square', dur = 0.12, gain = 0.18, delay = 0, attack = 0.006, glide = 'exp', lowpass }) {
  const ctx = ready();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), t0);
  if (to !== freq) {
    const target = Math.max(20, to);
    if (glide === 'exp') osc.frequency.exponentialRampToValueAtTime(target, t0 + dur);
    else osc.frequency.linearRampToValueAtTime(target, t0 + dur);
  }
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let node = osc;
  if (lowpass) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpass, t0);
    filter.Q.value = 1.2;
    node.connect(filter);
    node = filter;
  }
  node.connect(env);
  env.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

function noise({ dur = 0.2, gain = 0.16, from = 4200, to = 400, type = 'bandpass', q = 1, delay = 0 }) {
  const ctx = ready();
  if (!ctx) return;
  if (!noiseBuffer) {
    const length = Math.ceil(ctx.sampleRate * 0.7);
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
  filter.Q.value = q;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(env);
  env.connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

export const sfx = {
  tap() {
    tone({ freq: 1180, type: 'square', dur: 0.045, gain: 0.07 });
  },
  paddle() {
    tone({ freq: 520, to: 760, type: 'triangle', dur: 0.07, gain: 0.1 });
  },
  pop(step = 1) {
    const n = Math.min(14, Math.max(0, step));
    tone({ freq: 360 * Math.pow(1.075, n), to: 700 * Math.pow(1.06, n), type: 'triangle', dur: 0.11, gain: 0.16 });
    noise({ dur: 0.08, gain: 0.05, from: 5200, to: 2400, type: 'highpass' });
  },
  ice() {
    noise({ dur: 0.34, gain: 0.19, from: 6800, to: 620, type: 'bandpass', q: 0.7 });
    tone({ freq: 1460, to: 2280, type: 'sine', dur: 0.16, gain: 0.07 });
    tone({ freq: 640, to: 240, type: 'sine', dur: 0.28, gain: 0.09, delay: 0.02 });
  },
  misfire() {
    tone({ freq: 220, to: 150, type: 'square', dur: 0.08, gain: 0.07 });
  },
  steam() {
    noise({ dur: 0.5, gain: 0.1, from: 2200, to: 380, type: 'highpass' });
  },
  alarm() {
    tone({ freq: 880, type: 'square', dur: 0.14, gain: 0.1 });
    tone({ freq: 660, type: 'square', dur: 0.14, gain: 0.1, delay: 0.17 });
    tone({ freq: 880, type: 'square', dur: 0.12, gain: 0.09, delay: 0.34 });
  },
  buzzer() {
    tone({ freq: 128, to: 96, type: 'square', dur: 0.34, gain: 0.13 });
    tone({ freq: 132, to: 99, type: 'sawtooth', dur: 0.3, gain: 0.07, delay: 0.01 });
    noise({ dur: 0.2, gain: 0.05, from: 900, to: 180, type: 'lowpass' });
  },
  fail() {
    [440, 392, 330, 246].forEach((freq, i) => {
      tone({ freq, to: freq * 0.94, type: 'sawtooth', dur: 0.22, gain: 0.1, delay: i * 0.13 });
    });
    noise({ dur: 0.9, gain: 0.08, from: 1800, to: 90, delay: 0.2 });
  },
  zap() {
    tone({ freq: 1900, to: 170, type: 'sawtooth', dur: 0.16, gain: 0.12 });
    noise({ dur: 0.14, gain: 0.11, from: 5200, to: 900, type: 'bandpass', q: 1.6 });
  },
  laser() {
    tone({ freq: 2600, to: 520, type: 'sawtooth', dur: 0.1, gain: 0.07 });
    tone({ freq: 1560, to: 320, type: 'square', dur: 0.09, gain: 0.04, delay: 0.02 });
  },
  tick() {
    tone({ freq: 1520, type: 'square', dur: 0.035, gain: 0.055 });
  },
  pulse() {
    tone({ freq: 640, to: 960, type: 'triangle', dur: 0.1, gain: 0.09 });
  },
  wave() {
    [392, 523, 659].forEach((freq, i) => {
      tone({ freq, type: 'triangle', dur: 0.16, gain: 0.1, delay: i * 0.09 });
    });
    noise({ dur: 0.4, gain: 0.05, from: 5200, to: 1200, type: 'highpass', delay: 0.02 });
  },
  combo(step) {
    const n = Math.min(10, Math.max(0, step));
    tone({ freq: 520 * Math.pow(1.08, n), to: 1040 * Math.pow(1.05, n), type: 'square', dur: 0.12, gain: 0.1 });
  },
  fever() {
    [523, 659, 784, 1046].forEach((freq, i) => {
      tone({ freq, type: 'square', dur: 0.12, gain: 0.09, delay: i * 0.06 });
    });
    noise({ dur: 0.6, gain: 0.08, from: 7000, to: 1400, type: 'highpass' });
  },
  fanfare() {
    [523, 659, 784, 1046, 1318].forEach((freq, i) => {
      tone({ freq, type: 'triangle', dur: 0.28, gain: 0.13, delay: i * 0.1 });
      tone({ freq: freq * 2, type: 'sine', dur: 0.2, gain: 0.05, delay: i * 0.1 });
    });
    noise({ dur: 0.9, gain: 0.06, from: 8000, to: 2000, type: 'highpass', delay: 0.1 });
  },
  sparkle() {
    for (let i = 0; i < 7; i++) {
      tone({
        freq: 1400 + Math.random() * 2200,
        type: 'sine',
        dur: 0.1 + Math.random() * 0.08,
        gain: 0.05,
        delay: i * 0.055,
      });
    }
  },
  overcharge() {
    tone({ freq: 300, to: 1500, type: 'sawtooth', dur: 0.5, gain: 0.1 });
    noise({ dur: 0.4, gain: 0.08, from: 900, to: 5000, type: 'bandpass', q: 0.6, delay: 0.3 });
  },
  /* ------------------------- 부수기 모드 타격음 ------------------------- */
  // 아이렌 · 묵직한 금속과 스파크
  smashMetal() {
    tone({ freq: 118, to: 54, type: 'sine', dur: 0.22, gain: 0.2 });
    tone({ freq: 1540, to: 880, type: 'triangle', dur: 0.13, gain: 0.055, delay: 0.005 });
    noise({ dur: 0.16, gain: 0.085, from: 3600, to: 1200, type: 'bandpass', q: 1.1 });
  },
  smashMetalBreak() {
    tone({ freq: 240, to: 62, type: 'sawtooth', dur: 0.55, gain: 0.16 });
    tone({ freq: 1860, to: 1240, type: 'triangle', dur: 0.4, gain: 0.06 });
    tone({ freq: 2640, to: 1900, type: 'sine', dur: 0.32, gain: 0.045, delay: 0.03 });
    noise({ dur: 0.85, gain: 0.11, from: 4200, to: 220, type: 'lowpass' });
    for (let i = 0; i < 5; i++) {
      noise({ dur: 0.1, gain: 0.05, from: 2600 - i * 220, to: 700, type: 'bandpass', delay: 0.12 + i * 0.07 });
    }
  },
  // SOXL · 날카로운 실리콘·유리
  smashSilicon() {
    noise({ dur: 0.08, gain: 0.13, from: 9200, to: 3200, type: 'highpass' });
    tone({ freq: 3400, to: 1500, type: 'sine', dur: 0.06, gain: 0.06 });
    tone({ freq: 780, to: 520, type: 'triangle', dur: 0.1, gain: 0.05, delay: 0.01 });
  },
  smashGlass() {
    [2600, 3400, 4300].forEach((freq, i) => {
      tone({ freq, to: freq * 0.92, type: 'sine', dur: 0.13, gain: 0.055, delay: i * 0.03 });
    });
    noise({ dur: 0.24, gain: 0.1, from: 8800, to: 2600, type: 'highpass' });
  },
  smashSiliconBreak() {
    noise({ dur: 0.18, gain: 0.16, from: 9800, to: 3400, type: 'highpass' });
    for (let i = 0; i < 12; i++) {
      noise({ dur: 0.07 + Math.random() * 0.06, gain: 0.05, from: 8000 + Math.random() * 2000, to: 1800, type: 'highpass', delay: 0.03 + i * 0.045 + Math.random() * 0.02 });
    }
    [3200, 4100, 5200].forEach((freq, i) => {
      tone({ freq, type: 'sine', dur: 0.3, gain: 0.04, delay: 0.05 + i * 0.06 });
    });
    noise({ dur: 0.5, gain: 0.06, from: 2200, to: 300, type: 'bandpass', delay: 0.2 });
  },
  // 테슬라 · 차체 타격과 범퍼 탈락
  smashCar() {
    tone({ freq: 126, to: 58, type: 'sine', dur: 0.26, gain: 0.21 });
    tone({ freq: 330, to: 186, type: 'triangle', dur: 0.14, gain: 0.06, delay: 0.01 });
    noise({ dur: 0.22, gain: 0.08, from: 1500, to: 380, type: 'bandpass', q: 0.9 });
    noise({ dur: 0.1, gain: 0.05, from: 6200, to: 2800, type: 'highpass', delay: 0.02 });
  },
  smashBumper() {
    tone({ freq: 96, to: 46, type: 'sine', dur: 0.4, gain: 0.2 });
    tone({ freq: 1180, to: 620, type: 'square', dur: 0.18, gain: 0.06 });
    noise({ dur: 0.3, gain: 0.11, from: 2600, to: 240, type: 'lowpass' });
    noise({ dur: 0.5, gain: 0.07, from: 1200, to: 160, type: 'bandpass', delay: 0.16 });
    tone({ freq: 210, to: 120, type: 'triangle', dur: 0.24, gain: 0.07, delay: 0.22 });
  },
  // 책상·의자·박스 — 나무가 쪼개지는 소리
  smashWood() {
    tone({ freq: 172, to: 92, type: 'triangle', dur: 0.14, gain: 0.14 });
    noise({ dur: 0.14, gain: 0.1, from: 2600, to: 700, type: 'bandpass', q: 1.4 });
    noise({ dur: 0.06, gain: 0.05, from: 5400, to: 2400, type: 'highpass', delay: 0.012 });
  },
  smashWoodBreak() {
    for (let i = 0; i < 6; i++) {
      noise({ dur: 0.09 + Math.random() * 0.07, gain: 0.075, from: 3200 - i * 260, to: 520, type: 'bandpass', q: 1.2, delay: i * 0.055 });
    }
    tone({ freq: 148, to: 58, type: 'triangle', dur: 0.42, gain: 0.15 });
    noise({ dur: 0.55, gain: 0.08, from: 1800, to: 220, type: 'lowpass', delay: 0.08 });
  },
  // 고무 타이어·플라스틱 — 둔탁한 퍽
  smashRubber() {
    tone({ freq: 92, to: 48, type: 'sine', dur: 0.2, gain: 0.2 });
    noise({ dur: 0.12, gain: 0.06, from: 900, to: 260, type: 'lowpass' });
  },
  smashRubberBreak() {
    tone({ freq: 78, to: 38, type: 'sine', dur: 0.48, gain: 0.19 });
    noise({ dur: 0.5, gain: 0.09, from: 1400, to: 200, type: 'lowpass' });
    noise({ dur: 0.24, gain: 0.06, from: 3200, to: 900, type: 'bandpass', delay: 0.14 });
  },
  // 망치 휘두르는 바람 소리
  whoosh() { noise({ dur: 0.2, gain: 0.055, from: 420, to: 2200, type: 'bandpass', q: 0.8 }); },
  /* ------------------------------ 열 식히기 ------------------------------ */
  // 냉풍 팬 — 모터가 돌아가는 웅— 소리 + 시원한 바람 + 얼음 결정 부딪히는 맑은 소리
  coolBlast() {
    tone({ freq: 150, to: 340, type: 'sawtooth', dur: 0.55, gain: 0.045, lowpass: 900 });
    noise({ dur: 0.9, gain: 0.15, from: 6200, to: 900, type: 'highpass' });
    noise({ dur: 0.5, gain: 0.08, from: 1800, to: 300, type: 'bandpass', q: 0.7, delay: 0.08 });
    for (let i = 0; i < 7; i += 1) {
      tone({
        freq: 1700 + Math.random() * 2100,
        type: 'sine',
        dur: 0.09 + Math.random() * 0.12,
        gain: 0.045,
        delay: 0.06 + i * 0.052,
      });
    }
    tone({ freq: 1320, to: 1760, type: 'triangle', dur: 0.26, gain: 0.06, delay: 0.12 });
    [523, 784, 1046].forEach((freq, i) => {
      tone({ freq: freq * 2, type: 'sine', dur: 0.18, gain: 0.035, delay: 0.5 + i * 0.08 });
    });
  },
  /* ---------------------- 기 모으기 · 도구별 필살기 ---------------------- */
  // 기를 모으기 시작할 때 — 도구마다 다른 상승음
  chargeStart(tool) {
    const base = tool === 'fist' ? 150 : tool === 'hammer' ? 96 : tool === 'blaster' ? 300 : 210;
    tone({ freq: base, to: base * 3.1, type: 'sawtooth', dur: 0.9, gain: 0.055, lowpass: 1500, glide: 'exp' });
    tone({ freq: base * 1.5, to: base * 3.6, type: 'sine', dur: 0.9, gain: 0.04 });
    noise({ dur: 0.9, gain: 0.03, from: 260, to: 3200, type: 'bandpass', q: 1.4 });
  },
  // 100% 도달 — 반짝이는 확정음
  chargeFull() {
    [740, 1110, 1480, 1970].forEach((freq, i) => {
      tone({ freq, type: 'triangle', dur: 0.22, gain: 0.075, delay: i * 0.055 });
    });
    noise({ dur: 0.35, gain: 0.05, from: 7200, to: 2400, type: 'highpass' });
  },
  // 원거리 필살기 발사
  chargedShot(tool) {
    if (tool === 'blaster') {
      tone({ freq: 180, to: 1600, type: 'sawtooth', dur: 0.22, gain: 0.11 });
      tone({ freq: 2400, to: 480, type: 'square', dur: 0.3, gain: 0.05, delay: 0.14 });
      noise({ dur: 0.3, gain: 0.08, from: 4800, to: 900, type: 'bandpass', q: 1.2 });
    } else {
      noise({ dur: 0.36, gain: 0.07, from: 260, to: 2100, type: 'bandpass', q: 0.6 });
      tone({ freq: 420, to: 180, type: 'sine', dur: 0.34, gain: 0.06 });
    }
  },
  // 필살기 착탄 — 낮게 깔리는 굉음과 쇳소리·물소리
  chargedImpact(tool) {
    tone({ freq: 74, to: 28, type: 'sine', dur: 0.95, gain: 0.27 });
    tone({ freq: 132, to: 46, type: 'sawtooth', dur: 0.6, gain: 0.12, lowpass: 520 });
    noise({ dur: 0.9, gain: 0.17, from: 5200, to: 140, type: 'lowpass' });
    noise({ dur: 0.55, gain: 0.09, from: 2400, to: 260, type: 'bandpass', q: 0.8, delay: 0.05 });
    if (tool === 'hammer') {
      tone({ freq: 1720, to: 640, type: 'triangle', dur: 0.55, gain: 0.07 });
      tone({ freq: 2600, to: 1200, type: 'sine', dur: 0.4, gain: 0.045, delay: 0.02 });
    } else if (tool === 'fist') {
      tone({ freq: 300, to: 90, type: 'square', dur: 0.2, gain: 0.09 });
      tone({ freq: 1200, to: 380, type: 'sawtooth', dur: 0.16, gain: 0.05, delay: 0.06 });
    } else if (tool === 'blaster') {
      tone({ freq: 2100, to: 300, type: 'square', dur: 0.32, gain: 0.06 });
      noise({ dur: 0.7, gain: 0.08, from: 9000, to: 1800, type: 'highpass', delay: 0.04 });
    } else {
      noise({ dur: 0.75, gain: 0.13, from: 3400, to: 260, type: 'bandpass', q: 0.5, delay: 0.02 });
      noise({ dur: 0.4, gain: 0.07, from: 6200, to: 2400, type: 'highpass', delay: 0.16 });
    }
  },
  /* ---------------------- 도구 4종 · 부위별 타격음 ---------------------- */
  // 주먹 — 짧고 둔탁한 퍽
  punch() {
    tone({ freq: 148, to: 70, type: 'sine', dur: 0.11, gain: 0.16 });
    noise({ dur: 0.08, gain: 0.07, from: 1500, to: 420, type: 'lowpass' });
  },
  // 헤드라이트 렌즈 · 얇은 유리 톡
  glassTap() {
    tone({ freq: 2400, to: 1700, type: 'sine', dur: 0.07, gain: 0.05 });
    noise({ dur: 0.06, gain: 0.05, from: 7400, to: 3200, type: 'highpass' });
  },
  // 문 경첩이 삐걱
  creak() {
    tone({ freq: 320, to: 210, type: 'sawtooth', dur: 0.42, gain: 0.05, glide: 'lin', lowpass: 1400 });
    tone({ freq: 470, to: 300, type: 'triangle', dur: 0.36, gain: 0.03, delay: 0.05 });
  },
  // 장난감 블라스터 발사 · 명중
  blaster() {
    tone({ freq: 1500, to: 420, type: 'square', dur: 0.09, gain: 0.075 });
    tone({ freq: 2600, to: 900, type: 'sawtooth', dur: 0.06, gain: 0.035, delay: 0.01 });
    noise({ dur: 0.08, gain: 0.04, from: 6000, to: 1800, type: 'highpass' });
  },
  blasterHit() {
    tone({ freq: 900, to: 380, type: 'square', dur: 0.07, gain: 0.06 });
    noise({ dur: 0.12, gain: 0.07, from: 3400, to: 900, type: 'bandpass', q: 1.4 });
    tone({ freq: 2100, to: 1500, type: 'sine', dur: 0.1, gain: 0.03, delay: 0.03 });
  },
  // 물풍선 — 던질 때 바람, 터질 때 물소리
  throwBalloon() {
    noise({ dur: 0.26, gain: 0.05, from: 300, to: 1800, type: 'bandpass', q: 0.7 });
  },
  splash() {
    noise({ dur: 0.3, gain: 0.12, from: 2600, to: 380, type: 'bandpass', q: 0.6 });
    noise({ dur: 0.16, gain: 0.07, from: 5200, to: 1600, type: 'highpass', delay: 0.02 });
    tone({ freq: 720, to: 240, type: 'sine', dur: 0.2, gain: 0.05, delay: 0.01 });
  },
  /* ------------------------- 난투 · 말풍선 ------------------------- */
  // 다른 사람을 때렸을 때 — 도구별 짧은 명중음
  hitConfirm(tool) {
    if (tool === 'balloon') {
      noise({ dur: 0.22, gain: 0.1, from: 2200, to: 300, type: 'bandpass', q: 0.7 });
      tone({ freq: 620, to: 240, type: 'sine', dur: 0.16, gain: 0.05 });
    } else if (tool === 'blaster') {
      tone({ freq: 1600, to: 640, type: 'square', dur: 0.09, gain: 0.07 });
      noise({ dur: 0.1, gain: 0.05, from: 5200, to: 1800, type: 'highpass' });
    } else if (tool === 'hammer') {
      tone({ freq: 168, to: 62, type: 'sine', dur: 0.16, gain: 0.17 });
      noise({ dur: 0.12, gain: 0.08, from: 2400, to: 400, type: 'lowpass' });
    } else {
      tone({ freq: 132, to: 70, type: 'sine', dur: 0.1, gain: 0.15 });
      noise({ dur: 0.08, gain: 0.06, from: 1600, to: 420, type: 'lowpass' });
    }
  },
  // 내가 맞았을 때 — 꺾여 내리는 아픈 소리와 짧은 심장 두근
  hurt(tool) {
    tone({ freq: 340, to: 96, type: 'sawtooth', dur: 0.22, gain: 0.1, lowpass: 900 });
    tone({ freq: 92, to: 58, type: 'sine', dur: 0.3, gain: 0.14, delay: 0.02 });
    noise({ dur: 0.16, gain: 0.07, from: 1900, to: 260, type: 'lowpass', delay: 0.01 });
    if (tool === 'balloon') noise({ dur: 0.28, gain: 0.06, from: 3200, to: 700, type: 'highpass', delay: 0.06 });
    if (tool === 'blaster') tone({ freq: 2100, to: 700, type: 'square', dur: 0.12, gain: 0.04, delay: 0.03 });
  },
  // NPC가 말할 때 — 다정한 두 음
  npcTalk() {
    tone({ freq: 520, type: 'triangle', dur: 0.11, gain: 0.045 });
    tone({ freq: 780, type: 'triangle', dur: 0.13, gain: 0.035, delay: 0.07 });
  },
  // 최종 붕괴 — 낮게 깔리는 굉음
  collapse() {
    tone({ freq: 96, to: 38, type: 'sine', dur: 1.1, gain: 0.22 });
    tone({ freq: 62, to: 32, type: 'sawtooth', dur: 0.9, gain: 0.09, lowpass: 260 });
    noise({ dur: 1.2, gain: 0.12, from: 2200, to: 120, type: 'lowpass' });
    for (let i = 0; i < 6; i += 1) {
      noise({ dur: 0.16, gain: 0.05, from: 2800 - i * 220, to: 420, type: 'bandpass', delay: 0.1 + i * 0.11 });
    }
  },
};

// 충전 중 전기 웅웅거림 — 시작/정지 핸들을 돌려준다.
export function startHum() {
  const ctx = ready();
  if (!ctx) return { level() {}, stop() {} };
  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  oscA.type = 'sawtooth';
  oscB.type = 'sine';
  oscA.frequency.value = 58;
  oscB.frequency.value = 87;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  filter.Q.value = 4;
  const env = ctx.createGain();
  env.gain.value = 0.0001;
  env.gain.exponentialRampToValueAtTime(0.055, ctx.currentTime + 0.12);
  oscA.connect(filter);
  oscB.connect(filter);
  filter.connect(env);
  env.connect(master);
  oscA.start();
  oscB.start();
  return {
    level(value) {
      const v = Math.max(0, Math.min(1, value));
      const t = ctx.currentTime;
      env.gain.setTargetAtTime(0.03 + v * 0.06, t, 0.05);
      filter.frequency.setTargetAtTime(280 + v * 900, t, 0.08);
      oscA.frequency.setTargetAtTime(52 + v * 24, t, 0.1);
    },
    stop() {
      const t = ctx.currentTime;
      env.gain.setTargetAtTime(0.0001, t, 0.06);
      oscA.stop(t + 0.5);
      oscB.stop(t + 0.5);
    },
  };
}
