/**
 * Générateur QR Code Model 2 pur TypeScript (zéro dépendance npm, zéro CDN).
 * Mode Byte, versions 1 à 4, correction d'erreur M (jusqu'à 62 octets UTF-8),
 * masque optimal ISO/IEC 18004 et quiet zone de 4 modules.
 */

export interface QrMatrix {
  readonly version: 1 | 2 | 3 | 4;
  readonly size: number;
  readonly modules: readonly (readonly boolean[])[];
}

interface VersionSpec {
  readonly version: 1 | 2 | 3 | 4;
  readonly size: number;
  readonly dataBytes: number;
  readonly ecBytesPerBlock: number;
  readonly blockSizes: readonly number[];
  readonly alignmentCoords: readonly number[];
}

const VERSION_SPECS: readonly VersionSpec[] = [
  { version: 1, size: 21, dataBytes: 16, ecBytesPerBlock: 10, blockSizes: [16], alignmentCoords: [] },
  { version: 2, size: 25, dataBytes: 28, ecBytesPerBlock: 16, blockSizes: [28], alignmentCoords: [6, 18] },
  { version: 3, size: 29, dataBytes: 44, ecBytesPerBlock: 26, blockSizes: [44], alignmentCoords: [6, 22] },
  { version: 4, size: 33, dataBytes: 64, ecBytesPerBlock: 18, blockSizes: [32, 32], alignmentCoords: [6, 26] },
];

// Tables GF(256) avec polynôme primitif 0x11D.
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255] ?? 0;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[(GF_LOG[a] ?? 0) + (GF_LOG[b] ?? 0)] ?? 0;
}

function buildGeneratorPoly(ecLength: number): number[] {
  let poly = [1];
  for (let i = 0; i < ecLength; i += 1) {
    const factor = [1, GF_EXP[i] ?? 1];
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      const p = poly[j] ?? 0;
      next[j] = (next[j] ?? 0) ^ gfMul(p, factor[0] ?? 1);
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(p, factor[1] ?? 1);
    }
    poly = next;
  }
  return poly;
}

function computeEcBytes(data: readonly number[], ecLength: number): number[] {
  const gen = buildGeneratorPoly(ecLength);
  const buffer = new Array<number>(data.length + ecLength).fill(0);
  for (let i = 0; i < data.length; i += 1) {
    buffer[i] = data[i] ?? 0;
  }
  for (let i = 0; i < data.length; i += 1) {
    const coef = buffer[i] ?? 0;
    if (coef === 0) continue;
    for (let j = 0; j < gen.length; j += 1) {
      buffer[i + j] = (buffer[i + j] ?? 0) ^ gfMul(gen[j] ?? 0, coef);
    }
  }
  return buffer.slice(data.length);
}

function encodeUtf8Bytes(text: string): number[] {
  const encoder = new TextEncoder();
  return Array.from(encoder.encode(text));
}

function pickVersion(byteLength: number): VersionSpec {
  // Mode (4 bits) + longueur (8 bits) = 12 bits -> 2 octets d'en-tête.
  const required = byteLength + 2;
  for (const spec of VERSION_SPECS) {
    if (required <= spec.dataBytes) {
      return spec;
    }
  }
  throw new Error(`Contenu QR trop long (${byteLength} octets, max 62).`);
}

function buildDataCodewords(bytes: readonly number[], spec: VersionSpec): number[] {
  const bits: number[] = [];
  const pushBits = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) {
      bits.push((value >>> i) & 1);
    }
  };

  // Mode Byte = 0100
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) {
    pushBits(b, 8);
  }

  const totalBits = spec.dataBytes * 8;
  const terminator = Math.min(4, totalBits - bits.length);
  pushBits(0, terminator);

  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) {
      byte = (byte << 1) | (bits[i + j] ?? 0);
    }
    codewords.push(byte);
  }

  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (codewords.length < spec.dataBytes) {
    codewords.push(pads[padIdx % 2] ?? 0xec);
    padIdx += 1;
  }

  return codewords;
}

function buildFinalCodewords(dataCodewords: readonly number[], spec: VersionSpec): number[] {
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;

  for (const blockSize of spec.blockSizes) {
    const block = dataCodewords.slice(offset, offset + blockSize);
    offset += blockSize;
    dataBlocks.push(block);
    ecBlocks.push(computeEcBytes(block, spec.ecBytesPerBlock));
  }

  const result: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) {
        result.push(block[i] ?? 0);
      }
    }
  }
  for (let i = 0; i < spec.ecBytesPerBlock; i += 1) {
    for (const block of ecBlocks) {
      if (i < block.length) {
        result.push(block[i] ?? 0);
      }
    }
  }
  return result;
}

function createGrid(size: number): { modules: boolean[][]; reserved: boolean[][] } {
  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const reserved = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  return { modules, reserved };
}

