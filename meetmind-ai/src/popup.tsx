import { useEffect, useCallback } from "react";
import { useMeetMindStore } from "./store/meetmind";
import { TranscriptPanel } from "./components/transcript/TranscriptPanel";
import { SummaryPanel } from "./components/summary/SummaryPanel";
import { HistoryPanel } from "./components/history/HistoryPanel";
import { SearchPanel } from "./components/history/SearchPanel";
import { SettingsPanel } from "./components/history/SettingsPanel";
import { SnapshotsPanel } from "./components/summary/SnapshotsPanel";
import { Badge } from "./components/ui";
import { cn } from "./components/ui";
import {
  Mic,
  Sparkles,
  History,
  Search,
  Settings,
  BrainCircuit,
  Timer,
} from "lucide-react";
import type { ExtensionMessage, TranscriptEntry, Meeting } from "./types";
import "./styles/globals.css";

// ─── Nav Item ─────────────────────────────────────────

interface NavItem {
  id: "live" | "summary" | "snapshots" | "history" | "search" | "settings";
  icon: React.ReactNode;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: "live",      icon: <Mic size={16} />,       label: "Live" },
  { id: "summary",   icon: <Sparkles size={16} />,  label: "Summary" },
  { id: "snapshots", icon: <Timer size={16} />,     label: "Snapshots" },
  { id: "history",   icon: <History size={16} />,   label: "History" },
  { id: "settings",  icon: <Settings size={16} />,  label: "Settings" },
];

// ─── Header ───────────────────────────────────────────

function Header() {
  const { captureStatus, currentMeeting, isOllamaAvailable } = useMeetMindStore();
  const isLive = captureStatus === "active";

  return (
    <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06] bg-black/20">
      {/* Logo */}
      <div className="flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
          <BrainCircuit size={16} className="text-white" />
        </div>
        <div>
          <span className="text-sm font-bold gradient-text">MeetMind AI</span>
        </div>
      </div>

      {/* Status indicators */}
      <div className="flex items-center gap-2">
        {/* Ollama status */}
        <div
          className={`w-1.5 h-1.5 rounded-full ${isOllamaAvailable ? "bg-emerald-400" : "bg-slate-600"}`}
          title={isOllamaAvailable ? "Ollama connected" : "Ollama offline"}
        />

        {/* Live indicator */}
        {isLive ? (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/25">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-recording" />
            <span className="text-[10px] font-semibold text-red-400 uppercase tracking-wider">
              {currentMeeting?.platform === "google-meet" ? "Meet" : "Live"}
            </span>
          </div>
        ) : (
          <Badge variant="default" size="sm">Idle</Badge>
        )}
      </div>
    </div>
  );
}

// ─── Bottom Nav ───────────────────────────────────────

function BottomNav() {
  const { activeTab, setActiveTab, currentMeeting } = useMeetMindStore();
  const transcriptCount = currentMeeting?.transcript?.length ?? 0;

  return (
    <nav className="flex border-t border-white/[0.06] bg-black/20">
      {NAV_ITEMS.map(({ id, icon, label }) => {
        const isActive = activeTab === id;
        const showBadge = id === "live" && transcriptCount > 0;

        return (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={cn(
              "flex-1 flex flex-col items-center gap-1 py-2.5 px-1 transition-all duration-200 relative",
              isActive
                ? "text-indigo-400"
                : "text-slate-600 hover:text-slate-400"
            )}
          >
            <div className="relative">
              {icon}
              {showBadge && (
                <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-indigo-500 text-[7px] text-white flex items-center justify-center font-bold">
                  {transcriptCount > 9 ? "9+" : transcriptCount}
                </span>
              )}
            </div>
            <span className="text-[9px] font-medium">{label}</span>
            {isActive && (
              <span className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full bg-indigo-400" />
            )}
          </button>
        );
      })}
    </nav>
  );
}

// ─── Tab Content ──────────────────────────────────────

function TabContent() {
  const { activeTab } = useMeetMindStore();
  return (
    <div className="flex-1 flex flex-col min-h-0 animate-fade-in">
      {activeTab === "live"      && <TranscriptPanel />}
      {activeTab === "summary"   && <SummaryPanel />}
      {activeTab === "snapshots" && <SnapshotsPanel />}
      {activeTab === "history"   && <HistoryPanel />}
      {activeTab === "search"    && <SearchPanel />}
      {activeTab === "settings"  && <SettingsPanel />}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────

function App() {
  const { initApp, addTranscriptEntry, startMeeting, endMeeting } = useMeetMindStore();

  // Init on mount
  useEffect(() => {
    initApp();
  }, []);

  // Listen for messages from background / content scripts
  const handleMessage = useCallback(
    (message: ExtensionMessage) => {
      switch (message.type) {
        case "TRANSCRIPT_ENTRY": {
          addTranscriptEntry(message.payload as TranscriptEntry);
          break;
        }
        case "MEET_STARTED": {
          const { url, title, platform } = message.payload as {
            meetingId: string;
            url: string;
            title: string;
            platform: Meeting["platform"];
          };
          startMeeting(url, title, platform);
          break;
        }
        case "MEET_ENDED": {
          endMeeting();
          break;
        }
      }
    },
    [addTranscriptEntry, startMeeting, endMeeting]
  );

  useEffect(() => {
    chrome.runtime.onMessage.addListener(handleMessage);
    return () => chrome.runtime.onMessage.removeListener(handleMessage);
  }, [handleMessage]);

  // Also poll background for current meeting on open
  useEffect(() => {
    chrome.runtime.sendMessage({ type: "GET_CURRENT_MEETING" }, (res) => {
      if (res?.meeting) {
        const m: Meeting = res.meeting;
        startMeeting(m.url, m.title, m.platform);
        m.transcript.forEach((e: TranscriptEntry) => addTranscriptEntry(e));
      }
    });
  }, []);

  return (
    <div
      className="flex flex-col bg-[#0d0f1a]"
      style={{ width: 420, height: 600, overflow: "hidden" }}
    >
      <Header />
      <TabContent />
      <BottomNav />
    </div>
  );
}

export default App;
