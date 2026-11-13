// ==============================================================================
// PIPELINE OCR NEL BROWSER (onnxruntime-web + canvas)
// Detection + riconoscimento CTC + tokenizzazione + regola strutturale
// Configurazione allineata a test_bgr_fix.js (78.8% sulle foto di valutazione)
// ==============================================================================

//http://localhost:8000

import { CODICI_NAZIONE } from './nazioni.js';

const DET_MODEL_URL = 'models/detection.onnx';
const REC_MODEL_URL = 'models/recognition.onnx';
const DICT_URL = 'models/ppocr_keys_v1.txt';

const DET_MAX_SIDE = 1280;
const DET_THRESH = 0.3;
const BOX_THRESH = 0.6;
const UNCLIP_RATIO = 1.6;
const MIN_BOX_H = 15;
const MAX_RATIO = 10;
const REC_H = 48;
const REC_W = 320;

// Parametri della configurazione migliore (scelti sul sottoinsieme di 200 foto)
const MIN_TEXT_H_FRAC = 0;          // era 0.02
const MAX_TEXT_AREA_FRAC = 0.15;
const REC_MIN_SCORE_NUMBER = 0.1;   // era 0.25

// Token accettati dalla pipeline: classi velistiche + codici nazione
const CLASSI_VELICHE = new Set(['C420', 'ILCA', 'EFG', 'TNOVA', 'NAERA', 'OPTIMIST', 'LASER', '470', '29ER', '49ER']);
const KNOWN_ENTITIES = new Set([...CLASSI_VELICHE, ...CODICI_NAZIONE]);

const CHAR_FIX_MAP = {
  O: '0', Q: '0', D: '0',
  I: '1', L: '1',
  Z: '2',
  S: '5',
  G: '6',
  B: '8',
};

let detSession = null;
let recSession = null;
let dict = null;
let allowed = null;

// ------------------------------------------------------------------------------
// Caricamento modelli e dizionario (una volta sola)
// ------------------------------------------------------------------------------
export async function initPipeline() {
  if (detSession && recSession) return;

  const dictText = await (await fetch(DICT_URL)).text();
  const chars = dictText.split(/\r?\n/).filter(l => l.length > 0);
  dict = ['blank', ...chars, ' '];

  allowed = new Set([0]);
  dict.forEach((c, i) => {
    if (/^[0-9A-Za-z ]$/.test(c)) allowed.add(i);
  });

  detSession = await ort.InferenceSession.create(DET_MODEL_URL, { executionProviders: ['wasm'] });
  recSession = await ort.InferenceSession.create(REC_MODEL_URL, { executionProviders: ['wasm'] });
}

// ------------------------------------------------------------------------------
// Utility canvas: carica un'immagine da File/Blob
// ------------------------------------------------------------------------------
function loadImage(fileOrBlob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = reject;
    img.src = url;
  });
}

// Estrae i pixel RGBA di una regione (o di tutta l'immagine) ridimensionata
function getPixels(img, sx, sy, sw, sh, dw, dh) {
  const c = document.createElement('canvas');
  c.width = dw;
  c.height = dh;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  return ctx.getImageData(0, 0, dw, dh).data;
}

