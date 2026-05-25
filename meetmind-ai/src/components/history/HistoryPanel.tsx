import { useEffect, useState } from "react";
import { useMeetMindStore } from "../../store/meetmind";
import { Button, EmptyState } from "../ui";
import {
  History,
  Trash2,
  Sparkles,
  FileText,
  FileJson,
  Clock,
  Users,
  Mic,
  ChevronDown,
  ChevronUp,
  CheckSquare,
  Key,
  Zap,
} from "lucide-react";
import { format } from "date-fns";
import { exportMeeting } from "../../utils/export";
import { formatDurationMs, formatRelativeTime } from "../../utils/helpers";
import type { Meeting, LiveSummary } from "../../types";

// ─── Minute Snapshot Card ─────────────────────────────

function SnapshotCard({
  snapshot,
  index,
  meetingStart,
}: {
  snapshot: LiveSummary;
  index: number;
  meetingStart: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const minuteOffset = Math.round((snapshot.updatedAt - meetingStart) / 60000);
  const timeLabel = minuteOffset <= 0 ? "Start" : `+${minuteOffset}m`;
  const totalItems =
    snapshot.bullets.length + snapshot.decisions.length + snapshot.actions.length;

  return (
    <div className="relative pl-6">
      {/* Timeline dot */}
      <div className="absolute left-0 top-3 w-3 h-3 rounded-full bg-indigo-500/80 border-2 border-indigo-400/50 z-10" />

      <div
        className={`ml-2 rounded-xl border transition-all duration-200 overflow-hidden
          ${expanded ? "border-indigo-500/30 bg-indigo-500/5" : "border-white/5 bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/10"}`}
      >
        {/* Header */}
        <button
          onClick={() => setExpanded((p) => !p)}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-left"
        >
          <div className="flex-shrink-0 flex flex-col items-center">
            <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-wider">
              {timeLabel}
            </span>
            <span className="text-[8px] text-slate-600">
              {format(snapshot.updatedAt, "h:mm a")}
            </span>
          </div>

          <div className="flex-1 min-w-0">
            {snapshot.bullets.length > 0 ? (
              <p className="text-[11px] text-slate-300 truncate leading-snug">
                {snapshot.bullets[0]}
              </p>
            ) : (
              <p className="text-[11px] text-slate-500 italic">No highlights</p>
            )}
            <div className="flex items-center gap-2 mt-0.5">
              {snapshot.bullets.length > 0 && (
                <span className="text-[9px] text-slate-600">
                  {snapshot.bullets.length} highlights
                </span>
              )}
              {snapshot.decisions.length > 0 && (
                <span className="text-[9px] text-teal-600">
                  {snapshot.decisions.length} decisions
                </span>
              )}
              {snapshot.actions.length > 0 && (
                <span className="text-[9px] text-violet-600">
                  {snapshot.actions.length} actions
                </span>
              )}
            </div>
          </div>

          <span className="text-slate-600 flex-shrink-0">
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </span>
        </button>

        {/* Expanded content */}
        {expanded && (
          <div className="px-3 pb-3 space-y-2 border-t border-white/5 pt-2 animate-slide-up">
            {snapshot.bullets.length > 0 && (
              <div>
                <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                  <Zap size={8} className="text-indigo-400" /> Highlights
                </p>
                <div className="space-y-1">
                  {snapshot.bullets.map((b, i) => (
                    <div key={i} className="flex items-start gap-2 px-2 py-1">
                      <span className="mt-1.5 w-1 h-1 rounded-full bg-indigo-400 flex-shrink-0" />
                      <p className="text-[10px] text-slate-300 leading-snug">{b}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {snapshot.decisions.length > 0 && (
              <div>
                <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                  <Key size={8} className="text-teal-400" /> Decisions
                </p>
                <div className="space-y-1">
                  {snapshot.decisions.map((d, i) => (
                    <div key={i} className="flex items-start gap-2 px-2 py-1">
                      <span className="mt-1.5 w-1 h-1 rounded-full bg-teal-400 flex-shrink-0" />
                      <p className="text-[10px] text-slate-300 leading-snug">{d}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {snapshot.actions.length > 0 && (
              <div>
                <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                  <CheckSquare size={8} className="text-violet-400" /> Actions
                </p>
                <div className="space-y-1">
                  {snapshot.actions.map((a, i) => (
                    <div key={i} className="flex items-start gap-2 px-2 py-1">
                      <CheckSquare size={8} className="mt-1 text-violet-400 flex-shrink-0" />
                      <p className="text-[10px] text-slate-300 leading-snug">{a}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Meeting Card ─────────────────────────────────────

function MeetingCard({
  meeting,
  isSelected,
  onClick,
}: {
  meeting: Meeting;
  isSelected: boolean;
  onClick: () => void;
}) {
  const { deleteMeetingById, generateSummary, summaryStatus } = useMeetMindStore();
  const speakers = [...new Set(meeting.transcript.map((e) => e.speaker))];
  const duration = meeting.endTime
    ? formatDurationMs(meeting.endTime - meeting.startTime)
    : "Ongoing";
  const snapshots = meeting.liveSummaryHistory ?? [];

  const platformColors: Record<string, string> = {
    "google-meet": "#4285f4",
    zoom: "#2d8cff",
    teams: "#6264a7",
    unknown: "#6366f1",
  };

  return (
    <div
      className={`rounded-2xl border transition-all duration-200 overflow-hidden
        ${isSelected
          ? "border-indigo-500/40 bg-indigo-500/5"
          : "border-white/5 bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/10"
        }`}
    >
      {/* Card header — always clickable */}
      <div onClick={onClick} className="flex items-start gap-3 p-3 cursor-pointer">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: platformColors[meeting.platform] + "25" }}
        >
          <span className="text-base">
            {meeting.platform === "google-meet" ? "🎥" : meeting.platform === "zoom" ? "💬" : "📞"}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-slate-200 truncate">{meeting.title}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {formatRelativeTime(meeting.startTime)} · {format(meeting.startTime, "MMM d, h:mm a")}
          </p>
        </div>
        {snapshots.length > 0 && (
          <span className="text-[9px] font-bold text-indigo-400 bg-indigo-500/15 px-2 py-0.5 rounded-full flex-shrink-0">
            {snapshots.length} snapshots
          </span>
        )}
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 px-3 py-2 border-t border-white/[0.04] bg-black/10">
        <div className="flex items-center gap-1 text-slate-600">
          <Clock size={10} />
          <span className="text-[10px]">{duration}</span>
        </div>
        <div className="flex items-center gap-1 text-slate-600">
          <Mic size={10} />
          <span className="text-[10px]">{meeting.transcript.length} entries</span>
        </div>
        <div className="flex items-center gap-1 text-slate-600">
          <Users size={10} />
          <span className="text-[10px]">{speakers.length} speakers</span>
        </div>
      </div>

      {/* Expanded content */}
      {isSelected && (
        <div className="animate-slide-up">
          {/* Action buttons */}
          <div className="flex gap-1.5 px-3 py-2 border-t border-indigo-500/15 bg-indigo-500/5">
            <Button
              variant="primary"
              size="sm"
              className="flex-1 text-[11px]"
              icon={<Sparkles size={11} />}
              onClick={(e) => {
                e.stopPropagation();
                generateSummary(meeting.id);
              }}
              loading={summaryStatus === "loading"}
            >
              Summarize
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="text-[11px]"
              icon={<FileText size={11} />}
              onClick={(e) => {
                e.stopPropagation();
                exportMeeting(meeting, "markdown");
              }}
            >
              MD
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="text-[11px]"
              icon={<FileJson size={11} />}
              onClick={(e) => {
                e.stopPropagation();
                exportMeeting(meeting, "json");
              }}
            >
              JSON
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                deleteMeetingById(meeting.id);
              }}
            >
              <Trash2 size={11} />
            </Button>
          </div>

          {/* Live Summary History Timeline */}
          {snapshots.length > 0 && (
            <div className="px-3 pb-3 border-t border-white/5">
              <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wider py-2 flex items-center gap-1.5">
                <History size={9} />
                Minute-by-Minute History ({snapshots.length})
              </p>

              {/* Vertical timeline line */}
              <div className="relative">
                <div className="absolute left-[5px] top-0 bottom-0 w-[1px] bg-gradient-to-b from-indigo-500/40 to-transparent" />
                <div className="space-y-2">
                  {[...snapshots].reverse().map((snap, i) => (
                    <SnapshotCard
                      key={snap.updatedAt}
                      snapshot={snap}
                      index={snapshots.length - 1 - i}
                      meetingStart={meeting.startTime}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* No snapshots message */}
          {snapshots.length === 0 && (
            <div className="px-3 pb-3 pt-2 border-t border-white/5">
              <p className="text-[10px] text-slate-600 text-center py-2">
                No live summary snapshots recorded for this meeting.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Live Meeting Banner ─────────────────────────────

function LiveMeetingBanner() {
  const { currentMeeting, captureStatus } = useMeetMindStore();
  if (captureStatus !== "active" || !currentMeeting) return null;

  const snapshots = currentMeeting.liveSummaryHistory ?? [];

  return (
    <div className="mx-4 mb-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
      <div className="flex items-center gap-2 mb-1">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
        </span>
        <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
          Live Meeting
        </span>
        <span className="ml-auto text-[9px] text-emerald-600">
          {snapshots.length} snapshot{snapshots.length !== 1 ? "s" : ""} so far
        </span>
      </div>
      <p className="text-[10px] text-slate-500 truncate">{currentMeeting.title}</p>
      {snapshots.length > 0 && (
        <div className="mt-2 space-y-1">
          {[...snapshots].reverse().slice(0, 2).map((snap) => (
            <div
              key={snap.updatedAt}
              className="flex items-start gap-2 px-2 py-1 rounded-lg bg-black/20"
            >
              <span className="text-[8px] font-bold text-indigo-400 whitespace-nowrap mt-0.5">
                {format(snap.updatedAt, "h:mm a")}
              </span>
              <p className="text-[10px] text-slate-400 truncate">
                {snap.bullets[0] ?? "No highlights"}
              </p>
            </div>
          ))}
          {snapshots.length > 2 && (
            <p className="text-[9px] text-slate-600 text-center">
              +{snapshots.length - 2} more — end meeting to see full history
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────

export function HistoryPanel() {
  const {
    meetings,
    selectedMeetingId,
    selectMeeting,
    loadMeetings,
    currentMeeting,
    captureStatus,
  } = useMeetMindStore();

  useEffect(() => {
    loadMeetings();
  }, []);

  // Also reload when a meeting ends (so new meeting appears in list)
  useEffect(() => {
    if (captureStatus === "inactive") {
      loadMeetings();
    }
  }, [captureStatus]);

  const hasAnything =
    meetings.length > 0 || (captureStatus === "active" && currentMeeting);

  if (!hasAnything) {
    return (
      <EmptyState
        icon={<History size={28} />}
        title="No meetings yet"
        description="Completed meetings will appear here with their transcripts and AI summaries."
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
        <p className="text-xs font-medium text-slate-400">
          {meetings.length} meeting{meetings.length !== 1 ? "s" : ""}
        </p>
        <p className="text-[10px] text-slate-600">Click to expand & view history</p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {/* Live meeting banner at the top */}
        <LiveMeetingBanner />

        {meetings.map((meeting) => (
          <MeetingCard
            key={meeting.id}
            meeting={meeting}
            isSelected={selectedMeetingId === meeting.id}
            onClick={() =>
              selectMeeting(selectedMeetingId === meeting.id ? null : meeting.id)
            }
          />
        ))}
      </div>
    </div>
  );
}
