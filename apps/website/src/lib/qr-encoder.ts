/**
 * Self-contained ISO/IEC 18004 QR Code Matrix Encoder (Byte Mode UTF-8, Versions 1–20)
 * Zero external dependencies — generates 100% camera-scannable QR matrices for SVG & Canvas.
 */

export type QrEccLevel = 'L' | 'M' | 'Q' | 'H';

export interface QrMatrix {
  version: number;
  size: number;
  modules: boolean[][];
}

const ECC_INDEX: Record<QrEccLevel, number> = { L: 0, M: 1, Q: 2, H: 3 };
const ECC_FORMAT_BITS: Record<QrEccLevel, number> = { L: 1, M: 0, Q: 3, H: 2 };

// ISO/IEC 18004 Table 9 — Error correction codewords per block (Versions 1..20)
const ECC_CODEWORDS_PER_BLOCK: number[][] = [
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28], // L
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26], // M
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30], // Q
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28], // H
];

// ISO/IEC 18004 Table 9 — Number of error correction blocks (Versions 1..20)
const NUM_ERROR_CORRECTION_BLOCKS: number[][] = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8], // L
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16], // M
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20], // Q
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25], // H
];

// ISO/IEC 18004 Annex E — Alignment pattern center coordinates (Versions 1..20)
const ALIGNMENT_POSITIONS: number[][] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
  [6, 26, 50, 74],
  [6, 30, 54, 78],
  [6, 30, 56, 82],
  [6, 30, 58, 86],
  [6, 34, 62, 90],
];

function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function reedSolomonComputeDivisor(degree: number): Uint8Array {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) {
        result[j] ^= result[j + 1];
      }
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function reedSolomonComputeRemainder(
  data: Uint8Array,
  divisor: Uint8Array
): Uint8Array {
  const result = new Uint8Array(divisor.length);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ result[0];
    result.copyWithin(0, 1);
    result[divisor.length - 1] = 0;
    for (let j = 0; j < divisor.length; j++) {
      result[j] ^= gfMultiply(divisor[j], factor);
    }
  }
  return result;
}

function getNumRawDataModules(ver: number): number {
  let result = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const numAlign = Math.floor(ver / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (ver >= 7) {
      result -= 36;
    }
  }
  return result;
}

function getNumDataCodewords(ver: number, ecc: QrEccLevel): number {
  const idx = ECC_INDEX[ecc];
  return (
    Math.floor(getNumRawDataModules(ver) / 8) -
    ECC_CODEWORDS_PER_BLOCK[idx][ver] * NUM_ERROR_CORRECTION_BLOCKS[idx][ver]
  );
}

function getBit(x: number, i: number): boolean {
  return ((x >>> i) & 1) !== 0;
}

function appendBits(val: number, len: number, bb: number[]): void {
  for (let i = len - 1; i >= 0; i--) {
    bb.push((val >>> i) & 1);
  }
}

function addEccAndInterleave(
  data: Uint8Array,
  ver: number,
  ecc: QrEccLevel
): Uint8Array {
  const idx = ECC_INDEX[ecc];
  const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[idx][ver];
  const blockEccLen = ECC_CODEWORDS_PER_BLOCK[idx][ver];
  const rawCodewords = Math.floor(getNumRawDataModules(ver) / 8);
  const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
  const shortBlockLen = Math.floor(rawCodewords / numBlocks);

  const blocks: Uint8Array[] = [];
  const rsDiv = reedSolomonComputeDivisor(blockEccLen);

  for (let i = 0, k = 0; i < numBlocks; i++) {
    const datLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
    const dat = data.subarray(k, k + datLen);
    k += datLen;
    const eccBytes = reedSolomonComputeRemainder(dat, rsDiv);
    const block = new Uint8Array(datLen + blockEccLen);
    block.set(dat, 0);
    block.set(eccBytes, datLen);
    blocks.push(block);
  }

  const result = new Uint8Array(rawCodewords);
  let outIdx = 0;
  const maxDataLen = shortBlockLen - blockEccLen + 1;

  for (let i = 0; i < maxDataLen; i++) {
    for (let j = 0; j < numBlocks; j++) {
      const datLen = shortBlockLen - blockEccLen + (j < numShortBlocks ? 0 : 1);
      if (i < datLen) {
        result[outIdx++] = blocks[j][i];
      }
    }
  }
  for (let i = 0; i < blockEccLen; i++) {
    for (let j = 0; j < numBlocks; j++) {
      const datLen = shortBlockLen - blockEccLen + (j < numShortBlocks ? 0 : 1);
      result[outIdx++] = blocks[j][datLen + i];
    }
  }
  return result;
}

