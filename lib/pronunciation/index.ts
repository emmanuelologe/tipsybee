export interface SpeakWordOptions {
  rate?: number;
  voiceUri?: string | null;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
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

  const defaultEnglish = voices.find(
    (v) => v.default && v.lang.toLowerCase().startsWith("en"),
  );
  if (defaultEnglish) {
    return defaultEnglish;
  }

  const anyEnglish = voices.find((v) =>
    v.lang.toLowerCase().startsWith("en"),
  );
  if (anyEnglish) {
    return anyEnglish;
  }

  return voices[0] ?? null;
}

/**
 * Unlocks browser SpeechSynthesis autoplay inside a direct user click gesture.
 */
export function unlockSpeechSynthesis(): boolean {
  if (!isSpeechSynthesisSupported()) {
    return false;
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
    const rawRate = options.rate ?? 0.95;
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

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancellation failures on teardown.
  }
}
