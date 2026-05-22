import { useState, useEffect } from "react";
import { useMeetMindStore } from "../../store/meetmind";
import { Button, Input, Badge } from "../ui";
import {
  Settings,
  Cpu,
  RefreshCw,
  Check,
  ChevronDown,
  Sparkles,
  ExternalLink,
  Eye,
  EyeOff,
  Zap,
} from "lucide-react";
import { OPENROUTER_MODELS } from "../../services/openrouter";

// ─── Ollama Status ────────────────────────────────────

function OllamaStatus() {
  const { isOllamaAvailable, ollamaModels, checkOllamaStatus } = useMeetMindStore();
  const [checking, setChecking] = useState(false);

  const handleCheck = async () => {
    setChecking(true);
    await checkOllamaStatus();
    setChecking(false);
  };

  return (
    <div className="p-3 rounded-xl border border-white/5 bg-white/[0.02]">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-slate-400">Ollama Status</span>
        <Button variant="ghost" size="sm" onClick={handleCheck} loading={checking}>
          <RefreshCw size={12} />
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <div
          className={`w-2 h-2 rounded-full ${isOllamaAvailable ? "bg-emerald-400 animate-pulse" : "bg-red-400"}`}
        />
        <span className={`text-xs font-medium ${isOllamaAvailable ? "text-emerald-400" : "text-red-400"}`}>
          {isOllamaAvailable ? "Connected" : "Not available"}
        </span>
        {isOllamaAvailable && (
          <Badge variant="info" size="sm">{ollamaModels.length} model{ollamaModels.length !== 1 ? "s" : ""}</Badge>
        )}
      </div>
      {!isOllamaAvailable && (
        <p className="text-[10px] text-slate-600 mt-2">
          Start with: <code className="text-amber-400">OLLAMA_ORIGINS="*" ollama serve</code>
        </p>
      )}
    </div>
  );
}

// ─── Settings Panel ───────────────────────────────────

