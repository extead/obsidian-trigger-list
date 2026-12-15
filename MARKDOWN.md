# Trigger List Markdown format

[Back to Trigger List](README.md)

Choose **⋯ → Open note** to edit the source. Keep frontmatter and other text outside the marked block. The plugin preserves that text and reloads manual edits after a short delay.

```markdown
<!-- trigger-list:start -->
- **Work**
  - **Projects**
    - [ ] Prepare the presentation #tl/today
      > Show the team on Friday
    - [ ] Get a reply from the client #tl/waiting
- **Home**
  - [ ] Buy a lamp #tl/todo
  - [x] Pay the internet bill #tl/todo
<!-- trigger-list:end -->
```

- Indent each level with two spaces or one tab. Categories are list items with optional bold formatting. Tasks use `[ ]` or `[x]` and belong at the top level or under a category. Use indented `>` lines for notes.
- End a title with `#tl/today`, `#tl/todo`, `#tl/think`, or `#tl/waiting`. The default is `#tl/todo`.
- The plugin generates IDs and order numbers for new items. Keep existing comments such as `<!-- tl:step-id order:1 after:previous-id start:2026-12-08 -->`. Each step can reference one existing predecessor. Cycles are invalid.
- Node coordinates use `pos:x,y`. The map center uses `<!-- tl:map layout:mindmap-v1 pos:x,y -->`. Use **Undo** to reverse position changes.

If the block contains unsupported text, fix it before saving through the plugin. If the note changes during a save, wait for the board to reload and retry. When moving or renaming the note in Obsidian, keep only one active task block in the vault. Your sync service handles conflicts between devices.

**⋯ → Export a copy** creates a separate snapshot with readable status labels. Changes to that copy do not sync back. The plugin leaves legacy `data.json` files untouched and does not import their contents.
