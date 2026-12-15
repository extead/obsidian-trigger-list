const { t: translate } = require('./i18n');
const cytoscape = require('../vendor/cytoscape.min.cjs');
const { filteredTasks, taskAvailable, descendants, categoryPath, taskScheduled, localDate } = require('./model');
const BRANCH_COLORS = ['#7c83df', '#59a78d', '#d89059', '#be76a0', '#5899bb', '#b5a04b'];
const STATUS_COLORS = { today: '#e45b64', todo: '#e0b32e', think: '#45a875', waiting: '#578fd8' };
function saveMapPositions(data, positions) {
  data.mapPosition = positions.root;
  for (const [kind, items] of [['category', data.categories], ['task', data.tasks]]) {
    for (const item of items) {
      const position = positions[`${kind}:${item.id}`];
      if (position) item.mapPosition = position;
    }
  }
}

function buildGraph(data, { query = '', category = '', showDone = false, showPlanned = true, showScheduled = false, today = localDate(), collapsed = new Set() } = {}) {
  const matches = filteredTasks(data, { query, category, showDone, showPlanned, showScheduled, today });
  const matchingIds = new Set(matches.map(t => t.id));
  const taskMap = new Map(data.tasks.map(t => [t.id, t]));
  const included = new Set(matchingIds);
  // Include predecessor context, even when it is completed or in another category.
  for (const task of matches) { let id = task.afterId; while (id && taskMap.has(id)) { if (showScheduled || !taskScheduled(taskMap.get(id), today)) included.add(id); id = taskMap.get(id).afterId; } }
  const categories = new Map(data.categories.map(c => [c.id, c]));
  const visibleCategories = !query && !category ? new Set(categories.keys()) : category ? descendants(data, category) : new Set();
  for (const id of included) { let c = categories.get(taskMap.get(id).categoryId); while (c) { visibleCategories.add(c.id); c = categories.get(c.parentId); } }
  // A search for a category should show its branch even when it has no tasks.
  if (query) for (const c of data.categories) if (categoryPath(data, c.id).toLocaleLowerCase().includes(query.toLocaleLowerCase()) && (!category || descendants(data, category).has(c.id))) {
    let current = c; while (current) { visibleCategories.add(current.id); current = categories.get(current.parentId); }
  }
  for (const id of [...visibleCategories]) { let c = categories.get(id); while (c) { visibleCategories.add(c.id); c = categories.get(c.parentId); } }
  const hiddenByCollapse = id => {
    let c = categories.get(id);
    while (c) { if (collapsed.has(c.id)) return true; c = categories.get(c.parentId); }
    return false;
  };
  const placement = item => item.mapPosition
    ? { position: { ...item.mapPosition } } : {};
  const elements = [{ data: { id: 'root', kind: 'root', label: translate('mapRoot') }, classes: 'root', ...placement(data) }];
  function node(kind, item, label, classes = '') {
    elements.push({ data: { id: `${kind}:${item.id}`, kind, modelId: item.id, label, statusColor: STATUS_COLORS[item.status] || '#9298a3' }, ...placement(item), classes });
  }
  for (const c of data.categories) if (visibleCategories.has(c.id) && !hiddenByCollapse(c.parentId)) node('category', c, `${collapsed.has(c.id) ? '▸ ' : ''}${c.title}`, 'category');
  for (const task of data.tasks) if (included.has(task.id) && !hiddenByCollapse(task.categoryId)) {
    const planned = !taskAvailable(data, task, taskMap);
    node('task', task, `${task.done ? '✓ ' : planned ? '◷ ' : ''}${task.title}`, ['task', planned ? 'planned' : '', task.done ? 'completed' : '', matchingIds.has(task.id) ? '' : 'context'].filter(Boolean).join(' '));
  }
  // Collapsing a topic also hides its task continuations, including other categories.
  let hiddenChanged = true;
  while (hiddenChanged) {
    hiddenChanged = false;
    const visible = new Set(elements.map(e => e.data.id));
    for (let i = elements.length - 1; i >= 0; i--) {
      const node = elements[i], task = node.data.kind === 'task' && taskMap.get(node.data.modelId);
      if (task?.afterId && included.has(task.afterId) && !visible.has(`task:${task.afterId}`)) { elements.splice(i, 1); hiddenChanged = true; }
    }
  }
  const nodes = new Set(elements.map(e => e.data.id));
  const edge = (id, source, target, classes) => { if (nodes.has(source) && nodes.has(target)) elements.push({ data: { id, source, target }, classes }); };
  for (const c of data.categories) edge(`category-link:${c.id}`, c.parentId ? `category:${c.parentId}` : 'root', `category:${c.id}`, 'category-link');
  for (const task of data.tasks) {
    if (task.afterId && nodes.has(`task:${task.afterId}`)) {
      edge(`sequence:${task.id}`, `task:${task.afterId}`, `task:${task.id}`, `sequence${taskAvailable(data, task, taskMap) ? '' : ' planned-link'}`);
    } else edge(`membership:${task.id}`, task.categoryId ? `category:${task.categoryId}` : 'root', `task:${task.id}`, 'membership');
  }
  const byId = new Map(elements.map(e => [e.data.id, e])), children = new Map();
  for (const e of elements.filter(e => e.data.source)) { if (!children.has(e.data.source)) children.set(e.data.source, []); children.get(e.data.source).push(e); }
  function colorBranch(id, color) {
    const node = byId.get(id); node.data.branchColor = color;
    for (const edge of children.get(id) || []) { edge.data.branchColor = color; colorBranch(edge.data.target, color); }
  }
  for (const [index, edge] of (children.get('root') || []).entries()) {
    const color = BRANCH_COLORS[index % BRANCH_COLORS.length]; edge.data.branchColor = color;
    byId.get(edge.data.target).classes += ' main-topic'; byId.get(edge.data.target).data.mainTopic = true; colorBranch(edge.data.target, color);
  }
  return elements;
}
function topicSize(data) {
  const font = data.kind === 'root' ? 16 : data.mainTopic && data.kind === 'category' ? 14 : 13;
  const estimated = data.label.length * font * .56;
  const width = Math.min(186, Math.max(data.kind === 'root' ? 180 : 52, estimated));
  const lines = Math.max(1, Math.ceil(estimated / 186));
  return { width, height: lines * font * 1.5 };
}
// A deterministic two-sided topic tree, with a separate vertical band per subtree.
function mindmapLayout(elements, measurements = {}) {
  const nodes = elements.filter(e => !e.data.source);
  const children = new Map(nodes.map(n => [n.data.id, []]));
  for (const edge of elements.filter(e => e.data.source)) children.get(edge.data.source)?.push(edge.data.target);
  const sizes = new Map(nodes.map(node => {
    const content = topicSize(node.data), padding = node.data.kind === 'root' ? 18 : node.data.kind === 'category' && node.data.mainTopic ? 13 : 9;
    return [node.data.id, measurements[node.data.id] || { width: content.width + padding * 2 + 4, height: content.height + padding * 2 + 4 }];
  }));
  const spans = new Map();
  const span = id => {
    if (spans.has(id)) return spans.get(id);
    const kids = children.get(id) || [];
    const height = Math.max(sizes.get(id).height, kids.reduce((sum, child) => sum + span(child), 0) + Math.max(0, kids.length - 1) * 24);
    spans.set(id, height); return height;
  };
  span('root');
  const sides = { left: [], right: [] }, totals = { left: 0, right: 0 };
  for (const id of children.get('root') || []) {
    const side = totals.right <= totals.left ? 'right' : 'left'; sides[side].push(id); totals[side] += span(id) + 48;
  }
  const positions = { root: { x: 0, y: 0 } };
  function place(id, parent, y, direction) {
    const parentSize = sizes.get(parent), size = sizes.get(id);
    positions[id] = { x: positions[parent].x + direction * (parentSize.width / 2 + (parent === 'root' ? 110 : 74) + size.width / 2), y };
    const kids = children.get(id) || [];
    const total = kids.reduce((sum, child) => sum + span(child), 0) + Math.max(0, kids.length - 1) * 24;
    let cursor = y - total / 2;
    for (const child of kids) { place(child, id, cursor + span(child) / 2, direction); cursor += span(child) + 24; }
  }
  for (const [side, ids] of Object.entries(sides)) {
    const total = ids.reduce((sum, id) => sum + span(id), 0) + Math.max(0, ids.length - 1) * 48;
    let cursor = -total / 2;
    for (const id of ids) { place(id, 'root', cursor + span(id) / 2, side === 'right' ? 1 : -1); cursor += span(id) + 48; }
  }
  // Defensive fallback for a disconnected filtered node.
  for (const node of nodes) if (!positions[node.data.id]) positions[node.data.id] = { x: 300, y: positions.root.y + Object.keys(positions).length * 70 };
  return positions;
}
function updateCurves(edges) {
  for (const edge of edges) {
    const a = edge.source().position(), b = edge.target().position(), dx = b.x - a.x, dy = b.y - a.y;
    const squared = dx * dx + dy * dy, distance = Math.sqrt(squared) || 1, direction = dx >= 0 ? 1 : -1;
    const controlX = (a.x + direction * edge.source().outerWidth() / 2 + b.x - direction * edge.target().outerWidth() / 2) / 2;
    const alongX = controlX - a.x;
    edge.data({
      curveStart: -dy * alongX / distance, curveEnd: dy * (dx - alongX) / distance,
      weightStart: squared ? dx * alongX / squared : .4,
      weightEnd: squared ? (dx * alongX + dy * dy) / squared : .6
    });
  }
}
function graphStyle(colors = {}) {
  const { text = '#d7dae0', background = '#24272d', line = '#555b68', accent = '#8e8ced', secondary = '#30343c' } = colors;
  return [
    { selector: 'node', style: { label: 'data(label)', color: text, 'font-family': 'sans-serif', 'font-size': 13, 'text-wrap': 'wrap', 'text-max-width': 186, 'text-overflow-wrap': 'anywhere', 'text-valign': 'center', 'text-halign': 'center', shape: 'round-rectangle', width: node => topicSize(node.data()).width, height: node => topicSize(node.data()).height, 'line-height': 1.35, padding: '9px', 'background-color': background, 'border-color': line, 'border-width': 1, 'overlay-opacity': 0 } },
    { selector: 'node.root', style: { 'background-color': accent, color: '#ffffff', 'font-weight': 'bold', 'font-size': 16, padding: '18px' } },
    { selector: 'node.category', style: { 'background-color': secondary, 'border-color': 'data(branchColor)', 'background-opacity': .7, 'font-weight': 'bold' } },
    { selector: 'node.category.main-topic', style: { 'background-color': 'data(branchColor)', 'background-opacity': 1, color: '#ffffff', 'font-size': 14, padding: '13px' } },
    { selector: 'node.task', style: { 'border-color': 'data(statusColor)', 'border-width': 2 } },
    { selector: 'node.planned', style: { 'border-style': 'dashed', 'background-opacity': .7, 'text-opacity': .65 } },
    { selector: 'node.completed', style: { opacity: .55 } },
    { selector: 'node.context', style: { 'font-style': 'italic' } },
    { selector: 'node:selected', style: { 'overlay-color': accent, 'overlay-opacity': .16, 'overlay-padding': 6 } },
    { selector: 'edge', style: { width: 2, 'line-color': 'data(branchColor)', 'curve-style': 'unbundled-bezier', 'edge-distances': 'node-position', 'control-point-distances': edge => [edge.data('curveStart') || 0, edge.data('curveEnd') || 0], 'control-point-weights': edge => [edge.data('weightStart') ?? .4, edge.data('weightEnd') ?? .6], 'overlay-opacity': 0 } },
    { selector: 'edge[source = "root"]', style: { width: 4 } },
    { selector: 'edge.sequence', style: { width: 2, 'target-arrow-color': 'data(branchColor)', 'target-arrow-shape': 'triangle', 'arrow-scale': .85 } },
    { selector: 'edge.planned-link', style: { 'line-style': 'dashed' } }
  ];
}
function createGraph(container, elements, { state = {}, colors, onSelect, onEdit, onPositions, headless = false } = {}) {
  const cy = cytoscape({ ...(headless ? { headless: true } : { container }), elements, style: graphStyle(colors), styleEnabled: !headless, layout: { name: 'preset', fit: false }, minZoom: .08, maxZoom: 3, selectionType: 'single', boxSelectionEnabled: false });
  const layout = () => {
    const measurements = headless ? {} : Object.fromEntries(cy.nodes().map(node => [node.id(), { width: Math.max(60, node.outerWidth()), height: Math.max(32, node.outerHeight()) }]));
    const coordinates = mindmapLayout(elements, measurements);
    cy.batch(() => { for (const node of cy.nodes()) node.position(coordinates[node.id()]); });
  };
  const saved = new Map();
  for (const { data, position } of elements) {
    if (data.source) continue;
    const point = position || state.positions?.[data.id];
    if (point) saved.set(data.id, { ...point });
  }
  if (saved.size !== cy.nodes().length) layout();
  for (const [id, position] of saved) cy.getElementById(id).position(position);
  updateCurves(cy.edges());
  cy.on('position', 'node', event => updateCurves(event.target.connectedEdges()));
  const sameNodes = Object.keys(state.positions || {}).length === cy.nodes().length && cy.nodes().every(node => state.positions?.[node.id()]);
  if (sameNodes && state.zoom && state.pan) { cy.zoom(state.zoom); cy.pan(state.pan); } else if (!headless) cy.fit(undefined, 40);
  const positions = () => Object.fromEntries(cy.nodes().map(n => [n.id(), { x: Math.round(n.position('x') * 100) / 100, y: Math.round(n.position('y') * 100) / 100 }]));
  const choose = id => {
    const node = cy.getElementById(id); cy.nodes().unselect();
    if (node.length) { node.select(); onSelect?.(node.data()); }
  };
  cy.on('tap', 'node', event => choose(event.target.id()));
  cy.on('dbltap', 'node', event => onEdit?.(event.target.data()));
  cy.on('dragfree', 'node', () => onPositions?.(positions()));
  if (state.selectedId && cy.getElementById(state.selectedId).length) choose(state.selectedId);
  return {
    cy, choose,
    focus(id) { choose(id); const node = cy.getElementById(id); if (node.length && !headless) { cy.zoom(Math.max(cy.zoom(), .7)); cy.center(node); } },
    zoom(factor) { cy.zoom({ level: Math.min(3, Math.max(.08, cy.zoom() * factor)), renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } }); },
    fit() { cy.fit(undefined, 40); },
    snapshot() { return { positions: positions(), zoom: cy.zoom(), pan: { ...cy.pan() }, selectedId: cy.$('node:selected').first().id() }; },
    destroy() { cy.destroy(); }
  };
}
module.exports = { buildGraph, graphStyle, createGraph, mindmapLayout, saveMapPositions };
