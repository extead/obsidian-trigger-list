const { t: translate, setLanguage } = require('./i18n');
const { Plugin, ItemView, MarkdownView, PluginSettingTab, Setting, Modal, Notice, TFile, setIcon, getLanguage } = require('obsidian');
const { statusLabels, uid, clean, initialData, validate, descendants, categoryPath, filteredTasks, markdown, DEFAULT_NOTE, readNote, writeNote, newNote, moveTask, taskDescendants, taskAvailable, saveTaskChain, removeTaskChain, localDate, validDate, taskScheduled } = require('./model');
const { buildGraph, createGraph, saveMapPositions } = require('./mindmap');
const VIEW = 'trigger-list-view';
function el(parent, tag, cls, text) {
  const node = parent.ownerDocument.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  parent.appendChild(node); return node;
}
function button(parent, text, action, cls = '') {
  const b = el(parent, 'button', cls, text); b.type = 'button'; b.addEventListener('click', action); return b;
}
function select(parent, options, value, onChange) {
  const node = el(parent, 'select');
  for (const [id, title] of options) { const opt = el(node, 'option', '', title); opt.value = id; }
  node.value = value;
  if (onChange) node.addEventListener('change', () => onChange(node.value));
  return node;
}
function field(parent, label, tag = 'input', value = '') {
  const wrap = el(parent, 'label', 'tl-field'); el(wrap, 'span', '', label);
  const input = el(wrap, tag); input.value = value; return input;
}
function startDatePicker(parent, value = '') {
  const input = field(parent, translate('showFrom'), 'input', value);
  input.type = 'date'; input.setAttribute('aria-label', translate('showFrom'));
  el(parent, 'p', 'tl-subtitle', translate('showFromHint'));
  return task => {
    if (input.value && !validDate(input.value)) { input.focus(); throw Error(translate('enterValidDate')); }
    if (input.value) task.startDate = input.value; else delete task.startDate;
    return task;
  };
}
function taskOrderPicker(parent, plugin, taskId, getStatus) {
  const details = el(parent, 'details', 'tl-task-order');
  el(details, 'summary', '', translate('cardOrder'));
  const label = el(details, 'label', 'tl-field', translate('columnPosition'));
  const picker = select(label, [], '');
  picker.setAttribute('aria-label', translate('columnPosition'));
  const refresh = () => {
    picker.replaceChildren();
    const peers = plugin.data.tasks.filter(task => task.id !== taskId && task.status === getStatus() && taskAvailable(plugin.data, task));
    for (const [id, title] of [['', translate('keepPosition')], ...peers.map(task => [`before:${task.id}`, translate('beforeTask', { title: task.title })]), ['end', translate('endOfColumn')]]) {
      const option = el(picker, 'option', '', title); option.value = id;
    }
    picker.value = '';
  };
  refresh();
  return { refresh, apply(data) {
    if (picker.value === 'end') moveTask(data, taskId, { status: getStatus() });
    else if (picker.value.startsWith('before:')) moveTask(data, taskId, { targetId: picker.value.slice(7), status: getStatus() });
  } };
}
function categoryAutocomplete(parent, choices, initialId) {
  const wrap = el(parent, 'div', 'tl-autocomplete');
  const input = el(wrap, 'input'); input.type = 'text'; input.autocomplete = 'off'; input.placeholder = translate('typeCategory');
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-label', translate('category')); input.setAttribute('aria-autocomplete', 'list');
  const list = el(wrap, 'div', 'tl-suggestions'); list.id = `tl-categories-${uid()}`; list.setAttribute('role', 'listbox'); list.hidden = true;
  input.setAttribute('aria-controls', list.id); input.setAttribute('aria-expanded', 'false');
  const options = [['', translate('noCategory')], ...choices];
  let selected = options.find(([id]) => id === initialId) || options[0]; input.value = selected[0] ? selected[1] : '';
  let matches = [], active = -1, touch = null, ignoreClick = false;
  const normalize = text => clean(text).toLocaleLowerCase().replace(/ё/g, 'е');
  const hide = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-activedescendant', ''); active = -1; };
  const choose = option => { selected = option; input.value = option[0] ? option[1] : ''; hide(); };
  const highlight = index => {
    active = index;
    [...list.children].forEach((node, i) => { node.setAttribute('aria-selected', String(i === active)); });
    const node = list.children[active]; input.setAttribute('aria-activedescendant', node?.id || '');
    node?.scrollIntoView?.({ block: 'nearest' });
  };
  const show = (filter = true) => {
    const words = normalize(filter ? input.value : '').split(/\s+/).filter(Boolean);
    matches = options.filter(([, path]) => words.every(word => normalize(path).includes(word)));
    list.replaceChildren(); active = -1; input.setAttribute('aria-activedescendant', '');
    for (const [index, option] of matches.entries()) {
      const node = el(list, 'div', 'tl-suggestion', option[1]); node.id = `${list.id}-${index}`;
      node.setAttribute('role', 'option'); node.setAttribute('aria-selected', 'false');
      node.addEventListener('pointerdown', event => {
        ignoreClick = false;
        if (event.isPrimary === false) return;
        if (event.pointerType === 'touch' || event.pointerType === 'pen') {
          // Keep native scrolling; mobile WebViews need not emit click after a tap.
          touch = { id: event.pointerId, x: event.clientX, y: event.clientY, scrollTop: list.scrollTop, moved: false };
        } else event.preventDefault();
      });
      node.addEventListener('pointermove', event => {
        if (touch?.id === event.pointerId && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 10) touch.moved = true;
      });
      node.addEventListener('pointerup', event => {
        if (!touch || touch.id !== event.pointerId) return;
        const tapped = !touch.moved && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) <= 10 && list.scrollTop === touch.scrollTop;
        touch = null; ignoreClick = true;
        if (tapped) { event.preventDefault(); choose(option); }
        else if (input.ownerDocument.activeElement !== input) hide();
      });
      node.addEventListener('pointercancel', event => {
        if (!touch || touch.id !== event.pointerId) return;
        touch = null; ignoreClick = true;
        if (input.ownerDocument.activeElement !== input) hide();
      });
      node.addEventListener('click', event => {
        if (ignoreClick) { ignoreClick = false; event.preventDefault(); return; }
        choose(option);
      });
    }
    if (!matches.length) el(list, 'div', 'tl-no-suggestions', translate('categoryNotFound'));
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
  };
  input.addEventListener('focus', () => show(false));
  input.addEventListener('input', () => show());
  input.addEventListener('blur', () => { if (!touch) hide(); });
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); if (list.hidden) show();
      if (matches.length) highlight(active < 0 ? (event.key === 'ArrowDown' ? 0 : matches.length - 1) : (active + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
    } else if (event.key === 'Enter' && !list.hidden) {
      event.preventDefault(); if (matches.length) choose(matches[Math.max(0, active)]);
    } else if (event.key === 'Escape' && !list.hidden) { event.preventDefault(); event.stopPropagation(); hide(); }
    else if (event.key === 'Tab') hide();
  });
  return { getValue() {
    if (!clean(input.value)) return '';
    if (input.value === selected[1]) return selected[0];
    const exact = options.filter(([, path]) => normalize(path) === normalize(input.value));
    if (exact.length === 1) return exact[0][0];
    input.focus(); show(); throw Error(translate('selectCategory'));
  } };
}
function chainEditor(parent, plugin, rootId, choices, getRootCategory) {
  const section = el(parent, 'section', 'tl-chain-editor');
  el(section, 'p', 'tl-subtitle', translate('stepsHint'));
  el(section, 'p', 'tl-subtitle', translate('stepRemoveHint'));
  const children = new Map();
  for (const task of plugin.data.tasks) if (task.afterId) {
    if (!children.has(task.afterId)) children.set(task.afterId, []);
    children.get(task.afterId).push(task);
  }
  function level(parentEl, previousId, getDefaultCategory) {
    const container = el(parentEl, 'div', 'tl-chain-level'); const steps = [];
    const add = value => {
      const old = value || { id: uid(), title: '', notes: '', done: false, status: 'todo', categoryId: getDefaultCategory() || null };
      const step = el(container, 'section', 'tl-chain-step');
      const heading = el(step, 'div', 'tl-chain-heading');
      el(heading, 'span', 'tl-subtitle', old.done ? translate('completedStep') : translate('nextStep'));
      const remove = button(heading, '×', () => { step.remove(); steps.splice(steps.indexOf(draft), 1); }, 'tl-chain-remove');
      remove.title = translate('removeStep'); remove.setAttribute('aria-label', translate('removeStep'));
      const title = field(step, translate('stepTitle'), 'input', old.title); title.placeholder = translate('stepPlaceholder'); title.required = true; title.maxLength = 500;
      const fields = el(step, 'div', 'tl-chain-fields');
      const label = el(fields, 'div', 'tl-field'); el(label, 'span', '', translate('stepCategory'));
      const category = categoryAutocomplete(label, choices, old.categoryId || '');
      let status = old.status;
      const statusLabel = el(fields, 'label', 'tl-field', translate('stepStatus')); select(statusLabel, Object.entries(statusLabels()), status, value => status = value);
      const withStartDate = startDatePicker(fields, old.startDate);
      const details = el(step, 'details', 'tl-chain-notes'); el(details, 'summary', '', translate('stepNotes'));
      const notes = field(details, translate('notes'), 'textarea', old.notes || '');
      const following = level(step, old.id, () => { try { return category.getValue(); } catch { return old.categoryId; } });
      const draft = { getTasks() {
        if (!clean(title.value)) { title.focus(); throw Error(translate('missingStepTitle')); }
        return [withStartDate({ ...old, title: clean(title.value), notes: clean(notes.value), categoryId: category.getValue() || null, status, afterId: previousId }), ...following.getTasks()];
      } };
      steps.push(draft); if (!value) title.focus();
    };
    for (const task of children.get(previousId) || []) add(task);
    button(parentEl, translate('addStep'), () => add(), 'tl-chain-add');
    return { getTasks: () => steps.flatMap(step => step.getTasks()) };
  }
  return level(section, rootId, getRootCategory);
}
class MapHelpModal extends Modal {
  onOpen() {
    el(this.contentEl, 'h2', '', translate('mapHelp'));
    el(this.contentEl, 'p', '', translate('mapPanHelp'));
    el(this.contentEl, 'p', '', translate('mapEditHelp'));
    el(this.contentEl, 'p', '', translate('mapLegend'));
    button(this.contentEl, translate('close'), () => this.close());
  }
  onClose() { this.contentEl.replaceChildren(); }
}
function trackTaskViewport(dialog, fields) {
  const doc = dialog.ownerDocument, win = doc.defaultView;
  const viewport = win?.visualViewport;
  if (!viewport) return;
  const mobile = win.matchMedia('(max-width: 650px), (pointer: coarse) and (max-width: 1024px)');
  function revealField() {
    const field = doc.activeElement;
    if (!mobile.matches || !fields.contains(field) || !field.matches('input, textarea')) return;
    const bounds = fields.getBoundingClientRect(), rect = field.getBoundingClientRect();
    if (rect.bottom > bounds.bottom - 10) fields.scrollTop += rect.bottom - bounds.bottom + 10;
    else if (rect.top < bounds.top + 10) fields.scrollTop += rect.top - bounds.top - 10;
  }
  function update() {
    // Some WebViews pan and shrink only the visual viewport over the keyboard.
    const clipped = mobile.matches && viewport.scale === 1 && viewport.height < win.innerHeight - 1;
    dialog.classList.toggle('tl-viewport-clipped', clipped);
    if (clipped) {
      dialog.style.setProperty('--tl-visible-height', viewport.height + 'px');
      dialog.style.setProperty('--tl-visible-top', viewport.offsetTop + 'px');
    }
  }
  const observer = new win.ResizeObserver(revealField);
  observer.observe(fields);
  fields.addEventListener('focusin', revealField);
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  win.addEventListener('resize', update);
  update();
  return () => {
    observer.disconnect();
    fields.removeEventListener('focusin', revealField);
    viewport.removeEventListener('resize', update);
    viewport.removeEventListener('scroll', update);
    win.removeEventListener('resize', update);
  };
}
class EditModal extends Modal {
  constructor(plugin, kind, value = {}) { super(plugin.app); this.plugin = plugin; this.kind = kind; this.value = value; }
  onOpen() {
    const { plugin: p, kind, value: v, contentEl: root } = this;
    const expectedSource = p.source;
    const taskId = v.id || uid();
    this.modalEl.classList.add('tl-dialog');
    root.classList.add('tl-modal');
    const form = el(root, 'form', kind === 'task' ? 'tl-task-form' : '');
    if (kind === 'task') {
      this.modalEl.classList.add('tl-task-dialog');
      const close = button(form, '', () => this.close(), 'tl-task-close');
      close.setAttribute('aria-label', translate('close'));
      setIcon(close, 'x');
    }
    el(form, 'h2', '', kind === 'task' ? (v.id ? translate('editTask') : translate('newTask')) : (v.id ? translate('editCategory') : translate('newCategory')));
    const fields = kind === 'task' ? el(form, 'div', 'tl-task-fields') : form;
    const title = field(fields, translate('title'), 'input', v.title || ''); title.required = true; title.maxLength = 500;
    let categoryPicker, followingEditor, orderPicker, withStartDate, notes, status = v.status || 'todo', categoryId = v.categoryId || '', parentId = v.parentId || '';
    const choices = p.data.categories.map(c => [c.id, categoryPath(p.data, c.id)]);
    if (kind === 'task') {
      title.type = 'text';
      title.placeholder = translate('taskPlaceholder');
      const basics = el(fields, 'div', 'tl-task-basics');
      const catLabel = el(basics, 'div', 'tl-field'); el(catLabel, 'span', '', translate('category'));
      categoryPicker = categoryAutocomplete(catLabel, choices, categoryId);
      const statusLabel = el(basics, 'label', 'tl-field', translate('column')); select(statusLabel, Object.entries(statusLabels()), status, x => { status = x; orderPicker?.refresh(); });
      const section = (label, open) => {
        const details = el(fields, 'details', 'tl-task-extra');
        el(details, 'summary', '', label); details.open = !!open;
        return details;
      };
      withStartDate = startDatePicker(section(translate('appearanceDate'), v.startDate), v.startDate);
      notes = field(section(translate('notes'), v.notes), translate('noteText'), 'textarea', v.notes || '');
      const steps = section(translate('nextSteps'), p.data.tasks.some(task => task.afterId === taskId));
      if (v.id) orderPicker = taskOrderPicker(fields, p, taskId, () => status);
      if (v.afterId) {
        const previous = p.data.tasks.find(t => t.id === v.afterId);
        el(fields, 'p', 'tl-subtitle', translate('appearsAfter', { title: previous?.title || translate('previousTask') }));
      }
      followingEditor = chainEditor(steps, p, taskId, choices, () => { try { return categoryPicker.getValue(); } catch { return categoryId; } });
    } else {
      const excluded = v.id ? descendants(p.data, v.id) : new Set();
      const label = el(fields, 'label', 'tl-field', translate('parentCategory'));
      select(label, [['', translate('rootCategory')], ...choices.filter(([id]) => !excluded.has(id))], parentId, x => parentId = x);
    }
    if (kind === 'task' && v.id) {
      const count = taskDescendants(p.data, v.id).size - 1;
      button(fields, count ? translate('deleteChain', { count }) : translate('deleteTask'), async () => {
        try { await p.mutate(data => removeTaskChain(data, v.id), expectedSource); this.close(); }
        catch (e) { new Notice(e.message); }
      }, 'tl-remove-task');
    }
    if (kind === 'category' && v.id) {
      el(fields, 'p', 'tl-subtitle', translate('deleteCategoryHint'));
      button(fields, translate('deleteCategory'), async () => {
        try {
          await p.mutate(data => {
            const category = data.categories.find(c => c.id === v.id);
            for (const c of data.categories) if (c.parentId === v.id) c.parentId = category.parentId;
            for (const t of data.tasks) if (t.categoryId === v.id) t.categoryId = category.parentId;
            data.categories = data.categories.filter(c => c.id !== v.id);
          }, expectedSource); this.close();
        } catch (e) { new Notice(translate('categoryDeleteError', { message: e.message })); }
      });
    }
    const actions = el(form, 'div', 'tl-actions'); button(actions, translate('cancel'), () => this.close());
    const submit = el(actions, 'button', 'mod-cta', translate('save')); submit.type = 'submit';
    const error = el(form, 'p', 'tl-error'); error.setAttribute('role', 'alert');
    form.addEventListener('submit', async event => {
      event.preventDefault(); if (!clean(title.value)) { title.focus(); return; }
      submit.disabled = true;
      try {
        let following = [];
        if (kind === 'task') { categoryId = categoryPicker.getValue(); following = followingEditor.getTasks(); }
        await p.mutate(data => {
          if (kind === 'task') {
            saveTaskChain(data, withStartDate({ ...v, id: taskId, title: clean(title.value), notes: clean(notes.value), status, categoryId: categoryId || null, done: v.done || false }), following);
            orderPicker?.apply(data);
          } else {
            const item = { ...v, id: v.id || uid(), title: clean(title.value), parentId: parentId || null };
            const index = data.categories.findIndex(x => x.id === item.id);
            if (index < 0) data.categories.push(item); else data.categories[index] = item;
          }
        }, expectedSource); this.close();
      } catch (e) { error.textContent = e.message; submit.disabled = false; }
    });
    if (kind === 'task') this.stopTracking = trackTaskViewport(this.modalEl, fields);
    title.focus();
  }
  onClose() { this.stopTracking?.(); this.contentEl.replaceChildren(); }
}
class RecallModal extends Modal {
  constructor(plugin) { super(plugin.app); this.plugin = plugin; }
  onOpen() {
    const { plugin, contentEl: root } = this;
    const children = new Map();
    for (const category of plugin.data.categories) {
      const parent = category.parentId || null;
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(category);
    }
    const prompts = [];
    function visit(parent, path) {
      for (const { id, title } of children.get(parent) || []) {
        const parts = [...path, title];
        prompts.push({ id, path: parts.join(' → '), captured: [] });
        if (parts.length < 3) visit(id, parts);
      }
    }
    visit(null, []);
    this.modalEl.classList.add('tl-dialog');
    root.classList.add('tl-modal');
    el(root, 'h2', '', translate('recall'));
    if (!prompts.length) {
      el(root, 'p', '', translate('recallEmpty'));
      button(root, translate('close'), () => this.close());
      return;
    }
    let index = 0, count = 0, saving = false, source = plugin.source;
    const progress = el(root, 'progress', 'tl-recall-progress');
    progress.max = prompts.length;
    progress.setAttribute('aria-label', translate('recall'));
    const heading = el(root, 'div');
    heading.setAttribute('aria-live', 'polite');
    const position = el(heading, 'div', 'tl-subtitle');
    const path = el(heading, 'h3', 'tl-recall-path');
    const form = el(root, 'form', 'tl-recall-form');
    const input = el(form, 'input');
    input.placeholder = translate('recallPrompt');
    input.setAttribute('aria-label', input.placeholder);
    input.maxLength = 500;
    const add = el(form, 'button', 'mod-cta', translate('recallAdd'));
    add.type = 'submit';
    const error = el(root, 'div', 'tl-error');
    error.setAttribute('role', 'alert');
    const captured = el(root, 'ul', 'tl-recall-captured');
    captured.setAttribute('aria-live', 'polite');
    const actions = el(root, 'div', 'tl-actions');
    const back = button(actions, translate('recallBack'), () => show(index - 1));
    const next = button(actions, '', () => {
      if (index + 1 < prompts.length) return show(index + 1);
      this.close();
      new Notice(translate('recallDone', { count }));
    });
    function updateControls() {
      const draft = !!clean(input.value);
      input.readOnly = saving;
      add.disabled = saving || !draft;
      back.disabled = saving || draft || index === 0;
      next.disabled = saving || draft;
    }
    function show(i) {
      index = i;
      const prompt = prompts[i];
      progress.value = i + 1;
      position.textContent = translate('recallProgress', { current: i + 1, total: prompts.length });
      path.textContent = prompt.path;
      next.textContent = translate(i + 1 === prompts.length ? 'recallFinish' : 'recallNext');
      captured.replaceChildren();
      for (const title of prompt.captured) el(captured, 'li', '', title);
      error.textContent = '';
      input.value = '';
      updateControls();
    }
    input.addEventListener('input', updateControls);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const title = clean(input.value), prompt = prompts[index];
      if (saving || !title) return;
      saving = true;
      updateControls();
      error.textContent = '';
      try {
        await plugin.mutate(data => {
          saveTaskChain(data, { id: uid(), title, categoryId: prompt.id, status: 'todo', done: false, notes: '' }, []);
        }, source);
        source = plugin.source;
        prompt.captured.unshift(title);
        count++;
        show(index);
      } catch (e) { error.textContent = e.message; }
      finally { saving = false; updateControls(); input.focus(); }
    });
    show(0);
  }
  onClose() { this.contentEl.replaceChildren(); }
}
class TriggerView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.query = ''; this.category = ''; this.showDone = false; this.showScheduled = false; this.showCategories = false; this.showPlanned = true; this.mapState = {}; this.collapsed = new Set(); }
  getViewType() { return VIEW; }
  getDisplayText() { return translate('pluginName'); }
  getIcon() { return 'shovel'; }
  async onOpen() {
    this.disposeDateWatcher();
    this.onDateResume = () => this.plugin.refreshForDate();
    this.contentEl.ownerDocument.addEventListener('visibilitychange', this.onDateResume);
    this.contentEl.ownerDocument.defaultView?.addEventListener?.('focus', this.onDateResume);
    this.plugin.refreshForDate(); this.render();
  }
  disposeDateWatcher() {
    if (!this.onDateResume) return;
    this.contentEl.ownerDocument.removeEventListener('visibilitychange', this.onDateResume);
    this.contentEl.ownerDocument.defaultView?.removeEventListener?.('focus', this.onDateResume);
    this.onDateResume = null;
  }
  disposeCardEffects() {
    for (const node of this.exitingCards || []) node.remove();
    this.exitingCards?.clear();
  }
  async onClose() { this.disposeCardEffects(); this.disposeDateWatcher(); this.cancelCardDrag?.(); this.disposeMap(); this.contentEl.replaceChildren(); }
  editTask(value) { new EditModal(this.plugin, 'task', value).open(); }
  tasks() { return filteredTasks(this.plugin.data, { ...this, showPlanned: this.plugin.data.view === 'mindmap' && this.showPlanned }); }
  disposeMap() { if (this.graph) { this.mapState = this.graph.snapshot(); this.graph.destroy(); this.graph = null; } }
  render() {
    this.cardsBeforeRender = this.captureCards();
    this.scrollBeforeRender = this.captureScroll();
    this.disposeMap();
    const p = this.plugin, root = this.contentEl;
    if (this.category && !p.data.categories.some(c => c.id === this.category)) this.category = '';
    root.replaceChildren(); root.classList.add('tl-root');
    const toolbar = el(root, 'div', 'tl-toolbar'); const tabs = el(toolbar, 'div', 'tl-tabs');
    for (const [id, label] of [['kanban', translate('kanban')], ['mindmap', translate('mindmap')], ['outline', translate('outline')]]) {
      const b = button(tabs, label, () => p.setView(id), p.data.view === id ? 'is-active' : ''); b.setAttribute('aria-pressed', String(p.data.view === id));
    }
    button(toolbar, translate('addTask'), () => this.editTask({ categoryId: this.category || null }), 'mod-cta');
    button(toolbar, translate('recall'), () => p.startRecall(), 'tl-recall');
    const filterButton = button(toolbar, translate('filters'), () => {
      this.filtersOpen = !this.filtersOpen;
      filters.hidden = !this.filtersOpen;
      filterButton.setAttribute('aria-expanded', String(!!this.filtersOpen));
    });
    const more = el(toolbar, 'details', 'tl-more-menu');
    const summary = el(more, 'summary', '', '⋯'); summary.setAttribute('aria-label', translate('moreActions')); summary.title = translate('moreActions');
    const menu = el(more, 'div', 'tl-more-actions');
    for (const [text, action] of [[translate('addCategory'), () => new EditModal(p, 'category', { parentId: this.category || null }).open()], [translate('undo'), () => p.undo()], [translate('openNote'), () => p.openNote()], [translate('exportCopy'), () => p.exportMarkdown()]]) {
      button(menu, text, () => { more.open = false; return action(); });
    }
    more.addEventListener('focusout', event => { if (!more.contains(event.relatedTarget)) more.open = false; });
    more.addEventListener('keydown', event => { if (event.key === 'Escape') { more.open = false; summary.focus(); } });
    const filters = el(root, 'div', 'tl-filters'); filters.hidden = !this.filtersOpen;
    filterButton.setAttribute('aria-expanded', String(!!this.filtersOpen));
    this.updateFilterCount = () => {
      const count = [this.query.trim(), this.category, this.showDone, this.showCategories, this.showScheduled].filter(Boolean).length;
      filterButton.textContent = count ? translate('filterCount', { count }) : translate('filters');
    };
    const search = el(filters, 'input'); search.type = 'search'; search.placeholder = translate('searchPlaceholder'); search.value = this.query; search.setAttribute('aria-label', translate('searchTasks'));
    search.addEventListener('input', () => { this.query = search.value; this.renderBody(); });
    const cats = select(filters, [['', translate('allCategories')], ...p.data.categories.map(c => [c.id, categoryPath(p.data, c.id)])], this.category, x => { this.category = x; this.renderBody(); }); cats.setAttribute('aria-label', translate('categoryFilter'));
    const label = el(filters, 'label', 'tl-check'); const cb = el(label, 'input'); cb.type = 'checkbox'; cb.checked = this.showDone; cb.addEventListener('change', () => { this.showDone = cb.checked; this.renderBody(); }); el(label, 'span', '', translate('showCompleted'));
    const categoryLabel = el(filters, 'label', 'tl-check'); const showCategories = el(categoryLabel, 'input'); showCategories.type = 'checkbox'; showCategories.checked = this.showCategories; showCategories.addEventListener('change', () => { this.showCategories = showCategories.checked; this.renderBody(); }); el(categoryLabel, 'span', '', translate('showCategories'));
    const scheduledLabel = el(filters, 'label', 'tl-check'); const scheduled = el(scheduledLabel, 'input');
    scheduled.type = 'checkbox'; scheduled.checked = this.showScheduled; scheduled.setAttribute('aria-label', translate('showDeferred'));
    scheduled.addEventListener('change', () => { this.showScheduled = scheduled.checked; this.renderBody(); }); el(scheduledLabel, 'span', '', translate('showDeferred'));
    if (p.storageError) el(root, 'p', 'tl-error', translate('storageReadError', { message: p.storageError }));
    this.body = el(root, 'div', 'tl-body'); this.renderBody();
  }
  renderBody() {
    this.updateFilterCount?.();
    const before = this.cardsBeforeRender || this.captureCards(); this.cardsBeforeRender = null;
    const scroll = this.scrollBeforeRender || this.captureScroll(); this.scrollBeforeRender = null;
    this.cancelCardDrag?.();
    this.disposeMap();
    this.body.replaceChildren(); const tasks = this.tasks();
    const mode = this.plugin.data.view;
    if (mode === 'mindmap') this.mindmap(tasks);
    else if (mode === 'outline') this.outline(tasks);
    else this.kanban(tasks);
    this.body.scrollLeft = scroll.left; this.body.scrollTop = scroll.top; this.contentEl.scrollTop = scroll.rootTop;
    this.animateCards(before, mode);
  }
  captureScroll() {
    return { left: this.body?.scrollLeft || 0, top: this.body?.scrollTop || 0, rootTop: this.contentEl.scrollTop || 0 };
  }
  captureCards() {
    if (!this.body) return new Map();
    const frame = this.body.getBoundingClientRect();
    return new Map([...this.body.querySelectorAll('.tl-card')].filter(node => !node.dataset.leaving).map(node => {
      const rect = node.getBoundingClientRect();
      return [node.dataset.taskId, { node, rect, done: node.dataset.done === 'true',
        left: rect.left - frame.left - (this.body.clientLeft || 0) + (this.body.scrollLeft || 0),
        top: rect.top - frame.top - (this.body.clientTop || 0) + (this.body.scrollTop || 0) }];
    }));
  }
  animateCards(before, mode) {
    const current = this.captureCards(), sameView = this.lastCardMode === mode;
    this.lastCardMode = mode;
    const now = Date.now(); this.cardHighlights ||= new Map(); this.exitingCards ||= new Set();
    for (const [id, started] of this.cardHighlights) if (now - started >= 2400 || !current.has(id)) this.cardHighlights.delete(id);
    if (this.contentEl.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    for (const [id, { node, rect }] of current) {
      const previous = before.get(id);
      if (sameView && !previous) {
        node.classList.add('tl-card-arriving'); this.cardHighlights.set(id, now);
      } else if (sameView && previous && node.animate) {
        const dx = previous.rect.left - rect.left, dy = previous.rect.top - rect.top;
        if (dx || dy) node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], { duration: 220, easing: 'ease-out' });
      }
      const started = this.cardHighlights.get(id);
      if (started !== undefined) {
        node.classList.add('tl-card-highlight');
        node.style.setProperty?.('--tl-highlight-delay', `${started - now}ms`);
      }
    }
    if (!sameView) return;
    for (const [id, { node, rect, done, left, top }] of before) {
      if (current.has(id) || done || !this.plugin.data.tasks.find(task => task.id === id)?.done || !node.cloneNode || !node.animate) continue;
      // Keep the saved card's visual copy in board coordinates, including scroll offsets.
      const ghost = node.cloneNode(true);
      ghost.classList.remove('tl-card-arriving'); ghost.classList.remove('tl-card-highlight');
      ghost.classList.add('tl-card-leaving'); ghost.classList.add('is-done');
      ghost.setAttribute('aria-hidden', 'true'); ghost.setAttribute('inert', ''); ghost.dataset.leaving = 'true';
      Object.assign(ghost.style, { position: 'absolute', left: `${left}px`, top: `${top}px`, width: `${rect.width}px`, height: `${rect.height}px`, margin: '0' });
      this.body.appendChild(ghost); this.exitingCards.add(ghost);
      const animation = ghost.animate([{ opacity: 1, transform: 'scaleY(1)' }, { opacity: 0, transform: 'scaleY(0)' }], { duration: 220, easing: 'ease-in', fill: 'forwards' });
      animation.finished.catch(() => {}).then(() => { if (this.exitingCards.delete(ghost)) ghost.remove(); });
    }
  }
  taskCard(parent, task, compact = false) {
    const card = el(parent, 'div', `tl-card tl-status-${task.status}${task.done ? ' is-done' : ''}`);
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', `${task.title} — ${statusLabels()[task.status]}`);
    card.title = statusLabels()[task.status];
    const content = el(card, 'div', 'tl-card-content');
    const row = el(content, 'div', 'tl-card-row'); const done = el(row, 'input'); done.type = 'checkbox'; done.checked = task.done; done.setAttribute('aria-label', translate('completedTaskLabel', { title: task.title }));
    done.addEventListener('change', () => this.plugin.safeMutate(data => { data.tasks.find(x => x.id === task.id).done = done.checked; }));
    button(row, task.title, () => this.editTask(task), 'tl-task-title');
    const chainCount = taskDescendants(this.plugin.data, task.id).size - 1;
    if (chainCount) {
      const badge = el(row, 'span', 'tl-chain-count', `↳ ${chainCount}`);
      badge.title = translate('chainBadgeHint', { count: chainCount });
      badge.setAttribute('aria-label', translate('chainBadge', { count: chainCount }));
    }
    if (this.showCategories) el(content, 'div', 'tl-path', categoryPath(this.plugin.data, task.categoryId));
    if (task.startDate) el(content, 'div', 'tl-path', translate('dateLabel', { date: task.startDate }));
    if (!compact && task.notes) el(content, 'p', 'tl-notes', task.notes);
    if (this.plugin.data.view === 'kanban') this.touchCardDrag(card, task);
    const remove = button(card, '×', () => this.plugin.safeMutate(data => removeTaskChain(data, task.id)), 'tl-delete');
    remove.setAttribute('aria-label', translate('deleteTaskLabel', { title: task.title }));
    remove.title = chainCount ? translate('deleteChain', { count: chainCount }) : translate('deleteTask');
    if (chainCount) remove.setAttribute('aria-label', translate('deleteChainLabel', { title: task.title }));
    const touchInput = card.ownerDocument.defaultView?.matchMedia?.('(pointer: coarse)')?.matches || false;
    card.draggable = !touchInput; card.tabIndex = 0; card.dataset.taskId = task.id; card.dataset.done = String(task.done);
    card.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
    card.addEventListener('dragstart', event => { event.dataTransfer.setData('application/x-trigger-task', task.id); event.dataTransfer.effectAllowed = 'move'; });
    const clearDrop = () => { card.classList.remove('tl-drop-before'); card.classList.remove('tl-drop-after'); };
    const isAfter = event => event.clientY >= card.getBoundingClientRect().top + card.getBoundingClientRect().height / 2;
    card.addEventListener('dragover', event => {
      if (!event.dataTransfer.types.includes('application/x-trigger-task')) return;
      event.preventDefault(); event.stopPropagation(); clearDrop(); card.classList.add(isAfter(event) ? 'tl-drop-after' : 'tl-drop-before');
    });
    card.addEventListener('dragleave', event => { if (!card.contains(event.relatedTarget)) clearDrop(); });
    card.addEventListener('dragend', clearDrop);
    card.addEventListener('drop', event => {
      event.preventDefault(); event.stopPropagation(); clearDrop();
      const id = event.dataTransfer.getData('application/x-trigger-task');
      const kanban = this.plugin.data.view === 'kanban', after = isAfter(event);
      this.plugin.safeMutate(data => moveTask(data, id, { targetId: task.id, after, status: kanban ? task.status : undefined, categoryOnly: !kanban }));
    });
    card.addEventListener('keydown', async event => {
      if (event.target !== card || !event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault(); const kanban = this.plugin.data.view === 'kanban';
      const peers = this.tasks().filter(t => kanban ? t.status === task.status : t.categoryId === task.categoryId);
      const step = event.key === 'ArrowUp' ? -1 : 1;
      const target = peers[peers.findIndex(t => t.id === task.id) + step]; if (!target) return;
      await this.plugin.safeMutate(data => moveTask(data, task.id, { targetId: target.id, after: step > 0, categoryOnly: !kanban }));
      [...this.body.querySelectorAll('.tl-card')].find(node => node.dataset.taskId === task.id)?.focus();
    });
  }
  touchCardDrag(card, task) {
    const doc = card.ownerDocument, win = doc.defaultView;
    let active = null, pending = null, suppressClickUntil = 0;
    const clearMarks = () => {
      for (const node of this.body.querySelectorAll('.tl-card')) {
        node.classList.remove('tl-drop-before'); node.classList.remove('tl-drop-after');
      }
      for (const node of this.body.querySelectorAll('.tl-column')) node.classList.remove('is-over');
    };
    const locate = () => {
      const { x, y, ghost } = active;
      ghost.style.left = `${x + 12}px`; ghost.style.top = `${y + 12}px`;
      clearMarks(); active.destination = null;
      const hit = doc.elementFromPoint(x, y);
      const column = hit?.closest('.tl-column');
      if (!column || !this.body.contains(column)) return;
      column.classList.add('is-over');
      const target = hit.closest('.tl-card');
      if (target === card) return;
      const destination = { status: column.dataset.status };
      if (target) {
        destination.targetId = target.dataset.taskId;
        const rect = target.getBoundingClientRect();
        destination.after = y >= rect.top + rect.height / 2;
        target.classList.add(destination.after ? 'tl-drop-after' : 'tl-drop-before');
      }
      active.destination = destination;
    };
    const finish = (save = false) => {
      if (pending) { clearTimeout(pending.timer); pending = null; }
      this.cancelCardDrag = null;
      if (!active) return;
      const { ghost, frame, destination, snap } = active;
      active = null;
      win?.cancelAnimationFrame?.(frame);
      ghost.remove(); clearMarks(); card.classList.remove('tl-dragging');
      this.body.style.scrollSnapType = snap;
      doc.removeEventListener('keydown', escape);
      if (save && destination) return this.plugin.safeMutate(data => moveTask(data, task.id, destination));
    };
    const escape = event => { if (event.key === 'Escape') finish(); };
    const scroll = () => {
      if (!active) return;
      // Scroll the board horizontally and the view vertically while holding a card.
      const speed = (point, start, end) => point < start + 44 ? -Math.min(14, (start + 44 - point) / 3) : point > end - 44 ? Math.min(14, (point - end + 44) / 3) : 0;
      const boardRect = this.body.getBoundingClientRect(), rootRect = this.contentEl.getBoundingClientRect();
      this.body.scrollLeft += speed(active.x, boardRect.left, boardRect.right);
      this.body.scrollTop += speed(active.y, boardRect.top, Math.min(boardRect.bottom, rootRect.bottom));
      this.contentEl.scrollTop += speed(active.y, rootRect.top, rootRect.bottom);
      locate();
      active.frame = win.requestAnimationFrame(scroll);
    };
    card.addEventListener('touchstart', event => {
      if (event.touches.length !== 1) { finish(); return; }
      const target = event.target;
      if (target.closest('input, select, textarea, a') || (target.closest('button') && !target.closest('.tl-task-title'))) return;
      this.cancelCardDrag?.();
      const point = event.touches[0];
      pending = { id: point.identifier, x: point.clientX, y: point.clientY };
      this.cancelCardDrag = () => finish();
      pending.timer = setTimeout(() => {
        const { id, x, y } = pending; pending = null;
        const ghost = el(this.contentEl, 'div', 'tl-drag-ghost', task.title);
        ghost.setAttribute('aria-hidden', 'true');
        active = { pointerId: id, x, y, ghost, snap: this.body.style.scrollSnapType };
        this.body.style.scrollSnapType = 'none'; card.classList.add('tl-dragging');
        doc.addEventListener('keydown', escape);
        locate();
        if (win?.requestAnimationFrame) active.frame = win.requestAnimationFrame(scroll);
      }, 400);
    }, { passive: true });
    card.addEventListener('touchmove', event => {
      if (event.touches.length !== 1) { finish(); return; }
      const point = event.touches[0];
      if (pending && Math.hypot(point.clientX - pending.x, point.clientY - pending.y) > 10) finish();
      if (!active || point.identifier !== active.pointerId) return;
      event.preventDefault(); event.stopPropagation(); active.x = point.clientX; active.y = point.clientY; locate();
    }, { passive: false });
    card.addEventListener('touchend', event => {
      if (!active) { finish(); return; }
      const point = [...event.changedTouches].find(t => t.identifier === active.pointerId);
      if (!point) return;
      event.preventDefault(); event.stopPropagation(); suppressClickUntil = Date.now() + 700;
      active.x = point.clientX; active.y = point.clientY; locate(); return finish(true);
    }, { passive: false });
    card.addEventListener('touchcancel', () => { if (active) suppressClickUntil = Date.now() + 700; finish(); });
    card.addEventListener('click', event => {
      if (Date.now() < suppressClickUntil) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    card.addEventListener('contextmenu', event => { if (pending || active) event.preventDefault(); });
  }

  kanban(tasks) {
    const board = el(this.body, 'div', 'tl-board');
    const today = localDate();
    const scheduledTasks = filteredTasks(this.plugin.data, { query: this.query, category: this.category, showScheduled: true, showPlanned: true, today }).filter(task => taskScheduled(task, today));
    for (const [status, title] of Object.entries(statusLabels())) {
      const col = el(board, 'section', `tl-column tl-${status}`); col.dataset.status = status; const items = tasks.filter(t => t.status === status);
      const head = el(col, 'div', 'tl-column-head'); el(head, 'h3', '', title);
      const add = button(head, '+', () => this.editTask({ status, categoryId: this.category || null }), 'tl-add');
      add.setAttribute('aria-label', translate('addTaskLabel', { title })); add.title = translate('addTaskLabel', { title });
      el(head, 'span', 'tl-count', String(items.length));
      const scheduledCount = scheduledTasks.filter(task => task.status === status).length;
      if (scheduledCount) {
        const badge = el(head, 'span', 'tl-count tl-scheduled-count');
        const icon = el(badge, 'span', 'tl-scheduled-icon');
        icon.setAttribute('aria-hidden', 'true'); setIcon(icon, 'calendar-days');
        el(badge, 'span', '', String(scheduledCount));
        badge.title = translate('deferredCount', { count: scheduledCount });
        badge.setAttribute('aria-label', translate('deferredLabel', { count: scheduledCount }));
      }
      col.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('application/x-trigger-task')) { e.preventDefault(); col.classList.add('is-over'); } });
      col.addEventListener('dragleave', e => { if (!col.contains(e.relatedTarget)) col.classList.remove('is-over'); });
      col.addEventListener('drop', e => { e.preventDefault(); col.classList.remove('is-over'); const id = e.dataTransfer.getData('application/x-trigger-task'); if (this.plugin.data.tasks.some(t => t.id === id)) this.plugin.safeMutate(data => moveTask(data, id, { status })); });
      for (const task of items) {
        this.taskCard(col, task);
      }
      if (!items.length) el(col, 'p', 'tl-empty', translate('emptyColumn'));
    }
  }
  categoryActions(parent, category) {
    button(parent, '+', () => this.editTask({ categoryId: category.id }), 'tl-small').setAttribute('aria-label', translate('addTaskLabel', { title: category.title }));
    button(parent, '⋯', () => new EditModal(this.plugin, 'category', category).open(), 'tl-small').setAttribute('aria-label', translate('editCategoryLabel', { title: category.title }));
  }
  visibleCategoryIds(tasks) {
    const data = this.plugin.data;
    if (this.category) return descendants(data, this.category);
    if (!this.query) return new Set(data.categories.map(c => c.id));
    const ids = new Set();
    for (const c of data.categories) if (categoryPath(data, c.id).toLocaleLowerCase().includes(this.query.toLocaleLowerCase())) ids.add(c.id);
    for (const t of tasks) if (t.categoryId) ids.add(t.categoryId);
    for (const id of [...ids]) { let c = data.categories.find(x => x.id === id); while (c?.parentId) { ids.add(c.parentId); c = data.categories.find(x => x.id === c.parentId); } }
    return ids;
  }
  outline(tasks) {
    const tree = el(this.body, 'div', 'tl-outline'); const data = this.plugin.data, visible = this.visibleCategoryIds(tasks);
    const branch = (parent, parentId) => {
      for (const task of tasks.filter(t => t.categoryId === parentId)) this.taskCard(parent, task, true);
      for (const cat of data.categories.filter(c => c.parentId === parentId && visible.has(c.id))) {
        const group = el(parent, 'section', 'tl-outline-group'); const head = el(group, 'div', 'tl-category-head');
        const collapsed = this.collapsed.has(cat.id);
        const toggle = button(head, `${collapsed ? '▸' : '▾'} ${cat.title}`, () => { collapsed ? this.collapsed.delete(cat.id) : this.collapsed.add(cat.id); this.renderBody(); }, 'tl-category-title'); toggle.setAttribute('aria-expanded', String(!collapsed));
        this.categoryActions(head, cat); if (!collapsed) branch(el(group, 'div', 'tl-outline-children'), cat.id);
      }
    };
    if (this.category) { const cat = data.categories.find(c => c.id === this.category); const head = el(tree, 'div', 'tl-category-head'); el(head, 'h3', '', categoryPath(data, cat.id)); this.categoryActions(head, cat); branch(tree, this.category); }
    else branch(tree, null);
    if (!tree.childElementCount) el(tree, 'p', 'tl-empty', translate('noResults'));
  }
  mindmap() {
    const plannedLabel = el(this.body, 'label', 'tl-check'); const planned = el(plannedLabel, 'input'); planned.type = 'checkbox'; planned.checked = this.showPlanned;
    planned.addEventListener('change', () => { this.showPlanned = planned.checked; this.renderBody(); }); el(plannedLabel, 'span', '', translate('showPlanned'));
    const layout = el(this.body, 'div', 'tl-graph-layout');
    const frame = el(layout, 'div', 'tl-map-frame');
    const viewport = el(frame, 'div', 'tl-graph-canvas'); viewport.setAttribute('aria-label', translate('mapLabel')); viewport.tabIndex = 0;
    const controls = el(frame, 'div', 'tl-map-controls');
    controls.setAttribute('role', 'group'); controls.setAttribute('aria-label', translate('mapControls'));
    button(controls, '−', () => this.graph.zoom(1 / 1.2)).setAttribute('aria-label', translate('zoomOut'));
    button(controls, '+', () => this.graph.zoom(1.2)).setAttribute('aria-label', translate('zoomIn'));
    button(controls, translate('fit'), () => this.graph.fit());
    const help = button(controls, '?', () => new MapHelpModal(this.plugin.app).open());
    help.title = translate('mapHelp'); help.setAttribute('aria-label', help.title);
    const sidebar = el(layout, 'div', 'tl-graph-sidebar');
    const elements = buildGraph(this.plugin.data, { query: this.query, category: this.category, showDone: this.showDone, showPlanned: this.showPlanned, showScheduled: this.showScheduled, collapsed: this.collapsed });
    const nodes = elements.filter(e => !e.data.source);
    const picker = select(sidebar, [['', translate('pickNode')], ...nodes.map(n => [n.data.id, n.data.label])], '', id => { if (id) this.graph.focus(id); }); picker.setAttribute('aria-label', translate('selectNode'));
    const inspector = el(sidebar, 'div', 'tl-graph-inspector');
    el(inspector, 'p', 'tl-subtitle', translate('mapInspectorHint'));
    const edit = node => {
      if (node.kind === 'task') this.editTask(this.plugin.data.tasks.find(t => t.id === node.modelId));
      else if (node.kind === 'category') new EditModal(this.plugin, 'category', this.plugin.data.categories.find(c => c.id === node.modelId)).open();
    };
    const onSelect = node => {
      picker.value = node.id; inspector.replaceChildren();
      el(inspector, 'h3', '', node.label);
      if (node.kind === 'task') {
        const task = this.plugin.data.tasks.find(t => t.id === node.modelId);
        if (!task) return;
        el(inspector, 'p', 'tl-subtitle', categoryPath(this.plugin.data, task.categoryId));
        if (task.startDate) el(inspector, 'p', 'tl-subtitle', translate('dateLabel', { date: task.startDate }));
        const available = taskAvailable(this.plugin.data, task);
        if (task.afterId) {
          const previous = this.plugin.data.tasks.find(t => t.id === task.afterId);
          el(inspector, 'p', available ? 'tl-subtitle' : 'tl-graph-planned', translate(available ? 'afterLabel' : 'plannedAfterLabel', { title: previous?.title || '' }));
        }
        el(inspector, 'p', 'tl-subtitle', `${statusLabels()[task.status]}${task.done ? translate('completedSuffix') : ''}`);
        if (task.notes) el(inspector, 'p', 'tl-notes', task.notes);
        const actions = el(inspector, 'div', 'tl-graph-actions');
        button(actions, translate('editTask'), () => edit(node));
        const done = button(actions, task.done ? translate('reopenTask') : translate('completeTask'), () => this.plugin.safeMutate(data => { data.tasks.find(t => t.id === task.id).done = !task.done; }));
        done.disabled = !available;
        if (!available) done.title = translate('completePrevious');
      } else if (node.kind === 'category') {
        el(inspector, 'p', 'tl-subtitle', categoryPath(this.plugin.data, node.modelId));
        button(inspector, translate('addTask'), () => this.editTask({ categoryId: node.modelId }));
        button(inspector, translate('editCategory'), () => edit(node));
        button(inspector, this.collapsed.has(node.modelId) ? translate('expandBranch') : translate('collapseBranch'), () => {
          this.collapsed.has(node.modelId) ? this.collapsed.delete(node.modelId) : this.collapsed.add(node.modelId); this.renderBody();
        });
      } else button(inspector, translate('addTask'), () => this.editTask({}));
    };
    const computed = viewport.ownerDocument.defaultView?.getComputedStyle(this.contentEl);
    const color = (name, fallback) => computed?.getPropertyValue(name).trim() || fallback;
    this.graph = createGraph(viewport, elements, {
      state: this.mapState,
      colors: { text: color('--text-normal', '#d7dae0'), background: color('--background-primary', '#24272d'), secondary: color('--background-secondary', '#30343c'), line: color('--background-modifier-border', '#555b68'), accent: color('--interactive-accent', '#8e8ced') },
      headless: !viewport.ownerDocument.defaultView?.HTMLCanvasElement,
      onSelect, onEdit: edit,
      onPositions: positions => this.plugin.safeMutate(data => saveMapPositions(data, positions))
    });
  }
}
class TriggerSettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    this.containerEl.replaceChildren();
    new Setting(this.containerEl)
      .setName(translate('autoOpen'))
      .setDesc(translate('autoOpenHint'))
      .addToggle(toggle => toggle.setValue(this.plugin.autoOpen).onChange(enabled => {
        this.plugin.autoOpen = enabled;
        this.plugin.savePreferences();
      }));
  }
}
class TriggerPlugin extends Plugin {
  preferences(value) {
    const key = 'trigger-list:preferences';
    if (this.app.loadLocalStorage) {
      return value ? this.app.saveLocalStorage(key, value) : this.app.loadLocalStorage(key);
    }
    // Obsidian before 1.8.7 lacks the vault-scoped storage helpers.
    const legacyKey = key + ':' + this.app.vault.getName();
    return value ? localStorage.setItem(legacyKey, JSON.stringify(value)) : JSON.parse(localStorage.getItem(legacyKey));
  }
  savePreferences() {
    try { this.preferences({ autoOpen: this.autoOpen, view: this.data.view }); }
    catch (e) { new Notice(translate('saveError', { message: e.message })); }
  }
  currentEditor() {
    const workspace = this.app.workspace;
    const editor = workspace.getActiveViewOfType(MarkdownView);
    if (editor) return editor;
    // The file explorer can keep focus while the note opens in the main pane.
    const recent = workspace.getMostRecentLeaf()?.view;
    return recent instanceof MarkdownView && recent.file === workspace.getActiveFile() ? recent : null;
  }
  scheduleAutoOpen() {
    if (this.disposed) return;
    clearTimeout(this.openTimer);
    const request = this.openRequest = {};
    const attempt = async (previous, retry = 0) => {
      const editor = this.currentEditor();
      if (!editor?.file || (previous && previous !== editor)) return;
      const { leaf, file } = editor;
      if (file.path !== this.notePath) {
        this.markdownLeaves.delete(leaf);
        return;
      }
      if (!this.autoOpen || this.markdownLeaves.has(leaf) || this.storageError || this.source === null) return;
      try {
        await leaf.setViewState({ type: VIEW, active: true });
        // A busy leaf can resolve setViewState without applying the change.
        if (this.openRequest !== request || leaf.view !== editor || editor.file !== file) return;
        const delay = [50, 150, 400, 900][retry];
        if (delay) this.openTimer = setTimeout(() => attempt(editor, retry + 1), delay);
      } catch (error) {
        console.error('Trigger List: failed to open task view', error);
      }
    };
    this.openTimer = setTimeout(() => attempt(), 0);
  }
  async onload() {
    setLanguage(getLanguage?.());
    this.day = localDate();
    const dayTimer = setInterval(() => this.refreshForDate(), 30000); dayTimer.unref?.();
    this.register(() => clearInterval(dayTimer));
    this.queue = Promise.resolve(); this.undoStack = []; this.data = initialData();
    this.disposed = false;
    this.autoOpen = true;
    this.markdownLeaves = new WeakSet();
    try {
      const prefs = this.preferences();
      this.autoOpen = prefs?.autoOpen !== false;
      if (['kanban', 'mindmap', 'outline'].includes(prefs?.view)) this.data.view = prefs.view;
    } catch (e) { console.warn('Trigger List: failed to read preferences', e); }
    this.addSettingTab(new TriggerSettings(this.app, this));
    this.notePath = DEFAULT_NOTE; this.source = null; this.storageError = null;
    this.registerView(VIEW, leaf => new TriggerView(leaf, this));
    this.register(() => {
      for (const view of this.loadedViews()) {
        view.cancelCardDrag?.(); view.disposeCardEffects(); view.disposeDateWatcher(); view.disposeMap();
      }
    });
    this.addRibbonIcon('shovel', translate('pluginName'), () => this.open());
    this.addCommand({ id: 'open', name: translate('openCommand'), callback: () => this.open() });
    this.addCommand({ id: 'recall', name: translate('recall'), callback: () => this.startRecall() });
    this.addCommand({ id: 'open-note', name: translate('openNoteCommand'), callback: () => this.openNote() });
    this.addCommand({ id: 'add-task', name: translate('addTaskCommand'), callback: () => new EditModal(this, 'task').open() });
    this.addCommand({ id: 'export', name: translate('exportCommand'), callback: () => this.exportMarkdown() });
    this.addCommand({ id: 'undo', name: translate('undoCommand'), callback: () => this.undo() });
    this.register(() => clearTimeout(this.reloadTimer));
    const vault = this.app.vault;
    for (const event of ['modify', 'create', 'delete']) this.registerEvent(vault.on(event, file => {
      if (file.path === this.notePath) this.scheduleReload();
    }));
    this.registerEvent(vault.on('rename', (file, oldPath) => {
      if (oldPath === this.notePath) { this.notePath = file.path; this.scheduleReload(); }
    }));
    this.registerEvent(this.app.workspace.on('file-open', () => this.scheduleAutoOpen()));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.scheduleAutoOpen()));
    this.register(() => { this.disposed = true; this.openRequest = null; clearTimeout(this.openTimer); });
    // The vault's file index is ready at this point, including during app startup.
    this.app.workspace.onLayoutReady(() => {
      if (this.disposed) return;
      this.ready = this.enqueue(async () => {
        try { await this.initializeNote(); this.scheduleAutoOpen(); } catch (e) { this.reportStorageError(e); }
      });
    });
  }
  refreshForDate() {
    const today = localDate();
    if (today !== this.day) { this.day = today; this.refresh(); }
  }
  enqueue(fn) {
    const run = this.queue.then(fn); this.queue = run.catch(() => {}); return run;
  }
  async initializeNote() {
    const vault = this.app.vault;
    let file = vault.getAbstractFileByPath(DEFAULT_NOTE);
    if (!file) {
      // Find a renamed source note by its explicit markers, without any settings file.
      for (const candidate of vault.getMarkdownFiles()) {
        if (!(await vault.cachedRead(candidate)).includes('<!-- trigger-list:start -->')) continue;
        if (file) throw Error(translate('multipleNotes'));
        file = candidate;
      }
      if (!file) file = await vault.create(DEFAULT_NOTE, newNote(initialData()));
    }
    if (!(file instanceof TFile)) throw Error(translate('notePathIsFolder'));
    this.notePath = file.path;
    await this.readSource();
  }
  async readSource() {
    const file = this.app.vault.getAbstractFileByPath(this.notePath);
    if (!(file instanceof TFile)) throw Error(translate('noteMoved'));
    const text = await this.app.vault.read(file);
    if (text !== this.source) {
      const next = readNote(text, this.data.view);
      this.data = next; this.source = text; this.undoStack = [];
    }
    this.storageError = null; this.refresh();
  }
  reportStorageError(error) {
    const changed = this.storageError !== error.message;
    this.storageError = error.message;
    if (changed) new Notice(translate('storageErrorNotice', { message: error.message }), 8000);
    this.refresh();
  }
  scheduleReload() {
    clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout(() => this.reloadFromNote(), 400);
  }
  reloadFromNote() {
    return this.enqueue(async () => { try { await this.readSource(); } catch (e) { this.reportStorageError(e); } });
  }
  setView(view) { this.data.view = view; this.savePreferences(); this.refresh(); }
  async startRecall() {
    await this.queue;
    if (this.storageError || this.source === null) {
      new Notice(this.storageError || translate('noteUnavailable'));
      return;
    }
    new RecallModal(this).open();
  }
  async openNote() {
    await this.queue;
    const file = this.app.vault.getAbstractFileByPath(this.notePath);
    if (!(file instanceof TFile)) return new Notice(translate('noteMissing'));
    const leaf = this.app.workspace.getLeaf('tab');
    this.markdownLeaves.add(leaf);
    try { await leaf.openFile(file); }
    catch (error) { this.markdownLeaves.delete(leaf); throw error; }
  }
  async open() {
    let leaf = this.app.workspace.getLeavesOfType(VIEW)[0];
    if (!leaf) { leaf = this.app.workspace.getLeaf('tab'); await leaf.setViewState({ type: VIEW, active: true }); }
    await this.app.workspace.revealLeaf(leaf);
  }
  *loadedViews() {
    // Deferred tabs render the current data in TriggerView.onOpen when activated.
    for (const { view } of this.app.workspace.getLeavesOfType(VIEW)) {
      if (view instanceof TriggerView) yield view;
    }
  }
  refresh() {
    for (const view of this.loadedViews()) {
      // A broken tab must not turn a successful read or write into a storage error.
      try { view.render(); }
      catch (error) { console.error('Trigger List: failed to render view', error); }
    }
  }
  async persistNote(next, expectedSource) {
    const file = this.app.vault.getAbstractFileByPath(this.notePath);
    if (!(file instanceof TFile)) throw Error(translate('noteMissing'));
    const text = await this.app.vault.process(file, current => {
      if (current !== expectedSource) throw Error(translate('noteChanged'));
      return writeNote(next, current);
    });
    this.source = text; this.data = next; this.storageError = null;
  }
  mutate(fn, expectedSource) {
    return this.enqueue(async () => {
      if (this.source === null || this.storageError) throw Error(translate('noteUnavailable'));
      if (expectedSource !== undefined && expectedSource !== this.source) throw Error(translate('formStale'));
      const previous = this.data; const next = JSON.parse(JSON.stringify(previous)); fn(next); validate(next);
      try { await this.persistNote(next, this.source); }
      catch (e) { await this.readSource().catch(error => this.reportStorageError(error)); throw e; }
      this.undoStack.push(previous); if (this.undoStack.length > 50) this.undoStack.shift(); this.refresh();
    });
  }
  async safeMutate(fn) { try { await this.mutate(fn); } catch (e) { new Notice(translate('saveError', { message: e.message })); this.refresh(); } }
  async undo() {
    try {
      await this.enqueue(async () => {
        if (!this.undoStack.length) { new Notice(translate('nothingToUndo')); return; }
        if (this.storageError) throw Error(translate('fixNote'));
        const previous = { ...this.undoStack[this.undoStack.length - 1], view: this.data.view };
        try { await this.persistNote(previous, this.source); }
        catch (e) { await this.readSource().catch(error => this.reportStorageError(error)); throw e; }
        this.undoStack.pop(); this.refresh();
      });
    } catch (e) { new Notice(translate('undoError', { message: e.message })); }
  }
  async exportMarkdown() {
    try {
      await this.queue;
      if (this.storageError || this.source === null) throw Error(translate('fixTaskNote'));
      const name = `${translate('pluginName')} ${new Date().toISOString().replace(/[:.]/g, '-')}.md`;
      const file = await this.app.vault.create(name, markdown(this.data));
      if (file instanceof TFile) await this.app.workspace.getLeaf('tab').openFile(file);
      new Notice(translate('exportCreated'));
    } catch (e) { new Notice(translate('exportError', { message: e.message })); }
  }
}
module.exports = TriggerPlugin;
