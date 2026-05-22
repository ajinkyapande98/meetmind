/**
 * MeetMind AI – Google Meet Content Script
 * Injected into meet.google.com to capture live captions via MutationObserver
 */
export const config = {
  matches: ["https://meet.google.com/*"],
  run_at: "document_idle",
};

import type { TranscriptEntry, MeetStartedMessage, TranscriptMessage, MeetEndedMessage } from "../types";
import { generateId } from "../utils/helpers";
import { getSettings } from "../services/db";

// ─── State ───────────────────────────────────────────────────

let meetingId: string | null = null;
let captureObserver: MutationObserver | null = null;
let meetingCheckInterval: ReturnType<typeof setInterval> | null = null;
let lastCaptures: Map<string, number> = new Map(); // Deduplicate recent entries
let styleEl: HTMLStyleElement | null = null;
const DEDUP_WINDOW_MS = 3000;

// ─── Caption DOM Selectors ───────────────────────────────────
const CAPTION_SELECTORS = [
  '.CNusmb',
  '.iTTPOb',
];

const CAPTION_CONTAINER_SELECTORS = [
  '.a4cQT',
  '[jsname="Q3Rzgf"]',
  '.iOke5',
];

// ─── Helpers ─────────────────────────────────────────────────
async function applyCaptionStyles() {
  try {
    const settings = await getSettings();
    if (settings.hideNativeCaptions) {
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = "meetmind-hide-captions";
        styleEl.textContent = `
          .a4cQT, .iOke5, [jsname="Q3Rzgf"] {
            opacity: 0 !important;
            pointer-events: none !important;
            z-index: -9999 !important;
          }
        `;
        document.head.appendChild(styleEl);
      }
    } else {
      if (styleEl) {
        styleEl.remove();
        styleEl = null;
      }
    }
  } catch (err) {
    console.error("[MeetMind] Error applying styles:", err);
  }
}

function getMeetingTitle(): string {
  const titleEl = document.querySelector<HTMLElement>(
    '[data-meeting-title], .u6vdEc, .wnPUne, [jsname="r4nke"]'
  );
  if (titleEl?.textContent) return titleEl.textContent.trim();
  return document.title.replace("Google Meet –", "").replace("Google Meet -", "").trim() || "Google Meet";
}

/**
 * Returns true ONLY when the URL is a real Google Meet room.
 * Real meeting URLs look like: meet.google.com/abc-defg-hij
 * Landing/home pages like meet.google.com/landing are excluded.
 */
function isRealMeetingUrl(): boolean {
  // Must match pattern: /[a-z]+-[a-z]+-[a-z]+  (3 hyphen-separated segments)
  return /^\/[a-z]+-[a-z]+-[a-z]+/.test(window.location.pathname);
}

function isInMeeting(): boolean {
  // First check: URL must be a real meeting room
  if (!isRealMeetingUrl()) return false;

  // Then check DOM indicators
  return !!(
    document.querySelector('[jsname="CQylAd"]') ||  // End call button
    document.querySelector('[data-is-muted]') ||
    document.querySelector('[jsname="r4nke"]') ||
    document.querySelector('.uGOf1d') ||             // Video grid container
    document.querySelector('[data-allocation-index]') // Participant tile
  );
}