function setModule(
  grid: { modules: boolean[][]; reserved: boolean[][] },
  row: number,
  col: number,
  dark: boolean,
  reserve = true,
): void {
  const size = grid.modules.length;
  if (row < 0 || row >= size || col < 0 || col >= size) return;
  const modRow = grid.modules[row];
  const resRow = grid.reserved[row];
  if (!modRow || !resRow) return;
  modRow[col] = dark;
  if (reserve) {
    resRow[col] = true;
  }
}

function placeFinderPattern(
  grid: { modules: boolean[][]; reserved: boolean[][] },
  topRow: number,
  leftCol: number,
): void {
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = topRow + dr;
      const c = leftCol + dc;
      if (r < 0 || c < 0 || r >= grid.modules.length || c >= grid.modules.length) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const isDark =
        inOuter &&
        (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
      setModule(grid, r, c, isDark, true);
    }
  }
}

function placeAlignmentPattern(
  grid: { modules: boolean[][]; reserved: boolean[][] },
  centerRow: number,
  centerCol: number,
): void {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const isDark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      setModule(grid, centerRow + dr, centerCol + dc, isDark, true);
    }
  }
}

function placeFunctionPatterns(
  grid: { modules: boolean[][]; reserved: boolean[][] },
  spec: VersionSpec,
): void {
  const size = spec.size;
  placeFinderPattern(grid, 0, 0);
  placeFinderPattern(grid, 0, size - 7);
  placeFinderPattern(grid, size - 7, 0);

  // Motifs d'alignement (versions >= 2), en évitant les 3 finders.
  for (const r of spec.alignmentCoords) {
    for (const c of spec.alignmentCoords) {
      const overlapsTopLeft = r <= 8 && c <= 8;
      const overlapsTopRight = r <= 8 && c >= size - 9;
      const overlapsBottomLeft = r >= size - 9 && c <= 8;
      if (overlapsTopLeft || overlapsTopRight || overlapsBottomLeft) continue;
      placeAlignmentPattern(grid, r, c);
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    setModule(grid, 6, i, dark, true);
    setModule(grid, i, 6, dark, true);
  }

  // Dark module fixe
  setModule(grid, size - 8, 8, true, true);

  // Réserver les emplacements des bits de format
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      const resRow8 = grid.reserved[8];
      if (resRow8) resRow8[i] = true;
      const resRowI = grid.reserved[i];
      if (resRowI) resRowI[8] = true;
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    const resRow8 = grid.reserved[8];
    if (resRow8) resRow8[i] = true;
    if (i >= size - 7) {
      const resRowI = grid.reserved[i];
      if (resRowI) resRowI[8] = true;
    }
  }
}

function placeDataBits(
  grid: { modules: boolean[][]; reserved: boolean[][] },
  codewords: readonly number[],
): void {
  const size = grid.modules.length;
  const totalBits = codewords.length * 8;
  let bitIndex = 0;
  let goingUp = true;

  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) {
      col -= 1;
    }
    for (let step = 0; step < size; step += 1) {
      const row = goingUp ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (grid.reserved[row]?.[c]) continue;
        let dark = false;
        if (bitIndex < totalBits) {
          const byte = codewords[Math.floor(bitIndex / 8)] ?? 0;
          dark = ((byte >>> (7 - (bitIndex % 8))) & 1) === 1;
          bitIndex += 1;
        }
        setModule(grid, row, c, dark, false);
      }
    }
    goingUp = !goingUp;
  }
}

