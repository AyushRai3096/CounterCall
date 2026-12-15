'use strict';

// Minimal Code 128 encoder (set B for text, set C for digit runs) -> inline SVG.
// Used for the "pickup barcode" on aggregator (Zomato/Swiggy) tickets. Patterns
// are the standard 107-entry table as 11-module bar/space strings (1 = bar).

const PATTERNS = [
  '11011001100',
  '11001101100',
  '11001100110',
  '10010011000',
  '10010001100',
  '10001001100',
  '10011001000',
  '10011000100',
  '10001100100',
  '11001001000',
  '11001000100',
  '11000100100',
  '10110011100',
  '10011011100',
  '10011001110',
  '10111001100',
  '10011101100',
  '10011100110',
  '11001110010',
  '11001011100',
  '11001001110',
  '11011100100',
  '11001110100',
  '11101101110',
  '11101001100',
  '11100101100',
  '11100100110',
  '11101100100',
  '11100110100',
  '11100110010',
  '11011011000',
  '11011000110',
  '11000110110',
  '10100011000',
  '10001011000',
  '10001000110',
  '10110001000',
  '10001101000',
  '10001100010',
  '11010001000',
  '11000101000',
  '11000100010',
  '10110111000',
  '10110001110',
  '10001101110',
  '10111011000',
  '10111000110',
  '10001110110',
  '11101110110',
  '11010001110',
  '11000101110',
  '11011101000',
  '11011100010',
  '11011101110',
  '11101011000',
  '11101000110',
  '11100010110',
  '11101101000',
  '11101100010',
  '11100011010',
  '11101111010',
  '11001000010',
  '11110001010',
  '10100110000',
  '10100001100',
  '10010110000',
  '10010000110',
  '10000101100',
  '10000100110',
  '10110010000',
  '10110000100',
  '10011010000',
  '10011000010',
  '10000110100',
  '10000110010',
  '11000010010',
  '11001010000',
  '11110111010',
  '11000010100',
  '10001111010',
  '10100111100',
  '10010111100',
  '10010011110',
  '10111100100',
  '10011110100',
  '10011110010',
  '11110100100',
  '11110010100',
  '11110010010',
  '11011011110',
  '11011110110',
  '11110110110',
  '10101111000',
  '10100011110',
  '10001011110',
  '10111101000',
  '10111100010',
  '11110101000',
  '11110100010',
  '10111011110',
  '10111101110',
  '11101011110',
  '11110101110',
  '11010000100',
  '11010010000',
  '11010011100'
];
const STOP = '1100011101011'; // stop pattern + final 2-module bar (13 modules)
const START_B = 104;
const START_C = 105;
const CODE_C = 99;

function encodeValues(text) {
  const s = String(text);
  const digitsOnly = /^\d{4,}$/.test(s);
  const values = [];
  if (digitsOnly) {
    let i = 0;
    if (s.length % 2 === 1) {
      // Odd length: first digit in set B, then switch to C for the rest.
      values.push(START_B, s.charCodeAt(0) - 32, CODE_C);
      i = 1;
    } else {
      values.push(START_C);
    }
    for (; i < s.length; i += 2) values.push(parseInt(s.slice(i, i + 2), 10));
  } else {
    values.push(START_B);
    for (const ch of s) {
      const code = ch.charCodeAt(0);
      values.push(code >= 32 && code <= 126 ? code - 32 : '?'.charCodeAt(0) - 32);
    }
  }
  let sum = values[0];
  for (let i = 1; i < values.length; i++) sum += values[i] * i;
  values.push(sum % 103);
  return values;
}

/**
 * Returns an inline <svg> string at a fixed bar width, left-aligned: 1px per module
 * (~0.26 mm, as on the real Zomato tickets), 1.5px for long codes (like Swiggy's
 * 15-digit ones). Stretching to the container made short order numbers print with
 * very wide bars and gaps.
 */
function code128Svg(text, heightPx = 40) {
  const bits = encodeValues(text).map((v) => PATTERNS[v]).join('') + STOP;
  const module = bits.length <= 100 ? 1 : 1.5;
  const quiet = 10; // modules of blank on each side; the real tickets indent the bars from the text by this much
  let rects = '';
  for (let i = 0; i < bits.length; ) {
    if (bits[i] === '1') {
      let j = i;
      while (j < bits.length && bits[j] === '1') j++;
      rects += `<rect x="${i + quiet}" y="0" width="${j - i}" height="1"/>`;
      i = j;
    } else i++;
  }
  const w = bits.length + quiet * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 1" preserveAspectRatio="none" ` +
    `style="width:${w * module}px;height:${heightPx}px;display:block" shape-rendering="crispEdges" fill="#000">${rects}</svg>`;
}

module.exports = { code128Svg, encodeValues };