function extractSpeakerAndText(node: Element): { speaker: string; text: string; blockId: string } | null {
  // Ignore buttons and icons
  if (node.tagName === 'BUTTON' || node.tagName === 'SVG' || node.closest('button') || node.closest('svg')) return null;

  // Ignore settings menus, language selectors, and dropdowns
  if (node.closest('[role="menu"]') || node.closest('[role="menuitem"]') || node.closest('[role="dialog"]') || node.closest('[role="listbox"]') || node.closest('[role="option"]')) {
    return null;
  }

  // MUST be inside a valid caption container! (Filters out UI toasts and system messages)
  if (!node.closest('.a4cQT') && !node.closest('[jsname="Q3Rzgf"]') && !node.closest('.iOke5')) {
    return null;
  }

  let speaker = "Unknown";
  let text = "";
  let blockId = "";

  // The node itself might be the text container or the wrapper.
  const wrapper = node.closest('.iTTPOb') || node.parentElement;
  if (wrapper) {
    blockId = wrapper.getAttribute("data-meetmind-id") || "";
    if (!blockId) {
      blockId = generateId("block");
      wrapper.setAttribute("data-meetmind-id", blockId);
    }

    const speakerEl = wrapper.querySelector('.KF4T6b, .zs7s8d, [data-sender-name]');
    if (speakerEl && speakerEl.textContent) {
      speaker = speakerEl.textContent.trim();
    }
  } else {
    blockId = generateId("block");
  }

  // Fallback to data attributes on node or its parents
  if (speaker === "Unknown" || !speaker) {
    const elWithSender = node.closest('[data-sender-name]');
    if (elWithSender) {
      speaker = elWithSender.getAttribute('data-sender-name') || "Unknown";
    }
  }

  // Identify text
  if (node.classList && node.classList.contains('CNusmb')) {
    text = node.textContent || "";
  } else {
    const textEl = node.querySelector('.CNusmb');
    if (textEl) {
      text = textEl.textContent || "";
    } else {
      text = node.textContent || "";
    }
  }

  text = text.trim();

  // Filter out unwanted system texts and settings menu items
  if (!text || text.length < 2) return null;
  
  const ignoreList = [
    'mic_off', 'mic', 'Presenting', 'You are presenting', 'Stop presenting',
    'language', 'BETA', 'Font size', 'Default', 'Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Jumbo',
    'Font color', 'White', 'Black', 'Blue', 'Green', 'Red', 'Yellow', 'Cyan', 'Magenta',
    'Open caption settings'
  ];
  
  if (ignoreList.includes(text)) return null;

  // Sometimes languages have suffixes like "English (UK)" or "Afrikaans (South Africa)"
  if (/^[A-Z][a-z]+ \([A-Za-z ]+\)$/.test(text) || text === "English" || text === "Dutch" || text === "French" || text === "German" || text === "Hindi" || text === "Italian" || text === "Japanese" || text === "Korean" || text === "Russian" || text === "Swahili") {
    return null;
  }

  // Remove speaker from text if it's prepended
  if (text.startsWith(speaker)) {
    text = text.slice(speaker.length).trim();
  }

  if (!text) return null;
  return { speaker, text, blockId };
}

// ─── Caption Capture ─────────────────────────────────────────

function captureFromNode(node: Element): void {
  const result = extractSpeakerAndText(node);
  if (!result) return;

  const { speaker, text, blockId } = result;
  if (!text || text.length < 3) return;

  // Throttle only if exact same text for the same block is sent too often
  const key = `${blockId}::${text}`;
  const lastTime = lastCaptures.get(key) ?? 0;
  if (Date.now() - lastTime < 500) return;
  lastCaptures.set(key, Date.now());

  // Cleanup old dedup entries
  if (lastCaptures.size > 100) {
    const cutoff = Date.now() - 5000;
    for (const [k, t] of lastCaptures) {
      if (t < cutoff) lastCaptures.delete(k);
    }
  }

  const entry: TranscriptEntry = {
    id: generateId("entry"),
    blockId,
    speaker,
    text,
    timestamp: Date.now(),
    platform: "google-meet",
  };

  const msg: TranscriptMessage = {
    type: "TRANSCRIPT_ENTRY",
    payload: entry,
  };

  try {
    chrome.runtime.sendMessage(msg).catch(() => {
      // Background worker might be asleep
    });
  } catch (err) {
    if (String(err).includes("Extension context invalidated")) {
      stopCapturing();
      if (meetingCheckInterval) clearInterval(meetingCheckInterval);
    }
  }
}

// ─── MutationObserver Setup ──────────────────────────────────

function findCaptionContainer(): Element | null {
  for (const sel of CAPTION_CONTAINER_SELECTORS) {
    const el = document.querySelector(sel);
    if (el) return el;
  }
  return document.body;
}