function matchesMask(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function computeFormatBits(mask: number): number {
  // EC Level M = 0b00
  const data = (0b00 << 3) | (mask & 0b111);
  let bits = data << 10;
  const generator = 0b10100110111;
  for (let i = 14; i >= 10; i -= 1) {
    if ((bits >>> i) & 1) {
      bits ^= generator << (i - 10);
    }
  }
  return ((data << 10) | bits) ^ 0b101010000010010;
}

function applyFormatBits(modules: boolean[][], mask: number): void {
  const size = modules.length;
  const format = computeFormatBits(mask);
  const bit = (i: number) => ((format >>> i) & 1) === 1;

  // Top-left copy (horizontal + vertical)
  const set = (r: number, c: number, val: boolean) => {
    const row = modules[r];
    if (row) row[c] = val;
  };

  for (let i = 0; i <= 5; i += 1) {
    set(8, i, bit(14 - i));
  }
  set(8, 7, bit(8));
  set(8, 8, bit(7));
  set(7, 8, bit(6));
  for (let i = 9; i <= 14; i += 1) {
    set(14 - i, 8, bit(14 - i));
  }

  // Bottom-left + top-right copy
  for (let i = 0; i <= 6; i += 1) {
    set(size - 1 - i, 8, bit(14 - i));
  }
  for (let i = 7; i <= 14; i += 1) {
    set(8, size - 15 + i, bit(14 - i));
  }
}

function computePenalty(modules: readonly (readonly boolean[])[]): number {
  const size = modules.length;
  let penalty = 0;

  // Rule 1: runs of 5+ identical modules
  const scoreLine = (getter: (i: number) => boolean) => {
    let prev = getter(0);
    let run = 1;
    for (let i = 1; i < size; i += 1) {
      const cur = getter(i);
      if (cur === prev) {
        run += 1;
      } else {
        if (run >= 5) penalty += 3 + (run - 5);
        prev = cur;
        run = 1;
      }
    }
    if (run >= 5) penalty += 3 + (run - 5);
  };

  for (let r = 0; r < size; r += 1) {
    scoreLine((c) => Boolean(modules[r]?.[c]));
    scoreLine((c) => Boolean(modules[c]?.[r]));
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = Boolean(modules[r]?.[c]);
      if (
        v === Boolean(modules[r]?.[c + 1]) &&
        v === Boolean(modules[r + 1]?.[c]) &&
        v === Boolean(modules[r + 1]?.[c + 1])
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 3: finder-like patterns
  const p1 = [true, false, true, true, true, false, true, false, false, false, false];
  const p2 = [false, false, false, false, true, false, true, true, true, false, true];
  const matchPattern = (getter: (i: number) => boolean, start: number, pat: readonly boolean[]) => {
    for (let k = 0; k < pat.length; k += 1) {
      if (getter(start + k) !== pat[k]) return false;
    }
    return true;
  };
  for (let i = 0; i < size; i += 1) {
    for (let start = 0; start <= size - 11; start += 1) {
      if (
        matchPattern((c) => Boolean(modules[i]?.[c]), start, p1) ||
        matchPattern((c) => Boolean(modules[i]?.[c]), start, p2)
      ) {
        penalty += 40;
      }
      if (
        matchPattern((r) => Boolean(modules[r]?.[i]), start, p1) ||
        matchPattern((r) => Boolean(modules[r]?.[i]), start, p2)
      ) {
        penalty += 40;
      }
    }
  }

  // Rule 4: dark ratio
  let darkCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r]?.[c]) darkCount += 1;
    }
  }
  const percent = (darkCount * 100) / (size * size);
  const k = Math.floor(Math.abs(percent - 50) / 5);
  penalty += k * 10;

  return penalty;
}

export function encodeQrMatrix(text: string): QrMatrix {
  const bytes = encodeUtf8Bytes(text);
  const spec = pickVersion(bytes.length);
  const dataCodewords = buildDataCodewords(bytes, spec);
  const finalCodewords = buildFinalCodewords(dataCodewords, spec);

  const baseGrid = createGrid(spec.size);
  placeFunctionPatterns(baseGrid, spec);
  placeDataBits(baseGrid, finalCodewords);

  let bestModules: boolean[][] | null = null;
  let bestPenalty = Number.POSITIVE_INFINITY;

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = baseGrid.modules.map((row) => row.slice());
    for (let r = 0; r < spec.size; r += 1) {
      for (let c = 0; c < spec.size; c += 1) {
        if (!baseGrid.reserved[r]?.[c] && matchesMask(mask, r, c)) {
          const row = candidate[r];
          if (row) row[c] = !row[c];
        }
      }
    }
    applyFormatBits(candidate, mask);
    const penalty = computePenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestModules = candidate;
    }
  }

  return {
    version: spec.version,
    size: spec.size,
    modules: bestModules ?? baseGrid.modules,
  };
}

export interface QrSvgOptions {
  readonly quietZone?: number;
  readonly darkColor?: string;
  readonly lightColor?: string;
}

export function buildQrSvgData(text: string, options: QrSvgOptions = {}): {
  readonly viewBoxSize: number;
  readonly pathD: string;
  readonly version: 1 | 2 | 3 | 4;
  readonly size: number;
  readonly darkColor: string;
  readonly lightColor: string;
} {
  const quietZone = options.quietZone ?? 4;
  const darkColor = options.darkColor ?? '#0E0B14';
  const lightColor = options.lightColor ?? '#FFFFFF';
  const matrix = encodeQrMatrix(text);
  const viewBoxSize = matrix.size + quietZone * 2;
  const segments: string[] = [];

  for (let r = 0; r < matrix.size; r += 1) {
    const row = matrix.modules[r];
    if (!row) continue;
    for (let c = 0; c < matrix.size; c += 1) {
      if (row[c]) {
        segments.push(`M${c + quietZone} ${r + quietZone}h1v1h-1z`);
      }
    }
  }

  return {
    viewBoxSize,
    pathD: segments.join(''),
    version: matrix.version,
    size: matrix.size,
    darkColor,
    lightColor,
  };
}

export function renderQrCodeSvgString(text: string, options: QrSvgOptions = {}): string {
  const data = buildQrSvgData(text, options);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${data.viewBoxSize} ${data.viewBoxSize}" shape-rendering="crispEdges" role="img" aria-label="QR code du salon"><rect width="${data.viewBoxSize}" height="${data.viewBoxSize}" fill="${data.lightColor}"/><path d="${data.pathD}" fill="${data.darkColor}"/></svg>`;
}
