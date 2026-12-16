require('../src/i18n').setLanguage('ru');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { initialData, validate, descendants, categoryPath, filteredTasks, markdown } = require('../src/model');
const fixture = () => ({ view: 'kanban', categories: [{ id: 'a', title: 'Работа', parentId: null }, { id: 'b', title: 'Проекты', parentId: 'a' }], tasks: [
  { id: 'one', title: 'Запустить проект', notes: 'В пятницу', categoryId: 'b', status: 'today', done: false },
  { id: 'two', title: 'Купить хлеб', categoryId: null, status: 'todo', done: true }
] });
test('reference template contains four main branches and deep categories', () => {
  const data = validate(initialData());
  assert.deepEqual(data.categories.filter(c => !c.parentId).map(c => c.title), ['Здоровье', 'Личная жизнь', 'Учёба', 'Работа']);
  const balcony = data.categories.find(c => c.title === 'Балкон');
  assert.equal(categoryPath(data, balcony.id), 'Личная жизнь / Дом / дача / Уборка / Балкон');
  assert.equal(data.tasks.length, 0);
});
test('filters include descendants, notes and Russian case-insensitive search', () => {
  const data = fixture(); assert.deepEqual([...descendants(data, 'a')], ['a', 'b']);
  assert.equal(filteredTasks(data, { category: 'a', query: 'ПЯТНИЦУ' }).length, 1);
  assert.equal(filteredTasks(data, { query: 'Работа' }).length, 1);
  assert.equal(filteredTasks(data).length, 1);
  assert.equal(filteredTasks(data, { showDone: true }).length, 2);
});
test('validation rejects cycles, orphaned tasks, duplicated tasks and unknown statuses', () => {
  for (const mutate of [d => d.categories[0].parentId = 'b', d => d.tasks[0].categoryId = 'missing', d => d.tasks.push(d.tasks[0]), d => d.tasks[0].status = 'unknown']) {
    const data = fixture(); mutate(data); assert.throws(() => validate(data));
  }
});
test('Markdown keeps hierarchy, completion, statuses and escapes note markup', () => {
  const data = fixture(); data.tasks[0].title = 'Проект <script>';
  const md = markdown(data); assert.match(md, /- \*\*Работа\*\*\n  - \*\*Проекты\*\*\n    - \[ \]/);
  assert.match(md, /Сделать сегодня/); assert.match(md, /- \[x\] Купить хлеб/); assert.ok(md.includes('\\<script\\>'));
});
const { readNote, writeNote, newNote } = require('../src/model');
test('source note roundtrip preserves all task fields, hierarchy and Markdown characters', () => {
  const data = fixture(); data.tasks[0].title = 'Задача **с [[ссылкой]]** #tl/today <текст> \\'; data.tasks[0].notes = 'Строка 1\nСтрока 2\n\nПоследняя';
  const read = readNote(newNote(data));
  assert.deepEqual(read.categories, data.categories);
  for (const task of data.tasks) assert.deepEqual(read.tasks.find(t => t.id === task.id), { notes: '', ...task });
});
test('manual tasks, categories, checkboxes and status tags parse without IDs', () => {
  const data = readNote('<!-- trigger-list:start -->\n- Дом\n  - [ ] Купить лампу\n  - **Ремонт**\n    - [X] Позвонить мастеру #tl/waiting\n      > Уточнить время\n<!-- trigger-list:end -->');
  assert.equal(data.tasks[0].status, 'todo'); assert.equal(data.tasks[0].categoryId, data.categories[0].id);
  assert.equal(data.tasks[1].done, true); assert.equal(data.tasks[1].status, 'waiting'); assert.equal(data.tasks[1].notes, 'Уточнить время');
  assert.equal(data.categories[1].parentId, data.categories[0].id);
});
test('source writes preserve frontmatter and arbitrary prose outside managed block', () => {
  const note = '---\nтема: дела\n---\nМой текст\n' + newNote(fixture()) + '\n## Ещё заметки\nНичего не терять\n';
  const next = writeNote(fixture(), note); assert.equal(next, note);
});
test('unsupported or invalid source text is rejected rather than silently discarded', () => {
  for (const body of ['случайный текст', '- [ ] Задача #tl/oops', '  - Категория', '- Категория\n   - [ ] Задача', '- [ ] Задача\n  - [ ] Подзадача', '- [ ] Задача <!-- tl:a -->\n- [ ] Другая <!-- tl:a -->']) {
    assert.throws(() => readNote(`<!-- trigger-list:start -->\n${body}\n<!-- trigger-list:end -->`));
  }
  assert.throws(() => readNote(''));
});
const { moveTask } = require('../src/model');
test('reordering across category branches survives Markdown roundtrip', () => {
  const data = fixture(); data.tasks.push({ id: 'three', title: 'Третья', categoryId: 'a', status: 'today', done: false });
  moveTask(data, 'three', { targetId: 'one' });
  assert.deepEqual(data.tasks.map(t => t.id), ['three', 'one', 'two']);
  assert.deepEqual(readNote(newNote(data)).tasks.map(t => t.id), ['three', 'one', 'two']);
  moveTask(data, 'three', { targetId: 'two', after: true, status: 'waiting' });
  assert.deepEqual(readNote(newNote(data)).tasks.map(t => t.id), ['one', 'two', 'three']);
  assert.equal(data.tasks[2].status, 'waiting');
});
test('manual list reorder overrides order metadata within a category', () => {
  const data = fixture(); data.tasks[1].categoryId = 'b';
  const text = newNote(data); const lines = text.split('\n');
  // Remove the task's note for a simple physical-line reorder.
  const plain = lines.filter(x => !x.trimStart().startsWith('>'));
  const i = plain.findIndex(x => x.includes('<!-- tl:one ')), j = plain.findIndex(x => x.includes('<!-- tl:two '));
  [plain[i], plain[j]] = [plain[j], plain[i]];
  assert.deepEqual(readNote(plain.join('\n')).tasks.map(t => t.id), ['two', 'one']);
});
test('list reorder keeps tasks in their category and preserves status', () => {
  const data = fixture(); moveTask(data, 'one', { targetId: 'two', categoryOnly: true });
  assert.deepEqual(data.tasks.map(t => t.id), ['one', 'two']);
  data.tasks[1].categoryId = 'b'; moveTask(data, 'two', { targetId: 'one', categoryOnly: true });
  assert.deepEqual(data.tasks.map(t => t.id), ['two', 'one']); assert.equal(data.tasks[0].status, 'todo');
});
const { taskAvailable, taskDescendants, saveTaskChain, removeTaskChain } = require('../src/model');
const chainFixture = () => ({ view: 'kanban', categories: [
  { id: 'home', title: 'Дом', parentId: null }, { id: 'work', title: 'Работа', parentId: null }
], tasks: [
  { id: 'seal', title: 'Сделать тёплый шов', categoryId: 'home', status: 'today', done: false },
  { id: 'pipe', title: 'Провести трубу', categoryId: 'home', status: 'todo', done: false, afterId: 'seal' },
  { id: 'wire', title: 'Добавить провода', categoryId: 'work', status: 'todo', done: false, afterId: 'pipe' },
  { id: 'floor', title: 'Сделать пол', categoryId: 'home', status: 'think', done: false, afterId: 'wire' },
  { id: 'call', title: 'Позвонить', categoryId: 'work', status: 'waiting', done: false, afterId: 'seal' }
] });
test('chains reveal only the next steps, including parallel branches in different categories', () => {
  const data = validate(chainFixture());
  assert.deepEqual(filteredTasks(data).map(t => t.id), ['seal']);
  assert.equal(filteredTasks(data, { query: 'трубу', showDone: true }).length, 0);
  data.tasks[0].done = true;
  assert.deepEqual(filteredTasks(data).map(t => t.id), ['pipe', 'call']);
  assert.deepEqual(filteredTasks(data, { category: 'work' }).map(t => t.id), ['call']);
  data.tasks[1].done = true; assert.deepEqual(filteredTasks(data).map(t => t.id), ['wire', 'call']);
  data.tasks[2].done = true; assert.deepEqual(filteredTasks(data).map(t => t.id), ['floor', 'call']);
  data.tasks[0].done = false;
  assert.deepEqual(filteredTasks(data, { showDone: true }).map(t => t.id), ['seal']);
  assert.equal(taskAvailable(data, data.tasks[3]), false);
});
test('dependency links, categories, statuses and ordering survive source-note roundtrip', () => {
  const data = chainFixture(); data.tasks[1].notes = 'Оставить доступ';
  const note = newNote(data); assert.match(note, /after:seal/);
  const parsed = readNote(note);
  assert.deepEqual(parsed.tasks.map(t => ({ notes: '', ...t })), data.tasks.map(t => ({ notes: '', ...t })));
  parsed.tasks[0].done = true;
  const saved = readNote(writeNote(parsed, note));
  assert.deepEqual(filteredTasks(saved).map(t => t.id), ['pipe', 'call']);
  assert.match(markdown(saved), /После: Сделать тёплый шов/);
});
test('missing predecessors, self-reference and cycles are rejected', () => {
  for (const mutate of [d => d.tasks[1].afterId = 'missing', d => d.tasks[0].afterId = 'seal', d => d.tasks[0].afterId = 'floor']) {
    const data = chainFixture(); mutate(data); assert.throws(() => validate(data));
  }
  assert.throws(() => readNote('<!-- trigger-list:start -->\n- [ ] Ошибка #tl/todo <!-- tl:x after:missing -->\n<!-- trigger-list:end -->'), /предыдущая задача/);
});
test('editing a chain removes only deleted branches and preserves other tasks and order', () => {
  const data = chainFixture();
  data.tasks.push({ id: 'outside', title: 'Другое дело', categoryId: null, status: 'todo', done: false });
  const root = { ...data.tasks[0], title: 'Новый шов' };
  const call = { ...data.tasks.find(t => t.id === 'call'), title: 'Позвонить мастеру' };
  saveTaskChain(data, root, [call]); validate(data);
  assert.deepEqual(data.tasks.map(t => t.id), ['seal', 'call', 'outside']);
  assert.equal(data.tasks[1].title, 'Позвонить мастеру');
  assert.deepEqual([...taskDescendants(data, 'seal')], ['seal', 'call']);
  removeTaskChain(data, 'seal'); validate(data); assert.deepEqual(data.tasks.map(t => t.id), ['outside']);
});

