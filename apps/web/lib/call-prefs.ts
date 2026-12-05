/** Call choices remembered in localStorage (camera/mic on, chosen devices). */
export type CallPrefs = {
  micOn: boolean;
  camOn: boolean;
  audioInput: string | null;
  videoInput: string | null;
  audioOutput: string | null;
};

const KEY = "playroom:call-prefs";

/** Phones and tablets start with the camera off to save battery and data. */
export function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  if (uaData?.mobile !== undefined) return uaData.mobile;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export function defaultCallPrefs(): CallPrefs {
  return { micOn: true, camOn: !isMobileDevice(), audioInput: null, videoInput: null, audioOutput: null };
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 && value.length < 512 ? value : null;
}

export function loadCallPrefs(): CallPrefs {
  const defaults = defaultCallPrefs();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw) as Record<string, unknown>;
    return {
      micOn: typeof saved.micOn === "boolean" ? saved.micOn : defaults.micOn,
      camOn: typeof saved.camOn === "boolean" ? saved.camOn : defaults.camOn,
      audioInput: str(saved.audioInput),
      videoInput: str(saved.videoInput),
      audioOutput: str(saved.audioOutput),
    };
  } catch {
    // Private mode, blocked storage or bad JSON: fall back to defaults.
    return defaults;
  }
}

export function saveCallPrefs(prefs: CallPrefs): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Storage full or blocked: the choices just won't be remembered.
  }
}

/** Browsers without setSinkId (Safari) can't pick a speaker. */
export function canPickSpeaker(): boolean {
  return typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;
}
