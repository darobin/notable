import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CrdtId, LwwValue } from '../lib/tagged-block-common.js';
import { CrdtSequence, CrdtSequenceItem } from '../lib/crdt-sequence.js';
import * as si from '../lib/scene-items.js';
import {
  SceneTreeBlock, TreeNodeBlock, SceneGroupItemBlock, SceneLineItemBlock,
  RootTextBlock, buildTree, readTree,
} from '../lib/scene-stream.js';
import { SceneTree } from '../lib/scene-tree.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = join(__dirname, 'data');

function treeStructure (item) {
  if (item instanceof si.Group) {
    return [item.nodeId, item.label.value, [...item.children.values()].map(treeStructure)];
  }
  return item;
}

test('basic_tree_structure', () => {
  const blocks = [
    new SceneTreeBlock(new CrdtId(0, 11), new CrdtId(0, 0), true, new CrdtId(0, 1)),
    new TreeNodeBlock(new si.Group({ nodeId: new CrdtId(0, 1) })),
    new TreeNodeBlock(new si.Group({ nodeId: new CrdtId(0, 11), label: new LwwValue(new CrdtId(0, 12), 'Layer 1') })),
    new SceneGroupItemBlock(
      new CrdtId(0, 1),
      new CrdtSequenceItem(new CrdtId(0, 13), new CrdtId(0, 0), new CrdtId(0, 0), 0, new CrdtId(0, 11))
    ),
  ];

  const tree = new SceneTree();
  buildTree(tree, blocks);

  const [rootId, rootLabel, rootChildren] = treeStructure(tree.root);
  assert.deepStrictEqual(rootId, new CrdtId(0, 1));
  assert.equal(rootLabel, '');
  assert.equal(rootChildren.length, 1);
  assert.deepStrictEqual(rootChildren[0][0], new CrdtId(0, 11));
  assert.equal(rootChildren[0][1], 'Layer 1');
  assert.deepStrictEqual(rootChildren[0][2], []);
});

test('scene_info_paper_size', () => {
  const data = readFileSync(join(DATA_PATH, 'Color_and_tool_v3.14.4.rm'));
  const tree = readTree(data);
  assert.ok(tree.sceneInfo != null);
  assert.deepStrictEqual(tree.sceneInfo.paperSize, [1620, 2160]);
});
