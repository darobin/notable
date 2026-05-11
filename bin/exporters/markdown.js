import { readTree } from '../../lib/scene-stream.js';
import * as si from '../../lib/scene-items.js';
import { TextDocument } from '../../lib/text.js';

export function rmToMarkdown (data) {
  const tree = readTree(data);
  const parts = [];

  const anchorIds = new Set(collectAnchorIds(tree.root));

  if (tree.rootText) {
    parts.push(rootTextToMarkdown(tree.rootText, anchorIds));
  }

  const highlightLines = ['\n\n# Highlights'];
  let lastPos = 0;
  const JOIN_TOLERANCE = 2;
  for (const item of tree.walk()) {
    if (item instanceof si.GlyphRange) {
      if (item.start > lastPos + JOIN_TOLERANCE) highlightLines.push('');
      highlightLines.push(`> ${item.text}`);
      lastPos = item.start + item.text.length;
    }
  }
  highlightLines.push('');
  parts.push(highlightLines.join('\n'));

  return parts.join('');
}

function rootTextToMarkdown (rootText, anchorIds) {
  const doc = TextDocument.fromSceneItem(rootText);
  const lines = [];
  for (const p of doc.contents) {
    const charIds = p.contents.flatMap(s => s.i);
    const annotated = annotateAnchorIds(anchorIds, p.toString(), charIds);
    const style = p.style.value;
    if (style === si.ParagraphStyle.BULLET) lines.push(`- ${annotated}`);
    else if (style === si.ParagraphStyle.BULLET2) lines.push(`  + ${annotated}`);
    else if (style === si.ParagraphStyle.BOLD) lines.push(`> ${annotated}`);
    else if (style === si.ParagraphStyle.HEADING) lines.push(`# ${annotated}`);
    else if (style === si.ParagraphStyle.PLAIN) lines.push(annotated);
    else lines.push(`[unknown format ${style}] ${annotated}`);
  }
  return lines.join('\n');
}

function annotateAnchorIds (anchorIds, line, ids) {
  let result = '';
  for (let i = 0; i < line.length; i++) {
    const charId = ids[i];
    if (charId && anchorIds.has(charId.toKey())) result += `<<${charId.part1},${charId.part2}>>`;
    result += line[i];
  }
  return result;
}

function* collectAnchorIds (item) {
  if (item && item.anchorId != null) yield item.anchorId.value.toKey();
  if (item && item.children) {
    for (const child of item.children.values()) yield* collectAnchorIds(child);
  }
}
