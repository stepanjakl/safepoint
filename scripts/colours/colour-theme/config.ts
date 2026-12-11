const RAMP_INCREMENT = 25;

export const COLOUR_STEPS = Array.from(
  { length: 41 },
  (_, index) => index * RAMP_INCREMENT,
) as readonly number[];

export const THEMES = ['light', 'dark'] as const;

export type Theme = (typeof THEMES)[number];

export type CurveAnchor = {
  step: number;
  lightness: number;
  chroma: number;
  hue: number;
};

export type RoleAssignment = {
  cssVariable: `--${string}`;
  light: number;
  dark: number;
};

export type ContrastContract = {
  id: string;
  classification: 'required' | 'advisory';
  foreground: keyof typeof ROLE_ASSIGNMENTS;
  background: keyof typeof ROLE_ASSIGNMENTS;
  minimum: number;
  target?: number;
  contexts?: readonly GroundContext[];
  rationale: string;
};

export type VisualContract = {
  id: string;
  classification: 'visual';
  first: keyof typeof ROLE_ASSIGNMENTS;
  second: keyof typeof ROLE_ASSIGNMENTS;
  targetDeltaE: number;
  rationale: string;
};

export type NeutralFamily = {
  id: string;
  name: string;
  hue: number;
  chromaScale: number;
  toneTrim: Record<Theme, number>;
  note: string;
};

export const NEUTRAL_FAMILIES: readonly NeutralFamily[] = [
  {
    id: 'graphite',
    name: 'Graphite',
    hue: 286,
    chromaScale: 1,
    toneTrim: { light: -0.0117, dark: -0.0212 },
    note: "Cool violet-grey on Tailwind zinc's hue and chroma. The restrained default.",
  },
  {
    id: 'steel',
    name: 'Steel',
    hue: 250,
    chromaScale: 2.4,
    toneTrim: { light: -0.0178, dark: -0.0384 },
    note: 'Blue and colder. Earns its distinctness with chroma, as Tailwind slate does against zinc.',
  },
  {
    id: 'clay',
    name: 'Clay',
    hue: 70,
    chromaScale: 1.5,
    toneTrim: { light: -0.0028, dark: -0.0058 },
    note: 'Warm amber-grey, near Tailwind stone.',
  },
  {
    id: 'moss',
    name: 'Moss',
    hue: 155,
    chromaScale: 1.5,
    toneTrim: { light: -0.0139, dark: -0.0229 },
    note: 'Green-grey, between Radix sage and olive.',
  },
  {
    id: 'ash',
    name: 'Ash',
    hue: 286,
    chromaScale: 0,
    toneTrim: { light: -0.008, dark: -0.006 },
    note: 'No tint at all. Graphite with the chroma removed, for a true neutral.',
  },
];

export const DEFAULT_NEUTRAL_FAMILY = 'graphite';

function neutralFamily(id: string): NeutralFamily {
  const found = NEUTRAL_FAMILIES.find((family) => family.id === id);
  if (!found) throw new Error(`Unknown neutral family ${id}.`);
  return found;
}

const RAMP_SHAPE: readonly [step: number, lightness: number, chroma: number][] =
  [
    [0, 0.995, 0.0005],
    [100, 0.9055, 0.00459],
    [200, 0.816, 0.00898],
    [300, 0.7265, 0.01383],
    [400, 0.637, 0.01544],
    [500, 0.5475, 0.01604],
    [600, 0.458, 0.01685],
    [700, 0.3685, 0.01289],
    [800, 0.279, 0.00636],
    [900, 0.1895, 0.0057],
    [1000, 0.1, 0.005],
  ];

export function curvesFor(
  family: NeutralFamily,
): Record<Theme, readonly CurveAnchor[]> {
  const anchors = RAMP_SHAPE.map(([step, lightness, chroma]) => ({
    step,
    lightness,
    chroma: chroma * family.chromaScale,
    hue: family.hue,
  }));
  return { light: anchors, dark: anchors };
}

export const CURVES = curvesFor(neutralFamily(DEFAULT_NEUTRAL_FAMILY));

const LAYER_STEP = 25;

type SurfaceTheme = {
  canvas: number;
  layerScale: number;
  ring: number;
  highlight: number;
  recess: number;
  band: number;
};

const SURFACE_THEMES = {
  light: {
    canvas: 75,
    layerScale: 1,
    ring: 200,
    highlight: -1,
    recess: 1,
    band: 25,
  },
  dark: {
    canvas: 900,
    layerScale: 2,
    ring: -125,
    highlight: 1,
    recess: 1,
    band: -25,
  },
} as const satisfies Record<Theme, SurfaceTheme>;

type SurfaceLayer = {
  depth: number;
  face: `--${string}`;
  on?: string;
  ring?: `--${string}`;
  highlight?: `--${string}`;
  recess: `--${string}`;
  band: `--${string}`;
  ground?: string;
  flush?: true;
};

export const SURFACE_LAYERS = {
  canvas: {
    depth: 0,
    face: '--sp-canvas',
    recess: '--sp-canvas-recess',
    band: '--sp-canvas-band',
  },
  primary: {
    depth: 1,
    face: '--sp-surface-primary',
    on: 'canvas',
    ring: '--sp-raised-ring',
    highlight: '--sp-raised-edge',
    recess: '--sp-primary-recess',
    band: '--sp-primary-band',
    ground: 'ground-raised',
  },
  floating: {
    depth: 2,
    face: '--sp-surface-floating',
    on: 'primary',
    ring: '--sp-floating-ring',
    highlight: '--sp-floating-edge',
    recess: '--sp-floating-recess',
    band: '--sp-floating-band',
    ground: 'ground-floating',
  },
  popover: {
    depth: 3,
    face: '--sp-surface-popover',
    on: 'floating',
    ring: '--sp-popover-ring',
    highlight: '--sp-popover-edge',
    recess: '--sp-popover-recess',
    band: '--sp-popover-band',
    ground: 'ground-popover',
    flush: true,
  },
} as const satisfies Record<string, SurfaceLayer>;

export const RECESS_ROLES = {
  face: '--sp-surface-inset',
  ring: '--sp-recessed-ring',
  highlight: '--sp-recessed-edge',
} as const;

export const BAND_ROLES = { face: '--sp-surface-band' } as const;

