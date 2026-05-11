import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CrdtId, LwwValue } from '../lib/tagged-block-common.js';
import { CrdtSequence, CrdtSequenceItem } from '../lib/crdt-sequence.js';
import * as si from '../lib/scene-items.js';
import { expandTextItem, expandTextItems, TextDocument, CrdtStr, Paragraph } from '../lib/text.js';

function cid (k) { return new CrdtId(k === 0 ? 0 : 1, k); }
function makeItem (itemId, leftId, rightId, ...args) {
  return new CrdtSequenceItem(cid(itemId), cid(leftId), cid(rightId), ...args);
}

test('expand_text_1', () => {
  const result = [...expandTextItem(makeItem(17, 0, 0, 0, 'AAAA'))];
  assert.deepStrictEqual(result, [
    makeItem(17, 0, 18, 0, 'A'),
    makeItem(18, 17, 19, 0, 'A'),
    makeItem(19, 18, 20, 0, 'A'),
    makeItem(20, 19, 0, 0, 'A'),
  ]);
});

test('expand_text_2', () => {
  const result = [...expandTextItem(makeItem(34, 20, 21, 0, 'x'))];
  assert.deepStrictEqual(result, [makeItem(34, 20, 21, 0, 'x')]);
});

test('expand_text_3', () => {
  const result = [...expandTextItem(makeItem(21, 20, 0, 0, 'A\nB'))];
  assert.deepStrictEqual(result, [
    makeItem(21, 20, 22, 0, 'A'),
    makeItem(22, 21, 23, 0, '\n'),
    makeItem(23, 22, 0, 0, 'B'),
  ]);
});

test('expand_text_empty', () => {
  const result = [...expandTextItem(makeItem(21, 20, 0, 2, ''))];
  assert.deepStrictEqual(result, [
    makeItem(21, 20, 22, 1, ''),
    makeItem(22, 21, 0, 1, ''),
  ]);
});

const START_BOLD = 1, END_BOLD = 2, START_ITALIC = 3, END_ITALIC = 4;

function docFromItems (items) {
  const rootText = new si.Text(new CrdtSequence(items), new Map(), -468.0, 234.0, 936.0);
  return TextDocument.fromSceneItem(rootText);
}

test('inline_formatting_italic_over_paragraphs', () => {
  const doc = docFromItems([
    makeItem(20, 0, 0, 0, 'A'),
    makeItem(21, 20, 0, 0, 'B\nC'),
    makeItem(24, 23, 0, 0, 'D'),
    makeItem(30, 20, 21, 0, START_ITALIC),
    makeItem(31, 23, 24, 0, END_ITALIC),
  ]);

  assert.equal(doc.contents.length, 2);
  assert.equal(doc.contents[0].toString(), 'AB');
  assert.equal(doc.contents[1].toString(), 'CD');

  assert.equal(doc.contents[0].contents[0].s, 'A');
  assert.deepStrictEqual(doc.contents[0].contents[0].properties, { 'font-weight': 'normal', 'font-style': 'normal' });
  assert.equal(doc.contents[0].contents[1].s, 'B');
  assert.deepStrictEqual(doc.contents[0].contents[1].properties, { 'font-weight': 'normal', 'font-style': 'italic' });

  assert.equal(doc.contents[1].contents[0].s, 'C');
  assert.deepStrictEqual(doc.contents[1].contents[0].properties, { 'font-weight': 'normal', 'font-style': 'italic' });
  assert.equal(doc.contents[1].contents[1].s, 'D');
  assert.deepStrictEqual(doc.contents[1].contents[1].properties, { 'font-weight': 'normal', 'font-style': 'normal' });
});

test('inline_formatting_bold_italic_interleaved', () => {
  const doc = docFromItems([
    makeItem(20, 0, 0, 0, 'ABC\nDEF'),
    makeItem(30, 20, 21, 0, START_ITALIC),
    makeItem(31, 21, 22, 0, START_BOLD),
    makeItem(32, 24, 25, 0, END_ITALIC),
    makeItem(33, 25, 26, 0, END_BOLD),
  ]);

  assert.equal(doc.contents[0].toString(), 'ABC');
  assert.equal(doc.contents[0].contents[0].s, 'A');
  assert.equal(doc.contents[0].contents[1].s, 'B');
  assert.equal(doc.contents[0].contents[2].s, 'C');
  assert.deepStrictEqual(doc.contents[0].contents[2].properties, { 'font-weight': 'bold', 'font-style': 'italic' });
  assert.equal(doc.contents[1].toString(), 'DEF');
  assert.equal(doc.contents[1].contents[1].s, 'E');
  assert.deepStrictEqual(doc.contents[1].contents[1].properties, { 'font-weight': 'bold', 'font-style': 'normal' });
});
