import { afterEach, describe, expect, it, vi } from "vitest";

import {
  isSpeechSynthesisSupported,
  selectVoice,
  speakWord,
  unlockSpeechSynthesis,
} from "@/lib/pronunciation";

const originalWindow = globalThis.window;
const originalUtterance = globalThis.SpeechSynthesisUtterance;

afterEach(() => {
  globalThis.window = originalWindow;
  globalThis.SpeechSynthesisUtterance = originalUtterance;
  vi.restoreAllMocks();
});

describe("browser pronunciation engine", () => {
  it("reports unavailable and fails gracefully when SpeechSynthesis is missing", () => {
    // Node environment has no window.speechSynthesis by default.
    expect(isSpeechSynthesisSupported()).toBe(false);
    expect(unlockSpeechSynthesis()).toBe(false);

    const onError = vi.fn();
    expect(speakWord("Honeycomb", { onError })).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("selects preferred voice, falls back cleanly, clamps rate, and cancels prior speech", () => {
    const voices = [
      {
        voiceURI: "fr-FR-1",
        lang: "fr-FR",
        default: false,
        name: "French",
        localService: true,
      },
      {
        voiceURI: "en-GB-1",
        lang: "en-GB",
        default: true,
        name: "English UK",
        localService: true,
      },
      {
        voiceURI: "en-US-2",
        lang: "en-US",
        default: false,
        name: "English US",
        localService: true,
      },
    ] as unknown as SpeechSynthesisVoice[];

    expect(selectVoice(voices, "en-US-2")?.voiceURI).toBe("en-US-2");
    expect(selectVoice(voices, "missing-voice")?.voiceURI).toBe("en-GB-1");
    expect(selectVoice([], "en-US-2")).toBeNull();

    const speakMock = vi.fn();
    const cancelMock = vi.fn();

    class MockUtterance {
      text: string;
      volume = 1;
      rate = 1;
      lang = "";
      voice: SpeechSynthesisVoice | null = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;

      constructor(text: string) {
        this.text = text;
      }
    }

    globalThis.SpeechSynthesisUtterance =
      MockUtterance as unknown as typeof SpeechSynthesisUtterance;
    globalThis.window = {
      speechSynthesis: {
        speak: speakMock,
        cancel: cancelMock,
        getVoices: () => voices,
      },
    } as unknown as Window & typeof globalThis;

    expect(isSpeechSynthesisSupported()).toBe(true);
    expect(unlockSpeechSynthesis()).toBe(true);
    expect(speakMock).toHaveBeenCalledTimes(1);

    const spoke = speakWord("Chrysalis", {
      rate: 3.5, // clamped to 2.0
      voiceUri: "en-US-2",
    });
    expect(spoke).toBe(true);
    expect(cancelMock).toHaveBeenCalledTimes(2);
    expect(speakMock).toHaveBeenCalledTimes(2);

    const spokenUtterance = speakMock.mock.calls[1][0] as MockUtterance;
    expect(spokenUtterance.text).toBe("Chrysalis");
    expect(spokenUtterance.rate).toBe(2.0);
    expect(spokenUtterance.voice?.voiceURI).toBe("en-US-2");
  });
});
