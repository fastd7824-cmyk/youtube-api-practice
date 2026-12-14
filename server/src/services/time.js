import { DateTime } from 'luxon';
import { config } from '../config.js';

const zone = config.tz;
export const now = () => DateTime.now().setZone(zone);

const pack = (start, end) => ({
  start, end,
  startDate: start.toISODate(),
  endDate: end.toISODate(),
});

/** Chart week: Monday 00:00:00 -> Sunday 23:59:59 in Africa/Addis_Ababa (Luxon weeks are ISO / Monday-based). */
export function weekRange(isoDate) {
  const d = isoDate ? DateTime.fromISO(isoDate, { zone }) : now();
  const start = d.startOf('week');
  return pack(start, start.plus({ weeks: 1 }).minus({ seconds: 1 }));
}

export function monthRange(ym) {
  const d = ym ? DateTime.fromFormat(ym, 'yyyy-MM', { zone }) : now();
  const start = d.startOf('month');
  return pack(start, start.plus({ months: 1 }).minus({ seconds: 1 }));
}

export function yearRange(year) {
  const d = year ? DateTime.fromObject({ year: Number(year) }, { zone }) : now();
  const start = d.startOf('year');
  return pack(start, start.plus({ years: 1 }).minus({ seconds: 1 }));
}
