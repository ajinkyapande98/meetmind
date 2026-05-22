import { useState, useEffect } from "react";
import { useMeetMindStore } from "../../store/meetmind";
import { searchTranscripts, formatTimestamp } from "../../utils/helpers";
import { EmptyState, Input } from "../ui";
import { Search, MessageSquare } from "lucide-react";
import type { SearchResult } from "../../types";

function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <span>{text}</span>;
  const parts = text.split(new RegExp(`(${query})`, "gi"));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <mark key={i} className="bg-indigo-500/40 text-indigo-200 rounded px-0.5">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

function SearchResultRow({ result, query }: { result: SearchResult; query: string }) {
  return (
    <div className="p-3 rounded-xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.04] transition-colors animate-slide-up">
      <div className="flex items-center gap-2 mb-1.5">
        <span className="text-xs font-semibold text-indigo-400">{result.speaker}</span>
        <span className="text-[10px] text-slate-600 font-mono">{formatTimestamp(result.timestamp)}</span>
      </div>
      <p className="text-xs text-slate-400 leading-relaxed">
        <HighlightText text={result.highlight} query={query} />
      </p>
    </div>
  );
}

export function SearchPanel() {
  const { meetings, searchQuery, setSearchQuery } = useMeetMindStore();
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setResults([]);
      return;
    }
    setIsSearching(true);
    const timeout = setTimeout(() => {
      const found = searchTranscripts(meetings, searchQuery);
      setResults(found);
      setIsSearching(false);
    }, 250);
    return () => clearTimeout(timeout);
  }, [searchQuery, meetings]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-4 pt-3 pb-2">
        <Input
          icon={<Search size={14} />}
          placeholder="Search across all transcripts…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          autoFocus
        />
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4">
        {!searchQuery.trim() ? (
          <EmptyState
            icon={<Search size={24} />}
            title="Search transcripts"
            description="Search by speaker name or keywords across all your meeting transcripts."
          />
        ) : isSearching ? (
          <div className="flex justify-center py-8">
            <div className="flex gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-400 dot-1" />
              <span className="w-2 h-2 rounded-full bg-violet-400 dot-2" />
              <span className="w-2 h-2 rounded-full bg-teal-400 dot-3" />
            </div>
          </div>
        ) : results.length === 0 ? (
          <EmptyState
            icon={<MessageSquare size={24} />}
            title="No results"
            description={`No transcript entries matching "${searchQuery}"`}
          />
        ) : (
          <div className="space-y-2">
            <p className="text-[11px] text-slate-500 mb-3">
              {results.length} result{results.length !== 1 ? "s" : ""} for "{searchQuery}"
            </p>
            {results.slice(0, 50).map((r) => (
              <SearchResultRow key={r.entryId} result={r} query={searchQuery} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
