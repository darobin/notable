import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CrdtId, LwwValue, HEADER_V6 } from '../lib/tagged-block-common.js';
import { TaggedBlockWriter } from '../lib/tagged-block-writer.js';
import { TaggedBlockReader, MainBlockInfo } from '../lib/tagged-block-reader.js';
import { CrdtSequence, CrdtSequenceItem } from '../lib/crdt-sequence.js';
import * as si from '../lib/scene-items.js';
import {
  Block, UnreadableBlock, AuthorIdsBlock, MigrationInfoBlock, PageInfoBlock,
  SceneTreeBlock, TreeNodeBlock, SceneGroupItemBlock, SceneGlyphItemBlock,
  SceneLineItemBlock, RootTextBlock, SceneItemBlock,
  readBlocks, writeBlocks,
} from '../lib/scene-stream.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = join(__dirname, 'data');

function hexLines (buf, n = 32) {
  const lines = [];
  for (let i = 0; i < buf.length; i += n) lines.push(buf.slice(i, i + n).toString('hex'));
  return lines;
}

function loadRm (name) { return readFileSync(join(DATA_PATH, name)); }

const TEST_FILES_AND_VERSIONS = [
  ['Normal_AB.rm', '3.0'],
  ['Normal_A_stroke_2_layers.rm', '3.0'],
  ['Normal_A_stroke_2_layers_v3.2.2.rm', '3.2.2'],
  ['Normal_A_stroke_2_layers_v3.3.2.rm', '3.3.2'],
  ['Bold_Heading_Bullet_Normal.rm', '3.0'],
  ['Lines_v2.rm', '3.1'],
  ['Lines_v2_updated.rm', '3.2'],
  ['Wikipedia_highlighted_p1.rm', '3.1'],
  ['Wikipedia_highlighted_p2.rm', '3.1'],
  ['With_SceneInfo_Block.rm', '3.4'],
  ['Color_and_tool_v3.14.4.rm', '3.14'],
  ['More_color_highlight_shader_v3.15.4.2.rm', '3.15'],
];

for (const [testFile, version] of TEST_FILES_AND_VERSIONS) {
  test(`full_roundtrip: ${testFile}`, () => {
    let data = loadRm(testFile);
    if (version === '3.2.2' || version === '3.3.2') {
      data = Buffer.from(data.toString('hex').replace(/010205/g, '020205'), 'hex');
    }
    const output = writeBlocks(readBlocks(data), { version });
    assert.deepStrictEqual(hexLines(data), hexLines(output));
  });
}

for (const [testFile] of TEST_FILES_AND_VERSIONS) {
  test(`files_fully_parsed: ${testFile}`, () => {
    const data = loadRm(testFile);
    const result = [...readBlocks(data)];
    for (const block of result) {
      assert.ok(!(block instanceof UnreadableBlock), `Block was unreadable: ${block.error}`);
      assert.equal(block.extraData.length, 0, `Block has extra data: ${block.extraData.toString('hex')}`);
      if (block instanceof SceneItemBlock) {
        assert.equal(block.extraValueData.length, 0);
      }
    }
  });
}

test('normal_ab', () => {
  const data = loadRm('Normal_AB.rm');
  const result = [...readBlocks(data)];

  const expected0 = new AuthorIdsBlock(new Map([[1, '495ba59f-c943-2b5c-b455-3682f6948906']]));
  assert.equal(result[0].constructor.name, 'AuthorIdsBlock');
  assert.equal(result[0].authorUuids.get(1), expected0.authorUuids.get(1));

  const expected1 = new MigrationInfoBlock(new CrdtId(1, 1), true);
  assert.deepStrictEqual(result[1].migrationId, expected1.migrationId);
  assert.equal(result[1].isDevice, true);

  assert.equal(result[2].constructor.name, 'PageInfoBlock');
  assert.equal(result[2].loadsCount, 1);
  assert.equal(result[2].textCharsCount, 3);
  assert.equal(result[2].textLinesCount, 1);

  assert.equal(result[3].constructor.name, 'SceneTreeBlock');
  assert.deepStrictEqual(result[3].treeId, new CrdtId(0, 11));

  const rtb = result[4];
  assert.equal(rtb.constructor.name, 'RootTextBlock');
  assert.equal(rtb.value.items.values()[0], 'AB');
  assert.equal(rtb.value.posX, -468.0);
  assert.equal(rtb.value.width, 936.0);
});

test('read_glyph_range', () => {
  const data = loadRm('Wikipedia_highlighted_p1.rm');
  const glyphs = [...readBlocks(data)].filter(b => b instanceof SceneGlyphItemBlock);
  assert.equal(glyphs[0].item.value.text, 'The reMarkable uses electronic paper');
});

test('write_blocks header and content', () => {
  const blocks = [new MigrationInfoBlock(new CrdtId(1, 1), true)];
  const buf = writeBlocks(blocks, { version: '3.1' });
  assert.ok(buf.slice(0, 43).equals(HEADER_V6));
  assert.equal(buf.slice(43).toString('hex'), '05000000000101001f01012101');
});