export const GROUND_EDGE_ROLES = {
  ring: '--sp-ground-ring',
  highlight: '--sp-ground-edge',
} as const;

export const recessRoles = (recess: `--${string}`) =>
  ({
    face: recess,
    ring: `${recess}-ring`,
    highlight: `${recess}-edge`,
  }) as const;

function rampStep(value: number, what: string, detail = '') {
  const last = COLOUR_STEPS.at(-1)!;
  if (!Number.isInteger(value / RAMP_INCREMENT) || value < 0 || value > last) {
    throw new Error(
      `${what} lands on step ${value}, which is not on the 0-${last} ramp.${detail}`,
    );
  }
  return value;
}

type Steps = ReadonlyMap<`--${string}`, Record<Theme, number>>;

function surfaceSteps(themes: Record<Theme, SurfaceTheme>): Steps {
  const steps = new Map<`--${string}`, Record<Theme, number>>();
  const put = (variable: `--${string}`, theme: Theme, value: number) => {
    const entry = steps.get(variable) ?? { light: 0, dark: 0 };
    entry[theme] = rampStep(value, `${theme} ${variable}`);
    steps.set(variable, entry);
  };
  const layers = SURFACE_LAYERS as Record<string, SurfaceLayer>;
  for (const theme of THEMES) {
    const { canvas, layerScale, ring, highlight, recess, band } = themes[theme];
    if (theme === 'light' ? !(highlight < 0) : !(highlight > 0))
      throw new Error(
        `${theme}: a highlight is ${theme === 'light' ? 'lighter' : 'darker'} than its face, so highlight must be ${theme === 'light' ? 'below' : 'above'} 0.`,
      );
    const layer = LAYER_STEP * layerScale;
    const faceAt = (depth: number) => canvas - depth * layer;
    const ringFor = (face: number, ground: number) =>
      (ring > 0 ? Math.max(face, ground) : Math.min(face, ground)) + ring;
    const edgeFor = (face: number) => face + highlight * layer;
    for (const surface of Object.values(layers)) {
      const face = faceAt(surface.depth);
      put(surface.face, theme, face);
      if (surface.on) {
        const ground = faceAt(layers[surface.on]!.depth);
        if (surface.ring) put(surface.ring, theme, ringFor(face, ground));
        if (surface.highlight)
          put(
            surface.highlight,
            theme,
            'flush' in surface
              ? Math.min(Math.max(edgeFor(face), 0), COLOUR_STEPS.at(-1)!)
              : edgeFor(face),
          );
      }
      const cut = recessRoles(surface.recess);
      const recessFace = faceAt(surface.depth - recess);
      put(cut.face, theme, recessFace);
      put(cut.ring, theme, ringFor(recessFace, face));
      put(cut.highlight, theme, edgeFor(recessFace));
      put(surface.band, theme, face + band);
    }
  }
  return steps;
}

export const SURFACE_STEPS = surfaceSteps(SURFACE_THEMES);

export const SURFACE_ALIASES: ReadonlyMap<`--${string}`, `--${string}`> =
  new Map([
    ...Object.entries(recessRoles(SURFACE_LAYERS.canvas.recess)).map(
      ([part, variable]) =>
        [RECESS_ROLES[part as keyof typeof RECESS_ROLES], variable] as const,
    ),
    [BAND_ROLES.face, SURFACE_LAYERS.canvas.band] as const,
  ]);

function surfaceRole(cssVariable: `--${string}`): RoleAssignment {
  const steps = SURFACE_STEPS.get(
    SURFACE_ALIASES.get(cssVariable) ?? cssVariable,
  );
  if (!steps) throw new Error(`${cssVariable} is not a surface role.`);
  return { cssVariable, ...steps };
}

type SurfaceKey = keyof typeof SURFACE_LAYERS;
type Offset = {
  light: number;
  dark: number;
};

const TOOLTIP = {
  light: { shift: 650, ring: 50, highlight: -75 },
  dark: {
    shift: -SURFACE_THEMES.dark.layerScale * LAYER_STEP,
    ring: SURFACE_THEMES.dark.ring,
    highlight: 0,
  },
};

const WALKTHROUGH_DISMISS = { face: 75, ink: -450, hover: -25 };
const HOVER = { light: 50, dark: -100 };
const SELECTED = { light: 125, dark: -175 };
const SELECTED_STRONG = {
  light: SELECTED.light + (SELECTED.light - HOVER.light),
  dark: SELECTED.dark + (SELECTED.dark - HOVER.dark),
};

function selectedIconStop(
  centre: Offset,
  { end, ring = false }: { end: 'top' | 'bottom'; ring?: boolean },
): Offset {
  const gradient = end === 'top' ? -2 * LAYER_STEP : 2 * LAYER_STEP;
  const edge = ring ? 5 * LAYER_STEP : 0;
  return {
    light: centre.light + gradient + edge,
    dark: centre.dark + gradient - edge,
  };
}

const MENU_ROW_STEP = 2 * LAYER_STEP;
const DESKTOP_BANNER_BACKGROUND_OFFSET = { light: -25, dark: -50 };
const MOBILE_BANNER_BACKGROUND_OFFSET = { light: 50, dark: -25 };
const DESKTOP_BANNER_BORDER_OFFSET_FROM_BACKGROUND = { light: 150, dark: 150 };
const DESKTOP_BANNER_HIGHLIGHT_OFFSET_FROM_BACKGROUND = {
  light: -25,
  dark: -75,
};
const MOBILE_BANNER_BORDER_OFFSET_FROM_BACKGROUND = { light: 150, dark: -100 };
const MOBILE_BANNER_HIGHLIGHT_OFFSET_FROM_BACKGROUND = {
  light: -25,
  dark: 75,
};

function noticeRelief(background: Offset, border: Offset, highlight: Offset) {
  return {
    edge: {
      light: background.light + border.light,
      dark: background.dark + border.dark,
    },
    highlight: {
      light: background.light + highlight.light,
      dark: background.dark + highlight.dark,
    },
  };
}

const notice = noticeRelief(
  DESKTOP_BANNER_BACKGROUND_OFFSET,
  DESKTOP_BANNER_BORDER_OFFSET_FROM_BACKGROUND,
  DESKTOP_BANNER_HIGHLIGHT_OFFSET_FROM_BACKGROUND,
);
const mobileDarkEdgeDirection =
  MOBILE_BANNER_BACKGROUND_OFFSET.dark > 0 ? 1 : -1;
