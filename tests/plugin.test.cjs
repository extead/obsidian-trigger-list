const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { readNote } = require('../src/model');
// A small DOM harness for event and rendering tests; visual layout needs Obsidian.
class Element {
  constructor(tag, document) { this.tagName = tag; this.ownerDocument = document; this.children = []; this.listeners = {}; this.style = {}; this.dataset = {}; this.attributes = {}; this.value = ''; this.textContent = ''; this.className = ''; this.classList = { add: c => this.className += ` ${c}`, remove: c => { this.className = this.className.split(' ').filter(x => x !== c).join(' '); } }; }
  appendChild(node) { node.parent = this; this.children.push(node); return node; }
  replaceChildren() { this.children = []; }
  setAttribute(k, v) { this.attributes[k] = v; }
  addEventListener(event, fn) { (this.listeners[event] ||= []).push(fn); }
  async fire(event, extra = {}) { for (const fn of this.listeners[event] || []) await fn({ preventDefault() {}, stopPropagation() {}, ...extra }); }
  closest(selector) { let node = this; while (node) { if (selector.split(',').some(part => part.trim().startsWith('.') ? node.className.split(' ').includes(part.trim().slice(1)) : node.tagName === part.trim())) return node; node = node.parent; } return null; }
  remove() { this.parent.children = this.parent.children.filter(x => x !== this); }
  focus() { this.ownerDocument.activeElement = this; }
  contains(node) { return all(this).includes(node); }
  getBoundingClientRect() { return { top: 100, height: 60 }; }
  querySelectorAll(selector) { return all(this).slice(1).filter(node => node.className.split(' ').includes(selector.slice(1))); }
  get childElementCount() { return this.children.length; }
}
const document = { createElement: tag => new Element(tag, document), listeners: {}, addEventListener: Element.prototype.addEventListener, removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(x => x !== fn); }, elementFromPoint: () => null };
const all = root => [root, ...root.children.flatMap(all)];
const find = (root, text) => all(root).find(x => x.tagName === 'button' && x.textContent === text);
const notices = [];
let viewConstructor;
class TFile { constructor(path, text) { this.path = path; this.text = text; } }
class Vault {
  constructor() { this.files = new Map(); this.events = {}; this.failSave = false; }
  getAbstractFileByPath(path) { return this.files.get(path) || null; }
  getMarkdownFiles() { return [...this.files.values()].filter(f => f.path.endsWith('.md')); }
  async read(file) { return file.text; }
  async cachedRead(file) { return file.text; }
  async create(path, text) { if (this.files.has(path)) throw Error('File exists'); const file = new TFile(path, text); this.files.set(path, file); this.emit('create', file); return file; }
  async process(file, fn) { if (this.failSave) throw Error('Disk full'); const next = fn(file.text); file.text = next; this.emit('modify', file); return next; }
  on(event, fn) { (this.events[event] ||= []).push(fn); return {}; }
  emit(event, ...args) { for (const fn of this.events[event] || []) fn(...args); }
}
class Plugin {
  constructor() {
    this.commands = []; this.leaves = []; this.openedFiles = [];
    const preferences = new Map();
    const workspace = {
      getLeavesOfType: () => this.leaves, onLayoutReady: fn => fn(),
      on: (event, fn) => { workspace[event] = fn; },
      getMostRecentLeaf: () => null,
      getActiveViewOfType: type => workspace.editor instanceof type ? workspace.editor : null,
      getLeaf: () => ({
        openFile: async file => this.openedFiles.push(file)
      })
    };
    this.app = { vault: new Vault(), workspace, loadLocalStorage: key => preferences.get(key),
      saveLocalStorage: (key, value) => preferences.set(key, value) };
  }
  addSettingTab(tab) { this.settings = tab; }
  get noteFile() { return this.app.vault.getAbstractFileByPath(this.notePath); }
  loadData() { throw Error('Legacy storage must never be read'); }
  saveData() { throw Error('Legacy storage must never be written'); }
  registerView(type, factory) { viewConstructor = factory; }
  registerEvent() {}
  register() {}
  addRibbonIcon() {}
  addCommand(cmd) { this.commands.push(cmd); }
}
class ItemView { constructor() { this.contentEl = new Element('div', document); } }
class Modal { constructor() { this.modalEl = new Element('div', document); this.contentEl = new Element('div', document); } open() { Modal.current = this; this.onOpen(); } close() { this.onClose(); } }
class MarkdownView {}
class PluginSettingTab { constructor() { this.containerEl = new Element('div', document); } }
class Setting {
  constructor(container) { this.container = container; }
  setName() { return this; }
  setDesc() { return this; }
  addToggle(configure) { configure(this); }
  setValue(value) { this.container.enabled = value; return this; }
  onChange(fn) { this.container.toggle = fn; }
}
let appLanguage = 'ru';
const original = Module._load;
Module._load = function(name, ...args) { return name === 'obsidian' ? { Plugin, ItemView, MarkdownView, PluginSettingTab, Setting, Modal, getLanguage: () => appLanguage, setIcon: (node, name) => node.setAttribute('data-icon', name), Notice: class { constructor(message) { notices.push(message); } }, TFile } : original.call(this, name, ...args); };
const TriggerPlugin = require('../main.js'); Module._load = original;
async function setup() { const plugin = new TriggerPlugin(); await plugin.onload(); await plugin.ready; clearTimeout(plugin.reloadTimer); const view = viewConstructor({}, plugin); plugin.leaves.push({ view }); await view.onOpen(); return { plugin, view }; }
test('one data set renders in Kanban, mind map and outline with functional controls', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => d.tasks.push({ id: 't', title: 'Проверить договор', categoryId: d.categories[0].id, status: 'today', done: false }));
  assert.equal(all(view.contentEl).filter(x => x.className.includes('tl-column ')).length, 4);
  for (const tab of ['Майндмэп', 'Список', 'Канбан']) { await find(view.contentEl, tab).fire('click'); await plugin.queue; if (tab === 'Майндмэп') assert.ok(view.graph.cy.getElementById('task:t').length); else assert.ok(find(view.contentEl, 'Проверить договор')); }
  const card = all(view.contentEl).find(x => x.className.startsWith('tl-card ' ) || x.className === 'tl-card');
  assert.equal(all(card).some(x => x.tagName === 'select'), false);
  await find(view.contentEl, 'Проверить договор').fire('click');
  const status = all(Modal.current.contentEl).filter(x => x.tagName === 'select')[0];
  status.value = 'waiting'; await status.fire('change');
  await all(Modal.current.contentEl).find(x => x.tagName === 'form').fire('submit');
  assert.equal(plugin.data.tasks[0].status, 'waiting');
  const done = all(view.contentEl).find(x => x.attributes['aria-label'] === 'Выполнено: Проверить договор'); done.checked = true; await done.fire('change'); await plugin.queue;
  assert.equal(plugin.data.tasks[0].done, true); assert.equal(find(view.contentEl, 'Проверить договор'), undefined);
  await plugin.undo(); assert.ok(find(view.contentEl, 'Проверить договор'));
});
test('add and edit modal persists task; deletion can be undone', async () => {
  const { plugin, view } = await setup();
  await find(view.contentEl, '+ Задача').fire('click');
  const modal = Modal.current; const input = all(modal.contentEl).find(x => x.tagName === 'input'); input.value = 'Новая задача';
  await all(modal.contentEl).find(x => x.tagName === 'form').fire('submit');
  assert.equal(plugin.data.tasks[0].title, 'Новая задача');
  await find(view.contentEl, 'Новая задача').fire('click');
  all(Modal.current.contentEl).find(x => x.tagName === 'input').value = 'Изменённая задача';
  await all(Modal.current.contentEl).find(x => x.tagName === 'form').fire('submit');
  assert.equal(readNote(plugin.noteFile.text).tasks[0].title, 'Изменённая задача');
  await find(view.contentEl, '×').fire('click'); await plugin.queue; assert.equal(plugin.data.tasks.length, 0);
  await plugin.undo(); assert.equal(plugin.data.tasks.length, 1);
});
test('failed save keeps original state; queued mutations do not overwrite one another', async () => {
  const { plugin } = await setup(); const original = JSON.stringify(plugin.data); plugin.app.vault.failSave = true;
  await assert.rejects(plugin.mutate(d => d.view = 'outline'), /Disk full/); assert.equal(JSON.stringify(plugin.data), original);
  plugin.app.vault.failSave = false;
  await Promise.all([plugin.mutate(d => d.view = 'mindmap'), plugin.mutate(d => d.tasks.push({ id: 'q', title: 'Задача', categoryId: null, status: 'think', done: false }))]);
  assert.equal(plugin.data.view, 'mindmap'); assert.equal(readNote(plugin.noteFile.text).tasks.length, 1);
});
test('unrelated note with default filename is not overwritten', async () => {
  const plugin = new TriggerPlugin(); const text = '# Моя личная заметка\nНе изменять';
  const file = await plugin.app.vault.create('Trigger List.md', text); await plugin.onload(); await plugin.ready;
  assert.equal(file.text, text); assert.ok(plugin.storageError); await assert.rejects(plugin.mutate(d => d.tasks = []));
});
test('Kanban drag and drop updates status and survives reload', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => d.tasks.push({ id: 'drag', title: 'Перенести', categoryId: null, status: 'todo', done: false }));
  const col = all(view.contentEl).find(x => x.className.includes('tl-today'));
  await col.fire('drop', { dataTransfer: { getData: () => 'drag' } }); await plugin.queue;
  assert.equal(plugin.data.tasks[0].status, 'today');
  const reloaded = new TriggerPlugin(); reloaded.app.vault = plugin.app.vault; await reloaded.onload(); await reloaded.ready;
  assert.equal(reloaded.data.tasks[0].status, 'today');
});
test('category removal preserves children and tasks and clears obsolete filter', async () => {
  const { plugin, view } = await setup(); const cat = plugin.data.categories.find(c => c.title === 'Медицина'); const parent = cat.parentId;
  await plugin.mutate(d => d.tasks.push({ id: 'keep', title: 'Сохранить', categoryId: cat.id, status: 'todo', done: false }));
  view.category = cat.id; await plugin.mutate(d => d.view = 'outline');
  const edit = all(view.contentEl).find(x => x.attributes['aria-label'] === `Изменить категорию: ${cat.title}`); await edit.fire('click');
  await find(Modal.current.contentEl, 'Удалить категорию').fire('click');
  assert.equal(view.category, ''); assert.equal(plugin.data.tasks[0].categoryId, parent);
  assert.ok(plugin.data.categories.filter(c => c.parentId === parent).some(c => c.title === 'Стоматолог'));
  await plugin.undo(); assert.equal(plugin.data.tasks[0].categoryId, cat.id);
});
test('manual changes refresh all views and clear undo, UI writes back into the note', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => d.tasks.push({ id: 'live', title: 'До', categoryId: null, status: 'todo', done: false }));
  plugin.noteFile.text = plugin.noteFile.text.replace('До #tl/todo', 'После #tl/waiting');
  await plugin.reloadFromNote();
  assert.equal(plugin.data.tasks[0].title, 'После'); assert.equal(plugin.data.tasks[0].status, 'waiting'); assert.equal(plugin.undoStack.length, 0);
  assert.ok(find(view.contentEl, 'После'));
  await plugin.mutate(d => d.tasks[0].done = true); assert.match(plugin.noteFile.text, /\[x\] После #tl\/waiting/);
});
test('external edits racing with a UI operation are preserved and refreshed', async () => {
  const { plugin } = await setup();
  const manual = plugin.noteFile.text.replace('<!-- trigger-list:end -->', '- [ ] Вручную #tl/think\n<!-- trigger-list:end -->');
  plugin.noteFile.text = manual;
  await assert.rejects(plugin.mutate(d => d.tasks.push({ id: 'conflict', title: 'Из UI', categoryId: null, status: 'todo', done: false })), /изменена вручную/);
  assert.equal(plugin.noteFile.text, manual); assert.equal(plugin.data.tasks[0].title, 'Вручную');
});
test('invalid manual edits block writes until corrected without deleting note contents', async () => {
  const { plugin } = await setup(); const valid = plugin.noteFile.text;
  const invalid = valid.replace('<!-- trigger-list:end -->', 'Неподдерживаемый текст\n<!-- trigger-list:end -->'); plugin.noteFile.text = invalid;
  await plugin.reloadFromNote(); assert.ok(plugin.storageError);
  await assert.rejects(plugin.mutate(d => d.tasks = [])); assert.equal(plugin.noteFile.text, invalid);
  plugin.noteFile.text = valid; await plugin.reloadFromNote(); assert.equal(plugin.storageError, null);
  await plugin.mutate(d => d.tasks.push({ id: 'fixed', title: 'Исправлено', categoryId: null, status: 'todo', done: false }));
});
test('source note can be opened and renamed source is found after reload', async () => {
  const { plugin } = await setup(); await plugin.openNote(); assert.equal(plugin.openedFiles[0], plugin.noteFile);
  const vault = plugin.app.vault, file = plugin.noteFile, old = file.path;
  vault.files.delete(old); file.path = 'Задачи.md'; vault.files.set(file.path, file); vault.emit('rename', file, old);
  assert.equal(plugin.notePath, 'Задачи.md');
  const reloaded = new TriggerPlugin(); reloaded.app.vault = vault; await reloaded.onload(); await reloaded.ready;
  assert.equal(reloaded.notePath, 'Задачи.md'); assert.equal(vault.files.size, 1);
});
test('vault modify event automatically reloads the note after debounce', async () => {
  const { plugin, view } = await setup();
  plugin.noteFile.text = plugin.noteFile.text.replace('<!-- trigger-list:end -->', '- [ ] Из редактора #tl/today\n<!-- trigger-list:end -->');
  plugin.app.vault.emit('modify', plugin.noteFile);
  await new Promise(resolve => setTimeout(resolve, 450)); await plugin.queue;
  assert.ok(find(view.contentEl, 'Из редактора')); assert.equal(plugin.data.tasks[0].status, 'today');
});
test('an open modal cannot overwrite a newer source revision', async () => {
  const { plugin, view } = await setup();
  await find(view.contentEl, '+ Задача').fire('click'); const modal = Modal.current;
  all(modal.contentEl).find(x => x.tagName === 'input').value = 'Старая форма';
  plugin.noteFile.text = plugin.noteFile.text.replace('<!-- trigger-list:end -->', '- [ ] Новее #tl/todo\n<!-- trigger-list:end -->'); await plugin.reloadFromNote();
  await all(modal.contentEl).find(x => x.tagName === 'form').fire('submit');
  assert.equal(plugin.data.tasks.length, 1); assert.equal(plugin.data.tasks[0].title, 'Новее');
  assert.ok(all(modal.contentEl).some(x => x.textContent.includes('откройте форму заново')));
});
test('category autocomplete searches path, selects by keyboard and persists category', async () => {
  const { plugin, view } = await setup(); await find(view.contentEl, '+ Задача').fire('click');
  const root = Modal.current.contentEl;
  all(root).find(x => x.tagName === 'input').value = 'Убраться';
  const input = all(root).find(x => x.attributes.role === 'combobox');
  input.value = 'дом бал'; await input.fire('input');
  const matches = all(root).filter(x => x.attributes.role === 'option');
  assert.equal(matches.length, 1); assert.match(matches[0].textContent, /Личная жизнь \/ Дом \/ дача \/ Уборка \/ Балкон/);
  await input.fire('keydown', { key: 'ArrowDown' }); await input.fire('keydown', { key: 'Enter' });
  assert.equal(input.attributes['aria-expanded'], 'false');
  await all(root).find(x => x.tagName === 'form').fire('submit');
  assert.equal(plugin.data.tasks[0].categoryId, plugin.data.categories.find(c => c.title === 'Балкон').id);
});
test('autocomplete rejects unmatched input and supports clicking a suggestion and clearing it', async () => {
  const { plugin, view } = await setup(); await find(view.contentEl, '+ Задача').fire('click'); const root = Modal.current.contentEl;
  all(root).find(x => x.tagName === 'input').value = 'Задача';
  const input = all(root).find(x => x.attributes.role === 'combobox');
  input.value = 'Нет такой категории'; await input.fire('input');
  await all(root).find(x => x.tagName === 'form').fire('submit'); assert.equal(plugin.data.tasks.length, 0);
  input.value = 'Стоматолог'; await input.fire('input');
  await all(root).find(x => x.attributes.role === 'option').fire('click');
  assert.match(input.value, /Медицина \/ Стоматолог/);
  input.value = ''; await input.fire('input'); await input.fire('keydown', { key: 'Escape' });
  await all(root).find(x => x.tagName === 'form').fire('submit'); assert.equal(plugin.data.tasks[0].categoryId, null);
});
test('card drop inserts before or after target and persists list order after reload', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => { d.tasks = ['a', 'b', 'c'].map((id, i) => ({ id, title: id, categoryId: d.categories[i].id, status: 'todo', done: false })); });
  let target = all(view.contentEl).find(x => x.dataset.taskId === 'a');
  await target.fire('drop', { clientY: 105, dataTransfer: { getData: () => 'c' } }); await plugin.queue;
  assert.deepEqual(plugin.data.tasks.map(t => t.id), ['c', 'a', 'b']);
  target = all(view.contentEl).find(x => x.dataset.taskId === 'b');
  await target.fire('drop', { clientY: 155, dataTransfer: { getData: () => 'c' } }); await plugin.queue;
  assert.deepEqual(plugin.data.tasks.map(t => t.id), ['a', 'b', 'c']);
  const reloaded = new TriggerPlugin(); reloaded.app.vault = plugin.app.vault; await reloaded.onload(); await reloaded.ready;
  assert.deepEqual(reloaded.data.tasks.map(t => t.id), ['a', 'b', 'c']);
});
test('outline keyboard reordering preserves categories, statuses and keyboard focus', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => { d.tasks = ['a', 'b'].map(id => ({ id, title: id, categoryId: d.categories[0].id, status: id === 'a' ? 'todo' : 'think', done: false })); });
  plugin.setView('outline'); const card = all(view.contentEl).find(x => x.dataset.taskId === 'b');
  await card.fire('keydown', { target: card, altKey: true, key: 'ArrowUp' });
  assert.deepEqual(plugin.data.tasks.map(t => t.id), ['b', 'a']); assert.equal(plugin.data.tasks[0].status, 'think');
  assert.equal(document.activeElement.dataset.taskId, 'b');
  await plugin.undo(); assert.deepEqual(plugin.data.tasks.map(t => t.id), ['a', 'b']);
});
const byClass = (root, cls) => all(root).filter(x => x.className.split(' ').includes(cls));
test('Recall command waits for the note and saves a task without opening a view', async () => {
  const plugin = new TriggerPlugin();
  await plugin.onload();
  const command = plugin.commands.find(cmd => cmd.id === 'recall');
  assert.equal(command.name, 'Вспомнить');
  await command.callback();
  const form = byClass(Modal.current.contentEl, 'tl-recall-form')[0];
  form.children[0].value = 'Записаться на осмотр';
  await form.fire('submit');
  const [task] = readNote(plugin.noteFile.text).tasks;
  assert.equal(task.title, 'Записаться на осмотр');
  assert.equal(task.categoryId, plugin.data.categories[0].id);
  assert.equal(plugin.leaves.length, 0);
  Modal.current.close();
  clearTimeout(plugin.reloadTimer);
});
test('Recall walks three levels in tree order and captures multiple tasks per prompt', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => {
    d.categories = [...d.categories.slice(0, 4),
      { id: 'deep', title: 'Четвёртый уровень', parentId: d.categories[2].id },
      { id: 'other', title: 'Работа', parentId: null }];
  });
  view.query = 'no matches';
  await find(view.contentEl, 'Вспомнить').fire('click');
  const root = Modal.current.contentEl;
  const path = () => byClass(root, 'tl-recall-path')[0].textContent;
  const click = text => find(root, text).fire('click');
  assert.equal(path(), 'Здоровье');
  assert.equal(find(root, 'Назад').disabled, true);
  await click('Далее');
  assert.equal(path(), 'Здоровье → Медицина');
  await click('Далее');
  assert.equal(path(), 'Здоровье → Медицина → Стоматолог');
  const form = byClass(root, 'tl-recall-form')[0], input = form.children[0];
  for (const title of ['Записаться', 'Уточнить цену']) {
    input.value = title;
    await input.fire('input');
    assert.equal(find(root, 'Далее').disabled, true);
    await form.fire('submit');
    assert.equal(input.value, '');
  }
  const saved = readNote(plugin.noteFile.text).tasks;
  assert.deepEqual(saved.map(t => t.title), ['Уточнить цену', 'Записаться']);
  assert.ok(saved.every(t => t.categoryId === plugin.data.categories[2].id && t.status === 'todo'));
  await click('Далее');
  assert.equal(path(), 'Здоровье → Медицина → Медосмотр');
  await click('Назад');
  assert.deepEqual(byClass(root, 'tl-recall-captured')[0].children.map(item => item.textContent), saved.map(t => t.title));
  await click('Далее');
  await click('Далее');
  assert.equal(path(), 'Работа');
  await click('Завершить');
  assert.equal(notices.at(-1), 'Обзор завершён. Добавлено задач: 2.');
  assert.equal(view.query, 'no matches');
});

