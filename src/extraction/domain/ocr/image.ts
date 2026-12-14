// The page as an image, before OCR (spec OCR): grey pixels, row by row, 0 is black.
// Pure functions: no library, so each step is tested with a few pixels.

export interface Grey {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;
}

/** Below this, a pixel is ink. */
const INK = 128;
const PAPER = 255;

/**
 * Removes speckles: groups of touching ink pixels smaller than `minArea` become paper, and a paper
 * pixel with seven or more ink neighbours (a hole in a stroke) becomes ink. Unlike a median
 * filter, it does not wear strokes down.
 */
export function despeckle({ width, height, pixels }: Grey, minArea: number): Grey {
  const ink = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && (pixels[y * width + x] ?? PAPER) < INK;
  const out = Uint8Array.from(pixels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (ink(x, y)) continue;
      let neighbours = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) if (ink(x + dx, y + dy)) neighbours++;
      }
      if (neighbours >= 7) out[y * width + x] = 0;
    }
  }
  // Groups of ink, eight-connected, found with a stack; a group stops being followed once it is
  // big enough to stay.
  const seen = new Uint8Array(pixels.length);
  const stack: number[] = [];
  const group: number[] = [];
  for (let start = 0; start < out.length; start++) {
    if (seen[start] || (out[start] ?? PAPER) >= INK) continue;
    seen[start] = 1;
    stack.push(start);
    group.length = 0;
    let big = false;
    while (stack.length > 0) {
      const at = stack.pop() ?? 0;
      if (!big) group.push(at);
      if (group.length >= minArea) big = true;
      const x = at % width;
      const y = (at - x) / width;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const next = ny * width + nx;
          if (seen[next] || (out[next] ?? PAPER) >= INK) continue;
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    if (!big) for (const at of group) out[at] = PAPER;
  }
  return { width, height, pixels: out };
}

/**
 * Removes the edges of boxes and tables: horizontal runs of ink at least `minLength` pixels long,
 * the vertical strokes that touch them, and what is left of them up to `margin` pixels away (the
 * grey border of a drawn line). Letters do not touch the edges of their boxes.
 */
export function removeLines(image: Grey, minLength: number, margin = 0): Grey {
  const { width, height, pixels } = image;
  const ink = (x: number, y: number) => (pixels[y * width + x] ?? PAPER) < INK;
  const line = new Uint8Array(pixels.length);
  for (let y = 0; y < height; y++) {
    let start = 0;
    for (let x = 0; x <= width; x++) {
      if (x < width && ink(x, y)) continue;
      if (x - start >= minLength) line.fill(1, y * width + start, y * width + x);
      start = x + 1;
    }
  }
  const touches = (x: number, y: number) => y >= 0 && y < height && line[y * width + x] === 1;
  const edge = Uint8Array.from(line);
  for (let x = 0; x < width; x++) {
    let start = 0;
    for (let y = 0; y <= height; y++) {
      if (y < height && ink(x, y) && !line[y * width + x]) continue;
      if (y > start && (touches(x, start - 1) || touches(x, y))) {
        for (let row = start; row < y; row++) edge[row * width + x] = 1;
      }
      start = y + 1;
    }
  }
  const out = Uint8Array.from(pixels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!edge[y * width + x]) continue;
      for (let row = Math.max(0, y - margin); row <= Math.min(height - 1, y + margin); row++) {
        out.fill(
          PAPER,
          row * width + Math.max(0, x - margin),
          row * width + Math.min(width, x + margin + 1),
        );
      }
    }
  }
  return { width, height, pixels: out };
}

/** The page turned 90° clockwise: what was the left edge is now the top. */
export function turnClockwise({ width, height, pixels }: Grey): Grey {
  const out = new Uint8Array(pixels.length);
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < height; x++)
      out[y * height + x] = pixels[(height - 1 - x) * width + y] ?? PAPER;
  }
  return { width: height, height: width, pixels: out };
}

/** The page turned 90° counterclockwise: what was the right edge is now the top. */
export function turnCounterclockwise({ width, height, pixels }: Grey): Grey {
  const out = new Uint8Array(pixels.length);
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < height; x++)
      out[y * height + x] = pixels[x * width + (width - 1 - y)] ?? PAPER;
  }
  return { width: height, height: width, pixels: out };
}
