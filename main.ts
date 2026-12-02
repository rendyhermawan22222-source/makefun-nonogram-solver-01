// Nonogram solver for make.fun nonogram-solver-01-run-20261202.
// Exact DP line solving to a fixed point, single-cell probing with trial
// intersection at the root (stops when a pass settles <1% of unknowns), then
// depth-first search branching on the fewest-placement line. Deterministic:
// fixed orders, work counted in search nodes (NLIM=500), never the clock.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const UNK = 0, FIL = 1, EMP = 2;

const NLIM = 500;
const PCAP = 256;
const BPL = 64;

const MAXN = 70, MAXK = 40, W = MAXN + 1;
const emp = new Int32Array(W);
const pre = new Uint8Array((MAXK + 1) * W);
const suf = new Uint8Array((MAXK + 1) * W);
const pre2 = new Uint8Array((MAXK + 1) * W);
const suf2 = new Uint8Array((MAXK + 1) * W);
const canFill = new Uint8Array(MAXN);
const canEmpty = new Uint8Array(MAXN);
const cntS = new Int32Array((MAXK + 1) * W);

let nodes = 0;

interface Puzzle { w: number; h: number; rows: number[][]; cols: number[][] }

function parseP(text: string): Puzzle {
  const ls = text.trim().split('\n');
  const [w, h] = ls[0].split(' ').map(Number);
  const cl = (l: string) => (l.trim() === '0' ? [] : l.trim().split(' ').map(Number));
  return { w, h, rows: ls.slice(1, 1 + h).map(cl), cols: ls.slice(1 + h, 1 + h + w).map(cl) };
}

function solL(line: Int8Array, clue: number[], out: Int8Array): number {
  const n = line.length, k = clue.length;
  let unk = 0;
  for (let i = 0; i < n; i++) if (line[i] === UNK) unk++;
  if (unk === 0) {

    let j = 0, run = 0;
    for (let i = 0; i < n; i++) {
      if (line[i] === FIL) run++;
      else if (run > 0) {
        if (j >= k || clue[j] !== run) return -1;
        j++; run = 0;
      }
    }
    if (run > 0) {
      if (j >= k || clue[j] !== run) return -1;
      j++;
    }
    return j === k ? 0 : -1;
  }
  for (let i = 0; i < n; i++) emp[i + 1] = emp[i] + (line[i] === EMP ? 1 : 0);
  const noEmpty = (a: number, b: number) => emp[b] - emp[a] === 0;
  pre[0] = 1;
  for (let s = 1; s <= n; s++) pre[s] = line[s - 1] !== FIL && pre[s - 1] ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const b = clue[j - 1];
    for (let s = 1; s <= n; s++) {
      let v = 0;
      if (line[s - 1] !== FIL) {
        if (pre[j * W + s - 1]) v = 1;
        else if (s - 1 >= b && noEmpty(s - 1 - b, s - 1) && pre[(j - 1) * W + s - 1 - b]) v = 1;
      }
      pre[j * W + s] = v;
    }
  }
  suf[k * W + n] = 1;
  for (let s = n - 1; s >= 0; s--) suf[k * W + s] = line[s] !== FIL && suf[k * W + s + 1] ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const b = clue[j];
    for (let s = n; s >= 0; s--) {
      let v = 0;
      if (s < n && line[s] !== FIL) {
        if (suf[j * W + s + 1]) v = 1;
        else if (s + 1 + b <= n && noEmpty(s + 1, s + 1 + b) && suf[(j + 1) * W + s + 1 + b]) v = 1;
      }
      suf[j * W + s] = v;
    }
  }
  pre2[0] = 1;
  for (let s = 1; s <= n; s++) pre2[s] = line[s - 1] !== FIL && pre2[s - 1] ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const b = clue[j - 1];
    for (let s = 1; s <= n; s++) {
      let v = 0;
      if (line[s - 1] !== FIL && pre2[j * W + s - 1]) v = 1;
      else if (s >= b && noEmpty(s - b, s) && pre[(j - 1) * W + s - b]) v = 1;
      pre2[j * W + s] = v;
    }
  }
  suf2[k * W + n] = 1;
  for (let s = n - 1; s >= 0; s--) suf2[k * W + s] = line[s] !== FIL && suf2[k * W + s + 1] ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const b = clue[j];
    for (let s = n; s >= 0; s--) {
      let v = 0;
      if (s < n && line[s] !== FIL && suf2[j * W + s + 1]) v = 1;
      else if (s + b <= n && noEmpty(s, s + b) && suf[(j + 1) * W + s + b]) v = 1;
      suf2[j * W + s] = v;
    }
  }

  if (!pre2[k * W + n]) return -1;

  canFill.fill(0);
  canEmpty.fill(0);
  for (let j = 0; j < k; j++) {
    const b = clue[j];
    for (let e = 0; e + b <= n; e++) {
      if (pre[j * W + e] && noEmpty(e, e + b) && suf[(j + 1) * W + e + b]) {
        for (let i = e; i < e + b; i++) canFill[i] = 1;
      }
    }
  }

  for (let j = 0; j <= k; j++) {
    for (let i = 0; i < n; i++) {
      if (pre2[j * W + i] && suf2[j * W + i + 1]) canEmpty[i] = 1;
    }
  }
  if (k === 0) for (let i = 0; i < n; i++) canEmpty[i] = 1;

  let changed = 0;
  for (let i = 0; i < n; i++) {
    if (line[i] !== UNK) continue;
    if (canFill[i] && !canEmpty[i]) { out[i] = FIL; changed = 1; }
    else if (canEmpty[i] && !canFill[i]) { out[i] = EMP; changed = 1; }
    else if (!canFill[i] && !canEmpty[i]) return -1;
  }
  return changed;
}