// ------------------------------------------------------------------------------
// DETECTION (DBNet) - a colori, come detectBoxes in Node
// ------------------------------------------------------------------------------
async function detectBoxes(img) {
  const origW = img.naturalWidth;
  const origH = img.naturalHeight;

  const scale = DET_MAX_SIDE / Math.max(origW, origH);
  const newW = Math.max(32, Math.round((origW * scale) / 32) * 32);
  const newH = Math.max(32, Math.round((origH * scale) / 32) * 32);

  const rgba = getPixels(img, 0, 0, origW, origH, newW, newH);

  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const hw = newW * newH;
  const input = new Float32Array(3 * hw);
  for (let i = 0; i < hw; i++) {
    for (let c = 0; c < 3; c++) {
      input[c * hw + i] = (rgba[i * 4 + c] / 255 - mean[c]) / std[c];
    }
  }

  const tensor = new ort.Tensor('float32', input, [1, 3, newH, newW]);
  const out = await detSession.run({ [detSession.inputNames[0]]: tensor });
  const probMap = out[detSession.outputNames[0]].data;

  const bin = new Uint8Array(hw);
  for (let i = 0; i < hw; i++) bin[i] = probMap[i] > DET_THRESH ? 1 : 0;

  const visited = new Uint8Array(hw);
  const boxes = [];
  const sx = origW / newW;
  const sy = origH / newH;

  for (let start = 0; start < hw; start++) {
    if (!bin[start] || visited[start]) continue;

    const queue = [start];
    visited[start] = 1;
    let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
    let scoreSum = 0, count = 0;

    while (queue.length) {
      const p = queue.pop();
      const y = Math.floor(p / newW);
      const x = p % newW;
      scoreSum += probMap[p];
      count++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= newW || ny >= newH) continue;
        const np = ny * newW + nx;
        if (bin[np] && !visited[np]) {
          visited[np] = 1;
          queue.push(np);
        }
      }
    }

    const avgScore = scoreSum / count;
    if (avgScore < BOX_THRESH) continue;

    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    const pad = (w * h * UNCLIP_RATIO) / (2 * (w + h));
    const x0 = Math.max(0, minX - pad);
    const y0 = Math.max(0, minY - pad);
    const x1 = Math.min(newW - 1, maxX + pad);
    const y1 = Math.min(newH - 1, maxY + pad);

    const box = {
      left: Math.round(x0 * sx),
      top: Math.round(y0 * sy),
      width: Math.round((x1 - x0 + 1) * sx),
      height: Math.round((y1 - y0 + 1) * sy),
    };

    if (box.height < MIN_BOX_H) continue;
    if (box.width / box.height > MAX_RATIO) continue;

    boxes.push(box);
  }

  return boxes;
}

// ------------------------------------------------------------------------------
// RECOGNITION input: crop, resize proporzionale, padding grigio 128, BGR
// ------------------------------------------------------------------------------
function preparaInputRec(img, box) {
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const left = Math.max(0, Math.min(box.left, W - 1));
  const top = Math.max(0, Math.min(box.top, H - 1));
  const width = Math.max(1, Math.min(box.width, W - left));
  const height = Math.max(1, Math.min(box.height, H - top));

  const ratio = width / height;
  const newW = Math.min(REC_W, Math.max(1, Math.round(REC_H * ratio)));

  // Canvas 320x48 riempito di grigio 128 (padding), poi il crop ridimensionato a sinistra
  const c = document.createElement('canvas');
  c.width = REC_W;
  c.height = REC_H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, REC_W, REC_H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, left, top, width, height, 0, 0, newW, REC_H);

  const rgba = ctx.getImageData(0, 0, REC_W, REC_H).data;
  const hw = REC_W * REC_H;
  const input = new Float32Array(3 * hw);
  for (let i = 0; i < hw; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    // Ordine BGR come in training, normalizzazione (x/255 - 0.5)/0.5
    input[0 * hw + i] = (b / 255 - 0.5) / 0.5;
    input[1 * hw + i] = (g / 255 - 0.5) / 0.5;
    input[2 * hw + i] = (r / 255 - 0.5) / 0.5;
  }
  return input;
}

// ------------------------------------------------------------------------------
// RECOGNITION: decodifica CTC greedy
// ------------------------------------------------------------------------------
async function recognizeCrop(img, box) {
  const input = preparaInputRec(img, box);
  const tensor = new ort.Tensor('float32', input, [1, 3, REC_H, REC_W]);
  const out = await recSession.run({ [recSession.inputNames[0]]: tensor });
  const outName = recSession.outputNames[0];
  const outData = out[outName].data;
  const [, seqLen, numClasses] = out[outName].dims;

  let text = '';
  let last = 0;
  let scoreSum = 0, scoreCount = 0;
  for (let t = 0; t < seqLen; t++) {
    let maxIdx = 0, maxVal = -Infinity;
    const off = t * numClasses;
    for (let c = 0; c < numClasses; c++) {
      if (!allowed.has(c)) continue;
      if (outData[off + c] > maxVal) { maxVal = outData[off + c]; maxIdx = c; }
    }
    if (maxIdx !== 0 && maxIdx !== last) {
      text += dict[maxIdx];
      scoreSum += maxVal;
      scoreCount++;
    }
    last = maxIdx;
  }

  return {
    text: text.trim(),
    recScore: scoreCount ? scoreSum / scoreCount : 0,
  };
}

