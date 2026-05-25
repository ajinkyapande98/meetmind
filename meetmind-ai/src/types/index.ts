// ============================================================
// MeetMind AI - Shared Types
// ============================================================

export type Platform = "google-meet" | "zoom" | "teams" | "unknown";

export interface TranscriptEntry {
  id: string;
  blockId?: string; // Tracks the DOM container to safely merge growing text blocks
  speaker: string;
  text: string;
  timestamp: number; // Unix ms
  platform: Platform;
}

export interface Meeting {
  id: string;
  title: string;
  platform: Platform;
  startTime: number;
  endTime?: number;
  transcript: TranscriptEntry[];
  summary?: MeetingSummary;
  /** Updated automatically every N seconds while the meeting is active */
  liveSummary?: LiveSummary;
  /** Full chronological history of every periodic live summary snapshot */
  liveSummaryHistory?: LiveSummary[];
  url: string;
}

export interface MeetingSummary {
  overview: string;
  actionItems: string[];
  keyDecisions: string[];
  followUps: string[];
  generatedAt: number;
  model: string;
}

/** Lightweight real-time summary refreshed every N seconds during a live meeting */
export interface LiveSummary {
  /** Bullet-point highlights captured so far */
  bullets: string[];
  /** Key decisions made so far */
  decisions: string[];
  /** Action items identified so far */
  actions: string[];
  /** Unix ms timestamp of last refresh */
  updatedAt: number;
  /** Ollama model used */
  model: string;
}

export interface OllamaGenerateRequest {
  model: string;
  prompt: string;
  stream: boolean;
}

export interface OllamaGenerateResponse {
  model: string;
  response: string;
  done: boolean;
}

export type SummaryStatus = "idle" | "loading" | "success" | "error";
export type CaptureStatus = "inactive" | "active" | "paused";

export interface AppSettings {
  ollamaBaseUrl: string;
  ollamaModel: string;
  /** Which AI backend to use */
  aiProvider: "ollama" | "openrouter";
  /** OpenRouter API key */
  openrouterApiKey: string;
  /** Which OpenRouter model to use */
  openrouterModel: string;
  darkMode: boolean;
  autoScroll: boolean;
  hideNativeCaptions: boolean;
  speakerColors: Record<string, string>;
  /** How often (seconds) the live summary auto-refreshes. 0 = disabled */
  liveSummaryInterval: number;
}

// Messages passed between content script <-> background <-> popup
export type MessageType =
  | "MEET_STARTED"
  | "MEET_ENDED"
  | "TRANSCRIPT_ENTRY"
  | "GET_CURRENT_MEETING"
  | "GET_MEETINGS"
  | "GENERATE_SUMMARY"
  | "CLEAR_TRANSCRIPT"
  | "EXPORT_TRANSCRIPT"
  | "PING";

export interface ExtensionMessage {
  type: MessageType;
  payload?: unknown;
}

export interface TranscriptMessage extends ExtensionMessage {
  type: "TRANSCRIPT_ENTRY";
  payload: TranscriptEntry;
}

export interface MeetStartedMessage extends ExtensionMessage {
  type: "MEET_STARTED";
  payload: { meetingId: string; url: string; title: string; platform: Platform };
}

export interface MeetEndedMessage extends ExtensionMessage {
  type: "MEET_ENDED";
  payload: { meetingId: string };
}

export type ExportFormat = "markdown" | "json";

export interface SearchResult {
  meetingId: string;
  entryId: string;
  speaker: string;
  text: string;
  timestamp: number;
  highlight: string;
}