const { localDate, validDate, taskScheduled } = require('../src/model');
test('scheduled tasks appear on the chosen local date inclusively, retaining status and filters', () => {
  const data = fixture(); data.tasks[0].startDate = '2026-12-08';
  assert.equal(taskScheduled(data.tasks[0], '2026-12-07'), true);
  assert.deepEqual(filteredTasks(data, { today: '2026-12-07', showPlanned: true, showDone: true }).map(t => t.id), ['two']);
  assert.deepEqual(filteredTasks(data, { today: '2026-12-08' }).map(t => t.id), ['one']);
  assert.deepEqual(filteredTasks(data, { today: '2026-12-09' }).map(t => t.id), ['one']);
  assert.equal(data.tasks[0].status, 'today');
  assert.equal(filteredTasks(data, { today: '2026-12-07', showScheduled: true, category: 'a', query: 'проект' }).length, 1);
  assert.equal(filteredTasks(data, { today: '2026-12-07', showScheduled: true, query: 'хлеб' }).length, 0);
  assert.equal(localDate(new Date(2026, 11, 8, 0, 0, 1)), '2026-12-08');
  assert.equal(localDate(new Date(2026, 11, 7, 23, 59, 59)), '2026-12-07');
});

test('dates validate real calendar days and roundtrip with chains and map coordinates', () => {
  const data = fixture();
  for (const value of ['2028-02-29', '2026-12-08']) assert.equal(validDate(value), true);
  for (const value of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-00-01', '2026-12-00', '2026-1-1', '0000-01-01', '', null, 20261208]) {
    assert.equal(validDate(value), false);
    data.tasks[0].startDate = value;
    assert.throws(() => validate(data), /дата/);
  }
  data.tasks[0].startDate = '2026-12-08';
  data.tasks[0].mapPosition = { x: -2.5, y: 3 };
  data.tasks[1].afterId = 'one'; data.tasks[1].startDate = '2026-12-09';
  const note = newNote(data);
  assert.match(note, /start:2026-12-08/);
  assert.deepEqual(readNote(note).tasks, data.tasks.map(t => ({ notes: '', ...t })));
  assert.match(markdown(data), /Показывать с: 2026-12-08/);
  assert.throws(() => readNote(note.replace('start:2026-12-08', 'start:2026-02-30')), /дата/);
  delete data.tasks[0].startDate;
  assert.equal(readNote(writeNote(data, note)).tasks[0].startDate, undefined);
});

test('date visibility and predecessor completion are independent conditions', () => {
  const data = chainFixture(); data.tasks[1].startDate = '2026-12-08';
  assert.equal(filteredTasks(data, { today: '2026-12-08' }).some(t => t.id === 'pipe'), false);
  data.tasks[0].done = true;
  assert.equal(filteredTasks(data, { today: '2026-12-07' }).some(t => t.id === 'pipe'), false);
  assert.equal(filteredTasks(data, { today: '2026-12-08' }).some(t => t.id === 'pipe'), true);
});
test('new task chains come first and editing an existing task keeps its position', () => {
  const data = fixture();
  const root = { ...data.tasks[0], id: 'new' };
  saveTaskChain(data, root, [{ ...root, id: 'step', afterId: root.id }]);
  saveTaskChain(data, { ...data.tasks[3], title: 'Изменено' }, []);
  assert.deepEqual(data.tasks.map(t => t.id), ['new', 'step', 'one', 'two']);
});
