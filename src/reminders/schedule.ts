import { copy, format } from '../copy/index.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface PlantForReminder {
  id: number;
  name: string;
  waterEveryDays: number;
  lastWateredAt: string;
}

export interface Reminder {
  plantId: number;
  plantName: string;
  dueOn: string;
  daysOverdue: number;
  message: string;
}

/** Plants that are due or overdue for water at `now`, most overdue first. */
export function dueReminders(plants: PlantForReminder[], now: Date = new Date()): Reminder[] {
  const reminders: Reminder[] = [];
  for (const plant of plants) {
    const due = new Date(new Date(plant.lastWateredAt).getTime() + plant.waterEveryDays * DAY_MS);
    if (due.getTime() > now.getTime()) continue;
    const daysOverdue = Math.floor((now.getTime() - due.getTime()) / DAY_MS);
    const message =
      daysOverdue === 0
        ? format(copy.reminders.dueToday, { name: plant.name })
        : format(copy.reminders.overdue, { name: plant.name, days: daysOverdue });
    reminders.push({
      plantId: plant.id,
      plantName: plant.name,
      dueOn: due.toISOString().slice(0, 10),
      daysOverdue,
      message,
    });
  }
  return reminders.sort((a, b) => b.daysOverdue - a.daysOverdue);
}
