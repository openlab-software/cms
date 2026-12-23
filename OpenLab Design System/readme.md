# OpenLab Design System

OpenLab is an open-source software brand and personal portfolio identity — the name unites "Open" (transparency, community) and "Lab" (experimentation, method). It distributes/publishes open-source tools under one consistent identity: a "laboratory" that ships public, well-documented software.

**Sources used to build this system**
- `uploads/manual-marca.pdf` and `uploads/openlab_manual_de_marca.svg` — the official OpenLab Manual de Identidade Visual v1.0 (2024, Portuguese), the ground truth for colors, logo anatomy, type hierarchy and misuse rules.
- `uploads/GeistMono-VariableFont_wght.ttf` and `uploads/GeistMono-Italic-VariableFont_wght.ttf` — the brand's real webfont files.
- GitHub repo `openlab-software/.github` was listed as a design-system source but **could not be read** (GitHub is not connected in this project) — nothing from it is reflected here. Connect GitHub and ask to re-sync to pull it in.

No real product codebase or Figma file was provided, so the `ui_kits/website` recreation below is an original application of the brand manual's rules to a plausible OpenLab surface (a project catalog / docs site), not a copy of an existing product.

## Index
- `styles.css` — root stylesheet, imports everything under `tokens/`
- `tokens/` — colors, typography, spacing, effects (radius/shadow/motion), `@font-face`
- `assets/logo/` — mark + light/dark lockups (extracted from the brand manual's own vectors), `assets/fonts/` — Geist Mono variable TTFs
- `components/forms/` — Button, IconButton, Input, Select, Checkbox, Radio, Switch
- `components/feedback/` — Badge, Tag, Tooltip, Toast
- `components/surfaces/` — Card, Tabs, Dialog
- `guidelines/` — foundation specimen cards (colors, type, logo anatomy/protection/misuse, brand values & personality, spacing, radius/shadow, iconography)
- `ui_kits/website/` — click-through recreation of an OpenLab marketing/catalog site (Home, ProjectDetail, Docs)
- `SKILL.md` — portable skill file for reuse in Claude Code

### Intentional additions
No component library was defined by any attached source (brand-guidelines-only run), so the standard primitive set above was authored from scratch, sized to the brand's technical/developer tone.

## Content fundamentals
- **Language**: the source manual is written in Brazilian Portuguese; product copy in this system mixes Portuguese (matching the manual, e.g. "Explorar projetos") for brand-manual-adjacent surfaces.
- **Tone**: direct, technical without being hermetic, accessible without being superficial — "A OpenLab se comunica de forma direta, técnica sem ser hermética, e acessível sem ser superficial. É a voz de quem sabe o que faz e não tem medo de compartilhar." Write like a developer explaining a decision to another developer: state the fact, skip the sales pitch.
- **Voice markers**: values and personality are named in one word each (Abertura, Inovação, Precisão, Comunidade — Técnica, Transparente, Colaborativa, Inovadora, Acessível). Section labels are short, ALL CAPS, letter-spaced (e.g. "IDENTIDADE CROMÁTICA", "APLICAÇÕES E RESTRIÇÕES").
- **Casing**: the wordmark is always exactly "Open" + "Lab" — capital O, capital L, no other casing (the manual explicitly flags "open"/"lab" all-lowercase as a misuse).
- **Emoji**: none used anywhere in the manual — do not introduce any.
- **Punctuation/format**: terse declarative sentences, occasional em-dash for a technical aside; command-line snippets shown verbatim in monospace blocks.

## Visual foundations
- **Colors**: two-tone green system. Primary: Verde Profundo `#0F6E56` (deep, used for primary actions/headings on light) and Verde Menta `#5DCAA5` (bright accent, used for headings/accents on dark). Backgrounds: Floresta Noturna `#0D1F1A` (the "preferred" dark ground for hero/brand moments) and plain white/Verde Névoa `#E1F5EE` (light support surface, used for tinted cards). Neutrals: Cinza Claro `#F0F0F0`, Verde Médio `#4A7A6A` (muted captions on dark), Preto Tipográfico `#111111` (body text on light). Max two backgrounds per screen: one dark hero/brand moment, one light content area.
- **Type**: Geist Mono exclusively, fallback `'Courier New', monospace` — a monospace-first brand (developer-tool feel). Four weights carry all hierarchy: Light 200 (secondary titles, product names), Regular 400 (body), SemiBold 600 (labels/subtitles), Bold 700 (headings/wordmark "Lab"). Hierarchy: H1 32–52px Bold, H2 22px SemiBold mint, H3 14px SemiBold, body 11–12px Regular (`#A0C4B8` on dark, `#333` on light), micro labels 9–10px with 3–4px letter-spacing in caps.
- **Backgrounds**: flat color fields only — no photography, no illustration, no gradients, no patterns. A single 3% opacity noise texture appears behind dark-page hero panels in the manual's own print layout; treat it as optional grain, not required.
- **Animation**: the manual defines no motion system. This system's components use short 120–200ms ease-out transitions (hover/toggle only) as a conservative default — flag to the user if a stronger direction is wanted.
- **Hover/press states**: not specified by the manual; components here use standard opacity/color shifts (documented per-component in `.prompt.md` files), not scale or bounce.
- **Borders & dividers**: hairline 0.5px lines at low opacity separate manual sections; UI components use 1px solid borders at full opacity for legibility on screen.
- **Shadows**: soft and shallow — a two-layer 6–8% black card shadow at rest, a slightly stronger 12% shadow for raised/modal surfaces. No glow, no colored shadows.
- **Corner radii**: small and consistent — 3px (inputs/tight elements), 6px (cards/buttons), 10px (large panels/modals), full pill for tags/badges/switches.
- **Cards**: white or dark-forest fill, 1px border (light: `#E5E5E5`; dark: the manual's `#1E4035` line color), soft shadow only on light cards (dark cards rely on the border, no shadow — matches the manual's flat dark panels). The manual's own "brand values" cards use a 4px solid left accent bar on a tinted mint background; this pattern is preserved as the `accent` prop on `Card`.
- **Transparency/blur**: opacity is used for muted text and disabled states, not blur — the manual has no glass/blur surfaces anywhere.
- **Imagery**: none in the manual (no photography). If product screenshots or illustrations are added later, keep them desaturated/technical rather than warm or lifestyle, to match the flat, precise brand voice.

## Iconography
The brand manual defines no icon system, icon font, or SVG icon set — only the bottle/flask logotype and simple geometric UI chrome (rounded rects, dashed guides) drawn for the manual pages themselves. No emoji or unicode glyphs are used as icons anywhere in the source.

**Substitution**: this system uses [Lucide](https://lucide.dev) via CDN as a stand-in icon set — thin 1.5px stroke, matches the manual's precise/technical line quality. Tint icons `var(--accent)` on light surfaces or `var(--accent-bright)` on dark. Flagging this explicitly: if the real product ships its own icon set, replace this substitution.

## Logo
The mark is a lab-flask glyph: a rounded cap ("Tampa" — connection/start), a solid deep-green bottle body ("Frasco verde" — structure), a lighter interior panel ("Interior claro" — transparency), a mint liquid fill ("Líquido" — innovation in motion), and two bubble dots ("Bolhas" — ideas). The wordmark "Open" (Light 200) + "Lab" (Bold 700, mint) sits beside it, with the "OPEN SOURCE SOLUTIONS" tagline below in small letter-spaced caps.
- Dark lockup (`assets/logo/lockup-dark.svg`) is the preferred version, for the Floresta Noturna background. Light lockup (`assets/logo/lockup-light.svg`) is for white/light backgrounds.
- Clear space equals the height of the logotype's "O" on all sides. Minimum size: 120px width digital, 25mm print — below that, use the symbol alone.
- Never recolor, skew/distort, swap the font, place on a low-contrast or busy background, or lowercase the wordmark ("openlab" is wrong; it is always "Open" + "Lab").

## Caveats & ask
- No product codebase, app, or Figma file was attached — `ui_kits/website` is an original, brand-accurate application, not a recreation of something that exists. If OpenLab has a real site or app already, attach it (or connect the `openlab-software/.github` GitHub repo) and I'll rebuild the UI kit against the real thing.
- GitHub access to `openlab-software/.github` was unavailable this run — connect GitHub to pull in anything defined there (org README, possibly more logo files).
- The PDF (`manual-marca.pdf`) and SVG (`openlab_manual_de_marca.svg`) contain identical content; I treated them as one source.
- **Please review and iterate with me**: tell me which components matter most for your actual use (CLI docs? a blog? a dashboard?), whether Portuguese or English copy is right going forward, and whether the Lucide icon substitution is acceptable or you have a preferred icon set.
