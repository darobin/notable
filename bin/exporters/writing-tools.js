import { Pen, PenColor } from '../../lib/scene-items.js';

export const RM_PALETTE = new Map([
  [PenColor.BLACK, [0, 0, 0]],
  [PenColor.GRAY, [144, 144, 144]],
  [PenColor.WHITE, [255, 255, 255]],
  [PenColor.YELLOW, [251, 247, 25]],
  [PenColor.GREEN, [0, 255, 0]],
  [PenColor.PINK, [255, 192, 203]],
  [PenColor.BLUE, [78, 105, 201]],
  [PenColor.RED, [179, 62, 57]],
  [PenColor.GRAY_OVERLAP, [125, 125, 125]],
  [PenColor.GREEN_2, [161, 216, 125]],
  [PenColor.CYAN, [139, 208, 229]],
  [PenColor.MAGENTA, [183, 130, 205]],
  [PenColor.YELLOW_2, [247, 232, 81]],
]);

export function clamp (value) { return Math.min(Math.max(value, 0), 1); }

export function lookupPenColor (penColorValue, explicitColorRgba) {
  if (explicitColorRgba != null) return explicitColorRgba;
  const color = RM_PALETTE.get(penColorValue) ?? RM_PALETTE.get(PenColor.BLACK);
  return color.length === 3 ? [...color, 255] : color;
}

export class StrokePen {
  constructor (name, baseWidth, baseColor) {
    this.name = name;
    this.baseWidth = baseWidth;
    this.baseColor = baseColor;
    this.segmentLength = 1000;
    this.baseOpacity = 1;
    this.strokeLinecap = 'round';
    this.strokeOpacity = 1;
  }

  static directionToTilt (direction) { return direction * (Math.PI * 2) / 255; }

  getSegmentWidth (speed, direction, width, pressure, lastWidth) { return this.baseWidth; }

  getSegmentColor (speed, direction, width, pressure, lastWidth) {
    return `rgba(${this.baseColor.join(',')})`;
  }

  getSegmentOpacity (speed, direction, width, pressure, lastWidth) { return this.baseOpacity; }

  static create (penNr, colorId, width) {
    if (penNr === Pen.PAINTBRUSH_1 || penNr === Pen.PAINTBRUSH_2) return new Brush(width, colorId);
    if (penNr === Pen.CALIGRAPHY) return new Calligraphy(width, colorId);
    if (penNr === Pen.MARKER_1 || penNr === Pen.MARKER_2) return new Marker(width, colorId);
    if (penNr === Pen.BALLPOINT_1 || penNr === Pen.BALLPOINT_2) return new Ballpoint(width, colorId);
    if (penNr === Pen.FINELINER_1 || penNr === Pen.FINELINER_2) return new Fineliner(width, colorId);
    if (penNr === Pen.PENCIL_1 || penNr === Pen.PENCIL_2) return new Pencil(width, colorId);
    if (penNr === Pen.MECHANICAL_PENCIL_1 || penNr === Pen.MECHANICAL_PENCIL_2) return new MechanicalPencil(width, colorId);
    if (penNr === Pen.HIGHLIGHTER_1 || penNr === Pen.HIGHLIGHTER_2) return new Highlighter(15, colorId);
    if (penNr === Pen.SHADER) return new Shader(12, colorId);
    if (penNr === Pen.ERASER_AREA) return new EraseArea(width, colorId);
    if (penNr === Pen.ERASER) return new Eraser(width, 2);
    throw new Error(`Unknown pen_nr: ${penNr}`);
  }
}

class Fineliner extends StrokePen {
  constructor (baseWidth, baseColor) { super('Fineliner', baseWidth * 1.8, baseColor); }
}

