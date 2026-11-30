import { format, isSameDay, startOfDay, addDays } from 'date-fns';

export function formatDateShort(epochMs: number): string {
  return format(new Date(epochMs), 'dd MMM yyyy');
}

export function formatDateFull(epochMs: number): string {
  return format(new Date(epochMs), 'EEE, dd MMM yyyy');
}

export function formatTime(epochMs: number): string {
  return format(new Date(epochMs), 'h:mm a');
}

export function formatDateTime(epochMs: number): string {
  return format(new Date(epochMs), 'dd-MM-yyyy h:mm a');
}

export function formatDayKey(epochMs: number): string {
  return format(new Date(epochMs), 'yyyy-MM-dd');
}

export function getStartOfDayMs(epochMs: number): number {
  return startOfDay(new Date(epochMs)).getTime();
}

export function addDaysMs(epochMs: number, days: number): number {
  return addDays(new Date(epochMs), days).getTime();
}

export function isToday(epochMs: number): boolean {
  return isSameDay(new Date(epochMs), new Date());
}

export function formatCountdown(targetMs: number, nowMs = Date.now()): string {
  const diff = Math.max(0, targetMs - nowMs);
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

