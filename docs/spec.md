# Fixer: photo catalogue app spec

Exported from the living spec on 16 Dec 2026: https://claude.ai/artifact/W2vz5AN8nzA6gF1birAa14

## Overview

Fixer is a Mac app for cataloguing film and digital photography: a local library that records what file names and dates cannot, such as film stock, camera, when a frame was actually shot, trip, people and tags. It runs fully standalone, and syncing between devices is an option you switch on, not a requirement.

The problem it solves: scan files carry the lab’s scan date and a meaningless name (`00022673/…jpg`), so organising them takes a human pass. The app makes that pass fast, keeps the result in one place, and uses AI to suggest tags that a person confirms.

Film and digital share one model and one set of fields. For digital, EXIF supplies camera, lens and capture time. A film scan’s EXIF describes the scanner, so the person sets its film stock, camera, lens and date, usually on the whole import at once. A film stock is what makes a photo film. A shoot (for example a theatre production’s marketing session) or a roll is a collection.

**Goals**

- Set stock, camera, lens and dates once and apply them to many photos
- Tag an import of 36 frames in a few minutes using the keyboard
- Find any frame by structured filters or a plain-language search
- Keep the catalogue usable without the app: metadata also written to standard XMP sidecars

**Non-goals**

- Editing or developing images (Lightroom, Capture One and others already do this)
- Being a backup service
- A browser-based app

## Principles

1. **Local-first.** A library is a vault, a folder the user chooses, that works offline on one machine with no account. Sync is a plug-in layer added later, never a dependency.
2. **Storage-agnostic.** The app does not care whether photos sit on an internal drive, an external SSD, a NAS or iCloud Drive. A sync target is any folder or bucket, so iCloud is one option among several.
3. **Your photos stay ordinary files.** Imports are copied into the vault and keep their original names; Fixer never deletes anything unless you ask, and what you delete can be restored until you delete it for good.
4. **Files are identified by content, not path.** Each original is hashed, so a moved or renamed file is re-linked automatically.
5. **AI proposes, a human confirms.** Every AI tag is stored as a suggestion with its source until accepted, so the catalogue stays trustworthy.
6. **No vendor-specific logic.** Fixer is for anyone: it reads open standards (EXIF, XMP) and never a particular lab's or service's folder or file conventions.
7. **Metadata outlives the app.** Metadata lives in XMP sidecar files beside each photo, which Lightroom, digiKam and others can read.

## Data model

Each photo’s sidecar holds its metadata, indexed in a local SQLite database that can always be rebuilt from the vault. Every photo has the same fields, and only the filled ones show.

| Entity | Key fields | Notes |
| --- | --- | --- |
| Asset | id, content hash, path, original filename, display name, format, width, height, raw EXIF | One original file. Hash (BLAKE3) re-links moved files |
| Photo details | film stock, camera, lens, shot date, date source | From EXIF unless a person set them; a photo with a film stock ignores EXIF for all of them |
| Film stock | maker, name, format (35mm, 120), type (colour negative, B&W, slide), box ISO | Seeded with common stocks, user-editable |
| Camera / lens | maker, model, nickname | Your own kit list |
| Collection | name, kind (shoot, trip, event, project), date range | A frame can sit in several |
| Place | name, filed as a tag under Places (e.g. Places > Boston) | Set per photo; coordinates later |
| Person | name | Linked manually, faces later |
| Tag | name, parent | Hierarchical, e.g. Places > Boston |
| Frame tag | frame, tag, source (human or AI), confidence, status (suggested, accepted, rejected) | Keeps AI suggestions separate until confirmed |
| Rating | favourite, stars 0–5, pick/reject flag, colour label | Per frame |
| Embedding | frame, model, vector | For semantic search (sqlite-vec) |
| Change log | id, device, timestamp, entity, field, value | Local history for undo; never synced |

## Vault, storage and sync

Fixer works like Obsidian: the library is a vault, a folder the user chooses, and everything that matters is an ordinary file inside it. Put the vault in iCloud Drive and multi-device comes from the folder sync, with no Fixer server.

**Vault layout**

