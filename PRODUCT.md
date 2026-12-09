# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
A general public audience, reaching the hosted site (GitHub Pages) or running their own copy. Typically an employee with a contractual weekly target (default 39:00) who records the hours worked each day and wants to know where their flextime balance stands. Used on desktop at work and on a phone for quick start/stop and day entry.

## Product Purpose
Personal time tracking against a weekly target. The user enters time worked each day; the app shows week, month and year balance (worked + credited − target), carry-over, vacation days left, and the effect of the automatic break rule. Success: the user always knows, at a glance, whether they are ahead of or behind target, and entering a day takes seconds.

## Positioning
Balance-versus-target tracking that is fully private and offline: no server, no accounts, data only in the browser (IndexedDB), installable PWA. Generic trackers (Toggl, Clockify) bill clients or projects through an account; this one answers "how many hours do I owe or have banked" with nothing leaving the device.

## Operating Context
Calendar of Monday-first day cards (week, month, year views); a phone Day view with a week strip and swipe between days. Entries are dated, typed, `HH:MM` 24-hour, same day, non-overlapping; full-day types (Sick, School, Holiday, Vacation) credit the daily target. Data lives per browser/device, with JSON backup/import and one-way CSV export.

## Capabilities and Constraints
- Stack: Vite + vanilla TypeScript; pure logic in `src/calc.ts`, storage in `src/db.ts`, UI in `src/main.ts` and `src/dialogs.ts`.
- Offline PWA with no network dependencies: no external fonts, CDNs, analytics or trackers; everything bundled.
- Phone-first Day view is a core use, not an afterthought.
- Keyboard-first entry must stay fast (type a type's first letter + Enter to save, `700` becomes `07:00`).
- No sync between devices; backup is the user's responsibility.
- Durations are whole minutes; settings changes recalculate the whole history.

## Brand Commitments
Name: "Time Management". Three user-selectable colour themes already ship (Studio, Forest, Midnight) and entry types carry user-chosen colours; both are existing product features to preserve.

## Evidence on Hand
Real functionality documented in `README.md`. No testimonials, usage numbers or press exist; do not fabricate any.

## Product Principles
1. Balance first: the answer to "am I ahead or behind" is always the most prominent thing.
2. Entry in seconds: every input path (keyboard, touch, Start/Stop) is the shortest possible.
3. Private by construction: nothing leaves the device; no feature may require a network or account.
4. Honest numbers: show exact minutes and explain the rules (break, carry-over) rather than hiding them.
5. Works the same on a phone and at a desk, offline.

## Accessibility & Inclusion
Target WCAG AA: sufficient contrast in every theme, full keyboard operation, screen-reader-meaningful labels (progress bars and the day ribbon must not rely on colour alone).