test('Recall keeps a failed draft for retry and handles an empty category tree', async () => {
  const { plugin, view } = await setup();
  await find(view.contentEl, 'Вспомнить').fire('click');
  const root = Modal.current.contentEl;
  const form = byClass(root, 'tl-recall-form')[0], input = form.children[0];
  plugin.app.vault.failSave = true;
  input.value = 'Тест';
  await form.fire('submit');
  assert.equal(input.value, 'Тест');
  assert.ok(byClass(root, 'tl-error')[0].textContent);
  plugin.app.vault.failSave = false;
  await form.fire('submit');
  assert.equal(plugin.data.tasks.length, 1);
  Modal.current.close();
  await plugin.mutate(d => { d.categories = []; d.tasks = []; });
  await find(view.contentEl, 'Вспомнить').fire('click');
  assert.ok(find(Modal.current.contentEl, 'Закрыть'));
});
const stepTitle = step => all(step).find(x => x.tagName === 'input');
const directButton = (parent, text) => parent.children.find(x => x.tagName === 'button' && x.textContent === text);
const setCategory = async (root, text) => {
  const input = all(root).find(x => x.attributes.role === 'combobox'); input.value = text; await input.fire('input');
  await all(root).find(x => x.attributes.role === 'option').fire('click');
};
test('create multi-level chains with parallel branches and autocomplete for each category', async () => {
  const { plugin, view } = await setup(); await find(view.contentEl, '+ Задача').fire('click');
  const root = Modal.current.contentEl; all(root).find(x => x.tagName === 'input').value = 'Сделать тёплый шов';
  await setCategory(root, 'Дом / дача');
  const editor = byClass(root, 'tl-chain-editor')[0];
  await directButton(editor, '+ Следующий шаг').fire('click');
  let step = byClass(editor, 'tl-chain-step')[0]; stepTitle(step).value = 'Провести трубу';
  await directButton(step, '+ Следующий шаг').fire('click');
  let next = byClass(step, 'tl-chain-step').find(node => node !== step); stepTitle(next).value = 'Добавить провода';
  await directButton(next, '+ Следующий шаг').fire('click');
  stepTitle(byClass(next, 'tl-chain-step').find(node => node !== next)).value = 'Сделать пол';
  await directButton(editor, '+ Следующий шаг').fire('click');
  const sibling = byClass(editor, 'tl-chain-level')[0].children[1]; stepTitle(sibling).value = 'Написать коллеге';
  await setCategory(sibling, 'Работа / Люди / Коллеги');
  await all(root).find(x => x.tagName === 'form').fire('submit');
  assert.equal(plugin.data.tasks.length, 5);
  const tasks = plugin.data.tasks, seal = tasks.find(t => t.title === 'Сделать тёплый шов'), pipe = tasks.find(t => t.title === 'Провести трубу');
  assert.equal(pipe.afterId, seal.id); assert.equal(tasks.find(t => t.title === 'Добавить провода').afterId, pipe.id);
  const colleague = tasks.find(t => t.title === 'Написать коллеге'); assert.equal(colleague.afterId, seal.id); assert.notEqual(colleague.categoryId, pipe.categoryId);
  assert.ok(find(view.contentEl, seal.title)); assert.equal(find(view.contentEl, pipe.title), undefined);
  assert.equal(readNote(plugin.noteFile.text).tasks.length, 5);
  await plugin.mutate(d => d.tasks.find(t => t.id === seal.id).done = true);
  for (const mode of ['kanban', 'outline', 'mindmap']) {
    plugin.setView(mode);
    if (mode === 'mindmap') {
      assert.ok(view.graph.cy.getElementById(`task:${pipe.id}`).length);
      assert.ok(view.graph.cy.getElementById(`task:${colleague.id}`).length);
      assert.ok(view.graph.cy.getElementById(`task:${tasks.find(t => t.title === 'Добавить провода').id}`).hasClass('planned'));
    } else {
      assert.ok(find(view.contentEl, pipe.title)); assert.ok(find(view.contentEl, colleague.title)); assert.equal(find(view.contentEl, 'Добавить провода'), undefined);
    }
  }
  plugin.setView('kanban'); await plugin.undo(); assert.ok(find(view.contentEl, seal.title)); assert.equal(find(view.contentEl, pipe.title), undefined);
});
test('chain editor reloads saved descendants, preserves completion, and removes a branch with undo', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => { d.tasks = [
    { id: 'root', title: 'Начало', categoryId: null, status: 'today', done: false },
    { id: 'next', title: 'Дальше', categoryId: null, status: 'todo', done: true, afterId: 'root' },
    { id: 'last', title: 'Потом', categoryId: null, status: 'think', done: false, afterId: 'next' },
    { id: 'other', title: 'Другая ветка', categoryId: null, status: 'waiting', done: false, afterId: 'root' }
  ]; });
  await find(view.contentEl, 'Начало').fire('click');
  let root = Modal.current.contentEl, steps = byClass(root, 'tl-chain-step'); assert.equal(steps.length, 3);
  stepTitle(steps[0]).value = 'Изменённый шаг';
  await all(root).find(x => x.tagName === 'form').fire('submit');
  assert.equal(plugin.data.tasks.find(t => t.id === 'next').done, true);
  assert.equal(plugin.data.tasks.find(t => t.id === 'next').title, 'Изменённый шаг');
  await find(view.contentEl, 'Начало').fire('click'); root = Modal.current.contentEl;
  const heading = byClass(byClass(root, 'tl-chain-step')[0], 'tl-chain-heading')[0]; await directButton(heading, '×').fire('click');
  await all(root).find(x => x.tagName === 'form').fire('submit');
  assert.deepEqual(plugin.data.tasks.map(t => t.id), ['root', 'other']);
  await plugin.undo(); assert.deepEqual(plugin.data.tasks.map(t => t.id), ['root', 'next', 'last', 'other']);
  await find(view.contentEl, '×').fire('click'); await plugin.queue; assert.equal(plugin.data.tasks.length, 0);
  await plugin.undo(); assert.equal(plugin.data.tasks.length, 4);
});
test('empty successor blocks saving, while removing its draft restores normal save', async () => {
  const { plugin, view } = await setup(); await find(view.contentEl, '+ Задача').fire('click'); const root = Modal.current.contentEl;
  all(root).find(x => x.tagName === 'input').value = 'Начало';
  const editor = byClass(root, 'tl-chain-editor')[0]; await directButton(editor, '+ Следующий шаг').fire('click');
  await all(root).find(x => x.tagName === 'form').fire('submit'); assert.equal(plugin.data.tasks.length, 0);
  const heading = byClass(root, 'tl-chain-heading')[0]; await directButton(heading, '×').fire('click');
  await all(root).find(x => x.tagName === 'form').fire('submit'); assert.equal(plugin.data.tasks.length, 1);
});
test('manual checkbox completion unlocks steps and reloading keeps the chain intact', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => { d.tasks = [
    { id: 'r', title: 'Первый', categoryId: null, status: 'todo', done: false },
    { id: 's', title: 'Второй', categoryId: null, status: 'todo', done: false, afterId: 'r' }
  ]; });
  plugin.noteFile.text = plugin.noteFile.text.replace('[ ] Первый', '[x] Первый'); await plugin.reloadFromNote();
  assert.ok(find(view.contentEl, 'Второй')); assert.equal(find(view.contentEl, 'Первый'), undefined);
  const reloaded = new TriggerPlugin(); reloaded.app.vault = plugin.app.vault; await reloaded.onload(); await reloaded.ready;
  assert.equal(reloaded.data.tasks.find(t => t.id === 's').afterId, 'r');
  plugin.noteFile.text = plugin.noteFile.text.replace('after:r', 'after:missing'); await plugin.reloadFromNote();
  assert.ok(plugin.storageError); await assert.rejects(plugin.mutate(d => d.tasks[0].done = false));
});
test('Kanban plus button sits next to title and creates a task with column status', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => d.tasks.push({ id: 'top', title: 'Карточка', categoryId: null, status: 'todo', done: false }));
  for (const col of byClass(view.contentEl, 'tl-column')) {
    assert.ok(col.children[0].className.includes('tl-column-head'));
    const head = col.children[0], add = head.children[1];
    assert.equal(head.children[0].tagName, 'h3'); assert.equal(add.textContent, '+');
    await add.fire('click');
    const status = all(Modal.current.contentEl).find(node => node.tagName === 'select');
    assert.ok(col.className.includes(`tl-${status.value}`));
    Modal.current.close();
  }
});
test('map exposes planned nodes, supports editing, and disables premature completion', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => { d.tasks = [
    { id: 'r', title: 'Сначала', categoryId: null, status: 'today', done: false },
    { id: 's', title: 'Позже', categoryId: d.categories[0].id, status: 'todo', done: false, afterId: 'r' }
  ]; });
  plugin.setView('mindmap'); view.graph.choose('task:s');
  assert.equal(find(view.contentEl, 'Выполнить').disabled, true);
  assert.ok(all(view.contentEl).some(node => node.textContent === 'Запланировано после: Сначала'));
  await find(view.contentEl, 'Изменить задачу').fire('click');
  all(Modal.current.contentEl).find(node => node.tagName === 'input').value = 'Будущий шаг';
  await all(Modal.current.contentEl).find(node => node.tagName === 'form').fire('submit');
  assert.equal(plugin.data.tasks.find(t => t.id === 's').title, 'Будущий шаг');
  view.graph.choose('task:r'); await find(view.contentEl, 'Выполнить').fire('click'); await plugin.queue;
  view.graph.choose('task:s'); assert.equal(find(view.contentEl, 'Выполнить').disabled, false);
  const graph = view.graph.cy; await view.onClose(); assert.equal(graph.destroyed(), true);
});
test('map dragging persists coordinates and planned visibility is independent from Kanban', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => { d.tasks = [
    { id: 'r', title: 'Сначала', categoryId: null, status: 'today', done: false },
    { id: 's', title: 'Потом', categoryId: null, status: 'todo', done: false, afterId: 'r' }
  ]; });
  plugin.setView('mindmap');
  view.graph.cy.getElementById('task:s').position({ x: 47.25, y: -99.5 }).emit('dragfree'); await plugin.queue;
  assert.deepEqual(readNote(plugin.noteFile.text).tasks.find(t => t.id === 's').mapPosition, { x: 47.25, y: -99.5 });
  const toggle = all(view.contentEl).find(node => node.tagName === 'label' && node.children.some(child => child.textContent === 'Запланированные крючки')).children[0];
  toggle.checked = false; await toggle.fire('change'); assert.equal(view.graph.cy.getElementById('task:s').length, 0);
  toggle.checked = true; await toggle.fire('change'); assert.equal(view.graph.cy.getElementById('task:s').length, 1);
  plugin.setView('kanban'); assert.equal(find(view.contentEl, 'Потом'), undefined);
  plugin.setView('mindmap'); assert.deepEqual(view.graph.cy.getElementById('task:s').position(), { x: 47.25, y: -99.5 });
  await view.onClose();
});
test('the first manual placement saves the map center and layout marker', async () => {
  const { plugin, view } = await setup();
  assert.doesNotMatch(plugin.noteFile.text, /<!-- tl:map /);
  plugin.setView('mindmap'); assert.deepEqual(view.graph.cy.getElementById('root').position(), { x: 0, y: 0 });
  view.graph.cy.getElementById('root').position({ x: 10, y: 20 }).emit('dragfree'); await plugin.queue;
  assert.match(plugin.noteFile.text, /<!-- tl:map layout:mindmap-v1 pos:10,20 -->/);
  assert.deepEqual(view.graph.cy.getElementById('root').position(), { x: 10, y: 20 });
  await view.onClose();
});

