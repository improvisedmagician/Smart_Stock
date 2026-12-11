export function parseCalendarDateUtc(raw: Date | string): Date {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-').map(Number);
      return new Date(Date.UTC(y, m - 1, d));
    }
    const parsed = new Date(trimmed);
    if (isNaN(parsed.getTime())) {
      return parsed;
    }
    return parseCalendarDateUtc(parsed);
  }

  if (!(raw instanceof Date) || isNaN(raw.getTime())) {
    return new Date(NaN);
  }

  // Datas do PostgreSQL via node-postgres chegam como meia-noite local; datas ISO sem hora chegam como 00:00Z
  const isLocalMidnight =
    raw.getHours() === 0 &&
    raw.getMinutes() === 0 &&
    raw.getSeconds() === 0 &&
    raw.getMilliseconds() === 0;

  if (isLocalMidnight) {
    return new Date(Date.UTC(raw.getFullYear(), raw.getMonth(), raw.getDate()));
  }

  const isUtcMidnight =
    raw.getUTCHours() === 0 &&
    raw.getUTCMinutes() === 0 &&
    raw.getUTCSeconds() === 0 &&
    raw.getUTCMilliseconds() === 0;

  if (isUtcMidnight) {
    return new Date(Date.UTC(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate()));
  }

  return new Date(Date.UTC(raw.getFullYear(), raw.getMonth(), raw.getDate()));
}

export function todayCalendarDateUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

export function toCalendarDateKey(raw: Date | string): string {
  const d = parseCalendarDateUtc(raw);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}
