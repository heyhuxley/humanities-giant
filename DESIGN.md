# DESIGN.md: Who Wants to Be a Humanities Giant (v3, "Ankara Stage")

The visual, motion and sound direction. Used only for UI slices. It never overrides SPEC.md or AGENTS.md. Where an installed skill disagrees with this file on palette, type, shape or layout, this file wins; skills guide craft, not identity.

Everything here is original. We take the conventions of a quiz screen (a question bar above four answers, a countdown, a prize ladder, lifelines, an audience poll). We do not copy any existing show's shapes, logo, colours, fonts or audio. In particular: no elongated hexagon answer shapes, no horizontal connector lines through answers, no emblem with arced name text around a centre word, no gold swirl, no purple-blue stage. Reference screenshots are private notes, never attached to agent prompts and never committed.

## 1. Identity: "Ankara Stage"

A warm, saturated, Lagos-rooted stage. Deep forest green and ink, lit by saffron, with woven chevron and stripe bands as frames. A calm giant stands behind the room and breathes slowly. The question area stays plain and quiet so the words are always easy to read.

- Feels like: a lit stage in a green hall, woven cloth borders, a giant at rest.
- Does not feel like: another dark-blue quiz show, a casino, a school worksheet.
- Rule: pattern only on frames, bands and backgrounds, never behind text that must be read.

## 2. Colour tokens (starting values: tune by eye, check contrast, then lock)

Define as Tailwind theme tokens. No raw colour values in components.

| Token | Value | Use |
|---|---|---|
| `ink` | `#0C1512` | Page background |
| `forest` | `#0F3B2E` | Slabs, panels |
| `forest-raised` | `#165240` | Hover, raised surfaces |
| `rule` | `#2D6E58` | Borders, dividers |
| `cream` | `#FBF3E4` | Main text, light surfaces |
| `cream-muted` | `#B7C4B9` | Secondary text, labels |
| `saffron` | `#F4B41A` | Brand accent, selected, current ladder row, focus |
| `saffron-soft` | `#F7CE5B` | Money amounts, highlights |
| `emerald` | `#2FBF71` | Correct only |
| `terracotta` | `#D9593A` | Wrong and danger (including the last-5-seconds timer) only. Never decorative |

Legacy aliases, kept until every screen has migrated, then removed in a cleanup slice: `slab` is `forest`, `slab-raised` is `forest-raised`, `bone` is `cream`, `bone-muted` is `cream-muted`, `ember` is `saffron`, `jade` is `emerald`, `rose` is `terracotta`, `brass` is `saffron-soft`.

- Text on saffron, emerald and terracotta fills is `ink`. Text on forest and ink is `cream`.
- Check every pairing against WCAG AA (4.5:1 for body text, 3:1 for large text and UI borders) with a contrast checker before locking.

## 3. Type (smaller than v2 on purpose)

- Display (headlines, money, the countdown number, the join code): Bricolage Grotesque, tabular numerals for money.
- Body and UI: Figtree.
- Load both with next/font and give each a real fallback stack. Two typefaces at most.

| Role | Mobile | Desktop | Presenter (big screen) |
|---|---|---|---|
| Question text (body, semibold) | 18px | 22px | 36px |
| Answer text | 15px | 17px | 26px |
| Letter block | 14px | 15px | 22px |
| Small caps labels | 11px | 12px | 16px |
| Money amounts (display) | 14px | 15px | 22px |
| Countdown number (display) | 26px | 32px | 56px |
| Headings (display) | 20px | 24px | 36px |
| Join code (display, the one big element) | 36px | 48px | 96px |
| Body | 15px | 15px | 20px |
| Form inputs | 16px minimum (prevents mobile zoom) | 16px | n/a |

## 4. Shape language

- **Stepped corners:** every slab, button and panel has a two-step notch on its left and right ends (like a stair), made with a clip-path polygon. Question bar: larger steps. Small controls: smaller steps. Steps are a fixed pixel size per component, not a percentage.
- **Borders on clipped shapes:** a clip-path cuts off normal borders and outlines, so each slab is two stacked layers (an outer layer in `rule` or the state colour, an inner layer in the surface colour) clipped to the same polygon. The focus ring is a visible `saffron` outer layer, thicker than the resting border, never removed.
- **Woven bands:** repeating chevron and stripe bands built from our own simple geometry, as inline SVG that uses token colours. Used on the top and bottom of the stage, around the emblem ring and as dividers. Never behind readable text.
- **Texture:** a very subtle static film grain over `ink`. No gradients except the spotlight glow and a soft vignette.

## 5. Components (presentational specs; hooks are listed in section 9)

