import { useEffect } from "react";
import { useMeetMindStore } from "../../store/meetmind";
import { Button, Card, EmptyState, Badge } from "../ui";
import {
  History,
  Trash2,
  Sparkles,
  FileText,
  FileJson,
  ChevronRight,
  Clock,
  Users,
  Mic,
} from "lucide-react";
import { format } from "date-fns";
import { exportMeeting } from "../../utils/export";
import { formatDurationMs, formatRelativeTime } from "../../utils/helpers";
import type { Meeting } from "../../types";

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

  const platformColors: Record<string, string> = {
    "google-meet": "#4285f4",
    zoom: "#2d8cff",
    teams: "#6264a7",
    unknown: "#6366f1",
  };

  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border transition-all duration-200 cursor-pointer overflow-hidden
        ${isSelected
          ? "border-indigo-500/40 bg-indigo-500/5"
          : "border-white/5 bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/10"
        }`}
    >
      {/* Card header */}
      <div className="flex items-start gap-3 p-3">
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
        {meeting.summary && (
          <Badge variant="success" size="sm">AI</Badge>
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

      {/* Actions (shown when selected) */}
      {isSelected && (
        <div className="flex gap-1.5 px-3 py-2 border-t border-indigo-500/15 bg-indigo-500/5 animate-slide-up">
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
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────

export function HistoryPanel() {
  const { meetings, selectedMeetingId, selectMeeting, loadMeetings } = useMeetMindStore();

  useEffect(() => {
    loadMeetings();
  }, []);

  if (meetings.length === 0) {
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
        <p className="text-[10px] text-slate-600">Click to expand</p>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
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