function cntP(line: Int8Array, clue: number[], cap: number): number {
  const n = line.length, k = clue.length;
  for (let i = 0; i < n; i++) emp[i + 1] = emp[i] + (line[i] === EMP ? 1 : 0);
  const noEmpty = (a: number, b: number) => emp[b] - emp[a] === 0;
  const add = (a: number, b: number) => { const s = a + b; return s > cap ? cap + 1 : s; };
  const at = (j: number, s: number) => cntS[j * W + s];
  const set = (j: number, s: number, v: number) => { cntS[j * W + s] = v; };

  set(0, 0, 1);
  for (let s = 1; s <= n; s++) set(0, s, line[s - 1] !== FIL ? at(0, s - 1) : 0);
  for (let j = 1; j <= k; j++) {
    const b = clue[j - 1];
    for (let s = 1; s <= n; s++) {
      let v = 0;
      if (line[s - 1] !== FIL) {
        v = add(v, at(j, s - 1));
        if (s - 1 >= b && noEmpty(s - 1 - b, s - 1)) v = add(v, at(j - 1, s - 1 - b));
      }
      set(j, s, v);
    }
  }
  let total = at(k, n);
  if (k > 0) {
    const b = clue[k - 1];
    if (noEmpty(n - b, n)) total = add(total, at(k - 1, n - b));
  }
  return total;
}

