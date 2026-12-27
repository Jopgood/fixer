# Fixer

A Mac app for cataloguing film and digital photography.

Drop in a folder of photos — a lab's scans, a WeTransfer delivery, a memory card — and Fixer copies it into your vault, reads what it can, and helps you tag, favourite and find every frame. AI can suggest tags; you decide what sticks.

- **Your files stay yours.** Photos keep their original names. Tags live in standard XMP sidecar files next to each photo, so other apps can read them too.
- **A vault, like Obsidian.** Keep it on your Mac, an external drive or iCloud Drive.
- **Made for film too.** Rolls, film stocks, cameras and shot dates are first-class.
- **Works offline.** AI is optional and off by default.

Status: early development. See `docs/spec.md` for the plan.

## Install

Fixer needs macOS 14 or later on a Mac with Apple silicon.

1. Download the disk image from the [latest release](https://github.com/Jopgood/fixer/releases/latest), open it and drag Fixer to Applications.
2. Open Fixer. macOS stops it, because it isn't notarised by Apple yet.
3. Go to System Settings > Privacy & Security, scroll down and choose **Open Anyway**.

Fixer then keeps itself up to date: it downloads new versions from GitHub and installs them when it restarts. You can turn this off in Settings.

## Release

1. Set the new version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, and merge it.
2. Push a matching tag, such as `v0.2.0`. GitHub builds that commit and, once its checks on `main` have passed, drafts a release with the disk image and the signed update.
3. Try the disk image, and edit the draft's notes: its bullet points are what people see in Fixer.
4. Publish the draft. Installed copies are offered it from then on.

Updates are signed. The public key is `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`; the private key and its password are the repository secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Keep a copy of both somewhere safe: installed copies only accept updates signed with that key.

Fixer is open source under the [AGPL-3.0](LICENSE).
