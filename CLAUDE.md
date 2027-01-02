# Fixer

Fixer is an open-source Mac app for cataloguing film and digital photography. It works like Obsidian: the library is a **vault**, a folder the user chooses, and everything that matters is an ordinary file inside it. Organisation lives in tags, collections, favourites and ratings, with AI suggesting tags that a person confirms.

Read these before starting any task:

- `docs/spec.md` — the full spec (export of the living doc). The live version is https://claude.ai/artifact/W2vz5AN8nzA6gF1birAa14 and wins if they disagree.
- `docs/architecture.png` — how the parts fit together.
- `docs/design/` — mockup screenshots and their HTML source. Live canvas: https://claude.ai/artifact/Mj97KgvegiaZ8gjuzkDHsg

## Stack

- Tauri 2, Rust core, React + TypeScript + Vite front end
- SQLite (`rusqlite`) as a local, rebuildable index; `sqlite-vec` later for search
- Mac only for now
- Package manager for the front end: pnpm (change here if a different one is chosen)
- Front end: Tailwind v4, shadcn/ui (new-york, `radix-ui`), lucide icons, TanStack Router (file routes, hash history), Query, Hotkeys, Store and Virtual, zod for search params, Vitest

## Front-end conventions

Run `pnpm format` (Prettier) and `pnpm verify` (format check, typecheck, tests, build) before committing.

```
src/
├── main.tsx            entry: query client + router
├── routes/             TanStack Router file routes; routeTree.gen.ts is generated, commit it
├── components/
│   ├── ui/             shadcn components, plus missing primitives written in the same style
│   └── <area>/         app components built on ui/ (app, browser, detail, kit, ai, present)
├── hooks/              use-*.ts: one hook per file, composes stores, queries and actions
├── lib/
│   ├── api/            the data access layer: one file per domain, Tauri `invoke` calls,
│   │                   queryOptions, query/mutation hooks and their cache updates
│   └── *.ts            pure logic (filters, tags, formatting, layout); tested with Vitest
├── stores/             TanStack Store for client state: vault, selection, ui, activity
└── test/               test fixtures
```

- Filenames are kebab-case; exports are named, never default.
- A `.tsx` file exports one component. shadcn files that compose one component from parts are the exception. Helpers, constants and types that other files need go in `lib/`.
- Components don't call `invoke` or `listen` directly; they use a hook from `lib/api/` or `hooks/`.
- Server state lives in TanStack Query only; don't copy it into component state. Mutations update or invalidate the cache themselves. Errors go to a toast through the query client unless a query sets `meta: { quiet: true }`.
- State the URL should hold (current view, quick filter, filter, search, suggestion group) lives in the route: path params and zod-validated search params. Selection, the loupe and open dialogs live in `stores/`.
- Selection is by asset id, never by grid position.
- Every shortcut is defined once in `lib/shortcuts.ts` and registered with TanStack Hotkeys. Every action is also in the ⌘K menu (`hooks/use-commands.ts`). Dialogs and Present mode use an exclusive `HotkeysProvider` scope.
- Use shadcn components and Tailwind theme tokens (`bg-panel`, `text-muted-foreground`, `border-border`, `text-primary`), not hex values or global element CSS. Add a shadcn component by copying it from the new-york-v4 registry into `components/ui/` and adapting its imports.
- Comments say what the code can't: a constraint, a format, a rule, a reason. Describe behaviour once, where it lives, not on every wrapper it passes through. No comment that restates a name.

## Rust core conventions

Run `pnpm verify:rust` (fmt, clippy with warnings as errors, tests) before committing Rust changes.

```
src-tauri/src/
├── lib.rs              app setup and the command list (`handler()`), nothing else
├── commands/           #[tauri::command] wrappers, one file per area: parse args, call Library, return
│   └── contract_tests  every command called by name with the page's JSON (mock runtime)
├── library/            `Library` = Vault + Index + Cache: the operations (import, sources, edits, deleting, sync, suggest)
├── vault/              the files that are the truth: vault, sidecar, edits, suggestions, collections, sources, kit, history
├── index/              the rebuildable SQLite index, asset rows and the thumbnail/preview cache
├── media/              file kinds and EXIF; ImageIO on macOS (`imageio.rs`), a stand-in elsewhere
├── ai/                 settings, models and prices, Keychain, request, client, answer parsing
├── auto_sync.rs        syncs the sources set to sync by themselves
└── *.rs                small shared pieces: error, dates, tags, content_hash, trash, state, menu, recent_vaults
```

- Layers only call downward: commands → library → vault / index / media / ai. Commands hold no logic.
- One error type, `error::Error`, with `Result<T>` everywhere. It reaches the page as its message, so messages are written for people.
- Use enums for anything with a fixed set of values (date source, suggestion kind and status). Kinds that come from files keep an `Other(String)` so unknown values survive a round trip.
- Every edit goes through `Library::update_sidecar`: write the sidecar first, then reindex from it. Never write the index alone.
- A command that changes photos returns them as the index now has them, and the page puts those in its cache. What an edit does is written once, in Rust.
- File and SQLite work runs on a blocking thread (`on_library`), never on the async runtime or the main thread.
- macOS-only code (ImageIO, Keychain) sits behind `#[cfg(target_os = "macos")]`, so the core builds and tests on any OS. Tests that need ImageIO are marked the same way.
- Tests live beside the code (`mod tests`); shared fixtures are in `library::test_support` and `tests/fixtures/`.
- Doc comments follow the front-end rule: what the name can't say, once, where the behaviour lives. Command wrappers need none.