class Ballpoint extends StrokePen {
  constructor (baseWidth, baseColor) {
    super('Ballpoint', baseWidth, baseColor);
    this.segmentLength = 5;
  }
  getSegmentWidth (speed, direction, width, pressure, lastWidth) {
    return (0.5 + pressure / 255) + (width / 4) - 0.5 * ((speed / 4) / 50);
  }
  getSegmentColor (speed, direction, width, pressure, lastWidth) {
    const intensity = clamp((0.1 * -((speed / 4) / 35)) + (1.2 * pressure / 255) + 0.5);
    const c = Math.min(Math.floor(Math.abs(intensity - 1) * 255), 60);
    return `rgb(${c},${c},${c})`;
  }
}

class Marker extends StrokePen {
  constructor (baseWidth, baseColor) {
    super('Marker', baseWidth, baseColor);
    this.segmentLength = 3;
  }
  getSegmentWidth (speed, direction, width, pressure, lastWidth) {
    return 0.9 * ((width / 4) - 0.4 * StrokePen.directionToTilt(direction)) + (0.1 * lastWidth);
  }
}

class Pencil extends StrokePen {
  constructor (baseWidth, baseColor) {
    super('Pencil', baseWidth, baseColor);
    this.segmentLength = 2;
  }
  getSegmentWidth (speed, direction, width, pressure, lastWidth) {
    let sw = 0.7 * ((((0.8 * this.baseWidth) + (0.5 * pressure / 255)) * (width / 4))
      - (0.25 * StrokePen.directionToTilt(direction) ** 1.8) - (0.6 * (speed / 4) / 50));
    return Math.min(sw, this.baseWidth * 10);
  }
  getSegmentOpacity (speed, direction, width, pressure, lastWidth) {
    return clamp((0.1 * -((speed / 4) / 35)) + (1 * pressure / 255)) - 0.1;
  }
}

class MechanicalPencil extends StrokePen {
  constructor (baseWidth, baseColor) {
    super('Mechanical Pencil', baseWidth ** 2, baseColor);
    this.baseOpacity = 0.7;
  }
}

class Brush extends StrokePen {
  constructor (baseWidth, baseColor) {
    super('Brush', baseWidth, baseColor);
    this.segmentLength = 2;
  }
  getSegmentWidth (speed, direction, width, pressure, lastWidth) {
    return 0.7 * (((1 + (1.4 * pressure / 255)) * (width / 4))
      - (0.5 * StrokePen.directionToTilt(direction)) - ((speed / 4) / 50));
  }
  getSegmentColor (speed, direction, width, pressure, lastWidth) {
    const intensity = clamp(((pressure / 255) ** 1.5 - 0.2 * ((speed / 4) / 50)) * 1.5);
    const rev = Math.abs(intensity - 1);
    const [r0, g0, b0, a0] = this.baseColor;
    return `rgba(${Math.floor(rev * (255 - r0))},${Math.floor(rev * (255 - g0))},${Math.floor(rev * (255 - b0))},${a0})`;
  }
}

class Highlighter extends StrokePen {
  constructor (baseWidth, baseColor) {
    super('Highlighter', baseWidth, baseColor);
    this.strokeLinecap = 'square';
    this.baseOpacity = 0.3;
    this.strokeOpacity = 0.2;
  }
}

class Shader extends StrokePen {
  constructor (baseWidth, baseColor) {
    super('Shader', baseWidth, baseColor);
    this.strokeLinecap = 'round';
    this.baseOpacity = 0.1;
  }
}

class Eraser extends StrokePen {
  constructor (baseWidth, baseColor) {
    super('Eraser', baseWidth * 2, baseColor);
    this.strokeLinecap = 'square';
  }
}

class EraseArea extends StrokePen {
  constructor (baseWidth, baseColor) {
    super('Erase Area', baseWidth, baseColor);
    this.strokeLinecap = 'square';
    this.baseOpacity = 0;
  }
}

class Calligraphy extends StrokePen {
  constructor (baseWidth, baseColor) {
    super('Calligraphy', baseWidth, baseColor);
    this.segmentLength = 2;
  }
  getSegmentWidth (speed, direction, width, pressure, lastWidth) {
    return 0.9 * (((1 + pressure / 255) * (width / 4))
      - 0.3 * StrokePen.directionToTilt(direction)) + (0.1 * lastWidth);
  }
}
