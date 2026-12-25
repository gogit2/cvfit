import { isBoard, BOARDS, MAX_DAYS } from '../boards/boards';
import { AgentStep, PageRequest, StepResult } from '../types';

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);

/** Checks a message from the page and copies only known fields; null when it is not allowed. */
export function parseRequest(raw: unknown): PageRequest | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  switch (m['type']) {
    case 'PING':
    case 'OPEN_SETUP':
    case 'HEARTBEAT':
      return { type: m['type'] };
    case 'CHECK_ACCESS':
      return Array.isArray(m['boards']) && m['boards'].every(isBoard) ? { type: 'CHECK_ACCESS', boards: [...m['boards']] } : null;
    case 'COLLECT':
    case 'STOP':
      return isId(m['sessionId']) ? { type: m['type'], sessionId: m['sessionId'] } : null;
    case 'STEP': {
      const step = parseStep(m['step']);
      const result = parseResult(m['result']);
      return isId(m['sessionId']) && step ? { type: 'STEP', sessionId: m['sessionId'], step, ...(result && { result }) } : null;
    }
    case 'OPEN': {
      const { sessionId, board, itemType, mode, minutes, automatic, terms, location, days: range } = m;
      const days = range || MAX_DAYS;
      if (
        !isId(sessionId) ||
        !isBoard(board) ||
        (itemType !== 'AD' && itemType !== 'POST') ||
        !BOARDS[board].types.includes(itemType) ||
        (mode !== 'INCOGNITO' && mode !== 'OWN_ACCOUNT') ||
        typeof minutes !== 'number' ||
        !(minutes >= 1 && minutes <= 30) ||
        typeof automatic !== 'boolean' ||
        !Array.isArray(terms) ||
        terms.length < 1 ||
        terms.length > 6 ||
        !terms.every((t) => isText(t, 80) && t.trim().length >= 2) ||
        !isText(location, 100) ||
        !Number.isInteger(days) ||
        !((days as number) >= 1 && (days as number) <= MAX_DAYS)
      ) {
        return null;
      }
      return { type: 'OPEN', sessionId, board, itemType, mode, minutes, automatic, terms: [...terms], location, days: days as number };
    }
    default:
      return null;
  }
}

function parseResult(raw: unknown): StepResult | null {
  const { read, good, old } = (raw ?? {}) as Record<string, unknown>;
  const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1000;
  return isCount(read) && isCount(good) && isCount(old) ? { read, good, old } : null;
}

function parseStep(raw: unknown): AgentStep | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const s = raw as Record<string, unknown>;
  switch (s['type']) {
    case 'SCROLL':
    case 'NEXT_PAGE':
    case 'STOP':
      return { type: s['type'] };
    case 'SEARCH':
      return Number.isInteger(s['termIndex']) && (s['termIndex'] as number) >= 0 && (s['termIndex'] as number) < 6
        ? { type: 'SEARCH', termIndex: s['termIndex'] as number }
        : null;
    case 'OPEN_JOB':
      return isText(s['itemId'], 200) ? { type: 'OPEN_JOB', itemId: s['itemId'] } : null;
    default:
      return null;
  }
}
