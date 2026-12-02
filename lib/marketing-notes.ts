import { LeadError } from "@/lib/errors";
import { formatActivityStamp } from "@/lib/format";

const NOTE_LINE = /^(\d{4}-\d{2}-\d{2} \d{1,2}:\d{2} [AP]M ET) · ?(.*)$/;
const MAX_LOG_LENGTH = 100_000;

export type NoteEntry = {
  id: string;
  stamp: string;
  text: string;
};

export function normalizeNoteText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** One line, newest first: `2026-11-19 8:55 PM ET · Called the owner`. */
export function prependNote(existing: string, text: string, now = new Date()): string {
  const body = normalizeNoteText(text);
  if (!body) throw new LeadError("Write a note before saving it.");
  const line = `${formatActivityStamp(now)} · ${body}`;
  const prior = existing.trim();
  const next = prior ? `${line}\n${prior}` : line;
  if (next.length > MAX_LOG_LENGTH) {
    throw new LeadError("The notes log is full. Shorten older notes before adding more.");
  }
  return next;
}

export function parseNotesLog(log: string): NoteEntry[] {
  const entries: NoteEntry[] = [];
  for (const rawLine of log.split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    const match = NOTE_LINE.exec(rawLine.trim());
    if (match) {
      entries.push({
        id: `${match[1]}-${entries.length}`,
        stamp: match[1],
        text: match[2],
      });
      continue;
    }
    const last = entries.at(-1);
    if (last) {
      last.text = last.text ? `${last.text}\n${rawLine.trim()}` : rawLine.trim();
    } else {
      entries.push({ id: `note-${entries.length}`, stamp: "", text: rawLine.trim() });
    }
  }
  return entries;
}