test('compact toolbar has no introductory header and extra actions close their menu', async () => {
  const { plugin, view } = await setup();
  assert.equal(byClass(view.contentEl, 'tl-header').length, 0);
  assert.equal(all(view.contentEl).some(node => node.textContent === 'Что мне надо сделать?'), false);
  const toolbar = byClass(view.contentEl, 'tl-toolbar')[0];
  const taskIndex = toolbar.children.indexOf(find(view.contentEl, '+ Задача'));
  assert.ok(taskIndex >= 0);
  assert.equal(toolbar.children[taskIndex + 1], find(view.contentEl, 'Вспомнить'));
  const menu = byClass(view.contentEl, 'tl-more-menu')[0]; menu.open = true;
  await find(menu, 'Открыть заметку').fire('click');
  assert.equal(menu.open, false); assert.equal(plugin.openedFiles[0], plugin.noteFile);
  menu.open = true; await menu.fire('keydown', { key: 'Escape' }); assert.equal(menu.open, false);
});

test('touch input avoids native card dragging and allows reordering through the task form', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(data => { data.tasks = ['a', 'b'].map(id => ({ id, title: id, categoryId: null, status: 'todo', done: false })); });
  const originalWindow = document.defaultView;
  try {
    document.defaultView = { matchMedia: () => ({ matches: true }) };
    view.render();
    for (const card of byClass(view.contentEl, 'tl-card')) assert.equal(card.draggable, false);
    await find(view.contentEl, 'b').fire('click');
    const root = Modal.current.contentEl, position = all(root).find(node => node.attributes['aria-label'] === 'Позиция в столбце');
    position.value = 'before:a';
    all(root).find(node => node.tagName === 'input').value = 'Изменённая b';
    await all(root).find(node => node.tagName === 'form').fire('submit');
    assert.deepEqual(plugin.data.tasks.map(task => task.id), ['b', 'a']);
    assert.equal(plugin.data.tasks[0].title, 'Изменённая b');
    assert.deepEqual(readNote(plugin.noteFile.text).tasks.map(task => task.id), ['b', 'a']);
  } finally { document.defaultView = originalWindow; }
});

