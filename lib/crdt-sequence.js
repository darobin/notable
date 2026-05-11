import { CrdtId } from './tagged-block-common.js';

export const END_MARKER = new CrdtId(0, 0);

export class CrdtSequenceItem {
  constructor (itemId, leftId, rightId, deletedLength, value) {
    this.itemId = itemId;
    this.leftId = leftId;
    this.rightId = rightId;
    this.deletedLength = deletedLength;
    this.value = value;
  }
}

export class CrdtSequence {
  constructor (items = []) {
    this._items = new Map();
    for (const item of items) this._items.set(item.itemId.toKey(), item);
  }

  [Symbol.iterator] () { return this.keys()[Symbol.iterator](); }

  keys () { return [...toposortItems([...this._items.values()])]; }
  values () { return this.keys().map(id => this._items.get(id.toKey()).value); }
  items () { return this.keys().map(id => [id, this._items.get(id.toKey()).value]); }

  get (id) { const item = this._items.get(id.toKey()); return item ? item.value : undefined; }

  sequenceItems () { return [...this._items.values()]; }

  add (item) {
    const key = item.itemId.toKey();
    if (this._items.has(key)) throw new Error(`Already have item ${item.itemId}`);
    this._items.set(key, item);
  }

  get size () { return this._items.size; }
}

function sortKey (node) {
  if (node === '__start') return [0, 0, 0];
  if (node === '__end') return [2, 0, 0];
  return [1, -node.part1, node.part2];
}

function compareKeys (a, b) {
  const ka = sortKey(a), kb = sortKey(b);
  for (let i = 0; i < 3; i++) {
    if (ka[i] < kb[i]) return -1;
    if (ka[i] > kb[i]) return 1;
  }
  return 0;
}

export function toposortItems (items) {
  const itemDict = new Map();
  for (const item of items) itemDict.set(item.itemId.toKey(), item);
  if (!itemDict.size) return [];

  const endMarkerKey = END_MARKER.toKey();

  function sideId (item, side) {
    const sideIdVal = side === 'left' ? item.leftId : item.rightId;
    if (sideIdVal.toKey() === endMarkerKey || !itemDict.has(sideIdVal.toKey())) {
      return side === 'left' ? '__start' : '__end';
    }
    return sideIdVal;
  }

  const inDegree = new Map();
  const dependents = new Map();
  const allNodes = new Set(['__start', '__end']);

  function nodeKey (n) { return typeof n === 'string' ? n : n.toKey(); }

  function getInDegree (n) { return inDegree.get(nodeKey(n)) || 0; }
  function addInDegree (n, d) { inDegree.set(nodeKey(n), getInDegree(n) + d); }
  function getDependents (n) { return dependents.get(nodeKey(n)) || []; }
  function addDependent (n, dep) {
    const k = nodeKey(n);
    if (!dependents.has(k)) dependents.set(k, []);
    dependents.get(k).push(dep);
  }

  for (const item of itemDict.values()) {
    const itemId = item.itemId;
    const leftId = sideId(item, 'left');
    const rightId = sideId(item, 'right');

    allNodes.add(itemId);
    allNodes.add(leftId);
    allNodes.add(rightId);

    addInDegree(itemId, 1);
    addDependent(leftId, itemId);

    addInDegree(rightId, 1);
    addDependent(itemId, rightId);
  }

  for (const node of allNodes) {
    if (!inDegree.has(nodeKey(node))) inDegree.set(nodeKey(node), 0);
  }

  // Simple sorted array as priority queue
  const ready = [];
  const insertReady = (node) => {
    ready.push(node);
    ready.sort(compareKeys);
  };

  for (const node of allNodes) {
    if (getInDegree(node) === 0) insertReady(node);
  }

  const result = [];
  while (ready.length) {
    const node = ready.shift();

    if (typeof node !== 'string' && itemDict.has(nodeKey(node))) {
      result.push(node);
    }

    if (node === '__end') break;

    for (const dep of getDependents(node)) {
      addInDegree(dep, -1);
      if (getInDegree(dep) === 0) insertReady(dep);
    }
  }

  return result;
}
