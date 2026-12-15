const { t: translate, starterCategories } = require('./i18n');
const STATUS_KEYS = { today: 'statusToday', todo: 'statusTodo', think: 'statusThink', waiting: 'statusWaiting' };
const statusLabels = () => Object.fromEntries(Object.entries(STATUS_KEYS).map(([id, key]) => [id, translate(key)]));
const uid = () => globalThis.crypto.randomUUID();
const clean = value => String(value || '').trim();
function localDate(now = new Date()) {
  return `${String(now.getFullYear()).padStart(4, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0001-01-01') return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
const taskScheduled = (task, today = localDate()) => !!task.startDate && task.startDate > today;
function initialData() {
  const groups = starterCategories();
  const categories = [];
  function add(tree, parentId = null) {
    for (const [title, children] of Object.entries(tree)) {
      const id = uid(); categories.push({ id, title, parentId });
      add(Array.isArray(children) ? Object.fromEntries(children.map(x => [x, {}])) : children, id);
    }
  }
  add(groups);
  return { version: 1, categories, tasks: [], view: 'kanban' };
}
function validate(data) {
  if (!data || data.version !== 1 || !Array.isArray(data.categories) || !Array.isArray(data.tasks)) throw Error(translate('invalidData'));
  if (!['kanban', 'mindmap', 'outline'].includes(data.view)) throw Error(translate('invalidView'));
  const ids = new Set();
  for (const c of data.categories) {
    if (!c || typeof c.id !== 'string' || !c.id || typeof c.title !== 'string' || !clean(c.title) || ids.has(c.id)) throw Error(translate('invalidCategory'));
    ids.add(c.id);
  }
  for (const c of data.categories) {
    const visited = new Set([c.id]); let parent = c.parentId;
    while (parent != null) {
      if (!ids.has(parent) || visited.has(parent)) throw Error(translate('invalidHierarchy'));
      visited.add(parent); parent = data.categories.find(x => x.id === parent).parentId;
    }
  }
  const taskIds = new Set();
  for (const t of data.tasks) {
    if (!t || typeof t.id !== 'string' || !t.id || taskIds.has(t.id) || typeof t.title !== 'string' || !clean(t.title) || !Object.hasOwn(STATUS_KEYS, t.status) || (t.categoryId !== null && !ids.has(t.categoryId)) || typeof t.done !== 'boolean') throw Error(translate('invalidTask'));
    if (t.startDate !== undefined && !validDate(t.startDate)) throw Error(translate('invalidStartDate'));
    taskIds.add(t.id);
  }
  const taskMap = new Map(data.tasks.map(t => [t.id, t]));
  for (const task of data.tasks) {
    const visited = new Set([task.id]); let afterId = task.afterId;
    while (afterId != null) {
      if (typeof afterId !== 'string' || !taskMap.has(afterId)) throw Error(translate('missingPredecessor'));
      if (visited.has(afterId)) throw Error(translate('chainCycle'));
      visited.add(afterId); afterId = taskMap.get(afterId).afterId;
    }
  }
  if (data.mapLayout !== undefined && (data.mapLayout !== 'mindmap-v1' || !data.mapPosition)) throw Error(translate('invalidLayout'));
  for (const item of [data, ...data.categories, ...data.tasks]) if (item.mapPosition !== undefined) {
    if (!item.mapPosition || !['x', 'y'].every(axis => typeof item.mapPosition[axis] === 'number' && Number.isFinite(item.mapPosition[axis]) && Math.abs(item.mapPosition[axis]) <= 1e7)) throw Error(translate('invalidMapPosition'));
  }
  return data;
}
function descendants(data, id) {
  const ids = new Set([id]);
  let changed = true;
  while (changed) { changed = false; for (const c of data.categories) if (ids.has(c.parentId) && !ids.has(c.id)) { ids.add(c.id); changed = true; } }
  return ids;
}
function categoryPath(data, id) {
  const path = [];
  while (id) { const c = data.categories.find(x => x.id === id); if (!c) break; path.unshift(c.title); id = c.parentId; }
  return path.join(' / ') || translate('noCategory');
}
function taskDescendants(data, id) {
  const ids = new Set([id]); let changed = true;
  while (changed) { changed = false; for (const task of data.tasks) if (ids.has(task.afterId) && !ids.has(task.id)) { ids.add(task.id); changed = true; } }
  return ids;
}
function taskAvailable(data, task, taskMap = new Map(data.tasks.map(t => [t.id, t]))) {
  const seen = new Set([task.id]); let id = task.afterId;
  while (id != null) {
    const previous = taskMap.get(id);
    if (!previous || !previous.done || seen.has(id)) return false;
    seen.add(id); id = previous.afterId;
  }
  return true;
}
function saveTaskChain(data, root, following) {
  const originalIds = taskDescendants(data, root.id);
  const updates = [root, ...following], byId = new Map(updates.map(t => [t.id, t]));
  if (byId.size !== updates.length) throw Error(translate('duplicateStep'));
  data.tasks = data.tasks.filter(t => !originalIds.has(t.id) || byId.has(t.id)).map(t => byId.get(t.id) || t);
  const present = new Set(data.tasks.map(t => t.id));
  for (const task of updates) if (!present.has(task.id)) data.tasks.push(task);
}
function removeTaskChain(data, id) {
  const ids = taskDescendants(data, id); data.tasks = data.tasks.filter(t => !ids.has(t.id));
}
function filteredTasks(data, { query = '', category = '', showDone = false, showPlanned = false, showScheduled = false, today = localDate() } = {}) {
  const ids = category ? descendants(data, category) : null;
  const taskMap = new Map(data.tasks.map(t => [t.id, t]));
  return data.tasks.filter(t => (showScheduled || !taskScheduled(t, today)) && (showPlanned || taskAvailable(data, t, taskMap)) && (showDone || !t.done) && (!ids || ids.has(t.categoryId)) && `${t.title} ${t.notes || ''} ${categoryPath(data, t.categoryId)}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
}
function markdown(data) {
  const lines = [translate('exportHeading'), ''];
  const escape = s => String(s).replace(/[\r\n]+/g, ' ').replace(/([\\`*_[\]<>])/g, '\\$1');
  function branch(parentId, depth) {
    const pad = '  '.repeat(depth);
    for (const task of data.tasks.filter(task => task.categoryId === parentId)) {
      lines.push(`${pad}- [${task.done ? 'x' : ' '}] ${escape(task.title)} — ${translate(STATUS_KEYS[task.status])}`);
      if (task.startDate) lines.push(`${pad}  ${translate('dateLabel', { date: task.startDate })}`);
      if (task.afterId) lines.push(`${pad}  ${translate('afterLabel', { title: escape(data.tasks.find(previous => previous.id === task.afterId).title) })}`);
      if (task.notes) lines.push(`${pad}  ${escape(task.notes)}`);
    }
    for (const c of data.categories.filter(c => c.parentId === parentId)) {
      lines.push(`${pad}- **${escape(c.title)}**`); branch(c.id, depth + 1);
    }
  }
  branch(null, 0); return lines.join('\n') + '\n';
}
module.exports = { statusLabels, uid, clean, initialData, validate, descendants, categoryPath, filteredTasks, markdown };

// Only this marked section belongs to the plugin; surrounding prose is preserved.
const NOTE_START = '<!-- trigger-list:start -->';
const NOTE_END = '<!-- trigger-list:end -->';
const DEFAULT_NOTE = 'Trigger List.md';
const LEGACY_NOTE = 'Спусковые крючки.md';
function noteSection(text) {
  const start = text.indexOf(NOTE_START), end = text.indexOf(NOTE_END);
  if (start < 0 || end < start || text.indexOf(NOTE_START, start + NOTE_START.length) >= 0 || text.indexOf(NOTE_END, end + NOTE_END.length) >= 0) {
    throw Error(translate('noteBlockRequired'));
  }
  return { before: text.slice(0, start + NOTE_START.length), body: text.slice(start + NOTE_START.length, end), after: text.slice(end) };
}
function noteEscape(value) { return String(value).replace(/\r?\n/g, ' ').replace(/([\\`*_[\]<>#])/g, '\\$1'); }
function noteUnescape(value) { return value.replace(/\\([\\`*_[\]<>#])/g, '$1'); }
const positionComment = item => item.mapPosition ? ` pos:${item.mapPosition.x},${item.mapPosition.y}` : '';
function noteBody(data) {
  validate(data); const lines = [];
  if (data.mapPosition) lines.push(`<!-- tl:map${data.mapLayout ? ` layout:${data.mapLayout}` : ''}${positionComment(data)} -->`);
  function branch(parentId, depth) {
    const pad = '  '.repeat(depth);
    for (const t of data.tasks.filter(t => t.categoryId === parentId)) {
      lines.push(`${pad}- [${t.done ? 'x' : ' '}] ${noteEscape(t.title)} #tl/${t.status} <!-- tl:${t.id} order:${data.tasks.indexOf(t)}${t.afterId ? ` after:${t.afterId}` : ''}${positionComment(t)}${t.startDate ? ` start:${t.startDate}` : ''} -->`);
      if (t.notes) for (const line of t.notes.split('\n')) lines.push(`${pad}  > ${line.replace(/\r/g, '')}`);
    }
    for (const c of data.categories.filter(c => c.parentId === parentId)) {
      lines.push(`${pad}- **${noteEscape(c.title)}** <!-- tl:${c.id}${positionComment(c)} -->`);
      branch(c.id, depth + 1);
    }
  }
  branch(null, 0); return '\n' + lines.join('\n') + '\n';
}
function writeNote(data, previous) {
  const section = noteSection(previous);
  const text = section.before + noteBody(data) + section.after;
  readNote(text, data.view); // Reject any content that would make the note unreadable.
  return text;
}
function newNote(data) {
  return `# ${translate('pluginName')}\n\n${translate('noteIntro')}\n\n` +
    NOTE_START + noteBody(data) + NOTE_END + '\n';
}
function readNote(text, view = 'kanban') {
  const section = noteSection(text);
  const data = { version: 1, view, categories: [], tasks: [] };
  const ranks = new Map();
  const stack = []; let lastTask = null; let lastDepth = -1; let noteLines = [];
  const fail = (line, reason) => { throw Error(translate('parseLine', { line, reason })); };
  const startLine = section.before.split('\n').length;
  for (const [index, raw] of section.body.replace(/\r/g, '').split('\n').entries()) {
    if (!raw.trim()) continue;
    const line = startLine + index;
    const spaces = raw.match(/^[ \t]*/)[0].replace(/\t/g, '  ').length;
    if (spaces % 2) fail(line, translate('indentTwoSpaces'));
    const depth = spaces / 2;
    let content = raw.trim();
    const mapPosition = content.match(/^<!-- tl:map(?: layout:([a-z0-9-]+))? pos:([-+\deE.]+),([-+\deE.]+) -->$/);
    if (mapPosition) {
      if (depth !== 0 || data.mapPosition) fail(line, translate('singleMapPosition'));
      data.mapPosition = { x: Number(mapPosition[2]), y: Number(mapPosition[3]) };
      if (mapPosition[1]) data.mapLayout = mapPosition[1];
      continue;
    }
    if (content.startsWith('>')) {
      if (!lastTask || depth !== lastDepth + 1) fail(line, translate('nestedNotes'));
      const note = raw.trimStart().slice(1).replace(/^ /, '');
      noteLines.push(note); lastTask.notes = noteLines.join('\n');
      continue;
    }
    if (!/^[-*+] /.test(content)) fail(line, translate('expectedListItem'));
    if (depth > stack.length) fail(line, translate('invalidIndent'));
    stack.length = depth;
    const parentId = depth ? stack[depth - 1] : null;
    content = content.slice(2).trim();
    const meta = content.match(/\s*<!-- tl:([a-zA-Z0-9_-]+)(?: order:(\d+))?(?: after:([a-zA-Z0-9_-]+))?(?: pos:([-+\deE.]+),([-+\deE.]+))?(?: start:([^\s]+))? -->$/);
    if (!meta && /<!--\s*tl:/.test(content)) fail(line, translate('invalidMetadata'));
    const id = meta ? meta[1] : uid();
    if (meta) content = content.slice(0, meta.index).trim();
    const task = content.match(/^\[([ xX])\]\s+(.+)$/);
    if (task) {
      let title = task[2]; const statusTag = title.match(/\s#tl\/([^\s]+)$/);
      const status = statusTag ? statusTag[1] : 'todo';
      if (!Object.hasOwn(STATUS_KEYS, status)) fail(line, translate('unknownStatusTag', { status }));
      if (statusTag) title = title.slice(0, statusTag.index).trim();
      if (!title) fail(line, translate('emptyTaskTitle'));
      lastTask = { id, title: noteUnescape(title), categoryId: parentId, status, done: task[1].toLowerCase() === 'x', notes: '' };
      if (meta?.[6]) lastTask.startDate = meta[6];
      if (meta?.[3]) lastTask.afterId = meta[3];
      if (meta?.[4]) lastTask.mapPosition = { x: Number(meta[4]), y: Number(meta[5]) };
      lastDepth = depth; noteLines = []; ranks.set(id, meta?.[2] === undefined ? data.tasks.length : Number(meta[2])); data.tasks.push(lastTask);
    } else {
      if (/^\[/.test(content)) fail(line, translate('expectedCheckbox'));
      if (content.startsWith('**') && content.endsWith('**')) content = content.slice(2, -2);
      if (!content.trim()) fail(line, translate('emptyCategoryTitle'));
      if (meta?.[6]) fail(line, translate('dateForTasksOnly'));
      if (meta?.[3]) fail(line, translate('dependencyForTasksOnly'));
      data.categories.push({ id, title: noteUnescape(content), parentId, ...(meta?.[4] ? { mapPosition: { x: Number(meta[4]), y: Number(meta[5]) } } : {}) }); stack.push(id); lastTask = null;
    }
  }
  // Keep physical order within each category, even after a manual Markdown edit.
  // Rank slots retain the board order across separate category branches.
  const groups = new Map();
  for (const task of data.tasks) { if (!groups.has(task.categoryId)) groups.set(task.categoryId, []); groups.get(task.categoryId).push(task); }
  for (const tasks of groups.values()) {
    const slots = tasks.map(t => ranks.get(t.id)).sort((a, b) => a - b);
    tasks.forEach((t, i) => ranks.set(t.id, slots[i]));
  }
  data.tasks.sort((a, b) => ranks.get(a.id) - ranks.get(b.id));
  return validate(data);
}
function moveTask(data, id, { targetId = null, after = false, status, categoryOnly = false } = {}) {
  const task = data.tasks.find(t => t.id === id);
  const target = targetId ? data.tasks.find(t => t.id === targetId) : null;
  if (!task || targetId === id || (targetId && !target) || (categoryOnly && target && task.categoryId !== target.categoryId)) return;
  if (status !== undefined && !Object.hasOwn(STATUS_KEYS, status)) throw Error(translate('invalidStatus'));
  data.tasks = data.tasks.filter(t => t.id !== id);
  if (status !== undefined) task.status = status;
  if (target) data.tasks.splice(data.tasks.findIndex(t => t.id === target.id) + (after ? 1 : 0), 0, task);
  else data.tasks.push(task);
}
Object.assign(module.exports, { DEFAULT_NOTE, LEGACY_NOTE, readNote, writeNote, newNote, moveTask, taskDescendants, taskAvailable, saveTaskChain, removeTaskChain, localDate, validDate, taskScheduled });