test('task order options follow selected status and save can move a task to the end', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(data => { data.tasks = [
    { id: 'a', title: 'a', categoryId: null, status: 'todo', done: false },
    { id: 'b', title: 'b', categoryId: null, status: 'todo', done: false },
    { id: 'w', title: 'w', categoryId: null, status: 'waiting', done: false }
  ]; });
  await find(view.contentEl, 'a').fire('click'); const root = Modal.current.contentEl;
  const selects = all(root).filter(node => node.tagName === 'select');
  const position = all(root).find(node => node.attributes['aria-label'] === 'Позиция в столбце');
  position.value = 'before:b'; selects[0].value = 'waiting'; await selects[0].fire('change');
  assert.equal(position.value, '');
  assert.ok(position.children.some(option => option.value === 'before:w'));
  assert.equal(position.children.some(option => option.value === 'before:b'), false);
  position.value = 'end'; await all(root).find(node => node.tagName === 'form').fire('submit');
  assert.deepEqual(plugin.data.tasks.map(task => task.id), ['b', 'w', 'a']);
  assert.equal(plugin.data.tasks[2].status, 'waiting');
});


async function cardTouch(card, type, extra = {}) {
  const point = { identifier: extra.pointerId ?? 1, clientX: extra.clientX ?? 100, clientY: extra.clientY ?? 120 };
  await card.fire(`touch${type}`, { target: card, touches: type === 'end' || type === 'cancel' ? [] : [point], changedTouches: [point] });
  if (type === 'start') await new Promise(resolve => setTimeout(resolve, 420));
}

