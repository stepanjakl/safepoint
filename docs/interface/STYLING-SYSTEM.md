# Styling system

Status: current styling guidance. Source files and generated tokens remain the implementation authority.

How styling is organised, what is settled, and the conventions that keep it that way. Settled 2026-09-10, after the migration from bespoke CSS to Tailwind utilities; reorganised 2026-09-24 into one colour system and component-owned stylesheets.

This supersedes the styling sections of [`STAGE-1B-PROPOSAL.md`](../archive/STAGE-1B-PROPOSAL.md), which records what was proposed rather than what was built.

Colocated CSS Modules were proposed, trialled on one component, and rejected on measurement: they route Cmd+click into `node_modules` rather than to the class, and they compile unlayered, so a module rule silently outranks any utility the markup adds beside it. [Component styling: proposal, independent review, and trial](../archive/COMPONENT-STYLING-PROPOSAL.md) records the evidence. What the app adopted instead is a **plain** stylesheet beside the component, imported through the Tailwind entry: its rules stay in `@layer components`, its names stay global and searchable, and `@utility` and `@apply` work because it compiles in the same pass.

## The division

`app/styles/index.css` is the one stylesheet the app loads. It imports everything else, and its import order is the cascade order. Tailwind reads class names from `app/`, `components/` and `lib/` only (`source(none)` and three `@source` lines): this guide, the scripts and the tests name classes nothing renders -- a bare `ground-popover`, `bg-row-hover` the app only writes as `hover:bg-row-hover` -- and each would otherwise be generated. A class written anywhere else is not, and neither is a theme variable read only there: a test that measures against a token reads the role or geometry token the utility compiles to (`--edge-rule`), never a Tailwind theme variable such as `--default-border-width`.

| Where                          | Holds                                                                                                         | Test for belonging                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `app/styles/` tokens           | the ramps, the roles that read them, state, type, geometry, and the `@theme inline` block that publishes them | is it a value the system decides once? |
| `app/styles/` foundations      | the base layer, the control face and the families that fill it, and treatments several components read        | does more than one component read it?  |
| `components/<area>/<name>.css` | one component's own roles, `@utility` faces and `@layer components` rules, beside its `.tsx`                  | does exactly one component read it?    |

Everything else is a utility in the component.

| File in `app/styles/`    | Holds                                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `generated/ramp.css`     | generated: the neutral ramp, one block per family                                                                      |
| `generated/surfaces.css` | generated: surface faces, rings and highlights, and the `ground-*` utilities                                           |
| `generated/radix.css`    | generated: the Radix scales some stylesheet reads, light and dark                                                      |
| `roles.css`              | `color-scheme`, text, action, disabled; hover, selected and rules in its generated block                               |
| `state.css`              | the six state scales and the adapter modes                                                                             |
| `type.css`               | the families and the type scale                                                                                        |
| `geometry.css`           | durations, tile chroma ceilings, notch and slant geometry                                                              |
| `theme.css`              | the `@theme inline` block: the shared roles and scales published to Tailwind                                           |
| `base.css`               | the base layer, and the `readout` and `value` type utilities                                                           |
| `controls.css`           | `@property` stops, `control-face`, the primary button, secondary button and unavailable families, fields, shared edges |
| `severity.css`           | the `[data-severity]` buckets and the `severity-*` colours                                                             |
| `disclosure.css`         | the `+`/`−` marker on a `<details>` summary                                                                            |
| `drawer.css`             | the drawer's scrim, slide and widths                                                                                   |

A component stylesheet is laid out in one order: a banner, the `:root` roles only it reads, an `@theme inline` block for the ones its markup names as utilities, its `@utility` faces, then `@layer components`. So `sidebar/process-list.css` beside `process-list.tsx` holds the rows' states, the drop slot, the status badge and the list's fades: one file answers "what paints a process row". A stylesheet imported by nothing is never loaded, so `pnpm check:tokens` fails on any `.css` that `index.css` does not import.

**A component's class has one home.** Every class a component stylesheet styles -- the last compound of a selector, so `.sheet-seg > .value` styles `.value` -- is styled by no other component stylesheet, and `pnpm check:tokens` fails when a split leaves a rule behind. A class seen in DevTools is then one search from every rule that paints it. A class from `app/styles/` is shared by design, and a component may refine it in its own context.

Every role is declared once, in one `:root` block, is read somewhere -- `pnpm check:tokens` fails on a role nothing reads, so deleting the line that used one flags the leftover (the ramp and state-scale steps are API and exempt) -- and is **at most two reads from a colour**: a role reads a ramp or state step directly, or aliases one role that does. `pnpm check:tokens` fails on a longer chain and prints it. So `bg-menu-wash` → `--sp-menu-wash` → `--sp-neutral-200` → `rgb(…)`, and nothing deeper.

`pnpm trace:token <role>` prints that chain for any role -- each hop, the file and line that declares it, split by theme, down to the step's value, then its value inside each `ground-*` for a role that follows its surface -- and `--neutral <family>` traces it in another family.

### Finding an element's styles

Point the style inspector at it (see Finding where a style is written, below):
it names the component and JSX line that wrote the element, and every class and
rule on it with the file and line each is written on. There is no diagnostic
markup to keep in step; a named class in the component's stylesheet is what
makes a treatment findable.

When an interactive treatment is difficult to trace across utility constants,
put its resting and interactive states together under one searchable class in
the component's stylesheet, inside `@layer components`. This qualifies under the existing
"set of states on one selector" rule below. Keep layout and simple typography in
markup and keep values in tokens. `.process-menu-back` is the reference example:
its rule applies the shared transition and directly names its text and background
tokens for rest, hover and keyboard focus.

Preserve the original state semantics when moving rules. Tailwind's `hover:`
variant is guarded by `(hover: hover)`; a bare CSS `:hover` is not equivalent on
touch devices. React Aria's data states are also distinct from native pseudo-classes.

Where the less obvious treatments live:

| Element / class                                   | Where the treatment lives                                                                                                                                                  |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ProcessList / row / `process-menu-row`            | `components/app-shell/sidebar/process-list.css`: the row's states and the custom properties it publishes                                                                   |
| ProcessList / status-badge / `surface-menu-badge` | `process-list.css`: reads the badge stops inherited from the row                                                                                                           |
| WorkspaceMenu / tile / `surface-menu-tile`        | `sidebar/workspace-menu.css`: tile face; the hue variant supplies its colour roles                                                                                         |
| ProcessList / row-label / `text-menu-link`        | `sidebar/process-menu.css`: defines `--sp-menu-link`, which every part of the sidebar reads, and publishes it                                                              |
| ProcessMenu / back-heading / `process-menu-back`  | `sidebar/process-menu.css`: all appearance states together, directly referencing `--sp-menu-link`, `--sp-text-primary` and `--sp-menu-wash-strong`                         |
| Button / secondary                                | `control-button-secondary` and `--sp-button-secondary-*`, both in `app/styles/controls.css`                                                                                |
| Every text field / `field`                        | `field` in `app/styles/controls.css`: the process search's face and states, shared by every field; `.menu-search-field` adds the sidebar's glyph and its empty, idle ghost |
| Button / ring / `slant-ring`                      | `components/ui/notch.css`: paints the ring using stops inherited from the Button                                                                                           |
| ProcessHeader / count / `header-button-count`     | `components/app-shell/process/process-header.css`: geometry, and the `bg-header-button-count` colour beside it                                                             |
| RunRow / tally-segment / `sheet-seg`              | `components/app-shell/runs/runs-list.css`: segment treatment, with existing state attributes selecting colours                                                             |

Functional attributes such as `data-slant`, `data-size`, `data-tone` on the
menu badge, and React Aria's state attributes, remain in production. Keep class
strings literal so Tailwind can discover them.

### What earns a place in a component's stylesheet

Only these. If a rule is not one of them, it belongs in markup. The same tests apply to `app/styles/`; the only difference is how many components read the rule.

- **Token derivations a utility cannot compute.** The severity scale reads `--severity` from the element's own `data-severity`, so no build-time utility can resolve it. It binds the selected tone’s numbered steps, and an `@theme inline` block publishes colour roles so markup can still say `bg-severity-fill`.
- **Pseudo-elements**, which have no element to hang a class on: `::backdrop`, the disclosure `+`/`−` marker, the thread connector, the drawer scrim, the effects rail's line, the sidebar's edge gradients (`.process-menu-fade`), the fades at the two ends of its list (`.process-list-fade`), and the development alignment guides (`.rail-axis`, `.rail-mark`).
- **Keyframe animations** and their reduced-motion answers.
- **Shadow compositions a state extends rather than restates** — the system disc holds its outer ring in `--disc-ring` so the freshness states can extend it without repeating the sheen.
- **Multi-speed transitions** — the reorder row travels at `--duration-row` and tints at `--duration-state`.
- **A set of states on one selector**, where pulling one arm into markup scatters the rest. `.process-menu-row` is base, `[data-editing]`, `[data-current]`, `[data-dragging]`, and hover/focus-within; a lone `hover:` utility on the element reads as the sixth state but is filed somewhere else, and it applies to the arms the CSS deliberately excludes. Add the state to the rule, not to the class list.
- **A value two elements must share.** The tooltip's face, edge and highlight are read by both the box and the arrow SVG hanging off it, so they are declared once as `--tooltip-*` rather than repeated in two places that can drift.
- **Custom properties as the payload.** `.process-menu-row[data-current]` overrides five `--control-*` stops to retune `control-face`; as utilities that is five `[--control-face-top:…]` brackets. The same row publishes `--menu-badge-face`, `--menu-badge-ring` and `--menu-badge-highlight` for its status badge, whose `surface-menu-badge` utility reads them, so the badge follows the row's states without a variant of its own.

Two more tests, neither of which is about the rule itself. An element that already carries a JS-driven inline `style` gains nothing from co-location, because its most important values are not in the class list either. And a utility that lands on an element whose other states live in its stylesheet will be read as belonging to neither place — put it where its siblings are.

## Type scale

Constructed, not picked. Three properties, all of which Tailwind's own scale has:

1. **Sizes in `rem`**, so type answers to the reader's browser font-size setting. `px` silently ignores it.
2. **Line-height as a unitless ratio** whose numerator is the baseline value: `calc(1.125 / 0.8125)` reads as "18px on 13px".
3. **Letter-spacing on the role**, so no component sets tracking.

The one deliberate departure from Tailwind: a **2px baseline** rather than 4px. At 13px a 4px grid offers only 16px (cramped) or 20px (loose), and this interface wants 18px.

| Role      | Size | Line | Tracking | Use                                      |
| --------- | ---- | ---- | -------- | ---------------------------------------- |
| `micro`   | 11   | 14   | +0.01em  | badges, counts, captions                 |
| `meta`    | 12   | 16   | 0        | secondary and supporting lines           |
| `dense`   | 13   | 18   | 0        | the interface default for lists and rows |
| `body`    | 14   | 20   | 0        | prose and primary copy                   |
| `title`   | 17   | 22   | −0.01em  | section and panel titles                 |
| `counter` | 20   | 24   | −0.02em  | figures read at a glance                 |
| `display` | 22   | 26   | −0.02em  | the one editorial line on a screen       |

Roles are addressed by name and never by family or size, so the final typeface selection needs no component redesign. `readout` is the same `micro` metric in the utility family, tracked and uppercased, for legends, sources, modes and states.

Two lockups sit outside the scale: `wordmark` and `lockup`. A mark is set optically and keeps its own family, so it keeps its own size and does not follow `data-typescale`.

An alternate `sharp` scale exists for comparison — same lower half, larger and tighter above `body`. Switch it live in the development picker or with `?scale=sharp`.

## Radius

Named for what they enclose. Pulled in from Tailwind's 4/8/12/16 so corners read crisper.

| Token     | Value | Encloses                                        |
| --------- | ----- | ----------------------------------------------- |
| `region`  | 2px   | hairline: bar segments, chips                   |
| `section` | 4px   | small chrome: badges, grips                     |
| `control` | 6px   | anything pressable, 28px buttons                |
| `icon`    | 8px   | icon squares, their tiles, 32px buttons         |
| `shell`   | 10px  | panes, cards, dialogs, the drawer, 36px buttons |

A drawer's panel rounds with `rounded-drawer`, which reads `--drawer-corner`
(`app/styles/geometry.css`): the notch's corner, and below the narrow
breakpoint `--notch-corner-narrow`, the radius the header's notch buttons take
there. An open drawer lies over a notch button in the pane's corner, so the two
radii are one token; a larger drawer corner would show the button's corner
beneath it. The menu drawer, the assistant drawer and the process drawers all
draw the same `PANEL` (`components/app-shell/drawer-aside.tsx`).

## Colour

There is one colour system. Neutrals come from a generated ramp; every hue comes from Radix. Tailwind's palette is removed -- `@theme inline` opens with `--color-*: initial` -- so `bg-zinc-200` does not compile and colour completion offers only the app's roles. `@theme inline` emits no variables, so a stylesheet always reads an `--sp-*` role, never a `--color-*` name; `white` and `black` are written as keywords.

`light-dark()` lives in the roles, never in the ramp: a step is a colour, and which step each theme reads is stated beside the role. `data-theme` is only ever set on `<html>`, so every role block targets `:root` alone.

How a colour is _tested_ (distance from its surface, visibility, tone match, colour-vision and forced-colours checks, and the calibration page) is in [COLOUR-TESTING.md](COLOUR-TESTING.md).

### The neutral ramp