const drawerNotice = noticeRelief(
  MOBILE_BANNER_BACKGROUND_OFFSET,
  {
    ...MOBILE_BANNER_BORDER_OFFSET_FROM_BACKGROUND,
    dark:
      MOBILE_BANNER_BORDER_OFFSET_FROM_BACKGROUND.dark *
      mobileDarkEdgeDirection,
  },
  {
    ...MOBILE_BANNER_HIGHLIGHT_OFFSET_FROM_BACKGROUND,
    dark:
      MOBILE_BANNER_HIGHLIGHT_OFFSET_FROM_BACKGROUND.dark *
      mobileDarkEdgeDirection,
  },
);

const FOLLOWING_BY_FILE = {
  'components/app-shell/sidebar/process-list.css': {
    '--sp-menu-row-hover': { light: MENU_ROW_STEP, dark: -MENU_ROW_STEP },
    '--sp-menu-row-selected': {
      light: 2 * MENU_ROW_STEP,
      dark: -2 * MENU_ROW_STEP,
    },
  },
  'app/styles/roles.css': {
    '--sp-surface-control': { light: -25, dark: -100 },
    '--sp-surface-disabled': { light: 25, dark: 25 },
    '--sp-surface-selected': SELECTED,
    '--sp-surface-hover': HOVER,
    '--sp-row-hover': { light: HOVER.light, dark: HOVER.dark / 2 },
    '--sp-surface-hover-strong': {
      light: HOVER.light + 2 * LAYER_STEP,
      dark: HOVER.dark - 2 * LAYER_STEP,
    },
    '--sp-surface-selected-mid': {
      light: SELECTED.light + LAYER_STEP,
      dark: SELECTED.dark - LAYER_STEP,
    },
    '--sp-surface-selected-strong': SELECTED_STRONG,
    '--sp-rule-faint': { light: 175, dark: -150 },
    '--sp-rule-default': { light: 225, dark: -200 },
    '--sp-rule-strong': { light: 450, dark: -375 },
  },
  'app/styles/controls.css': {
    '--sp-button-secondary-face-top': { light: -25, dark: -125 },
    '--sp-button-secondary-face-bottom': { light: 50, dark: -50 },
    '--sp-button-secondary-ring-top': { light: 175, dark: -275 },
    '--sp-button-secondary-ring-bottom': { light: 275, dark: -150 },
    '--sp-button-secondary-face-top-hover': { light: -25, dark: -200 },
    '--sp-button-secondary-face-bottom-hover': { light: 175, dark: -100 },
    '--sp-button-secondary-ring-top-hover': { light: 275, dark: -375 },
    '--sp-button-secondary-ring-bottom-hover': { light: 600, dark: -200 },
    '--sp-menu-chip': { light: 75, dark: -50 },
    '--sp-field-face': { light: -25, dark: -50 },
    '--sp-field-edge': { light: 150, dark: -150 },
    '--sp-field-edge-hover': { light: 200, dark: -425 },
    '--sp-field-edge-active': { light: 500, dark: -600 },
    '--sp-off-ring': { light: 175, dark: -200 },
    '--sp-enclosure-edge': { light: -25, dark: -150 },
  },
  'components/ui/scrollbar.css': {
    '--sp-scrollbar-thumb': { light: 275, dark: -250 },
    '--sp-scrollbar-thumb-hover': { light: 375, dark: -350 },
    '--sp-scrollbar-thumb-active': { light: 475, dark: -450 },
  },
  'components/ui/filter-tabs.css': {
    '--sp-filter-face': { light: 0, dark: 0 },
    '--sp-filter-track-edge': { light: 150, dark: -150 },
    '--sp-filter-track-edge-active': { light: 525, dark: -675 },
    '--sp-filter-track-edge-hover': { light: 175, dark: -200 },
  },
  'app/styles/drawer.css': {
    '--sp-icon-button-face-top': { light: -25, dark: -125 },
    '--sp-icon-button-face-bottom': { light: 50, dark: -50 },
    '--sp-icon-button-ring-top': { light: 175, dark: -250 },
    '--sp-icon-button-ring-bottom': { light: 275, dark: -150 },
    '--sp-icon-button-face-top-hover': { light: -25, dark: -175 },
    '--sp-icon-button-face-bottom-hover': { light: 175, dark: -75 },
    '--sp-icon-button-ring-top-hover': { light: 275, dark: -375 },
    '--sp-icon-button-ring-bottom-hover': { light: 600, dark: -250 },
  },
  'components/app-shell/sidebar/navigation-drawer.css': {
    '--sp-drawer-toggle-face-top': selectedIconStop(SELECTED, { end: 'top' }),
    '--sp-drawer-toggle-face-bottom': selectedIconStop(SELECTED, {
      end: 'bottom',
    }),
    '--sp-drawer-toggle-ring-top': selectedIconStop(SELECTED, {
      end: 'top',
      ring: true,
    }),
    '--sp-drawer-toggle-ring-bottom': selectedIconStop(SELECTED, {
      end: 'bottom',
      ring: true,
    }),
    '--sp-drawer-toggle-face-top-hover': selectedIconStop(SELECTED_STRONG, {
      end: 'top',
    }),
    '--sp-drawer-toggle-face-bottom-hover': selectedIconStop(SELECTED_STRONG, {
      end: 'bottom',
    }),
    '--sp-drawer-toggle-ring-top-hover': selectedIconStop(SELECTED_STRONG, {
      end: 'top',
      ring: true,
    }),
    '--sp-drawer-toggle-ring-bottom-hover': selectedIconStop(SELECTED_STRONG, {
      end: 'bottom',
      ring: true,
    }),
  },
  'app/styles/severity.css': {
    '--sp-neutral-pill': { light: 100, dark: -125 },
    '--sp-neutral-pill-hover': { light: 200, dark: -225 },
    '--sp-neutral-pill-ring': { light: 150, dark: -200 },
    '--sp-neutral-pill-ink': { light: 575, dark: -575 },
    '--sp-neutral-pill-strong': { light: 775, dark: -725 },
  },
  'components/ui/switch.css': {
    '--sp-switch-face-top': { light: 50, dark: -125 },
    '--sp-switch-face-bottom': { light: 100, dark: -50 },
    '--sp-switch-ring-top': { light: 275, dark: -350 },
    '--sp-switch-ring-bottom': { light: 375, dark: -250 },
    '--sp-switch-face-top-focus': { light: -25, dark: -175 },
    '--sp-switch-face-bottom-focus': { light: 175, dark: -50 },
    '--sp-switch-ring-top-focus': { light: 275, dark: -375 },
    '--sp-switch-ring-bottom-focus': { light: 600, dark: -250 },
  },
  'components/app-shell/thread/thread-step.css': {
    '--sp-thread-fact-face': { light: 75, dark: -75 },
    '--sp-thread-fact-face-hover': { light: 25, dark: -175 },
    '--sp-thread-fact-ink': { light: 550, dark: -525 },
    '--sp-thread-fact-ink-hover': { light: 625, dark: -625 },
    '--sp-thread-link-face': { light: 125, dark: -125 },
    '--sp-thread-link-face-hover': { light: 175, dark: -225 },
    '--sp-thread-link-face-active': { light: 200, dark: -275 },
    '--sp-thread-link-ink': { light: 625, dark: -625 },
    '--sp-thread-link-ink-hover': { light: 875, dark: -750 },
  },
  'components/app-shell/thread/model-run-thread.css': {
    '--sp-cell-link-face': { light: 125, dark: -125 },
    '--sp-cell-link-face-hover': { light: 200, dark: -275 },
    '--sp-cell-link-ink': { light: 625, dark: -625 },
    '--sp-cell-link-ink-hover': { light: 875, dark: -750 },
  },
  'components/ui/list-rows.css': {
    '--sp-list-pill-face': { light: 100, dark: -75 },
    '--sp-list-pill-face-hover': { light: 150, dark: -175 },
    '--sp-list-pill-lead': { light: 25, dark: -150 },
    '--sp-list-pill-lead-hover': { light: 75, dark: -225 },
    '--sp-list-pill-ink': { light: 900, dark: -700 },
  },
  'components/prototype/review/release-card.css': {
    '--sp-card-pill-face': { light: 100, dark: -75 },
    '--sp-card-pill-face-hover': { light: 150, dark: -175 },
    '--sp-card-pill-lead': { light: 25, dark: -150 },
    '--sp-card-pill-lead-hover': { light: 75, dark: -225 },
    '--sp-card-pill-ink': { light: 900, dark: -700 },
  },
  'components/app-shell/runs/runs-list.css': {
    '--sp-sheet-total-face': { light: 150, dark: -100 },
    '--sp-sheet-total-face-hover': { light: 200, dark: -150 },
    '--sp-sheet-total-face-current': { light: 250, dark: -200 },
    '--sp-sheet-total-lead': { light: 100, dark: -150 },
    '--sp-sheet-total-lead-hover': { light: 75, dark: -250 },
    '--sp-sheet-total-lead-current': { light: 50, dark: -275 },
    '--sp-sheet-total-ink': { light: 775, dark: -750 },
    '--sp-sheet-total-ink-hover': { light: 825, dark: -800 },
    '--sp-sheet-total-ink-current': { light: 875, dark: -800 },
    '--sp-sheet-total-label': { light: 600, dark: -575 },
    '--sp-sheet-total-label-hover': { light: 650, dark: -625 },
    '--sp-sheet-total-label-current': { light: 675, dark: -675 },
    '--sp-sheet-break-ink': { light: 425, dark: -425 },
    '--sp-sheet-break-ink-hover': { light: 625, dark: -625 },
    '--sp-sheet-chip-ink': { light: 625, dark: -625 },
    '--sp-sheet-chip-ink-hover': { light: 875, dark: -750 },
  },
} as const satisfies Record<string, Record<`--${string}`, Offset>>;