test('blocks_keep_unknown_data_in_main_block', () => {
  const dataHex = '2E000000 0000010D 1C06000000 1F0000 2F0000 2C05000000 1F0000 2101 3C05000000 1F0000 2101 5C08000000 7C050000 50070000 E1FF'.replace(/\s/g, '');
  const buf = Buffer.concat([HEADER_V6, Buffer.from(dataHex, 'hex')]);
  const block = [...readBlocks(buf)][0];
  assert.equal(block.constructor.name, 'SceneInfo');
  assert.equal(block.extraData.toString('hex'), 'e1ff');
});

test('blocks_keep_unknown_data_in_value_subblock', () => {
  const dataHex = '59000000 00020205 1f0219 2f021e 3f0000 4f0000 54 0000 0000 6c4300 0000 03 140f000000 2400000000 3800000000 0000f03f 4400000000 5c1c000000 f8fe82c2f42a30c30300080000 00b86983c2622d30c30000080000 00 6f0001 7f010f 8f0101'.replace(/\s/g, '');
  const buf = Buffer.concat([HEADER_V6, Buffer.from(dataHex, 'hex')]);
  const block = [...readBlocks(buf)][0];
  assert.equal(block.constructor.name, 'SceneLineItemBlock');
  assert.equal(block.extraValueData.toString('hex'), '8f0101');
});

test('error_in_block_contained', () => {
  const dataHex = '06000000 00010103 1f0219 aabbcc 05000000 00010100 1f0219 2101'.replace(/\s/g, '');
  const buf = Buffer.concat([HEADER_V6, Buffer.from(dataHex, 'hex')]);
  const blocks = [...readBlocks(buf)];
  assert.equal(blocks.length, 2);
  assert.ok(blocks[0] instanceof UnreadableBlock);
  assert.ok(blocks[0].error.includes('Bad tag type 0xA'));
  assert.equal(blocks[1].constructor.name, 'MigrationInfoBlock');
  assert.deepStrictEqual(blocks[1].migrationId, new CrdtId(0x02, 0x19));

  const output = writeBlocks(blocks, { version: '3.0' });
  assert.deepStrictEqual(output, buf);
});

// Block roundtrip tests
const ROUNDTRIP_BLOCKS = [
  new AuthorIdsBlock(new Map([[1, '495ba59f-c943-2b5c-b455-3682f6948906']])),
  new MigrationInfoBlock(new CrdtId(1, 1), true),
  new PageInfoBlock(3, 2, 3, 1),
  new SceneTreeBlock(new CrdtId(0, 11), new CrdtId(0, 0), true, new CrdtId(0, 1)),
  new RootTextBlock(
    new CrdtId(0, 0),
    new si.Text(
      new CrdtSequence([new CrdtSequenceItem(new CrdtId(1, 16), new CrdtId(0, 0), new CrdtId(0, 0), 0, 'AB')]),
      new Map([[new CrdtId(0, 0).toKey(), new LwwValue(new CrdtId(1, 15), si.ParagraphStyle.PLAIN)]]),
      -468.0, 234.0, 936.0
    )
  ),
  new TreeNodeBlock(new si.Group({ nodeId: new CrdtId(0, 11), label: new LwwValue(new CrdtId(0, 12), 'Layer 1') })),
  new SceneGroupItemBlock(
    new CrdtId(0, 1),
    new CrdtSequenceItem(new CrdtId(0, 13), new CrdtId(0, 0), new CrdtId(0, 0), 0, new CrdtId(0, 11))
  ),
  new SceneGlyphItemBlock(
    new CrdtId(0, 11),
    new CrdtSequenceItem(
      new CrdtId(1, 17), new CrdtId(1, 16), new CrdtId(0, 0), 0,
      new si.GlyphRange(1536, 23, 'display technology.[13]', si.PenColor.YELLOW, [
        new si.Rectangle(-809.061564750815, 1724.1146737357485, 333.5427440226558, 56.30432956921868),
        new si.Rectangle(-485.51105154941456, 1730.4364894378523, 58.22011730763188, 33.42225280328421),
      ])
    )
  ),
];

for (const block of ROUNDTRIP_BLOCKS) {
  test(`block_roundtrip: ${block.constructor.name}`, () => {
    const writer = new TaggedBlockWriter();
    block.write(writer);
    const buf = writer.getBuffer();
    const reader = new TaggedBlockReader(buf);
    const block2 = Block.read(reader);
    assert.equal(block2.constructor.name, block.constructor.name);
    // Re-write and compare bytes
    const writer2 = new TaggedBlockWriter();
    block2.write(writer2);
    assert.deepStrictEqual(
      hexLines(buf),
      hexLines(writer2.getBuffer()),
      `Roundtrip bytes differ for ${block.constructor.name}`
    );
  });
}
