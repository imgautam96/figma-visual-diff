---
name: figma-visual-diff
description: Highlights what changed between a Figma frame and its edited duplicate, on the canvas. Use when asked to edit a Figma frame and show the changes, or to compare two frames, diff, or clear highlights.
---

# Figma visual diff

Marks every change between a "before" frame and an "after" frame directly on the Figma canvas, and places a numbered change list beside it. The most important changes come first: edits the agent did not report, then content and structure, then styling.

Needs the Figma connector with `use_figma`. Load the `figma-use` skill first, plus `figma-generate-design` when you will also edit the design. Pass `skillNames` as those skills instruct.

## Pick the workflow

- **"Make these changes and show me the diff"**: workflow A.
- **"What changed between these two frames?"**: workflow B.
- **"Clear the highlights"**: workflow C.

## How to run the scripts

Each file in `scripts/` defines one async function. Read the file, paste it **unchanged** as the `code` of a `use_figma` call, and add a last line that calls it. Do not shorten, reformat or rewrite `visual-diff.js`: it was tested as it is. It is about 34,000 characters, which fits in one call. Read all of it before pasting.

## Workflow A: edit, then show the diff

1. **Prepare.** Paste `scripts/prepare.js`, then:
   `return await prepareDiff({ before: 'BEFORE_ID' });`
   This duplicates the frame beside the original and pairs every layer with its copy. Keep the returned `after` id. Never edit the original.
2. **Edit** only the duplicate. Keep the ids of the layers you change. Edit layers in place. Do not delete a layer and recreate it, because that shows as removed and added.
3. **Report.** Paste `scripts/report-changes.js`, then:
   ```js
   return await reportChanges({ after: 'AFTER_ID', changes: [
     { id: 'LAYER_ID', kinds: ['text'] },
     { id: 'LAYER_ID', kinds: ['style', 'layout'] },
     { id: 'NEW_LAYER_ID' }
   ] });
   ```
   - `kinds` can be `text`, `style`, `layout` or `structure`. Leave it out to cover everything about that layer.
   - Use the id from the duplicate. For a removed layer, use its id from the **before** frame.
   - **Build this list from what the person asked for and what you are about to tell them, never from the diff.** The diff checks your account of the work. Copying its results here would hide the mistakes it exists to catch.
4. **Diff.** Paste `scripts/visual-diff.js`, then:
   `return await visualDiff({ after: 'AFTER_ID' });`
5. **Check** with one screenshot, taken in `use_figma` so the highlights show:
   `const n = await figma.getNodeByIdAsync('AFTER_ID'); await n.screenshot({ contentsOnly: false }); return n.id;`
   Do not use the `get_screenshot` tool for this. It leaves the highlights out.

## Workflow B: compare two existing frames

1. Get both ids from the links or page. If it is unclear which frame is the original, ask.
2. Paste `scripts/visual-diff.js`, then:
   `return await visualDiff({ before: 'BEFORE_ID', after: 'AFTER_ID' });`

There is no agent report here, so nothing appears under "Check these first". Say so if it matters.

If the person wants a list without anything drawn in the file, add `draw: false`.

## Workflow C: clear

Paste `scripts/visual-diff.js`, then `return await visualDiff({ after: 'AFTER_ID', clear: true });`

People can also delete "Change highlights (delete to clear)" and "Change list" by hand. Running the diff again replaces the old highlights.

## What to tell the person

- Give the number of changes, and link to the after frame.
- **Lead with anything marked `[CHECK]`.** These are changes made without being reported. Say what each one is and offer to undo it. Do not explain them away, and do not add them to the report afterwards to clear the warning.
- Use the same numbers as the canvas.
- Point out likely mistakes such as typos, changed figures or reversed meanings, even when they are listed under content or styling. The script ranks changes by type, and does not judge them.
- With 0 changes, nothing is drawn. Say the frames match.

## Limits

- It compares two frames, not version history.
- Layer renames and token swaps that keep the same value are not reported.
- Without workflow A's pairing, layers are matched by name and content, so a heavily rebuilt frame can show as removed and added.
- If a font is not available, the whole text layer is outlined instead of the exact word.
- When text and styling change on the same layer, the whole layer is outlined and the list gives the details.
- There is no keep or revert for single changes yet.
- `crowdedBadges` above 0 means some numbers overlap content. The change list is still complete.
