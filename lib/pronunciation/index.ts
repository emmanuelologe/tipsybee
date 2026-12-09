export const DEFAULT_SPEECH_RATE = 0.9;
export const DEFAULT_AUDIO_LEAD_IN_MS = 100;

export interface SpeakWordOptions {
  rate?: number;
  voiceUri?: string | null;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export interface PlayPronunciationOptions {
  word?: string;
  turnId?: string;
  ttsFallbackText: string;
  rate?: number;
  voiceUri?: string | null;
  leadInMs?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
  fetchImpl?: typeof fetch;
  createAudio?: (url: string) => HTMLAudioElement;
}

let activeAudioElement: HTMLAudioElement | null = null;
let playbackSequence = 0;

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

export function isAnyAudioPlaybackSupported(): boolean {
  return (
    isSpeechSynthesisSupported() ||
    (typeof window !== "undefined" && typeof Audio !== "undefined")
  );
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) {
    return [];
  }

  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

function scoreVoiceQuality(voice: SpeechSynthesisVoice): number {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();

  if (!lang.startsWith("en")) {
    return -100;
  }

  let score = lang === "en-us" || lang === "en-gb" ? 25 : 20;

  if (
    name.includes("google us english") ||
    name.includes("google uk english")
  ) {
    score += 100;
  }

  if (
    name.includes("natural") ||
    name.includes("online") ||
    name.includes("enhanced") ||
    name.includes("neural") ||
    name.includes("premium")
  ) {
    score += 80;
  }

  if (
    name.includes("samantha") ||
    name.includes("alex") ||
    name.includes("daniel") ||
    name.includes("karen") ||
    name.includes("moira") ||
    name.includes("serena")
  ) {
    score += 65;
  }

  if (
    name.includes("espeak") ||
    name.includes("compact") ||
    name.includes("robot")
  ) {
    score -= 40;
  }

  if (voice.default) {
    score += 5;
  }

  return score;
}

/**
 * Ranks available SpeechSynthesis voices, preferring natural/Google/Apple
 * English voices over robotic system defaults unless an explicit URI matches.
 */
export function selectVoice(
  voices: readonly SpeechSynthesisVoice[],
  preferredVoiceUri?: string | null,
): SpeechSynthesisVoice | null {
  if (voices.length === 0) {
    return null;
  }

  if (preferredVoiceUri) {
    const matched = voices.find((v) => v.voiceURI === preferredVoiceUri);
    if (matched) {
      return matched;
    }
  }

  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const voice of voices) {
    const score = scoreVoiceQuality(voice);
    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }

  return bestVoice ?? voices[0] ?? null;
}

/**
 * Unlocks browser SpeechSynthesis autoplay inside a direct user click gesture.
 */
export function unlockSpeechSynthesis(): boolean {
  if (!isSpeechSynthesisSupported()) {
    return typeof window !== "undefined" && typeof Audio !== "undefined";
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(" ");
    utterance.volume = 0;
    utterance.rate = 1;
    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking(): void {
  playbackSequence += 1;

  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // Ignore audio teardown failures.
    }
    activeAudioElement = null;
  }

  if (!isSpeechSynthesisSupported()) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancellation failures on teardown.
  }
}

export function speakWord(
  text: string,
  options: SpeakWordOptions = {},
): boolean {
  const trimmed = text.trim();
  if (!trimmed || !isSpeechSynthesisSupported()) {
    options.onError?.();
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(trimmed);
    const rawRate = options.rate ?? DEFAULT_SPEECH_RATE;
    utterance.rate = Math.min(2.0, Math.max(0.5, rawRate));

    const voices = getAvailableVoices();
    const selectedVoice = selectVoice(voices, options.voiceUri);
    if (selectedVoice) {
      utterance.voice = selectedVoice;
      utterance.lang = selectedVoice.lang;
    } else {
      utterance.lang = "en-US";
    }

    utterance.onstart = () => {
      options.onStart?.();
    };
    utterance.onend = () => {
      options.onEnd?.();
    };
    utterance.onerror = () => {
      options.onError?.();
    };

    synth.speak(utterance);
    return true;
  } catch {
    options.onError?.();
    return false;
  }
}

function waitMs(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function fetchAudioUrl(
  options: PlayPronunciationOptions,
): Promise<string | null> {
  const fetchImpl =
    options.fetchImpl ?? (typeof fetch !== "undefined" ? fetch : null);
  if (!fetchImpl) {
    return null;
  }

  const query = options.turnId
    ? `turnId=${encodeURIComponent(options.turnId)}`
    : options.word
      ? `word=${encodeURIComponent(options.word)}`
      : null;

  if (!query) {
    return null;
  }

  try {
    const response = await fetchImpl(`/api/pronunciation?${query}`, {
      cache: "force-cache",
    });
    if (!response.ok) {
      return null;
    }
    const payload = (await response.json()) as { audioUrl?: string | null };
    return typeof payload.audioUrl === "string" ? payload.audioUrl : null;
  } catch {
    return null;
  }
}

/**
 * Plays human-recorded dictionary MP3 audio first (with a brief Bluetooth
 * lead-in delay), falling back seamlessly to smart-ranked SpeechSynthesis TTS.
 */
export async function playPronunciation(
  options: PlayPronunciationOptions,
): Promise<"audio" | "tts" | "failed"> {
  stopSpeaking();
  const token = playbackSequence;

  const audioUrl = await fetchAudioUrl(options);
  if (token !== playbackSequence) {
    return "failed";
  }

  await waitMs(options.leadInMs ?? DEFAULT_AUDIO_LEAD_IN_MS);
  if (token !== playbackSequence) {
    return "failed";
  }

  const canCreateAudio =
    Boolean(options.createAudio) ||
    (typeof window !== "undefined" && typeof Audio !== "undefined");

  if (audioUrl && canCreateAudio) {
    try {
      const audio = options.createAudio
        ? options.createAudio(audioUrl)
        : new Audio(audioUrl);
      activeAudioElement = audio;

      let settled = false;
      const playOutcome = await new Promise<boolean>((resolve) => {
        audio.onplaying = () => {
          options.onStart?.();
        };
        audio.onended = () => {
          if (activeAudioElement === audio) {
            activeAudioElement = null;
          }
          options.onEnd?.();
          if (!settled) {
            settled = true;
            resolve(true);
          }
        };
        audio.onerror = () => {
          if (activeAudioElement === audio) {
            activeAudioElement = null;
          }
          if (!settled) {
            settled = true;
            resolve(false);
          }
        };

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise
            .then(() => {
              options.onStart?.();
              if (!settled) {
                settled = true;
                resolve(true);
              }
            })
            .catch(() => {
              if (activeAudioElement === audio) {
                activeAudioElement = null;
              }
              if (!settled) {
                settled = true;
                resolve(false);
              }
            });
        } else {
          options.onStart?.();
          if (!settled) {
            settled = true;
            resolve(true);
          }
        }
      });

      if (playOutcome) {
        return "audio";
      }
    } catch {
      activeAudioElement = null;
    }
  }

  if (token !== playbackSequence) {
    return "failed";
  }

  const spoke = speakWord(options.ttsFallbackText, {
    rate: options.rate ?? DEFAULT_SPEECH_RATE,
    voiceUri: options.voiceUri,
    onStart: options.onStart,
    onEnd: options.onEnd,
    onError: options.onError,
  });

  return spoke ? "tts" : "failed";
}
