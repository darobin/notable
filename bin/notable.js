#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { Command } from 'commander';
import { readBlocks, writeBlocks, simpleTextDocument } from '../lib/scene-stream.js';
import { rmToMarkdown } from './exporters/markdown.js';
import { rmToSvg } from './exporters/svg.js';
import { rmToPdf } from './exporters/pdf.js';

const program = new Command();

program
  .name('notable')
  .description('Convert to/from reMarkable v6 .rm files.\n\nAvailable FORMATs: rm, markdown, svg, pdf, blocks, blocks-data')
  .version('0.1.0')
  .option('-v, --verbose', 'Increase verbosity (repeat for more)', (_, prev) => prev + 1, 0)
  .option('-f, --from <FORMAT>', 'Format to convert from (default: guess from filename)')
  .option('-t, --to <FORMAT>', 'Format to convert to (default: guess from filename)')
  .option('-o, --output <FILE>', 'Output filename (default: write to stdout)')
  .argument('[input...]', 'Input files')
  .action((inputs, opts) => {
    let fromFmt = opts.from;
    let toFmt = opts.to;
    const outputFile = opts.output;

    if (!fromFmt) {
      if (!inputs.length) { console.error('Must specify input filename or --from'); process.exit(1); }
      fromFmt = guessFormat(inputs[0]);
    }
    if (!toFmt) {
      if (!outputFile) { console.error('Must specify --output or --to'); process.exit(1); }
      toFmt = guessFormat(outputFile);
    }

    if (fromFmt === 'rm') {
      const isBinary = ['pdf', 'rm'].includes(toFmt);
      let output = '';
      let outputBuf = null;

      for (const fn of inputs) {
        const data = readFileSync(fn);
        if (toFmt === 'blocks' || toFmt === 'blocks-data') {
          output += pprintBlocks(data, toFmt !== 'blocks-data') + '\n';
        } else if (toFmt === 'markdown') {
          output += rmToMarkdown(data);
        } else if (toFmt === 'svg') {
          output += rmToSvg(data);
        } else if (toFmt === 'pdf') {
          outputBuf = rmToPdf(data);
        } else if (toFmt === 'rm') {
          outputBuf = data; // passthrough
        } else {
          console.error(`Unknown format ${toFmt}`); process.exit(1);
        }
      }

      const result = isBinary ? (outputBuf ?? Buffer.alloc(0)) : output;
      if (outputFile) {
        if (isBinary) writeFileSync(outputFile, result);
        else writeFileSync(outputFile, result, 'utf8');
      } else {
        if (isBinary) process.stdout.write(result);
        else process.stdout.write(result);
      }

    } else if (fromFmt === 'markdown') {
      const text = inputs.map(fn => readFileSync(fn, 'utf8')).join('');
      const buf = writeBlocks(simpleTextDocument(text));
      if (outputFile) writeFileSync(outputFile, buf);
      else process.stdout.write(buf);
    } else {
      console.error(`Source format ${fromFmt} not implemented`); process.exit(1);
    }
  });

program.parse();

function guessFormat (p) {
  const ext = extname(p).toLowerCase();
  if (ext === '.rm') return 'rm';
  if (ext === '.svg') return 'svg';
  if (ext === '.pdf') return 'pdf';
  if (ext === '.md' || ext === '.markdown') return 'markdown';
  return 'blocks';
}

function pprintBlocks (data, withData = true) {
  const blocks = [...readBlocks(data)];
  return blocks.map(b => {
    if (withData) return JSON.stringify(blockToObj(b), jsonReplacer, 2);
    const obj = blockToObj(b);
    return JSON.stringify({ type: obj.type }, null, 2);
  }).join('\n');
}

function blockToObj (b) {
  return { type: b.constructor.name, ...Object.fromEntries(
    Object.entries(b).filter(([k]) => !k.startsWith('_'))
  )};
}

function jsonReplacer (key, value) {
  if (typeof value === 'bigint') return value.toString();
  if (Buffer.isBuffer(value)) return value.toString('hex');
  if (value instanceof Map) return Object.fromEntries(value);
  return value;
}
