import type { TranscriptEntry } from "../types";
import type { SearchResult } from "../types";
import type { Meeting } from "../types";

// ─── Speaker Color Assignment ────────────────────────────────

const SPEAKER_COLORS = [
  "#6366f1", // Indigo
  "#8b5cf6", // Violet
  "#ec4899", // Pink
  "#14b8a6", // Teal
  "#f59e0b", // Amber
  "#10b981", // Emerald
  "#3b82f6", // Blue
  "#ef4444", // Red
  "#84cc16", // Lime
  "#f97316", // Orange
];

const speakerColorMap = new Map<string, string>();

export function getSpeakerColor(speaker: string, overrides: Record<string, string> = {}): string {
  if (overrides[speaker]) return overrides[speaker];
  if (speakerColorMap.has(speaker)) return speakerColorMap.get(speaker)!;

  const index = speakerColorMap.size % SPEAKER_COLORS.length;
  const color = SPEAKER_COLORS[index];
  speakerColorMap.set(speaker, color);
  return color;
}

// ─── Unique ID Generation ────────────────────────────────────

export function generateId(prefix = "id"): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

// ─── Transcript Search ───────────────────────────────────────

export function searchTranscripts(
  meetings: Meeting[],
  query: string
): SearchResult[] {
  if (!query.trim()) return [];

  const lowerQuery = query.toLowerCase();
  const results: SearchResult[] = [];

  for (const meeting of meetings) {
    for (const entry of meeting.transcript) {
      const lowerText = entry.text.toLowerCase();
      if (lowerText.includes(lowerQuery) || entry.speaker.toLowerCase().includes(lowerQuery)) {
        const idx = lowerText.indexOf(lowerQuery);
        const start = Math.max(0, idx - 40);
        const end = Math.min(entry.text.length, idx + query.length + 40);
        const highlight = (start > 0 ? "…" : "") + entry.text.slice(start, end) + (end < entry.text.length ? "…" : "");

        results.push({
          meetingId: meeting.id,
          entryId: entry.id,
          speaker: entry.speaker,
          text: entry.text,
          timestamp: entry.timestamp,
          highlight,
        });
      }
    }
  }

  return results.sort((a, b) => b.timestamp - a.timestamp);
}

// ─── Duration formatting ─────────────────────────────────────

export function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function formatDurationMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

// ─── Deduplication ───────────────────────────────────────────

export function dedupeEntries(entries: TranscriptEntry[]): TranscriptEntry[] {
  if (!entries || entries.length === 0) return [];
  
  const merged: TranscriptEntry[] = [];
  
  const stripPunctuation = (str: string) => str.replace(/[.,!?…]+$/g, "").trim();

  for (const entry of entries) {
    if (merged.length === 0) {
      merged.push({ ...entry });
      continue;
    }
    
    const last = merged[merged.length - 1];

    // If it's from the exact same DOM block container, overwrite it completely.
    // Google Meet keeps updating the same container as the person speaks.
    if (entry.blockId && last.blockId === entry.blockId) {
      last.text = entry.text;
      last.timestamp = entry.timestamp;
      if (last.speaker === "Unknown" && entry.speaker !== "Unknown") {
        last.speaker = entry.speaker;
      }
      continue;
    }
    
    // Fallback: If speaker is Unknown but we had a known speaker seconds ago, assume it's them.
    if (entry.speaker === "Unknown" && last.speaker !== "Unknown" && (entry.timestamp - last.timestamp) < 5000) {
      entry.speaker = last.speaker;
    }

    if (last.speaker === entry.speaker) {
      const timeDiff = entry.timestamp - last.timestamp;
      
      // Exact match -> ignore
      if (last.text === entry.text) continue;
      
      const cleanLast = stripPunctuation(last.text);
      const cleanEntry = stripPunctuation(entry.text);

      // Legacy fallback for entries without blockId
      if (!entry.blockId && !last.blockId) {
        if (cleanEntry.startsWith(cleanLast) || entry.text.startsWith(last.text)) {
          last.text = entry.text;
          last.timestamp = entry.timestamp;
          continue;
        }
        if (cleanLast.startsWith(cleanEntry) || last.text.startsWith(entry.text)) {
          continue;
        }
        if (timeDiff < 2500) {
          last.text = entry.text;
          last.timestamp = entry.timestamp;
          continue;
        }
      }
    }
    
    merged.push({ ...entry });
  }
  
  return merged;
}