const ANCHORED_BY_FILE = {
  'app/styles/controls.css': {
    '--sp-divider-etch': { on: 'canvas', light: -50, dark: 25 },
  },
  'components/app-shell/sidebar/process-menu.css': {
    '--sp-menu-wash-faint': { on: 'canvas', light: 0, dark: -125 },
    '--sp-menu-wash': { on: 'canvas', light: 75, dark: -75 },
    '--sp-menu-wash-strong': { on: 'canvas', light: 125, dark: -175 },
    '--sp-menu-wash-pressed': { on: 'canvas', light: 175, dark: -225 },
  },
  'components/app-shell/sidebar/process-list.css': {
    '--sp-keycap-face': { on: 'canvas', light: -50, dark: -125 },
    '--sp-keycap-ring': { on: 'canvas', light: 125, dark: -250 },
    '--sp-keycap-highlight': { highlightOf: '--sp-keycap-face' },
    '--sp-drawer-keycap-face': { on: 'floating', light: 0, dark: -125 },
    '--sp-drawer-keycap-ring': { on: 'floating', light: 150, dark: -250 },
    '--sp-drawer-keycap-highlight': { on: 'floating', light: -25, dark: -75 },
    '--sp-drawer-menu-current-ring-bottom': {
      on: 'floating',
      light: 150,
      dark: 50,
    },
    '--sp-menu-current-ring-bottom': { on: 'canvas', light: 125, dark: 25 },
  },
  'components/app-shell/sidebar/sidebar-notice.css': {
    '--sp-drawer-notice-face': {
      on: 'floating',
      ...MOBILE_BANNER_BACKGROUND_OFFSET,
    },
    '--sp-drawer-notice-edge': { on: 'floating', ...drawerNotice.edge },
    '--sp-drawer-notice-highlight': {
      on: 'floating',
      ...drawerNotice.highlight,
    },
    '--sp-notice-face': { on: 'canvas', ...DESKTOP_BANNER_BACKGROUND_OFFSET },
    '--sp-notice-edge-top': { on: 'canvas', ...notice.edge },
    '--sp-notice-edge-bottom': { on: 'canvas', ...notice.edge },
    '--sp-notice-highlight': { on: 'canvas', ...notice.highlight },
  },
  'components/app-shell/process/process-header.css': {
    '--sp-header-button-face-top': { on: 'primary', light: 25, dark: -100 },
    '--sp-header-button-face-bottom': { on: 'primary', light: 125, dark: -50 },
    '--sp-header-button-face-top-hover': {
      on: 'primary',
      light: 50,
      dark: -250,
    },
    '--sp-header-button-face-bottom-hover': {
      on: 'primary',
      light: 225,
      dark: -100,
    },
    '--sp-header-button-ring-top-selected': {
      on: 'primary',
      light: 175,
      dark: -375,
    },
    '--sp-header-button-ring-bottom-selected': {
      on: 'primary',
      light: 275,
      dark: -250,
    },
    '--sp-header-button-face-top-selected': {
      on: 'primary',
      light: 50,
      dark: -250,
    },
    '--sp-header-button-face-bottom-selected': {
      on: 'primary',
      light: 225,
      dark: -100,
    },
    '--sp-header-button-count': { on: 'primary', light: 0, dark: 0 },
  },
  'components/app-shell/process/process-title.css': {
    '--sp-title-field-edge-hover': { on: 'primary', light: 175, dark: -250 },
    '--sp-title-field-edge-active': { on: 'primary', light: 450, dark: -550 },
  },
  'components/app-shell/runs/runs-list.css': {
    '--sp-sheet-hover': { on: 'primary', light: 50, dark: -75 },
    '--sp-sheet-hover-end': { on: 'primary', light: 25, dark: -50 },
  },
  'components/app-shell/thread/thread-step.css': {
    '--sp-thread-line': { on: 'primary', light: 225, dark: -200 },
    '--sp-thread-done': { on: 'primary', light: 450, dark: -375 },
    '--sp-thread-done-hover': { on: 'primary', light: 500, dark: -425 },
  },
  'components/ui/walkthrough-hint.css': {
    '--sp-walkthrough-dismiss-face': {
      on: 'popover',
      light: TOOLTIP.light.shift + WALKTHROUGH_DISMISS.face,
      dark: TOOLTIP.dark.shift + WALKTHROUGH_DISMISS.face,
    },
    '--sp-walkthrough-dismiss-face-hover': {
      on: 'popover',
      light:
        TOOLTIP.light.shift +
        WALKTHROUGH_DISMISS.face +
        WALKTHROUGH_DISMISS.hover,
      dark:
        TOOLTIP.dark.shift +
        WALKTHROUGH_DISMISS.face +
        WALKTHROUGH_DISMISS.hover,
    },
    '--sp-walkthrough-dismiss-edge': {
      on: 'popover',
      light:
        TOOLTIP.light.shift + TOOLTIP.light.ring + WALKTHROUGH_DISMISS.face,
      dark: TOOLTIP.dark.shift + TOOLTIP.dark.ring + WALKTHROUGH_DISMISS.face,
    },
    '--sp-walkthrough-dismiss-edge-hover': {
      on: 'popover',
      light:
        TOOLTIP.light.shift +
        TOOLTIP.light.ring +
        WALKTHROUGH_DISMISS.face +
        WALKTHROUGH_DISMISS.hover,
      dark:
        TOOLTIP.dark.shift +
        TOOLTIP.dark.ring +
        WALKTHROUGH_DISMISS.face +
        WALKTHROUGH_DISMISS.hover,
    },
    '--sp-walkthrough-dismiss-highlight': {
      on: 'popover',
      light:
        TOOLTIP.light.shift +
        TOOLTIP.light.highlight +
        WALKTHROUGH_DISMISS.face,
      dark:
        TOOLTIP.dark.shift + TOOLTIP.dark.highlight + WALKTHROUGH_DISMISS.face,
    },
    '--sp-walkthrough-dismiss-highlight-hover': {
      on: 'popover',
      light:
        TOOLTIP.light.shift +
        TOOLTIP.light.highlight +
        WALKTHROUGH_DISMISS.face +
        WALKTHROUGH_DISMISS.hover,
      dark:
        TOOLTIP.dark.shift +
        TOOLTIP.dark.highlight +
        WALKTHROUGH_DISMISS.face +
        WALKTHROUGH_DISMISS.hover,
    },
    '--sp-walkthrough-dismiss-ink': {
      on: 'popover',
      light: TOOLTIP.light.shift + WALKTHROUGH_DISMISS.ink,
      dark: TOOLTIP.dark.shift + WALKTHROUGH_DISMISS.ink,
    },
    '--sp-walkthrough-dismiss-ink-hover': {
      on: 'popover',
      light:
        TOOLTIP.light.shift +
        WALKTHROUGH_DISMISS.ink +
        WALKTHROUGH_DISMISS.hover,
      dark:
        TOOLTIP.dark.shift +
        WALKTHROUGH_DISMISS.ink +
        WALKTHROUGH_DISMISS.hover,
    },
  },
  'components/ui/tooltip.css': {
    '--sp-tooltip-face': {
      on: 'popover',
      light: TOOLTIP.light.shift,
      dark: TOOLTIP.dark.shift,
    },
    '--sp-tooltip-edge': {
      on: 'popover',
      light: TOOLTIP.light.shift + TOOLTIP.light.ring,
      dark: TOOLTIP.dark.shift + TOOLTIP.dark.ring,
    },
    '--sp-tooltip-highlight': {
      on: 'popover',
      light: TOOLTIP.light.shift + TOOLTIP.light.highlight,
      dark: TOOLTIP.dark.shift + TOOLTIP.dark.highlight,
    },
  },
  'components/engine/rulebook-history.css': {
    '--sp-timeline-hover': {
      on: 'floating',
      light: HOVER.light / 2,
      dark: HOVER.dark / 2,
    },
  },
} as const satisfies Record<
  string,
  Record<
    `--${string}`,
    (Offset & { on: SurfaceKey }) | { highlightOf: `--${string}` }
  >
