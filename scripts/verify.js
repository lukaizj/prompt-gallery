#!/usr/bin/env node
/**
 * 全库完整性校验：
 *   - data/works.json 7531 条、id 唯一、seq 连续 1..7531
 *   - category / subcategory 均来自 data/categories.json
 *   - items/<id>.json 与 works 一致、.txt 与 prompt 一致
 *   - 主图 7531、缩略图 7531 存在且非空；extraImages 存在性统计
 *   - 随机抽样图片 magic 与声明扩展名一致
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const works = require(path.join(ROOT, 'data', 'works.json'));
const cats = require(path.join(ROOT, 'data', 'categories.json'));

const bad = [];
const ids = new Set();
const seenSeq = new Set();
const catNames = new Set(cats.categories.map((c) => c.name));
const subNames = new Set(cats.categories.flatMap((c) => (c.subcategories || []).map((s) => c.name + '/' + s.name)));

const hasOriginals = works.length > 0 && fs.existsSync(path.join(ROOT, works[0].image));
let extraAll = 0, extraMissing = 0;
for (const w of works) {
  if (ids.has(w.id)) bad.push('dup id ' + w.id); ids.add(w.id);
  if (seenSeq.has(w.seq)) bad.push('dup seq ' + w.seq); seenSeq.add(w.seq);
  if (!catNames.has(w.category)) bad.push('bad cat ' + w.id + ' ' + w.category);
  if (!subNames.has(w.category + '/' + w.subcategory)) bad.push('bad subcat ' + w.id + ' ' + w.subcategory);
  if (hasOriginals && (!fs.existsSync(path.join(ROOT, w.image)) || fs.statSync(path.join(ROOT, w.image)).size < 500)) bad.push('no image ' + w.id);
  if (!fs.existsSync(path.join(ROOT, w.thumb)) || fs.statSync(path.join(ROOT, w.thumb)).size < 500) bad.push('no thumb ' + w.id);
  const jf = path.join(ROOT, 'items', w.id + '.json');
  if (!fs.existsSync(jf)) bad.push('no item ' + w.id);
  else { const it = JSON.parse(fs.readFileSync(jf, 'utf8')); if (it.prompt !== w.prompt || it.category !== w.category || it.thumb !== w.thumb) bad.push('item mismatch ' + w.id); }
  for (const e of (w.extraImages || [])) { extraAll++; if (hasOriginals && !fs.existsSync(path.join(ROOT, e))) extraMissing++; }
}
for (let i = 1; i <= works.length; i++) if (!seenSeq.has(i)) bad.push('seq gap ' + i);

let sniff = {};
const sniffList = hasOriginals ? works.filter((_, i) => i % 500 === 0) : [];
for (const w of sniffList) {
  const b = Buffer.alloc(12); const fd = fs.openSync(path.join(ROOT, w.image), 'r'); fs.readSync(fd, b, 0, 12, 0); fs.closeSync(fd);
  const m = b[0] === 0x89 ? 'png' : b[0] === 0xff ? 'jpg' : (b.slice(0,4).toString() === 'RIFF' ? 'webp' : '?');
  const exp = w.image.split('.').pop().replace('jpeg', 'jpg');
  if (m !== exp) bad.push('magic ' + w.id);
  sniff[m] = (sniff[m] || 0) + 1;
}
const sum = cats.categories.reduce((a, c) => a + c.count, 0);
if (sum !== works.length) bad.push('categories sum ' + sum);
console.log('works', works.length, 'unique ids', ids.size, 'categories', cats.categories.length, hasOriginals ? '(with originals)' : '(thumbs-only clone)');

console.log('extraImages', extraAll, 'missing', extraMissing, '(expected 189 missing)');
console.log('magic sample', sniff);
console.log('category counts:', cats.categories.map((c) => c.name + ' ' + c.count).join(' · '));
console.log(bad.length ? 'PROBLEMS ' + bad.length + '\n' + bad.slice(0, 30).join('\n') : 'ALL OK');
process.exitCode = bad.length ? 1 : 0;