// ------------------------------------------------------------------------------
// Normalizzazione e tokenizzazione (identiche a Node)
// ------------------------------------------------------------------------------
function correggiConfusi(token) {
  if (!/\d/.test(token)) return token;
  let res = '';
  for (const ch of token) {
    res += /\d/.test(ch) ? ch : (CHAR_FIX_MAP[ch] || ch);
  }
  return res;
}

function normalizzaTesto(text) {
  let t = text.toUpperCase().replace(/[|,]/g, ' ');
  t = t.replace(/\bCA[PZ2]?[O0]\b/g, 'C420');
  t = t.replace(/\bC42[O0]\b/g, 'C420');
  t = t.replace(/\b([A-Z]{2,4})(\d{1,6})\b/g, '$1 $2');
  return t;
}

export function tokenizeString(text) {
  const norm = normalizzaTesto(text);
  const rawTokens = norm.match(/[A-Z0-9]+/g) || [];
  const clean = [];
  for (const t of rawTokens) {
    if (KNOWN_ENTITIES.has(t)) {
      clean.push(t);
    } else {
      const fixed = correggiConfusi(t);
      if (/^\d{1,6}$/.test(fixed)) clean.push(fixed);
    }
  }
  return clean;
}

function filtraGeometrico(risultati, imgW, imgH) {
  const minH = imgH * MIN_TEXT_H_FRAC;
  const maxArea = imgW * imgH * MAX_TEXT_AREA_FRAC;
  return risultati.filter(r => {
    const b = r.box;
    if (b.height < minH) return false;
    if (b.width * b.height > maxArea) return false;
    return true;
  });
}

// ------------------------------------------------------------------------------
// REGOLA STRUTTURALE
// Una vela ha al massimo un numero, una classe e una nazione:
// - classe e nazione: token del box più alto (a parità, punteggio più alto)
// - numero: valore più alto di altezza del box x punteggio di riconoscimento
// ------------------------------------------------------------------------------
function selezionaToken(candidati) {
  const migliore = (lista, cmp) => (lista.length ? [...lista].sort(cmp)[0].t : null);
  const perAltezza = (a, b) => b.h - a.h || b.s - a.s;
  const perAltezzaPunteggio = (a, b) => b.h * b.s - a.h * a.s;
  const classi = candidati.filter(c => CLASSI_VELICHE.has(c.t));
  const nazioni = candidati.filter(c => KNOWN_ENTITIES.has(c.t) && !CLASSI_VELICHE.has(c.t));
  const numeri = candidati.filter(c => !KNOWN_ENTITIES.has(c.t));
  return [
    migliore(classi, perAltezza),
    migliore(nazioni, perAltezza),
    migliore(numeri, perAltezzaPunteggio),
  ].filter(Boolean);
}

// ------------------------------------------------------------------------------
// API PUBBLICA: riceve un File/Blob, restituisce classe, nazione e numero
// ------------------------------------------------------------------------------
export async function recognizeSailNumbers(fileOrBlob) {
  await initPipeline();
  const img = await loadImage(fileOrBlob);

  const boxes = await detectBoxes(img);
  const risultati = [];
  for (const box of boxes) {
    const rec = await recognizeCrop(img, box);
    risultati.push({ ...rec, box });
  }

  const geo = filtraGeometrico(risultati, img.naturalWidth, img.naturalHeight);

  // Ogni token si porta dietro l'altezza del box e il punteggio di riconoscimento
  const candidati = [];
  for (const r of geo) {
    if (r.recScore < REC_MIN_SCORE_NUMBER) continue;
    for (const t of tokenizeString(r.text)) {
      candidati.push({ t, h: r.box.height, s: r.recScore });
    }
  }

  const tokens = selezionaToken(candidati);

  return {
    tokens,
    text: tokens.join(' '),
  };
}