function enumP(line: Int8Array, clue: number[], limit: number): Int8Array[] {
  const n = line.length, k = clue.length;
  const out: Int8Array[] = [];
  const cur = new Int8Array(n).fill(EMP);
  const memo = new Map<string, boolean>();
  const fits = (j: number, s: number): boolean => {
    const key = j + ',' + s;
    const m = memo.get(key);
    if (m !== undefined) return m;
    let ok = false;
    if (j === k) {
      ok = true;
      for (let i = s; i < n; i++) if (line[i] === FIL) { ok = false; break; }
    } else {
      const b = clue[j];
      for (let e = s; e + b <= n && !ok; e++) {
        let good = true;
        for (let i = e; i < e + b; i++) if (line[i] === EMP) { good = false; break; }
        if (!good) continue;
        if (e + b < n && line[e + b] === FIL) continue;
        let preOk = true;
        for (let i = s; i < e; i++) if (line[i] === FIL) { preOk = false; break; }
        if (!preOk) break;
        if (fits(j + 1, e + b + 1)) ok = true;
      }
    }
    memo.set(key, ok);
    return ok;
  };
  const rec = (j: number, s: number): void => {
    if (out.length >= limit) return;
    if (j === k) {
      for (let i = s; i < n; i++) if (line[i] === FIL) return;
      for (let i = s; i < n; i++) cur[i] = EMP;
      out.push(cur.slice());
      return;
    }
    const b = clue[j];
    for (let e = s; e + b <= n; e++) {
      let good = true;
      for (let i = e; i < e + b; i++) if (line[i] === EMP) { good = false; break; }
      if (!good) continue;
      if (e + b < n && line[e + b] === FIL) continue;
      let preOk = true;
      for (let i = s; i < e; i++) if (line[i] === FIL) { preOk = false; break; }
      if (!preOk) break;
      for (let i = s; i < e; i++) cur[i] = EMP;
      for (let i = e; i < e + b; i++) cur[i] = FIL;
      if (e + b < n) cur[e + b] = EMP;
      if (fits(j + 1, e + b + 1)) rec(j + 1, e + b + 1);
      if (out.length >= limit) return;
    }
  };
  if (fits(0, 0)) rec(0, 0);
  return out;
}

function prop(p: Puzzle, g: Int8Array, seedR: number[] | null = null, seedC: number[] | null = null, changed: number[] | null = null): number {
  const { w, h } = p;
  const rowDirty = new Uint8Array(h);
  const colDirty = new Uint8Array(w);
  if (seedR === null) { rowDirty.fill(1); colDirty.fill(1); }
  else { for (const y of seedR) rowDirty[y] = 1; for (const x of seedC!) colDirty[x] = 1; }
  const line = new Int8Array(Math.max(w, h));
  const out = new Int8Array(Math.max(w, h));
  let unknown = 0;
  for (let i = 0; i < g.length; i++) if (g[i] === UNK) unknown++;
  for (;;) {
    let moved = 0;
    for (let y = 0; y < h; y++) {
      if (!rowDirty[y]) continue;
      rowDirty[y] = 0;
      for (let x = 0; x < w; x++) line[x] = g[y * w + x];
      out.set(line.subarray(0, w));
      const r = solL(line.subarray(0, w), p.rows[y], out.subarray(0, w));
      if (r < 0) return -1;
      if (r > 0) {
        moved = 1;
        for (let x = 0; x < w; x++) {
          if (g[y * w + x] === UNK && out[x] !== UNK) {
            g[y * w + x] = out[x];
            unknown--;
            colDirty[x] = 1;
            if (changed) changed.push(y * w + x);
          }
        }
      }
    }
    for (let x = 0; x < w; x++) {
      if (!colDirty[x]) continue;
      colDirty[x] = 0;
      for (let y = 0; y < h; y++) line[y] = g[y * w + x];
      out.set(line.subarray(0, h));
      const r = solL(line.subarray(0, h), p.cols[x], out.subarray(0, h));
      if (r < 0) return -1;
      if (r > 0) {
        moved = 1;
        for (let y = 0; y < h; y++) {
          if (g[y * w + x] === UNK && out[y] !== UNK) {
            g[y * w + x] = out[y];
            unknown--;
            rowDirty[y] = 1;
            if (changed) changed.push(y * w + x);
          }
        }
      }
    }
    if (unknown === 0) {

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) line[x] = g[y * w + x];
        out.set(line.subarray(0, w));
        if (solL(line.subarray(0, w), p.rows[y], out.subarray(0, w)) < 0) return -1;
      }
      for (let x = 0; x < w; x++) {
        for (let y = 0; y < h; y++) line[y] = g[y * w + x];
        out.set(line.subarray(0, h));
        if (solL(line.subarray(0, h), p.cols[x], out.subarray(0, h)) < 0) return -1;
      }
      return 1;
    }
    if (!moved) return 0;
  }
}

