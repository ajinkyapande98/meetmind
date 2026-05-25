import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import type {
  Meeting,
  TranscriptEntry,
  AppSettings,
  SummaryStatus,
  CaptureStatus,
  MeetingSummary,
  LiveSummary,
} from "../types";
import {
  saveMeeting,
  getMeeting,
  getAllMeetings,
  deleteMeeting,
  getSettings,
  saveSettings,
} from "../services/db";
import { ollamaService } from "../services/ollama";
import { openRouterService, OpenRouterRateLimitError } from "../services/openrouter";
import { generateId, dedupeEntries } from "../utils/helpers";

// ─── State interface ─────────────────────────────────────────

interface MeetMindState {
  // Current meeting
  currentMeeting: Meeting | null;
  captureStatus: CaptureStatus;

  // Meeting history
  meetings: Meeting[];
  selectedMeetingId: string | null;

  // UI states
  activeTab: "live" | "summary" | "snapshots" | "history" | "settings" | "search";
  summaryStatus: SummaryStatus;
  summaryProgress: string;
  isOllamaAvailable: boolean;
  ollamaModels: string[];
  searchQuery: string;

  // Live summary
  liveSummaryStatus: "idle" | "loading" | "active" | "error";
  /** Seconds until next auto-refresh (counts down from liveSummaryInterval) */
  liveSummaryCountdown: number;

  // Settings
  settings: AppSettings;

  // Actions
  initApp: () => Promise<void>;
  loadMeetings: () => Promise<void>;

  startMeeting: (url: string, title: string, platform: Meeting["platform"]) => void;
  endMeeting: () => Promise<void>;
  addTranscriptEntry: (entry: TranscriptEntry) => void;
  clearCurrentTranscript: () => void;

  selectMeeting: (id: string | null) => void;
  deleteMeetingById: (id: string) => Promise<void>;

  generateSummary: (meetingId?: string) => Promise<void>;

  /** Manually trigger one live summary refresh */
  refreshLiveSummary: () => Promise<void>;
  /** Start the periodic live summary timer */
  startLiveSummaryTimer: () => void;
  /** Stop the periodic live summary timer */
  stopLiveSummaryTimer: () => void;

  setActiveTab: (tab: MeetMindState["activeTab"]) => void;
  setSearchQuery: (q: string) => void;
  updateSettings: (settings: Partial<AppSettings>) => Promise<void>;
  checkOllamaStatus: () => Promise<void>;
}

// ─── Module-level timer references ───────────────────────────
let _liveSummaryIntervalId: ReturnType<typeof setInterval> | null = null;
let _countdownIntervalId: ReturnType<typeof setInterval> | null = null;

// ─── Store implementation ────────────────────────────────────

