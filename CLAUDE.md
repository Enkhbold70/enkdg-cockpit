# EnkDG Cockpit

Personal local dashboard and command center (EnkDG = Enkhbold Digital). Read `docs/SPEC.md` before changing it.

- Node 24 runs the TypeScript directly: no build step, no npm dependencies. Use only erasable TypeScript syntax
  and `.ts` import extensions.
- Phase 1 is read-only. EnkDG reads `C:\dev\.claude\state`, `.claude\tools`, `C:\dev\TicketLogs`, git and the
  existing scripts; it never writes there. New write actions go through the command registry in a later phase.
- Server binds to 127.0.0.1 only and checks Host and Origin; every POST needs the per-launch token.
- The web page renders data with `textContent` only; never build HTML from data.
- A reader that cannot read its source reports an `error`; it never shows an empty list instead.
- Run `npm test` after changes in `server/`. Tests use temporary folders, never the real state.
- UI text, code and docs in English.
