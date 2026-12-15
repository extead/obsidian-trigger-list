const { test } = require('node:test');
const assert = require('node:assert/strict');
const cytoscape = require('../vendor/cytoscape.min.cjs');
const { buildGraph, createGraph, graphStyle } = require('../src/mindmap');
const { newNote, readNote, validate } = require('../src/model');
const fixture = () => ({ version: 1, view: 'mindmap', categories: [
  { id: 'home', title: 'Дом', parentId: null }, { id: 'repair', title: 'Ремонт', parentId: 'home' }, { id: 'work', title: 'Работа', parentId: null }
], tasks: [
  { id: 'seal', title: 'Шов', status: 'today', categoryId: 'repair', done: false },
  { id: 'pipe', title: 'Труба', status: 'todo', categoryId: 'repair', done: false, afterId: 'seal' },
  { id: 'call', title: 'Позвонить', status: 'waiting', categoryId: 'work', done: false, afterId: 'seal' },
  { id: 'floor', title: 'Пол', status: 'think', categoryId: 'repair', done: false, afterId: 'pipe' }
] });
const ids = graph => graph.map(e => e.data.id);
test('map shows planned chains across categories and directed predecessor edges', () => {
  const graph = buildGraph(fixture());
  assert.ok(graph.find(e => e.data.id === 'task:pipe').classes.includes('planned'));
  const arrow = graph.find(e => e.data.id === 'sequence:call'); assert.equal(arrow.data.source, 'task:seal'); assert.equal(arrow.data.target, 'task:call');
  assert.ok(ids(graph).includes('task:floor'));
  const hidden = buildGraph(fixture(), { showPlanned: false });
  assert.ok(ids(hidden).includes('task:seal')); assert.ok(!ids(hidden).includes('task:pipe'));
});
test('map keeps completed predecessor context when displaying successors', () => {
  const data = fixture(); data.tasks[0].done = true;
  const graph = buildGraph(data, { category: 'work' });
  assert.ok(ids(graph).includes('task:seal')); assert.ok(graph.find(e => e.data.id === 'task:seal').classes.includes('context'));
  assert.ok(ids(graph).includes('category:home')); assert.ok(ids(graph).includes('category:repair'));
  assert.ok(!graph.find(e => e.data.id === 'task:call').classes.includes('planned'));
});
test('category collapse and search produce no dangling edges', () => {
  for (const options of [{ collapsed: new Set(['home']) }, { query: 'Пол' }, { category: 'repair' }]) {
    const graph = buildGraph(fixture(), options), nodes = new Set(graph.filter(e => !e.data.source).map(e => e.data.id));
    for (const edge of graph.filter(e => e.data.source)) { assert.ok(nodes.has(edge.data.source)); assert.ok(nodes.has(edge.data.target)); }
  }
  assert.ok(!ids(buildGraph(fixture(), { collapsed: new Set(['home']) })).includes('task:seal'));
  assert.ok(ids(buildGraph(fixture(), { category: 'repair' })).includes('category:home'));
});
test('actual Cytoscape library creates graph, styles planned steps and cleans up', () => {
  assert.equal(cytoscape.version, '3.35.0');
  const cy = cytoscape({ headless: true, styleEnabled: true, elements: buildGraph(fixture()), style: graphStyle(), layout: { name: 'preset' } });
  assert.equal(cy.getElementById('task:pipe').style('border-style'), 'dashed');
  assert.equal(cy.getElementById('sequence:pipe').style('target-arrow-shape'), 'triangle');
  cy.destroy(); assert.equal(cy.destroyed(), true);
});
test('real graph supports selection, dragging and position snapshots', () => {
  let selected, positions;
  const graph = createGraph(null, buildGraph(fixture()), { headless: true, onSelect: data => selected = data, onPositions: data => positions = data });
  graph.choose('task:pipe'); assert.equal(selected.modelId, 'pipe');
  graph.cy.getElementById('task:pipe').position({ x: 10.25, y: -38.75 }).emit('dragfree');
  assert.deepEqual(positions['task:pipe'], { x: 10.25, y: -38.75 });
  const snapshot = graph.snapshot(); graph.destroy();
  const next = createGraph(null, buildGraph(fixture()), { headless: true, state: snapshot });
  assert.deepEqual(next.cy.getElementById('task:pipe').position(), { x: 10.25, y: -38.75 });
  assert.equal(next.snapshot().selectedId, 'task:pipe');
  for (const node of next.cy.nodes()) assert.ok(Number.isFinite(node.position('x')));
  next.destroy();
});
test('all map coordinates survive Markdown roundtrip and stale session positions do not override saved positions', () => {
  const data = fixture(); data.mapPosition = { x: -10, y: 20 };
  data.categories[0].mapPosition = { x: 120, y: -42.5 }; data.tasks[1].mapPosition = { x: 1234.5, y: 678 };
  const saved = readNote(newNote(data));
  assert.deepEqual(saved.mapPosition, data.mapPosition); assert.deepEqual(saved.categories[0].mapPosition, data.categories[0].mapPosition);
  assert.deepEqual(saved.tasks.find(t => t.id === 'pipe').mapPosition, data.tasks[1].mapPosition);
  const graph = createGraph(null, buildGraph(saved), { headless: true, state: { positions: { 'task:pipe': { x: 0, y: 0 } } } });
  assert.deepEqual(graph.cy.getElementById('task:pipe').position(), data.tasks[1].mapPosition); graph.destroy();
  saved.tasks[0].mapPosition = { x: Infinity, y: 0 }; assert.throws(() => validate(saved), /Invalid map position/);
});
const { mindmapLayout, MAP_LAYOUT } = require('../src/mindmap');
test('mindmap layout is deterministic, centered and spreads main branches to both sides', () => {
  const elements = buildGraph(fixture()), positions = mindmapLayout(elements);
  assert.deepEqual(positions.root, { x: 0, y: 0 });
  assert.deepEqual(mindmapLayout(elements), positions);
  const main = elements.filter(e => e.data.source === 'root').map(e => e.data.target);
  assert.ok(main.some(id => positions[id].x > 0)); assert.ok(main.some(id => positions[id].x < 0));
  for (const edge of elements.filter(e => e.data.source && e.data.source !== 'root')) {
    const from = positions[edge.data.source], to = positions[edge.data.target];
    assert.equal(Math.sign(from.x), Math.sign(to.x)); assert.ok(Math.abs(to.x) > Math.abs(from.x));
  }
});
test('planned tasks form continuations instead of duplicate category cross-links', () => {
  const elements = buildGraph(fixture());
  for (const task of fixture().tasks) {
    const parents = elements.filter(e => e.data.target === `task:${task.id}`);
    assert.equal(parents.length, 1);
    assert.equal(parents[0].data.source, task.afterId ? `task:${task.afterId}` : `category:${task.categoryId}`);
  }
  assert.equal(elements.find(e => e.data.id === 'sequence:call').data.branchColor, elements.find(e => e.data.id === 'category:home').data.branchColor);
});
test('large two-sided trees leave enough space for long topics and parallel task branches', () => {
  const { initialData } = require('../src/model'); const data = initialData();
  data.tasks = Array.from({ length: 24 }, (_, i) => ({ id: `long-${i}`, title: 'Длинное название следующего шага, которое занимает несколько строк '.repeat(3), categoryId: data.categories[i].id, status: 'todo', done: false, ...(i % 3 ? { afterId: `long-${i - 1}` } : {}) }));
  const elements = buildGraph(data), nodes = elements.filter(e => !e.data.source);
  const sizes = Object.fromEntries(nodes.map(node => [node.data.id, { width: node.data.kind === 'task' ? 260 : 180, height: node.data.kind === 'task' ? 150 : 44 }]));
  const positions = mindmapLayout(elements, sizes);
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const a = nodes[i].data.id, b = nodes[j].data.id, dx = Math.abs(positions[a].x - positions[b].x), dy = Math.abs(positions[a].y - positions[b].y);
    assert.ok(dx >= (sizes[a].width + sizes[b].width) / 2 || dy >= (sizes[a].height + sizes[b].height) / 2, `Topics overlap: ${a}, ${b}`);
  }
});
test('legacy network coordinates are ignored in mindmap mode, current manual positions are retained', () => {
  const data = fixture();
  data.mapPosition = { x: 9000, y: 9000 }; data.tasks[0].mapPosition = { x: -9000, y: -9000 };
  const graph = createGraph(null, buildGraph(data), { headless: true, restorePositions: false });
  assert.deepEqual(graph.cy.getElementById('root').position(), { x: 0, y: 0 });
  assert.notDeepEqual(graph.cy.getElementById('task:seal').position(), data.tasks[0].mapPosition);
  graph.cy.getElementById('task:seal').position({ x: 500, y: 60 }); const state = graph.snapshot(); graph.destroy();
  assert.equal(state.layout, MAP_LAYOUT);
  const restored = createGraph(null, buildGraph(data), { headless: true, restorePositions: false, state });
  assert.deepEqual(restored.cy.getElementById('task:seal').position(), { x: 500, y: 60 });
  restored.destroy();
});
test('new map layout marker roundtrips through the Markdown source', () => {
  const data = fixture(); data.mapPosition = { x: 0, y: 0 }; data.mapLayout = MAP_LAYOUT;
  const source = newNote(data); assert.match(source, /tl:map layout:mindmap-v1 pos:0,0/);
  assert.equal(readNote(source).mapLayout, MAP_LAYOUT);
});

test('date-hidden tasks are not exposed as predecessor context on the mindmap', () => {
  const data = { version: 1, view: 'mindmap', categories: [], tasks: [
    { id: 'parent', title: 'Отложено', categoryId: null, status: 'todo', done: true, startDate: '2026-12-09' },
    { id: 'child', title: 'Следом', categoryId: null, status: 'todo', done: false, afterId: 'parent' }
  ] };
  const graph = buildGraph(data, { today: '2026-12-08' });
  assert.equal(graph.some(e => e.data.id === 'task:parent'), false);
  assert.equal(buildGraph(data, { today: '2026-12-08', showScheduled: true }).some(e => e.data.id === 'task:parent'), true);
});
