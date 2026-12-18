// Calendario del local: zona America/Montevideo, horario publicado y franjas.
// Todas las funciones reciben el instante (ISO) para poder probarlas con reloj fijo.

export const TIME_ZONE = 'America/Montevideo';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
});
const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Fecha local (YYYY-MM-DD), día de semana (0 = domingo) y minutos desde las 0 h. */
export function localParts(iso: string) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    weekday: WEEKDAYS[p.weekday] ?? 0,
    minutes: Number(p.hour) * 60 + Number(p.minute),
    time: `${p.hour}:${p.minute}`,
  };
}

export const businessDate = (iso: string) => localParts(iso).date;

/** Horario: lunes y miércoles a viernes 9–20, sábado y domingo 12–20, martes cerrado. Límites inclusivos. */
const OPEN: Record<number, [number, number] | null> = {
  0: [720, 1200],
  1: [540, 1200],
  2: null,
  3: [540, 1200],
  4: [540, 1200],
  5: [540, 1200],
  6: [720, 1200],
};
export const HOT_KITCHEN_UNTIL = 15 * 60 + 30;

export function isOpen(iso: string) {
  const { weekday, minutes } = localParts(iso);
  const h = OPEN[weekday];
  return !!h && minutes >= h[0] && minutes <= h[1];
}

/** Cocina caliente: de lunes a viernes, abierto y hasta las 15:30 inclusive. */
export function isHotKitchenOpen(iso: string) {
  const { weekday, minutes } = localParts(iso);
  return weekday >= 1 && weekday <= 5 && isOpen(iso) && minutes <= HOT_KITCHEN_UNTIL;
}

export function closedReason(iso: string) {
  const { weekday } = localParts(iso);
  if (weekday === 2) return 'El local no abre los martes.';
  if (weekday === 0 || weekday === 6) return 'Fin de semana: el local abre de 12 a 20.';
  return 'El local abre de 9 a 20.';
}

export type Band = 'manana' | 'mediodia' | 'tarde';
export const bandLabel: Record<Band, string> = {
  manana: '9 a 12',
  mediodia: '12 a 15:30',
  tarde: '15:30 a 20',
};
export function band(iso: string): Band {
  const m = localParts(iso).minutes;
  if (m < 720) return 'manana';
  if (m <= HOT_KITCHEN_UNTIL) return 'mediodia';
  return 'tarde';
}

/** Lunes (YYYY-MM-DD) de la semana de una fecha local. */
export function weekStart(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

/** Instante ISO de una fecha y hora locales de Montevideo (UTC−3 todo el año). */
export const montevideoIso = (date: string, time: string) => new Date(`${date}T${time}:00-03:00`).toISOString();

const WEEKDAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export function nowLabel(iso: string) {
  const { date, weekday, time } = localParts(iso);
  const [, m, d] = date.split('-');
  return `${WEEKDAY_NAMES[weekday]} ${d}/${m}, ${time}`;
}
