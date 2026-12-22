# Figma Visual Diff

**See every change an AI agent made to your Figma frame, marked on the canvas. The ones it didn't tell you about come first.**

![A dashboard in Figma with 25 numbered highlights, next to a change list that starts with three unreported changes](assets/hero.png)

*A demo screen with 25 changes. I left 3 out of the agent's report on purpose, to test that the skill catches them.*

## Why

Ask an agent for 20 changes to a frame and you get a long chat reply. You then switch between the chat and Figma, hunting for each one. If the agent changed something it didn't mention, you may never notice.

This skill duplicates your frame, lets the agent edit the copy, then compares the two layer by layer. The result is drawn in your Figma file:

- **Numbered highlights** on the edited frame, down to the exact word that changed.
- **A change list** beside it, with old and new values. Each title links to its layer.
- **Priority order:** changes the agent didn't report, then content and structure, then styling.

Your original frame isn't edited.

## Requirements

- An AI agent that supports skills and is connected to [Figma's remote MCP server](https://developers.figma.com/docs/figma-mcp-server/). The desktop server can't write to the canvas.
- A Figma Professional, Education, Organization or Enterprise plan, with edit access to the file.
- A Full seat to use it on files outside your drafts.

These are Figma's rules for agents that write to the canvas, checked in December 2026. Figma says this is free during beta and will become a paid feature. See [Figma's docs](https://developers.figma.com/docs/figma-mcp-server/) for the current terms.

| Agent | Status |
|---|---|
| Claude app | Tested, full flow |
| Claude Code, Codex, Cursor | Should work, not tested yet. [Tell me how it goes](../../issues) |

## Install

**1. Connect Figma**

- **Claude app:** add the Figma connector.
- **Claude Code:** `claude plugin install figma@claude-plugins-official`
- **Cursor:** type `/add-plugin figma` in the agent chat.
- **Other agents:** add the MCP server `https://mcp.figma.com/mcp`.

**2. Add the skill**

*Claude app:* download `figma-visual-diff.zip` from [Releases](../../releases) and upload it in **Customize > Skills**.

*Claude Code, Codex, Cursor and others:*

```bash
npx skills add imgautam96/figma-visual-diff
```

Add `-g` to use it in all your projects.

## Use

**Edit a frame and see the changes**

> Make these changes to [Figma frame link] and show me the visual diff: …

**Compare two frames you already have**

> What changed between [frame link] and [frame link]?

There's no agent report to check in this case, so nothing is marked as unreported.

**Clear the highlights**

> Clear the highlights on [frame link]

You can also delete the "Change highlights" and "Change list" layers yourself.

## Reading the highlights

| Mark | Meaning |
|---|---|
| Amber, "was …" or "not reported" | The agent didn't report this. Check it first |
| Blue | Content or component edited |
| Green | Added or shown |
| Red line | Removed or hidden |
| Purple | Moved |
| Grey dashed outline or grey band | Styling or spacing |

<details>
<summary>See the full change list</summary>

<img src="assets/change-list.png" width="440" alt="Change list with 25 changes: 3 to check first, 8 content and structure, 14 styling">

</details>

## How it works

1. `prepare.js` duplicates the frame and links every layer to its copy.
2. The agent edits the copy, then `report-changes.js` records what it says it changed.
3. `visual-diff.js` compares the two frames and draws the result. Anything different that isn't in the report is marked as unreported.

The report comes from the agent, so an agent that copies the diff into its report would hide its own mistakes. The skill tells it not to.

Everything runs through Figma's own MCP server. The scripts make no network requests. They store small hidden tags on the duplicate's layers so they can be matched to the original.

## Limits

- Compares two frames, not version history.
- You can't keep or undo single changes from the diff.
- Doesn't report renamed layers, or token swaps where the value stays the same.
- Layers that are deleted and rebuilt show as removed and added.
- Ranks changes by type. It doesn't judge whether a change is good.
- Not yet tested on large, messy production files.

## Contributing

Bug reports from real files help most. Open an [issue](../../issues) with what changed, what the diff showed and which agent you used. Please don't share client work; a small frame that shows the problem is enough.

Ideas for what's next: keep or undo single changes, token swap detection, better matching for rebuilt frames.

## Licence

[MIT](LICENSE)