```
Fixer Vault/                       local disk, external drive or iCloud Drive
├── 2026/
│   └── 2026-10-19 Press night/     named once at import, never renamed
│       ├── DSC_4812.ARW           original filename, never changed
│       ├── DSC_4812.ARW.xmp       tags, rating, favourite, display name, shoot
│       └── …
└── .fixer/                        vault settings, collections, saved views, sources, records of imports, deletions and reviews
    └── linked/                    sidecars of linked photos, by source and path
```

**Rules**

- **Imports are copied into the vault, unless the folder is linked** (see Linked folders). An option removes the source after a verified copy (useful for Downloads or an SD card)
- **Files and folders are never renamed.** Renaming a photo or a shoot changes its display name only
- **Sidecars are the source of truth.** Each photo’s metadata lives in a standard XMP file beside it, which Lightroom and others can read. A linked photo’s is kept in the vault instead
- **The database is a local index.** Each Mac keeps its SQLite index and thumbnails outside the vault, builds them from the sidecars, and can rebuild them at any time
- **Fixer watches the vault.** Files added, changed or removed by another device or by Finder are picked up and reindexed

**Multi-device**

- Local only for now. A vault in iCloud Drive, Dropbox or on a NAS already works across Macs, because the folder sync carries the photos and sidecars
- Conflicts are rare and small: two devices would have to edit the same photo at once, and only that photo’s sidecar is affected. iCloud conflict copies are detected and merged, or shown to the user
- An iPhone companion would open the same vault through iCloud Drive
- A Fixer sync service, in the style of Obsidian Sync, stays a later option

## Sharing (later)

Fixer is a per-photographer tool, and all catalogue logic stays local; sharing is a later, optional layer that never exposes your iCloud Drive or library. When something is shared, Fixer uploads only those photos to storage it controls.

**Share links (first)**

- Select photos or a collection, get a link, as with WeTransfer or Dropbox
- Upload full-size or web-size copies to object storage (Cloudflare R2), served by a small Worker as a gallery page
- Options: expiry, password, download one or all as a zip
- Proofing: viewers mark favourites or comment, and their picks come back into Fixer as tags (for example a producer choosing poster images)
- Expired links delete their uploads to keep storage costs down

**Shared libraries (much later)**

- Two photographers tag the same photos together
- Needs a hosted sync service with accounts instead of a shared iCloud folder, which is fragile with two writers
- Builds on the change log and sync milestone; the local catalogue works unchanged with sharing off

## Screens and workflows

The core loop is import a folder, describe it once, then go through its photos with the keyboard.

**Inbox**

- A watched Fixer Inbox folder, plus drag and drop onto the app: a new delivery (a WeTransfer download, an SD card dump, a lab’s scans) appears as an untagged batch waiting to be sorted

**Import**

- Point at a folder or card; its photos show by day, all of them ticked, to untick by photo or by day before anything is copied
- A From and To narrow it by when photos were taken, to the day or the minute. A folder imported before starts from its last import
- Fixer never reads a lab's folder names or info files. Film stock, camera, lens and dates are set on the photos after the import, many at a time
- Already-imported files are recognised by hash and skipped, and so are ones deleted before unless the person asks for them
- “Review them afterwards” is ticked to begin with: the new photos then wait in To review (see Review and favourites)

**Sources**

- A source is a folder or card kept in the sidebar, so the next import only brings in what’s new. An import can be kept as one under its options
- Its photos can be looked through before a sync, newest first and a page at a time, and any of them left out. Nothing is copied until it syncs
- It syncs when asked, or automatically when it’s connected and when something in it changes. A sync only adds: emptying the folder never removes anything from the vault
- Each sync goes into folders by the day the photos were taken
- Photos deleted in Fixer stay out of a sync. They can be included for one sync, or picked from a list of what was deleted before: ones in Recently Deleted come back with their tags and rating, ones deleted for good are copied again as new. Fixer can also forget what was deleted, for one source when it is removed or for the whole vault in Settings
- A source has its own setting for whether the photos it brings in wait to be reviewed, on for a new one
- Removing a source keeps every photo it brought in

**Linked folders**

