import {
  DEFAULT_TYPEFACE_SET,
  DEFAULT_TYPESCALE,
  isTypescale,
  TYPESCALE_STORAGE_KEY,
  type Typescale,
  isMonoChoice,
  isThemeChoice,
  isTypefacePickerSet,
  MONO_STORAGE_KEY,
  THEME_STORAGE_KEY,
  TYPEFACE_STORAGE_KEY,
  type MonoChoice,
  type ThemeChoice,
  type TypefaceSet,
} from '@/lib/ui/typography';

const listeners = new Set<() => void>();

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export function readTypeface(): TypefaceSet {
  const value = document.documentElement.dataset.typeface;
  return isTypefacePickerSet(value) ? value : DEFAULT_TYPEFACE_SET;
}

export function readMono(): MonoChoice {
  const value = document.documentElement.dataset.mono;
  return isMonoChoice(value) ? value : 'match';
}

export function readTypescale(): Typescale {
  const value = document.documentElement.dataset.typescale;
  return isTypescale(value) ? value : DEFAULT_TYPESCALE;
}

export function readTheme(): ThemeChoice {
  const value = document.documentElement.dataset.theme;
  return isThemeChoice(value) ? value : 'system';
}

export function setTypeface(next: TypefaceSet) {
  document.documentElement.dataset.typeface = next;
  persist(TYPEFACE_STORAGE_KEY, next);
  emit();
}

export function setMono(next: MonoChoice) {
  if (next === 'match') {
    delete document.documentElement.dataset.mono;
  } else {
    document.documentElement.dataset.mono = next;
  }
  persist(MONO_STORAGE_KEY, next);
  emit();
}

export function setTypescale(next: Typescale) {
  document.documentElement.dataset.typescale = next;
  persist(TYPESCALE_STORAGE_KEY, next);
  emit();
}

export function setTheme(next: ThemeChoice) {
  if (next === 'system') {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = next;
  }
  persist(THEME_STORAGE_KEY, next);
  emit();
}

export const NEUTRAL_STORAGE_KEY = 'safepoint.dev.neutral';
export const NEUTRALS = ['graphite', 'steel', 'clay', 'moss', 'ash'] as const;
export type Neutral = (typeof NEUTRALS)[number];
export const DEFAULT_NEUTRAL: Neutral = 'graphite';
export const NEUTRAL_LABELS: Record<Neutral, string> = {
  graphite: 'Graphite',
  steel: 'Steel',
  clay: 'Clay',
  moss: 'Moss',
  ash: 'Ash',
};

function isNeutral(value: unknown): value is Neutral {
  return NEUTRALS.includes(value as Neutral);
}

export function resolveNeutral(
  urlValue: string | null,
  storedValue: string | null,
): Neutral {
  if (isNeutral(urlValue)) return urlValue;
  return isNeutral(storedValue) ? storedValue : DEFAULT_NEUTRAL;
}

export function readNeutral(): Neutral {
  const value = document.documentElement.dataset.neutral;
  return isNeutral(value) ? value : DEFAULT_NEUTRAL;
}

export function setNeutral(next: Neutral) {
  if (next === DEFAULT_NEUTRAL) {
    delete document.documentElement.dataset.neutral;
  } else {
    document.documentElement.dataset.neutral = next;
  }
  persist(NEUTRAL_STORAGE_KEY, next);
  emit();
}

export const EDGES_STORAGE_KEY = 'safepoint.dev.edges';
export const EDGE_PRESETS = ['default', 'retina', 'highlights'] as const;
export type EdgePreset = (typeof EDGE_PRESETS)[number];
export const DEFAULT_EDGE_PRESET: EdgePreset = 'retina';
export const EDGE_PRESET_LABELS: Record<EdgePreset, string> = {
  default: 'Standard (1×)',
  retina: 'Retina (0.75px)',
  highlights: 'Retina (highlights 0.75px)',
};

function isEdgePreset(value: unknown): value is EdgePreset {
  return EDGE_PRESETS.includes(value as EdgePreset);
}

export function resolveEdgePreset(
  urlValue: string | null,
  storedValue: string | null,
): EdgePreset {
  if (isEdgePreset(urlValue)) return urlValue;
  return isEdgePreset(storedValue) ? storedValue : DEFAULT_EDGE_PRESET;
}

export function readEdgePreset(): EdgePreset {
  const value = document.documentElement.dataset.edges;
  return isEdgePreset(value) ? value : 'default';
}

export function setEdgePreset(next: EdgePreset) {
  if (next === 'default') {
    delete document.documentElement.dataset.edges;
  } else {
    document.documentElement.dataset.edges = next;
  }
  persist(EDGES_STORAGE_KEY, next);
  emit();
}

function persist(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {}
}

export const MOTION_STORAGE_KEY = 'safepoint.dev.motion-speed';
export const MOTION_SPEEDS = ['1', '0.5', '0.2', '0.1'] as const;
export type MotionSpeed = (typeof MOTION_SPEEDS)[number];
export const DEFAULT_MOTION_SPEED: MotionSpeed = '1';