test('long press inserts cards before/after, moves to empty columns and persists with undo', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => { d.tasks = ['a', 'b', 'c'].map(id => ({ id, title: id, categoryId: d.categories[0].id, status: 'todo', done: false })); });
  clearTimeout(plugin.reloadTimer);
  const originalHitTest = document.elementFromPoint;
  const card = id => all(view.contentEl).find(x => x.dataset.taskId === id);
  const drag = async (id, target, y) => {
    clearTimeout(plugin.reloadTimer);
    const handle = card(id);
    document.elementFromPoint = () => card(id);
    await cardTouch(handle, 'start', { pointerId: 7, pointerType: 'touch', button: 0, clientX: 100, clientY: 120 });
    document.elementFromPoint = () => target;
    await cardTouch(handle, 'move', { pointerId: 7, clientX: 180, clientY: y });
    if (target.dataset.taskId) assert.ok(target.className.includes(y < 130 ? 'tl-drop-before' : 'tl-drop-after'));
    await cardTouch(handle, 'end', { pointerId: 7, clientX: 180, clientY: y }); await plugin.queue;
    assert.equal(byClass(view.contentEl, 'tl-drag-ghost').length, 0);
    assert.equal(byClass(view.contentEl, 'tl-dragging').length, 0);
  };
  try {
    await drag('c', card('a'), 105);
    assert.deepEqual(plugin.data.tasks.map(t => t.id), ['c', 'a', 'b']);
    await drag('c', card('b'), 155);
    assert.deepEqual(plugin.data.tasks.map(t => t.id), ['a', 'b', 'c']);
    await drag('a', byClass(view.contentEl, 'tl-today')[0], 120);
    assert.equal(plugin.data.tasks.find(t => t.id === 'a').status, 'today');
    assert.deepEqual(readNote(plugin.noteFile.text).tasks, plugin.data.tasks.map(t => ({ notes: '', ...t })));
    await drag('b', card('a'), 105);
    assert.equal(plugin.data.tasks.find(t => t.id === 'b').status, 'today');
    assert.deepEqual(plugin.data.tasks.filter(t => t.status === 'today').map(t => t.id), ['b', 'a']);
    await plugin.undo();
    assert.equal(plugin.data.tasks.find(t => t.id === 'b').status, 'todo');
  } finally { document.elementFromPoint = originalHitTest; }
});

test('touch drag cancellation, outside drops and rerenders leave tasks and controls intact', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => { d.tasks = ['a', 'b'].map(id => ({ id, title: id, categoryId: null, status: 'todo', done: false })); });
  clearTimeout(plugin.reloadTimer);
  const originalHitTest = document.elementFromPoint, before = plugin.noteFile.text;
  try {
    for (const outcome of ['cancel', 'outside', 'escape', 'render', 'close']) {
      const card = all(view.contentEl).find(x => x.dataset.taskId === 'a');
      const handle = card;
      document.elementFromPoint = () => byClass(view.contentEl, 'tl-today')[0];
      await cardTouch(handle, 'start', { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 120 });
      await cardTouch(handle, 'end', { pointerId: 2 }); // Ignore other fingers.
      assert.equal(byClass(view.contentEl, 'tl-drag-ghost').length, 1);
      if (outcome === 'outside') { document.elementFromPoint = () => null; await cardTouch(handle, 'end', { pointerId: 1, clientX: -10, clientY: -10 }); }
      else if (outcome === 'escape') { for (const fn of document.listeners.keydown) fn({ key: 'Escape' }); }
      else if (outcome === 'render') view.renderBody();
      else if (outcome === 'close') await view.onClose();
      else await cardTouch(handle, outcome, { pointerId: 1 });
      await plugin.queue;
      assert.equal(plugin.noteFile.text, before);
      assert.equal(byClass(view.contentEl, 'tl-drag-ghost').length, 0);
      assert.equal((document.listeners.keydown || []).length, 0);
      view.render();
    }
    await find(view.contentEl, 'a').fire('click');
    assert.ok(Modal.current.contentEl.childElementCount);
  } finally { document.elementFromPoint = originalHitTest; }
});


test('touch drag autoscrolls at board edges and cancels the animation on release', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => d.tasks.push({ id: 'scroll', title: 'scroll', categoryId: null, status: 'todo', done: false }));
  clearTimeout(plugin.reloadTimer);
  const previousWindow = document.defaultView, previousHitTest = document.elementFromPoint;
  let nextFrame, cancelled;
  document.defaultView = { requestAnimationFrame(fn) { nextFrame = fn; return 42; }, cancelAnimationFrame(id) { cancelled = id; } };
  try {
    view.render();
    view.body.getBoundingClientRect = () => ({ left: 0, right: 390, top: 100, bottom: 900 });
    view.contentEl.getBoundingClientRect = () => ({ left: 0, right: 390, top: 0, bottom: 800 });
    view.body.scrollLeft = view.body.scrollTop = view.contentEl.scrollTop = 0;
    view.body.style.scrollSnapType = 'x proximity';
    document.elementFromPoint = () => byClass(view.contentEl, 'tl-today')[0];
    const handle = byClass(view.contentEl, 'tl-card')[0];
    await cardTouch(handle, 'start', { pointerId: 1, pointerType: 'touch', clientX: 385, clientY: 790 });
    assert.equal(view.body.style.scrollSnapType, 'none');
    nextFrame();
    assert.ok(view.body.scrollLeft > 0); assert.ok(view.contentEl.scrollTop > 0);
    await cardTouch(handle, 'end', { pointerId: 1, clientX: 385, clientY: 790 });
    await plugin.queue;
    assert.equal(cancelled, 42);
    assert.equal(plugin.data.tasks[0].status, 'today');
    assert.equal(view.cancelCardDrag, null);
  } finally { document.defaultView = previousWindow; document.elementFromPoint = previousHitTest; }
});

