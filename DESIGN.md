---
name: Time Management
description: A station-clock dial for today, a red hand for live and behind, hairline seams on a matte dial.
colors:
  dial-black: "#0a0a0a"
  dial-black-card: "#131313"
  dial-black-soft: "#1d1d1d"
  dial-black-line: "#2c2c2c"
  dial-black-text: "#f2f2f2"
  dial-black-muted: "#a0a0a0"
  hand-red-on-black: "#ff4a3d"
  dial-white: "#ebebe8"
  dial-white-card: "#ffffff"
  dial-white-soft: "#deded9"
  dial-white-line: "#cdcdc8"
  dial-white-text: "#0a0a0a"
  dial-white-muted: "#55554f"
  hand-red: "#d71f14"
  ahead-green: "#176b49"
  ahead-green-on-black: "#6fd6a0"
  behind-red: "#c4190f"
  behind-red-on-black: "#ff6b5e"
  warn-amber: "#a85a00"
  warn-amber-on-black: "#f0a14b"
typography:
  display:
    fontFamily: "Helvetica Neue, Helvetica, Arial, system-ui, sans-serif"
    fontSize: "5.5rem"
    fontWeight: 300
    lineHeight: 0.95
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Helvetica Neue, Helvetica, Arial, system-ui, sans-serif"
    fontSize: "1.3rem"
    fontWeight: 700
  title:
    fontFamily: "Helvetica Neue, Helvetica, Arial, system-ui, sans-serif"
    fontSize: "1.4rem"
    fontWeight: 500
  body:
    fontFamily: "Helvetica Neue, Helvetica, Arial, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
  label:
    fontFamily: "Helvetica Neue, Helvetica, Arial, system-ui, sans-serif"
    fontSize: "0.8rem"
    fontWeight: 600
    letterSpacing: "0.02em"
rounded:
  base: "6px"
  dialog: "8px"
  pill: "99px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "20px"
  xl: "28px"
components:
  button-default:
    backgroundColor: "{colors.dial-white-card}"
    textColor: "{colors.dial-white-text}"
    rounded: "{rounded.base}"
    padding: "7px 14px"
  button-primary:
    backgroundColor: "{colors.dial-white-text}"
    textColor: "{colors.dial-white}"
    rounded: "{rounded.base}"
    padding: "7px 14px"
  button-timer-on:
    backgroundColor: "{colors.hand-red}"
    textColor: "{colors.dial-white-card}"
    rounded: "{rounded.base}"
    padding: "7px 14px"
  entry-chip:
    textColor: "{colors.dial-white-text}"
    rounded: "{rounded.pill}"
    padding: "3px 8px 3px 20px"
  input:
    backgroundColor: "{colors.dial-white}"
    textColor: "{colors.dial-white-text}"
    rounded: "{rounded.base}"
    padding: "8px 10px"
  dialog:
    backgroundColor: "{colors.dial-white-card}"
    textColor: "{colors.dial-white-text}"
    rounded: "{rounded.dialog}"
    padding: "20px"
---

# Design System: Time Management

## Overview

**Creative North Star: "The Black Dial"**

Today is a station clock. Worked time sweeps around a round face as a solid arc, and the running entry is the red hand. Everything else is a matte surface divided by hairlines: no card shadows, no tints, no decoration that is not a mark on a dial. The system follows the OS: black dial in dark mode, white dial in light mode, with the same structure in both.

The type is the system Helvetica-style sans (no web fonts, the app is an offline PWA) with tabular numerals everywhere. The balance numeral is oversized and light; supporting figures are medium. Hierarchy comes from size and weight steps, not from colour.

Recognisable with content removed: a round dial with 16 hour ticks and one red line.

**Key Characteristics:**
- One red (hand) carries two meanings only: live and behind/target.
- Hairline 1px seams in place of boxes and shadows.
- Dial is hand-drawn SVG, 320 viewBox, 06:00 at top, 06:00 to 22:00 around the face.
- Tabular numerals on the whole body.
- One design that follows system light/dark by swapping the same tokens; there is no theme setting.

## Colors

A matte neutral dial, white marks, and one red hand. Palette is applied as CSS custom properties (`--bg`, `--card`, `--text`, `--muted`, `--line`, `--soft`, `--accent`, `--pos`, `--neg`, `--warn`) so light and dark swap values.

### Primary
- **Hand Red** (hand-red on white dial, hand-red-on-black on black dial): the running entry, the live arc, the target-to-now dashed arc, the hub, today markers, focus rings and the active timer button. Never decoration.

### Neutral
- **Dial Black / Dial White** (dial-black, dial-white): page background.
- **Card faces** (dial-black-card, dial-white-card): dial face, dialogs, the phone bottom bar, month day cells.
- **Soft** (dial-black-soft, dial-white-soft): hover fill, progress track, ribbon track.
- **Line** (dial-black-line, dial-white-line): every hairline seam.
- **Text and Muted**: main text; secondary labels, weekday names, ticks and sub-captions.

### Status
- **Ahead Green, Behind Red, Warn Amber** (with on-black variants): balance sign (`.pos`/`.neg`), full progress bars, warning banners. Status is never conveyed by colour alone; figures carry a sign.

### Named Rules
**The One Hand Rule.** The accent colour marks only what is live or off-target. If something is red and not live or behind, it is wrong.

**The Primary Is Ink Rule.** Primary buttons and selected states fill with the text colour (`--text` on `--bg`), not with the accent. The accent appears on a button only when the timer is running.

## Typography

**Display Font:** Helvetica Neue (with Helvetica, Arial, system-ui, sans-serif)
**Body Font:** same stack
**Label/Mono Font:** none; tabular numerals via `font-variant-numeric: tabular-nums` on `body`.

