import { useMeetMindStore } from "../../store/meetmind";
import { EmptyState, Spinner } from "../ui";
import {
  Timer,
  RotateCcw,
  AlertTriangle,
  Clock,
  Zap,
  CheckSquare,
  Key,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useState } from "react";
import { format } from "date-fns";
import { openRouterService } from "../../services/openrouter";
import type { LiveSummary } from "../../types";

// ─── Snapshot Entry ───────────────────────────────────

function SnapshotEntry({
  snapshot,
  meetingStart,
  isLatest,
}: {
  snapshot: LiveSummary;
  meetingStart: number;
  isLatest: boolean;
}) {
  const [open, setOpen] = useState(isLatest);
  const minuteOffset = Math.round((snapshot.updatedAt - meetingStart) / 60000);
  const label = minuteOffset <= 0 ? "Start" : `+${minuteOffset}m`;

  return (
    <div className="relative pl-5">
      {/* Timeline connector */}
      <div
        className={`absolute left-[5px] top-3 w-2.5 h-2.5 rounded-full border-2 z-10
          ${isLatest ? "bg-emerald-400 border-emerald-300 shadow-[0_0_6px_rgba(52,211,153,0.6)]" : "bg-indigo-500/60 border-indigo-400/50"}`}
      />

      <button
        onClick={() => setOpen((p) => !p)}
        className={`w-full text-left rounded-xl border transition-all duration-200 mb-2
          ${isLatest
            ? "border-emerald-500/25 bg-emerald-500/5 hover:bg-emerald-500/8"
            : "border-white/5 bg-white/[0.02] hover:bg-white/[0.04]"}`}
      >
        <div className="flex items-center gap-2 px-3 py-2">
          <div className="flex flex-col items-center min-w-[36px]">
            <span className={`text-[9px] font-bold uppercase tracking-wider ${isLatest ? "text-emerald-400" : "text-indigo-400"}`}>
              {label}
            </span>
            <span className="text-[8px] text-slate-600">
              {format(snapshot.updatedAt, "h:mm a")}
            </span>
          </div>

          <div className="flex-1 min-w-0">
            {snapshot.bullets.length > 0 ? (
              <p className="text-[11px] text-slate-300 truncate">{snapshot.bullets[0]}</p>
            ) : (
              <p className="text-[11px] text-slate-500 italic">No highlights captured</p>
            )}
            <div className="flex gap-2 mt-0.5">
              {snapshot.bullets.length > 0 && (
                <span className="text-[9px] text-indigo-500">{snapshot.bullets.length} pts</span>
              )}
              {snapshot.decisions.length > 0 && (
                <span className="text-[9px] text-teal-500">{snapshot.decisions.length} decisions</span>
              )}
              {snapshot.actions.length > 0 && (
                <span className="text-[9px] text-violet-500">{snapshot.actions.length} actions</span>
              )}
            </div>
          </div>

          <span className="text-slate-600 flex-shrink-0">
            {open ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
          </span>
        </div>

        {/* Expanded body */}
        {open && (
          <div className="px-3 pb-3 space-y-2.5 border-t border-white/5 pt-2" onClick={(e) => e.stopPropagation()}>
            {snapshot.bullets.length > 0 && (
              <div>
                <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider mb-1">Highlights</p>
                <div className="space-y-1">
                  {snapshot.bullets.map((b, i) => (
                    <div key={i} className="flex items-start gap-2 px-2 py-1 rounded-lg bg-white/[0.02]">
                      <span className="mt-1.5 w-1 h-1 rounded-full bg-indigo-400 flex-shrink-0" />
                      <p className="text-[11px] text-slate-300 leading-snug">{b}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {snapshot.decisions.length > 0 && (
              <div>
                <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider mb-1">Decisions</p>
                <div className="space-y-1">
                  {snapshot.decisions.map((d, i) => (
                    <div key={i} className="flex items-start gap-2 px-2 py-1 rounded-lg bg-white/[0.02]">
                      <Key size={9} className="mt-1 text-teal-400 flex-shrink-0" />
                      <p className="text-[11px] text-slate-300 leading-snug">{d}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {snapshot.actions.length > 0 && (
              <div>
                <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider mb-1">Action Items</p>
                <div className="space-y-1">
                  {snapshot.actions.map((a, i) => (
                    <div key={i} className="flex items-start gap-2 px-2 py-1 rounded-lg bg-white/[0.02]">
                      <CheckSquare size={9} className="mt-1 text-violet-400 flex-shrink-0" />
                      <p className="text-[11px] text-slate-300 leading-snug">{a}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[8px] text-slate-600 text-right">via {snapshot.model}</p>
          </div>
        )}
      </button>
    </div>
  );
}

// ─── Status Header ────────────────────────────────────

function LiveStatusHeader() {
  const {
    captureStatus,
    liveSummaryStatus,
    liveSummaryCountdown,
    refreshLiveSummary,
    isOllamaAvailable,
    settings,
    currentMeeting,
  } = useMeetMindStore();

  if (captureStatus !== "active") return null;

  const intervalSecs = settings.liveSummaryInterval || 60;
  const isRateLimited = (liveSummaryStatus as string) === "ratelimit";
  const rateLimitSecs = isRateLimited ? openRouterService.rateLimitSecondsRemaining() : 0;
  const isOllama = settings.aiProvider === "ollama";
  const isOpenRouter = settings.aiProvider === "openrouter";
  const transcriptCount = currentMeeting?.transcript?.length ?? 0;

  // Circular progress
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const progress = liveSummaryCountdown / intervalSecs;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="mx-4 mb-3 rounded-2xl border border-white/8 bg-gradient-to-br from-violet-500/8 to-indigo-500/5 overflow-hidden">
      <div className="flex items-center gap-3 px-3 py-2.5">
        {/* Live dot */}
        <span className="relative flex h-2 w-2 flex-shrink-0">
          <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
        </span>
        <span className="text-[11px] font-bold text-emerald-400 tracking-widest uppercase">
          Live Snapshots
        </span>

        <div className="ml-auto flex items-center gap-2">
          {/* Loading */}
          {liveSummaryStatus === "loading" && (
            <div className="flex items-center gap-1.5 text-indigo-300">
              <Spinner size={12} />
              <span className="text-[10px]">Thinking…</span>
            </div>
          )}

          {/* Countdown ring */}
          {liveSummaryStatus !== "loading" && (
            <div
              className="relative flex items-center justify-center"
              title={`Next snapshot in ${liveSummaryCountdown}s`}
            >
              <svg width="38" height="38" className="-rotate-90">
                <circle cx="19" cy="19" r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="2.5" />
                <circle
                  cx="19" cy="19" r={radius}
                  fill="none"
                  stroke="#818cf8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  style={{ transition: "stroke-dashoffset 0.9s linear" }}
                />
              </svg>
              <span className="absolute text-[9px] font-bold text-indigo-300 rotate-90">
                {liveSummaryCountdown}s
              </span>
            </div>
          )}

          {/* Manual refresh */}
          <button
            onClick={() => refreshLiveSummary()}
            disabled={
              liveSummaryStatus === "loading" ||
              captureStatus !== "active" ||
              (isOllama && !isOllamaAvailable) ||
              (isOpenRouter && !openRouterService.isConfigured()) ||
              transcriptCount < 3
            }
            className="p-1.5 rounded-lg hover:bg-white/8 text-slate-400 hover:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            title="Generate snapshot now"
          >
            <RotateCcw size={12} />
          </button>
        </div>
      </div>

      {/* Warnings */}
      {(isRateLimited || liveSummaryStatus === "error" ||
        (isOllama && !isOllamaAvailable && transcriptCount >= 3) ||
        (isOpenRouter && !openRouterService.isConfigured() && transcriptCount >= 3)) && (
        <div className="px-3 pb-3 space-y-1.5">
          {isRateLimited && (
            <div className="flex items-center gap-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <Clock size={11} className="text-amber-400 flex-shrink-0" />
              <p className="text-[10px] text-amber-300">
                Rate limited — auto-retrying{rateLimitSecs > 0 ? ` in ${rateLimitSecs}s` : " soon"}
              </p>
            </div>
          )}
          {liveSummaryStatus === "error" && (
            <div className="flex items-center gap-2 p-2 rounded-lg bg-red-500/10 border border-red-500/20">
              <AlertTriangle size={11} className="text-red-400 flex-shrink-0" />
              <p className="text-[10px] text-red-300">Last snapshot failed. Will retry on next cycle.</p>
            </div>
          )}
          {isOllama && !isOllamaAvailable && transcriptCount >= 3 && (
            <div className="flex items-center gap-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <AlertTriangle size={11} className="text-amber-400 flex-shrink-0" />
              <p className="text-[10px] text-amber-300">
                Ollama offline — run <code className="text-amber-200">OLLAMA_ORIGINS="*" ollama serve</code>
              </p>
            </div>
          )}
          {isOpenRouter && !openRouterService.isConfigured() && transcriptCount >= 3 && (
            <div className="flex items-center gap-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <AlertTriangle size={11} className="text-amber-400 flex-shrink-0" />
              <p className="text-[10px] text-amber-300">OpenRouter not configured — add API key in Settings.</p>
            </div>
          )}
        </div>
      )}

      {/* Waiting for transcript */}
      {transcriptCount < 3 && (
        <p className="text-[10px] text-slate-500 text-center px-3 pb-3">
          Waiting for transcript… ({transcriptCount} entries)
        </p>
      )}
    </div>
  );
}

// ─── Main Panel ───────────────────────────────────────

export function SnapshotsPanel() {
  const {
    currentMeeting,
    captureStatus,
    liveSummaryCountdown,
    liveSummaryStatus,
    settings,
    isOllamaAvailable,
  } = useMeetMindStore();

  const isLive = captureStatus === "active";
  const snapshots = currentMeeting?.liveSummaryHistory ?? [];
  const transcriptCount = currentMeeting?.transcript?.length ?? 0;
  const intervalSecs = settings.liveSummaryInterval || 60;
  const isOpenRouter = settings.aiProvider === "openrouter";
  const isOllama = settings.aiProvider === "ollama";

  // No meeting
  if (!currentMeeting && snapshots.length === 0) {
    return (
      <EmptyState
        icon={<Timer size={28} />}
        title="No live snapshots yet"
        description="Start a meeting and snapshots will be captured automatically every minute."
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Live status header (only while meeting active) */}
      <div className="pt-3">
        <LiveStatusHeader />
      </div>

      {/* Snapshot list */}
      <div className="flex-1 overflow-y-auto px-4 pb-4">
        {isLive && snapshots.length === 0 && transcriptCount >= 3 && (
          <div className="flex flex-col items-center gap-2 py-8">
            <Zap size={20} className="text-indigo-400 animate-pulse" />
            <p className="text-[11px] text-slate-500 text-center">
              First snapshot in ~{liveSummaryCountdown}s
            </p>
            {(isOpenRouter && !openRouterService.isConfigured()) && (
              <p className="text-[10px] text-amber-400 text-center">
                Add OpenRouter API key in Settings first
              </p>
            )}
          </div>
        )}

        {isLive && snapshots.length === 0 && transcriptCount < 3 && (
          <div className="flex flex-col items-center gap-2 py-8">
            <Timer size={20} className="text-slate-600" />
            <p className="text-[11px] text-slate-500 text-center">
              Capturing transcript…<br/>Snapshot starts after a few entries
            </p>
          </div>
        )}

        {/* Meeting ended — no snapshots */}
        {!isLive && snapshots.length === 0 && (
          <EmptyState
            icon={<Timer size={28} />}
            title="No snapshots recorded"
            description="No live snapshots were captured during this meeting."
          />
        )}

        {/* Snapshot timeline — most recent first */}
        {snapshots.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                {snapshots.length} Snapshot{snapshots.length !== 1 ? "s" : ""} · every {intervalSecs}s
              </p>
              {!isLive && (
                <span className="text-[9px] text-slate-600 bg-white/5 px-2 py-0.5 rounded-full">
                  Meeting ended
                </span>
              )}
            </div>

            {/* Vertical timeline line */}
            <div className="relative">
              <div className="absolute left-[5px] top-0 bottom-0 w-px bg-gradient-to-b from-emerald-500/30 via-indigo-500/20 to-transparent" />
              <div className="space-y-0">
                {[...snapshots].reverse().map((snap, i) => (
                  <SnapshotEntry
                    key={snap.updatedAt}
                    snapshot={snap}
                    meetingStart={currentMeeting!.startTime}
                    isLatest={i === 0 && isLive}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
