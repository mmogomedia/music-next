import type { CapassoResultRow } from '@/lib/capasso/types';

/** "2027-01-15" → "Friday 15 January 2027" */
export function longDay(iso: string | null): string {
  if (!iso) return '';
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-ZA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** "2026-06-14" → "14 Jun 2026" */
export function shortDay(iso: string | null): string {
  if (!iso) return '';
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Whole days from today until a YYYY-MM-DD date (negative once it has passed). */
export function daysUntil(iso: string, now = new Date()): number {
  const target = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}

/** The lines a member pastes into the email to CAPASSO. */
export function emailDetails(row: CapassoResultRow): string {
  const lines = [
    `List: ${row.listName}`,
    `Title: ${row.title}`,
    row.oniCode ? `ONI code: ${row.oniCode}` : null,
    row.rank !== null ? `Ranking: ${row.rank}` : null,
    row.performer ? `Performer: ${row.performer}` : null,
    row.writers ? `Writers: ${row.writers}` : null,
    row.isrc ? `ISRC: ${row.isrc}` : null,
    row.channel
      ? `Channel: ${row.channel}${row.period ? ` (${row.period})` : ''}`
      : null,
    row.broadcastDate ? `Broadcast date: ${shortDay(row.broadcastDate)}` : null,
    row.tapeNumber ? `Tape number: ${row.tapeNumber}` : null,
    'CAPASSO Work ID: ',
  ];
  return lines.filter(Boolean).join('\n');
}
