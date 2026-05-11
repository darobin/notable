import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TaggedBlockWriter } from '../lib/tagged-block-writer.js';
import { TaggedBlockReader, UnexpectedBlockError } from '../lib/tagged-block-reader.js';
import { CrdtId, LwwValue } from '../lib/tagged-block-common.js';

test('write_id_zero', () => {
  const w = new TaggedBlockWriter();
  w.writeId(3, new CrdtId(0, 0));
  assert.equal(w.getBuffer().toString('hex'), '3f0000');
});

test('write_int', () => {
  const w = new TaggedBlockWriter();
  w.writeInt(3, 0xCDAB);
  assert.equal(w.getBuffer().toString('hex'), '34abcd0000');
});

test('write_block', () => {
  const w = new TaggedBlockWriter();
  w.writeBlock(5, 1, 2, () => { w.writeInt(3, 0x1234); });
  assert.equal(w.getBuffer().toString('hex'), '05000000000102053434120000');
});

test('write_block_error_if_nested', () => {
  const w = new TaggedBlockWriter();
  assert.throws(() => {
    w.writeBlock(5, 1, 2, () => {
      w.writeBlock(4, 1, 1, () => { w.writeInt(3, 0x1234); });
    });
  }, UnexpectedBlockError);
});

test('write_block_error_recovery', () => {
  const w = new TaggedBlockWriter();
  try {
    w.writeBlock(5, 1, 2, () => { w.writeInt(3, 0x1234); throw new Error('test'); });
  } catch {}
  w.writeBool(7, true);
  assert.equal(w.getBuffer().toString('hex'), '7101');
});

test('write_subblock', () => {
  const w = new TaggedBlockWriter();
  w.writeSubblock(2, () => { w.writeInt(3, 0x1234); });
  assert.equal(w.getBuffer().toString('hex'), '2c050000003434120000');
});

test('write_subblock_nested', () => {
  const w = new TaggedBlockWriter();
  w.writeSubblock(1, () => { w.writeSubblock(2, () => { w.writeInt(3, 0x1234); }); });
  assert.equal(w.getBuffer().toString('hex'), '1c0a0000002c050000003434120000');
});

test('write_subblock_error_recovery', () => {
  const w = new TaggedBlockWriter();
  try {
    w.writeSubblock(2, () => { w.writeInt(3, 0x1234); throw new Error('test'); });
  } catch {}
  w.writeBool(7, true);
  assert.equal(w.getBuffer().toString('hex'), '7101');
});

const ROUNDTRIP_CASES = [
  ['id', new CrdtId(1, 5)],
  ['id', new CrdtId(0, 0)],
  ['bool', true],
  ['bool', false],
  ['byte', 7],
  ['int', 45],
  ['float', 8.0],
  ['double', 5.4],
  ['lwwBool', new LwwValue(new CrdtId(1, 4), true)],
  ['lwwByte', new LwwValue(new CrdtId(1, 4), 7)],
  ['lwwFloat', new LwwValue(new CrdtId(1, 4), 8.0)],
  ['lwwId', new LwwValue(new CrdtId(1, 4), new CrdtId(1, 5))],
  ['lwwString', new LwwValue(new CrdtId(1, 4), 'hello')],
  ['string', 'abc'],
  ['string', 'a×'],
];

for (const index of [0, 3, 20]) {
  for (const [dataType, value] of ROUNDTRIP_CASES) {
    test(`values_roundtrip index=${index} type=${dataType} value=${JSON.stringify(value)}`, () => {
      const writer = new TaggedBlockWriter();
      const writeMethod = `write${dataType[0].toUpperCase()}${dataType.slice(1)}`;
      writer[writeMethod](index, value);
      const buf = writer.getBuffer();
      const reader = new TaggedBlockReader(buf);
      const readMethod = `read${dataType[0].toUpperCase()}${dataType.slice(1)}`;
      const result = reader[readMethod](index);
      assert.deepStrictEqual(result, value);
    });
  }
}