One restrained, slightly warm, Zinc-adjacent family on a **single ramp**: 41 fixed steps from 0 through 1000 in increments of 25, 0 always the lightest, read by both themes. Source anchors, the semantic inventory and the contrast contracts live in `scripts/colours/colour-theme/config.ts`. Color.js maps the sampled OKLCH colours to sRGB, and `pnpm colors:custom` writes `app/styles/generated/ramp.css` plus `docs/generated/colour-theme-report.json`. The steps are written as values -- `--sp-neutral-575: rgb(…)` -- not as aliases of a per-family name, so DevTools shows a colour one read away from a role.

`pnpm check:colours` regenerates in memory and fails on stale output, invalid or duplicate steps, reversed lightness, a role whose CSS resolves to a different step than `config.ts` assigns, or a failed required contrast contract. The role validator follows the `@import` list in `app/styles/index.css`, so a component stylesheet is validated the moment it is imported, and takes the last declaration of each role as the cascade does, skipping `@media` and `@supports`.

`pnpm dev` regenerates the colour styles on startup and whenever you save `scripts/colours/colour-theme/config.ts`. Webpack reloads the generated CSS. If generation fails, the browser keeps the last valid CSS and the terminal reports the error. In VS Code, start the **Dev server with colour diagnostics** task to see generation warnings in the Problems panel. Ramp errors for named offsets point to the role in the config.

A surface-relative offset is added to the surface's neutral step. For example, a surface at 950 and an offset of +100 land at 1050. The generator reports the affected theme and surface and suggests an offset of +50 for that surface. Offsets must land on one of the ramp’s 25-unit steps.

Lightness falls by a flat 0.02237 per step, so one index means the same everywhere and a structural edge can be stated as an offset rather than measured at every face. Chroma follows Tailwind zinc's own chroma-against-lightness curve: near-achromatic where surfaces sit, humped through the midtones where text and edges live, easing off again at the dark end.

**Five families share that one shape**, differing only in hue and a chroma multiplier, so adding one costs a pair of numbers rather than a ramp. Because contrast follows lightness, a family costs no contrast retuning.

| Family   | Hue | Chroma | Character                                                                 |
| -------- | --- | ------ | ------------------------------------------------------------------------- |
| Graphite | 286 | ×1     | Cool violet-grey on Tailwind zinc's hue. The default.                     |
| Steel    | 250 | ×2.4   | Blue and colder, earning distinctness with chroma as Tailwind slate does. |
| Clay     | 70  | ×1.5   | Warm amber-grey, near Tailwind stone.                                     |
| Moss     | 155 | ×1.5   | Green-grey, between Radix sage and olive.                                 |
| Ash      | —   | ×0     | No tint at all.                                                           |

Graphite binds on `:root`; the others on `:root[data-neutral='<family>']`, so the attribute is only needed to leave the default. Every family is generated and contract-checked independently.

Every fill and edge on a pane sits one step under where the ramp was first assigned (2026-09-24): the panes read a shade darker, and because the ramp's lightness falls by the same amount per step, every offset between a pane and what is painted on it is exactly what it was. The canvas kept its original step, and so did what lies directly on it -- the sidebar's washes, current row, badges and notice, and the canvas rule etch -- so the sidebar is unchanged and a pane now stands one step nearer the canvas. Ink did not move, except muted text, which went one step darker in light to hold its margin on the inset surface.

### Surface layers

Canvas, pane, floating and popover are **one stack computed from one number**. In `scripts/colours/colour-theme/config.ts`, each surface sits a whole number of layers from the canvas (canvas 0, pane 1, floating 2, popover 3; up is lighter in both themes) and names what it sits on. One layer is `LAYER_STEP` ramp steps, doubled in dark where the same distance reads as less. A **recess** is not a layer of its own: it sits `SURFACE_THEMES.recess` layers below whichever surface it is cut into (per theme; negative puts it above), so there is one per surface -- `--sp-canvas-recess`, `--sp-primary-recess`, `--sp-floating-recess`, each with a `-ring` and `-edge`.

Every surface, recesses included, has the same three parts (`SURFACE_THEMES`):

- **Ring**: a fixed number of steps past whichever of its face and its ground lies further in the ring's direction (darker in light, lighter in dark), so it stands off both sides. A ring measured from the face alone lands on the ground's colour in a recess, and reads as a fade.
- **Highlight**: one layer from the face -- lighter in light, darker in dark -- on every surface and recess. The formula refuses a setting that turns either direction round, and the hand-tuned faces (keycap, notice) derive theirs by the same rule (`highlightOf`); the tooltip's is derived from the popover face too (`TOOLTIP` in `config.ts`), three layers out in light.
- **Face**: the layer arithmetic above.

| Theme | Canvas | Pane | Floating | Popover | Recess in canvas / pane / floating | Ring past both sides | Highlight          |
| ----- | ------ | ---- | -------- | ------- | ---------------------------------- | -------------------- | ------------------ |
| Light | 75     | 50   | 25       | 0       | 100 / 75 / 50                      | +200                 | −1 layer (lighter) |
| Dark  | 900    | 850  | 800      | 750     | 950 / 900 / 850                    | −125                 | +1 layer (darker)  |

The popover is the layer above floating, for what opens from a control (`surface-popover`). In light its face is step 0, the end of the ramp, so it is `flush`: its highlight stops at the face, and a role asked for lighter than step 0 stops there too.

`pnpm colors:custom` writes the roles to `app/styles/generated/surfaces.css`, with the `ground-*` utilities; `ground-raised` and `ground-floating` re-point `--sp-surface-inset`, `--sp-recessed-ring` and `--sp-recessed-edge` for everything inside them. At the root those three are the canvas's recess. `surface-raised` and `surface-floating` apply their ground, so `surface-recessed` and every `bg-surface-inset` adjusts to the surface it sits in with no class of its own. **A face drawn as a separate layer** -- the shell's pane is an absolutely placed sibling of its content -- does not reach the content, so the content's wrapper takes the ground utility itself (`app-shell.tsx`). Two limits: a recess inside a recess takes its parent recess's steps, and a component's own face -- the keycap, the notice, a header button -- is not a ground, so what it holds follows the surface around it.

Change `LAYER_STEP` and every face, ring and highlight moves with it; a value that lands off the ramp or past either end is refused with the role it broke. Light has no headroom: the floating highlight is already at step 0, so a larger layer needs the canvas moved first. Equal steps are not equal contrast at the dark end, so the contracts, not the formula, keep each edge visible: every ring is checked against its face and its ground (`*-ring-on-face`, `*-ring-on-ground`), and every contract that involves a surface-following role is evaluated again inside each surface and recess (`… in primary`, `… in floating-recess`). `/workbench/colours` shows a recess in each surface.

#### Roles drawn on a surface

Every other neutral fill, edge and etch is also an offset in steps from a surface's face, so it moves with the stack. Equal steps are equal differences in OK lightness, which is what the ramp is spaced by, so an offset reads the same on every surface even where the contrast ratio differs. There are two kinds, both in `config.ts`:

- **`FOLLOWING_ROLES`** -- hover, selected, rules, the quiet control, fields, the menu chip -- appear on more than one surface. At the root they sit on the canvas; each `ground-*` utility re-declares them for its surface and, as `--sp-recess-*`, for the recess cut into it, and `ground-recessed` (applied by `surface-recessed`) hands those on inside the recess.
- **`ANCHORED_ROLES`** -- the sidebar's washes, keycap and notice, the header buttons, the runs list, the thread and analysis faces, the tooltip and card etches -- are used on one surface only and are declared once at the root, as that surface plus their offset.

`pnpm colors:custom` writes both into a block in the stylesheet that owns them, between `/* Generated by pnpm colors:custom … */` and `/* End of generated roles. */`, so a component's roles still sit beside its `.tsx`. Never edit inside the markers; change the offset in `config.ts`. Disabled controls use a flat face one step deeper than their ground, with a ring offset from the same ground. Ink and state colours stay fixed steps so text holds its contrast targets.

The tooltip is the one face drawn dark in both themes: a slate in both, derived from the popover face (`TOOLTIP` in `config.ts`): 650 in light, a fixed shift down the ramp from the white popover, and 700 in dark, one layer above the popover, with its edge a ring-distance past it (575) and its highlight darker. Everything inside it but the arrow takes `color-scheme: dark`, so a rich tooltip's status chips read their dark side with no roles of their own. The box keeps the page's scheme, which lets its edge, highlight and ink differ per theme. Muted text is the exception: `ground-tooltip` hands it `--sp-tooltip-muted` through the registered `--tooltip-muted`, which resolves on the box, because a light-dark() read inside the dark contents would always take dark's step. `/workbench/colours` compares face steps.

#### Bands

A **band** runs across a surface to head a group or mark a boundary -- the runs list's sticky head and version break, the Approval table's tab heads. It is not a layer: it sits one step off whatever surface it crosses (`SURFACE_THEMES.band`: darker in light, lighter in dark), so every surface has one (`--sp-canvas-band`, `--sp-primary-band`, ...), and each `ground-*` utility points `--sp-surface-band` at its own. A band paints `bg-surface-band` (or `background: var(--sp-surface-band)`) and **takes `ground-band`**, which hands everything on it the following roles its surface computed for its band, and the band's lift (`--sp-band-lift-*`) for tones. Contracts are read on the bands that are drawn (`DRAWN_BANDS` in `config.ts`: the pane's and a floating card's); add one there before drawing a band elsewhere. `e2e/design/colour-system.spec.ts` fails on a band without `ground-band`.

#### Pills follow their ground

A pill -- a step's fact or link, a cell address, a count, a verdict, a tally -- **keeps the same distance from whatever it sits on, face and ink**, so it is set once, on the component, relative to its ground, never anchored to the surface it was first drawn on and never given a role for one placement:

- **A neutral pill** takes surface-following roles for its face _and_ its ink (`FOLLOWING_ROLES`, in the stylesheet that owns it), each the offset it first had from its home surface, so it is unchanged there and moves with any other ground. Calibrated inks listed in `SATURATING_INKS` stop at the ramp’s end on a ground too light to go further.
- **A tone pill** reads its Radix rungs moved by the ground: `oklab(from <rung> calc(l + var(--sp-ground-lift-<theme>) - var(--sp-layer-lift-<theme>)) a b)`, the rung as tuned on the pane shifted by how far its ground sits from the pane, ink as well as face (`--color-severity-pill*` in `severity.css`; a pill with its own rungs sets the lift on itself, as `.thread-step-flag` and `.rulebook-timeline-count` do). Never on `:root`: an alias there freezes at the canvas's lift.
- **A region that paints its own face declares its ground** (`ground-raised`, `ground-floating`, `ground-band`), so a pill inside it needs nothing of its own.

`pnpm check:colours` refuses a pill (a class that applies `pill-shape`, or one written beside it in markup) painted with a fixed text role or an anchored role.

#### Parts that are not neutral steps