export const useMeetMindStore = create<MeetMindState>()(
  subscribeWithSelector((set, get) => ({
    currentMeeting: null,
    captureStatus: "inactive",
    meetings: [],
    selectedMeetingId: null,
    activeTab: "live",
    summaryStatus: "idle",
    summaryProgress: "",
    isOllamaAvailable: false,
    ollamaModels: [],
    searchQuery: "",
    liveSummaryStatus: "idle",
    liveSummaryCountdown: 0,
    settings: {
      ollamaBaseUrl: "http://localhost:11434",
      ollamaModel: "llama3",
      aiProvider: "openrouter" as const,
      openrouterApiKey: "",
      openrouterModel: "google/gemini-2.5-flash",
      darkMode: true,
      autoScroll: true,
      hideNativeCaptions: true,
      speakerColors: {},
      liveSummaryInterval: 60,
    },

    // ── Init ──────────────────────────────────────────────────
    initApp: async () => {
      const settings = await getSettings();
      ollamaService.setConfig(settings.ollamaBaseUrl, settings.ollamaModel);
      openRouterService.setConfig(settings.openrouterApiKey ?? "", settings.openrouterModel);
      set({ settings });
      await get().loadMeetings();
      await get().checkOllamaStatus();
    },

    loadMeetings: async () => {
      const meetings = await getAllMeetings();
      set({ meetings });
    },

    // ── Meeting lifecycle ─────────────────────────────────────
    startMeeting: (url, title, platform) => {
      const meeting: Meeting = {
        id: generateId("meeting"),
        title: title || `Meeting on ${new Date().toLocaleDateString()}`,
        platform,
        startTime: Date.now(),
        transcript: [],
        url,
      };
      set({ currentMeeting: meeting, captureStatus: "active" });
      saveMeeting(meeting);
      // Auto-start live summary timer when meeting begins
      get().startLiveSummaryTimer();
    },

    endMeeting: async () => {
      const { currentMeeting } = get();
      if (!currentMeeting) return;
      // Stop the live summary timer
      get().stopLiveSummaryTimer();
      const ended: Meeting = { ...currentMeeting, endTime: Date.now() };
      await saveMeeting(ended);
      await get().loadMeetings();
      set({ currentMeeting: null, captureStatus: "inactive", liveSummaryStatus: "idle", liveSummaryCountdown: 0 });
    },

    addTranscriptEntry: (entry) => {
      const { currentMeeting } = get();
      if (!currentMeeting) return;

      const updated: Meeting = {
        ...currentMeeting,
        transcript: dedupeEntries([...currentMeeting.transcript, entry]),
      };
      set({ currentMeeting: updated });

      // Persist every 5 entries to avoid excessive writes
      if (updated.transcript.length % 5 === 0) {
        saveMeeting(updated);
      }
    },

    clearCurrentTranscript: () => {
      const { currentMeeting } = get();
      if (!currentMeeting) return;
      const updated = { ...currentMeeting, transcript: [] };
      set({ currentMeeting: updated });
      saveMeeting(updated);
    },

    // ── History ───────────────────────────────────────────────
    selectMeeting: (id) => {
      set({ selectedMeetingId: id });
    },

    deleteMeetingById: async (id) => {
      await deleteMeeting(id);
      await get().loadMeetings();
      if (get().selectedMeetingId === id) set({ selectedMeetingId: null });
    },

    // ── AI Summary ────────────────────────────────────────────
    generateSummary: async (meetingId) => {
      const { currentMeeting, meetings, settings } = get();

      let target: Meeting | null = null;
      if (meetingId) {
        target = meetings.find((m) => m.id === meetingId) ?? null;
        if (!target) {
          target = await getMeeting(meetingId) ?? null;
        }
      } else {
        target = currentMeeting;
      }

      if (!target || target.transcript.length === 0) return;

      set({ summaryStatus: "loading", summaryProgress: "" });

      try {
        let summary: MeetingSummary;

        if (settings.aiProvider === "openrouter") {
          openRouterService.setConfig(settings.openrouterApiKey, settings.openrouterModel);
          summary = await openRouterService.generateSummary(target.transcript);
        } else {
          ollamaService.setConfig(settings.ollamaBaseUrl, settings.ollamaModel);
          summary = await ollamaService.generateSummary(
            target.transcript,
            (progress) => set({ summaryProgress: progress })
          );
        }

        const updated: Meeting = { ...target, summary };
        await saveMeeting(updated);

        if (target.id === currentMeeting?.id) {
          set({ currentMeeting: updated });
        }

        await get().loadMeetings();
        set({ summaryStatus: "success", summaryProgress: "" });
      } catch (err) {
        console.error("[MeetMind] Summary generation failed:", err);
        if (err instanceof OpenRouterRateLimitError) {
          set({
            summaryStatus: "error",
            summaryProgress:
              `⏱️ OpenRouter rate limit hit. Retry in ~${err.retryAfterSecs}s.\n\n` +
              `Tip: Switch to a different model in Settings or try again later.`,
          });
        } else {
          set({ summaryStatus: "error", summaryProgress: String(err) });
        }
      }
    },

    // ── Live Summary ──────────────────────────────────────────
    refreshLiveSummary: async () => {
      const { currentMeeting, settings, isOllamaAvailable, captureStatus } = get();
      // Hard guard: never run live summary if meeting is not actively capturing
      if (captureStatus !== "active" || !currentMeeting || currentMeeting.transcript.length < 3) return;

      // Skip if already rate-limited by OpenRouter
      if (settings.aiProvider === "openrouter" && openRouterService.isRateLimited()) {
        const secs = openRouterService.rateLimitSecondsRemaining();
        console.log(`[MeetMind] Skipping live summary — rate limited for ${secs}s`);
        set({ liveSummaryStatus: "ratelimit" as any });
        return;
      }

      // Check if AI is available
      if (settings.aiProvider === "openrouter" && !openRouterService.isConfigured()) return;
      if (settings.aiProvider === "ollama" && !isOllamaAvailable) return;

      set({ liveSummaryStatus: "loading" });
      try {
        let liveSummary;
        if (settings.aiProvider === "openrouter") {
          openRouterService.setConfig(settings.openrouterApiKey, settings.openrouterModel);
          liveSummary = await openRouterService.generateLiveSummary(currentMeeting.transcript);
        } else {
          ollamaService.setConfig(settings.ollamaBaseUrl, settings.ollamaModel);
          liveSummary = await ollamaService.generateLiveSummary(currentMeeting.transcript);
        }
        const prevHistory = currentMeeting.liveSummaryHistory ?? [];
        const updated: Meeting = {
          ...currentMeeting,
          liveSummary,
          liveSummaryHistory: [...prevHistory, liveSummary],
        };
        set({ currentMeeting: updated, liveSummaryStatus: "active" });
        saveMeeting(updated);
      } catch (err) {
        if (err instanceof OpenRouterRateLimitError) {
          // Soft error — don't block the UI, just wait for the backoff to expire
          console.warn(`[MeetMind] Live summary rate limited: ${err.message}`);
          set({ liveSummaryStatus: "ratelimit" as any });
        } else {
          console.error("[MeetMind] Live summary failed:", err);
          set({ liveSummaryStatus: "error" });
        }
      }
    },

    startLiveSummaryTimer: () => {
      // Clear any existing timers
      if (_liveSummaryIntervalId) clearInterval(_liveSummaryIntervalId);
      if (_countdownIntervalId) clearInterval(_countdownIntervalId);

      const { settings } = get();
      const intervalSecs = settings.liveSummaryInterval || 30;

      // Kick off the first refresh after a short delay (wait for transcript)
      const doRefresh = () => {
        set({ liveSummaryCountdown: intervalSecs });
        get().refreshLiveSummary();
      };

      // Countdown ticker — fires every second
      let remaining = intervalSecs;
      set({ liveSummaryCountdown: remaining });

      _countdownIntervalId = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          remaining = intervalSecs;
        }
        set({ liveSummaryCountdown: remaining });
      }, 1000);

      // Main refresh interval
      _liveSummaryIntervalId = setInterval(doRefresh, intervalSecs * 1000);

      // Trigger first refresh after 10s (gives time for initial transcript)
      setTimeout(() => {
        const state = get();
        if (state.captureStatus === "active") {
          get().refreshLiveSummary();
        }
      }, 10_000);
    },

    stopLiveSummaryTimer: () => {
      if (_liveSummaryIntervalId) {
        clearInterval(_liveSummaryIntervalId);
        _liveSummaryIntervalId = null;
      }
      if (_countdownIntervalId) {
        clearInterval(_countdownIntervalId);
        _countdownIntervalId = null;
      }
    },

    // ── UI ────────────────────────────────────────────────────
    setActiveTab: (tab) => set({ activeTab: tab }),
    setSearchQuery: (searchQuery) => set({ searchQuery }),

    // ── Settings ──────────────────────────────────────────────
    updateSettings: async (partial) => {
      const current = get().settings;
      const updated = { ...current, ...partial };
      set({ settings: updated });
      await saveSettings(updated);
      ollamaService.setConfig(updated.ollamaBaseUrl, updated.ollamaModel);
      openRouterService.setConfig(updated.openrouterApiKey ?? "", updated.openrouterModel);
    },

    checkOllamaStatus: async () => {
      const { settings } = get();
      ollamaService.setConfig(settings.ollamaBaseUrl, settings.ollamaModel);
      const available = await ollamaService.isAvailable();
      if (available) {
        const models = await ollamaService.listModels();
        set({ isOllamaAvailable: true, ollamaModels: models });
      } else {
        set({ isOllamaAvailable: false, ollamaModels: [] });
      }
    },
  }))
);
