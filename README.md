# Trigger List

**Remember what matters. Clear your mind. Focus on what comes next.**

Trigger List is an Obsidian plugin that helps you recall unfinished business, capture commitments, and decide what to do next. You can plan several steps ahead and keep future actions out of your daily task list until they become relevant.

[Getting started](#getting-started) · [Commands](#commands-and-hotkeys) · [Concept](#the-concept) · [Use cases](#use-cases) · [Views](#three-views-one-system) · [Controls](#controls) · [Markdown format](#markdown-format)

## Getting started

Requires Obsidian 1.5.0 or later. The interface and starter categories use Russian when Obsidian is set to Russian and English otherwise. A new list starts with [the full set of starter categories](CATEGORIES.md) and no tasks.

1. Download `main.js`, `manifest.json`, and `styles.css` from the same GitHub release. For a source checkout, run `npm run build` with Node.js 22 or later to generate `main.js`. No dependency installation is required.
2. Put the three files in `<vault>/.obsidian/plugins/trigger-list/`. Restart Obsidian and enable **Trigger List** under **Settings → Community plugins**.
3. Run **Trigger List: Open Trigger List** from the command palette. Choose **Recall** to review the starter categories or **+ Task** to capture a single task.

### Local data and privacy

Trigger List works offline without an account, telemetry, or external services. On first use it looks for `Trigger List.md` or the [legacy filename](src/model.js#L127). If neither exists, it checks Markdown notes in the vault for a renamed task block before creating a new note. If multiple candidates contain task data, resolve the conflict before saving.

The plugin stores tasks, categories, and map positions in the note. Keep the HTML comments intact when editing by hand. They preserve task IDs, order, dates, and dependencies. All future steps are visible in the source note. Vault sync and backups are under your control.

### Building and testing

Run `npm run check` to rebuild and run the tests. Run `npm run release` to repeat these checks and stage the three GitHub release assets in `dist/<version>/`. Use the exact manifest version as the release tag, without a leading `v`.

The mind map uses [Cytoscape.js](https://js.cytoscape.org/) under the MIT license. See [third-party notices](THIRD_PARTY_NOTICES.txt) and [vendor details](vendor/README.md).

Build before running `npm test` separately. The interface tests load the generated `main.js` and use a small DOM harness with a mock Obsidian API. The map tests run Cytoscape.js in headless mode. Visual checks in Obsidian and on a physical phone are still pending.

## Commands and hotkeys

Open the command palette and search for `Trigger List`. You can start a review or capture a task while working in any note.

| Command | What it does |
| --- | --- |
| `Trigger List: Open Trigger List` | Open the workspace or switch to its existing tab. |
| `Trigger List: Recall` | Start a [guided review](#recall-mode) without opening the board. |
| `Trigger List: Add task` | Open the form for a single task. |
| `Trigger List: Open task note` | Open the Markdown note that stores your tasks and categories. |
| `Trigger List: Export a copy of the list` | Create and open a separate Markdown snapshot of the full list. |
| `Trigger List: Undo last change` | Reverse the last change made through the plugin in this session. |

These commands have no default shortcuts. To [assign a hotkey](https://obsidian.md/help/hotkeys), open **Settings → Hotkeys**, search for `Trigger List`, and select **+** next to a command. Press your preferred key combination and select **Save**.

## The concept

A typical to-do list starts with a task you already know you need to do. Trigger List starts one step earlier by asking **“What might I be forgetting?”**

Imagine you've checked off every task on your list. During a review, you reach **Personal Life → Promises** and remember you promised to recommend a book to your friend Maya. The category was empty, but seeing its name brought that promise back to mind. Once you've sent the recommendation, the category stays there for your next review.

You don't need to know every detail in advance. **Write down the first concrete action.** If you remember the cover but can’t recall the title, “Find the book I promised to recommend to Maya” might be enough. Once you have it in your hands, you may remember the chapter Maya would love and the passage you wanted to share. Often, taking the first step brings the rest to mind.

A trigger is a cue that brings something to your attention. A category can help you remember a commitment. Completing a task can reveal the next step. A date can bring a plan back into view when it's time to act.

### How much should you write down?

**One action you can take now is usually enough.** Add one or two follow-up steps if you might forget them, especially when there's a wait between actions. Leave out the details that will be obvious once you start.

| Situation | Too much detail | Just enough |
| --- | --- | --- |
| Recommend a book | Walk to the shelf → Find the book → Read the title → Open the chat → Type the title → Send | Find the book I promised to recommend to Maya |
| Arrange a repair | Find the plumber's number → Open the phone app → Dial → Ask for a quote → Check email → Forward the quote → Wait for approval → Book the visit | Ask the plumber for a quote → Forward it to the landlord when it arrives → Book the visit after approval |

In the second example, the quote and the approval might arrive days apart. Those are the points where a reminder can help you pick up where you left off.

### Context triggers

Review the areas of your life and see what comes to mind. Even an empty category can prompt a useful question.

- **Health → Healthcare → Dentist** — When was my last checkup?
- **Personal Life → Promises** — What did I promise someone I'd do?
- **Personal Life → Home / Cottage → Repairs** — What have I been putting off fixing?
- **Work → Projects → Unresolved Issues** — Is anyone waiting for my input?

### Action triggers

Completing a task can reveal one or more next steps. For example, you might plan a room renovation like this.

- Prepare the walls
  - Install electrical wiring
  - Install plumbing
    - Inspect the plumbing connections

Once you mark **Prepare the walls** complete, both installation tasks appear in Kanban and Outline. The inspection stays hidden until you finish the plumbing. You can preview the whole sequence in Mind map.

### Time triggers

Use **Show from** to choose when a task should appear. For example, after a dental checkup, you could record a task to book your next appointment and set it to appear in six months.

The task stays in its chosen column. If it also depends on a previous step, it appears in your active list once the date has arrived and that step is complete.

### Why four Kanban columns?

Recall brings up a mix of promises, ideas, and things you're waiting for. If they all sit in one list, you have to sort them out in your head every time you look for something to do. The four columns let you make that decision once and revisit it when something changes.

**A category tells you what a task relates to. A column tells you what you've decided to do about it.** Two tasks can both belong to **Personal Life → Home / Cottage → Repairs** and need very different kinds of attention.

| Column | Ask yourself | How to use it |
| --- | --- | --- |
| **Do today** | What will I make time for today? | Choose a short list that fits the time you actually have. Put the first thing you want to tackle at the top. |
| **To do** | What have I committed to doing? | Keep actions here that you intend to take but haven't chosen for today. Come back here when you have room in your day. |
| **Think about** | Do I want to do this at all? | Keep an idea here while you weigh your options. Write down the question you need to answer. You can decide to drop it. |
| **Waiting** | Whose turn is it, or what needs to happen first? | Record the person or event you're waiting for. Add a note about when to follow up so you can put it out of mind until your next review. |

**A card can start in any column and skip any of the others.** For example, “Should I replace the kitchen tap?” might start in **Think about**. You decide to repair it instead and rename the card “Get a quote from the plumber.” It goes into **To do**. On the morning you plan to call, move it to **Do today**. After the call, move it to **Waiting** while the plumber prepares the quote.

When the quote arrives, check off the card. If the price gives you pause, “Is the repair worth it?” might be your next question for **Think about**. You can complete a card in any column, so there's no need for a separate **Done** column. Use **Show completed** to review finished work.

## Recall mode

Select **Recall** in the toolbar or run **Trigger List: Recall** from the command palette to review your categories one at a time. The session follows the first three levels of the tree in order, including empty categories, regardless of your current filters.

1. **Health**
2. **Health → Healthcare**
3. **Health → Healthcare → Dentist**
4. **Health → Healthcare → Checkup**

Type a task and press Enter or select **Add task**. Each task is saved immediately in **To do** under the current category. Add as many as you like, or leave the field empty and select **Next** to skip a prompt. Use **Back** to revisit a category and **Finish** to see how many tasks you added.

Closing the session keeps saved tasks. The next session starts at the beginning.

## The workflow

1. **Recall** — Walk through your areas of responsibility.
2. **Capture** — Write down anything that comes to mind.
3. **Decide** — Choose what to do with each item.
4. **Act** — Work on the steps available to you.
5. **Review** — Revisit open commitments and look for anything you missed.

## Use cases

### Clear your mind

When you feel overwhelmed, open **Recall** and walk through your categories. Record tasks, ideas, and promises as you remember them. Leave decisions about priorities for a second pass.

### Perform a weekly review

Scan each area of your life, including branches with no open tasks. Check what you're waiting for, revisit undecided items, and show deferred tasks to see what's coming up.

### Capture a thought

Add a task as soon as it occurs to you. If you're unsure where it belongs, leave the category blank and organize it later.

### Decide what to do next

After Recall, review the new cards in **To do**. Use the [four Kanban questions](#why-four-kanban-columns) to decide which cards to move. An idea you captured during the review can go straight to **Think about** without becoming a commitment.

### Plan your day

Move the tasks you intend to tackle today into **Do today**. Arrange them in the order you want to work on them.

### Plan a multi-step project

While the details are fresh, add the actions that should follow each step. Put independent actions side by side under the same predecessor so they become available together.

### Defer a task

If a trip is months away, set **Show from** on your packing task to two weeks before departure. It will appear in your chosen column when it's time to prepare.

### Track delegated work

After requesting a quote, move the task to **Waiting** and record who owes you a reply in the task notes. Review the column periodically to decide when to follow up.

### See the bigger picture

Open Mind map to explore your responsibilities and planned actions. Collapse familiar branches and focus on an area you haven't reviewed recently.

### Resume after a break

Filter by the relevant category and show completed tasks to see where you left off. Check the next available action and preview later steps in Mind map.

## Three views, one system

| View | When to use it |
| --- | --- |
| **Mind map** | Explore areas of your life and visualize future actions. |
| **Outline** | Review categories systematically and organize tasks within them. |
| **Kanban** | Decide what to do, prioritize tasks, and plan your day. |

All three views share the same tasks and categories. A change you make in one view carries over to the others.

## Controls

### Tasks and categories

- Select **+ Task** to use the current category filter, or select **+** beside a category or column to start there. Type any part of a category path and choose a suggestion with the arrow keys and Enter. Escape closes the list. Leave the field blank for **No category**.
- Select a title to edit the task. Check the box to complete it. Card colors indicate status across views. Red means **Do today**, yellow **To do**, green **Think about**, and blue **Waiting**. Completed tasks use a neutral color.
- Open **Filters** to search titles, notes, and category paths. Selecting a category includes all its subcategories. Use **Show categories** to display paths on cards and **Show completed** to review finished tasks.
- Choose **⋯ → + Category** to add a category under the filtered branch. In Outline, select **⋯** beside a category to rename, move, or delete it. Deleting a category moves its tasks and subcategories up one level.
- Choose **⋯ → Undo** to reverse up to 50 changes in the current session. Editing the source note directly clears this history. Use the Obsidian editor to undo manual edits.

### Card order and mobile gestures

Drag a card above or below another card. In Kanban, dropping it in an empty part of a column moves it to the end. In Outline, reorder cards within a category. For keyboard control, focus a card with Tab and press Alt+↑ or Alt+↓. The order persists across restarts. Card animations respect the system setting for reduced motion.

On a phone, swipe to scroll the board or hold a card for about 0.4 seconds and drag it to the highlighted position. Hold it near an edge to scroll. You can also tap the title, expand **Card order**, and choose a position in the selected column. To delete a task on mobile, open its editor.

Install the plugin files on each device. A symbolic link to a folder on your Mac will only work on that Mac.

### Dates and dependencies

In **Start date**, set **Show from** to a local calendar date. The board checks for a new day every 30 seconds and when you return to the app. Enable **Show deferred** to edit a future date or clear it. Each column's calendar badge counts unfinished deferred tasks matching the search and category filter.

Under **Next steps**, select **+ Next step**. Each step starts in **To do** and inherits its predecessor's category. You can change its category, column, notes, and start date. Nest steps to create a sequence or add siblings for parallel actions. The **Waiting** column is independent of these dependencies.

The `↳ N` badge counts all follow-up steps. Reopening a task hides its successors in Kanban and Outline while preserving their completion states. **Deleting a task also deletes every step that depends on it.** Removing a step in the editor removes its branch when you save.

### Mind map

Drag the background to pan and drag nodes to reposition them. Scroll, pinch, or use **−** and **+** to zoom. **Fit** brings the whole visible map into view. Select **?** for help. The note stores node positions, while the current view remembers pan and zoom for the session.

Select a node on the map or in the sidebar list to see its details. Double-click or double-tap to edit. Collapsing a category also hides follow-up steps in other categories. Arrows link each step to its predecessor. The sidebar shows the step's own category.

Dashed borders and ◷ mark steps waiting for earlier actions. You can edit these steps before they become available. Toggle **Planned triggers** to hide them. Future dates still follow **Show deferred**. The map can show completed predecessors and steps from other categories to explain a dependency.

## Markdown format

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

## Design philosophy

- **Free your mind.** Write down commitments so you can stop rehearsing them.
- **Protect your attention.** Keep future steps out of your daily list until you can act on them.
- **Make remembering easier.** Keep useful prompts even when their categories are empty.
- **Plan ahead.** Capture follow-up actions while you still have the context.
- **Stay flexible.** Adapt the category tree to your own life and workflow.
- **Own your data.** Keep your tasks in a readable Markdown file in your Obsidian vault.

---

## Author and license

Trigger List is developed by [Maxim Perfilev](mailto:extead@gmail.com) and released under the [MIT License](LICENSE).
