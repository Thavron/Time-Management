<div align="center">

# Time Management

**Track your working hours and see your balance against a weekly target – right in the browser.**

[![Open online](https://img.shields.io/badge/Open_online-thavron.github.io%2FTime--Management-2563eb?style=for-the-badge)](https://thavron.github.io/Time-Management/)

[![Deploy](https://github.com/Thavron/Time-Management/actions/workflows/deploy.yml/badge.svg)](https://github.com/Thavron/Time-Management/actions/workflows/deploy.yml)
![Vite](https://img.shields.io/badge/Vite-5-646cff?logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-offline-5a0fc8?logo=pwa&logoColor=white)
[![Issues](https://img.shields.io/github/issues/Thavron/Time-Management)](https://github.com/Thavron/Time-Management/issues)

[Features](#features) · [How it works](#how-it-works) · [Rules](#rules) · [Backup](#backup-and-privacy) · [Development](#development) · [Feedback](#questions--feedback)

</div>

## Features

<table>
<tr>
<td width="50%" valign="top">

### Tracking
- Entries with date, type, start and end time (`HH:MM`, no overlaps) and an optional note
- **Start / Stop** a running entry with one button, or **Start earlier** (5, 10, 15, 30, 60 min ago)
- **Station-clock dial:** worked time as an arc, a red hand for a running entry, and a red marker where you reach today's target
- Day, week, month and year views, with a day ribbon per entry
- **Undo** after deleting an entry, a correction or a type
- Optional warning when an entry runs too long

</td>
<td width="50%" valign="top">

### Balance
- Weekly target (default 39:00) split over your working days
- Worked + credited + corrections − target, with **carry-over** and total balance
- A running entry counts up to now in every total and day diff, so "behind target" is live and shrinks as you work
- **Balance corrections:** opening balance, overtime payout
- **Vacation counter:** yearly allowance, used and left
- **Public holidays (NRW)** have no target
- **Automatic break:** 30 min from 6:00 of work, only the shortfall is deducted

</td>
</tr>
<tr>
<td valign="top">

### Types
- Office, Home, Seminar and Pause (timed); Sick, School, Holiday and Vacation (full day)
- Add, rename, recolour, archive and delete your own types

</td>
<td valign="top">

### And more
- Installable **PWA**, works offline
- Mobile: single-day view, swipe between days, touch time pickers
- Large screens: the whole layout scales up with the window (from 1600px wide) and stays centred, so it stays readable on 4K and ultrawide monitors. On desktop the Month view is sized to the window height, so a whole month fits on one screen without scrolling (the totals row is hidden on windows under 800px tall)
- Follows the system light/dark setting
- No sign-up, nothing is uploaded – data stays in your browser

</td>
</tr>
</table>

## How it works

1. **[Open the app](https://thavron.github.io/Time-Management/)** – it starts empty, with a hint on how to begin.
2. **Press Start** when you begin work and **Stop** when you finish, or add an entry by hand.
3. **Check the balance** in the summary panel and switch between Day, Week, Month and Year.
4. **Adjust** the target, working days and break rule in **More → Settings**.
5. **Export a backup** from time to time (**More → Backup**).

Everything is calculated in whole minutes from the stored entries, so changing a setting recalculates the whole history.

## Rules

<details>
<summary>Entries and time input</summary>

- Times are `HH:MM`, 24-hour, same day. Typing `700` becomes `07:00`, `1525` becomes `15:25`.
- In the entry dialog, type the first letter of a type and press **Enter** to save at once; press the letter again to cycle through types that share it.
- Leave **End** empty to start a running entry. It is not counted until it has an end, and it blocks overlapping entries after its start.
- **Start** uses the last type you saved. If the running entry is from an earlier day, or the new one would overlap another, nothing changes and a message explains why.
- Today, the day card and the dial's red marker show **Target at HH:MM** until the target is reached, assuming work starts now (or right after your latest entry ends). It uses the real rules including the automatic break.
- The screen updates by itself every minute, so the dial hand and the target time stay current without any click.

</details>

<details>
<summary>Targets, breaks and holidays</summary>

- Durations in Settings are `H:MM` and may exceed 23 hours (`39:00`). Digits alone are enough (`748` becomes `7:48`).
- The weekly target divided over the working days (default Mon–Fri) gives the daily target (7:48). Non-working days have a target of 0, so work on them is surplus.
- If a day's work is at least 6:00, gaps between entries count toward a 30-minute break. A 10-minute gap means 20 minutes deducted. Both numbers are settings. A **Pause** entry counts like a gap.
- Public holidays of North Rhine-Westphalia are computed for any year and have a target of 0. Vacation on a holiday does not use up the allowance. Turn this off in Settings.
- Full-day types have no times, are the only entry on their day, and credit the daily target.

</details>

<details>
<summary>Carry-over, corrections and vacation</summary>

- Counting starts at the first day of the month of your earliest entry or correction, so time before you started tracking is not a deficit.
- Corrections are `H:MM` amounts with a date and a note. They count from their date on and are part of the JSON backup.
- The vacation counter counts working days with the default **Vacation** type for the viewed year. Set the allowance to 0 to turn it off.

</details>

## Backup and privacy

Data is stored only in your browser (IndexedDB) and is never sent anywhere. Clearing site data deletes it, and it does not sync between devices. Several tabs of the app stay in sync.

- **Export JSON** saves everything as a versioned file. **Import** replaces all data after a confirmation and rejects invalid files without changing anything.
- **Export CSV** downloads every entry as `date,type,start,end,note` for spreadsheets. It is one-way: only the JSON backup can be imported.
- A banner reminds you when the last JSON export is 14 days old (configurable, 0 turns it off).

> [!NOTE]
> The app asks the browser to protect its storage from automatic clearing. The Backup dialog shows whether that worked.

## Development

Vite · vanilla TypeScript · IndexedDB · Vitest. Requires Node.js 18 or newer.

```bash
npm install
npm run dev      # dev server
npm test         # unit tests
npm run build    # type-check and build into dist/
npm run preview  # serve the build (needed to try the offline service worker)
```

> [!TIP]
> The build script sets `--experimental-global-webcrypto` because Node 18 lacks a global `crypto`. Node 20+ does not need it.

| File | Content |
|---|---|
| [`src/calc.ts`](src/calc.ts) | Pure logic: targets, break rule, summaries, validation, time formatting |
| [`src/db.ts`](src/db.ts) | IndexedDB storage, backup export/import, tab sync |
| [`src/timer.ts`](src/timer.ts) | Start/Stop and start-at-a-time logic |
| [`src/device.ts`](src/device.ts) | Device-only settings (backup reminder, in localStorage) |
| [`src/main.ts`](src/main.ts) | Calendar view and boot |
| [`src/dialogs.ts`](src/dialogs.ts) | Entry, settings, types, backup, corrections and menu dialogs |
| [`src/dom.ts`](src/dom.ts) | DOM helper, dialog plumbing, toast |
| [`src/state.ts`](src/state.ts) | Shared UI state |
| `src/*.test.ts` | Tests |

Every push to `main` runs [`deploy.yml`](.github/workflows/deploy.yml): tests, build, then publish `dist/` to GitHub Pages (repo **Settings → Pages → Source: GitHub Actions**). The build uses relative paths (`base: './'`), so it works under the repo sub-path. Design notes: [PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md). Contribution rules: [CLAUDE.md](CLAUDE.md).

## Questions & feedback

Found a bug, have a question or an idea? **[Open an issue](https://github.com/Thavron/Time-Management/issues/new)** – every bit of feedback helps.
