import { useEffect, useRef, useCallback } from "react";
import { useMeetMindStore } from "../../store/meetmind";
import { getSpeakerColor, formatTimestamp } from "../../utils/helpers";
import { Button, EmptyState, Badge, Tooltip, cn } from "../ui";
import { Mic, MicOff, Trash2, Users, Clock } from "lucide-react";

// ─── Speaker Avatar ───────────────────────────────────

function SpeakerAvatar({ name, color }: { name: string; color: string }) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div
      className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0 mt-0.5"
      style={{ backgroundColor: color + "33", border: `1.5px solid ${color}55` }}
    >
      <span style={{ color }}>{initials || "?"}</span>
    </div>
  );
}

// ─── Transcript Entry Row ─────────────────────────────

interface EntryProps {
  speaker: string;
  text: string;
  timestamp: number;
  color: string;
  isNew?: boolean;
}

function TranscriptEntryRow({ speaker, text, timestamp, color, isNew }: EntryProps) {
  return (
    <div
      className={cn(
        "flex gap-3 py-3 px-4 rounded-xl transition-all duration-300",
        isNew
          ? "bg-indigo-500/5 border border-indigo-500/15 animate-slide-up"
          : "hover:bg-white/[0.02]"
      )}
    >
      <SpeakerAvatar name={speaker} color={color} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-semibold" style={{ color }}>
            {speaker}
          </span>
          <span className="text-[10px] text-slate-600 font-mono">
            {formatTimestamp(timestamp)}
          </span>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed break-words">{text}</p>
      </div>
    </div>
  );
}

// ─── Live Badge ───────────────────────────────────────

function LiveBadge() {
  return (
    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/15 border border-red-500/25">
      <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-recording" />
      <span className="text-[10px] font-semibold text-red-400 uppercase tracking-wider">Live</span>
    </div>
  );
}

// ─── Stats Bar ────────────────────────────────────────

function StatsBar({ entryCount, speakers }: { entryCount: number; speakers: string[] }) {
  return (
    <div className="flex items-center gap-4 px-4 py-2 bg-white/[0.02] border-b border-white/5">
      <div className="flex items-center gap-1.5 text-slate-500">
        <Users size={11} />
        <span className="text-[11px]">{speakers.length} speaker{speakers.length !== 1 ? "s" : ""}</span>
      </div>
      <div className="flex items-center gap-1.5 text-slate-500">
        <Mic size={11} />
        <span className="text-[11px]">{entryCount} entries</span>
      </div>
      <div className="flex gap-1 ml-auto">
        {speakers.slice(0, 5).map((s) => (
          <div
            key={s}
            className="w-4 h-4 rounded-full text-[8px] flex items-center justify-center font-bold text-white"
            style={{
              backgroundColor: getSpeakerColor(s) + "55",
              border: `1px solid ${getSpeakerColor(s)}66`,
              color: getSpeakerColor(s),
            }}
          >
            {s[0]}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────

export function TranscriptPanel() {
  const {
    currentMeeting,
    captureStatus,
    settings,
    clearCurrentTranscript,
    setActiveTab,
  } = useMeetMindStore();

  const scrollRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const transcript = currentMeeting?.transcript ?? [];
  const speakers = [...new Set(transcript.map((e) => e.speaker))];

  // Auto-scroll
  useEffect(() => {
    if (!settings.autoScroll) return;
    if (transcript.length !== lastCount.current) {
      lastCount.current = transcript.length;
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [transcript.length, settings.autoScroll]);

  if (captureStatus === "inactive" || !currentMeeting) {
    return (
      <div className="flex-1 flex flex-col">
        <EmptyState
          icon={<Mic size={28} />}
          title="No active meeting"
          description="Join a Google Meet session and the extension will automatically start capturing captions."
        />
        <div className="px-4 pb-4">
          <div className="p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/10">
            <p className="text-xs text-indigo-400 font-medium mb-1">💡 How it works</p>
            <ul className="text-xs text-slate-500 space-y-1">
              <li>• Open Google Meet in this browser</li>
              <li>• Enable live captions in Meet settings</li>
              <li>• MeetMind detects and captures automatically</li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  if (transcript.length === 0) {
    return (
      <div className="flex-1 flex flex-col">
        <StatsBar entryCount={0} speakers={[]} />
        <EmptyState
          icon={<Mic size={28} />}
          title="Waiting for captions…"
          description="Make sure Live Captions are enabled in Google Meet (CC button)."
        />
        <div className="flex justify-center pb-4">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs text-slate-400">Listening</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <StatsBar entryCount={transcript.length} speakers={speakers} />

      {/* Transcript list */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto py-2 space-y-0.5 min-h-0"
      >
        {transcript.map((entry, i) => (
          <TranscriptEntryRow
            key={entry.id}
            speaker={entry.speaker}
            text={entry.text}
            timestamp={entry.timestamp}
            color={getSpeakerColor(entry.speaker, settings.speakerColors)}
            isNew={i === transcript.length - 1}
          />
        ))}
      </div>

      {/* Footer actions */}
      <div className="flex gap-2 px-4 py-3 border-t border-white/5 bg-black/20">
        <Button
          variant="primary"
          size="sm"
          className="flex-1"
          onClick={() => setActiveTab("summary")}
        >
          Generate Summary
        </Button>
        <Tooltip content="Clear transcript">
          <Button
            variant="ghost"
            size="sm"
            onClick={clearCurrentTranscript}
          >
            <Trash2 size={14} />
          </Button>
        </Tooltip>
      </div>
    </div>
  );
}
