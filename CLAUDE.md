# Project rules

## Git workflow
- Never work on `main`. Do not commit, edit or push there. Check the current branch before changing anything.
- New feature: create a new branch with the `feature/` prefix (e.g. `feature/csv-export`).
- Fixing something: create a new branch with the `fix/` prefix (e.g. `fix/overlap-check`).
- One branch per feature or fix. Branch from an up-to-date `main`.
- Always delete the branch once its pull request is completed (merged or closed): delete it on GitHub (`git push origin --delete <branch>`) and locally (`git branch -d <branch>`), then switch back to `main` and pull.

## Documentation
- Keep `README.md` up to date. Any change to features, behaviour, setup, commands or rules must update the README in the same branch.

## Project facts
- Personal time-tracking web app: no server, no accounts, data in IndexedDB, offline PWA.
- Stack: Vite + vanilla TypeScript. Commands: `npm run dev`, `npm test`, `npm run build`.
- Logic lives in `src/calc.ts` (pure, tested), storage in `src/db.ts`, UI in `src/main.ts`.
- Remote: `origin` (GitHub, over SSH). Commits only when asked.