## Pull requests

- For a UI fix, reproduce the problem in a browser or the Mac app. Reading the code again is not a check.
- Review most closely, and tell the reviewer about, changes to: vault, sidecar or index writes; import; saving; focus or keyboard handling.
- In the description, say what was tried by hand and where, what was not tested, and whether stored files change.

## Rules that must not be broken

1. **Never rename or move a user's photo after import.** The original filename is kept forever. Renaming in Fixer changes a _display name_ stored in metadata only. Import folders are named once at import and never renamed.
2. **Never delete anything** unless the user explicitly asks. Deleting a photo hides it in Recently Deleted, from where it can be restored. Its file only leaves the vault when the user deletes it for good, has set Recently Deleted to clear out, or replaces a copy with a link to an identical original, and then goes to the Mac's Trash.
3. **Sidecars are the source of truth.** Each photo's metadata (tags, rating, favourite, display name, collection membership) lives in a standard XMP sidecar beside it (`DSC_4812.ARW.xmp`). A linked photo's sidecar is in the vault, under `.fixer/linked/<source-id>/`, never beside the original. The SQLite database is an index built from sidecars and must be rebuildable from the vault alone.
4. **The index lives outside the vault**, per Mac (e.g. `~/Library/Application Support/Fixer/<vault-id>/`). Never write the database or thumbnails into the vault, which may be synced by iCloud Drive.
5. **Imports copy into the vault, unless the person links the folder.** Removing the source is an opt-in setting and only happens after a verified copy (hash match). Fixer never writes to a linked folder. It deletes a linked original only one at a time, when the person confirms it, never through a bulk delete or the automatic clear-out.
6. **AI proposes, people confirm.** AI tags are stored as suggestions with source and confidence until accepted. AI is off by default and never sees anything unless enabled.
7. Fixer must keep working fully offline with AI off.
8. **No vendor-specific logic.** Fixer is a general photo DAM for anyone. It never detects or parses a particular lab's, scanner's or service's folder names, file names or info files. It reads open standards only (EXIF, XMP); everything else the user enters or chooses.

## Vault layout

```
Fixer Vault/
├── 2026/
│   └── 2026-10-19 Press night/
│       ├── DSC_4812.ARW
│       ├── DSC_4812.ARW.xmp
│       └── …
└── .fixer/            vault settings, collection, saved view and source definitions, records of imports, deletions and reviews
    └── linked/        sidecars of linked photos, by source and path
```

## Out of scope for now — do not build

- **First-step modes** (a batch opening on tagging or on review by its kind) and shortcut presets — on hold, not decided.
- **Splitting imports into shoots** by time gap — on hold. For now one import = one batch; a source's syncs are split by day taken.
- Video and Live Photos (skip on import, report the count), file conversion, sharing, sync services, iPhone app, faces, map view.

## Build order

1. **Skeleton:** Tauri app, create/open a vault, import a folder (copy, hash, EXIF, thumbnails), virtualised grid, sidecar written on every edit.
2. **Metadata:** one set of fields for every photo, film stock / camera / lens lists, shot-date handling. Camera, lens and date come from EXIF; a photo with a film stock is a scan, so its EXIF is the scanner's and is ignored.
3. **Tagging workflow:** first a design pass that brings the existing screens (sidebar, header, grid, detail panel) in line with `docs/design/`, then build the viewer with keyboard shortcuts, favourites, star ratings, tags, collections, filter bar, Present mode (Cmd+P).
4. **AI suggestions:** Claude vision tagging per batch + suggestions review.
5. **Local search:** embeddings, plain-language search, similar frames.
6. **Multi-device:** watch the vault for external changes (iCloud Drive), reindex, handle iCloud conflict copies.

Work one milestone at a time. Write tests for the Rust core (vault, sidecar read/write, import, index rebuild) as you go.

## Design

Follow the mockups in `docs/design/`. Linear-like: dense but calm, small type, icon-led.

- Dark by default; light theme optional
- Background `#0B0B0C`, panels `#121214`, borders `#1F1F22` / `#26262A`
- Text `#F2F2F3`, secondary `#8A8A8F`
- Accent **Moss `#A3B86C`** — primary buttons (with `#0B0B0C` text), favourites, ratings, selection, AI suggestion outlines. Use it sparingly; photos are the colour.
- Type: Inter for UI (13px body, 12px labels, bold headings), JetBrains Mono for filenames and EXIF. Final typefaces undecided; direction is a bold, heavy sans.
- Keyboard-first: every action has a shortcut and is in a Cmd+K command menu
- Motion only with a purpose (import progress, AI suggestions arriving); honour macOS Reduce Motion

`docs/design/mockup-source/*.dc.html` are design-canvas sources: read them for layout, spacing, copy and colours, but don't copy their markup or runtime into the app.
