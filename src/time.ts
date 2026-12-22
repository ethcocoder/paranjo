export const SLOT_MINUTES = 10;
export type Slot = { start: Date; key: string; minute: number; locked: boolean; current: boolean };

export function dayKey(date: Date): string {
  const y = date.getFullYear(), m = String(date.getMonth() + 1).padStart(2, "0"), d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function slotsForHour(day: Date, hour: number, now = new Date()): Slot[] {
  return [50, 40, 30, 20, 10, 0].map(minute => {
    const start = new Date(day); start.setHours(hour, minute, 0, 0);
    const delta = now.getTime() - start.getTime();
    return { start, minute, key: `${dayKey(day)} ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`, locked: start > now, current: delta >= 0 && delta < SLOT_MINUTES * 60_000 };
  });
}

export function dayNumber(startDate: string, day: Date): number {
  const start = new Date(`${startDate}T00:00:00`);
  const target = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  return Math.floor((target.getTime() - start.getTime()) / 86_400_000) + 1;
}
