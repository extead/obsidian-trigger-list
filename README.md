# Trigger List

**What might I be forgetting?**

You’ve checked off every task on your list. Then you see **Personal Life → Promises** and remember you promised Maya a book recommendation. That category was empty. Just seeing its name helped you remember.

In **Recall**, Trigger List walks you through [90 customizable categories](CATEGORIES.md) one at a time. Capture the first action that comes to mind, then decide what deserves your attention today.

Plan your day in **Kanban**, explore a project in **Mind map**, or review a category in **Outline**. All three views share one Markdown note in your vault. Trigger List works offline and requires no account.

## Getting started

1. In Obsidian 1.5.0 or later, open **Settings → Community plugins → Browse**. Search for [Trigger List](https://community.obsidian.md/plugins/trigger-list), install it, and select **Enable**.
2. Open the command palette and run **Trigger List: Recall**. You can start from any note.
3. When you reach **Health → Healthcare → Dentist**, ask yourself when you last had a checkup. If it’s time, type “Call the dentist” and press Enter. Otherwise, select **Next**.
4. Close Recall and run **Trigger List: Open Trigger List**. Your new task is already in **To do**. If you plan to call today, drag it to **Do today**.

Already know what you need to do? Run **Trigger List: Add task** to capture it directly.

[How it works](#the-concept) · [Recall](#recall-mode) · [Views](#three-views-one-system) · [Use cases](#use-cases) · [Controls](#controls) · [Commands](#commands-and-hotkeys) · [Your data](#local-data-and-privacy)

## The concept

A trigger is a cue that brings something to your attention. Three kinds of triggers help you remember what to do and when.

### Context triggers

A category gives you a starting point for a question. Try these during your next review.

- **Personal Life → Promises** — What did I promise someone I’d do?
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

### How much should you write down?

**One action you can take now is usually enough.** If you remember the book cover but can’t recall the title, start with “Find the book I promised to recommend to Maya.” Once you have it in your hands, you may remember the passage you wanted to share.

You don’t need to plan every detail in advance. Add one or two follow-up steps if you might forget them, especially when there's a wait between actions. Leave out the details that will be obvious once you start.

| Situation | Too much detail | Just enough |
| --- | --- | --- |
| Recommend a book | Walk to the shelf → Find the book → Read the title → Open the chat → Type the title → Send | Find the book I promised to recommend to Maya |
| Arrange a repair | Find the plumber's number → Open the phone app → Dial → Ask for a quote → Check email → Forward the quote → Wait for approval → Book the visit | Ask the plumber for a quote → Forward it to the landlord when it arrives → Book the visit after approval |

In the second example, the quote and the approval might arrive days apart. Those are the points where a reminder can help you pick up where you left off.

## Three views, one system

Switch views at any time. All three use the same tasks and categories.

- **Kanban** helps you decide what to do today and put those tasks in order.
- **Outline** lets you work through one category at a time and reorganize its branches.
- **Mind map** shows how tasks connect, including the steps that will become available later.

## Why four Kanban columns?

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

## Use cases

- **Clear your mind.** Capture ideas in Recall and sort them later. Move an undecided idea from **To do** to **Think about**.
- **Plan your day.** Choose what fits in **Do today** and put the first action at the top.
- **Review your week.** Check **Waiting** for overdue replies, revisit **Think about**, and turn on **Show deferred** to see what’s coming up.
- **Plan a project.** In **Next steps**, add independent actions side by side so they become available together. Nest a step under another if it depends on it.
- **Resume after a break.** Filter by category and turn on **Show completed** to see where you left off. Open **Mind map** to preview later steps.

## Recall mode

Select **Recall** in the toolbar or run **Trigger List: Recall** from the command palette. A session visits the first three levels of your category tree in order, including empty categories, regardless of the filters on your board.

Press Enter or select **Add task** to save a task immediately in **To do** under the current category. You can add several tasks to the same category. Leave the field empty and select **Next** to move on, or use **Back** to revisit a prompt.

Select **Finish** at the end to see how many tasks you added. If you close the session early, your saved tasks remain and the next session starts at the beginning.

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

### Dates and dependencies

In **Start date**, set **Show from** to a local calendar date. The board checks for a new day every 30 seconds and when you return to the app. Enable **Show deferred** to edit a future date or clear it. Each column's calendar badge counts unfinished deferred tasks matching the search and category filter.

Under **Next steps**, select **+ Next step**. Each step starts in **To do** and inherits its predecessor's category. You can change its category, column, notes, and start date. Nest steps to create a sequence or add siblings for parallel actions. The **Waiting** column is independent of these dependencies.

The `↳ N` badge counts all follow-up steps. Reopening a task hides its successors in Kanban and Outline while preserving their completion states. **Deleting a task also deletes every step that depends on it.** Removing a step in the editor removes its branch when you save.

### Mind map

Drag the background to pan and drag nodes to reposition them. Scroll, pinch, or use **−** and **+** to zoom. **Fit** brings the whole visible map into view. Select **?** for help. The note stores node positions, while the current view remembers pan and zoom for the session.

Select a node on the map or in the sidebar list to see its details. Double-click or double-tap to edit. Collapsing a category also hides follow-up steps in other categories. Arrows link each step to its predecessor. The sidebar shows the step's own category.

Dashed borders and ◷ mark steps waiting for earlier actions. You can edit these steps before they become available. Toggle **Planned triggers** to hide them. Future dates still follow **Show deferred**. The map can show completed predecessors and steps from other categories to explain a dependency.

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

## Local data and privacy

Trigger List uses no telemetry or external services. The plugin opens `Trigger List.md` in the vault root regardless of the interface language. If that file is missing, it searches Markdown notes for the task block. It opens a single match, creates a new note if none match, or asks you to resolve a conflict if several match.

Opening the task note shows Trigger List in the same tab. To edit Markdown, choose **⋯ → Open note** or run **Trigger List: Open task note**. To open Markdown by default, turn off **Settings → Trigger List → Open the task note in Trigger List**. This preference and the last selected view are saved locally for each vault on this device.

The plugin stores tasks, categories, and map positions in the note. See the [Markdown format guide](MARKDOWN.md) before editing by hand. Keep the HTML comments intact. They preserve task IDs, order, dates, and dependencies. All future steps are visible in the source note. Vault sync and backups are under your control.

## Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the same [GitHub release](https://github.com/extead/obsidian-trigger-list/releases/latest).
2. Place all three files in `.obsidian/plugins/trigger-list/` inside your vault.
3. Restart Obsidian and enable **Trigger List** under **Settings → Community plugins**.

The interface and starter categories use Russian when Obsidian is set to Russian and English otherwise.

## Author and license

Trigger List is developed by [Maxim Perfilev](mailto:extead@gmail.com) and released under the [MIT License](LICENSE). See the [development guide](DEVELOPMENT.md) for build, test, and release instructions.
