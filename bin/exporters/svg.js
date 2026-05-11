import { CrdtId } from '../../lib/tagged-block-common.js';
import { readTree } from '../../lib/scene-stream.js';
import * as si from '../../lib/scene-items.js';
import { TextDocument } from '../../lib/text.js';
import { StrokePen, lookupPenColor } from './writing-tools.js';

const SCREEN_WIDTH = 1404;
const SCREEN_HEIGHT = 1872;
const SCREEN_DPI = 226;
const SCALE = 72.0 / SCREEN_DPI;
const PAGE_WIDTH_PT = SCREEN_WIDTH * SCALE;
const PAGE_HEIGHT_PT = SCREEN_HEIGHT * SCALE;

const xx = v => v * SCALE;
const yy = v => v * SCALE;
const scale = v => v * SCALE;

const TEXT_TOP_Y = -88;
const LINE_HEIGHTS = new Map([
  [si.ParagraphStyle.PLAIN, 70],
  [si.ParagraphStyle.BULLET, 35],
  [si.ParagraphStyle.BULLET2, 35],
  [si.ParagraphStyle.BOLD, 70],
  [si.ParagraphStyle.HEADING, 150],
  [si.ParagraphStyle.CHECKBOX, 35],
  [si.ParagraphStyle.CHECKBOX_CHECKED, 35],
]);

export function rmToSvg (data) {
  const tree = readTree(data);
  return treeToSvg(tree);
}

export function treeToSvg (tree) {
  const parts = [];
  const anchorPos = buildAnchorPos(tree.rootText);
  const [xMin, xMax, yMin, yMax] = getBoundingBox(tree.root, anchorPos);
  const widthPt = xx(xMax - xMin + 1);
  const heightPt = yy(yMax - yMin + 1);

  parts.push(
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" height="${heightPt}" width="${widthPt}" ` +
    `viewBox="${xx(xMin)} ${yy(yMin)} ${widthPt} ${heightPt}">\n`
  );

  parts.push(`\t<g id="p1" style="display:inline">\n`);

  if (tree.rootText != null) parts.push(drawText(tree.rootText));
  parts.push(drawGroup(tree.root, anchorPos));

  parts.push('\t</g>\n</svg>\n');
  return parts.join('');
}

function buildAnchorPos (text) {
  const anchorPos = new Map();
  if (text != null) {
    const doc = TextDocument.fromSceneItem(text);
    let ypos = text.posY + TEXT_TOP_Y;
    const topOfText = ypos;
    for (const p of doc.contents) {
      anchorPos.set(p.startId.toKey(), ypos);
      for (const subp of p.contents) {
        for (const k of subp.i) anchorPos.set(k.toKey(), ypos);
      }
      ypos += LINE_HEIGHTS.get(p.style.value) ?? 70;
    }
    anchorPos.set(new CrdtId(0, 281474976710654).toKey(), topOfText);
    anchorPos.set(new CrdtId(0, 281474976710655).toKey(), ypos);
  } else {
    anchorPos.set(new CrdtId(0, 281474976710654).toKey(), 0);
    anchorPos.set(new CrdtId(0, 281474976710655).toKey(), SCREEN_HEIGHT);
  }
  return anchorPos;
}

function getAnchor (item, anchorPos) {
  if (item.anchorId != null) {
    const anchorX = item.anchorOriginX.value;
    const anchorY = anchorPos.get(item.anchorId.value.toKey()) ?? 0;
    return [anchorX, anchorY];
  }
  return [0, 0];
}