function probe(p: Puzzle, g: Int8Array, cells: number[], maxTrials = 0): number {
  let settled = 0;
  let trials = 0;
  const chA: number[] = [];
  const chB: number[] = [];
  for (const i of cells) {
    if (g[i] !== UNK) continue;
    if (maxTrials > 0 && trials >= maxTrials) break;
    const y = Math.floor(i / p.w), x = i % p.w;

    const tA = g.slice();
    tA[i] = FIL;
    chA.length = 0;
    trials++;
    const rA = prop(p, tA, [y], [x], chA);
    if (maxTrials > 0 && trials >= maxTrials) {

      if (rA < 0) { g[i] = EMP; settled++; }
      break;
    }

    const tB = g.slice();
    tB[i] = EMP;
    chB.length = 0;
    trials++;
    const rB = prop(p, tB, [y], [x], chB);
    if (rA === 1) { g.set(tA); return 1; }
    if (rB === 1) { g.set(tB); return 1; }
    if (rA < 0 && rB < 0) return -1;
    if (rA < 0) { g.set(tB); settled++; continue; }
    if (rB < 0) { g.set(tA); settled++; continue; }

    for (const j of chA) {
      if (g[j] === UNK && tB[j] !== UNK && tA[j] === tB[j]) { g[j] = tA[j]; settled++; }
    }
    for (const j of chB) {
      if (g[j] === UNK && tA[j] !== UNK && tA[j] === tB[j]) { g[j] = tA[j]; settled++; }
    }
  }
  return settled > 0 ? 2 : 0;
}

function pickL(p: Puzzle, g: Int8Array): { isRow: boolean; idx: number; count: number } {
  const { w, h } = p;
  const line = new Int8Array(Math.max(w, h));
  let bestCount = 1 << 30, bestIsRow = true, bestIdx = -1;
  for (let y = 0; y < h; y++) {
    let unk = 0;
    for (let x = 0; x < w; x++) if (g[y * w + x] === UNK) unk++;
    if (!unk) continue;
    for (let x = 0; x < w; x++) line[x] = g[y * w + x];
    const c = cntP(line.subarray(0, w), p.rows[y], PCAP);
    if (c < bestCount) { bestCount = c; bestIsRow = true; bestIdx = y; }
  }
  for (let x = 0; x < w; x++) {
    let unk = 0;
    for (let y = 0; y < h; y++) if (g[y * w + x] === UNK) unk++;
    if (!unk) continue;
    for (let y = 0; y < h; y++) line[y] = g[y * w + x];
    const c = cntP(line.subarray(0, h), p.cols[x], PCAP);
    if (c < bestCount) { bestCount = c; bestIsRow = false; bestIdx = x; }
  }
  return { isRow: bestIsRow, idx: bestIdx, count: bestCount };
}