function startCapturing(): void {
  if (captureObserver) return; // Already observing

  const target = findCaptionContainer();
  if (!target) return;

  captureObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of Array.from(mutation.addedNodes)) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        const el = node as Element;

        // Check if node itself is a caption
        for (const sel of CAPTION_SELECTORS) {
          if (el.matches?.(sel)) {
            captureFromNode(el);
            break;
          }
        }

        // Check children
        for (const sel of CAPTION_SELECTORS) {
          el.querySelectorAll?.(sel).forEach(captureFromNode);
        }
      }

      // Also handle character data changes (live transcript updates)
      if (mutation.type === "characterData" && mutation.target.parentElement) {
        captureFromNode(mutation.target.parentElement);
      }

      // Handle attribute changes
      if (mutation.type === "attributes") {
        const el = mutation.target as Element;
        captureFromNode(el);
      }
    }
  });

  captureObserver.observe(target, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["data-message-text", "data-sender-text"],
  });

  console.log("[MeetMind] Caption observer started on", target);
}

function stopCapturing(): void {
  captureObserver?.disconnect();
  captureObserver = null;
  lastCaptures.clear();
  console.log("[MeetMind] Caption observer stopped");
}

// ─── Meeting Detection ───────────────────────────────────────

function notifyMeetingStart(): void {
  meetingId = generateId("meet");
  const msg: MeetStartedMessage = {
    type: "MEET_STARTED",
    payload: {
      meetingId,
      url: window.location.href,
      title: getMeetingTitle(),
      platform: "google-meet",
    },
  };
  try {
    chrome.runtime.sendMessage(msg).catch(() => {});
  } catch (err) {
    if (String(err).includes("Extension context invalidated")) return;
  }
  startCapturing();
  console.log("[MeetMind] Meeting started:", meetingId);
}

function notifyMeetingEnd(): void {
  if (!meetingId) return;
  const msg: MeetEndedMessage = {
    type: "MEET_ENDED",
    payload: { meetingId },
  };
  try {
    chrome.runtime.sendMessage(msg).catch(() => {});
  } catch (err) {
    // Ignore
  }
  stopCapturing();
  meetingId = null;
  console.log("[MeetMind] Meeting ended");
}

// ─── Main Poll Loop ───────────────────────────────────────────

let wasInMeeting = false;
let hasAttemptedAutoEnable = false;

function pollMeetingStatus(): void {
  const inMeeting = isInMeeting();

  if (inMeeting && !wasInMeeting) {
    wasInMeeting = true;
    hasAttemptedAutoEnable = false;
    // Small delay to let the page fully load
    setTimeout(notifyMeetingStart, 2000);
  } else if (!inMeeting && wasInMeeting) {
    wasInMeeting = false;
    notifyMeetingEnd();
  }

  if (inMeeting) {
    applyCaptionStyles();
  }

  // Auto-enable captions once per meeting if they are not already on
  if (inMeeting && !hasAttemptedAutoEnable) {
    const ccButton = document.querySelector<HTMLButtonElement>('button[aria-label*="Turn on captions"]');
    if (ccButton) {
      ccButton.click();
      console.log("[MeetMind] Auto-enabled captions.");
      hasAttemptedAutoEnable = true;
    } else {
      // If we see "Turn off captions", they are already on
      const ccOffButton = document.querySelector<HTMLButtonElement>('button[aria-label*="Turn off captions"]');
      if (ccOffButton) {
        hasAttemptedAutoEnable = true;
      }
    }
  }
}

// ─── Initialization ───────────────────────────────────────────

function init(): void {
  console.log("[MeetMind] Content script loaded on", window.location.href);

  // ⚡ Early exit: don't start ANY polling on non-meeting pages
  // This prevents memory waste on the landing page, home page, etc.
  if (!isRealMeetingUrl()) {
    console.log("[MeetMind] Not a meeting URL — standing by (no polling started)");

    // Watch for SPA navigation in case user joins a meeting without full page reload
    const navObserver = new MutationObserver(() => {
      if (isRealMeetingUrl() && !meetingCheckInterval) {
        navObserver.disconnect();
        console.log("[MeetMind] Navigated to meeting URL — starting poll loop");
        meetingCheckInterval = setInterval(pollMeetingStatus, 3000);
        pollMeetingStatus();
      }
    });
    navObserver.observe(document.body, { childList: true, subtree: false });
    return;
  }

  meetingCheckInterval = setInterval(pollMeetingStatus, 3000);
  pollMeetingStatus(); // Run immediately
}

// Run on load
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

// Cleanup on unload
window.addEventListener("beforeunload", () => {
  if (meetingCheckInterval) clearInterval(meetingCheckInterval);
  stopCapturing();
});

export {};
