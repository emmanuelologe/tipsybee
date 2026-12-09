interface CacheEntry {
  audioUrl: string | null;
  expiresAt: number;
}

const CACHE_HIT_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MISS_TTL_MS = 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 1000;

const dictionaryCache = new Map<string, CacheEntry>();

function normalizeAudioUrl(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }

  let candidate = raw.trim();
  if (!candidate) {
    return null;
  }

  if (candidate.startsWith("//")) {
    candidate = `https:${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (!parsed.pathname.toLowerCase().endsWith(".mp3")) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Extracts the best valid MP3 pronunciation URL from a Free Dictionary API
 * response array, preferring US/UK recordings when available.
 */
export function extractMp3AudioUrl(entries: unknown): string | null {
  if (!Array.isArray(entries)) {
    return null;
  }

  const candidates: string[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const phonetics = (entry as { phonetics?: unknown }).phonetics;
    if (!Array.isArray(phonetics)) continue;

    for (const phonetic of phonetics) {
      if (!phonetic || typeof phonetic !== "object") continue;
      const normalized = normalizeAudioUrl(
        (phonetic as { audio?: unknown }).audio,
      );
      if (normalized) {
        candidates.push(normalized);
      }
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  const preferredUs = candidates.find((u) => /-us\.mp3$/i.test(u));
  if (preferredUs) {
    return preferredUs;
  }

  const preferredUk = candidates.find((u) => /-uk\.mp3$/i.test(u));
  if (preferredUk) {
    return preferredUk;
  }

  return candidates[0];
}

function setCachedResult(key: string, audioUrl: string | null): void {
  if (dictionaryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = dictionaryCache.keys().next().value;
    if (oldestKey !== undefined) {
      dictionaryCache.delete(oldestKey);
    }
  }

  dictionaryCache.set(key, {
    audioUrl,
    expiresAt:
      Date.now() + (audioUrl ? CACHE_HIT_TTL_MS : CACHE_MISS_TTL_MS),
  });
}

export function clearDictionaryAudioCache(): void {
  dictionaryCache.clear();
}

export async function lookupDictionaryAudioUrl(
  word: string,
  options: { fetchImpl?: typeof fetch; bypassCache?: boolean } = {},
): Promise<string | null> {
  const normalized = word.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  if (!options.bypassCache) {
    const cached = dictionaryCache.get(normalized);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.audioUrl;
    }
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const endpoint = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(normalized)}`;

  try {
    const response = await fetchImpl(endpoint, {
      signal:
        typeof AbortSignal !== "undefined" &&
        typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(3500)
          : undefined,
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      setCachedResult(normalized, null);
      return null;
    }

    const json = (await response.json()) as unknown;
    const audioUrl = extractMp3AudioUrl(json);
    setCachedResult(normalized, audioUrl);
    return audioUrl;
  } catch {
    return null;
  }
}