test('touch selects a category without click, survives input blur, and saves in create and edit forms', async () => {
  const { plugin, view } = await setup();
  const selectTouch = async query => {
    const root = Modal.current.contentEl;
    const input = all(root).find(x => x.attributes.role === 'combobox');
    input.value = query; await input.fire('input');
    const option = all(root).find(x => x.attributes.role === 'option');
    const list = byClass(root, 'tl-suggestions')[0];
    let prevented = false;
    await option.fire('pointerdown', { pointerType: 'touch', pointerId: 4, clientX: 60, clientY: 150, preventDefault() { prevented = true; } });
    assert.equal(prevented, false); // Native list scrolling stays enabled.
    document.activeElement = null; await input.fire('blur');
    assert.equal(list.hidden, false);
    await option.fire('pointerup', { pointerType: 'touch', pointerId: 4, clientX: 61, clientY: 151 });
    assert.equal(input.value, option.textContent);
    assert.equal(list.hidden, true);
    return { root, option, input };
  };
  await find(view.contentEl, '+ Задача').fire('click');
  all(Modal.current.contentEl).find(x => x.tagName === 'input').value = 'Мобильный выбор';
  let { root, option, input } = await selectTouch('балкон');
  const selectedText = input.value;
  await option.fire('click'); // Some WebViews also emit a compatibility click.
  assert.equal(input.value, selectedText);
  await all(root).find(x => x.tagName === 'form').fire('submit');
  assert.equal(plugin.data.tasks[0].categoryId, plugin.data.categories.find(c => c.title === 'Балкон').id);
  await find(view.contentEl, 'Мобильный выбор').fire('click');
  ({ root } = await selectTouch('стоматолог'));
  await all(root).find(x => x.tagName === 'form').fire('submit');
  const expected = plugin.data.categories.find(c => c.title === 'Стоматолог').id;
  assert.equal(plugin.data.tasks[0].categoryId, expected);
  assert.equal(readNote(plugin.noteFile.text).tasks[0].categoryId, expected);
});

test('category touch scrolling and pointer cancellation do not select a suggestion', async () => {
  const { view } = await setup();
  await find(view.contentEl, '+ Задача').fire('click');
  const root = Modal.current.contentEl;
  const input = all(root).find(x => x.attributes.role === 'combobox');
  for (const outcome of ['move', 'scroll', 'cancel']) {
    input.value = 'дом'; await input.fire('input');
    const option = all(root).find(x => x.attributes.role === 'option');
    const list = byClass(root, 'tl-suggestions')[0]; list.scrollTop = 0;
    await option.fire('pointerdown', { pointerType: 'touch', pointerId: 5, clientX: 60, clientY: 150 });
    document.activeElement = null; await input.fire('blur');
    if (outcome === 'move') {
      await option.fire('pointermove', { pointerId: 5, clientX: 60, clientY: 190 });
      await option.fire('pointermove', { pointerId: 5, clientX: 60, clientY: 150 });
    }
    if (outcome === 'scroll') list.scrollTop = 60;
    await option.fire(outcome === 'cancel' ? 'pointercancel' : 'pointerup', { pointerId: 5, clientX: 60, clientY: 150 });
    await option.fire('click');
    assert.equal(input.value, 'дом');
    assert.equal(list.hidden, true);
  }
  input.value = 'балкон'; await input.fire('input');
  const option = all(root).find(x => x.attributes.role === 'option');
  await option.fire('pointerdown', { pointerType: 'mouse', pointerId: 1 });
  await option.fire('click');
  assert.equal(input.value, option.textContent);
});


test('quick taps and swipes do not pick up cards, and long press ignores delete controls', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => d.tasks.push({ id: 'hold', title: 'hold', categoryId: null, status: 'todo', done: false }));
  const card = byClass(view.contentEl, 'tl-card')[0];
  const point = { identifier: 1, clientX: 100, clientY: 120 };
  await card.fire('touchstart', { target: card, touches: [point] });
  await card.fire('touchend', { changedTouches: [point] });
  await new Promise(resolve => setTimeout(resolve, 420));
  assert.equal(byClass(view.contentEl, 'tl-drag-ghost').length, 0);
  await card.fire('touchstart', { target: find(card, 'hold'), touches: [point] });
  let prevented = false;
  await card.fire('touchmove', { touches: [{ ...point, clientY: 160 }], preventDefault() { prevented = true; } });
  await new Promise(resolve => setTimeout(resolve, 420));
  assert.equal(prevented, false);
  assert.equal(byClass(view.contentEl, 'tl-drag-ghost').length, 0);
  await card.fire('touchstart', { target: byClass(card, 'tl-delete')[0], touches: [point] });
  await new Promise(resolve => setTimeout(resolve, 420));
  assert.equal(view.cancelCardDrag, null);
  assert.equal(byClass(view.contentEl, 'tl-drag-ghost').length, 0);
  assert.equal(byClass(view.contentEl, 'tl-drag-handle').length, 0);
});

test('future task creation, showing hidden tasks, editing and clearing dates persist the chosen column', async () => {
  const { plugin, view } = await setup();
  await find(view.contentEl, '+ Задача').fire('click');
  let root = Modal.current.contentEl;
  all(root).find(x => x.tagName === 'input').value = 'На будущее';
  const status = all(root).find(x => x.tagName === 'select'); status.value = 'waiting'; await status.fire('change');
  all(root).find(x => x.attributes['aria-label'] === 'Показывать с').value = '2099-12-08';
  await all(root).find(x => x.tagName === 'form').fire('submit');
  assert.equal(plugin.data.tasks[0].status, 'waiting');
  assert.equal(plugin.data.tasks[0].startDate, '2099-12-08');
  assert.equal(find(view.contentEl, 'На будущее'), undefined);
  const waiting = byClass(view.contentEl, 'tl-waiting')[0];
  assert.equal(byClass(waiting, 'tl-count')[0].textContent, '0');
  assert.equal(byClass(waiting, 'tl-scheduled-count')[0].attributes['aria-label'], 'Отложенных задач: 1');
  const toggle = all(view.contentEl).find(x => x.attributes['aria-label'] === 'Показывать отложенные');
  toggle.checked = true; await toggle.fire('change');
  assert.ok(find(view.contentEl, 'На будущее'));
  await find(view.contentEl, 'На будущее').fire('click'); root = Modal.current.contentEl;
  const date = all(root).find(x => x.attributes['aria-label'] === 'Показывать с');
  assert.equal(date.value, '2099-12-08'); date.value = '';
  await all(root).find(x => x.tagName === 'form').fire('submit');
  assert.equal(plugin.data.tasks[0].startDate, undefined);
  assert.equal(readNote(plugin.noteFile.text).tasks[0].startDate, undefined);
  view.showScheduled = false; view.renderBody(); assert.ok(find(view.contentEl, 'На будущее'));
  await plugin.undo();
  assert.equal(plugin.data.tasks[0].startDate, '2099-12-08');
  assert.equal(find(view.contentEl, 'На будущее'), undefined);
});

test('scheduled tasks remain hidden in outline and mindmap until explicitly requested', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => d.tasks.push({ id: 'future', title: 'Будущая задача', categoryId: null, status: 'think', done: false, startDate: '2099-12-08' }));
  for (const mode of ['outline', 'mindmap', 'kanban']) {
    plugin.setView(mode);
    assert.equal(byClass(view.contentEl, 'tl-summary').length, 0);
    assert.equal(view.tasks().length, 0);
    if (mode === 'mindmap') assert.equal(view.graph.cy.getElementById('task:future').length, 0);
    view.showScheduled = true; view.renderBody();
    assert.equal(view.tasks().length, 1);
    if (mode === 'mindmap') assert.equal(view.graph.cy.getElementById('task:future').length, 1);
    view.showScheduled = false;
  }
});

test('scheduled tasks appear automatically when local midnight arrives', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date(2026, 11, 7, 23, 59, 50).getTime() });
  const { plugin, view } = await setup();
  await plugin.mutate(d => d.tasks.push({ id: 'midnight', title: 'На завтра', categoryId: null, status: 'todo', done: false, startDate: '2026-12-08' }));
  clearTimeout(plugin.reloadTimer);
  assert.equal(find(view.contentEl, 'На завтра'), undefined);
  t.mock.timers.tick(30000);
  assert.ok(find(view.contentEl, 'На завтра'));
  assert.equal(plugin.data.tasks[0].status, 'todo');
});