function search(p: Puzzle, g: Int8Array, depth: number, seedR: number[] | null = null, seedC: number[] | null = null): boolean {
  if (++nodes > NLIM) return false;
  const r = prop(p, g, seedR, seedC);
  if (r === 1) return true;
  if (r < 0) return false;
  const { w, h } = p;

  const pick = pickL(p, g);
  if (pick.idx < 0) return false;
  if (depth === 0) {

    const order: number[] = [];
    const seen = new Uint8Array(w * h);
    const rows: { idx: number; count: number }[] = [];
    const line = new Int8Array(Math.max(w, h));
    for (let y = 0; y < h; y++) {
      let unk = 0;
      for (let x = 0; x < w; x++) if (g[y * w + x] === UNK) unk++;
      if (!unk) continue;
      for (let x = 0; x < w; x++) line[x] = g[y * w + x];
      rows.push({ idx: y, count: cntP(line.subarray(0, w), p.rows[y], PCAP) });
    }
    rows.sort((a, b) => a.count - b.count);
    for (const row of rows) {
      for (let x = 0; x < w; x++) {
        const pos = row.idx * w + x;
        if (g[pos] === UNK && !seen[pos]) { seen[pos] = 1; order.push(pos); }
      }
    }
    for (let x = 0; x < w; x++) {
      let unk = 0;
      for (let y = 0; y < h; y++) if (g[y * w + x] === UNK) unk++;
      if (!unk) continue;
      for (let y = 0; y < h; y++) {
        const pos = y * w + x;
        if (g[pos] === UNK && !seen[pos]) { seen[pos] = 1; order.push(pos); }
      }
    }

    for (;;) {
      const before = g.filter((v) => v === 0).length;
      const pr = probe(p, g, order);
      if (pr === 1) return true;
      if (pr < 0) return false;
      if (pr === 0) break;
      const settled = before - g.filter((v) => v === 0).length;
      const r2 = prop(p, g);
      if (r2 === 1) return true;
      if (r2 < 0) return false;
      if (settled * 100 < before) break;
    }

  }

  const pick2 = pickL(p, g);
  if (pick2.idx < 0) return false;
  const len2 = pick2.isRow ? w : h;
  const line2 = new Int8Array(len2);
  for (let i = 0; i < len2; i++) line2[i] = pick2.isRow ? g[pick2.idx * w + i] : g[i * w + pick2.idx];
  if (pick2.count <= BPL) {
    const placements = enumP(line2, pick2.isRow ? p.rows[pick2.idx] : p.cols[pick2.idx], BPL);
    for (const pl of placements) {
      const t = g.slice();
      const changed: number[] = [];
      for (let i = 0; i < len2; i++) {
        if (pick2.isRow) { if (t[pick2.idx * w + i] !== pl[i]) changed.push(i); t[pick2.idx * w + i] = pl[i]; }
        else { if (t[i * w + pick2.idx] !== pl[i]) changed.push(i); t[i * w + pick2.idx] = pl[i]; }
      }
      const sR = pick2.isRow ? [pick2.idx] : changed;
      const sC = pick2.isRow ? changed : [pick2.idx];
      if (search(p, t, depth + 1, sR, sC)) { g.set(t); return true; }
      if (nodes > NLIM) return false;
    }
    return false;
  }

  let cell = -1;
  for (let i = 0; i < len2; i++) if (line2[i] === UNK) { cell = i; break; }
  for (const v of [FIL, EMP]) {
    const t = g.slice();
    if (pick2.isRow) t[pick2.idx * w + cell] = v;
    else t[cell * w + pick2.idx] = v;
    const sR = pick2.isRow ? [pick2.idx] : [cell];
    const sC = pick2.isRow ? [cell] : [pick2.idx];
    if (search(p, t, depth + 1, sR, sC)) { g.set(t); return true; }
    if (nodes > NLIM) return false;
  }
  return false;
}

function solveP(p: Puzzle): Int8Array {
  nodes = 0;
  const g = new Int8Array(p.w * p.h);
  search(p, g, 0);

  for (let i = 0; i < g.length; i++) if (g[i] === UNK) g[i] = EMP;
  return g;
}

function gridT(p: Puzzle, g: Int8Array): string {
  const rows: string[] = [];
  for (let y = 0; y < p.h; y++) {
    let s = '';
    for (let x = 0; x < p.w; x++) s += g[y * p.w + x] === FIL ? '#' : '.';
    rows.push(s);
  }
  return rows.join('\n') + '\n';
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const p = parseP(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const g = solveP(p);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridT(p, g));
}
