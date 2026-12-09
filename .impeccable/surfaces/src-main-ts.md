---
version: 1
slug: "src-main-ts"
primary_target: "src/main.ts"
related_targets: ["src/style.css","src/dialogs.ts"]
---

# Surface brief: Time Management app shell (all views)

Scope: Operate. Whole-app redesign: new look and new layout. Visitor mode: complete a task (log hours, read the balance).
Audience, job: employee with a weekly target; read ahead/behind at a glance, enter a day in seconds, desktop and phone, offline.
Constraints: no network deps, system fonts only, WCAG AA, keyboard-first dialogs, phone Day view and bottom action bar stay.
Chosen direction: Station Clock, Black Dial (round 4, card 1). Memorable moment: today as a clock dial with the red hand.
Unresolved: none.

## Direction contract
THESIS: Today is a station-clock dial: worked time sweeps as a white arc, the running entry is the red hand. Refuses the stat-card dashboard with a calendar of equal cards.
OWN-WORLD: Matte black dial (#0a0a0a) with white hairline marks, one red hand colour for live and behind, hairline seams not shadows, Helvetica-style sans with tabular numerals; a light white-dial variant inverts it. Recognisable with content removed: a round dial with 16 hour ticks and a single red line.
STORY: The visitor sees the balance and the dial first, understands how far today is toward target, and acts with Start/Stop or Add entry. Week rows below let them check and edit any day.
FIRST VIEWPORT: Left rail (name, scope nav). Top bar: range nav left, Start/Stop and More right. Stage: a ~300px dial for today at left, the balance numeral (96px) with 'behind target through Wed 9 Dec' and totals right; below it the week as a table with hairline white day ribbons and a red dot on today. Primary action Start/Stop top right (bottom bar on phones).
FORM: Station Clock, Black Dial, grounded list position 4 (roll assignment), seed:407c19c4df870086.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
