---
name: pr
description: Check, review, fix and open a pull request for the current Fixer work. Use when asked to open, make or raise a PR, or to get work ready for one.
---

# Open a pull request

The review comes before the PR, so the PR opens with its problems already fixed. Stop once it is open: never merge, and never turn on auto-merge.

## 1. Check

- Look at `git status` and the diff against `main`. If it holds unrelated work, ask what belongs in this PR.
- On `main`, make a branch first, named for the change (`date-field`).
- Run `pnpm format`, then `pnpm verify`. If anything under `src-tauri/` changed, also run `pnpm verify:rust`.
- Fix what fails before going on.
- Commit, staging files by name. Subject: what the change does, in the imperative, no prefix ("Add a date field you can type into or pick from").

## 2. Review

Run the `code-review` skill on the branch, before anything is pushed:

| Change                                                                                           | Level                                |
| ------------------------------------------------------------------------------------------------ | ------------------------------------ |
| Docs, copy or config only                                                                        | skip the review and say so in the PR |
| Small, in one area, saves nothing                                                                | `low`                                |
| Anything else                                                                                    | `medium`                             |
| Writes to the vault, sidecars or index; import; saving, focus or keyboard handling; a large diff | `high`                               |

Never use `max` or `ultra` unless asked.

## 3. Fix

- Fix each finding that should block a merge. If one is wrong, or needs a product decision, leave it and tell the user why.
- Add a test where the logic can be tested (`src/lib`, the Rust core).
- For a UI fix, reproduce the finding's scenario in a browser. Reading the code again is not a check.
- Run the checks from step 1 again and commit the fixes.
- If the fixes changed a lot, review them once more at `low`. Don't loop beyond that.

## 4. Open

If the branch already has a PR, push and update its description where it is now wrong. Otherwise push and run `gh pr create --base main`.

Title: same style as the commit subject. Body, in this order:

```markdown
## What changes

What someone using Fixer will notice, and why. Bullets with a bold lead-in once there are several parts.
Say so if stored files change, or that they don't.

## Worth a look

Only what a reviewer would otherwise miss: a surprising choice, a deliberate difference from
upstream, a deleted file. Leave the section out if there is nothing.

## Testing

- Which checks passed.
- What was tried by hand, where, and with what data.
- What was not tested, plainly. Name the Mac app if it wasn't run there.
```

- Plain, short sentences. Describe behaviour, not a tour of the files.
- No "Generated with" or co-author lines, no emoji.
- Don't describe the review or bugs that were fixed before the PR opened; they never shipped.
- Only claim what was run in this session.

[Jopgood/fixer#6](https://github.com/Jopgood/fixer/pull/6) is a good example, apart from its last line.

## 5. Report

Give the PR link, what the review led you to fix, anything left unfixed, and what still needs trying by hand.