>;

function byVariable<Role>(files: Record<string, Record<string, Role>>) {
  return new Map(
    Object.entries(files).flatMap(([file, roles]) =>
      Object.entries(roles).map(
        ([variable, role]) =>
          [variable as `--${string}`, { file, ...role }] as const,
      ),
    ),
  );
}
export const FOLLOWING_ROLES = byVariable<Offset>(FOLLOWING_BY_FILE);
export const ANCHORED_ROLES = byVariable<
  (Offset & { on: SurfaceKey }) | { highlightOf: `--${string}` }
>(ANCHORED_BY_FILE);
export const RELATIVE_FILES = [
  ...new Set([
    ...Object.keys(FOLLOWING_BY_FILE),
    ...Object.keys(ANCHORED_BY_FILE),
  ]),
];

const highlightStep = (theme: Theme) =>
  SURFACE_THEMES[theme].highlight *
  LAYER_STEP *
  SURFACE_THEMES[theme].layerScale;

export const GROUND_CONTEXTS = {
  canvas: '--sp-canvas',
  primary: '--sp-surface-primary',
  floating: '--sp-surface-floating',
  'canvas-recess': '--sp-canvas-recess',
  'primary-recess': '--sp-primary-recess',
  'floating-recess': '--sp-floating-recess',
  popover: '--sp-surface-popover',
  'popover-recess': '--sp-popover-recess',
  'canvas-band': '--sp-canvas-band',
  'primary-band': '--sp-primary-band',
  'floating-band': '--sp-floating-band',
  'popover-band': '--sp-popover-band',
} as const;
export type GroundContext = keyof typeof GROUND_CONTEXTS;