export function SettingsPanel() {
  const { settings, updateSettings, ollamaModels, isOllamaAvailable } = useMeetMindStore();

  const [localUrl, setLocalUrl] = useState(settings.ollamaBaseUrl);
  const [localModel, setLocalModel] = useState(settings.ollamaModel);
  const [localOpenRouterKey, setLocalOpenRouterKey] = useState(settings.openrouterApiKey ?? "");
  const [localOpenRouterModel, setLocalOpenRouterModel] = useState(settings.openrouterModel ?? "google/gemini-2.5-flash");
  const [showKey, setShowKey] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setLocalUrl(settings.ollamaBaseUrl);
    setLocalModel(settings.ollamaModel);
    setLocalOpenRouterKey(settings.openrouterApiKey ?? "");
    setLocalOpenRouterModel(settings.openrouterModel ?? "google/gemini-2.5-flash");
  }, [settings]);

  const handleSave = async () => {
    await updateSettings({
      ollamaBaseUrl: localUrl,
      ollamaModel: localModel,
      openrouterApiKey: localOpenRouterKey,
      openrouterModel: localOpenRouterModel,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const isOpenRouter = settings.aiProvider === "openrouter";
  const openRouterConfigured = localOpenRouterKey.startsWith("sk-or-v1-") && localOpenRouterKey.length > 20;

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-4 space-y-5">

        {/* ── AI Provider toggle ───────────────────────────── */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-2">
            <Zap size={12} />
            AI Provider
          </p>

          <div className="grid grid-cols-2 gap-2">
            {/* OpenRouter option */}
            <button
              onClick={() => updateSettings({ aiProvider: "openrouter" })}
              className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all duration-200 ${
                isOpenRouter
                  ? "border-indigo-500/50 bg-indigo-500/10 text-indigo-300"
                  : "border-white/5 bg-white/[0.02] text-slate-500 hover:text-slate-300 hover:bg-white/[0.04]"
              }`}
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${isOpenRouter ? "bg-indigo-500/20" : "bg-white/5"}`}>
                <Sparkles size={16} />
              </div>
              <div className="text-center">
                <p className="text-[11px] font-bold">OpenRouter</p>
                <p className="text-[9px] opacity-60 mt-0.5">Cloud Models</p>
              </div>
              {isOpenRouter && (
                <span className="text-[9px] font-bold text-indigo-400 bg-indigo-500/20 px-2 py-0.5 rounded-full">
                  Active
                </span>
              )}
            </button>

            {/* Ollama option */}
            <button
              onClick={() => updateSettings({ aiProvider: "ollama" })}
              className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all duration-200 ${
                !isOpenRouter
                  ? "border-teal-500/50 bg-teal-500/10 text-teal-300"
                  : "border-white/5 bg-white/[0.02] text-slate-500 hover:text-slate-300 hover:bg-white/[0.04]"
              }`}
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${!isOpenRouter ? "bg-teal-500/20" : "bg-white/5"}`}>
                <Cpu size={16} />
              </div>
              <div className="text-center">
                <p className="text-[11px] font-bold">Ollama</p>
                <p className="text-[9px] opacity-60 mt-0.5">Local · Private</p>
              </div>
              {!isOpenRouter && (
                <span className="text-[9px] font-bold text-teal-400 bg-teal-500/20 px-2 py-0.5 rounded-full">
                  Active
                </span>
              )}
            </button>
          </div>
        </div>

        {/* ── OpenRouter Config (shown when OpenRouter selected) ────── */}
        {isOpenRouter && (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-2">
              <Sparkles size={12} />
              OpenRouter Configuration
            </p>

            <div className="p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/20">
              <p className="text-[11px] text-indigo-300 font-medium mb-1">
                🌐 Access hundreds of AI models
              </p>
              <p className="text-[10px] text-slate-500 mb-2">
                Get your OpenRouter API key:
              </p>
              <a
                href="https://openrouter.ai/settings/keys"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 text-[10px] text-indigo-400 hover:text-indigo-300 transition-colors"
              >
                <ExternalLink size={10} />
                openrouter.ai/settings/keys
              </a>
            </div>

            {/* API Key input */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-slate-400">API Key</label>
              <div className="relative">
                <input
                  type={showKey ? "text" : "password"}
                  value={localOpenRouterKey}
                  onChange={(e) => setLocalOpenRouterKey(e.target.value)}
                  placeholder="sk-or-v1-..."
                  className="w-full bg-white/5 border border-white/10 rounded-xl text-sm text-slate-200 px-3 py-2 pr-10 focus:outline-none focus:border-indigo-500/50 placeholder-slate-600"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
              {localOpenRouterKey && (
                <p className={`text-[10px] ${openRouterConfigured ? "text-emerald-400" : "text-amber-400"}`}>
                  {openRouterConfigured ? "✓ Key looks valid" : "Key should start with 'sk-or-v1-'"}
                </p>
              )}
            </div>

            {/* Model selector */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-slate-400">Model</label>
              <div className="relative">
                <select
                  value={localOpenRouterModel}
                  onChange={(e) => setLocalOpenRouterModel(e.target.value)}
                  className="w-full appearance-none bg-white/5 border border-white/10 rounded-xl text-sm text-slate-200 px-3 py-2 pr-8 focus:outline-none focus:border-indigo-500/50"
                >
                  {OPENROUTER_MODELS.map((m) => (
                    <option key={m.id} value={m.id} className="bg-gray-900 text-sm">
                      {m.label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              </div>
              <p className="text-[10px] text-emerald-500">
                ✓ Selected model will be called via OpenRouter
              </p>
            </div>

            <Button
              variant={saved ? "success" : "primary"}
              onClick={handleSave}
              className="w-full"
              icon={saved ? <Check size={14} /> : <Sparkles size={14} />}
            >
              {saved ? "Saved!" : "Save OpenRouter Key"}
            </Button>
          </div>
        )}

        {/* ── Ollama Config (shown when Ollama selected) ────── */}
        {!isOpenRouter && (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-2">
              <Cpu size={12} />
              Ollama Configuration
            </p>

            <OllamaStatus />

            <Input
              label="Ollama Base URL"
              value={localUrl}
              onChange={(e) => setLocalUrl(e.target.value)}
              placeholder="http://localhost:11434"
            />

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-slate-400">Model</label>
              {isOllamaAvailable && ollamaModels.length > 0 ? (
                <div className="relative">
                  <select
                    value={localModel}
                    onChange={(e) => setLocalModel(e.target.value)}
                    className="w-full appearance-none bg-white/5 border border-white/10 rounded-xl text-sm text-slate-200 px-3 py-2 pr-8 focus:outline-none focus:border-indigo-500/50"
                  >
                    {ollamaModels.map((m) => (
                      <option key={m} value={m} className="bg-gray-900">
                        {m}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                </div>
              ) : (
                <Input
                  value={localModel}
                  onChange={(e) => setLocalModel(e.target.value)}
                  placeholder="llama3"
                />
              )}
              <p className="text-[10px] text-slate-600">
                Recommended: llama3, mistral, gemma2
              </p>
            </div>

            <Button
              variant={saved ? "success" : "primary"}
              onClick={handleSave}
              className="w-full"
              icon={saved ? <Check size={14} /> : undefined}
            >
              {saved ? "Saved!" : "Save Configuration"}
            </Button>
          </div>
        )}

        {/* ── Preferences ─────────────────────────────────── */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-2">
            <Settings size={12} />
            Preferences
          </p>

          <div className="space-y-2">
            {[
              { key: "autoScroll" as const, label: "Auto-scroll transcript", desc: "Scroll to latest entry automatically" },
              { key: "hideNativeCaptions" as const, label: "Hide Google Meet captions", desc: "Keep captions on but hidden on video screen" },
              { key: "darkMode" as const, label: "Dark mode", desc: "Dark theme (restart required)" },
            ].map(({ key, label, desc }) => (
              <div
                key={key}
                className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] transition-colors cursor-pointer"
                onClick={() => updateSettings({ [key]: !settings[key] })}
              >
                <div>
                  <p className="text-xs font-medium text-slate-300">{label}</p>
                  <p className="text-[10px] text-slate-600">{desc}</p>
                </div>
                <div
                  className={`w-9 h-5 rounded-full transition-all duration-300 flex items-center px-0.5 ${
                    settings[key] ? "bg-indigo-600" : "bg-white/10"
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white shadow transition-transform duration-300 ${
                      settings[key] ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── About ───────────────────────────────────────── */}
        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5 text-center">
          <p className="text-xs font-semibold text-slate-400 mb-1">MeetMind AI</p>
          <p className="text-[10px] text-slate-600">v1.0.0 · Gemini free tier · Local Ollama</p>
          <p className="text-[10px] text-slate-600">Your transcripts stay on your device</p>
        </div>
      </div>
    </div>
  );
}
