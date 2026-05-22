import type {
  MeetingSummary,
  LiveSummary,
  OllamaGenerateRequest,
  OllamaGenerateResponse,
  TranscriptEntry,
} from "../types";

export class OllamaService {
  private baseUrl: string;
  private model: string;

  constructor(baseUrl = "http://localhost:11434", model = "llama3") {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.model = model;
  }

  setConfig(baseUrl: string, model: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.model = model;
  }

  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(5000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async listModels(): Promise<string[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`);
      if (!res.ok) return [];
      const data = await res.json();
      return (data.models ?? []).map((m: { name: string }) => m.name);
    } catch {
      return [];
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

  private buildPrompt(transcriptText: string): string {
    return `You are an expert meeting analyst. Analyze the following meeting transcript and provide a structured summary.

TRANSCRIPT:
${transcriptText}

Please respond with a JSON object in this exact format (no markdown, just raw JSON):
{
  "overview": "2-3 sentence overview of the meeting",
  "actionItems": ["action item 1", "action item 2"],
  "keyDecisions": ["decision 1", "decision 2"],
  "followUps": ["follow-up 1", "follow-up 2"]
}

Be concise, clear, and actionable. Extract only explicitly mentioned items.`;
  }

  async generateSummary(
    entries: TranscriptEntry[],
    onProgress?: (text: string) => void
  ): Promise<MeetingSummary> {
    const transcriptText = this.buildTranscriptText(entries);
    const prompt = this.buildPrompt(transcriptText);

    // Using any here because format: "json" is a newer Ollama API feature
    const req: any = {
      model: this.model,
      prompt,
      stream: true,
      format: "json"
    };

    const res = await fetch(`${this.baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(120_000),
    });

    if (!res.ok) {
      throw new Error(`Ollama API error: ${res.status} ${res.statusText}`);
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    let fullText = "";
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      
      // The last element is either an incomplete line or empty string
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const json = JSON.parse(line);
          if (json.response) {
            fullText += json.response;
            onProgress?.(fullText);
          }
        } catch {
          // Skip malformed lines
        }
      }
    }

    // Process any remaining buffer
    if (buffer.trim()) {
      try {
        const json = JSON.parse(buffer);
        if (json.response) {
          fullText += json.response;
          onProgress?.(fullText);
        }
      } catch {}
    }

    return this.parseResponse(fullText);
  }

  private parseResponse(raw: string): MeetingSummary {
    // Strip markdown code fences if present
    const cleaned = raw
      .replace(/```json\s*/gi, "")
      .replace(/```\s*/g, "")
      .trim();

    // Extract JSON object
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("No JSON found in Ollama response");

    try {
      const parsed = JSON.parse(match[0]);
      return {
        overview: parsed.overview ?? "No overview available.",
        actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
        keyDecisions: Array.isArray(parsed.keyDecisions) ? parsed.keyDecisions : [],
        followUps: Array.isArray(parsed.followUps) ? parsed.followUps : [],
        generatedAt: Date.now(),
        model: this.model,
      };
    } catch {
      // Fallback: treat raw as overview
      return {
        overview: cleaned.slice(0, 500),
        actionItems: [],
        keyDecisions: [],
        followUps: [],
        generatedAt: Date.now(),
        model: this.model,
      };
    }
  }
  private buildLivePrompt(transcriptText: string): string {
    return `You are a meeting assistant providing real-time updates. Analyze the meeting transcript below and extract key information.

TRANSCRIPT:
${transcriptText}

Respond ONLY with this exact JSON (no markdown, no extra text):
{
  "bullets": ["concise highlight 1", "concise highlight 2", "concise highlight 3"],
  "decisions": ["decision 1"],
  "actions": ["action item 1"]
}

Rules:
- bullets: 3-6 short factual highlights of what has been discussed
- decisions: only explicitly confirmed decisions, empty array if none
- actions: only explicitly assigned tasks, empty array if none
- Be extremely concise (max 10 words per item)`;
  }

  async generateLiveSummary(
    entries: TranscriptEntry[],
    onProgress?: (text: string) => void
  ): Promise<LiveSummary> {
    // Only use the last 40 entries to keep prompt small and fast
    const recent = entries.slice(-40);
    const transcriptText = this.buildTranscriptText(recent);
    const prompt = this.buildLivePrompt(transcriptText);

    const req: any = {
      model: this.model,
      prompt,
      stream: true,
      format: "json",
    };

    const res = await fetch(`${this.baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(60_000),
    });

    if (!res.ok) {
      throw new Error(`Ollama API error: ${res.status} ${res.statusText}`);
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    let fullText = "";
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const json = JSON.parse(line);
          if (json.response) {
            fullText += json.response;
            onProgress?.(fullText);
          }
        } catch {
          // skip malformed lines
        }
      }
    }

    if (buffer.trim()) {
      try {
        const json = JSON.parse(buffer);
        if (json.response) fullText += json.response;
      } catch {}
    }

    return this.parseLiveResponse(fullText);
  }

  private parseLiveResponse(raw: string): LiveSummary {
    const cleaned = raw
      .replace(/```json\s*/gi, "")
      .replace(/```\s*/g, "")
      .trim();

    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) {
      return { bullets: [], decisions: [], actions: [], updatedAt: Date.now(), model: this.model };
    }

    try {
      const parsed = JSON.parse(match[0]);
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

export const ollamaService = new OllamaService();