**Character:** One neutral grotesque, used at one extreme (a 5.5rem light balance numeral) and otherwise small and quiet. System stack only, because the app is offline.

### Hierarchy
- **Display** (300, 5.5rem / 3.4rem on phone, line-height .95, -0.03em): the balance numeral.
- **Headline** (700, 1.3rem; dialog titles; key total 1.5rem 700): dialog h2, key summary figure.
- **Title** (500, 1.4rem): week row day numbers, month day numbers, dial total (44px SVG, 500).
- **Body** (400, 1rem): entries, forms, copy.
- **Label** (600, .8rem, .02em): table heads, dialog section heads. Sentence case, never uppercase.

### Named Rules
**The Tabular Rule.** Every figure is tabular; columns of hours must align.

## Layout

A left rail (196px: name, scope nav) and a main column (max 1180px, centred in the space beside the rail, 20px / 32px padding). Layout sizes are rem-based; on large screens the root font size steps up (112.5% from 1600px, 137.5% from 2000px, 175% from 2600px, 225% from 3400px) and the column cap widens (1440px at 2000px, 1600px at 2600px), so everything scales together. Top bar: range nav at the left, Start/Stop and More at the right. The stage below is a two-column grid: the dial (up to 300px) and the balance numeral with a row of totals; the week table follows. Spacing steps in use: 4, 8, 12, 20, 28px. Totals are laid out as an auto-fit row of hairline-topped figures (min 120px).

Week is a table: day cell, entry chips, a 240px day ribbon, then right-aligned figures. Month is a 7-column grid of 6px-gapped day cells that fills the window height on desktop (dial and numeral shrink with viewport height; the totals row is hidden under 800px tall; the grid keeps a 26rem minimum and scrolls only below that); Year is a table.

At 760px and below the rail becomes a top strip with row scope buttons, the top bar sticks, Start/Stop and More move to a fixed bottom bar (safe-area aware), the stage stacks to one column with a 250px dial, the week hides the target, ribbon and one figure column, month collapses to a single column, and touch targets reach 42-44px.

## Elevation & Depth

Flat by default. Depth is a 1px hairline seam, not a shadow; surfaces differ only by the card/bg step. Shadows exist only on overlays that float above the page: the dialog (`0 20px 50px rgba(0,0,0,.35)`) and the toast (`0 8px 24px rgba(0,0,0,.35)`), with a 55% black backdrop on the dialog.

### Named Rules
**The Hairline Rule.** Separate with a 1px `--line` border or a `--text` border for emphasis (table head, key figure). No shadow on anything that sits in the page flow.

## Shapes

Interaction chrome has a restrained 6px radius (`--radius`); dialogs 8px. Entry chips are fully pill-shaped (99px) with a 7px round dot in the entry type's user-chosen colour. The today marker is an 8px round dot. The dial is a circle. Day cells that are off are dashed-border and transparent. Everything else is a straight hairline.

## Components

### Buttons
- **Shape:** 6px radius, 1px `--line` border, 7px / 14px padding (phone min-height 42px).
- **Default:** card fill, text colour; hover only darkens the border to `--text`.
- **Primary and selected:** ink fill (`--text`) with `--bg` text, weight 600.
- **Ghost:** transparent, muted text; hover soft fill.
- **Timer on:** accent fill with `--on-accent` text: the red hand is running.
- **Focus:** 2px accent outline, 2px offset.

### Entry chips
Pill, 1px line border, transparent fill; dot colour is the entry type. Running chip: accent border, weight 600. Note and type in muted small text.

### Inputs
6px radius, 1px line, `--bg` fill, text colour; 16px font on phone so iOS does not zoom.

### Dialogs
8px radius, 20px padding, card fill, 1px line border, soft overlay shadow; sticky action row at the bottom of long forms.

### Dial (signature)
Round card face (r154) with a 1px line; 16 hour ticks (major ticks in text colour at 3px, minor muted at 1.5px) and two-digit hour numbers around the rim, 06:00 at top. Worked time is a 14px solid arc in text colour; a running entry is a dashed accent arc; a full-day entry is a 30%-opacity full circle; the remaining-to-target path is a dashed accent arc from now to the target time. The running hand is a 3px accent line with a counter-tail and a hub. Centre text: total (44px 500), "of target" (muted), and "+h:mm running" in accent.

### Day ribbon
10px track (06:00-22:00) with 25% hairline divisions; worked segments are hatched ink stripes (2px on, 1px off), full-day is a 30% fill, running is a hatched accent diagonal with an accent outline. Hidden from screen readers; figures carry the meaning.

### Navigation
Rail scope buttons: left-aligned, transparent; selected = ink fill. On phone they sit in a row. Week/day strip buttons show weekday and number with a 4px progress bar; selected inverts to ink.

### Progress bars
4px track in `--soft`, ink fill, green when full.

## Do's and Don'ts

### Do:
- **Do** use `--accent` only for live, running, or behind-target marks.
- **Do** separate with 1px `--line` hairlines; emphasise with a `--text` hairline.
- **Do** fill primary and selected controls with ink (`--text` on `--bg`).
- **Do** keep numerals tabular and show exact figures with signs next to colour.
- **Do** draw new marks inside the dial's geometry (16 ticks, 06:00 at top) when extending it.
- **Do** change light and dark by swapping the token set only.

### Don't:
- **Don't** add shadows to in-flow surfaces; only floating overlays (dialog, toast) have one.
- **Don't** introduce a second accent or fill cards with tint.
- **Don't** load web fonts or external assets; the app is offline.
- **Don't** use colour alone to convey ahead/behind or progress.
- **Don't** return to the stat-card dashboard: no grid of equal boxed cards for the headline figure.
