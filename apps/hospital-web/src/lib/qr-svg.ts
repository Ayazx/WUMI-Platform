/**
 * Zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, EC Level M, Versions 2–6).
 * Supports payloads up to 106 UTF-8 bytes (opaque health card tokens & badge tokens).
 * Pure TypeScript — safe in both Server Components and Client Components.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  let gen = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i++) {
    const next = new Uint8Array(gen.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], factor);
    }
    gen = next;
  }
  const rem = new Uint8Array(ecCount);
  for (const byte of data) {
    const coef = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (coef !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], coef);
      }
    }
  }
  return rem;
}

type QrSpec = {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  alignCoord: number;
};

// ISO/IEC 18004 Table 9 for EC Level M (Versions 2–6 all have equal-sized blocks)
const QR_SPECS_M: readonly QrSpec[] = [
  { version: 2, size: 25, dataCodewords: 28, ecPerBlock: 16, blocks: 1, alignCoord: 18 },
  { version: 3, size: 29, dataCodewords: 44, ecPerBlock: 26, blocks: 1, alignCoord: 22 },
  { version: 4, size: 33, dataCodewords: 64, ecPerBlock: 18, blocks: 2, alignCoord: 26 },
  { version: 5, size: 37, dataCodewords: 86, ecPerBlock: 24, blocks: 2, alignCoord: 30 },
  { version: 6, size: 41, dataCodewords: 108, ecPerBlock: 16, blocks: 4, alignCoord: 34 },
];

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec =
    QR_SPECS_M.find((s) => bytes.length <= s.dataCodewords - 2) ??
    QR_SPECS_M[QR_SPECS_M.length - 1];
  const payload = bytes.slice(0, spec.dataCodewords - 2);

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);

  const totalDataBits = spec.dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < totalDataBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length / 8; i++) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i * 8 + j];
    dataCw[i] = v;
  }
  for (let i = bits.length / 8, toggle = 0; i < spec.dataCodewords; i++, toggle ^= 1) {
    dataCw[i] = toggle === 0 ? 0xec : 0x11;
  }

  const blockDataLen = spec.dataCodewords / spec.blocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataCw.slice(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, spec.ecPerBlock));
  }

  const codewords: number[] = [];
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < spec.blocks; b++) codewords.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) codewords.push(ecBlocks[b][i]);
  }

  const n = spec.size;
  const grid: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
  const reserved: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));

  const setModule = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      grid[r][c] = dark;
      reserved[r][c] = true;
    }
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setModule(r, c, inOuter && (isBorder || isCore));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Alignment pattern (Versions 2–6 each have 1 alignment center at alignCoord, alignCoord)
  const ac = spec.alignCoord;
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      setModule(ac + dr, ac + dc, dark);
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    if (!reserved[6][i]) setModule(6, i, i % 2 === 0);
    if (!reserved[i][6]) setModule(i, 6, i % 2 === 0);
  }

  // Dark module
  setModule(n - 8, 8, true);

  // Reserve format info areas
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 1 - i] = true;
    if (i < 7) reserved[n - 1 - i][8] = true;
  }

  // Zigzag placement with mask pattern 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const row = upward ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[row][c]) continue;
        let bit = false;
        if (bitIdx < totalBits) {
          const cw = codewords[bitIdx >> 3];
          bit = ((cw >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        grid[row][c] = (row + c) % 2 === 0 ? !bit : bit;
      }
    }
    upward = !upward;
  }

  // Format information for EC Level M (00) + Mask 0 (000) -> 0x5412
  const formatBits = 0x5412;
  const fBit = (i: number) => ((formatBits >> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) grid[8][i] = fBit(14 - i);
  grid[8][7] = fBit(8);
  grid[8][8] = fBit(7);
  grid[7][8] = fBit(6);
  for (let i = 0; i <= 5; i++) grid[5 - i][8] = fBit(5 - i);
  for (let i = 0; i <= 6; i++) grid[n - 1 - i][8] = fBit(14 - i);
  for (let i = 0; i <= 7; i++) grid[8][n - 8 + i] = fBit(7 - i);

  return grid;
}

/**
 * Compact single-path SVG `d` attribute for all dark QR modules (far fewer DOM nodes
 * than one `<rect>` per module, crisp at any DPI with `shapeRendering="crispEdges"`).
 */
export function qrMatrixToSvgPath(matrix: boolean[][], quietZone = 3): {
  path: string;
  viewBoxSize: number;
} {
  const n = matrix.length;
  const viewBoxSize = n + quietZone * 2;
  const parts: string[] = [];
  for (let r = 0; r < n; r++) {
    const row = matrix[r];
    let c = 0;
    while (c < n) {
      if (!row[c]) {
        c++;
        continue;
      }
      let run = 1;
      while (c + run < n && row[c + run]) run++;
      parts.push(`M${c + quietZone} ${r + quietZone}h${run}v1h-${run}z`);
      c += run;
    }
  }
  return { path: parts.join(""), viewBoxSize };
}