test('dates on following steps survive saving and editing the root task', async () => {
  const { plugin, view } = await setup();
  await find(view.contentEl, '+ Задача').fire('click');
  let root = Modal.current.contentEl;
  all(root).find(x => x.tagName === 'input').value = 'Первый шаг';
  await find(root, '+ Следующий шаг').fire('click');
  const step = byClass(root, 'tl-chain-step')[0];
  stepTitle(step).value = 'Будущий шаг';
  all(step).find(x => x.attributes['aria-label'] === 'Показывать с').value = '2099-12-09';
  await all(root).find(x => x.tagName === 'form').fire('submit');
  assert.equal(plugin.data.tasks.find(t => t.title === 'Будущий шаг').startDate, '2099-12-09');
  await find(view.contentEl, 'Первый шаг').fire('click'); root = Modal.current.contentEl;
  assert.equal(all(byClass(root, 'tl-chain-step')[0]).find(x => x.type === 'date').value, '2099-12-09');
  await all(root).find(x => x.tagName === 'form').fire('submit');
  assert.equal(readNote(plugin.noteFile.text).tasks.find(t => t.title === 'Будущий шаг').startDate, '2099-12-09');
});

test('new cards and revealed chain steps animate and keep their highlight through refreshes', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => d.tasks.push(
    { id: 'first', title: 'Первый', categoryId: null, status: 'todo', done: false },
    { id: 'next', title: 'Дальше', categoryId: null, status: 'todo', done: false, afterId: 'first' }
  ));
  let card = byClass(view.contentEl, 'tl-card')[0];
  assert.ok(card.className.includes('tl-card-arriving'));
  assert.ok(card.className.includes('tl-card-highlight'));
  const started = view.cardHighlights.get('first');
  plugin.refresh(); card = byClass(view.contentEl, 'tl-card')[0];
  assert.equal(card.className.includes('tl-card-arriving'), false);
  assert.equal(view.cardHighlights.get('first'), started);
  assert.ok(card.className.includes('tl-card-highlight'));
  const done = all(card).find(x => x.type === 'checkbox'); done.checked = true;
  await done.fire('change'); await plugin.queue;
  card = byClass(view.contentEl, 'tl-card')[0];
  assert.equal(card.dataset.taskId, 'next');
  assert.ok(card.className.includes('tl-card-arriving'));
  assert.ok(card.className.includes('tl-card-highlight'));
});

test('completion animates a visual copy after saving, and a failed save keeps the card visible', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => d.tasks.push({ id: 'fade', title: 'Убрать', categoryId: null, status: 'todo', done: false }));
  clearTimeout(plugin.reloadTimer);
  let card = byClass(view.contentEl, 'tl-card')[0];
  let finishAnimation;
  card.animate = () => {};
  card.cloneNode = () => {
    const ghost = new Element('div', document); ghost.className = card.className;
    ghost.animate = (frames, options) => {
      assert.equal(plugin.data.tasks[0].done, true);
      assert.equal(readNote(plugin.noteFile.text).tasks[0].done, true);
      assert.equal(frames[1].opacity, 0); assert.equal(options.duration, 220);
      return { finished: new Promise(resolve => { finishAnimation = resolve; }) };
    };
    return ghost;
  };
  plugin.app.vault.failSave = true;
  let done = all(card).find(x => x.type === 'checkbox'); done.checked = true;
  await done.fire('change'); await plugin.queue;
  assert.ok(find(view.contentEl, 'Убрать'));
  assert.equal(byClass(view.contentEl, 'tl-card-leaving').length, 0);
  plugin.app.vault.failSave = false;
  const clone = card.cloneNode;
  card = byClass(view.contentEl, 'tl-card')[0]; card.animate = () => {}; card.cloneNode = clone;
  done = all(card).find(x => x.type === 'checkbox'); done.checked = true;
  await done.fire('change'); await plugin.queue;
  assert.equal(find(view.contentEl, 'Убрать'), undefined);
  assert.equal(byClass(view.contentEl, 'tl-card-leaving').length, 1);
  finishAnimation(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(byClass(view.contentEl, 'tl-card-leaving').length, 0);
});

test('completion keeps board scroll and anchors the shrinking copy to board coordinates', async () => {
  const { plugin, view } = await setup();
  await plugin.mutate(d => d.tasks.push({ id: 'scrolled', title: 'В правом столбце', categoryId: null, status: 'waiting', done: false }));
  clearTimeout(plugin.reloadTimer);
  view.body.scrollLeft = 600; view.body.scrollTop = 40; view.contentEl.scrollTop = 75;
  view.body.getBoundingClientRect = () => ({ left: 100, top: 150 });
  const card = byClass(view.contentEl, 'tl-card')[0];
  card.getBoundingClientRect = () => ({ left: 80, top: 200, width: 240, height: 60 });
  card.animate = () => {};
  card.cloneNode = () => {
    const ghost = new Element('div', document); ghost.className = card.className; ghost.dataset.taskId = 'scrolled';
    ghost.animate = () => ({ finished: new Promise(() => {}) });
    return ghost;
  };
  const done = all(card).find(x => x.type === 'checkbox'); done.checked = true;
  await done.fire('change'); await plugin.queue;
  assert.equal(view.body.scrollLeft, 600);
  assert.equal(view.body.scrollTop, 40);
  assert.equal(view.contentEl.scrollTop, 75);
  const ghost = byClass(view.contentEl, 'tl-card-leaving')[0];
  assert.equal(ghost.parent, view.body);
  assert.equal(ghost.style.position, 'absolute');
  assert.equal(ghost.style.left, '580px');
  assert.equal(ghost.style.top, '90px');
  assert.equal(view.captureCards().has('scrolled'), false);
  view.renderBody();
  assert.equal(view.body.scrollLeft, 600);
  assert.equal(view.contentEl.scrollTop, 75);
  await view.onClose();
});

