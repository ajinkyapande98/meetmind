import { useMeetMindStore } from "../../store/meetmind";
import { Button, Card, EmptyState, Spinner, Badge } from "../ui";
import {
  Sparkles,
  CheckSquare,
  Key,
  ArrowRight,
  AlertTriangle,
  RefreshCw,
  FileText,
  FileJson,
} from "lucide-react";
import { exportMeeting } from "../../utils/export";
import { openRouterService } from "../../services/openrouter";

// ─── Action Item ──────────────────────────────────────

function ActionItem({ text, index }: { text: string; index: number }) {
  return (
    <div className="flex items-start gap-3 py-2.5 px-3 rounded-xl hover:bg-white/[0.03] transition-colors group">
      <div className="flex-shrink-0 w-5 h-5 rounded-md bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center mt-0.5">
        <span className="text-[9px] font-bold text-indigo-400">{index + 1}</span>
      </div>
      <p className="text-sm text-slate-300 leading-relaxed">{text}</p>
    </div>
  );
}

// ─── Decision Item ────────────────────────────────────

function DecisionItem({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2.5 py-2 px-3 rounded-xl hover:bg-white/[0.03] transition-colors">
      <div className="mt-1.5 w-1.5 h-1.5 rounded-full bg-teal-400 flex-shrink-0" />
      <p className="text-sm text-slate-300 leading-relaxed">{text}</p>
    </div>
  );
}

// ─── Follow-up Item ───────────────────────────────────

function FollowUpItem({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2.5 py-2 px-3 rounded-xl hover:bg-white/[0.03] transition-colors">
      <ArrowRight size={12} className="mt-1 text-amber-400 flex-shrink-0" />
      <p className="text-sm text-slate-300 leading-relaxed">{text}</p>
    </div>
  );
}

// ─── Section Card ─────────────────────────────────────

function SectionCard({
  icon,
  title,
  count,
  color,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  count: number;
  color: string;
  children: React.ReactNode;
}) {
  if (count === 0) return null;
  return (
    <div className="rounded-2xl border border-white/5 bg-white/[0.02] overflow-hidden">
      <div className={`flex items-center gap-2 px-4 py-3 border-b border-white/5 bg-${color}-500/5`}>
        <span className={`text-${color}-400`}>{icon}</span>
        <span className="text-xs font-semibold text-slate-300">{title}</span>
        <span className={`ml-auto text-[10px] font-bold text-${color}-400 bg-${color}-500/15 px-2 py-0.5 rounded-full`}>
          {count}
        </span>
      </div>
      <div className="divide-y divide-white/[0.03]">{children}</div>
    </div>
  );
}

// ─── Loading State ────────────────────────────────────