- A folder added as a source can be copied into the vault or left where it is. It can’t be changed afterwards. Photos on memory cards are always copied
- Linked photos can be copied into the vault, one at a time or a whole folder at once, keeping tags, ratings and collections. A source can be switched between copying and linking at any time. Memory cards are always copied
- Photos in a linked folder that were copied into the vault earlier can be replaced with links while the folder is connected. A copy moves to the Mac’s Trash only once its original is found to be identical. Tags, ratings and collections are kept
- For a linked folder Fixer keeps previews, tags and ratings, and writes nothing to the folder. It is not a backup of the originals
- When the folder is not connected its photos stay in the library and can be browsed, searched, tagged and rated. Viewing at full size needs the original
- Originals a cloud service keeps online only are never downloaded without asking. One that has never been downloaded has no preview
- A photo is marked when its original is not connected, online only or not found
- Disconnecting a linked folder hides its photos. Their tags and ratings are kept and come back when the same folder is linked again, unless the person chooses to forget the folder. Then they move to the Mac’s Trash, and photos deleted from it can be added again
- Removing a linked photo only hides it. Its original is deleted one photo at a time from Recently Deleted, after a confirmation. Automatic clear-out and deleting several at once leave linked originals alone

**Splitting a batch into shoots (on hold: not decided yet)**

- A memory card often holds weeks of unrelated photos, so Fixer never assumes one folder is one shoot
- It proposes shoots by gaps in capture time from EXIF (for example a gap of several hours starts a new shoot), refined by location where photos carry GPS and by camera body
- Proposed shoots show as a timeline the person can merge, split or rename before tagging
- Phone photos with no reliable EXIF fall back to file dates, marked as estimated

**Review and favourites**

- Favourite (heart, F) works everywhere, for any photo, outside any workflow
- Any photos can be reviewed: the whole library, a collection, what a filter or search leaves, a selection, or one import. Review starts it, from above the photos or the command menu, and the photos in it are fixed from then on
- In a review each photo is kept (K), removed (X) or skipped (S), with undo (Z). Keeping a photo leaves it as it is
- The review opens as a grid grouped by day, where photos are ticked singly, by the day or all together and decided at once. With none ticked, the arrow keys go from photo to photo and a decision is about the one they are on. It can show only those to decide, kept, removed or skipped
- One by one shows each photo large, and each decision moves on to the next
- Similar groups puts photos that look alike side by side, a group at a time, to tick the ones to keep. The rest are removed, or left for later. The sharpest is marked but never picked for the person, a slider sets how alike photos must be, and photos like no other come last, together. Photos are compared on this Mac
- G goes round the three views, and decisions carry across them
- Removed photos go to Recently Deleted. Skipped ones can be gone back to at the end, and the rest of a review kept in one go
- To review lists every open review and how far it has got. One can be left at any point and carried on later, on any Mac with the vault
- Only the person finishes a review, with Done. Deciding the last photo doesn't: anything can still be changed. With photos undecided or skipped Fixer asks first, and they stay in the library. A finished review can be reopened from the message that says so
- Each decision is saved in the photo’s sidecar

**Present**

- A full-screen, chrome-free show of any collection, shoot or selection, for showing family and friends
- Black background, one photo at a time with a slow fade, an optional caption (display name, place, date, film stock) that fades in, and a quiet position indicator
- Controls appear on mouse move: pause, grid view, AirPlay to an Apple TV, close
- Respects favourites and rejects: by default shows favourites or picks, never rejects
- Opened from anywhere with Cmd+P; arrow keys and Space work as in the viewer

**Grid and loupe**

- Virtualised grid for thousands of thumbnails, with a filter bar
- Filter bar: quick filters that suit the view (Favourites, Untagged, Film…), then a filter menu (⇧F) for tag, place, collection, import, rating, shot date, film stock, camera and lens. Each filter is a chip reading “is”, “is any of” or “is not”, and only values that would narrow the view are offered. Where a photo can have nothing set, the first value is “No tag”, “No collection” and so on. All photos keeps its filters while you look elsewhere; choosing it again clears them. Search takes the bar's place on Cmd+F
- Saved views: filters and a search saved under a name, listed in the sidebar with a count. A saved view shows only its photos; **Edit view** brings up its name and filters, to save or cancel
- Settings show what Fixer keeps for the vault on this Mac (cached pictures, tags of disconnected folders, remembered deletions) and clear each one
- The detail panel says whether a photo is in the vault or linked, which source it came from, its original’s path and when it was imported
- The detail panel on the right can be hidden (Cmd+I, or the button beside the filter button) to give the photos its room. Fixer remembers the choice, and asking to rename or tag a photo brings the panel back
- Loupe for one frame at a time, with shortcuts: arrows to move, 0–5 to rate, P/X to pick or reject, T to tag, C to add to a collection
- Multi-select to apply tags or collections to many frames at once