function computePenaltyScore(modules: boolean[][], size: number): number {
  let result = 0;

  // Rule 1 & Rule 3 along rows and columns
  const finderPenaltyCountPatterns = (runHistory: number[]): number => {
    const n = runHistory[1];
    const core =
      n > 0 &&
      runHistory[2] === n &&
      runHistory[3] === n * 3 &&
      runHistory[4] === n &&
      runHistory[5] === n;
    return (
      (core && runHistory[0] >= n * 4 && runHistory[6] >= n ? 1 : 0) +
      (core && runHistory[6] >= n * 4 && runHistory[0] >= n ? 1 : 0)
    );
  };

  const finderPenaltyAddHistory = (
    currentRunLength: number,
    runHistory: number[]
  ) => {
    if (runHistory[0] === 0) {
      currentRunLength += size;
    }
    runHistory.pop();
    runHistory.unshift(currentRunLength);
  };

  const finderPenaltyTerminateAndCount = (
    currentRunColor: boolean,
    currentRunLength: number,
    runHistory: number[]
  ): number => {
    if (currentRunColor) {
      finderPenaltyAddHistory(currentRunLength, runHistory);
      currentRunLength = 0;
    }
    currentRunLength += size;
    finderPenaltyAddHistory(currentRunLength, runHistory);
    return finderPenaltyCountPatterns(runHistory);
  };

  for (let y = 0; y < size; y++) {
    let runColor = false;
    let runX = 0;
    const runHistory = [0, 0, 0, 0, 0, 0, 0];
    for (let x = 0; x < size; x++) {
      if (modules[y][x] === runColor) {
        runX++;
        if (runX === 5) result += 3;
        else if (runX > 5) result++;
      } else {
        finderPenaltyAddHistory(runX, runHistory);
        if (!runColor) {
          result += finderPenaltyCountPatterns(runHistory) * 40;
        }
        runColor = modules[y][x];
        runX = 1;
      }
    }
    result += finderPenaltyTerminateAndCount(runColor, runX, runHistory) * 40;
  }

  for (let x = 0; x < size; x++) {
    let runColor = false;
    let runY = 0;
    const runHistory = [0, 0, 0, 0, 0, 0, 0];
    for (let y = 0; y < size; y++) {
      if (modules[y][x] === runColor) {
        runY++;
        if (runY === 5) result += 3;
        else if (runY > 5) result++;
      } else {
        finderPenaltyAddHistory(runY, runHistory);
        if (!runColor) {
          result += finderPenaltyCountPatterns(runHistory) * 40;
        }
        runColor = modules[y][x];
        runY = 1;
      }
    }
    result += finderPenaltyTerminateAndCount(runColor, runY, runHistory) * 40;
  }

  // Rule 2: 2x2 blocks of same color
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const c = modules[y][x];
      if (
        c === modules[y][x + 1] &&
        c === modules[y + 1][x] &&
        c === modules[y + 1][x + 1]
      ) {
        result += 3;
      }
    }
  }

  // Rule 4: balance of dark & light modules
  let dark = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (modules[y][x]) dark++;
    }
  }
  const total = size * size;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  if (k > 0) {
    result += k * 10;
  }

  return result;
}

