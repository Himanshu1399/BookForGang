// If a date-time string has no timezone offset, interpret it as IST (+05:30).
export function parseISTDateTime(value) {
  if (!value) return null;
  if (value instanceof Date) return value;

  const str = String(value).trim();
  const hasOffset = /([zZ]|[+-]\d{2}:\d{2})$/.test(str);
  const date = new Date(hasOffset ? str : `${str}+05:30`);

  return Number.isNaN(date.getTime()) ? null : date;
}

export function getISTDayRange(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return null;
  }

  const start = new Date(`${dateStr}T00:00:00.000+05:30`);
  const end = new Date(`${dateStr}T23:59:59.999+05:30`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return null;
  }

  return { start, end };
}

export function getISTDateString(offsetDays = 0) {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const target = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000 + istOffsetMs);
  return target.toISOString().slice(0, 10);
}