export const DRAWN_BANDS: ReadonlySet<GroundContext> = new Set([
  'primary-band',
  'floating-band',
]);

const SATURATING_INKS = new Set([
  '--sp-neutral-pill-strong',
  '--sp-thread-link-ink-hover',
  '--sp-cell-link-ink-hover',
  '--sp-list-pill-ink',
  '--sp-card-pill-ink',
  '--sp-sheet-total-ink',
  '--sp-sheet-total-ink-hover',
  '--sp-sheet-total-ink-current',
  '--sp-sheet-chip-ink-hover',
]);

const toRamp = (value: number, flush: boolean) =>
  flush ? Math.min(Math.max(value, 0), COLOUR_STEPS.at(-1)!) : value;

const offsetFrom = (
  face: `--${string}`,
  role: Offset,
  what: string,
  flush = false,
): Record<Theme, number> => {
  const steps = SURFACE_STEPS.get(face)!;
  const stepFor = (theme: Theme) => {
    const surface = steps[theme];
    const offset = role[theme];
    const value = toRamp(surface + offset, flush);
    const nearest = toRamp(
      Math.round(value / RAMP_INCREMENT) * RAMP_INCREMENT,
      true,
    );
    return rampStep(
      value,
      `${theme} ${what}`,
      ` Offset ${offset} on surface step ${surface}. Try ${theme}: ${nearest - surface}.`,
    );
  };
  return { light: stepFor('light'), dark: stepFor('dark') };
};

export function followingAt(variable: `--${string}`, context: GroundContext) {
  const role = FOLLOWING_ROLES.get(variable);
  if (!role) throw new Error(`${variable} does not follow its surface.`);
  return offsetFrom(
    GROUND_CONTEXTS[context],
    role,
    `${variable} in ${context}`,
    context.startsWith('popover') || SATURATING_INKS.has(variable),
  );
}

export const RELATIVE_STEPS: ReadonlyMap<
  `--${string}`,
  Record<Theme, number>
> = (() => {
  const steps = new Map<`--${string}`, Record<Theme, number>>();
  for (const variable of FOLLOWING_ROLES.keys())
    steps.set(variable, followingAt(variable, 'canvas'));
  for (const [variable, role] of ANCHORED_ROLES)
    if ('on' in role)
      steps.set(
        variable,
        offsetFrom(SURFACE_LAYERS[role.on].face, role, variable),
      );
  for (const [variable, role] of ANCHORED_ROLES) {
    if (!('highlightOf' in role)) continue;
    const face =
      steps.get(role.highlightOf) ?? SURFACE_STEPS.get(role.highlightOf);
    if (!face) throw new Error(`${variable}: no face ${role.highlightOf}.`);
    steps.set(variable, {
      light: rampStep(face.light + highlightStep('light'), `light ${variable}`),
      dark: rampStep(face.dark + highlightStep('dark'), `dark ${variable}`),
    });
  }
  return steps;
})();

function relativeRole(cssVariable: `--${string}`): RoleAssignment {
  const steps = RELATIVE_STEPS.get(cssVariable);
  if (!steps) throw new Error(`${cssVariable} is not a relative role.`);
  return { cssVariable, ...steps };
}

