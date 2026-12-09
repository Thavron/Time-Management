# Time Management

A personal time-tracking web app. You enter the time you worked each day, and it shows your week and month balance against a weekly target. It runs entirely in the browser: no server, no accounts, and it works offline once loaded (PWA).

## Features

- **Progress bars:** a summary panel above the calendar shows the balance of the viewed period large, with a bar for worked + credited against the target and a plain-words note (ahead of, behind or on target; for a period that is still running it adds "through <today>" and the card reads **Target to date**, because the target counts only up to today). **Total balance** is the emphasised card. Every day card and every day in the phone's week strip has its own thin bar: blue while under the target, green once reached, full when there is no target but time was worked. Each day card also has a **day ribbon**: a 06:00–22:00 line with every entry as a segment in its type's colour (a running entry is striped and reaches to now; a full-day entry fills the line; time outside 06:00–22:00 is clipped). Entries in the list carry a dot in their type's colour.
- **Layout:** a left rail holds the name and the Day/Week/Month/Year scopes; the top bar holds prev/next/today and the actions. **Start/Stop** and **Start earlier** sit top right; Corrections, Settings, Types and Backup are behind **More**. On phones the rail becomes a row of scope buttons on top and the actions form a bar fixed at the bottom of the screen, within thumb reach.
- **Dial:** above the summary, a station-clock dial shows one day (the selected day, or today): the hours 06:00–22:00 run around the face, worked time is a white arc, a running entry adds a red hand at the current time and the dial shows how long it has run, a dashed red arc leads to the time the day's target is reached, and the centre shows the day's total against its target.
- **Week table and month cards:** the week is a table, one row per day (entries as chips, a 06:00–22:00 ribbon, worked, target and difference; today has a red dot, non-working days are dimmed). The month is a Monday-first grid of day cards. Both have prev/next/today navigation.
- **Mobile:** on screens up to 760 px wide the day cards form a single column, the bar with prev/next sticks to the top, the week table drops its ribbon and target columns, and inputs and buttons are larger for touch. On touch screens the start and end of an entry use the device's time picker instead of typing. A **Day** view (the default on phones) shows one day at a time: a strip of the week to jump between days (with each day's total), the day's entries, a large **Add entry** button and the week summary. Swipe left or right to go to the next or previous day. The Day button is hidden on wide screens.
- **Entries:** a date, a type, and a start and end time (`HH:MM`, 24-hour, same day, no overlaps). Typing `700` becomes `07:00`, `1525` becomes `15:25`. The date field shows the date spelled out under it (e.g. "Wed 9 December 2026"). Press Enter in the dialog to save. A new entry starts on the type list: type the first letter of a type (e.g. `v` for Vacation) and press Enter to save it at once; press the letter again to cycle through types that share it, e.g. `h` for Home and Holiday. Leave **End** empty to start an entry that is still running: it is highlighted on its card (`09:00–… running`) and not counted yet. Edit it later to set the end time. A running entry blocks overlapping entries after its start. Each entry can have an optional note (up to 200 characters), shown on its card. Deleting an entry, a correction or a type asks nothing but shows an **Undo** button for 8 seconds. With no entries yet, a short hint explains how to start.
- **Start/Stop:** the **Start** button in the header creates a running entry for today starting now, using the last type you saved (or the first timed type). While an entry is running the button reads **Stop** and sets its end to now. If the running entry is from an earlier day, or the new entry would overlap another, a message explains and nothing changes; edit the entry instead.
- **End-of-day forecast:** while an entry is running today, the day card shows **Target at HH:MM**: the time you reach the day's target if you do not stop. It uses the real rules, so the automatic break is included and the time shifts when the break threshold is crossed. Once the target is met it reads **Target reached**. There is no forecast without a running entry, on days without a target (non-working days, public holidays), on full-day entries, or when the target cannot be met before midnight. It is calculated when the screen is drawn, not every minute.
- **Start earlier:** the **Start earlier** button (shown while nothing is running) opens a small dialog to start the running entry at a time in the past: quick buttons for 5, 10, 15, 30 or 60 minutes ago, or type the time. It uses the same type as **Start**, and rejects a start in the future or one that overlaps another entry.
- **Running too long:** in Settings, **Warn when an entry runs longer than (H:MM)** (default `0:00` = off). Once a running entry passes that time, a banner above the calendar offers to edit it, and, if the browser allows notifications (asked when you save the setting), a system notification appears once per entry. It is checked every minute while the app is open and when you return to it; a closed app cannot notify, because there is no server.
- **Backup reminder:** a banner appears when the last JSON export is 14 days old or more (**Back up now** / **Later**, which hides it until tomorrow). Change the number of days, or 0 to turn it off, in the Backup dialog; this is a setting of this device (localStorage), not part of the backup. Before the first export the clock starts the day this version first runs. Only **Export JSON** counts, not CSV.
- **Balance corrections:** the **Corrections** button lists manual changes to the balance, each with a date, an amount (`H:MM`, digits alone are enough: `230` becomes `2:30`) and a note: add (e.g. an opening balance) or deduct (e.g. an overtime payout). They count from their date on, appear in the cards (**Corrections**), the year view, carry-over and total balance, and on the day card. Counting starts at the first day of the month of your earliest entry or correction. They are part of the JSON backup (older backups without them import fine); the CSV export lists only entries.
- **Pause:** a timed type for breaks. It is not work, and the time between work entries counts toward the automatic break, so a 30-minute Pause between two entries means no deduction. Databases from older versions get the Pause type added automatically; archive it to hide it.
- **Types:** Office, Home, Seminar and Pause (timed), and Sick, School, Holiday and Vacation (full day). Full-day types have no times, are the only entry on their day, and credit the daily target. You can add, rename, recolour, archive and delete types; each type has a colour picker (types without a chosen colour, e.g. from older backups, get a stable automatic one, and the colour is part of the backup); a type that has entries can only be renamed or archived, and its full-day flag is locked.
- **Targets:** durations in Settings are typed as `H:MM` (digits alone are enough, `748` becomes `7:48`, as for clock times) and may exceed 23 hours (e.g. `39:00`). Weekly target (default 39:00) divided over the working days (default Mon–Fri) gives the daily target (7:48). Non-working days have a target of 0, so work on them is surplus.
- **Public holidays (NRW):** the statutory holidays of North Rhine-Westphalia (New Year's Day, Good Friday, Easter Monday, Labour Day, Ascension Day, Whit Monday, Corpus Christi, German Unity Day, All Saints' Day, Christmas Day, Boxing Day) are computed for any year. On such a day the target is 0, like a non-working day: the card is dimmed and shows the holiday's name, and work on it is surplus. The weekly target is not reduced by hand; the daily target stays the same on the other days. Vacation on a holiday does not use up the vacation allowance. Turn it off in Settings (**Public holidays (NRW) have no target**); it is on by default, so existing history is recalculated. The setting is part of the backup.
- **Automatic break:** if a day's work is at least 6:00, gaps between entries count toward a 30-minute break. Only the shortfall is deducted, so no gap means 30 minutes off, a 10-minute gap means 20 off. The 30 minutes and the 6:00 threshold are settings.
- **Year view:** a table of the 12 months of a year (worked, credited, target, balance) with a running balance, and the year totals in the cards. Click a month to open it.
- **Carry-over:** the cards show the balance carried in from before the viewed week, month or year, and the total balance (carry-over + balance). Counting starts at the first day of the month of your earliest entry (or correction), so time before you started tracking is not a deficit, and months before that are empty in the year view.
- **Vacation counter:** set the vacation days per year in Settings (0 turns it off). A card shows the Vacation entries used this year, the allowance, and the days left (or over). Only working days count, so Vacation on a weekend does not use up the allowance. It counts the type with id `vacation` (the default Vacation type), so a type you delete or recreate under another name is not counted. The year shown is the year of the viewed period.
- **Balance:** worked + credited + corrections − target, for the viewed week or month. For the current period the target counts only up to today.
- **Look:** one design that follows the system light/dark setting: a black dial with a red hand in dark mode, a white dial in light mode. There is no theme setting.
- **CSV export:** Backup → **Export CSV** downloads every entry as `date,type,start,end,note` (oldest first, type by name, times `HH:MM`, empty for full-day and running entries) for spreadsheets. It is one-way: only the JSON backup can be imported. A note starting with `=`, `+`, `-` or `@` gets a leading `'` so spreadsheets do not run it as a formula.
- **Backup:** export all data as a versioned JSON file, and import it again (replaces everything, after a confirmation, and rejects invalid files without changing anything). The Backup dialog also shows whether the browser has marked the storage as protected from automatic clearing (the app asks for this on start).

