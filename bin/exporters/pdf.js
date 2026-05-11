import { execSync } from 'node:child_process';
import { writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rmToSvg } from './svg.js';

export function rmToPdf (data) {
  const svg = rmToSvg(data);
  const svgTmp = join(tmpdir(), `notable-${Date.now()}.svg`);
  const pdfTmp = join(tmpdir(), `notable-${Date.now()}.pdf`);
  try {
    writeFileSync(svgTmp, svg, 'utf8');
    const inkscape = findInkscape();
    if (!inkscape) throw new Error('Inkscape not found. Install Inkscape to use PDF export.');
    execSync(`"${inkscape}" "${svgTmp}" --export-filename="${pdfTmp}"`, { stdio: 'pipe' });
    return readFileSync(pdfTmp);
  } finally {
    try { unlinkSync(svgTmp); } catch {}
    try { unlinkSync(pdfTmp); } catch {}
  }
}

function findInkscape () {
  for (const path of ['inkscape', '/Applications/Inkscape.app/Contents/MacOS/inkscape']) {
    try { execSync(`"${path}" --version`, { stdio: 'pipe' }); return path; } catch {}
  }
  return null;
}
