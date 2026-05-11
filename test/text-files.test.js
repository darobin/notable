import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CrdtId, LwwValue } from '../lib/tagged-block-common.js';
import { readTree, writeBlocks, simpleTextDocument } from '../lib/scene-stream.js';
import * as si from '../lib/scene-items.js';
import { TextDocument } from '../lib/text.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = join(__dirname, 'data');

function loadRm (name) { return readFileSync(join(DATA_PATH, name)); }

function hexLines (buf, n = 32) {
  const lines = [];
  for (let i = 0; i < buf.length; i += n) lines.push(buf.slice(i, i + n).toString('hex'));
  return lines;
}

function extractDoc (filename) {
  const data = loadRm(filename);
  const tree = readTree(data);
  assert.ok(tree.rootText, `No root text in ${filename}`);
  return TextDocument.fromSceneItem(tree.rootText);
}

function showStrFormatting (x) {
  let s = x.s;
  if (x.properties['font-weight'] === 'bold') s = `<b>${s}</b>`;
  if (x.properties['font-style'] === 'italic') s = `<i>${s}</i>`;
  return s;
}

function formattedLines (doc) {
  return doc.contents.map(p => [p.style.value, p.contents.map(showStrFormatting).join('')]);
}

test('normal_ab', () => {
  const lines = formattedLines(extractDoc('Normal_AB.rm'));
  assert.deepStrictEqual(lines, [[si.ParagraphStyle.PLAIN, 'AB']]);
});

test('list', () => {
  const lines = formattedLines(extractDoc('Bold_Heading_Bullet_Normal.rm'));
  assert.deepStrictEqual(lines, [
    [si.ParagraphStyle.BOLD, 'A'],
    [si.ParagraphStyle.HEADING, 'new line'],
    [si.ParagraphStyle.BULLET, 'B is a letter of the alphabet'],
    [si.ParagraphStyle.PLAIN, 'C'],
  ]);
});

test('inline_formats', () => {
  const lines = formattedLines(extractDoc('Normal_A_stroke_2_layers_v3.3.2.rm'));
  assert.deepStrictEqual(lines, [
    [si.ParagraphStyle.PLAIN, 'A'],
    [si.ParagraphStyle.PLAIN, 'v3.2.2'],
    [si.ParagraphStyle.PLAIN, 'Normal <b>bold</b> <i>italic</i>'],
    [si.ParagraphStyle.PLAIN, '<b>Bold</b> <i>italic</i> normal'],
    [si.ParagraphStyle.BOLD, 'Bold line'],
    [si.ParagraphStyle.PLAIN, 'Normal line'],
    [si.ParagraphStyle.HEADING, 'Heading line'],
  ]);
});

test('crdt_concurrent_author_ordering', () => {
  const lines = formattedLines(extractDoc('test-crdt-ordering.rm'));
  assert.deepStrictEqual(lines, [[si.ParagraphStyle.HEADING, 'A12_Z']]);
});

test('simple_text_document', () => {
  const expected = loadRm('Normal_AB.rm');
  const authorUuid = '495ba59f-c943-2b5c-b455-3682f6948906';
  const output = writeBlocks(simpleTextDocument('AB', authorUuid), { version: '3.0' });
  assert.deepStrictEqual(hexLines(output), hexLines(expected));
});