A hue cannot be an offset in neutral steps, so a part drawn in a tone (the filter strip's pill and count chips) is a Radix rung, calibrated once on the canvas and then lifted by the surface it sits on. `pnpm colors:custom` writes two numbers with every `ground-*` utility, `--sp-ground-lift-light` and `--sp-ground-lift-dark`: the OKLab lightness of that surface's face less the canvas's (0.0224 and 0.0448 a layer up in light and dark; zero at the root), and `--sp-layer-lift-*`, one layer of it. A stylesheet reads the rung inside each theme's branch as `oklab(from <rung> calc(l + var(--sp-ground-lift-…)) a b)`, so the part keeps its distance from the face and its hue and chroma. Where a tone cannot be named (the neutral "All" pill, Deferred), a neutral step of the same lightness stands in, so the strip's parts match across buckets. See `components/ui/filter-tabs.css`.

Two rules keep the following roles honest, and both are checked:

- **A region painted with a pane or floating face carries that ground.** The shell's pane content takes `ground-raised`, and so do the workspace columns, header, batch strip and effects rail, which paint `bg-surface-primary` directly. The drawer's panels -- the review's queue and item among them -- are `surface-floating`, which brings `ground-floating` with it. Without it their content takes the canvas's values. `e2e/design/colour-system.spec.ts` fails on a painted region with content and no matching ground.
- **Nothing on `:root` reads a following role.** A custom property resolves where it is declared, so a `:root` alias freezes at the canvas value everywhere. Read the role where it is used (an `@theme inline` entry resolves on the element), or give it an offset of its own. `pnpm check:colours` fails on one.

A divider inside a surface is drawn in that surface's own edge colours: the line in its ring and the lit line beside it in its highlight, so it reads as the surface's edge carried across it. **A header's divider is lit below its rule and a footer's above it** -- always on the body's side, as if the body were the lit region between them. `rule-below` and `rule-above` (`app/styles/controls.css`) draw exactly that -- a 1px rule and one row of highlight, the rule ending at the surface's solid ring, which it joins, and the highlight at its soft row, never across either (docs/interface/LINE-TESTING.md → "Every line meets the edge it reaches") -- in `--sp-ground-ring` and `--sp-ground-edge`, which each `ground-*` utility points at its own surface's ring and highlight (generated from `GROUND_EDGE_ROLES` in `scripts/colours/colour-theme/config.ts`), so one class is right on the pane, a floating card, a drawer or a popover. Every header and footer that spans a surface takes one of them: the drawer's header and footer, the drawer panel's header, the Rules step's cards. The process header and the sheet's section heads keep the same shape by their own means (the header's lit line lies on the sheet frame, so a head's band can cover it). A table's header row or a bordered box without a highlight is not a surface edge and keeps its plain rule. Inside the pane (the header's rule, the runs column's edge, the sheet's rows) that is `--sp-raised-ring` and `--sp-raised-edge`; inside a floating card, `--sp-floating-ring` and `--sp-floating-edge`; inside a recess, `--sp-recessed-ring`. `--sp-divider-etch` is only for rules on the canvas. A lit row's fill covers the divider's lines and runs over the surface's highlight and soft row to its ring's solid row (`--row-band-start`/`--row-band-end`); above the first row, the head's rule gives up its soft row to the same fill, so a lit row meets the solid row of every line round it (see Faces and edges).

A handful of cross-theme warnings are expected and left standing. Light's canvas-to-floating span is two steps where dark's is four, and light text near the white end reaches ratios dark cannot. They are warnings precisely so visual margin does not become an undocumented compliance rule.

### Radix for every hue

`pnpm colors:radix` writes `app/styles/generated/radix.css` from the installed `@radix-ui/colors`: every step of every scale some stylesheet reads, light as `--radix-<scale>-<step>` and dark as `--radix-<scale>-dark-<step>`, in P3. The list of scales is found by scanning the stylesheets, so reading a new scale means rerunning the script, and `pnpm check:tokens` fails until you do. They are plain `:root` properties rather than theme variables, so no `bg-radix-*` utility exists: markup reaches a hue through a role.

### Accent and Save order

The primary action (cyan) and the Save-order toggle (teal) are **one Radix step per stop**, each the step nearest the Tailwind colour it replaced. Radix keeps its vivid mid-tones in the dark scale, which is where Tailwind's cyan and teal sit, so the light theme reads dark-scale steps too; that is deliberate, not a slip. Candidates were compared side by side on `/workbench/colours`.

**A control's colours are its own.** One control does not read another's stops, even where their values match today, so tuning one moves no other: the switch has `--sp-switch-*`, the shared icon-button face `--sp-icon-button-*`, and the tab strip `--sp-filter-track-edge*` beside the field's edges. Names say whose they are: `--sp-button-primary-*` and `control-button-primary`, `--sp-button-secondary-*` and `control-button-secondary`. `control-off` belongs to no one control: it is what any unavailable control shows, applied whole. The primary button is built as the secondary is: no highlight, and a ring that stays outside the face at rest and on hover, darker in light and lit in dark (`--sp-button-primary-*`, with `-hover` for its hover stops). The switch's own on state keeps the glowing top and a highlight. Its keyboard focus is its own four neutral stops (`--sp-switch-face-top-focus`, `--sp-switch-face-bottom-focus`, `--sp-switch-ring-top-focus`, `--sp-switch-ring-bottom-focus`), and `--sp-commit-hover` stays **flat**: one colour on both face stops, both ring stops and the highlight. Save order is not a lit face at all: it is the quiet wash button with a flat `--sp-commit-face` background while pressed, one step off (`--sp-commit-hover`) under the pointer in the direction the search toggle's wash moves -- darker in light, lighter in dark -- so a single background carries every state as it does on the search toggle beside it. Arrange mode carries the same teal into the reorder handles (`--sp-commit-ink`, deepening to `--sp-commit-ink-strong` under the pointer and while dragging) and the dragged row's edge and drop slot (`--sp-commit-drag-edge`). Keyboard focus takes the same colour. White labels on the primary button reach about 3:1 at its top stop and 3.4:1 at the bottom in light.

#### Ink that a surface cannot carry

`--sp-text-muted` reads below AA on `--sp-surface-selected` in light. That is safe only because every consumer of that fill swaps its ink to primary in the same rule. A Playwright test asserts that no element painting the selected fill has muted-coloured text anywhere inside it.

Quieten text and icons with a role, never with `opacity`. The contrast contracts measure a role's colour, not what an opacity leaves of it, so faded ink escapes them; `text-muted` is already the quietest text that clears AA. Opacity is reserved for visibility and motion, not resting ink.

Prefer a step that works on every ground it actually paints on over ink that adapts to its surface. Contextual ink is possible -- custom properties inherit, and `surface-menu-badge` already reads stops its row publishes -- but it makes "muted" stop being a colour, it cannot be reasoned about locally, and it does not survive a portal. Keep it for declared, contract-checked exceptions.

### Finding where a style is written

- **Style inspector** (development only): **hold ⌥ Option** (Alt) and point at an element; ⌥-click pins it, so the panel stays once the key is up. **Ctrl+Shift+\`**, or Debug → Inspect styles in the design pane, keeps it on without holding anything. The page never sees the pinning click. ⌥ joined by another key ends the peek, ⌥ does nothing while a text field has focus, and ⌥-click on the sidebar handle still resets its width. It lists every one of the app's own utilities, `@theme` entries and matching rules on that element, each linked to its file and line, with its declarations -- including those it pulls in with `@apply` and those under a state or media query, dimmed when they are not applying. Every `var()` in a declaration unfolds into the chain that paints it: the class that sets that property on this element or on the nearest ancestor that does (named, since custom properties inherit; a `@property` with `inherits: false`, like the control stops, stops at the element), then the role on `:root` or the preference selector that reaches `<html>`, down to the ramp or Radix step, each with its colour here. Only the `light-dark()` branch the element paints is followed. An `@apply` of a Tailwind theme utility counts as the declaration it writes (`@apply shadow-control-highlight` is `box-shadow`), and an `@theme inline` value is read on the element that uses it, since Tailwind copies it there. The filter field at the top keeps only the declarations whose property, value or chain names what you type -- `shadow`, `--control-highlight` -- and stays set while you move between elements; Escape clears it. Each match is marked in the lines it keeps. A declaration that applies but loses the cascade -- to `!important`, a later layer, a more specific selector or a later rule -- is struck through, and the one that wins shows what it computes to when that says more than what is written (`calc(spacing * 2) = 8px`, `0.25rem 0.375rem = 2px 6px`); only the same property is compared, so a shorthand a longhand overrides (`padding` under `padding-inline`) is not. Colour carries one meaning each: amber is where a value comes from, violet a condition it holds under (`@layer`, `@media`, a state or variant), cyan a custom property; a neutral chip names an origin (Tailwind, a package, an `@apply`). A **box** row gives the element's size, padding, border and margin in pixels. The panel draws with Tweakpane's theme variables, like the design pane. A custom property a class sets says which declaration reads it, and each paint swatch names the class it comes from. Rules are found by the element's classes and by structure -- `.pill > *`, `svg`, `[data-severity]` -- so a rule that styles the element without naming it is listed too, and one on its `::before` or `::after` says so. Tailwind's generated utilities (`px-2`) show the declarations they compile to, read from the page; rules a package injects (React Aria, torph) are listed under **From packages**; the style attribute under **Inline style**; Tailwind's reset (preflight) is folded. **Inherited** names, for each inherited property the element does not set -- font, line height, colour, white-space -- the ancestor and rule it comes from. Rules for the element's classes that are not matching now (a state, an ancestor) are folded below. Under the header it names the component whose JSX wrote the element, linked to that line, then each component out from it, linked to where it renders the next one in -- read from React's own debug fields and mapped to source by the dev server (`components/dev/component-source.ts`), so it needs no build step. A package component that wrote the tag (a React Aria part) is named after **via**. A utility row and each unresolved class also say **written in** the line that spells the class _for this element_ (`lib/dev/class-origins.ts`, behind `app/api/dev/class-origins`): the `className` at the JSX line the component chain names is read as source, so a constant (`DATA_TABLE_NAME`), a map entry (`FACE`), a helper the app wrote, `cx()`, `&&` and ternaries are followed to the literal, and a `className` taken from props continues at the next owner's JSX (**used at**). The element's own classes are the filter. A class the source does not spell out -- a package's own, or one computed at runtime -- gets no line rather than a guess; a map or helper that could return several entries lists whichever of them the element carries. **Parent** steps out. Links open VS Code; set `localStorage['safepoint.dev.editor'] = 'cursor'` for Cursor. The index is read from the stylesheets each time it opens (`app/api/dev/stylesheets`), so it is never stale.
- **`pnpm trace:token <role>`** prints the same chain in the terminal, per theme and neutral family, and reads the stylesheets through the same reader (`lib/dev/stylesheets.ts`).
- **`/workbench/controls`** shows the real controls in every interaction state side by side: rest, hovered, keyboard focus, pressed and disabled. `Pin` sets the attribute React Aria would, so the face paints exactly as it does under the pointer, and the visual baseline records the page. A control styled with a CSS pseudo-class (`hover:`) rather than React Aria's attributes cannot be pinned and shows at rest.
- **Edit in DevTools, save to disk.** Next.js serves Chrome's automatic workspace file (`/.well-known/appspecific/com.chrome.devtools.json`) in development, so Sources → Workspace offers to connect the repository in one click (Chrome 135+). A Styles-pane edit then saves to the component's own `.css`, the file its source map names.

### Tuning a theme

`pnpm dev` runs **webpack**, not Turbopack, for two things only webpack gives you, and both matter when you are moving between the editor and DevTools. Measured on Next 16.3; revisit when Turbopack catches up:

- **CSS source maps per stylesheet.** `next.config.ts` registers `SourceMapDevToolPlugin` inside its `webpack()` block and hands DevTools a `file://` identity, so every rule maps to the file it is written in. Under Turbopack Tailwind has already inlined the imports, and every rule maps to `app/styles/index.css`.
- **Readable custom properties.** Tailwind v4 hardcodes its Lightning CSS targets at Chrome 111 / Safari 16.4 / Firefox 128 and reads no `browserslist`, so `light-dark()` is polyfilled into a space toggle no configuration can turn off:

  ```
  --sp-canvas: var(--lightningcss-light, var(--sp-neutral-200))
               var(--lightningcss-dark, var(--sp-neutral-900));
  ```

  `tools/postcss-light-dark` folds that back into `light-dark(…)` so the Styles pane reads character-for-character like the source. It is a postcss plugin, and under Turbopack postcss runs _before_ Lightning CSS, so there is nothing to fold yet — hence webpack. It is gated on `NODE_ENV`, so production keeps the polyfill and the browser support that comes with it.

Ink steps are **toward presence**, never "darker": the dark half of a pair moves lighter as the light half moves darker, so a role says the same thing on either canvas. `--sp-text-muted-strong`, `--sp-header-ink` and the sheet's three rungs all read this way, and a pair that moves only one half opens or closes the gap between two roles by half a step without saying so.

`--sp-text-muted` is as quiet as it can be while clearing the 4.75:1 target on `--sp-surface-inset` (contract `muted-on-inset-surface`); it moved one step darker when the panes did, the one ink that followed them. It is most of the small text in the app, so the quiet it is chosen for can be overdone, and a light surface darker than `--sp-surface-selected` puts it back under AA -- which is why that surface pairs with a primary ink.

### State colours

State colours have two layers in `app/styles/state.css`:

- **Numbered steps** hold Radix values: `--sp-state-verified-11` is Radix grass 11, with light and dark variants. Unavailable is the neutral ramp.
- **Bare names** are the text role: `--sp-state-verified` is step 11 in dark and, in light, two fifths of the way from 11 to 12. Radix tunes 11 against its own palest steps, and on the app's panes it read 4.0-4.5:1; the mix clears AA on every surface while keeping most of the hue. `text-severity-ink` is deepened the same way. Use the bare name (or a role built on it) for any state text; fills and tints read the numbered steps.

The six state scales (advisory, verified, caution, decision, blocked and unavailable) expose steps **1, 3, 4, 5, 6, 7, 9, 10, 11 and 12**. Destructive is an action text role and exposes only steps 11 and 12 and its bare alias. Steps 2 and 8 are not part of the app's token API. Every scale uses the same step number in each theme.

Severity buckets republish these steps as `--severity-<step>`, with `--severity` aliasing `--severity-11`. The `severity-ink` utility reads step 11. When adding a step, update the scale and the severity mappings together.

For example, a completed run's state label uses verified 11 through its bare alias, while the total segment uses verified 10 for its background and verified 1 for its number. These are different roles within the same palette.

### Faces and edges

- **`interact:` is one state for hovered, keyboard-focused and pressed.** Every React Aria control face answers all three alike, so write `interact:control-button-secondary-hover`, or `group-interact/<name>:` for a child, rather than three `data-[…]` variants. It is defined in `app/styles/controls.css` with `:is()`, so it carries the same weight as a `data-[…]` variant and is emitted after them. A control that must not answer a press -- a selectable row, say -- keeps its separate variants.
- **`control-face` is a face and a ring built from registered stops** (`--control-face-top`, `--control-face-bottom`, `--control-ring-top`, `--control-ring-bottom`, `--control-highlight`), so a colour utility restyles it and it animates its own stops. Every stop registers as `transparent`, the highlight included: a face paints only what it sets, so deleting a face's `--control-highlight` removes its sheen rather than leaving a default behind. Never put a `transition-*` utility beside it: the utility replaces its property list and the face snaps. Flat controls that answer with a wash take `control-wash` instead.
- **Structure reaches the ring; content stays inside the rim.** `control-face` draws the highlight as an inset shadow, beneath everything the face holds, and nothing is drawn over it on purpose -- a layer on top of the content was tried and dropped: every entrance animation made its box a stacking context, so what had to cross that layer slipped under it until the animation ended. Instead the layout decides. What is built to span the face is structure and paints over the highlight on every side it touches: dividers (`rule-below`/`rule-above` for headers and footers) run on to the ring, while full-width bands (section heads, group heads, the sheet's boundary band, a drawer header on the recess) stop at the ring's soft row (`sheet-band`, `--band-start`/`--band-end`), so the ring reads the same beside a band as anywhere else. Full-width rows while lit -- hovered, focused, current or open -- run on to the ring's solid row (`--row-band-start`/`--row-band-end`): a lit row's fill meets the hard edge with no soft row between, and in the translucent style the soft row lies over the fill. Everything else stays off the highlight: the pane steps its content in past it (`--spacing-pane-inset`), cards pad theirs, and a face that scrolls insets its scroller by the highlight's width (`--spacing-control-highlight`, or `-hairline` on a hairline face, as the process search's results do). In the pane, a column that meets a side runs back over the inset so its structure can reach the ring: `sheet-bleed`, `sheet-bleed-end` and `sheet-bleed-bottom` by margin, with `sheet-bleed-head`/`sheet-bleed-end-head` padding a column of prose back so only its head crosses, `clip-past-pane-highlight` on the frames that would clip them, and rows padding their own text back by `--sheet-bleed`/`--sheet-bleed-end`. A column whose scrolling content must stay off the highlight cannot bleed down to it, so its edge is drawn on its grid instead (`.sheet-column-edge`). The process header's notch draws the ring and canvas. The sheet draws the inner arc with the same highlight clip as the notch, aligned to the floor of the notch. A section head covers the highlight along the top and around the curve. A lit line sits over what scrolls beneath it and under structure, in one order: content, then `rule-below`/`rule-above` (`z-1`), then lit rows (`z-2`), then sticky heads and bands (`z-3`). The header's lit line lies beneath the sheet so a head can cover it, so the thread column, which has no head, has it redrawn over its top from the runs grid (`.process-runs::after`, placed in the thread's cell). Not sticky inside the scroller: there it re-snaps with the scroll offset at fractional zoom and the line jumps a device pixel as you scroll.
- **Main process dividers share a paint rule across edge presets.** The process header, sheet heads, and the Runs and Instructions splits use inset shadows at the preset's width. In forced colours they use a 1px system-colour border because the browser drops the shadows. During a tab swap the moving divider and cloned bands use the same treatment as the settled sheet.
- **A lit row takes the row wash and keeps its colours.** Every full-width row lit under the pointer or the keyboard takes `--sp-row-hover` (`bg-row-hover`), a surface-following role half the general hover's step in dark, because a lit row meets the ring and the general hover sat a step off the floating ring there. The wash says the row is lit; the row's coloured text -- a status, an effect, a severity -- keeps its colour, since a stronger ink is a greyer one. Neutral ink may step up a rung, as the run rows' dates do. Inset rounded washes (the Inputs and Instructions lists) are controls, not rows, and keep `--sp-surface-hover`.
- **The sheen has two widths.** `--spacing-control-highlight`, a whole pixel, for panes and cards. `control-hairline` asks for `--spacing-control-highlight-hairline` on anything icon- or button-sized, where a full pixel of white inside the ring reads as a second border.
- **A custom property set inline needs no cast.** `components/ui/css-variables.d.ts` lets React's `CSSProperties` take any `--*` key, so `style={{ '--row-index': index }}` type-checks as written; `as CSSProperties` would hide a misspelled standard property too.
- **A child can follow its parent's state through custom properties.** A row's status badge rests as a keycap and goes bare whenever its row is hovered, focused or current, so the row shows through it: `.process-menu-row` publishes the badge's stops per state and `surface-menu-badge` reads them. The priority between states is then the rule's reading order rather than Tailwind's emission order, and there is no variant per state on the child.
- **A fill laid on a face is a ramp step, not a `color-mix()`.** Give a chip or pill inside a control its own role over `--sp-neutral-*`, picked one step off the face where the fill sits — `--sp-header-button-count` sits a step off the header button's face in each theme. A mix resolves against whatever is under it, so its colour is nowhere on the ramp and cannot be matched or reused by name; a step can.
- **Every edge is a step too.** Sheens, etches and highlights are opaque ramp steps, one role per surface that paints one (`--sp-raised-edge`, `--sp-floating-edge`, `--sp-divider-etch` …), stated as offsets in `config.ts` and checked by `pnpm check:colours`. A highlight is one layer lighter than its face in light and one layer darker in dark -- the lightest faces sit at step 25 so that even they keep a visible edge at step 0. A Playwright test fails on any edge role with a partial alpha, and `pnpm check:tokens` fails on pure white or black anywhere at partial strength -- faded (`rgb(255 255 255 / 25%)`, `#ffffff40`) or mixed into a hue (`color-mix(… white …)`): a sheen on a coloured face is a step of that hue's Radix scale, like the menu tiles' step 2 or the accent's dark 6/7.
- **A lit line under a rule is a shadow, not a border.** `shadow-rule-etch` offsets `--sp-divider-etch` by the hairline width. A fractional border or outline snaps to whole device pixels, so a 0.75px border draws as 0.5px on a 2× screen and snaps or blurs on 1×. Never use fractional widths (`0.5px`, `0.75px`) on `border-width` or `outline-width`. If a hairline finer than 1px is needed, draw it with `box-shadow` (as in `control-hairline` and `shadow-rule-etch`) -- but only Chrome paints a shadow or gradient stop at the fractional width it asks for, by antialiasing the last device pixel. Safari rounds it to whole device pixels edge by edge: a 0.75px inset spread becomes two solid pixels, an outset one is one pixel on some sides and two on others, and a one-sided inset offset drops to one. So a fractional edge is never written as one shadow: write its solid and soft layers from the split tokens in `app/styles/geometry.css` -- `inset 0 0 0 var(--edge-ring-solid) <colour>, inset 0 0 0 var(--edge-ring-soft) color-mix(in srgb, <colour> var(--edge-ring-cover), transparent)` -- and a gradient stop or an element's height the same way. A width that is the element's own (ring plus sheen) is split in the rule, as `control-face` splits `--ring-sheen`. `--dp` is one device pixel. See [Checking line geometry](#checking-line-geometry).
- **Compound floating elements cannot carry an outer outline or cast shadow.** The tooltip's box and its SVG arrow are drawn as one continuous object reading `--tooltip-*`. An `outline` or drop shadow lands only on the container `div`, cutting across the arrow's seam and leaving the arrow detached. Tune separation on compound elements by stepping their shared edge token in `config.ts` (`--sp-tooltip-edge`), which both box and SVG paths inherit.

### Checking painted divider junctions

Trace the winning rules for the divider, ring and highlight in both edge presets. A real border reserves space for its paint. An inset shadow sits behind descendants and reserves no space. Reuse the structural inset rule and forced-colours border when matching sheet chrome. Let the drawer rule join the ring and start its highlight inside the ring. A table's ring and head rule are each one solid layer; the head rule takes the section rule width (`.data-table-head` below).

Run `pnpm exec playwright test e2e/shell/process-dividers.spec.ts` alongside the edge audit. The pixel tests launch Chromium with a forced 2× device scale as well as a 2× browser context. For a new junction, adapt a screenshot test to compare the painted stroke at both ends with its middle, and compare the ring beside the highlight with the ring away from it. Compare the stroke's pixel depth when its width matters. Bounding boxes and computed shadows help trace the cascade, but neither measures how fractional paint lands on device pixels.

### Checking line geometry

`pnpm check:lines` measures how each browser paints lines -- thickness in device pixels, evenness all round, where lines meet -- from screenshots in Chromium, WebKit and Safari itself. By default it reads `/workbench/edge-lab`, where every way a line is drawn sits at every width and sub-pixel offset and declares what it should measure; given `--route` it reads a real screen and marks up what differs. [LINE-TESTING.md](LINE-TESTING.md) explains how to run it, how to read it and what it has found.

What it found decides how a hairline finer than a device pixel is drawn: as whole-device-pixel layers, a solid part and one more pixel at the remaining fraction, which every browser paints as Chrome paints a fractional shadow. Safari still softens such a shadow slightly inside a `border-radius`, and 3× screens are not exact in WebKit. `pnpm lines:compare` enlarges one region -- a corner, a junction -- across browsers, against a workbench reference and under CSS variants, which is how to find why a line differs before editing anything.

Three more rules came out of it, each from a defect it measured ([LINE-TESTING.md → Causes found](LINE-TESTING.md#causes-found-and-the-rule-each-gives)):

- **Never clip a ring on its own curve.** A clip and a ring on the same radius antialias the ring's outermost pixel twice, so the corner reads thin. Where the face is a layer of its own, round the clip tighter (the shell pane, `resizable-shell.css`); otherwise clip in an inner element.
- **Put a box whose outline matters on the device grid.** An edge between device pixels is rounded differently by each engine and carries its shapes with it. Use tokens that land on whole pixels; a box sized by its content draws its shapes from an origin counted from an edge that is on the grid (the notch's `--n-x`), never from a script that moves it after the first paint.
- **Safari has no `overflow-clip-margin`.** Where a clip must reach past an element's box, add a `@supports not (overflow-clip-margin: 1px)` branch that clips the paint with `clip-path: inset(-1px round …)` and the element's radii grown by that pixel (`clip-past-pane-highlight`).

### Header-control hierarchy

A control group is structural unless it has an intentional shared face. Moving
existing buttons into a group must not silently replace their individual
gradients with the wrapper's background: retain the established resting face on
each item, and give a new group no paint by default.

Treat resting, hover, keyboard focus, pressed, and selected as a complete set
when adding a face or ink role. A selected item may deliberately hold its face
under the pointer, but that is a design decision to encode consistently, not a
missing hover variant. The tab menu's labels and faces therefore name their
resting, interactive, and selected roles separately.

An icon beside a visible label is supporting information. Give it one quieter
ink step at rest, then advance it with the parent through hover, focus, press,
and selected states while keeping it below the label. An icon that is the
control's only visible content inherits the text ink instead. This includes a
responsive control whose label is hidden at that breakpoint: do not leave its
sole visible affordance muted.

### Decorative hue: the workspace menu tiles

The tiles beside the workspace menu's items are the one place colour is decorative rather than semantic. The techniques below are what made them even, and they apply to any per-element hue.

**Resolve `light-dark()` where the colour paints.** A token on `:root` substitutes its `var()`s there, so a hue chosen by a class on one element cannot be resolved on `:root`. Each `menu-tile-<hue>` utility sets five roles, each a light and a dark value — `--tile-face-*`, `--tile-ring-top-*`, `--tile-ring-bottom-*`, `--tile-glyph-*` and `--tile-glyph-hover-*` — and `surface-menu-tile` chooses between each pair with `light-dark()` on the tile itself. The glyph takes the hue through `color`, which `control-face` already transitions.

**Keep the hue behind one set of roles.** Every `menu-tile-<hue>` utility fills the same ten roles from one Radix scale, so a hue changes values and nothing about how a tile is built.

**Radix is generated, not imported** -- see Radix for every hue above.

**Tailwind reads comments too.** It scans source as plain text, so a real utility or theme variable name written in prose is emitted as though a style read it. Write placeholders such as `--color-<role>` in any prose that sits in source.

**Equal lightness is not equal brightness.** OKLCH lightness is perceptual, but saturated colours look brighter than their lightness says, and by a different amount per hue: most in reds, magentas and blues, least in yellows (the Helmholtz–Kohlrausch effect). No colour space or palette in use corrects for it, which is why both Tailwind's and Radix's scales look uneven across hues. Judge evenness in context and by eye. A greyscale filter measures luminance, which is exactly what this effect makes misleading.

**Relative colours lift in OKLab, never in OKLCH.** Write `oklab(from <colour> calc(l + <lift>) a b)` where `oklch(from <colour> calc(l + <lift>) c h)` would do: the lightness is the same `l`, and `a` and `b` carry the tint with no hue to lose. Chromium 159 treats the hue of any colour under about 0.02 chroma as missing in relative colour syntax and paints it at 0°, so a near-grey or a pale tint lifted in OKLCH comes out faintly pink there, while today's browsers paint both forms the same. A chroma cap is written the same way, scaling `a` and `b` (below). The visual baseline (`pnpm check:visual`) holds in both browser versions.

**Cap saturation; keep lightness and hue.** Every tile colour passes through the OKLab form of `min(c, <ceiling>)`, `oklab(from <colour> l calc(a * min(1, <ceiling> / max(hypot(a, b), 1e-6))) calc(b * …))`, which scales a colour's chroma down to the ceiling and leaves its lightness and hue as they are. A hue already below its ceiling comes through untouched, and only the loud ones are pulled back. The ceilings are tokens in `geometry.css`, one per part per theme — `--tile-chroma-face-*`, `--tile-chroma-ring-*` and `--tile-chroma-glyph-*`, since a face, a ring and a glyph sit far apart in chroma — and `--tile-chroma-scale` multiplies all of them, so the design pane tunes the set with one slider without changing their proportions. The engaged glyph shares the glyph's ceiling.

**Read a Radix step's role before spending it on colour.** Steps 9 and 10 are solids, 11 is low-contrast text, and 12 is high-contrast text and close to neutral: in light it is darker and duller than step 11, so an engaged glyph mapped to it lost its colour under the pointer. An engaged step should be no darker or duller than the resting one in either theme.

**Keep decorative hues clear of the state hues** — blocked red, caution amber, decision iris, verified grass and advisory blue (the default Radix state palette) — so a tile never reads as a verdict. The processes entry is yellow by choice, the one tile meant to stand out; orange left the set rather than crowd it. Compare decorative greens against verified in the selected state palette; different palette names alone do not guarantee visual separation.

To add a hue, add a `menu-tile-<hue>` block in `sidebar/workspace-menu.css` that fills every role, rerun `pnpm colors:radix` if the scale is new, and name the class whole in markup so the scanner sees it.

## Motion

How to build motion so it stays coherent as it grows. What motion should do is in [`EXPERIENCE-SPEC.md`](../archive/EXPERIENCE-SPEC.md) → Motion; the run thread (`components/app-shell/thread/`) is the worked example of both.

**Content entrances wait for the screen to settle.** A screen, section or panel
finishes its own fade or travel before anything inside starts its entrance.
Use `SettledLayer` to report the surrounding transition's completion and
`useScreenSettled` to release child motion; nested layers must all settle.
CSS entrances pause their animations, including stagger delays, while held
(`data-entrance-held` in the process sheet). Motion entrances hold their hidden
state. Start any shared entrance clock only after settlement, so list rows,
detail columns, empty states and loading marks obey the same sequence. Keep
reduced motion immediate. Interaction feedback and ongoing activity retain
their own timing.

**Animate with `m`, imported as a namespace from `motion/react-m`.** The shell
and workbench layouts load the animation features once
(`MotionFeatures`, `components/ui/motion-features.tsx`); `motion.*`, or `m` taken
from `motion/react`, carries motion's layout, drag and pan code (about 50 KB) to
every route, because `motion/react` reads both components off one module and
Turbopack keeps both. Layout animation wraps itself in `<LazyMotion features={domMax}>`, and only in
a module that already loads on demand, as the proposal table does, so those
features load with it and are there before its first press (loaded
asynchronously, they arrive as a re-render that a press can land in); the workbench,
whose index animates nothing, loads its features after hydration instead
(`DeferredMotionFeatures`, `components/ui/deferred-motion-features.tsx`). ESLint refuses
the other imports outside the fenced prototypes.

**Read reduced motion with `useReducedMotion` from
`components/ui/reduced-motion.ts`, never from `motion/react`.** Motion's hook
keeps the value it read at mount, so a component mounted under one setting
ignored a change of it: a write section mounted while reduced motion was on
swapped its content without the fade-out, hidden resize and fade-in once motion
was back. The project's hook follows `prefers-reduced-motion` as it changes,
through `useSyncExternalStore`: the server cannot know the setting, so a
server-rendered component hydrates as if motion were allowed and re-renders at
once with the real value. Reading the media query in the first render instead
broke hydration under reduced motion -- the workspace intro's server markup was
hidden and offset, the client's shown in place.
Outside React, use
`prefersReducedMotion()` from `lib/ui/motion.ts`, which reads it at call time.

**Safari before 26 does not transition registered properties.** While a
registered custom property (`@property`, such as `--control-face-top`) is
transitioning, Safari 18 resolves `rem` on that element as if it were `em`.
`font-size: 0.8125rem` reads the parent's font size and every other `rem`
length reads the element's own, so a control shrinks to about 0.7× for the
length of its fade, on hover or on every tap. Measured on iOS 18.7; iOS 26.3
and current WebKit are correct, and setting the root font size does not help.
So every transition list that names a registered property restates itself
without them under `@supports not (anchor-name: --a)` (anchor positioning
shipped in Safari 26): there a face or fill changes instantly, while standard
properties -- slides, fades, widths -- still transition. A new list that names
one needs the same fallback. Do not drop every transition instead: drawers
would vanish mid-fade and code waiting on `transitionend` would never hear it.

**Content that comes and goes in place opens height first.** A status line,
an alert, a box of controls or a loader that appears inside a step uses
`Reveal` (`components/ui/reveal.tsx`): its space eases open on the fold curve,
then the content fades in; leaving, it fades, then the space closes, so
nothing below jumps. Its gap above is its own padding, so a closed one takes
no room; inside a container with a gap, cancel the gap with a negative
margin on the `Reveal` (as `-mt-4` with `pt-4`). Content that stays and
changes height uses `SmoothHeight`; a panel arriving after a load uses
`Arrival` (`working-mark.tsx`).

A status line that is shown only while something is under way (drafting,
proposing, reading) is `StatusLine` (`components/ui/status-line.tsx`). Its
live region stays mounted and `sr-only`, so every change is still announced,
and a visible copy, hidden from assistive technology, opens and closes with
`Reveal`. Switching one paragraph between `sr-only` and visible moved
everything below it by a line in one frame.

A control or note that leaves a row of controls, where nothing below it moves,
fades in place with `FadeInPlace` (`components/ui/fade-in-place.tsx`): Deny and
Write beside an Accept that has just been pressed fade out while Accept morphs,
rather than vanishing under it. A mark or badge that a query or a stored preference adds after the first render -- a process's run badge in the sidebar, the schedule dot on a header button -- uses it too: the server cannot know either, so it draws them absent and the client adds them at hydration or when the query answers. `FadeInPlace` leaves what was there at the first render still, and fades what arrives later.

**Every height container follows one rule** (`lib/ui/height-ease.ts`, used by
`ThreadStep` for a step's body and by `SmoothHeight`, and so `HeightSwap`). A
change that something inside is already animating passes through; anything
else is eased. The container measures, on each resize, how far its moving
descendants moved since the last one -- an element under a `height` or
`grid-template-rows` transition (its start read on `transitionrun`), a nested
ease, a `Reveal` marked `data-height-motion` (motion drives its height from
JavaScript, which `getAnimations()` cannot see) -- and passes the change
through only when that movement accounts for all of it, within 3px. Excusing
the whole change whenever any transition ran inside let 1,253px of newly
mounted draft cards through in one frame while one card eased its rows; easing
what a child already eases, on the other hand, restarted the container's ease
every frame and it stuttered behind the cards.

While its own ease runs, a container shifts that ease by what the children
moved rather than restarting it, and a change nothing inside explains retargets
it from its current height at its current speed (the fold curve's first control
point raised to match), never from rest. An ease that starts from rest is
created paused at its first frame and plays two frames later: the commit that
causes a resize is often followed by a long main-thread task, and an ease
already playing loses its opening to it -- proposal rows landed 40px at a time
in development and 17px in production. Holding and resuming go through
`holdHeightEase` and `resumeHeightEase`, so a held swap is not released early
and the wait for paint is not skipped.

`Reveal` paces itself the same way: it measures its content when it mounts,
opens at `--fold-pace` per pixel between `--fold-min` and `--fold-max` (a fixed
220ms threw a 1,600px card list open at 150px a frame), and, unless it was
there from the first render, waits two frames at zero height before opening.
A step the run opens (`ThreadStep`, not a person's click) likewise sets
`data-open` two frames after its content renders; a person's click opens it at
once.

**Nothing eases out of sight.** `ThreadStep` and `SmoothHeight` take a change
in one step when their container is not visible (`checkVisibility` with
opacity and visibility), and a `Reveal` that mounts inside something invisible
opens at once; only its entrance is instant, so a later exit still eases. A
run page that loads hidden otherwise kept easing under opacity 0, so it either
faded in mid-ease or the next measurement started a 6,000px ease from the
height the hidden page had a frame before.

**Read a CSS time with its unit.** The production build's minifier rewrites
`350ms` as `.35s`, so `pacedDuration` reads every token through `cssTimeMs`.
Reading `parseFloat` made every paced ease in production last 0.35ms -- step
bodies, swaps and draft cards all jumped -- while development, unminified, was
fine. Check motion in a production build (`NEXT_DIST_DIR=… next build`) as well
as in `pnpm dev`.

**Write a fold's height token only when it toggles.** `--thread-fold-height`
and `--fold-height` set the fold's duration and are inherited, so writing one
restyles the whole subtree; written on every resize, they cost the Rules step
most of its frame while cards eased. They are set when the fold opens or
closes, from the content's height then.

**A followed thread glides to the newest step's title, not its end.**
`useFollowRun` (`follow-run.ts`) scrolls a growing thread until the current
step's title rests one `--thread-gap` (the step's `scroll-margin-top`) below
whatever covers the scroller's top: the sticky siblings before the thread, such
as the player bar, stuck by `top`, measured where they will stick (`top` plus
their height) rather than where they sit: a bar not yet stuck sits lower and
left the title one gap short. The jump anchor after the thread sticks by
`bottom` and covers nothing. Content that grows below a title resting there
stays where it is to be read; the page only scrolls further when it is too
short to bring the title up. A reader who has already scrolled past the title,
to the end, is followed to the end as before, so controls that open below them
(a write's confirmation) come into view. "Jump to" lands the title at the same
resting place; `scrollIntoView` left it under the player bar. A catch-up of
more than 8px scrolls smoothly and keeps following until `scrollend` (or 700ms,
for a browser without it), ignoring its own scroll events meanwhile; wheel,
touch or a key hands control back. An instant catch-up moved the whole thread
20–100px in a frame when the page grew around it.

**A thread that is not on screen does not follow.** The run view stages the
next run's page hidden, under its loader, while it reads; a thread there that
followed its own growth scrolled the shared scroller, so the loader (laid out
in that scroller) drifted, and "Jump to" was offered for a page nobody could
see, then withdrawn once the glide arrived after the reveal. So the run view
wraps each page in `ThreadOffscreen` (`follow-run.ts`) until it starts to
fade in, and `useFollowRun` counts the screen as unsettled meanwhile: no
follow, no offer. When it arrives, before paint and with the page still at
nearly no opacity, whether the reader is following is judged where the run
view placed them, and the offer from there, so the page fades in whole and in
place. Arriving does not scroll to the current step: a kept run whose current
step sat far down opened partway down the page, which read as a place
remembered from before. The content itself still lays out while hidden; only
following waits.

**A run opens at its top, or where it was left.** The run view keeps how far
each run was scrolled, by run id, in memory only, so moving between runs
returns to each one's place and a reload starts every run at its top. It
places the page when it shows another run, after the loader rather than under
it (under it the run's top is brought into view, so the loader is), and moves
whichever ancestor scrolls (the document, below the `shell` width). A place
is read from scrolling while the page is settled, never from the swap's own
movement. Below the `shell` width the run strip sits above the run in the
same scroll, so scrolling up to it to pick another run is not read as a
place, or every run would be left at its top.

**The run page arrives whole.** While the loader shows, the hidden page is
collapsed (as a staged page is), so the run view keeps the scroller's height
and the loader, centred in it, stays put; a page laid out under the loader
grew and shrank the view, and the loader moved by hundreds of pixels at narrow
widths. When a kept run being restored reports itself ready, `RunPage`
passes that on only once the page's content has kept one size for two frames
(`whenStill`, at most 400ms): content that arrives with the data, a rules step's applied rules or a
`Reveal`, finishes laying out while hidden, so the page fades in at its final
height and place instead of growing behind the fade. A new run is not held:
its steps arriving one by one is its entrance, and holding it kept the page
inert for 240ms after it was drawn, long enough for a click to be lost
(`e2e/engine/brunch-orders-propose.spec.ts`). A step that loads
something the page shows counts it in its readiness: `RulesStep` waits for the
applied rules as well as the rules.

Whether a reader is following is judged once, as the screen settles
(`useScreenSettled`) and again two frames later if that did not run: they are
if they are at the follow point or the current step is in view. Read a frame after mount instead, the run screen was
still entering, the step's box was not where it lands, and a fresh run never
followed. After that only the reader's own scroll decides. The scroll event of
an instant follow lands a frame later, after more growth, so judging it by its
distance to the target let a run stop following on its own: an event that lands
where the follow scrolled to is skipped. A flag set per follow went stale when
a follow produced no event, and then swallowed the reader's next scroll.

A test that waits for a height ease to finish waits while any animation is
unfinished, not only running: an ease queued behind paint reads as paused.

A request bubble measures its clamp again whenever its text box resizes, and
commits it before paint (`flushSync`): the first measurement can run before the
bubble has a box, and without it the instructions painted at full length for a
frame before folding to five lines.

A draft card that grows when a rule is written holds its new parts hidden
(`data-draft-held`, `eased-cards.ts`) until its rows' own `transitionend`,
and only then fades them in (`data-draft-fresh`). Holding clears a fade
already running, because a running animation outranks the held opacity.

**In-place replacements fade out, resize, then fade in.** Use `HeightSwap`
when one section replaces another inside a run step. It holds the old height
through the exit, measures the hidden replacement, and eases to its height
on the fold curve before starting the entrance. A directional swap can use
`SmoothHeight` with `useHeightSwap` to follow the same sequence.

**Entrances stagger only when a screen arrives.** A load or a navigation brings
fresh data, so its rows and empty state rise in after the screen settles; the
detail column beside them comes with the list, never after it. A tab chosen afterwards, or a list swapped in place, shows
what is already in memory: its layer fades out and in at the tab pace
(`TAB_PACE`, `components/ui/swap.tsx`) and nothing inside it moves. A part
reads `useScreenArriving()` once at mount; `ScreenArrival` turns it off the
frame after its screen settles (`components/ui/screen-settled.tsx`). Animate
opacity and transform only: a moving `left`, `width` or `height` lays the
page out every frame and stutters in Safari. A control's own size changing in
place (a pill's padding, a mark's width) may ease; nothing that arrives does.
Lists and cards rise in from below (`section-form-in`, `draft-arrive`, an empty
state's `EMPTY_STATE_ARRIVE`); what lands on the run thread drops in from above
(`thread-row-in`, `thread-fact-in`, `read-card-item-in`), down the line its
marks travel.

**A tab once shown is kept, hidden.** The process sheet keeps every visited
tab mounted in a hidden `Activity`, so coming back shows it rather than
building it again. Hidden is `display: none`, and a CSS animation restarts
when its element is shown again: an entrance on something that stays mounted
comes off once it has played (`data-entered` and the cleared swap class in
`drawer-aside.tsx`), and a thread already drawn reports itself ready at once
(`useRunReady`) rather than hiding its page again.

**Timings are tokens, named for what moves, on the component that owns the motion.** A sequence is written as tokens derived from one another -- a phase starts where the one before it ends -- so retiming one phase carries the rest. A number restated in a second place drifts; JavaScript that needs a timing reads it from the computed style or, better, does not need it (below). A stagger is computed in CSS too: the component hands over an element's place and the count (`--calc-index`, `--calc-count` in `calculate-step.css`), never a delay in milliseconds.

The shared scale is in `geometry.css`: `--duration-leave` (100ms, something dismissed or making way), `--duration-state` (150ms), `--duration-row` (180ms), `--duration-pane` (220ms) and `--duration-arrive` (550ms, an empty state arriving, with `--stagger-arrive` between its parts). Motion's props take seconds at render, before any style can be read, so `lib/ui/motion.ts` mirrors the scale: each `DURATION_*`, `STAGGER_*` and `EASE_*` export equals the token of the same name, which `motion.test.ts` checks for every export matching those prefixes. A timing used only by JavaScript-driven choreography (the workspace intro) is a named constant at the top of its module; one an imperative animation needs (the profile orb's spin) is a token on the component, read with `getComputedStyle` and `cssTimeMs` when it starts.

**Curves and weights are tokens as well.** Component CSS names a curve and never writes `cubic-bezier()`:

| Curve                   | For                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| `ease-out`              | anything at state pace or shorter: colour, faces, a mark or note fading or popping in place, a swap's leave |
| `ease-in`               | a floating surface dismissed: popover, tooltip, walkthrough, drawer                                         |
| `--ease-out-quad`       | content arriving over longer: screens, rows, items, a swap's fade-in                                        |
| `--ease-out-emphasized` | a pane, a width or a figure travelling, at any pace                                                         |
| `--ease-out-cubic`      | a thread row, fact or dot landing                                                                           |
| `--ease-in-out-quad`    | a mark travelling, a line filling, a name's finishing pass                                                  |
| `--ease-in-out-sine`    | the running mark's breathing turn                                                                           |
| `--ease-fold`           | a fold opening or shutting                                                                                  |

At 150ms two curves differ only as two neighbours that disagree, so state pace has one: `ease-out` (`'easeOut'` in motion, the same curve). Motion that picks its duration at run time takes its fade curve from `fadeEase(duration)` (`lib/ui/motion.ts`). Read a curve token with `var()`. CSS's own keywords (`ease`, `ease-out`, `linear` …) are names already and stay; never leave a transition to the default `ease`.

Floating surfaces enter at state pace on `ease-out` (a pane-sized drawer at `--duration-pane` on `--ease-out-emphasized`) and leave faster on `ease-in`: `--duration-leave` for a popover or the walkthrough, `--tooltip-out` for a tooltip, which is quicker both ways, and `--drawer-out` for the navigation drawer and the assistant's modal. Weights are Tailwind's (`--font-weight-medium`, `--font-weight-semibold` …) plus two of the project's own: `--font-weight-book` (450, a quieter row) and `--font-weight-label` (550, a step or row label).

`pnpm check:tokens` holds all three: it fails on a duration other than zero, a `cubic-bezier()` or a numeric `font-weight` anywhere in a rule. The number lives once, in a custom property's declaration. It reads TypeScript too (outside the fenced prototypes and tests): a number in a motion `duration`, `delay` or stagger, a CSS time in a string, an `ease` array, a `cubic-bezier()` written out, or a `duration-<n>`, `delay-<n>` or `ease-[…]` utility fails it, and so does anything at `--duration-state` or `--duration-leave` (or `DURATION_STATE`, `DURATION_LEAVE`) eased on another curve than `ease-out`, `ease-in`, `linear` or travel's `--ease-out-emphasized`.

**A swap in the side panel holds its head still.** When the drawer aside trades one detail for another (`components/ui/swap.css`), what heads it -- its header, or a band its body opens with (`.swap-band`) -- stays where it is and only its words fade; the content under it travels. The layer keeps the swap's timing without moving, so its own `animationend` still ends the swap. A new detail that heads itself with a band marks it `swap-band` rather than animating it.

**One set of fold timings.** A thread step's body, the shared `Fold` (`components/ui/fold.tsx`), `Reveal` and every eased height open at `--fold-pace` per pixel of content, between `--fold-min` and `--fold-max`, on `--ease-fold` (all in `geometry.css`); the content then fades in over `--fold-fade`, which is `--duration-state`. Anything that opens in place uses `Fold` rather than a fold of its own. One deliberate exception: a draft card growing as the model writes a rule (`[data-draft-easing]`, `rules-step.css`) eases at its own slower `--draft-ease-*` pace, part of the drafting beat with `--draft-fresh-time`, so a card being written reads as arriving rather than as a fold.

**Linked animations read one clock.** Elements that express one activity share their cycle and their start delay through custom properties, never through matching numbers. One element's keyframes own the moments that matter -- where a beat swells, where it peaks -- and the others key off those offsets, named after the keyframes they follow.

**An element's animation timing is fixed for its life.** Changing a running animation's delay, or rebuilding its animation list, rearms it and the loop jumps. Keep apart the state that sets timing (how an element arrived), set once at mount and kept, and the state that drives a one-off motion (that it is arriving), which may be cleared -- but only after the last motion it drives has ended.

**End states equal resting styles.** A one-off animation's last frame matches the element's styles without it, so the attribute that started it can be removed with no visible change. Delayed animations fill backwards, so an element waiting its turn holds its first frame rather than showing its final one.

**Animate a registered property for what CSS cannot interpolate.** A gradient's band colour, a mask's leading edge and a fill's extent are registered with `@property` and animated directly, rather than swapping one image for another. A change from one drawing to another is one drawing whose parameter moves: the dotted line is a solid fill growing over its dots.

**Measure, don't compute.** Distances and heights that depend on layout -- how far a mark travels, how tall a body is -- are measured from the live page and handed to CSS as custom properties. Durations follow from measurements at a pace, within the component's limits. Thread folds and open-body resizes take 200–350ms, so long content cannot hold up the sequence.

**Ease what the layout would otherwise jump.** Open space before content enters it (rows or margin, not a pop of height), fade content in only after its container has opened, and animate an open container's height when its content changes, starting from wherever a running ease has reached. Do not add content while its container is still opening.

**JavaScript observes motion; it never times it.** Sequencing waits on the motion's own `animationend` or `transitionend`, or on elements reporting that they are still changing, not on timers that mirror CSS durations. Each wait has an answer when there is no motion -- the reduced-motion rule in `base.css` removes every animation, so no end event fires -- and a failsafe. Content held back for a sequence is released from state updated after commit, once children have reported, not from state set during render.

**A part's entrance waits for its screen.** A fade that brings a whole screen, process or tab in reports its end through `SettledLayer` (`components/ui/screen-settled.tsx`), and anything with an entrance of its own holds it on `useScreenSettled` until every layer above has landed. The empty run page's rise and a panel's arrival after a load both do; neither starts under a fade that is still running. A reload has no transition: the browser holds the old page until the new one paints, so a fade there would read as a blink. The empty run page rises only if its screen was still coming in when it mounted, and on a load it is simply there.

**A control's busy mark finishes what it starts.** The source view's Read button is the worked example (`ReadRing` and `useReadRing` in `components/app-shell/sources/source-card.tsx`):

- Show it on the app's loader timing (`useLoader`): nothing for work under 300ms, held 500ms once shown, and "Still …" in its label after 10 seconds. Gate on the `shown` and `slow` phases; `waiting` comes first and means "not yet".
- Let it end as it began. The ring finishes at least one whole turn before it leaves, so a quick result does not flash, and its segments shrink back the way they grew. A mark that grows and shrinks while it turns does so from each part's middle (move the dash offset with the dash), or the turn and the shrink read as one part chasing its own end.
- Hold the result until the mark has gone. The new value morphs in and its success tone starts in the same moment the ring leaves; at once when no ring was shown.
- Replay a one-off highlight with the Web Animations API on the element that is already there (`element.animate`), not by remounting it with a key: a remount loses any morph running on the same element.
- The button stays in its normal face while busy, marked `aria-busy`/`aria-disabled` so a second press does nothing, and the state is said once in a polite status line rather than by the animation.

**Pitfalls, each found the hard way.**

- An `animation` shorthand that reads an undefined custom property is invalid and silently computes to `none`. Define timing tokens on an ancestor every participant inherits from -- a sibling cannot see a property set on its neighbour.
- `transform-origin` on an SVG element that has its own `transform` attribute moves that transform's centre. Put the attribute on a wrapping `<g>` and animate the inner element.
- Text clipped to a gradient must restore plain ink under `forced-colors`.
- `background-clip: text` does not reach letters drawn as boxes of their own -- `MorphingText` (torph) draws each letter that way -- and the text vanishes. Shimmer such text with a moving `mask-image`, or not at all.
- A sweep sized to each element (a gradient in percent of its own box) races across a one-digit value and reads as flicker; values that share a state share one timing or none.
- A section's rows rise in as its screen arrives (`[data-section-forming]` in `process-sheet.css`), and the rule reaches every `li` and `p` in the panel. A figure that should stand still while they rise is drawn in spans, as the source view's Last read and Last write are.

**Verify motion by measurement and by eye.** Sample layout every frame across a change, reading after the page's own resize handling: a read made earlier sees a frame that is never painted. Freeze animations at chosen times to inspect frames. Judge the feel of alternatives side by side on a workbench page, on one clock, with a slow-motion switch -- `/workbench/run` has one for the thread.

## Sound

Sounds are synthesised in the page from a few tones each (`components/ui/sound.ts`), so there are no audio files and every sound is tuned as one family. The person chooses a level in Settings (`safepoint.sounds.v1`): **Off** (the default), **Key moments**, or **All**. `/workbench/sounds` plays each one, whatever the setting.

- **Key moments** are the ones a person would want to hear: a decision (`DecisionButton` plays `accept` or `deny` itself), work that finished or failed (`useJobSound`, which plays `done` only when the tab is hidden or the job ran five seconds or more, and `failed` always), a run that starts waiting (`turn`, from the sidebar's runs badge), and a copy (`copied`).
- **All** adds a mark to every control, from one document-level listener (`components/ui/control-sounds.tsx`) that reads the control's role: a switch or checkbox plays on or off, a tab, radio or toggle plays `select`, an option, menu item or native `<select>` plays `pick`, a button with words plays `press`, and an icon-only button or a link plays `tap`. Keyboard presses are heard too: React Aria prevents the native click on Enter and Space, so the listener reads the key as well and ignores the click that may follow it.
- A control that plays its own sound carries `data-sound`, and the listener leaves it, and anything inside it, alone. Never call `playSound` for an ordinary control: the listener already covers it, and a second call doubles the sound.
- A sound is never the only signal. Whatever it marks is already shown and, where it matters, announced.

## Conventions

### Reasons live here, not in comments

Source carries no comments. A stylesheet holds values and the names that read
them; a reason that would stop a wrong edit -- a measured constraint
(`4.8:1 on --sp-surface-inset; 500 fails AA at micro`), a browser behaviour
(`Chrome snaps a border to whole device pixels`), or a dependency another file
relies on -- goes in this document, under the section for that part of the
system. The stylesheets were once 28% comment, with a 22-line essay sitting on
one token, which put the prose between the values and the person tuning them.

The only comments kept are tool directives and the markers `pnpm colors:custom`
writes between (`/* Generated by pnpm colors:custom … */` and
`/* End of generated roles. */`).

### Never build a class name at runtime

Tailwind scans source files as **plain text**. It cannot see a class assembled from parts, so the CSS is silently never generated and the style silently never applies. There is no error.

```tsx
// Wrong — Tailwind sees neither class
<p className={`text-${size}`} />
<p className={`mt-${spacing > 2 ? '4' : '2'}`} />

// Right — complete class names, chosen at runtime
<p className={size === 'small' ? 'text-meta' : 'text-body'} />
```

Where several elements share a shape, name the whole string once as a module constant — `CARD`, `ICON_BUTTON`, `MENU_LABEL` — and compose with `cx()`. Each constant is a complete literal, so the scanner still sees it.

Where one element's list is long enough to be hard to read, build the constant
with `cx()`, one argument per group -- the face, the box, the type:

```tsx
const NOTICE_BOX = cx(
  'control-face surface-notice shadow-control-highlight-medium-hairline bg-notice-face',
  'rounded-shell grid grid-cols-[auto_1fr] items-center gap-x-1.5 py-3 pr-3 pl-0 max-shell:py-2.25',
  'text-state-advisory text-micro leading-normal',
);
```

`cx()` rather than a joined array for one reason, and it is an editor reason.
Tailwind IntelliSense only offers hover and completion inside the positions it
is told about: `classAttributes` covers `className="…"` and nothing else, which
is why a class list named as a constant has never had hover in this repo.
`"tailwindCSS.classFunctions": ["cx"]` in `.vscode/settings.json` adds the
function, and every `cx()` call in the codebase gains hover with it. A joined
array cannot be covered that way without a brittle regex.

Two things this still does not buy. Prettier does not sort classes outside a
`className` literal — `prettier.config.mjs` sets no `tailwindFunctions` — so the
grouping is yours to keep in order. And Cmd+click on a utility class goes
nowhere in any arrangement; see below.

### Cmd+click goes to names, never to classes

Tailwind IntelliSense provides no go-to-definition for class names, and no
setting enables it. What does navigate is a name: Cmd+click `NOTICE_BOX` or
`ICON_SHAPE` and you land on the definition. That is the whole reason class
lists worth reading are given names.

CSS custom properties navigate too, through the css-variables extension, and it
needs two things from `.vscode/settings.json`. `.next` is excluded, or
`var(--sp-*)` resolves into compiled chunks instead of the stylesheet that declares it. And
`tailwindcss` is in `cssVariables.languages`: the `*.css → tailwindcss`
association changes every CSS file's language id, the extension only answers for
the ids in that list, and its default list omits `tailwindcss`. Without the entry,
Cmd+click and completion on variables go silent in CSS files while still working
in TSX.

The Unused CSS Classes extension is switched off for this workspace
(`"unusedCssClasses.enable": false`). It reads every `@utility` name as a class,
but counts a class as used only when it appears as a bare token in `className`
or a `cx()`-style call. A utility named in a plain constant, or reached only
through a variant such as `group-hover/enter:surface-menu-tile-hover`, is
reported unused when it is not. Tailwind's build decides what is used.

Where a value is genuinely dynamic, use a `style` prop rather than an interpolated class. `Glyph` does this: its numeric `size` becomes an inline `rem` width.

### Reach for a shared shape before drawing one

Several shapes recur, and each has one home. A second, hand-drawn copy is how
four pills ended up with four class strings.

| Shape                      | Use                                                                                                                         | Lives in                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| A pill                     | `Pill` with a `tone`; `variant="ringed"` for context, not a state                                                           | `components/ui/pill.tsx`                                            |
| A table of data            | `DataTable`, `DATA_TABLE_HEAD`, `DATA_TABLE_NAME`, `DATA_TABLE_RULE`                                                        | `components/ui/data-table.tsx`                                      |
| Content opening in place   | `Fold`                                                                                                                      | `components/ui/fold.tsx`                                            |
| A filter strip             | `FilterTabs`; `size="small"` beside a result rather than over a list                                                        | `components/ui/filter-tabs.tsx`                                     |
| Buttons in a table row     | `Button` or `DecisionButton` with `size="small"`, so a row's actions stay on one line                                       | `components/ui/button.tsx`, `components/engine/decision-button.tsx` |
| A source's data            | `SourceView`, its tabs and records, inside a source's card                                                                  | `components/app-shell/sources/source-card.tsx`                      |
| A step's test controls     | a `section` with `trial-setup`, labelled "<step> setup"                                                                     | `components/engine/engine-run.css`                                  |
| An action in a heading row | `Button` with `size="xsmall"` and `shape="round"`, beside the column names                                                  | `components/ui/button.tsx`                                          |
| An error in a panel        | a bordered box on the blocked tone: `data-severity={0}` with `bg-severity-fill border-severity-pill-ring text-severity-ink` | `app/styles/severity.css`                                           |

Two shapes are utilities, because stylesheets compose them as well as markup:

- **`pill-shape`** (`controls.css`) is every pill's shape -- inline, centred,
  fully rounded, never wrapping. `Pill` uses it, and the pills that move with
  stylesheets of their own `@apply` it: a thread step's facts, a list row's
  count, a cross-checked value. Each keeps its own size and face.
- **`row-rule`** (`controls.css`) is the rule between two rows, drawn over a
  row so it takes no height, from `--row-rule-inset` to the far side. The
  list of rows (`.row-list`) applies it to its items; `DataTable` (as `DATA_TABLE_RULE`)
  to a cell, since Chrome lays a pseudo-element on a `<tr>` out as a cell of
  its own. A table places it with `--row-rule-inset` and `--row-rule-top`.
  The first cell of a row takes `DATA_TABLE_RULE` and every later cell
  `DATA_TABLE_RULE_ON` (`row-rule-flush`), so the rule runs on unbroken.

Standard data cards use `DataTable`, `DATA_TABLE_BODY` and `DATA_TABLE_HEAD`.
A table's lines are each one solid layer: the card's ring is a plain border
at `--edge-rule`, and the head's rule (`.data-table-head`, `data-table.css`)
is one solid band at `--section-rule-width`, a step heavier than the ring and
the row rules (two device pixels at 2× retina, against one). A soft layer belongs to surfaces
that carry an inner or outer highlight; a table has none. The head's rule is
painted by a pseudo-element over a border that only reserves its depth
(`--data-table-rule`, which the proposal table's head inset reads too), so the
band is clipped above it. A heading that spans a table's group (the data
profile's lookups), the source card's head band and a source card's title bar
(`SourceHead`) take the same class, and the proposal table's summary bar draws
the same rule against its top from the same `--data-table-rule*` properties on
the card. Forced colours paint the border plainly.

The earlier layered style -- ring and head rules as a solid row and a soft row
from the `--edge-ring` and `--edge-hairline` splits -- is kept behind
`data-table-edges="layered"` on `<html>` (Design controls → Debug → Layered
tables, development only). It only changes the `--data-table-rule*` values and
restores the retina ring's two shadows; the soft row starts at the ring's depth
at a card's side (`--data-table-rule-side`), and a region whose head meets a
column divider instead sets `--data-table-head-side-start: 0px` (the source
card's table, beside its details column from `lg`).

Secondary record names use `DATA_TABLE_SECONDARY_NAME` at every step. Simple
workbench tables add `data-table-simple` for shared cell insets and row rules;
interactive tables keep their own cell layout. Raw source grids use
`DataTable variant="compact"` and the `COMPACT_TABLE_BODY`, `COMPACT_TABLE_HEAD`
and `COMPACT_TABLE_CELL` constants: an inset face, control radius and smaller
value text, with sticky positioning supplied by the source drawer.

A table's name column hides on phones (`DATA_TABLE_NAME_COLUMN`), and the
name moves under the key (`DATA_TABLE_NAME_UNDER`), so the card never scrolls
the page sideways.

### Lay a panel out from one inset, and measure it

The source view (`components/app-shell/sources/`) was settled by measurement, and its rules carry to any panel built of bands and rows:

- **One text inset** (5) from every column edge, which a table's names and row rules share. A column of figures keeps it on both sides.
- **A control at a band's end sits as far from the edge as from the band's top and bottom** -- Add sheet is 3.5 from the header's top, bottom and side -- and the controls at the end of the rows below it take the same inset, so they stand in one column.
- **Rows keep one rhythm** (10). Bands that start two columns are one height, so the columns begin on one line; give such a band an even inner height (`box-content min-h-10` with its rule outside) so a 6-high pill centres on a whole pixel. A 1px rule cannot sit at the exact middle of an even row: aim for the half pixel and say so.
- **An eyebrow sits 1.5 above its value**, everywhere. Figure cells pad 3 above and below; a divider between two cells runs from the row's top rule to its bottom one; a lone cell takes the row.
- **Fixed things keep a minimum distance** from the content they follow even when pushed to the foot (`mt-auto` with padding), and the space under a column's last item matches how near its first item sits to the top.

Check each of these in the browser rather than by eye: read the boxes (`getBoundingClientRect`) of the edges and items in question and compare the numbers, at a 2× pixel ratio, in both themes. A half-pixel offset or a 1px drift does not show in a screenshot and does show in the numbers.

### A placeholder is drawn live

A control the product will have but does not yet is drawn as it will be: focusable and lit on hover, announced as unavailable (`aria-disabled`, never `isDisabled`, which greys it), its tooltip its name alone. A choice it will offer shows only the choices that would be valid -- Add tab lists only tabs the sheet already has -- with the items disabled until the choice is wired.

### A tooltip's trigger rests while its region is inert

Closed panels and the sidebar's other levels stay mounted and `inert`. React Aria checks each tooltip trigger as it is enabled and warns that an inert one cannot take focus, once per trigger. `Tooltip` (`components/ui/tooltip.tsx`) therefore keeps its `Focusable` disabled while the trigger sits inside an `inert` region, watching the attribute, and enables it once the region opens; then the check runs for real. The trigger is read a frame after mount or a change, because a region often turns inert in the commit straight after its content mounts, and reading sooner enables the trigger just as it goes inert. Nothing can reach an inert trigger, so nothing is lost meanwhile.

### Do not put two utilities for the same property on one element

`cx(BASE, 'pl-0')` where `BASE` contains `pl-2.5` is a coin flip — Tailwind emits utilities in its own order, not the string's, so the winner is whichever it happens to write last. Keep the property in one place, or use a variant that cannot collide.

`pnpm lint` holds part of this, through `eslint-plugin-better-tailwindcss`: `no-conflicting-classes` refuses two utilities for one property inside a single class string, and `no-unknown-classes` refuses a class that Tailwind cannot generate from `app/styles/index.css` — a role that was renamed or never existed paints nothing, without any error. Both read `className` and the arguments of `cx`, one string at a time. So the plugin misses the example above, where the two classes sit in different arguments and one of them is in a constant; that case still needs a careful reader.

`no-unknown-classes` also reports a class that only plain CSS defines (a rule outside `@utility` and `@layer components`, or a class used only in a compound selector) and a class that exists only for a test or a script to find. Those classes are listed by name in `eslint.config.mjs`, as `PLAIN_CSS_CLASSES` and `HOOK_CLASSES`. A new one goes into the matching list; never ignore a class that is shaped like a utility. Keep a lookup key out of `cx(...)` (compute `toneText[tone]` first): a key written inside the call is read as a class.

### Reach for a token before an arbitrary value

Markup carries no arbitrary sizing or typography values. Before writing `text-[13px]`, check for a role; before `rounded-[8px]`, check the ladder. If nothing fits, the scale is missing a step — add it in `app/styles/` rather than a bracket in markup.

The rule is about values a scale could hold — a size, a radius, a type role, a duration.
What legitimately stays in brackets is everything a scale could not:
`border-[CanvasText]`, `border-l-[Highlight]` and `outline-[Highlight]` are forced-colors
system keywords rather than lengths; `h-[min(820px,calc(100dvh-64px))]` and the three
`w-[min(…)]` clamps are composite expressions; `grid-cols-[…]` and `transition-[…]` take a
track list and a property list, neither of which is a value at all; `content-['']` is what
a pseudo-element costs; and `top-[0.65em]` is an optical nudge, which the px table below
names as its own category.

Deliberately not a count. A number in a document rots the first time someone adds a line,
and this one had rotted — `border-[1.5px]` sat in the sidebar for months while this
paragraph said there were four exceptions and none of them was that.

Durations are the one part of the scale Tailwind cannot name for us: there is no
`--duration-*` theme namespace, so `duration-pane` would never generate. The three steps
live outside `@theme` and markup reaches them with Tailwind's custom-property syntax —
`duration-(--duration-pane)`. Still a token, still one definition, and `duration-[220ms]`
stays out of markup.

| Token              | Value | For                                |
| ------------------ | ----- | ---------------------------------- |
| `--duration-state` | 150ms | one control answering a pointer    |
| `--duration-row`   | 180ms | a row settling into a new position |
| `--duration-pane`  | 220ms | a whole pane travelling            |

### The sidebar's four spacing tokens

`--spacing-menu-fade` is the width of the gradient at each edge of the sidebar, and the
inset the aside holds so nothing sits under one at rest. It is also the height of the
fades at the two ends of the list, and the padding inside the scroller that keeps the
first and last rows clear of them.

`--spacing-menu-rail` is the leading column every band starts with — the brand mark, a
menu item's icon, the reorder handle, the avatar. Each sits in a cell of
that width with `place-items-center`, so they share one vertical axis without any of them
knowing its own size, and the axis is simply half the rail. Wide enough for the largest of
them, so nothing shrinks to fit.

**Put the icon in a cell rather than working out its offset.** Every hand-derived inset in
this sidebar has been wrong at least once: a 30px button in a 34px rail needs 2px, a 36px
mark needs _minus_ one, and both numbers go stale the moment the rail moves. A cell needs
no arithmetic and cannot go stale. Two boxes still carry an offset — the brand mark, whose
lockup glues it to its wordmark so it cannot take a cell, and the search glyph, whose field
derives its inset in `.menu-search-field` from the rail, the edge and the glyph's own box
rather than stating it — and the reasons are the ones given here.

`--spacing-menu-end` is the trailing column, the rail's mirror. A row's status badge and
the search field's keycap both sit one cell in from the pane's content edge. It is one
token because those two live in different files, and drift between them is exactly what
the axis exists to catch.

`--spacing-menu-edge` is the edge a row and a grip each draw, and it is a whole pixel.
Everything measured from that edge reads the token, never a number written beside it.
**Chrome snaps a `border-width` to whole device pixels and lays it out at the snapped
width** — `1.5px` is `1.5px` on a 2× screen and `1px` on a 1× one — so only a whole pixel
lays out the same everywhere. The two heavier edges sit where they cannot move an axis:
`--spacing-menu-current-edge` runs along the current row's bottom, and
`--spacing-field-edge` is taken back out of the search field's own insets. `pnpm
check:rail` measures at 2× by default; `--scale 1` shows the other case.

Published a second time as `--border-width-menu-edge`, because `border-*` resolves its
width from that namespace and never from `--spacing-*`; without it `border-menu-edge`
would quietly fall through to the colour branch and mean nothing. It points at the spacing
token rather than repeating the value, so there is still one definition.

### Checking the rail

Switch the guides on from the design pane's **Debug → Icon axis**: four red axis lines,
and a blue crosshair drawn from each marked box's own centre. If the two do not meet, the
box is misaligned. The inner-left guide mirrors the inner-right guide using the
same spacing tokens. The demo notice is a self-contained card; its dark
layout centres the icon in its own column and does not carry a rail marker.

For numbers rather than eyes, start `pnpm dev` and run:

```
pnpm check:rail             # the default: /processes/brunch-orders, processes level
pnpm check:rail -- --level all --self-test
```

It reports every marked box, the axis it is nearest, and the distance between them. It
reads the axis positions **out of the live `.rail-axis` element's computed background**
rather than from any constant, so the stylesheet is the only place an axis is defined and
the checker cannot disagree with it — change a token and the expected values move on their
own. `--self-test` derives them a second, independent way and requires the two to agree.

Two things it reports that are not failures. A box of **odd width** centres on a half
pixel wherever it is placed, so it can never sit on an integer axis; the fix is an even
box, not a nudge. And an entry in the script's allowlist is a deliberate offset that was
signed off — it is still watched, and reported again if it moves.

`--json` for structure, `--screenshot` for a picture. The numbers are cheaper to read than
the picture and strictly more informative; reach for the screenshot to show a person.

### The notch and slanted controls

`Notch` (`components/ui/notch.tsx`) is the bite a pane's corner takes so controls can sit
on the canvas beside a header. `Button`'s `slant` prop — `left`, `right` or `both` — leans
a control's edges to sit parallel to it; `both` is for the first of two that share a seam.

Both are clipped with `clip-path: shape()`, one layer per band: face, edge and sheen, each
between two copies of the outline offset square to every side. That is what keeps a
hairline one pixel wide down a slope and round an acute or obtuse corner — a skewed box
thins its slanted border to cos(angle) and shears its corners into ellipses. A slant
control's layers read its `control-face` stops, so variants, hover and disabled restyle and
animate it as they would a square button. The outlines read the box through container
units, so nothing needs to know how tall the header is. The notch is the last
cell of a header row: it stretches with the row, so its floor lands on the rule the other
cell draws however the heading wraps. The notch's edge is two bands, solid and soft, as
every fractional line is, so its bends read as the pane's straight sides do; and the
header's rule is drawn the same way round, solid on top, soft below, then the sheen the
sheet draws under it, so the floor, the turn and the side are one line.

| Token                                                                  | Default                                                                   | Decides                                                                                                                                                                                                                                                                             |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--notch-angle`                                                        | 25deg                                                                     | the lean of every slanted edge, from vertical                                                                                                                                                                                                                                       |
| `--notch-bend-top`                                                     | `--radius-shell`                                                          | where the slope leaves the top edge                                                                                                                                                                                                                                                 |
| `--notch-bend-bottom`                                                  | unset: the first control's bottom-left radius + `--notch-gap`             | where the slope lands on the floor; unset, it stays concentric with the control beside it                                                                                                                                                                                           |
| `--slant-height`                                                       | one title line + 2 × (`--spacing-shell-inset` + `--spacing-control-edge`) | a slanted control's height, sized so the heading -- centred in a header that holds the notch's inset evenly above and below the controls -- keeps at least the shell inset above and below; the edge-width either side gives back the icons' 1px optical lift evenly                |
| `--notch-corner`                                                       | `--radius-shell`                                                          | where the floor turns down the pane's side                                                                                                                                                                                                                                          |
| `--notch-corner-narrow`                                                | `--radius-icon`                                                           | the notch's corner, bend and slant radius below the narrow breakpoint, and the drawer's corner there                                                                                                                                                                                |
| `--notch-gap`                                                          | 0.375rem                                                                  | canvas held between the controls and every edge round them -- the slope, the floor, the pane's top edge and side -- square to each; `.notch` insets by the gap plus `--spacing-control-edge` where the edge is drawn inside its box, and by the gap over cos(angle) along the slope |
| `--slant-gap`                                                          | 0.25rem                                                                   | between two slants sharing a seam, square to it                                                                                                                                                                                                                                     |
| `--slant-corner-balance`                                               | 0.5                                                                       | how far a slanted corner's radius follows its angle: 0 is one radius on every corner, 1 gives each the tangent length of a square corner                                                                                                                                            |
| `--notch-bend-balance`                                                 | 0.5                                                                       | the same for the notch's top bend, held lower so it stays no softer than the pane's corners                                                                                                                                                                                         |
| `--notch-sheen-fade`                                                   | 0%                                                                        | where the notch's slope sheen starts fading toward transparent at the floor, measured down from the pane's top edge; the rounded corner keeps the pane's inset highlight                                                                                                            |
| `--slant-angle` / `--slant-radius`                                     | the notch angle / `--radius-shell`                                        | a slant that should differ from its notch                                                                                                                                                                                                                                           |
| `--notch-face` / `--notch-edge` / `--notch-highlight` / `--notch-pane` | `--sp-notch-*`                                                            | colours, per instance: canvas, the pane's ring, its sheen, its face                                                                                                                                                                                                                 |

Which edges lean is decided where the controls sit, not inside them. The process header
holds two: the Instructions button, which opens the process setup drawer, as `slant="both"`,
then the icon-only placeholder for drafting the next instructions as `slant="left"`, whose
far side stays square, parallel to the pane's side and the notch's gap in from it (`components/app-shell/process/process-header.tsx`). An icon-only slant takes `px-3` over
the button's own padding and needs an `aria-label`; it is a placeholder, so it is
`aria-disabled` but still focusable, like the sidebar's placeholders, so its tooltip is
reachable.

Override any of them on an element — `[--notch-angle:30deg]` — and everything inside
follows. Slant angle and radius are read with fallbacks rather than declared on `:root`, so
changing the notch's angle on a subtree still reaches the buttons in it.

Two things this asks of the pane. Its face is a layer behind the content rather than its
own background, because a clip never reaches a border and the notch has to cover the edge it
bites through. And the content steps in by `--spacing-control-edge`, the width
`control-face` draws, which the notch pulls back over with `-mt-control-edge
-mr-control-edge`.

### Scrollbars

A vertical scroller takes `useScrollbar()` (`components/ui/scrollbar.tsx`) as its
ref, passing on any ref it already had (`useScrollbar(scrollRef)`). It draws an
OverlayScrollbars thumb over the content: no gutter, so a scroller's insets
against the pane's highlight hold whether the system shows scrollbars or not; a
pill that widens under the pointer, shown on scroll or pointer movement and
hidden after a pause. The thumb is painted in `--sp-scrollbar-thumb*`,
following roles in `components/ui/scrollbar.css`, so it keeps its distance from
whichever surface it crosses. A device with no fine pointer keeps its native
scrollbar.

- **The scroller stays the scroller.** The library is handed the element as
  both target and viewport, so it wraps nothing: sticky heads, `follow-run.ts`
  (which finds the scroller by its computed `overflow-y`) and `watchScrollBox`
  all see the same element.
- **The bars live beside it, not in it.** Left inside the scroller, the library
  pins them with a transform written on every scroll event, a frame behind the
  compositor's scroll, and the bar shakes. They are slotted into the scroller's
  parent instead and placed over the scroller's box by `placeScrollbars`, which
  writes `--scrollbar-box-*`, `--scrollbar-start` and `--scrollbar-end` on each
  bar and runs only when a size changes, never on scroll.
- **They sit inside what can be seen.** The box is the scroller's, clipped by
  every ancestor that clips (a bleeding column runs past its frame). The bar
  starts below the sticky heads at the scroller's top and stops where a corner
  on its side begins: the radius of an ancestor whose corner meets the box's.
  Ends and side then keep one gap, `--scrollbar-inset`, in every section.
- **Thickness follows the section and the edge mode.** A box at least 32rem wide
  takes `--scrollbar-thumb-wide*` (`data-wide`), a narrower one
  `--scrollbar-thumb*`; the retina edge mode takes half a pixel off each, as it
  does for the other edges.
- **Its stylesheet sits in the base layer.** `index.css` imports
  `overlayscrollbars.css` with `layer(base)`. Unlayered, its `overflow: auto`
  and `[data-overlayscrollbars-viewport]` overflow rules would beat the
  responsive utilities (`shell:overflow-y-auto`) that decide where an element
  scrolls at all, and in `components` its higher-specificity placement rules
  would beat the theme's.
- **It shows for the reader's scrolling, not the app's.** A scroll with no
  wheel, key, pointer or touch input on the scroller or its bars in the last
  250ms (following a run, restoring a position) marks the bars `data-quiet`,
  which hides them until the next input; otherwise the follow would flash the
  bar, and its thumb would resize in view as the thread grows.
- **It fades with the content.** Content that swaps or loads in place marks
  itself `data-scrollbar-hold` for as long as it is leaving, loading or not
  yet arriving; while any element inside the scroller carries it, the bars
  take `data-settling`, which hides them even under a moving pointer, and they
  stay quiet afterwards until the next input. The run view holds from the
  moment another run is chosen until the new page starts fading in
  (`run-view.tsx`, read from the page's opacity as it animates), so the bar
  leaves with the old run and arrives with the new one. Guessing from the
  content instead (its height changing, animations running inside it) was
  tried and dropped: a fade changes no height, the scroller's first child is a
  `display: contents` layer that never resizes, hover transitions and a
  scroll-driven mask always read as running, and an empty frame between
  pages read as settled. A thumb that changes length while shown eases it;
  the bar's own box only fades.
- **It moves nothing that is already there.** On setup the library appends
  the scroller's children to its viewport, and here the viewport is the
  scroller, so every child was taken out and put back in the same place.
  Moving a node restarts its CSS animations: a panel set up again on
  returning to its tab replayed its content's entrance
  (`e2e/engine/loader-timing.spec.ts`: content already known faded in again).
  `keepingChildren` makes appending a child already in the scroller a no-op
  while setup runs; the library appends them all in order, so the order it
  would have produced is the order they already have.
- **Its focus restore is limited.** On setup and teardown the library calls
  `focus()` on whatever element is already focused, to keep focus while it
  rearranges markup. React Aria patches `focus()` to
  note that the next focus event was caused by code; focusing the element that
  already has focus fires no event, so the note goes stale and the next real
  focus is read as pointer input. A tooltip then never opens on keyboard
  focus after a mouse movement (`e2e/design/visual.spec.ts`, the `tooltip`
  state, caught it). `keepingFocus` lets that call through only when focus
  really has moved: the library also focuses a probe element of its own while
  it sets up, and swallowing the restore after that lost focus to the body
  (`e2e/shell/process-panels.spec.ts`: Escape stopped closing the drawer).

An element that cannot call a hook takes `ScrollBox` from the same module (a
compact `DataTable`, a model output's `pre`); `data-table.tsx` stays a server
module because server components read its class constants. Horizontal strips
hide their scrollbar instead (`edge-scroll`).

### rem for what scales, px for what must not

Structural header, footer and section boundaries use `--section-rule-width`
(1.5px), published as `border-b-section` / `border-t-section`. The shared
`rule-below` / `rule-above` treatments read the same width. Ordinary row rules,
menu separators and outer borders retain their existing weight. The shell's
notched frame also retains its joined edge geometry. At 100% zoom, Chrome snaps
the section rule to 1px at 1× density and preserves 1.5px at 2×.

| Convert to `rem`                   | Keep in `px`                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| font sizes, spacing, radii         | border, ring and outline widths                                                                                 |
| breakpoints and container sizes    | shadow offsets, blurs and spreads                                                                               |
| component geometry that holds text | drawn rules and connector lines                                                                                 |
| icon sizes                         | `999px` / `9999px` pill sentinels                                                                               |
|                                    | border widths: fractions snap to whole device pixels; the 1.5px section rule intentionally differs at 1× and 2× |
|                                    | sub-pixel optical nudges                                                                                        |

Tailwind itself follows this split: its breakpoints are rem, its border and ring widths are px. A `0.0625rem` hairline at a 20px root becomes 1.25px and renders blurred.

**Breakpoints must be rem.** A media-query `rem` resolves against the browser's _default_ font size, not the root element. A px threshold mixed into a rem scale keeps its position while the others move, so Tailwind's build-time sort order stops matching the runtime order and the mobile-first cascade can resolve backwards.

Named thresholds: `shell` (56.25rem) is where the sidebar and pane can sit side by side and scroll independently; `runs` (68.75rem) is where the run strip becomes a third column; `card` (25rem) is the container width below which a list's rows pad 4 rather than 6 (`components/ui/list-rows.css`).

## Development switches

All of them live on `<html>` -- attributes, apart from a few inline custom properties -- applied before first paint and persisted to `localStorage`. The design pane in the bottom-right writes them; none ships to production.

| Attribute             | Choices                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `data-theme`          | system, light, dark                                                                                                           |
| `data-neutral`        | the neutral family: `graphite` (no attribute, default), `steel`, `clay`, `moss`, `ash`; also `?neutral=`                      |
| `data-typeface`       | geist, glide, inter                                                                                                           |
| `data-mono`           | the utility-role family, independent of the set; defaults to interface sans with tabular figures                              |
| `data-typescale`      | base, sharp                                                                                                                   |
| `--tile-chroma-scale` | inline on `<html>`: the multiplier on the tiles' saturation ceilings; the default leaves no inline value, so the tokens stand |
| `data-motion-speed`   | CSS transition and animation playback: 1, 0.5, 0.2, 0.1                                                                       |
| `data-rail-guides`    | `on` draws the sidebar's icon axes; see Checking the rail                                                                     |