export const ROLE_ASSIGNMENTS = {
  canvas: surfaceRole('--sp-canvas'),
  surfacePrimary: surfaceRole('--sp-surface-primary'),
  surfaceFloating: surfaceRole('--sp-surface-floating'),
  surfaceInset: surfaceRole('--sp-surface-inset'),
  surfaceBand: surfaceRole('--sp-surface-band'),
  raisedRing: surfaceRole('--sp-raised-ring'),
  floatingRing: surfaceRole('--sp-floating-ring'),
  recessedRing: surfaceRole('--sp-recessed-ring'),
  raisedEdge: surfaceRole('--sp-raised-edge'),
  floatingEdge: surfaceRole('--sp-floating-edge'),
  recessedEdge: surfaceRole('--sp-recessed-edge'),
  canvasRecess: surfaceRole('--sp-canvas-recess'),
  canvasRecessRing: surfaceRole('--sp-canvas-recess-ring'),
  canvasRecessEdge: surfaceRole('--sp-canvas-recess-edge'),
  primaryRecess: surfaceRole('--sp-primary-recess'),
  primaryRecessRing: surfaceRole('--sp-primary-recess-ring'),
  primaryRecessEdge: surfaceRole('--sp-primary-recess-edge'),
  floatingRecess: surfaceRole('--sp-floating-recess'),
  floatingRecessRing: surfaceRole('--sp-floating-recess-ring'),
  floatingRecessEdge: surfaceRole('--sp-floating-recess-edge'),
  surfacePopover: surfaceRole('--sp-surface-popover'),
  popoverRing: surfaceRole('--sp-popover-ring'),
  popoverEdge: surfaceRole('--sp-popover-edge'),
  popoverRecess: surfaceRole('--sp-popover-recess'),
  popoverRecessRing: surfaceRole('--sp-popover-recess-ring'),
  popoverRecessEdge: surfaceRole('--sp-popover-recess-edge'),
  surfaceControl: relativeRole('--sp-surface-control'),
  surfaceSelected: relativeRole('--sp-surface-selected'),
  surfaceSelectedStrong: relativeRole('--sp-surface-selected-strong'),
  surfaceSelectedMid: relativeRole('--sp-surface-selected-mid'),
  surfaceDisabled: relativeRole('--sp-surface-disabled'),
  disabledRing: relativeRole('--sp-off-ring'),
  threadFactFace: relativeRole('--sp-thread-fact-face'),
  threadFactInk: relativeRole('--sp-thread-fact-ink'),
  textPrimary: {
    cssVariable: '--sp-text-primary',
    light: 925,
    dark: 100,
  },
  textMuted: {
    cssVariable: '--sp-text-muted',
    light: 600,
    dark: 325,
  },
  textMutedStrong: {
    cssVariable: '--sp-text-muted-strong',
    light: 675,
    dark: 225,
  },
  textInverse: {
    cssVariable: '--sp-text-inverse',
    light: 0,
    dark: 900,
  },
  action: { cssVariable: '--sp-action', light: 925, dark: 100 },
  ruleDefault: relativeRole('--sp-rule-default'),
  fieldFace: relativeRole('--sp-field-face'),
  fieldEdge: relativeRole('--sp-field-edge'),
  fieldEdgeActive: relativeRole('--sp-field-edge-active'),
  keycapFace: relativeRole('--sp-keycap-face'),
  noticeFace: relativeRole('--sp-notice-face'),
  tooltipFace: {
    cssVariable: '--tooltip-face',
    ...RELATIVE_STEPS.get('--sp-tooltip-face')!,
  },
  tooltipInk: { cssVariable: '--sp-tooltip-ink', light: 0, dark: 25 },
  tooltipMuted: { cssVariable: '--sp-tooltip-muted', light: 200, dark: 250 },
  tooltipEdge: {
    cssVariable: '--tooltip-edge',
    ...RELATIVE_STEPS.get('--sp-tooltip-edge')!,
  },
  ruleFaint: relativeRole('--sp-rule-faint'),
  keycapRing: relativeRole('--sp-keycap-ring'),
  menuChip: relativeRole('--sp-menu-chip'),
  keycapHighlight: relativeRole('--sp-keycap-highlight'),
  noticeHighlight: relativeRole('--sp-notice-highlight'),
  tooltipHighlight: relativeRole('--sp-tooltip-highlight'),
  notchHighlight: {
    cssVariable: '--sp-notch-highlight',
    ...SURFACE_STEPS.get('--sp-raised-edge')!,
  },
  enclosureEdge: relativeRole('--sp-enclosure-edge'),
  dividerEtch: relativeRole('--sp-divider-etch'),
} as const satisfies Record<string, RoleAssignment>;

type RoleKey = keyof typeof ROLE_ASSIGNMENTS;

const RING_SIDES: readonly (readonly [string, RoleKey, RoleKey, RoleKey])[] = [
  ['raised', 'raisedRing', 'surfacePrimary', 'canvas'],
  ['floating', 'floatingRing', 'surfaceFloating', 'surfacePrimary'],
  ['canvas-recess', 'canvasRecessRing', 'canvasRecess', 'canvas'],
  ['primary-recess', 'primaryRecessRing', 'primaryRecess', 'surfacePrimary'],
  [
    'floating-recess',
    'floatingRecessRing',
    'floatingRecess',
    'surfaceFloating',
  ],
  ['popover', 'popoverRing', 'surfacePopover', 'surfaceFloating'],
  ['popover-recess', 'popoverRecessRing', 'popoverRecess', 'surfacePopover'],
];

const RING_CONTRACTS: readonly ContrastContract[] = RING_SIDES.flatMap(
  ([name, ring, face, ground]) =>
    (
      [
        ['face', face],
        ['ground', ground],
      ] as const
    ).map(([side, background]) => ({
      id: `${name}-ring-on-${side}`,
      classification: 'advisory' as const,
      foreground: ring,
      background,
      minimum: 1.2,
      target: 1.5,
      rationale: `The ${name.replace('-', ' ')} ring against its ${side}.`,
    })),
);

