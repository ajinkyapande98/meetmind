/**
 * OpenRouter API service for MeetMind AI
 */

import type { LiveSummary, MeetingSummary, TranscriptEntry } from "../types";

export const OPENROUTER_MODELS = [
  { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (recommended)" },
  { id: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro (high quality)" },
  { id: "meta-llama/llama-3-8b-instruct:free", label: "Llama 3 8B Instruct (free)" },
  { id: "qwen/qwen-2.5-72b-instruct", label: "Qwen 2.5 72B" },
  { id: "anthropic/claude-3.5-sonnet", label: "Claude 3.5 Sonnet" },
  { id: "openai/gpt-4o-mini", label: "GPT-4o Mini" },
];

const DEFAULT_MODEL = "google/gemini-2.5-flash";

export class OpenRouterService {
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
    return !!this.apiKey && this.apiKey.startsWith("sk-or-v1-");
  }

  isRateLimited(): boolean {
    return Date.now() < this.rateLimitedUntil;
  }

  rateLimitSecondsRemaining(): number {
    const ms = this.rateLimitedUntil - Date.now();
    return ms > 0 ? Math.ceil(ms / 1000) : 0;
  }

  private async callOpenRouter(prompt: string, responseSchema?: object): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error("OpenRouter API key not set. Please configure it in Settings.");
    }

    if (this.isRateLimited()) {
      const secs = this.rateLimitSecondsRemaining();
      throw new OpenRouterRateLimitError(`Rate limited. Retry in ${secs}s.`, secs);
    }

    const url = "https://openrouter.ai/api/v1/chat/completions";

    const body = {
      model: this.model,
      messages: [
        {
          role: "user",
          content: responseSchema
            ? `${prompt}\n\nIMPORTANT: You must respond ONLY with a raw JSON object matching this schema. Do not wrap in markdown code blocks or add any other text.\nSchema:\n${JSON.stringify(
                responseSchema
              )}`
            : prompt,
        },
      ],
      temperature: 0.2,
      max_tokens: 1024,
      response_format: { type: "json_object" },
    };

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${this.apiKey}`,
          "HTTP-Referer": "https://github.com/meetmind-ai",
          "X-OpenRouter-Title": "MeetMind AI",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });

      if (!res.ok) {
        const errText = await res.text();

        if (res.status === 429) {
          const retrySecs = 30; // default backoff
          this.rateLimitedUntil = Date.now() + retrySecs * 1000;
          throw new OpenRouterRateLimitError(
            `Rate limited by OpenRouter. Auto-retrying in ${retrySecs}s.`,
            retrySecs
          );
        }

        if (res.status === 400) {
          throw new Error(`OpenRouter: Invalid request. Check your API key, model name, or prompt.`);
        }

        if (res.status === 401 || res.status === 403) {
          throw new Error(`OpenRouter: Access denied (${res.status}). Check your API key in Settings.`);
        }

        throw new Error(`OpenRouter API error ${res.status}: ${errText.slice(0, 300)}`);
      }

      const data = await res.json();
      let text: string = data?.choices?.[0]?.message?.content ?? "";
      
      // Clean up markdown code blocks if present
      text = text.trim();
      if (text.startsWith("```json")) {
        text = text.substring(7);
      } else if (text.startsWith("```")) {
        text = text.substring(3);
      }
      if (text.endsWith("```")) {
        text = text.substring(0, text.length - 3);
      }
      return text.trim();

    } catch (err: any) {
      if (err.name === "TimeoutError" || err.message?.includes("timeout")) {
        throw new Error("OpenRouter API request timed out after 30 seconds.");
      }
      throw err;
    }
  }

  private buildTranscriptText(entries: TranscriptEntry[]): string {
    return entries
      .map((e) => {
        const time = new Date(e.timestamp).toLocaleTimeString();
        return `[${time}] ${e.speaker}: ${e.text}`;
      })
      .join("\n");
  }

  async generateSummary(entries: TranscriptEntry[]): Promise<MeetingSummary> {
    const transcriptText = this.buildTranscriptText(entries);

    const prompt = `You are an expert meeting analyst. Analyze the following meeting transcript and provide a structured summary.
Extract only explicitly mentioned items. Be concise, clear, and actionable.

TRANSCRIPT:
${transcriptText}`;

    const schema = {
      type: "object",
      properties: {
        overview: { type: "string", description: "2-3 sentence overview of the meeting" },
        actionItems: { type: "array", items: { type: "string" } },
        keyDecisions: { type: "array", items: { type: "string" } },
        followUps: { type: "array", items: { type: "string" } },
      },
      required: ["overview", "actionItems", "keyDecisions", "followUps"],
    };

    const raw = await this.callOpenRouter(prompt, schema);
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
        model: this.model,
      };
    } catch {
      return {
        overview: "Failed to parse meeting details cleanly.",
        actionItems: [],
        keyDecisions: [],
        followUps: [],
        generatedAt: Date.now(),
        model: this.model,
      };
    }
  }

  async generateLiveSummary(entries: TranscriptEntry[]): Promise<LiveSummary> {
    const recent = entries.slice(-30);
    const transcriptText = this.buildTranscriptText(recent);

    const prompt = `Meeting assistant. Extract recent highlights from this transcript section.
Rules: bullets must be 3-5 short highlights (max 12 words each). Only populate decisions and actions if explicitly stated.

TRANSCRIPT:
${transcriptText}`;

    const schema = {
      type: "object",
      properties: {
        bullets: { type: "array", items: { type: "string" }, description: "3-5 short highlights, max 12 words each" },
        decisions: { type: "array", items: { type: "string" } },
        actions: { type: "array", items: { type: "string" } },
      },
      required: ["bullets", "decisions", "actions"],
    };

    const raw = await this.callOpenRouter(prompt, schema);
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
        model: this.model,
      };
    } catch {
      return { bullets: [], decisions: [], actions: [], updatedAt: Date.now(), model: this.model };
    }
  }
}

export class OpenRouterRateLimitError extends Error {
  readonly retryAfterSecs: number;
  constructor(message: string, retryAfterSecs: number) {
    super(message);
    this.name = "OpenRouterRateLimitError";
    this.retryAfterSecs = retryAfterSecs;
  }
}

export const openRouterService = new OpenRouterService();
