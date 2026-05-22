/**
 * MeetMind AI – Background Service Worker
 * Handles messages between content scripts and popup
 */
import type {
  ExtensionMessage,
  Meeting,
  TranscriptEntry,
  MeetStartedMessage,
  MeetEndedMessage,
  TranscriptMessage,
} from "../types";
import { saveMeeting, getMeeting, getAllMeetings } from "../services/db";
import { generateId } from "../utils/helpers";

// ─── In-memory current meeting state ─────────────────────────

let currentMeeting: Meeting | null = null;

async function setCurrentMeeting(meeting: Meeting | null) {
  currentMeeting = meeting;
  if (meeting) {
    await chrome.storage.local.set({ currentMeetingId: meeting.id });
  } else {
    await chrome.storage.local.remove('currentMeetingId');
  }
}

async function restoreState() {
  if (currentMeeting) return;
  const data = await chrome.storage.local.get('currentMeetingId');
  if (data.currentMeetingId) {
    const meeting = await getMeeting(data.currentMeetingId);
    if (meeting && !meeting.endTime) {
      currentMeeting = meeting;
    }
  }
}

// ─── Message Handling ─────────────────────────────────────────

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, _sender, sendResponse) => {
    handleMessage(message, sendResponse);
    return true; // Keep channel open for async
  }
);

async function handleMessage(
  message: ExtensionMessage,
  sendResponse: (response?: unknown) => void
): Promise<void> {
  try {
    await restoreState();

    switch (message.type) {
      case "PING":
        sendResponse({ status: "ok" });
        break;

      case "MEET_STARTED": {
        const msg = message as MeetStartedMessage;
        const { meetingId, url, title, platform } = msg.payload;

        const newMeeting: Meeting = {
          id: meetingId,
          title,
          platform,
          url,
          startTime: Date.now(),
          transcript: [],
        };

        await saveMeeting(newMeeting);
        await setCurrentMeeting(newMeeting);
        notifyPopup({ type: "MEET_STARTED", payload: msg.payload });
        sendResponse({ ok: true });
        break;
      }

      case "MEET_ENDED": {
        const msg = message as MeetEndedMessage;
        if (currentMeeting && currentMeeting.id === msg.payload.meetingId) {
          const endedMeeting = { ...currentMeeting, endTime: Date.now() };
          await saveMeeting(endedMeeting);
          await setCurrentMeeting(null);
          notifyPopup({ type: "MEET_ENDED", payload: msg.payload });
        }
        sendResponse({ ok: true });
        break;
      }

      case "TRANSCRIPT_ENTRY": {
        const msg = message as TranscriptMessage;
        const entry: TranscriptEntry = msg.payload;

        if (currentMeeting) {
          const updatedMeeting = {
            ...currentMeeting,
            transcript: [...currentMeeting.transcript, entry],
          };
          await setCurrentMeeting(updatedMeeting);
          // Persist every 5 entries
          if (updatedMeeting.transcript.length % 5 === 0) {
            await saveMeeting(updatedMeeting);
          }
        }

        // Forward to popup if open
        notifyPopup({ type: "TRANSCRIPT_ENTRY", payload: entry });
        sendResponse({ ok: true });
        break;
      }

      case "GET_CURRENT_MEETING":
        sendResponse({ meeting: currentMeeting });
        break;

      case "GET_MEETINGS": {
        const meetings = await getAllMeetings();
        sendResponse({ meetings });
        break;
      }

      case "CLEAR_TRANSCRIPT": {
        if (currentMeeting) {
          const clearedMeeting = { ...currentMeeting, transcript: [] };
          await saveMeeting(clearedMeeting);
          await setCurrentMeeting(clearedMeeting);
          notifyPopup({ type: "CLEAR_TRANSCRIPT" });
        }
        sendResponse({ ok: true });
        break;
      }

      default:
        sendResponse({ error: "Unknown message type" });
    }
  } catch (err) {
    console.error("[MeetMind Background] Error handling message:", err);
    sendResponse({ error: String(err) });
  }
}

// ─── Notify popup ─────────────────────────────────────────────

function notifyPopup(message: ExtensionMessage): void {
  chrome.runtime.sendMessage(message).catch(() => {
    // Popup may not be open; ignore
  });
}

// ─── On install ───────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(({ reason }) => {
  console.log("[MeetMind] Extension installed/updated. Reason:", reason);
});

export {};