Everything is calculated in whole minutes from the stored entries, so changing a setting recalculates the whole history.

## Data and privacy

Data is stored only in this browser (IndexedDB). It is never sent anywhere. Clearing site data deletes it, and it does not sync between devices, so use **Backup → Export** regularly. Several tabs of the app stay in sync.

## Development

Requires Node.js 18 or newer.

```bash
npm install
npm run dev      # dev server
npm test         # unit tests (calculations, import validation, time input, dialogs)
npm run build    # type-check and build static files into dist/
npm run preview  # serve the built app (needed to try the offline service worker)
```

The build script sets `--experimental-global-webcrypto` because Node 18 lacks a global `crypto`; it is not needed on Node 20+.

The output in `dist/` is plain static files and can be hosted anywhere.

### Deployment

Every push to `main` runs `.github/workflows/deploy.yml`: tests, build, then publish `dist/` to GitHub Pages at https://thavron.github.io/Time-Management/. One-time setup: repo **Settings → Pages → Source: GitHub Actions**. The build uses relative paths (`base: './'`), so it works under the repo sub-path.

### Code layout

- `src/calc.ts`: pure logic (targets, progress, break rule, summaries, validation, time formatting).
- `src/db.ts`: IndexedDB storage, backup export/import, tab sync.
- `src/timer.ts`: Start/Stop and start-at-a-time logic.
- `src/device.ts`: device-only settings (backup reminder, in localStorage).
- `src/main.ts`: calendar view and boot.
- `src/dialogs.ts`: entry, settings, types, backup, corrections and menu dialogs.
- `src/dom.ts`: DOM helper `h`, dialog plumbing, toast.
- `src/state.ts`: shared UI state.
- `src/*.test.ts`: tests.

## Contributing rules

See [CLAUDE.md](CLAUDE.md): never work on `main`, use `feature/` and `fix/` branches, delete a branch after its pull request is completed, and keep this README up to date.