export function readMotionSpeed(): MotionSpeed {
  const value = document.documentElement.dataset.motionSpeed;
  return MOTION_SPEEDS.find((speed) => speed === value) ?? DEFAULT_MOTION_SPEED;
}

export function setMotionSpeed(next: MotionSpeed) {
  document.documentElement.dataset.motionSpeed = next;
  persist(MOTION_STORAGE_KEY, next);
  emit();
}

export const TILE_CHROMA_SCALE_STORAGE_KEY = 'safepoint.dev.tile-chroma-scale';
export const DEFAULT_TILE_CHROMA_SCALE = 1;
export const TILE_CHROMA_SCALE_MIN = 0.25;
export const TILE_CHROMA_SCALE_MAX = 2.5;
const TILE_CHROMA_SCALE_PROPERTY = '--tile-chroma-scale';

export function readTileChromaScale(): number {
  const value = Number.parseFloat(
    document.documentElement.style.getPropertyValue(TILE_CHROMA_SCALE_PROPERTY),
  );
  return Number.isFinite(value) ? value : DEFAULT_TILE_CHROMA_SCALE;
}

export function setTileChromaScale(next: number) {
  if (next === DEFAULT_TILE_CHROMA_SCALE) {
    document.documentElement.style.removeProperty(TILE_CHROMA_SCALE_PROPERTY);
  } else {
    document.documentElement.style.setProperty(
      TILE_CHROMA_SCALE_PROPERTY,
      String(next),
    );
  }
  persist(TILE_CHROMA_SCALE_STORAGE_KEY, String(next));
  emit();
}

export const CORNER_BALANCE_STORAGE_KEY = 'safepoint.dev.corner-balance';
export const DEFAULT_CORNER_BALANCE = 0.5;
const CORNER_BALANCE_PROPERTY = '--slant-corner-balance';

export function readCornerBalance(): number {
  const value = Number.parseFloat(
    document.documentElement.style.getPropertyValue(CORNER_BALANCE_PROPERTY),
  );
  return Number.isFinite(value) ? value : DEFAULT_CORNER_BALANCE;
}

export function setCornerBalance(next: number) {
  if (next === DEFAULT_CORNER_BALANCE) {
    document.documentElement.style.removeProperty(CORNER_BALANCE_PROPERTY);
  } else {
    document.documentElement.style.setProperty(
      CORNER_BALANCE_PROPERTY,
      String(next),
    );
  }
  persist(CORNER_BALANCE_STORAGE_KEY, String(next));
  emit();
}

export const SLANT_RADIUS_STORAGE_KEY = 'safepoint.dev.slant-radius';
export const DEFAULT_SLANT_RADIUS = 10;
export const SLANT_RADIUS_MIN = 0;
export const SLANT_RADIUS_MAX = 20;
const SLANT_RADIUS_PROPERTY = '--slant-radius';

export function readSlantRadius(): number {
  const value = Number.parseFloat(
    document.documentElement.style.getPropertyValue(SLANT_RADIUS_PROPERTY),
  );
  return Number.isFinite(value) ? value : DEFAULT_SLANT_RADIUS;
}

export function setSlantRadius(next: number) {
  if (next === DEFAULT_SLANT_RADIUS) {
    document.documentElement.style.removeProperty(SLANT_RADIUS_PROPERTY);
  } else {
    document.documentElement.style.setProperty(
      SLANT_RADIUS_PROPERTY,
      `${next}px`,
    );
  }
  persist(SLANT_RADIUS_STORAGE_KEY, String(next));
  emit();
}

export const RAIL_GUIDES_STORAGE_KEY = 'safepoint.dev.rail-guides';

export function readRailGuides(): boolean {
  return document.documentElement.dataset.railGuides === 'on';
}

export function setRailGuides(next: boolean) {
  if (next) {
    document.documentElement.dataset.railGuides = 'on';
  } else {
    delete document.documentElement.dataset.railGuides;
  }
  persist(RAIL_GUIDES_STORAGE_KEY, next ? 'on' : 'off');
  emit();
}

export const RUN_DEBUG_STORAGE_KEY = 'safepoint.dev.run-debug';

export function readRunDebug(): boolean {
  return document.documentElement.dataset.runDebug === 'on';
}

export function setRunDebug(next: boolean) {
  if (next) {
    document.documentElement.dataset.runDebug = 'on';
  } else {
    delete document.documentElement.dataset.runDebug;
  }
  persist(RUN_DEBUG_STORAGE_KEY, next ? 'on' : 'off');
  emit();
}

export const TABLE_EDGES_STORAGE_KEY = 'safepoint.dev.table-edges';

export function readLayeredTableEdges(): boolean {
  return document.documentElement.dataset.tableEdges === 'layered';
}

export function setLayeredTableEdges(next: boolean) {
  if (next) {
    document.documentElement.dataset.tableEdges = 'layered';
  } else {
    delete document.documentElement.dataset.tableEdges;
  }
  persist(TABLE_EDGES_STORAGE_KEY, next ? 'layered' : 'single');
  emit();
}
