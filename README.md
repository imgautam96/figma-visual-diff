# Figma Visual Diff

**See every change an AI agent made to your Figma frame, marked on the canvas. The ones it didn't tell you about come first.**

![A dashboard in Figma with three amber highlights, next to a list titled 3 to check](assets/hero.png)

*The check first view. This demo screen has 25 changes. I left 3 out of the agent's report on purpose, and those are the 3 it shows.*

## Why

Ask an agent for 20 changes to a frame and you get a long chat reply. You then switch between the chat and Figma, hunting for each one. If the agent changed something it didn't mention, you may never notice.

This skill duplicates your frame, lets the agent edit the copy, then compares the two layer by layer. The result is drawn in your Figma file:

- **Numbered highlights** on the edited frame, down to the exact word that changed.
- **A change list** beside it, with old and new values. Each title links to its layer.
- **Check first:** after an agent edits your frame, you start with only the changes it didn't report. Ask for the rest when you want them.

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

**See every change, not only the ones to check**

> Show me all the changes

The full view lists unreported changes first, then content and structure, then styling.

**Compare two frames you already have**

> What changed between [frame link] and [frame link]?

This shows every change. There's no agent report to check in this case, so nothing is marked as unreported. On a big page, ask for content and structure only to leave styling out.

**Clear the highlights**

> Clear the highlights on [frame link]

You can also delete the "Change highlights" and "Change list" layers yourself.

## Reading the highlights

| Mark | Meaning |
|---|---|
| Amber, such as "was “14”", "Corner radius was 12" or "not reported" | The agent didn't report this. Check it first |
| Blue | Content or component edited |
| Green | Added or shown |
| Red line | Removed or hidden |
| Purple | Moved |
| Grey dashed outline or grey band | Styling or spacing |

The check first view shows only the amber marks. Blue, green, red, purple and grey appear in the full view, or when there's no agent report.

Some settings change without changing how the frame looks. These are counted at the bottom of the list, not drawn.

<details>
<summary>See the same screen with all 25 changes</summary>

<img src="assets/all-changes.png" alt="The same dashboard with all 25 changes numbered and highlighted">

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
- Checks which layers and kinds of change were reported, not whether the report is right. A typo inside a reported text edit isn't marked.
- Doesn't report renamed layers, or token swaps where the value stays the same.
- Layers that are deleted and rebuilt show as removed and added.
- Ranks changes by type. It doesn't judge whether a change is good.
- Tested on one large real page so far (about 12,900 px tall). Other big or messy files may still trip it up.

## Contributing

Bug reports from real files help most. Open an [issue](../../issues) with what changed, what the diff showed and which agent you used. Please don't share client work; a small frame that shows the problem is enough.

Ideas for what's next: keep or undo single changes, token swap detection, better matching for rebuilt frames.

## Licence

[MIT](LICENSE)
