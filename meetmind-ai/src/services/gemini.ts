/**
 * Google Gemini API service for MeetMind AI
 *
 * Model: gemini-1.5-flash (free tier: 1500 req/day, 15 req/min — no credit card)
 * Get your free key at: [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey)
 */

import type { LiveSummary, MeetingSummary, TranscriptEntry } from "../types";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// gemini-2.5-flash and gemini-3.1-flash-lite provide excellent free tier limits in AI Studio.
export const GEMINI_MODELS = [
  { id: "gemini-1.5-flash", label: "Gemini 1.5 Flash (recommended, free)" },
  { id: "gemini-1.5-flash-8b", label: "Gemini 1.5 Flash-8B (fastest, free)" },
  { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash (high quality, free)" },
];

const DEFAULT_MODEL = "gemini-1.5-flash";

export class GeminiService {
  private apiKey: string;
  private model: string;
  /** Unix-ms: don't fire requests until after this time (set on 429) */
  private rateLimitedUntil = 0;

  constructor(apiKey = "", model = DEFAULT_MODEL) {
    this.apiKey = apiKey;
    this.model = model;
  }

  setConfig(apiKey: string, model?: string) {
    this.apiKey = apiKey;
    if (model) this.model = model;
  }

  isConfigured(): boolean {
    return !!this.apiKey && this.apiKey.startsWith("AIza");
  }

  /** Returns true if we are currently rate-limited and should not fire */
  isRateLimited(): boolean {
    return Date.now() < this.rateLimitedUntil;
  }

  /** How many seconds until the rate limit lifts (0 if not limited) */
  rateLimitSecondsRemaining(): number {
    const ms = this.rateLimitedUntil - Date.now();
    return ms > 0 ? Math.ceil(ms / 1000) : 0;
  }

  // ── Internal: call Gemini generateContent ─────────────────
  private async callGemini(prompt: string, responseSchema?: object): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error("Gemini API key not set. Get a free key at https://aistudio.google.com/apikey");
    }

    if (this.isRateLimited()) {
      const secs = this.rateLimitSecondsRemaining();
      throw new GeminiRateLimitError(`Rate limited. Retry in ${secs}s.`, secs);
    }

    const cleanModel = this.model.replace(/^models\//, "");
    const url = `${GEMINI_API_BASE}/${cleanModel}:generateContent?key=${this.apiKey}`;

    const body = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1024,
        responseMimeType: "application/json",
        ...(responseSchema ? { responseSchema } : {}), // Injects schema constraints
      },
    };

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });

      if (!res.ok) {
        const errText = await res.text();

        // Parse "please retry in Xs" from Gemini 429 responses
        if (res.status === 429) {
          const retryMatch = errText.match(/retry in ([\d.]+)s/i);
          const retrySecs = retryMatch ? Math.ceil(parseFloat(retryMatch[1])) + 5 : 60;
          this.rateLimitedUntil = Date.now() + retrySecs * 1000;

          const hint = errText.includes("limit: 0")
            ? ` Tip: Switch to gemini-1.5-flash in Settings — it has a proper free tier (1500 req/day).`
            : "";

          throw new GeminiRateLimitError(
            `Rate limited by Gemini API. Auto-retrying in ${retrySecs}s.${hint}`,
            retrySecs
          );
        }

        if (res.status === 400) {
          throw new Error(`Gemini: Invalid request. Check your API key and model name.`);
        }

        if (res.status === 403) {
          throw new Error(`Gemini: Access denied (403). Check your API key at aistudio.google.com/apikey`);
        }

        throw new Error(`Gemini API error ${res.status}: ${errText.slice(0, 300)}`);
      }

      const data = await res.json();
      const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      return text.trim();

    } catch (err: any) {
      if (err.name === "TimeoutError" || err.message?.includes("timeout")) {
        throw new Error("Gemini API request timed out after 30 seconds.");
      }
      throw err;
    }
  }

  // ── Transcript helpers ─────────────────────────────────────
  private buildTranscriptText(entries: TranscriptEntry[]): string {
    return entries
      .map((e) => {
        const time = new Date(e.timestamp).toLocaleTimeString();
        return `[${time}] ${e.speaker}: ${e.text}`;
      })
      .join("\n");
  }

  // ── Full meeting summary ───────────────────────────────────
  async generateSummary(entries: TranscriptEntry[]): Promise<MeetingSummary> {
    const transcriptText = this.buildTranscriptText(entries);

    const prompt = `You are an expert meeting analyst. Analyze the following meeting transcript and provide a structured summary.
Extract only explicitly mentioned items. Be concise, clear, and actionable.

TRANSCRIPT:
${transcriptText}`;

    // Schema ensures Gemini maps exactly to your data structures
    const schema = {
      type: "OBJECT",
      properties: {
        overview: { type: "STRING", description: "2-3 sentence overview of the meeting" },
        actionItems: { type: "ARRAY", items: { type: "STRING" } },
        keyDecisions: { type: "ARRAY", items: { type: "STRING" } },
        followUps: { type: "ARRAY", items: { type: "STRING" } },
      },
      required: ["overview", "actionItems", "keyDecisions", "followUps"],
    };

    const raw = await this.callGemini(prompt, schema);
    return this.parseSummaryResponse(raw);
  }

  private parseSummaryResponse(raw: string): MeetingSummary {
    try {
      const parsed = JSON.parse(raw);
      return {
        overview: parsed.overview ?? "No overview available.",
        actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
        keyDecisions: Array.isArray(parsed.keyDecisions) ? parsed.keyDecisions : [],
        followUps: Array.isArray(parsed.followUps) ? parsed.followUps : [],
        generatedAt: Date.now(),
        model: `gemini/${this.model}`,
      };
    } catch {
      return {
        overview: "Failed to parse meeting details cleanly.",
        actionItems: [],
        keyDecisions: [],
        followUps: [],
        generatedAt: Date.now(),
        model: `gemini/${this.model}`,
      };
    }
  }

  // ── Live (bullet-point) summary ────────────────────────────
  async generateLiveSummary(entries: TranscriptEntry[]): Promise<LiveSummary> {
    const recent = entries.slice(-30);
    const transcriptText = this.buildTranscriptText(recent);

    const prompt = `Meeting assistant. Extract recent highlights from this transcript section.
Rules: bullets must be 3-5 short highlights (max 12 words each). Only populate decisions and actions if explicitly stated.

TRANSCRIPT:
${transcriptText}`;

    const schema = {
      type: "OBJECT",
      properties: {
        bullets: { type: "ARRAY", items: { type: "STRING" }, description: "3-5 short highlights, max 12 words each" },
        decisions: { type: "ARRAY", items: { type: "STRING" } },
        actions: { type: "ARRAY", items: { type: "STRING" } },
      },
      required: ["bullets", "decisions", "actions"],
    };

    const raw = await this.callGemini(prompt, schema);
    return this.parseLiveResponse(raw);
  }

  private parseLiveResponse(raw: string): LiveSummary {
    try {
      const parsed = JSON.parse(raw);
      return {
        bullets: Array.isArray(parsed.bullets) ? parsed.bullets : [],
        decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
        actions: Array.isArray(parsed.actions) ? parsed.actions : [],
        updatedAt: Date.now(),
        model: `gemini/${this.model}`,
      };
    } catch {
      return { bullets: [], decisions: [], actions: [], updatedAt: Date.now(), model: `gemini/${this.model}` };
    }
  }
}

/** Thrown specifically on 429 — lets the store distinguish rate limits from real errors */
export class GeminiRateLimitError extends Error {
  readonly retryAfterSecs: number;
  constructor(message: string, retryAfterSecs: number) {
    super(message);
    this.name = "GeminiRateLimitError";
    this.retryAfterSecs = retryAfterSecs;
  }
}

export const geminiService = new GeminiService();