export function encodeQrCode(
  text: string,
  ecc: QrEccLevel = 'M'
): QrMatrix {
  const bytes = new TextEncoder().encode(text);

  // Pick smallest version 1..20 that fits UTF-8 bytes in Byte mode (0100)
  let version = 1;
  for (let v = 1; v <= 20; v++) {
    const charCountBits = v <= 9 ? 8 : 16;
    const neededBits = 4 + charCountBits + bytes.length * 8;
    const capacityBits = getNumDataCodewords(v, ecc) * 8;
    if (neededBits <= capacityBits) {
      version = v;
      break;
    }
    if (v === 20) {
      throw new Error('Input text is too long for QR Version 20');
    }
  }

  const charCountBits = version <= 9 ? 8 : 16;
  const dataCapacityBits = getNumDataCodewords(version, ecc) * 8;
  const bitBuffer: number[] = [];

  // Mode indicator 0100 (Byte mode) + character count + UTF-8 payload
  appendBits(0b0100, 4, bitBuffer);
  appendBits(bytes.length, charCountBits, bitBuffer);
  for (let i = 0; i < bytes.length; i++) {
    appendBits(bytes[i], 8, bitBuffer);
  }

  // Terminator (up to 4 zero bits) + byte boundary alignment + pad bytes 0xEC / 0x11
  appendBits(0, Math.min(4, dataCapacityBits - bitBuffer.length), bitBuffer);
  appendBits(0, (8 - (bitBuffer.length % 8)) % 8, bitBuffer);

  let padByte = 0xec;
  while (bitBuffer.length < dataCapacityBits) {
    appendBits(padByte, 8, bitBuffer);
    padByte = padByte === 0xec ? 0x11 : 0xec;
  }

  const dataCodewords = new Uint8Array(bitBuffer.length / 8);
  for (let i = 0; i < bitBuffer.length; i++) {
    dataCodewords[i >>> 3] |= bitBuffer[i] << (7 - (i & 7));
  }

  const allCodewords = addEccAndInterleave(dataCodewords, version, ecc);

  // Construct grid & function modules
  const size = version * 4 + 17;
  const baseModules: boolean[][] = Array.from({ length: size }, () =>
    Array(size).fill(false)
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array(size).fill(false)
  );

  const setFunctionModule = (x: number, y: number, isDark: boolean) => {
    baseModules[y][x] = isDark;
    isFunction[y][x] = true;
  };

  // Timing patterns
  for (let i = 0; i < size; i++) {
    setFunctionModule(6, i, i % 2 === 0);
    setFunctionModule(i, 6, i % 2 === 0);
  }

  // Finder patterns + white separators at 3 corners
  const drawFinderPattern = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const xx = cx + dx;
        const yy = cy + dy;
        if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          setFunctionModule(xx, yy, dist !== 2 && dist !== 4);
        }
      }
    }
  };
  drawFinderPattern(3, 3);
  drawFinderPattern(size - 4, 3);
  drawFinderPattern(3, size - 4);

  // Alignment patterns
  const alignCoords = ALIGNMENT_POSITIONS[version];
  const numAlign = alignCoords.length;
  for (let i = 0; i < numAlign; i++) {
    for (let j = 0; j < numAlign; j++) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === numAlign - 1) ||
        (i === numAlign - 1 && j === 0)
      ) {
        continue;
      }
      const cx = alignCoords[i];
      const cy = alignCoords[j];
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          setFunctionModule(
            cx + dx,
            cy + dy,
            Math.max(Math.abs(dx), Math.abs(dy)) !== 1
          );
        }
      }
    }
  }

  // Reserve format bits (written per mask below) + dark module
  const writeFormatBits = (
    target: boolean[][],
    markFn: boolean,
    mask: number
  ) => {
    const data = (ECC_FORMAT_BITS[ecc] << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) {
      rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    }
    const bits = ((data << 10) | rem) ^ 0x5412;

    const put = (x: number, y: number, val: boolean) => {
      target[y][x] = val;
      if (markFn) isFunction[y][x] = true;
    };

    for (let i = 0; i <= 5; i++) put(8, i, getBit(bits, i));
    put(8, 7, getBit(bits, 6));
    put(8, 8, getBit(bits, 7));
    put(7, 8, getBit(bits, 8));
    for (let i = 9; i < 15; i++) put(14 - i, 8, getBit(bits, i));

    for (let i = 0; i < 8; i++) put(size - 1 - i, 8, getBit(bits, i));
    for (let i = 8; i < 15; i++) put(8, size - 15 + i, getBit(bits, i));
    put(8, size - 8, true);
  };

  writeFormatBits(baseModules, true, 0);

  // Version info bits (Version >= 7)
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    }
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = getBit(bits, i);
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunctionModule(a, b, bit);
      setFunctionModule(b, a, bit);
    }
  }

  // Zigzag codeword placement
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y][x] && bitIdx < allCodewords.length * 8) {
          baseModules[y][x] = getBit(
            allCodewords[bitIdx >>> 3],
            7 - (bitIdx & 7)
          );
          bitIdx++;
        }
      }
    }
  }

  // Evaluate all 8 masks and select lowest penalty score
  const maskPredicate = (mask: number, x: number, y: number): boolean => {
    switch (mask) {
      case 0:
        return (x + y) % 2 === 0;
      case 1:
        return y % 2 === 0;
      case 2:
        return x % 3 === 0;
      case 3:
        return (x + y) % 3 === 0;
      case 4:
        return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
      case 5:
        return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6:
        return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      case 7:
        return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
      default:
        return false;
    }
  };

  let bestMask = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestModules = baseModules;

  for (let m = 0; m < 8; m++) {
    const candidate = baseModules.map((row, y) =>
      row.map((val, x) =>
        isFunction[y][x] ? val : val !== maskPredicate(m, x, y)
      )
    );
    writeFormatBits(candidate, false, m);
    const penalty = computePenaltyScore(candidate, size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = m;
      bestModules = candidate;
    }
  }

  void bestMask;
  return {
    version,
    size,
    modules: bestModules,
  };
}

/**
 * Generates an optimized SVG `<path d="...">` string for all dark modules in a QR matrix.
 */
export function qrMatrixToSvgPath(matrix: QrMatrix, quietZone = 4): {
  viewBoxSize: number;
  pathData: string;
} {
  const viewBoxSize = matrix.size + quietZone * 2;
  const parts: string[] = [];
  for (let y = 0; y < matrix.size; y++) {
    for (let x = 0; x < matrix.size; x++) {
      if (matrix.modules[y][x]) {
        parts.push(`M${x + quietZone},${y + quietZone}h1v1h-1z`);
      }
    }
  }
  return {
    viewBoxSize,
    pathData: parts.join(''),
  };
}
