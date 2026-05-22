import { openDB, type IDBPDatabase } from "idb";
import type { Meeting, AppSettings } from "../types";

const DB_NAME = "meetmind-ai";
const DB_VERSION = 1;

export interface MeetMindDB {
  meetings: {
    key: string;
    value: Meeting;
    indexes: { "by-start": number };
  };
  settings: {
    key: string;
    value: AppSettings;
  };
}

let dbInstance: IDBPDatabase<MeetMindDB> | null = null;

export async function getDB(): Promise<IDBPDatabase<MeetMindDB>> {
  if (dbInstance) return dbInstance;

  dbInstance = await openDB<MeetMindDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      // Meetings store
      if (!db.objectStoreNames.contains("meetings")) {
        const meetingStore = db.createObjectStore("meetings", { keyPath: "id" });
        meetingStore.createIndex("by-start", "startTime");
      }
      // Settings store
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings", { keyPath: "key" } as any);
      }
    },
  });

  return dbInstance;
}

// ─── Meeting CRUD ───────────────────────────────────────────

export async function saveMeeting(meeting: Meeting): Promise<void> {
  const db = await getDB();
  await db.put("meetings", meeting);
}

export async function getMeeting(id: string): Promise<Meeting | undefined> {
  const db = await getDB();
  return db.get("meetings", id);
}

export async function getAllMeetings(): Promise<Meeting[]> {
  const db = await getDB();
  const meetings = await db.getAllFromIndex("meetings", "by-start");
  return meetings.reverse(); // Most recent first
}

export async function deleteMeeting(id: string): Promise<void> {
  const db = await getDB();
  await db.delete("meetings", id);
}

export async function clearAllMeetings(): Promise<void> {
  const db = await getDB();
  await db.clear("meetings");
}

// ─── Settings ───────────────────────────────────────────────

const DEFAULT_SETTINGS: AppSettings = {
  ollamaBaseUrl: "http://localhost:11434",
  ollamaModel: "llama3",
  aiProvider: "openrouter",
  openrouterApiKey: "",
  openrouterModel: "google/gemini-2.5-flash",
  darkMode: true,
  autoScroll: true,
  hideNativeCaptions: true, // Default to true since we show them in the side panel
  speakerColors: {},
  liveSummaryInterval: 60,
};

export async function getSettings(): Promise<AppSettings> {
  try {
    const db = await getDB();
    const stored = await db.get("settings" as any, "app-settings" as any);
    if (stored) {
      return { ...DEFAULT_SETTINGS, ...(stored as any).value };
    }
  } catch {
    // Return defaults on error
  }
  return DEFAULT_SETTINGS;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDB();
  await db.put("settings" as any, { key: "app-settings", value: settings } as any);
}
