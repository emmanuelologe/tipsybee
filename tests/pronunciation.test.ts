import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_SPEECH_RATE,
  isSpeechSynthesisSupported,
  playPronunciation,
  selectVoice,
  speakWord,
  stopSpeaking,
  unlockSpeechSynthesis,
} from "@/lib/pronunciation";
import {
  clearDictionaryAudioCache,
  extractMp3AudioUrl,
  lookupDictionaryAudioUrl,
} from "@/lib/pronunciation/dictionary";

const originalWindow = globalThis.window;
const originalUtterance = globalThis.SpeechSynthesisUtterance;

afterEach(() => {
  stopSpeaking();
  clearDictionaryAudioCache();
  globalThis.window = originalWindow;
  globalThis.SpeechSynthesisUtterance = originalUtterance;
  vi.restoreAllMocks();
});

function setupSpeechMocks(voices: SpeechSynthesisVoice[]) {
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

  return { speakMock, cancelMock };
}

describe("pronunciation engine (dictionary MP3 + smart TTS fallback)", () => {
  it("reports unavailable and fails gracefully when SpeechSynthesis is missing", () => {
    expect(isSpeechSynthesisSupported()).toBe(false);
    expect(unlockSpeechSynthesis()).toBe(false);

    const onError = vi.fn();
    expect(speakWord("Honeycomb", { onError })).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("ranks high-quality natural voices above robotic defaults and defaults rate to 0.9", () => {
    const voices = [
      {
        voiceURI: "fr-FR-1",
        lang: "fr-FR",
        default: false,
        name: "French",
        localService: true,
      },
      {
        voiceURI: "espeak-en",
        lang: "en-US",
        default: true,
        name: "eSpeak Default",
        localService: true,
      },
      {
        voiceURI: "samantha",
        lang: "en-US",
        default: false,
        name: "Samantha",
        localService: true,
      },
      {
        voiceURI: "google-us",
        lang: "en-US",
        default: false,
        name: "Google US English",
        localService: false,
      },
    ] as unknown as SpeechSynthesisVoice[];

    expect(selectVoice(voices)?.voiceURI).toBe("google-us");
    expect(selectVoice(voices, "samantha")?.voiceURI).toBe("samantha");
    expect(selectVoice([], "samantha")).toBeNull();

    const { speakMock } = setupSpeechMocks(voices);

    const spoke = speakWord("Chrysalis");
    expect(spoke).toBe(true);
    const utterance = speakMock.mock.calls[0][0] as {
      rate: number;
      voice: SpeechSynthesisVoice | null;
    };
    expect(utterance.rate).toBe(DEFAULT_SPEECH_RATE);
    expect(DEFAULT_SPEECH_RATE).toBe(0.9);
    expect(utterance.voice?.voiceURI).toBe("google-us");
  });

  it("extracts valid MP3 URLs from dictionaryapi.dev payloads and caches lookups", async () => {
    const samplePayload = [
      {
        word: "serendipity",
        phonetics: [
          { audio: "" },
          { audio: "//api.dictionaryapi.dev/media/pronunciations/en/serendipity-uk.mp3" },
          { audio: "https://api.dictionaryapi.dev/media/pronunciations/en/serendipity-us.mp3" },
        ],
      },
    ];

    expect(extractMp3AudioUrl(samplePayload)).toBe(
      "https://api.dictionaryapi.dev/media/pronunciations/en/serendipity-us.mp3",
    );

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => samplePayload,
    });

    const first = await lookupDictionaryAudioUrl("Serendipity", {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    const second = await lookupDictionaryAudioUrl("serendipity", {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(first).toBe(
      "https://api.dictionaryapi.dev/media/pronunciations/en/serendipity-us.mp3",
    );
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("plays dictionary MP3 first and falls back to SpeechSynthesis when MP3 is unavailable or playback fails", async () => {
    const voices = [
      {
        voiceURI: "google-us",
        lang: "en-US",
        default: false,
        name: "Google US English",
        localService: false,
      },
    ] as unknown as SpeechSynthesisVoice[];
    const { speakMock } = setupSpeechMocks(voices);

    const audioPlaySuccess = vi.fn().mockResolvedValue(undefined);
    const createSuccessAudio = vi.fn().mockImplementation(() => ({
      play: audioPlaySuccess,
      pause: vi.fn(),
      currentTime: 0,
      onplaying: null,
      onended: null,
      onerror: null,
    }));

    const modeA = await playPronunciation({
      word: "accommodate",
      ttsFallbackText: "accommodate",
      leadInMs: 0,
      fetchImpl: vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          audioUrl: "https://cdn.example.com/accommodate-us.mp3",
        }),
      }) as unknown as typeof fetch,
      createAudio: createSuccessAudio as unknown as (
        url: string,
      ) => HTMLAudioElement,
    });

    expect(modeA).toBe("audio");
    expect(createSuccessAudio).toHaveBeenCalledWith(
      "https://cdn.example.com/accommodate-us.mp3",
    );
    expect(speakMock).not.toHaveBeenCalled();

    // Playback failure -> automatic TTS fallback.
    const audioPlayFail = vi
      .fn()
      .mockRejectedValue(new Error("Autoplay blocked"));
    const createFailAudio = vi.fn().mockImplementation(() => ({
      play: audioPlayFail,
      pause: vi.fn(),
      currentTime: 0,
      onplaying: null,
      onended: null,
      onerror: null,
    }));

    const modeB = await playPronunciation({
      word: "accommodate",
      ttsFallbackText: "uh-kom-uh-deyt",
      leadInMs: 0,
      fetchImpl: vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          audioUrl: "https://cdn.example.com/accommodate-us.mp3",
        }),
      }) as unknown as typeof fetch,
      createAudio: createFailAudio as unknown as (
        url: string,
      ) => HTMLAudioElement,
    });

    expect(modeB).toBe("tts");
    expect(speakMock).toHaveBeenCalledTimes(1);

    // No MP3 returned -> automatic TTS fallback.
    const modeC = await playPronunciation({
      word: "xylophone",
      ttsFallbackText: "zy-lo-fone",
      leadInMs: 0,
      fetchImpl: vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ audioUrl: null }),
      }) as unknown as typeof fetch,
    });

    expect(modeC).toBe("tts");
    expect(speakMock).toHaveBeenCalledTimes(2);
  });
});