- **QuestionBar:** a wide stepped bar in `forest`, `rule` border, centred question text, up to three lines. Sits as the lower third, above the answers.
- **AnswerSlab:** 2x2 grid from md, stacked on mobile. A square letter block on the left (A to D) in `saffron` text on `ink` at rest. States: neutral; selected (saffron fill, ink text); locked (saffron outline, "Locked in"); correct (emerald fill, ✓ and "Correct"); wrong (terracotta fill, ✗ and "Wrong"); removed (muted, struck, "Removed"). Every state has an icon and text label, never colour alone. Minimum height 52px.
- **CountdownRing:** an SVG ring with the number in the centre. Ring in `saffron`, turning `terracotta` and pulsing once per second in the last 5 seconds. The ring drains with stroke-dashoffset (a paint-only SVG property, with a 250ms linear transition inside the reduced-motion media block only).
- **Ladder:** a vertical list from 15 down to 1, number left, amount right (`saffron-soft`, display font). The current row is a full `saffron` bar with `ink` text and a ▸ marker and aria-current. Milestones (5 and 10) are bolder with a small "Guaranteed" label. Passed rows are dimmed with a ✓. On phones it opens as a bottom sheet from the rung chip in the header, never inline in the page. Full height and always visible on wide screens and the presenter.
- **Lifelines:** a column on wide screens and the presenter, and a compact icon strip on phones (see 6.2), of small stepped buttons with an original icon and an accessible text label: 50:50, Phone a friend and Ask the audience. Used lifelines are struck through with the text "Used". Walk away lives in the action bar after a correct reveal.
- **AudiencePoll:** four vertical bars, A to D, with the percentage above each and the letter below. Bars scale with transform (scaleY from the bottom). Text is always visible. A "Not enough audience votes" state replaces the bars.
- **Emblem:** a round seal in the colours above. A woven chevron ring, HUMANITIES GIANT once, and our own centre mark. Not the arced-name layout of any existing show.
- **GiantBackdrop:** a decorative, aria-hidden, pointer-events-none image behind the play room content, with a legibility scrim between it and the content.
- **ActionBar:** a fixed-height container (safe-area padding) pinned to the bottom of the answering screen that holds the forms and confirmations (see 6.2). It never changes height between states.
- **Sheet:** a native dialog used for the ladder on phones. It supports Escape, backdrop tap and returns focus.
- **Spotlight and numeral hooks stay:** the soft spotlight glow and a small "Q6 of 15" badge (not a giant numeral) keep their hooks so the motion system still finds them.

## 6. Screens

### 6.1 The one-screen rule (non-negotiable)

During a question, the contestant and audience screens fit in the visible viewport with no vertical page scroll, on a 360x640 phone and everything larger (use dvh units and safe-area insets, never 100vh). Everything needed to answer (choose, lock in, vote, use a lifeline, see the amount, open the ladder) is reachable without scrolling. Anything that does not fit becomes a sheet or an overlay, never more page height. Only if the viewport is shorter than the layout needs (a landscape phone) may the page scroll, and then the action bar stays pinned to the bottom.

### 6.2 Phone layout, top to bottom (answering)

1. **Header (about 56px):** left, the question badge ("Q6 of 15") and subject; centre, the compact countdown ring; right, a rung chip showing the current prize ("₦40,000") that opens the ladder in a bottom sheet.
2. **Lifelines strip (contestant only, about 48px):** three icon buttons (50:50, phone, audience), each at least 44px, with an accessible label. A used lifeline shows a strike and a small ✗, and its label says "Used". A lifeline used on this question whose result is showing becomes a "view result" button instead.
3. **Stage (flexible height):** the giant and the spotlight. Lifeline results appear here as a card overlaid on the stage, scrollable inside itself, with a close button. The card closes itself when the next question starts.
4. **QuestionBar:** up to three lines.
5. **Slabs:** 2x2 when every option is short (decided on the server from the option lengths, at most 36 characters), stacked otherwise. At least 48px tall.
6. **Action bar (about 64px, always present, never changes height):** the single place for every confirmation. Contestant: "Choose an answer" (disabled); after a pick, "Lock in B"; then "Lock in B? Confirm / Change"; after locking, "Locked in B, waiting for the host". Lifeline and walk-away confirmations also appear here, replacing its content while pending. After a correct reveal the contestant sees "Walk away with ₦X" (two-step). Audience: "Tap an answer to vote", "Voted B, tap to change", "Voting closed".

The ladder opens as a bottom sheet from the rung chip: current row scrolled into view, Escape and a backdrop tap close it, focus returns to the chip.

### 6.3 Wide layout (900px and up)

Three columns inside the viewport, no page scroll: lifelines and their results in a left rail; the stage, QuestionBar, slabs and action bar in the centre; the ladder always visible on the right.

### 6.4 Home

The emblem very large and low-contrast behind the form, with a soft glow; the join form in a stepped card in the foreground. The game's full name appears as live text near the emblem, not only inside the image.

### 6.5 Waiting room, play room and finished view

