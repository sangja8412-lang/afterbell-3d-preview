/* ------------------------------------------------------------------ *
 *  장마감 대기실 — 채팅 안전장치 (App Store Guideline 1.2 · UGC)
 *
 *   · 처음 채팅을 열 때 이용 규칙 동의를 한 번 받는다(localStorage).
 *   · 보내는 말과 보이는 말 모두 기본 금칙어를 가린다.
 *   · 다른 사람 메시지에서 신고·차단할 수 있고, 차단한 사람의 메시지와
 *     머리 위 말풍선·캐릭터는 즉시 숨긴다(차단 관리에서 해제 가능).
 *   · 신고는 Firebase(afterbell-reports)로 보내고, 연결이 안 되면
 *     기기 안에 기록해 두었다가 화면에 접수 사실을 알린다.
 * ------------------------------------------------------------------ */

const CONSENT_KEY = 'afterbell-rules-v1';
const BLOCK_KEY = 'afterbell-block-v1';
const REPORT_KEY = 'afterbell-reports-v1';
const RULES_VERSION = 1;

export const REPORTS_PATH = 'afterbell-reports';

export const RULES = {
  version: RULES_VERSION,
  title: '채팅 이용 규칙',
  items: [
    '서로 존중해요 — 욕설·비방·혐오 표현은 금지예요.',
    '투자 권유·종목 추천·광고·스팸은 금지예요. 이 앱은 오락용이며 투자 자문이 아니에요.',
    '실명·전화번호·계좌 같은 개인정보는 올리지 마세요.',
    '위반한 말은 가려지거나 지워질 수 있고, 신고·차단 대상이 돼요.',
    '신고는 운영자에게 전달되고, 차단한 사람의 말과 캐릭터는 바로 보이지 않아요.',
  ],
};

/* ------------------------------ 저장소 ------------------------------ */

function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const value = JSON.parse(raw);
    return value ?? fallback;
  } catch { return fallback; }
}

function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

/* ------------------------------ 규칙 동의 ------------------------------ */

export function consentRecord() {
  const value = readStore(CONSENT_KEY, null);
  if (!value || typeof value !== 'object') return null;
  return value;
}

export function hasConsent() {
  const value = consentRecord();
  return Boolean(value && Number(value.version) === RULES_VERSION && value.at);
}

export function giveConsent() {
  const record = { version: RULES_VERSION, at: Date.now() };
  writeStore(CONSENT_KEY, record);
  return record;
}

/* ------------------------------ 금칙어 ------------------------------ */

// 기본 금칙어 — 욕설·비방·혐오·성적 표현. 앞 글자만 남기고 가린다.
const BANNED = [
  '씨발', '시발', '씨팔', '시팔', '씨빨', '쉬발', 'ㅆㅂ', 'ㅅㅂ',
  '좆', '좃', '섹스', '야동', 'porn',
  '새끼', '쌔끼', '병신', '븅신', '빙신',
  '지랄', '줄랄', '존나', '졸라', '좆나', '미친놈', '미친년', '또라이', '등신', '대가리',
  '꺼져', '닥쳐', '엠창', '니미',
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'retard',
  'faggot', 'nigger', 'nigga', 'whore', 'slut',
];

const BANNED_PATTERN = new RegExp(BANNED.map((word) => word.trim()).filter(Boolean).join('|'), 'gi');
const URL_PATTERN = /(https?:\/\/|www\.)\S+/gi;

/** 금칙어를 가리고, 링크·도배는 짧게 줄인다. 보낼 때와 보일 때 모두 통과시킨다. */
export function maskText(input) {
  let text = String(input ?? '');
  text = text.replace(URL_PATTERN, '링크는 올릴 수 없어요');
  text = text.replace(BANNED_PATTERN, (match) => {
    if (match.length <= 1) return '*';
    return match[0] + '*'.repeat(match.length - 1);
  });
  // 같은 글자를 7번 이상 붙여 쓴 도배는 2번으로 줄인다.
  text = text.replace(/(.)\1{6,}/g, '$1$1');
  return text;
}

/** 금칙어가 실제로 걸렸는지(화면에 '가렸어요' 안내를 띄울지) 확인한다. */
export function wasMasked(input) {
  const text = String(input ?? '');
  return maskText(text) !== text;
}

/* ------------------------------ 차단 목록 ------------------------------ */

export function blockedEntries() {
  const list = readStore(BLOCK_KEY, []);
  return Array.isArray(list) ? list.filter((entry) => entry && typeof entry === 'object') : [];
}

export function isBlocked(id, name) {
  if (!id && !name) return false;
  const entries = blockedEntries();
  const cleanName = String(name ?? '').trim();
  return entries.some((entry) => {
    if (id && entry.id && entry.id === id) return true;
    return cleanName.length >= 2 && entry.name && entry.name === cleanName;
  });
}

export function blockUser({ id, name }) {
  const cleanId = String(id ?? '').trim().slice(0, 16);
  const cleanName = String(name ?? '').trim().slice(0, 20);
  if (!cleanId && !cleanName) return blockedEntries();
  const entries = blockedEntries().filter((entry) => !(cleanId && entry.id === cleanId));
  entries.push({ id: cleanId, name: cleanName, at: Date.now() });
  const keep = entries.slice(-40);
  writeStore(BLOCK_KEY, keep);
  document.dispatchEvent(new CustomEvent('afterbell:blockchange', {
    detail: { action: 'block', id: cleanId, name: cleanName },
  }));
  return keep;
}

export function unblockUser(id) {
  const cleanId = String(id ?? '').trim();
  const entries = blockedEntries().filter((entry) => entry.id !== cleanId);
  writeStore(BLOCK_KEY, entries);
  document.dispatchEvent(new CustomEvent('afterbell:blockchange', {
    detail: { action: 'unblock', id: cleanId },
  }));
  return entries;
}

/* ------------------------------ 신고 ------------------------------ */

export const REPORT_REASONS = [
  { id: 'abuse', label: '욕설·비방' },
  { id: 'spam', label: '투자 권유·스팸' },
  { id: 'sexual', label: '성적·불쾌한 내용' },
  { id: 'other', label: '기타' },
];

let reportSink = null;

/** 채팅이 연결되면 Firebase 로 보내는 함수를 등록한다. */
export function setReportSink(sink) {
  reportSink = typeof sink === 'function' ? sink : null;
}

function saveLocalReport(report) {
  const list = readStore(REPORT_KEY, []);
  const next = (Array.isArray(list) ? list : []).concat([report]).slice(-30);
  writeStore(REPORT_KEY, next);
  return next;
}

export function localReports() {
  const list = readStore(REPORT_KEY, []);
  return Array.isArray(list) ? list : [];
}

/**
 * 신고를 접수한다. Firebase 로 보내고, 실패하면 기기 안에 남긴다.
 * 어느 쪽이든 사용자에게는 접수 사실을 알린다.
 */
export async function submitReport({ room, targetId, targetName, reason, text, reporterId, reporterName }) {
  const report = {
    room: String(room || 'IREN').slice(0, 8),
    to: String(targetId || '').slice(0, 16),
    n: String(targetName || '').slice(0, 20),
    r: String(reason || 'other').slice(0, 12),
    m: String(text || '').slice(0, 120),
    by: String(reporterId || '').slice(0, 16),
    bn: String(reporterName || '').slice(0, 20),
    t: Date.now(),
  };
  saveLocalReport(report);
  if (reportSink) {
    try {
      await reportSink(report);
      return { ok: true, channel: 'live', report };
    } catch {
      return { ok: true, channel: 'local', report };
    }
  }
  return { ok: true, channel: 'local', report };
}
