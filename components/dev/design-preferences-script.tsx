import {
  CORNER_BALANCE_STORAGE_KEY,
  DEFAULT_NEUTRAL,
  EDGE_PRESETS,
  EDGES_STORAGE_KEY,
  NEUTRALS,
  DEFAULT_CORNER_BALANCE,
  DEFAULT_MOTION_SPEED,
  DEFAULT_TILE_CHROMA_SCALE,
  MOTION_SPEEDS,
  MOTION_STORAGE_KEY,
  NEUTRAL_STORAGE_KEY,
  RAIL_GUIDES_STORAGE_KEY,
  RUN_DEBUG_STORAGE_KEY,
  TABLE_EDGES_STORAGE_KEY,
  DEFAULT_SLANT_RADIUS,
  SLANT_RADIUS_MAX,
  SLANT_RADIUS_MIN,
  SLANT_RADIUS_STORAGE_KEY,
  TILE_CHROMA_SCALE_MAX,
  TILE_CHROMA_SCALE_MIN,
  TILE_CHROMA_SCALE_STORAGE_KEY,
} from './design-preferences';
import {
  MONO_CHOICES,
  TYPESCALES,
  TYPESCALE_STORAGE_KEY,
  MONO_STORAGE_KEY,
  THEME_STORAGE_KEY,
  TYPEFACE_PICKER_SETS,
  TYPEFACE_STORAGE_KEY,
} from '@/lib/ui/typography';

const json = JSON.stringify;

export function DesignPreferencesScript() {
  const development = process.env.NODE_ENV === 'development';
  const source = `
(function () {
var root = document.documentElement;
var params = new URLSearchParams(${development ? 'location.search' : "''"});
function read(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    return null;
  }
}
function choose(name, key, allowed) {
  var value = params.get(name);
  if (allowed.indexOf(value) === -1) value = read(key);
  return allowed.indexOf(value) === -1 ? null : value;
}
var neutral = choose('neutral', ${json(NEUTRAL_STORAGE_KEY)}, ${json(NEUTRALS)});
if (neutral && neutral !== ${json(DEFAULT_NEUTRAL)}) {
  root.dataset.neutral = neutral;
} else {
  delete root.dataset.neutral;
}
var edges = choose('edges', ${json(EDGES_STORAGE_KEY)}, ${json(EDGE_PRESETS)});
if (edges === 'default') {
  delete root.dataset.edges;
} else if (edges) {
  root.dataset.edges = edges;
}
${development ? developmentPreferences : ''}
var theme = read(${json(THEME_STORAGE_KEY)});
if (theme === 'system') {
  delete root.dataset.theme;
} else if (theme === 'light' || theme === 'dark') {
  root.dataset.theme = theme;
}
})();
`.trim();

  return <script dangerouslySetInnerHTML={{ __html: source }} />;
}

const developmentPreferences = `
function inRange(key, min, max, fallback) {
  var value = read(key);
  var number = value === null ? NaN : Number(value);
  return number >= min && number <= max && number !== fallback ? number : null;
}
var typeface = choose('font', ${json(TYPEFACE_STORAGE_KEY)}, ${json([...TYPEFACE_PICKER_SETS])});
if (typeface) root.dataset.typeface = typeface;
var mono = choose('mono', ${json(MONO_STORAGE_KEY)}, ${json(MONO_CHOICES)});
if (mono === 'match') {
  delete root.dataset.mono;
} else if (mono) {
  root.dataset.mono = mono;
}
var motionSpeeds = ${json(MOTION_SPEEDS)};
var motionSpeed = read(${json(MOTION_STORAGE_KEY)});
root.dataset.motionSpeed = motionSpeeds.indexOf(motionSpeed) !== -1
  ? motionSpeed : ${json(DEFAULT_MOTION_SPEED)};
var scale = choose('scale', ${json(TYPESCALE_STORAGE_KEY)}, ${json([...TYPESCALES])});
if (scale) root.dataset.typescale = scale;
var chromaScale = inRange(${json(TILE_CHROMA_SCALE_STORAGE_KEY)}, ${TILE_CHROMA_SCALE_MIN}, ${TILE_CHROMA_SCALE_MAX}, ${DEFAULT_TILE_CHROMA_SCALE});
if (chromaScale !== null) root.style.setProperty('--tile-chroma-scale', String(chromaScale));
var balance = inRange(${json(CORNER_BALANCE_STORAGE_KEY)}, 0, 1, ${DEFAULT_CORNER_BALANCE});
if (balance !== null) root.style.setProperty('--slant-corner-balance', String(balance));
var radius = inRange(${json(SLANT_RADIUS_STORAGE_KEY)}, ${SLANT_RADIUS_MIN}, ${SLANT_RADIUS_MAX}, ${DEFAULT_SLANT_RADIUS});
if (radius !== null) root.style.setProperty('--slant-radius', radius + 'px');
if (read(${json(RAIL_GUIDES_STORAGE_KEY)}) === 'on') root.dataset.railGuides = 'on';
if (read(${json(RUN_DEBUG_STORAGE_KEY)}) === 'on') root.dataset.runDebug = 'on';
if (read(${json(TABLE_EDGES_STORAGE_KEY)}) === 'layered') root.dataset.tableEdges = 'layered';
`.trim();