The giant behind the content. Waiting: the join code very large and roster chips. Finished: the final result.

### 6.6 Presenter view (the room's screen, built in its own slice)

The full stage at presenter type sizes, filling the screen like a TV show: the giant, the spotlight, the lower-third question and slabs, the countdown ring, the ladder always visible, lifelines shown with their used or available state, lifeline results, the locked pick, the reveal, and the final result. While waiting: the join code very large, the player count and roster. No controls, no forms, no host chrome. Fullscreen button, cursor hidden when idle, screen kept awake. It looks like the show, not like a web page.

### 6.7 Host console (the control room, built in its own slice)

A split layout: a live miniature of the presenter stage on one side, the controls on the other (Start, Reveal, Next, End with its confirmation, choosing the contestant, the roster). The host sees what the room sees and has the controls beside it. Same tokens and primitives, bigger buttons, no extra animation.

## 7. Motion (triggers and rules unchanged from v2; targets re-tuned in their own slice)

All motion rules in the earlier motion sections still apply: motion never delays or gates game state; CSS owns every end state; transform, opacity, colour and SVG stroke properties only; no text splitting; reduced motion honoured; nothing flashes more than 3 times per second; animate only on real state changes.

- **Breathing giant:** one slow loop (about 8 seconds), `transform: scale` from 1 to 1.025 with `transform-origin` at the bottom centre, plus a soft glow opacity swell. Defined only inside the `prefers-reduced-motion: no-preference` block. Off when the page is hidden. Off entirely when the player has Save-Data enabled or the image failed to load.
- **Question enter, lock-in, reveal, ladder step, 50:50, lifeline results, final result:** same events and timings budget as v2; the exact choreography is retuned to the new shapes in the motion slice.

## 8. Sound

Unchanged (original or royalty-free only, silent until the first tap, a mute toggle).

## 9. Hooks and contracts that must survive the redesign

The hook contract test, form contract tests and boundary tests are the safety net. Keep emitting: `data-slab` and `data-state` on every slab; `data-stage` values `spotlight`, `numeral`, `question`, `amount`, `countdown-bar`, `final-result`, `final-line`, `final-amount`, `lifeline-result`; `data-ladder-row`; `data-bar` and `data-lifeline` on lifeline results; `data-countup` and its overlay element; `data-seconds-left` and `data-urgent` on the countdown element; `data-phase` on the stage root. New hooks added by this redesign: `data-stage="giant"` and `data-stage="emblem"`.

## 10. Accessibility (non-negotiable)

- Meaning is never carried by colour alone: correct, wrong, selected, locked, removed, used and the current ladder row always have an icon and text.
- Visible focus rings in `saffron`. Tap targets at least 44px.
- Contrast AA or better on every pairing, including on top of the giant backdrop (use the scrim).
- Reduced motion honoured, sound off by default, no more than 3 flashes per second.
- Decorative images and pattern bands are aria-hidden.

## 11. Rules for UI slices

- A UI slice touches presentation files only. Never game logic, server actions, migrations or the safe public-state reader.
- Colours, fonts and spacing come from theme tokens. Raw colour values are allowed only in the token definitions.
- Components render state and never receive more data than they show (no answer, no hint truth, no vote rows). The identifier correctIndex must not appear in any new presentational component.
- The one-screen rule (6.1) is checked on a 360x640, a 360x740 and a 390x844 viewport for every answering state before a UI slice is accepted.
- If a skill's instructions conflict with AGENTS.md, SPEC.md or this file, follow those and report the conflict.

## 12. Art assets

| File | Use | Rules |
|---|---|---|
| `public/art/emblem.svg` or `public/art/emblem.webp` | Home background and brand mark | SVG under 60 KB, or WebP under 150 KB with a transparent background. Original composition: HUMANITIES GIANT appears once in the ring, no repeated or mirrored arc text, no banner across the middle, no ribbon swirl. No external references |
| `public/art/giant.svg` or `.webp` | Play room background | Under 250 KB. Transparent background. Legible as a 20% opacity silhouette |

- SVGs must contain no script elements, no foreignObject, no event handler attributes and no external links. A test enforces this.
- Record the source and licence of anything not drawn in-house in `public/art/CREDITS.md`.
- Patterns are original geometry. Do not trace real textile designs.
- The art loads after the page is usable and is optional: with the image missing or Save-Data on, every screen is complete on plain token backgrounds.

## 13. Private references (not committed, not attached to prompts)

The six reference screenshots (kept outside the repo) were used for layout and hierarchy only: the lower-third question bar above a 2x2 answer grid; a circular countdown with the number inside; a 15-row ladder with a highlighted current row and distinguished milestones; a compact lifelines panel; selected, correct and wrong states shown by fill changes; and the entry screen's centred emblem on a soft glow. We take the arrangement and hierarchy. We do not take the shapes, colours, logo or lighting.