function getBoundingBox (item, anchorPos, defaultBox = null) {
  const def = defaultBox ?? [-SCREEN_WIDTH / 2, SCREEN_WIDTH / 2, 0, SCREEN_HEIGHT];
  let [xMin, xMax, yMin, yMax] = def;

  for (const child of item.children.values()) {
    if (child instanceof si.Group) {
      const [ax, ay] = getAnchor(child, anchorPos);
      const [x1, x2, y1, y2] = getBoundingBox(child, anchorPos, [0, 0, 0, 0]);
      xMin = Math.min(xMin, x1 + ax); xMax = Math.max(xMax, x2 + ax);
      yMin = Math.min(yMin, y1 + ay); yMax = Math.max(yMax, y2 + ay);
    } else if (child instanceof si.Line) {
      for (const p of child.points) {
        xMin = Math.min(xMin, p.x); xMax = Math.max(xMax, p.x);
        yMin = Math.min(yMin, p.y); yMax = Math.max(yMax, p.y);
      }
    }
  }
  return [xMin, xMax, yMin, yMax];
}

function drawGroup (item, anchorPos) {
  const [ax, ay] = getAnchor(item, anchorPos);
  const parts = [`\t\t<g id="${item.nodeId}" transform="translate(${xx(ax)}, ${yy(ay)})">\n`];
  for (const child of item.children.values()) {
    if (child instanceof si.Group) parts.push(drawGroup(child, anchorPos));
    else if (child instanceof si.Line) parts.push(drawStroke(child));
  }
  parts.push(`\t\t</g>\n`);
  return parts.join('');
}

function drawStroke (item) {
  const penColor = lookupPenColor(item.color, item.colorRgba);
  const pen = StrokePen.create(item.tool, penColor, item.thicknessScale);

  const parts = [];
  let lastXpos = -1, lastYpos = -1, lastSegmentWidth = 0, segmentWidth = 0;

  for (let pointId = 0; pointId < item.points.length; pointId++) {
    const point = item.points[pointId];
    if (pointId % pen.segmentLength === 0) {
      if (lastXpos !== -1) parts.push('"/>\n');
      const segColor = pen.getSegmentColor(point.speed, point.direction, point.width, point.pressure, lastSegmentWidth);
      segmentWidth = pen.getSegmentWidth(point.speed, point.direction, point.width, point.pressure, lastSegmentWidth);
      const segOpacity = pen.getSegmentOpacity(point.speed, point.direction, point.width, point.pressure, lastSegmentWidth);
      parts.push(`\t\t\t<polyline `);
      parts.push(`style="fill:none; stroke:${segColor}; stroke-width:${scale(segmentWidth).toFixed(3)}; opacity:${segOpacity}" `);
      parts.push(`stroke-linecap="${pen.strokeLinecap}" `);
      parts.push('points="');
      if (lastXpos !== -1) parts.push(`${xx(lastXpos).toFixed(3)},${yy(lastYpos).toFixed(3)} `);
    }
    lastXpos = point.x; lastYpos = point.y; lastSegmentWidth = segmentWidth;
    parts.push(`${xx(point.x).toFixed(3)},${yy(point.y).toFixed(3)} `);
  }
  parts.push('" />\n');
  return parts.join('');
}

function drawText (text) {
  const parts = [
    '\t\t<g class="root-text" style="display:inline">',
    `\n\t\t\t<style>\n` +
    `\t\t\t\ttext.heading { font: 14pt serif; }\n` +
    `\t\t\t\ttext.bold { font: 8pt sans-serif bold; }\n` +
    `\t\t\t\ttext, text.plain { font: 7pt sans-serif; }\n` +
    `\t\t\t</style>\n`,
  ];

  let yOffset = TEXT_TOP_Y;
  const doc = TextDocument.fromSceneItem(text);
  for (const p of doc.contents) {
    yOffset += LINE_HEIGHTS.get(p.style.value) ?? 70;
    const xpos = text.posX;
    const ypos = text.posY + yOffset;
    const cls = si.ParagraphStyleByValue[p.style.value]?.toLowerCase() ?? 'plain';
    const content = p.toString().trim();
    if (content) {
      parts.push(`\t\t\t<text x="${xx(xpos)}" y="${yy(ypos)}" class="${cls}">${escapeXml(content)}</text>\n`);
    }
  }
  parts.push('\t\t</g>\n');
  return parts.join('');
}

function escapeXml (str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