test('English fallback opens and saves an existing Russian task note', async () => {
  appLanguage = 'fr-FR';
  try {
    const plugin = new TriggerPlugin();
    const note = await plugin.app.vault.create('Projects.md', [
      '# Спусковые крючки',
      '<!-- trigger-list:start -->',
      '- **Дом** <!-- tl:home -->',
      '  - [ ] Уборка #tl/todo <!-- tl:clean order:0 -->',
      '  - [ ] Проверить #tl/waiting <!-- tl:check order:1 after:clean -->',
      '<!-- trigger-list:end -->'
    ].join('\n'));
    await plugin.onload(); await plugin.ready;
    assert.equal(plugin.notePath, note.path);
    assert.equal(plugin.app.vault.getAbstractFileByPath('Trigger List.md'), null);
    assert.equal(plugin.commands.find(cmd => cmd.id === 'open').name, 'Open Trigger List');
    assert.equal(plugin.commands.find(cmd => cmd.id === 'recall').name, 'Recall');
    const view = viewConstructor({}, plugin);
    plugin.leaves.push({ view });
    await view.onOpen();
    assert.ok(find(view.contentEl, '+ Task'));
    await plugin.mutate(data => { data.tasks[0].done = true; });
    assert.equal(plugin.data.categories[0].title, 'Дом');
    assert.equal(plugin.data.tasks[1].afterId, 'clean');
    assert.match(note.text, /\[x\] Уборка #tl\/todo/);
    await view.onClose();
  } finally { appLanguage = 'ru'; }
});

test('new notes use a stable English filename and localized starter categories', async () => {
  try {
    for (const [language, category, heading] of [
      [undefined, 'Health', '# Trigger List'],
      ['en', 'Health', '# Trigger List'],
      ['ru-RU', 'Здоровье', '# Спусковые крючки']
    ]) {
      appLanguage = language;
      const plugin = new TriggerPlugin();
      await plugin.onload(); await plugin.ready;
      assert.equal(plugin.notePath, 'Trigger List.md');
      assert.equal(plugin.data.categories[0].title, category);
      assert.ok(plugin.noteFile.text.startsWith(heading));
    }
  } finally { appLanguage = 'ru'; }
});

test('the default note takes priority over a renamed copy without scanning the vault', async () => {
  const plugin = new TriggerPlugin();
  const vault = plugin.app.vault;
  const source = '<!-- trigger-list:start -->\n- [ ] Original\n<!-- trigger-list:end -->';
  const copy = await vault.create('Projects.md', source);
  const primary = await vault.create('Trigger List.md', source.replace('Original', 'Current'));
  vault.getMarkdownFiles = () => assert.fail('Unexpected vault scan');
  await plugin.onload(); await plugin.ready;
  assert.equal(plugin.storageError, null);
  assert.equal(plugin.noteFile, primary);
  assert.equal(plugin.data.tasks[0].title, 'Current');
  assert.equal(copy.text, source);
});

test('multiple renamed task notes report a conflict when the default file is missing', async () => {
  const plugin = new TriggerPlugin();
  const source = '<!-- trigger-list:start -->\n- [ ] Existing task\n<!-- trigger-list:end -->';
  const files = await Promise.all(['Tasks.md', 'Archive/Tasks.md'].map(path => plugin.app.vault.create(path, source)));
  await plugin.onload(); await plugin.ready;
  assert.match(plugin.storageError, /несколько заметок/);
  assert.equal(plugin.source, null);
  assert.ok(files.every(file => file.text === source));
});

test('task header controls stay outside scrolling fields and closing discards the draft', async () => {
  const { plugin, view } = await setup();
  await find(view.contentEl, '+ Задача').fire('click');
  const root = Modal.current.contentEl;
  const fields = byClass(root, 'tl-task-fields')[0];
  const close = byClass(root, 'tl-task-close')[0];
  const save = find(root, 'Сохранить');
  assert.equal(close.attributes['aria-label'], 'Закрыть');
  assert.equal(close.type, 'button');
  assert.equal(save.type, 'submit');
  assert.equal(save.closest('form'), fields.closest('form'));
  assert.ok(!fields.contains(close) && !fields.contains(save));
  const title = all(fields).find(node => node.tagName === 'input');
  assert.equal(document.activeElement, title);
  title.value = 'Черновик';
  await close.fire('click');
  assert.equal(root.childElementCount, 0);
  assert.equal(plugin.data.tasks.length, 0);
});

test('deferred tabs do not block startup, reload or editing a task note', async () => {
  const plugin = new TriggerPlugin();
  const deferred = { view: {} };
  plugin.leaves.push(deferred, { view: null });
  await plugin.onload();
  await plugin.ready;
  clearTimeout(plugin.reloadTimer);
  assert.equal(plugin.storageError, null);
  await plugin.reloadFromNote();
  await plugin.mutate(data => data.tasks.push({ id: 'new', title: 'После запуска', categoryId: null, status: "todo", done: false }));
  clearTimeout(plugin.reloadTimer);
  assert.equal(readNote(plugin.noteFile.text).tasks[0].title, 'После запуска');
  deferred.view = viewConstructor(deferred, plugin);
  await deferred.view.onOpen();
  assert.ok(find(deferred.view.contentEl, 'После запуска'));
});

test('a failed render leaves the note editable and other tabs up to date', async t => {
  const { plugin, view } = await setup();
  const broken = viewConstructor({}, plugin);
  const failure = Error('render failed');
  broken.render = () => { throw failure; };
  plugin.leaves.unshift({ view: broken });
  const log = t.mock.method(console, 'error', () => {});
  await plugin.reloadFromNote();
  assert.equal(plugin.storageError, null);
  assert.equal(log.mock.calls[0].arguments[1], failure);
  await plugin.mutate(data => data.tasks.push({ id: 'new', title: 'Другая вкладка', categoryId: null, status: "todo", done: false }));
  clearTimeout(plugin.reloadTimer);
  assert.ok(find(view.contentEl, 'Другая вкладка'));
  assert.equal(readNote(plugin.noteFile.text).tasks.length, 1);
});

function markdownTab(plugin) {
  const workspace = plugin.app.workspace;
  const leaf = {
    states: [],
    async openFile(file) {
      leaf.view = workspace.editor = Object.assign(new MarkdownView(), { file, leaf });
      workspace['file-open']?.(file);
    },
    async setViewState(state) { leaf.states.push(state); leaf.view = workspace.editor = null; }
  };
  return leaf;
}
const afterOpen = () => new Promise(resolve => setTimeout(resolve, 5));

test('only the current task note opens in place, including after a move', async () => {
  const { plugin, view } = await setup();
  const leaf = markdownTab(plugin), file = plugin.noteFile, vault = plugin.app.vault;
  await leaf.openFile(file);
  await afterOpen();
  assert.deepEqual(leaf.states, [{ type: view.getViewType(), active: true }]);
  const other = await vault.create('Other/Trigger List.md', file.text);
  await leaf.openFile(file);
  await leaf.openFile(other);
  await afterOpen();
  assert.equal(leaf.states.length, 1);
  const old = file.path;
  vault.files.delete(old); file.path = 'Projects/List.md'; vault.files.set(file.path, file);
  vault.emit('rename', file, old);
  await leaf.openFile(file);
  await afterOpen();
  assert.equal(leaf.states.length, 2);
  clearTimeout(plugin.reloadTimer);
});

test('explicit Markdown tab stays editable across tab switches without exempting other tabs', async () => {
  const { plugin } = await setup();
  const leaf = markdownTab(plugin);
  plugin.app.workspace.getLeaf = () => leaf;
  await plugin.openNote();
  await afterOpen();
  const editor = plugin.app.workspace.editor;
  const second = markdownTab(plugin);
  await second.openFile(plugin.noteFile);
  await afterOpen();
  assert.equal(second.states.length, 1);
  plugin.app.workspace.editor = editor;
  plugin.app.workspace['file-open'](plugin.noteFile);
  await afterOpen();
  assert.equal(leaf.states.length, 0);
  await leaf.openFile(await plugin.app.vault.create('Other.md', ''));
  await afterOpen();
  await leaf.openFile(plugin.noteFile);
  await afterOpen();
  assert.equal(leaf.states.length, 1);
});

test('auto-open and last view survive restart without changing Markdown', async () => {
  const { plugin } = await setup();
  const original = plugin.noteFile.text;
  plugin.settings.display();
  assert.equal(plugin.settings.containerEl.enabled, true);
  plugin.settings.containerEl.toggle(false);
  plugin.setView('outline');
  const restarted = new TriggerPlugin();
  restarted.app = plugin.app;
  const leaf = markdownTab(restarted);
  await restarted.onload(); await restarted.ready;
  await leaf.openFile(plugin.noteFile); await afterOpen();
  assert.equal(restarted.data.view, 'outline');
  assert.equal(restarted.autoOpen, false);
  assert.equal(leaf.states.length, 0);
  restarted.settings.display();
  restarted.settings.containerEl.toggle(true);
  await leaf.openFile(plugin.noteFile);
  await afterOpen();
  assert.equal(leaf.states.length, 1);
  assert.equal(plugin.noteFile.text, original);
});

test('restored Markdown tabs open after startup only if the task note is readable', async () => {
  for (const valid of [true, false]) {
    const plugin = new TriggerPlugin(), leaf = markdownTab(plugin);
    const file = await plugin.app.vault.create('Trigger List.md', valid ? '<!-- trigger-list:start -->\n<!-- trigger-list:end -->' : 'broken');
    await leaf.openFile(file);
    await plugin.onload(); await plugin.ready; await afterOpen();
    assert.equal(leaf.states.length, valid ? 1 : 0);
  }
});

test('opening from the file explorer retries a busy leaf while focus stays in the sidebar', async () => {
  const { plugin } = await setup();
  const workspace = plugin.app.workspace, leaf = markdownTab(plugin);
  workspace.getMostRecentLeaf = () => leaf;
  workspace.getActiveFile = () => plugin.noteFile;
  const apply = leaf.setViewState;
  let attempts = 0;
  leaf.setViewState = async state => { if (++attempts > 1) await apply(state); };
  await leaf.openFile(plugin.noteFile);
  workspace.editor = null;
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(attempts, 2);
  assert.equal(leaf.states.length, 1);
});

test('activating a tab with the same file works without another file-open event', async () => {
  const { plugin } = await setup();
  const leaf = markdownTab(plugin);
  await afterOpen();
  leaf.view = plugin.app.workspace.editor = Object.assign(new MarkdownView(), { file: plugin.noteFile, leaf });
  plugin.app.workspace['active-leaf-change'](leaf);
  await afterOpen();
  assert.equal(leaf.states.length, 1);
});

test('a busy task tab does not take focus back after navigating away', async () => {
  const { plugin } = await setup();
  const leaf = markdownTab(plugin);
  let attempts = 0;
  leaf.setViewState = async () => { attempts++; };
  await leaf.openFile(plugin.noteFile);
  await afterOpen();
  await leaf.openFile(await plugin.app.vault.create('Different.md', ''));
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(attempts, 1);
});

test('unloading while reading the note prevents a late tab switch', async () => {
  const plugin = new TriggerPlugin(), leaf = markdownTab(plugin);
  const cleanups = [];
  plugin.register = fn => cleanups.push(fn);
  const file = await plugin.app.vault.create('Trigger List.md', '<!-- trigger-list:start -->\n<!-- trigger-list:end -->');
  await leaf.openFile(file);
  let finish;
  plugin.app.vault.read = () => new Promise(resolve => { finish = () => resolve(file.text); });
  await plugin.onload();
  await afterOpen();
  for (const cleanup of cleanups) cleanup();
  finish();
  await plugin.ready;
  await afterOpen();
  assert.equal(leaf.states.length, 0);
});
