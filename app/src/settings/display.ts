export const THEMES = ['green', 'amber', 'white', 'cyan'] as const;
export const FONTS = ['vt323', 'plex'] as const;

export type ThemeName = (typeof THEMES)[number];
export type FontName = (typeof FONTS)[number];

export interface DisplaySettings {
  theme: ThemeName;
  font: FontName;
  /** Scanlines, flicker, vignette and glow. */
  crt: boolean;
}

export const DEFAULT_DISPLAY: DisplaySettings = { theme: 'green', font: 'vt323', crt: true };

const STORAGE_KEY = 'fuku.display';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function load(storage: StorageLike | undefined): DisplaySettings {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DISPLAY;
    const parsed = JSON.parse(raw) as Partial<DisplaySettings>;
    return {
      theme: THEMES.includes(parsed.theme as ThemeName)
        ? (parsed.theme as ThemeName)
        : DEFAULT_DISPLAY.theme,
      font: FONTS.includes(parsed.font as FontName)
        ? (parsed.font as FontName)
        : DEFAULT_DISPLAY.font,
      crt: typeof parsed.crt === 'boolean' ? parsed.crt : DEFAULT_DISPLAY.crt,
    };
  } catch {
    return DEFAULT_DISPLAY;
  }
}

/** Observable, persisted display settings. Works with `useSyncExternalStore`. */
export class DisplayStore {
  private settings: DisplaySettings;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage?: StorageLike) {
    this.settings = load(storage);
  }

  get = (): DisplaySettings => this.settings;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  update(patch: Partial<DisplaySettings>): void {
    this.settings = { ...this.settings, ...patch };
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Storage may be full or blocked; settings still apply for this visit.
    }
    for (const listener of this.listeners) listener();
  }
}
