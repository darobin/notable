import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CrdtSequence, CrdtSequenceItem } from '../lib/crdt-sequence.js';
import { CrdtId } from '../lib/tagged-block-common.js';

function cid (k) { return new CrdtId(k === 0 ? 0 : 1, k); }
function makeItem (itemId, leftId, rightId, ...args) {
  return new CrdtSequenceItem(cid(itemId), cid(leftId), cid(rightId), ...args);
}

test('empty sequence', () => {
  assert.deepStrictEqual([...new CrdtSequence([])], []);
});

test('just one item', () => {
  const seq = new CrdtSequence([makeItem(1, 0, 0, 0, 'A')]);
  assert.deepStrictEqual([...seq], [cid(1)]);
});

test('two items', () => {
  const items = [makeItem(1, 0, 0, 0, 'A'), makeItem(2, 1, 0, 0, 'B')];
  assert.deepStrictEqual([...new CrdtSequence(items)], [cid(1), cid(2)]);
  assert.deepStrictEqual([...new CrdtSequence([...items].reverse())], [cid(1), cid(2)]);
});

test('overlapping concurrent inserts - higher author first', () => {
  const A = new CrdtSequenceItem(new CrdtId(1, 1), new CrdtId(0, 0), new CrdtId(0, 0), 0, 'A');
  const Z = new CrdtSequenceItem(new CrdtId(1, 2), new CrdtId(1, 1), new CrdtId(0, 0), 0, 'Z');
  const author2 = new CrdtSequenceItem(new CrdtId(2, 1), new CrdtId(1, 1), new CrdtId(1, 2), 0, '12');
  const author1 = new CrdtSequenceItem(new CrdtId(1, 3), new CrdtId(1, 1), new CrdtId(1, 2), 0, '_');
  const items = [A, Z, author2, author1];
  const seq = new CrdtSequence(items);
  assert.deepStrictEqual([...seq], [new CrdtId(1, 1), new CrdtId(2, 1), new CrdtId(1, 3), new CrdtId(1, 2)]);
  assert.equal(seq.values().join(''), 'A12_Z');
});

test('overlapping sorted by id', () => {
  const items = [
    makeItem(8, 0, 0, 0, 'A'),
    makeItem(9, 8, 0, 0, 'B'),
    makeItem(3, 0, 0, 0, 'C'),
  ];
  assert.deepStrictEqual([...new CrdtSequence(items)], [cid(3), cid(8), cid(9)]);
  assert.deepStrictEqual([...new CrdtSequence([...items].reverse())], [cid(3), cid(8), cid(9)]);
});

test('unknown id', () => {
  const items = [
    makeItem(28, 0, 15, 0, 'A'),
    makeItem(31, 30, 15, 2, ''),
    makeItem(33, 32, 15, 0, 'B'),
    makeItem(15, 0, 0, 0, 'C'),
  ];
  assert.deepStrictEqual([...new CrdtSequence(items)], [cid(28), cid(31), cid(33), cid(15)]);
  assert.deepStrictEqual([...new CrdtSequence([...items].reverse())], [cid(28), cid(31), cid(33), cid(15)]);
});

test('unknown id at right', () => {
  const items = [makeItem(14, 0, 0, 0, 'A'), makeItem(19, 14, 15, 0, 'V')];
  assert.deepStrictEqual([...new CrdtSequence(items)], [cid(14), cid(19)]);
});

test('iterates in order', () => {
  const items = [makeItem(1, 0, 0, 0, 'A'), makeItem(2, 1, 0, 0, 'B')];
  for (const testItems of [items, [...items].reverse()]) {
    const seq = new CrdtSequence(testItems);
    assert.deepStrictEqual(seq.keys(), [cid(1), cid(2)]);
    assert.deepStrictEqual(seq.values(), ['A', 'B']);
  }
});
