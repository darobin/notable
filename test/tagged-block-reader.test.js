import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TaggedBlockReader, BlockOverflowError, UnexpectedBlockError } from '../lib/tagged-block-reader.js';
import { CrdtId } from '../lib/tagged-block-common.js';

function stream (hexString) {
  return new TaggedBlockReader(Buffer.from(hexString.replace(/\s/g, ''), 'hex'));
}

// Main block tests
const BLOCK_HEX = '04000000' + '00010205' + 'ff000000' + '00000000';

test('read_block basic', () => {
  const s = stream(BLOCK_HEX);
  const bi = s.beginBlock();
  assert.ok(bi !== null);
  assert.equal(bi.size, 4);
  assert.equal(bi.blockType, 5);
  assert.equal(bi.minVersion, 1);
  assert.equal(bi.currentVersion, 2);
  assert.equal(bi.offset, 8);
  const value = s.data.readUint32();
  assert.equal(value, 0xFF);
  s.endBlock();
});

test('read_block bytes_remaining', () => {
  const s = stream(BLOCK_HEX);
  s.beginBlock();
  assert.equal(s.bytesRemainingInBlock(), 4);
  s.data.readUint32();
  assert.equal(s.bytesRemainingInBlock(), 0);
  s.endBlock();
});

test('read_block error_on_overflow', () => {
  const s = stream(BLOCK_HEX);
  s.beginBlock();
  s.data.readUint32();
  assert.throws(() => { s.data.readUint32(); s.endBlock(); }, BlockOverflowError);
});

test('read_block skips_to_end_of_block_if_not_all_read', () => {
  const s = stream(BLOCK_HEX);
  s.beginBlock();
  assert.equal(s.data.tell(), 8);
  s.endBlock();
  assert.equal(s.data.tell(), 12);
});

test('read_block error_if_already_in_block', () => {
  const s = stream(BLOCK_HEX);
  s.beginBlock();
  assert.throws(() => s.beginBlock(), UnexpectedBlockError);
});

// Subblock tests
const SUB_HEX = '5c' + '04000000' + 'ff000000' + '00000000';

test('read_subblock basic', () => {
  const s = stream(SUB_HEX);
  s.readSubblock(5, (bi) => {
    assert.equal(bi.size, 4);
    const value = s.data.readUint32();
    assert.equal(value, 0xFF);
  });
});

test('has_subblock', () => {
  const s = stream(SUB_HEX);
  assert.equal(s.hasSubblock(5), true);
  assert.equal(s.hasSubblock(5), true);
  assert.equal(s.hasSubblock(4), false);
  assert.equal(s.hasSubblock(5), true);
});

test('read_subblock error_on_wrong_index', () => {
  const s = stream(SUB_HEX);
  assert.throws(() => s.readSubblock(3, () => {}), UnexpectedBlockError);
});

test('read_subblock error_on_wrong_tag', () => {
  const s = stream(SUB_HEX);
  assert.throws(() => s.readInt(5), UnexpectedBlockError);
});

test('read_subblock error_on_wrong_index_does_not_consume_tag', () => {
  const s = stream(SUB_HEX);
  try { s.readSubblock(3, () => {}); } catch {}
  s.readSubblock(5, (bi) => {
    assert.equal(bi.size, 4);
  });
});

test('has_subblock returns False with bad data', () => {
  const s = stream('1d000000');
  assert.equal(s.hasSubblock(1), false);
  assert.equal(s.hasSubblock(6), false);
  assert.equal(s.data.tell(), 0);
});

test('has_subblock returns False at end of file', () => {
  const s = stream('');
  assert.equal(s.hasSubblock(2), false);
});

test('has_subblock checks for end of block', () => {
  const s = stream('03000000 00010103 1f0219 2c000000 00010100'.replace(/\s/g, ''));
  const bi = s.beginBlock();
  s.readId(1);
  assert.equal(s.hasSubblock(2), false);
  s.endBlock();
});

test('read_int', () => {
  const s = stream('34abcd0000');
  assert.equal(s.readInt(3), 0xCDAB);
});

test('read_int_wrong_index', () => {
  const s = stream('34abcd0000');
  assert.throws(() => s.readInt(2), UnexpectedBlockError);
});

test('read_int_optional', () => {
  const s = stream('34abcd0000');
  assert.equal(s.readIntOptional(2, -1), -1);
  assert.equal(s.readIntOptional(3), 0xCDAB);
  assert.equal(s.readIntOptional(4), null);
});

test('read_lww_string', () => {
  const s = stream('1c0d000000' + '1f0101' + '2c05000000' + '0301616263');
  const lww = s.readLwwString(1);
  assert.deepStrictEqual(lww.timestamp, new CrdtId(1, 1));
  assert.equal(lww.value, 'abc');
});

test('read_string_ascii', () => {
  const s = stream('1c05000000' + '0301616263');
  assert.equal(s.readString(1), 'abc');
});

test('read_string_utf', () => {
  const s = stream('1c05000000' + '030161c397');
  assert.equal(s.readString(1), 'a×');
});
