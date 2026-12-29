/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ParsedDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  hasTime: boolean;
}

/**
 * Parses common date strings used across the system:
 * - YYYY-MM-DD, YYYY-MM-DDTHH:mm[:ss], YYYY-MM-DD HH:mm[:ss]
 * - DD/MM/YYYY, DD/MM/YYYY HH:mm[:ss], DD-MM-YYYY
 */
export function parseDateParts(dateStr?: string | null): ParsedDateParts | null {
  if (!dateStr) return null;
  const trimmed = String(dateStr).trim();
  if (!trimmed) return null;

  // Match ISO-like: YYYY-MM-DD or YYYY/MM/DD with optional time
  const isoMatch = trimmed.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);
    const hasTime = isoMatch[4] !== undefined && isoMatch[5] !== undefined;
    const hour = hasTime ? parseInt(isoMatch[4], 10) : 0;
    const minute = hasTime ? parseInt(isoMatch[5], 10) : 0;
    const second = isoMatch[6] !== undefined ? parseInt(isoMatch[6], 10) : 0;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day, hour, minute, second, hasTime };
    }
  }

  // Match DMY: DD/MM/YYYY or DD-MM-YYYY with optional time
  const dmyMatch = trimmed.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10);
    const year = parseInt(dmyMatch[3], 10);
    const hasTime = dmyMatch[4] !== undefined && dmyMatch[5] !== undefined;
    const hour = hasTime ? parseInt(dmyMatch[4], 10) : 0;
    const minute = hasTime ? parseInt(dmyMatch[5], 10) : 0;
    const second = dmyMatch[6] !== undefined ? parseInt(dmyMatch[6], 10) : 0;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day, hour, minute, second, hasTime };
    }
  }

  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth() + 1,
      day: parsed.getDate(),
      hour: parsed.getHours(),
      minute: parsed.getMinutes(),
      second: parsed.getSeconds(),
      hasTime: trimmed.includes(":"),
    };
  }

  return null;
}

/**
 * Normalizes any supported date string to YYYY-MM-DD for uniform display, sorting, and filtering.
 */
export function normalizeDateToIso(dateStr?: string | null): string {
  if (!dateStr) return "";
  const parts = parseDateParts(dateStr);
  if (!parts) return String(dateStr).trim().substring(0, 10);
  const yyyy = String(parts.year).padStart(4, "0");
  const mm = String(parts.month).padStart(2, "0");
  const dd = String(parts.day).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Normalizes any supported date-time string to YYYY-MM-DDTHH:mm (or YYYY-MM-DD if no time).
 */
export function normalizeDateTimeToIso(dateStr?: string | null): string {
  if (!dateStr) return "";
  const parts = parseDateParts(dateStr);
  if (!parts) return String(dateStr).trim();
  const yyyy = String(parts.year).padStart(4, "0");
  const mm = String(parts.month).padStart(2, "0");
  const dd = String(parts.day).padStart(2, "0");
  if (!parts.hasTime) return `${yyyy}-${mm}-${dd}`;
  const hh = String(parts.hour).padStart(2, "0");
  const min = String(parts.minute).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

/**
 * Converts a date string to a numeric timestamp for chronological sorting.
 * If the primary date has no time component and fallbackDateStr is on the same calendar day with a time,
 * uses the fallback's time component so same-day items sort chronologically.
 */
export function getDateTimestamp(
  dateStr?: string | null,
  fallbackDateStr?: string | null
): number {
  const primary = parseDateParts(dateStr);
  if (!primary) {
    const fallbackOnly = parseDateParts(fallbackDateStr);
    if (!fallbackOnly) return 0;
    return new Date(
      fallbackOnly.year,
      fallbackOnly.month - 1,
      fallbackOnly.day,
      fallbackOnly.hour,
      fallbackOnly.minute,
      fallbackOnly.second
    ).getTime();
  }

  let { year, month, day, hour, minute, second } = primary;

  if (!primary.hasTime && fallbackDateStr) {
    const fb = parseDateParts(fallbackDateStr);
    if (fb && fb.hasTime && fb.year === year && fb.month === month && fb.day === day) {
      hour = fb.hour;
      minute = fb.minute;
      second = fb.second;
    }
  }

  return new Date(year, month - 1, day, hour, minute, second).getTime();
}