export const CONTRAST_CONTRACTS: readonly ContrastContract[] = [
  {
    id: 'primary-on-canvas',
    classification: 'required',
    foreground: 'textPrimary',
    background: 'canvas',
    minimum: 4.5,
    target: 7,
    rationale: 'Ordinary body text on the application canvas.',
  },
  {
    id: 'primary-on-primary-surface',
    classification: 'required',
    foreground: 'textPrimary',
    background: 'surfacePrimary',
    minimum: 4.5,
    target: 7,
    rationale: 'Ordinary body text on raised panels.',
  },
  {
    id: 'primary-on-floating-surface',
    classification: 'required',
    foreground: 'textPrimary',
    background: 'surfaceFloating',
    minimum: 4.5,
    target: 7,
    rationale: 'Ordinary text in dialogs, tooltips, and floating panels.',
  },
  {
    id: 'metadata-chip-ink-on-face',
    contexts: ['primary', 'floating'],
    classification: 'required',
    foreground: 'threadFactInk',
    background: 'threadFactFace',
    minimum: 4.5,
    target: 4.5,
    rationale:
      'Revision identifiers and timestamps remain readable in their metadata chip.',
  },
  {
    id: 'primary-on-inset-surface',
    classification: 'required',
    foreground: 'textPrimary',
    background: 'surfaceInset',
    minimum: 4.5,
    target: 7,
    rationale: 'Ordinary text in recessed regions.',
  },
  {
    id: 'primary-on-selected-surface',
    classification: 'required',
    foreground: 'textPrimary',
    background: 'surfaceSelected',
    minimum: 4.5,
    target: 7,
    rationale: 'Selected rows retain ordinary text readability.',
  },
  {
    id: 'primary-on-selected-strong-surface',
    classification: 'required',
    foreground: 'textPrimary',
    background: 'surfaceSelectedStrong',
    minimum: 3,
    target: 4.5,
    rationale:
      'Icon glyphs on a pressed circle, never text, so the graphics floor applies.',
  },
  {
    id: 'muted-strong-on-selected-mid-surface',
    classification: 'required',
    foreground: 'textMutedStrong',
    background: 'surfaceSelectedMid',
    minimum: 4.5,
    target: 7,
    contexts: ['primary', 'primary-recess'],
    rationale: 'A version or revision name on its chip stays readable.',
  },
  {
    id: 'muted-on-canvas',
    classification: 'required',
    foreground: 'textMuted',
    background: 'canvas',
    minimum: 4.5,
    target: 4.75,
    rationale: 'Dense secondary text on the canvas.',
  },
  {
    id: 'muted-on-inset-surface',
    classification: 'required',
    foreground: 'textMuted',
    background: 'surfaceInset',
    minimum: 4.5,
    target: 4.75,
    rationale: 'The weakest recurring secondary-text pairing.',
  },
  {
    id: 'muted-on-notice',
    classification: 'required',
    foreground: 'textMuted',
    background: 'noticeFace',
    minimum: 4.5,
    rationale: 'Notice captions are ordinary-size text.',
  },
  {
    id: 'inverse-on-action',
    classification: 'required',
    foreground: 'textInverse',
    background: 'action',
    minimum: 4.5,
    target: 7,
    rationale: 'Neutral action labels use inverse text.',
  },
  {
    id: 'disabled-ring-on-face',
    classification: 'required',
    foreground: 'disabledRing',
    background: 'surfaceDisabled',
    minimum: 1.2,
    target: 1.5,
    rationale: 'Disabled controls keep a visible edge on each surface.',
  },
  {
    id: 'field-focus-on-face',
    classification: 'required',
    foreground: 'fieldEdgeActive',
    background: 'fieldFace',
    minimum: 3,
    rationale: 'The active field border is the visible focus indicator.',
  },
  {
    id: 'field-focus-from-resting-edge',
    classification: 'required',
    foreground: 'fieldEdgeActive',
    background: 'fieldEdge',
    minimum: 3,
    rationale: 'Focus must remain distinguishable from the resting boundary.',
  },
  {
    id: 'menu-chip-ink',
    classification: 'required',
    foreground: 'textMutedStrong',
    background: 'menuChip',
    minimum: 4.5,
    rationale:
      "The chip fills at the selected ground's depth, where plain muted ink falls under AA at the micro size its count is set in.",
  },
  {
    id: 'keycap-ink',
    classification: 'required',
    foreground: 'textMutedStrong',
    background: 'keycapFace',
    minimum: 4.5,
    rationale: 'Keyboard shortcut labels are ordinary-size text.',
  },
  {
    id: 'tooltip-ink',
    classification: 'required',
    foreground: 'tooltipInk',
    background: 'tooltipFace',
    minimum: 4.5,
    target: 7,
    rationale: 'Tooltip labels are ordinary-size text.',
  },
  {
    id: 'tooltip-muted-ink',
    classification: 'required',
    foreground: 'tooltipMuted',
    background: 'tooltipFace',
    minimum: 4.5,
    rationale: 'Tooltip descriptions and rich-tooltip captions are small text.',
  },
  {
    id: 'tooltip-edge-over-canvas',
    classification: 'required',
    foreground: 'tooltipEdge',
    background: 'canvas',
    minimum: 2,
    target: 3,
    rationale:
      'A project requirement, not a WCAG citation: the tooltip must read as a separate object over what it covers.',
  },
  {
    id: 'tooltip-edge-over-primary-surface',
    classification: 'required',
    foreground: 'tooltipEdge',
    background: 'surfacePrimary',
    minimum: 2,
    target: 3,
    rationale: 'Tooltips routinely open over raised panels.',
  },
  {
    id: 'tooltip-edge-over-floating-surface',
    classification: 'required',
    foreground: 'tooltipEdge',
    background: 'surfaceFloating',
    minimum: 2,
    target: 3,
    rationale:
      'Floating panels are the lightest ground the tooltip opens over.',
  },
  ...RING_CONTRACTS,
  {
    id: 'keycap-ring-on-face',
    classification: 'advisory',
    foreground: 'keycapRing',
    background: 'keycapFace',
    minimum: 1.2,
    target: 1.5,
    rationale: 'A keycap reads as a key because its ring sits off its face.',
  },
  {
    id: 'default-rule-on-canvas',
    classification: 'advisory',
    foreground: 'ruleDefault',
    background: 'canvas',
    minimum: 1.25,
    target: 1.5,
    rationale: 'Decorative dividers need presence, not a WCAG text minimum.',
  },
];

export const VISUAL_CONTRACTS: readonly VisualContract[] = [
  {
    id: 'canvas-to-primary-surface',
    classification: 'visual',
    first: 'canvas',
    second: 'surfacePrimary',
    targetDeltaE: 0.015,
    rationale: 'Raised panels should remain perceptibly layered over canvas.',
  },
  {
    id: 'primary-to-floating-surface',
    classification: 'visual',
    first: 'surfacePrimary',
    second: 'surfaceFloating',
    targetDeltaE: 0.015,
    rationale: 'Floating surfaces should remain distinct from raised panels.',
  },
  {
    id: 'canvas-to-inset-surface',
    classification: 'visual',
    first: 'canvas',
    second: 'surfaceInset',
    targetDeltaE: 0.015,
    rationale: 'Inset regions should not collapse into the canvas.',
  },
  {
    id: 'primary-to-its-recess',
    classification: 'visual',
    first: 'surfacePrimary',
    second: 'primaryRecess',
    targetDeltaE: 0.015,
    rationale: 'A recess in a pane should not collapse into the pane.',
  },
  {
    id: 'floating-to-its-recess',
    classification: 'visual',
    first: 'surfaceFloating',
    second: 'floatingRecess',
    targetDeltaE: 0.015,
    rationale: 'A recess in a floating surface should not collapse into it.',
  },
  {
    id: 'selected-from-canvas',
    classification: 'visual',
    first: 'surfaceSelected',
    second: 'canvas',
    targetDeltaE: 0.02,
    rationale:
      'Selection must remain visible in addition to its non-colour cue.',
  },
];

export const THEME_CONFIG = {
  name: 'graphite',
  direction: "Cool violet-grey on Tailwind zinc's hue and chroma shape",
  colourSpace: 'oklch',
  outputGamut: 'srgb',
  serialization: 'rgb channels with three decimal places',
  curves: CURVES,
  roles: ROLE_ASSIGNMENTS,
  contracts: CONTRAST_CONTRACTS,
  visualContracts: VISUAL_CONTRACTS,
} as const;

export const PERCEPTUAL_OFFSETS = {
  'filter-tabs': { neutral: { light: 0, dark: 0 } },
} as const satisfies Record<string, Record<string, Record<Theme, number>>>;