**Suggestions queue**

- AI suggestions for a batch in one list, grouped by tag, with accept all, reject all or per frame

**Search**

- One box for structured queries (`stock:portra400 place:boston`) and plain language (“red door in the rain”)

**Settings**

- Vault location, remove-source-after-import option, AI on or off, API key stored in the macOS Keychain

## Design and brand

The look borrows from WeTransfer, Dropbox, Linear and Inspect: photos are the only colour, the interface is quiet, warm and spacious, and motion shows what the app is doing.

| Reference | What Fixer takes from it |
| --- | --- |
| WeTransfer | Imagery as the hero, very little chrome, one obvious action per screen; the model for future share galleries |
| Dropbox | Calm, file-centric layouts with generous white space |
| Linear | Keyboard-first, a command menu (Cmd+K), dense lists that still feel calm, polished light and dark themes |
| Inspect | Warm near-black ink and warm greys, one strong accent, a Swiss grotesk with mono uppercase labels, lots of space, and animations that show work happening live |

**Principles**

1. **Photos are the colour.** Neutral warm-grey interface, near-black ink, one accent used only for primary actions and selection. Fixer’s own accent rather than a borrowed one; Moss (#A3B86C), a muted olive green chosen to feel filmic and avoid the orange most AI tools use.
2. **Two typefaces.** A Swiss grotesk for the interface and a monospace in small uppercase for technical metadata: film stock, EXIF, file names. Font licences to check before release.
3. **Space outside, density inside.** Generous margins around the grid, a tight grid of photos within it.
4. **Keyboard-first.** Every action has a shortcut and is reachable from the command menu.
5. **Motion with a job.** Thumbnails fade in as an import runs; AI suggestions arrive with an Inspect-style selection box and typing effect; quick, subtle transitions that honour macOS Reduce Motion.
6. **Dark by default for viewing.** A neutral dark loupe shows colour accurately (and suits the darkroom name), and the whole app is dark by default, with a light theme as an option.

## AI assistance

AI is off by default and opt-in per library; search and grouping run locally, and only tagging calls a cloud model, on downsized previews.

| Feature | Runs | How |
| --- | --- | --- |
| Tag and caption suggestions | Cloud (Claude API) | Send a small preview per frame plus the frame’s context (film stock, collection names, its tags and place); get back tags, a one-line caption and a guessed place |
| Trip and scene grouping | Local | Cluster frames by image embedding and shot date to propose collections |
| Plain-language search | Local | CLIP-style image and text embeddings via ONNX Runtime, stored in sqlite-vec |
| Similar frames and duplicates | Local | Nearest neighbours on embeddings; catches re-scans of the same negative |
| Faces | Local, later | Detect and cluster faces; you name a cluster once |

**Guardrails**

- Suggestions land in the queue with their source and confidence; nothing is written as fact until accepted
- The app shows how many frames a run started in Fixer will send before it starts
- Film stock, camera and dates come from you and the file, not from AI guesses

**MCP server (planned, after digital and iPhone imports are checked)**

- Lets a person use Claude, or another AI app that supports MCP, with their vault on their own plan. Fixer never handles that app's sign-in. It sits alongside the API key and Bedrock options
- Four tools to start: find photos, look at a photo, list existing tags, suggest tags. Suggestions land in the queue; nothing can be applied, renamed, moved or deleted
- Off by default, with a clear switch, because previews, dates, collections and tags go to whichever AI app is connected. File names and paths are never sent
- The AI app chooses photos as it goes, so Fixer shows a running count of photos sent and stops at a limit per session
- Small images first: a photo is sent at 512px, and the 1024px copy only when the AI app asks for a closer look. Dates, collections and tags narrow the list before any photo is sent
- Starts with a trial on about 20 photos in a test vault, comparing tag quality and usage at 512px and 1024px
- Later: send one photo from a burst and suggest the same tags for the rest, once similar frames exists

## Architecture and stack

Tauri 2 with a Rust core and a React front end: a small native app, and real Rust work in the parts that need speed.

![Architecture: photos and their tags live in the vault; the index stays on each Mac](architecture.png)

Everything above the dashed boxes works offline on one machine. Every edit is written to the photo’s sidecar in the vault; the SQLite index and thumbnails stay on each Mac.

**Candidate libraries (to confirm during the skeleton milestone)**

- Rust: `rusqlite` + `sqlite-vec` (catalogue and vectors), `blake3` (hashing), `image` and `fast_image_resize` (thumbnails), an EXIF/XMP crate, `notify` (watch folders), `ort` (ONNX Runtime for embeddings), `reqwest` + `tokio` (Claude API)
- HEIC and RAW decoding for phone and digital photos: `libheif` and `libraw` bindings, needed from the start, since digital and phone photos are in scope
- UI: React, TypeScript, Vite, TanStack Virtual (grid), TanStack Query; thumbnails served through a Tauri custom protocol rather than base64

## Build plan

The first usable version is milestones 1–3: a standalone catalogue you can tag your existing scans with. AI and sync come after, on top of a change log that exists from day one.

1. **Skeleton.** Tauri app, create or open a library, import a folder, hashing, thumbnails, virtualised grid. Create a vault; every edit written to the photo’s sidecar.
2. **Photo metadata.** One set of fields for film and digital, film stock / camera / lens lists, editing many photos at once, shot-date handling.
3. **Tagging workflow.** Starts with a design pass: restyle the existing screens to match the mockups. Then loupe with shortcuts, ratings, tags, collections, filter bar, XMP sidecar export.
4. **AI suggestions.** Claude vision tagging per batch and the suggestions queue.
5. **Local search.** Embeddings, plain-language search, similar frames and duplicate detection.
6. **Sync.** Watch the vault for changes made by iCloud Drive or Finder, reindex, handle conflict copies; test a vault shared by two Macs.
7. **Later.** Share links with proofing, iPhone companion for browsing and quick tagging, duplicate finder and clean-up, shared libraries, faces, map view, an MCP server (see AI assistance), a Fixer sync service in the style of Obsidian Sync.

## Decisions

| Question | Decision |
| --- | --- |
| Film or digital | Both, in one library; one set of fields, with film stock as an optional extra |
| Library mode | A vault, Obsidian style: imports are copied into a folder the user chooses (local, external drive or iCloud Drive) |
| Platforms | Mac only to start |
| iPhone companion | Planned; opens the same vault through iCloud Drive |
| A negative scanned twice | Two separate frames for now; a duplicate finder and clean-up comes later |

Also decided (16 Dec):

- **Files are never renamed.** The original filename is stored and kept; renaming in Fixer changes a display name in the catalogue only
- **Tags over folders.** Organisation lives in tags, collections and shoots, not in folder structure
- **Open source.** AGPL-3.0: free to use, change and share, and anyone who shares a changed version or runs one as an online service has to offer its users the code
- **Later:** file conversion, video and Live Photos, final typefaces (direction: a bold, heavy sans in the style of modern SaaS products)
- **Domain:** still open; fixer domains look taken, so a variant (for example getfixer.app or fixer.photos) or another name

## Open questions

- [ ] A domain for Fixer, only if it is released publicly (fixer.io is taken; fixer.photos or getfixer.app are options)
- [ ] Brand details: the two typefaces (accent decided: Moss #A3B86C)
- [ ] The app's own look on shadcn: Fixer should not feel like a shadcn copy, but should make full use of its tools. Compare the newer style presets (Nova and Mira first) with the current New York, and consider our own component registry
- [ ] Whether a batch should open on tagging or on review by its kind, and whether people can choose their own review keys
- [ ] How SD card and phone imports are split into shoots