function GeneratingState({ progress }: { progress: string }) {
  const previewText = progress.slice(-200);
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-6 px-6 py-8">
      <div className="relative">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center animate-pulse-glow">
          <Sparkles size={28} className="text-white" />
        </div>
        <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-400 rounded-full flex items-center justify-center">
          <Spinner size={10} />
        </div>
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold text-slate-200">Analyzing meeting…</p>
        <p className="text-xs text-slate-500 mt-1">AI is processing your transcript</p>
      </div>
      <div className="flex gap-1.5">
        <span className="w-2 h-2 rounded-full bg-indigo-400 dot-1" />
        <span className="w-2 h-2 rounded-full bg-violet-400 dot-2" />
        <span className="w-2 h-2 rounded-full bg-teal-400 dot-3" />
      </div>
      {previewText && (
        <div className="w-full p-3 rounded-xl bg-white/5 border border-white/5 max-h-28 overflow-hidden">
          <p className="text-[10px] text-slate-500 font-mono leading-relaxed">{previewText}</p>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────

export function SummaryPanel() {
  const {
    currentMeeting,
    meetings,
    selectedMeetingId,
    summaryStatus,
    summaryProgress,
    isOllamaAvailable,
    generateSummary,
    captureStatus,
    settings,
  } = useMeetMindStore();

  // Resolve which meeting to show
  const meeting =
    selectedMeetingId
      ? meetings.find((m) => m.id === selectedMeetingId)
      : currentMeeting;

  const summary = meeting?.summary;
  const transcriptCount = meeting?.transcript?.length ?? 0;
  const isLiveMeeting = captureStatus === "active" && meeting?.id === currentMeeting?.id;
  const isOllama = settings.aiProvider === "ollama";
  const isOpenRouter = settings.aiProvider === "openrouter";
  const canSummarize = isOllama ? isOllamaAvailable : openRouterService.isConfigured();

  // Generating full summary
  if (summaryStatus === "loading") {
    return <GeneratingState progress={summaryProgress} />;
  }

  // Error state
  if (summaryStatus === "error") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6">
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20">
          <AlertTriangle size={28} className="text-red-400" />
        </div>
        <div className="text-center w-full">
          <p className="text-sm font-semibold text-slate-200">Summary failed</p>
          {summaryProgress && (
            <div className="mt-3 p-3 rounded-lg bg-black/40 border border-red-500/20 w-full overflow-x-auto text-left">
              <p className="text-[10px] font-mono text-red-400 whitespace-pre-wrap leading-relaxed">
                {summaryProgress}
              </p>
            </div>
          )}

          {isOllama ? (
            summaryProgress?.includes("403") ? (
              <div className="mt-3 text-[11px] text-slate-400 bg-amber-500/10 p-2.5 rounded-lg border border-amber-500/20 text-left">
                <span className="font-semibold text-amber-500 block mb-1">CORS Blocked (403 Forbidden)</span>
                Ollama blocked the request. You must restart Ollama with permissions to allow the browser extension:<br/>
                <code className="text-emerald-400 block mt-1.5 bg-black/30 p-1.5 rounded">OLLAMA_ORIGINS="*" ollama serve</code>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
                Make sure Ollama is running at <code className="text-slate-400">{settings.ollamaBaseUrl}</code><br/>
                and model <code className="text-slate-400">{settings.ollamaModel}</code> is available.
              </p>
            )
          ) : (
            <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
              Make sure your OpenRouter API key is valid and you have network connectivity.
            </p>
          )}
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw size={14} />}
          onClick={() => generateSummary(meeting?.id)}
        >
          Retry
        </Button>
      </div>
    );
  }

  // No meeting selected
  if (!meeting) {
    return (
      <EmptyState
        icon={<Sparkles size={28} />}
        title="No meeting selected"
        description="Start a meeting or select one from history to generate a summary."
      />
    );
  }

  // Transcript too short
  if (transcriptCount === 0) {
    return (
      <EmptyState
        icon={<Sparkles size={28} />}
        title="No transcript yet"
        description="Capture some transcript entries first, then generate a summary."
      />
    );
  }

  // No full summary yet
  if (!summary) {
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
        {/* CTA to generate full summary */}
        <div className="flex flex-col items-center justify-center gap-6 px-6 py-6">
          <div className="relative">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-600/30 to-violet-600/30 border border-indigo-500/20 flex items-center justify-center">
              <Sparkles size={28} className="text-indigo-400" />
            </div>
          </div>
          <div className="text-center">
            <p className="text-sm font-semibold text-slate-200">
              {isLiveMeeting ? "Full AI Summary" : "Ready to summarize"}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {transcriptCount} transcript entries captured
            </p>
          </div>
          {isOllama && !isOllamaAvailable && (
            <div className="w-full p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
              <p className="text-xs text-amber-400 font-medium mb-1">⚠️ Ollama not detected</p>
              <p className="text-xs text-slate-500">
                Start Ollama: <code className="text-amber-300">ollama serve</code>
              </p>
            </div>
          )}
          {isOpenRouter && !openRouterService.isConfigured() && (
            <div className="w-full p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
              <p className="text-xs text-amber-400 font-medium mb-1">⚠️ OpenRouter key missing</p>
              <p className="text-xs text-slate-500">
                Please add your OpenRouter API key in the Settings tab.
              </p>
            </div>
          )}
          <Button
            variant="primary"
            icon={<Sparkles size={14} />}
            onClick={() => generateSummary(meeting.id)}
            disabled={!canSummarize}
          >
            Generate Full Summary
          </Button>
        </div>
      </div>
    );
  }

  // Full summary available
  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="px-4 pt-2 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Badge variant="success">AI Summary</Badge>
          <span className="text-[10px] text-slate-500">via {summary.model}</span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={<RefreshCw size={12} />}
          onClick={() => generateSummary(meeting.id)}
        >
          Regenerate
        </Button>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-4 space-y-3 pb-4">
        {/* Overview */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-500/10 to-violet-500/5 border border-indigo-500/15">
          <p className="text-xs font-semibold text-indigo-400 mb-2 uppercase tracking-wider">Overview</p>
          <p className="text-sm text-slate-300 leading-relaxed">{summary.overview}</p>
        </div>

        {/* Action Items */}
        {summary.actionItems.length > 0 && (
          <SectionCard
            icon={<CheckSquare size={14} />}
            title="Action Items"
            count={summary.actionItems.length}
            color="indigo"
          >
            {summary.actionItems.map((item, i) => (
              <ActionItem key={i} text={item} index={i} />
            ))}
          </SectionCard>
        )}

        {/* Key Decisions */}
        {summary.keyDecisions.length > 0 && (
          <SectionCard
            icon={<Key size={14} />}
            title="Key Decisions"
            count={summary.keyDecisions.length}
            color="teal"
          >
            {summary.keyDecisions.map((item, i) => (
              <DecisionItem key={i} text={item} />
            ))}
          </SectionCard>
        )}

        {/* Follow-ups */}
        {summary.followUps.length > 0 && (
          <SectionCard
            icon={<ArrowRight size={14} />}
            title="Follow-Ups"
            count={summary.followUps.length}
            color="amber"
          >
            {summary.followUps.map((item, i) => (
              <FollowUpItem key={i} text={item} />
            ))}
          </SectionCard>
        )}

        {/* Export */}
        <div className="flex gap-2 pt-2">
          <Button
            variant="secondary"
            size="sm"
            className="flex-1"
            icon={<FileText size={13} />}
            onClick={() => exportMeeting(meeting, "markdown")}
          >
            Export MD
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="flex-1"
            icon={<FileJson size={13} />}
            onClick={() => exportMeeting(meeting, "json")}
          >
            Export JSON
          </Button>
        </div>
      </div>
    </div>
  );
}
