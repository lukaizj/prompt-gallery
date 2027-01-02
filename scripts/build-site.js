#!/usr/bin/env node
/**
 * 生成统一静态画廊 site/：
 *   site/index.html        页面（分类索引、标签、搜索、随机翻牌、多图详情）
 *   site/works.js          紧凑编码的索引（启动时还原为 window.PG_WORKS / PG_CATEGORIES / PG_PROMPT_SHARDS）
 *   site/prompts/<slug>.json 按分类分片的提示词 JSON（搜索时并发按需拉取）
 *   data/by-category/*.json  按分类拆分的完整数据
 *
 * 数据：data/works.json、data/categories.json、data/facets.json
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const shortHash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);

const ROOT = path.resolve(__dirname, '..');
const curatedWorks = require(path.join(ROOT, 'data', 'works.json'));
const cats = require(path.join(ROOT, 'data', 'categories.json'));
const facets = require(path.join(ROOT, 'data', 'facets.json'));
const SEXY_CATEGORY = '性感写真';
const RELEASE_TAG = 'originals-2026-12-24';

// 读取拆分后的 OpenNana 分片数据（若存在）
const opennanaIndexPath = path.join(ROOT, 'data', 'opennana', 'index.json');
let openWorks = [];
if (fs.existsSync(opennanaIndexPath)) {
  const openIdx = JSON.parse(fs.readFileSync(opennanaIndexPath, 'utf8'));
  for (const part of (openIdx.parts || [])) {
    const pFile = path.join(ROOT, 'data', 'opennana', part.file);
    if (fs.existsSync(pFile)) openWorks = openWorks.concat(JSON.parse(fs.readFileSync(pFile, 'utf8')));
  }
}
const allWorks = curatedWorks.concat(openWorks);

const CAT_SLUG = {
  '人像写真':'portrait', '动漫二次元':'anime', '海报设计':'poster', '性感写真':'sexy', '随手拍':'snapshot',
  '插画艺术':'illustration', '其他':'other', '产品电商':'product', '车辆机械':'vehicle', '游戏':'game',
  '建筑空间':'architecture', '画风图鉴':'styles', '自然风景':'landscape', '修图编辑':'editing'
};
const SHARD_MAX = 800;

const dictIndex = (list, map, val) => {
  if (!val) return -1;
  let idx = map.get(val);
  if (idx === undefined) { idx = list.length; list.push(val); map.set(val, idx); }
  return idx;
};
const catList = cats.categories.map((c) => c.name);
const catMap = new Map(catList.map((name, i) => [name, i]));

function computeFacetsFor(w, facetKeyList, facetKeyMap) {
  if (w.category !== SEXY_CATEGORY) return null;
  const text = [w.title, w.prompt, w.category, w.subcategory, w.keywords || ''].filter(Boolean).join(' ').toLocaleLowerCase();
  const keys = [];
  for (const facet of facets) {
    for (const tag of facet.tags) {
      if (tag.terms.some((term) => text.includes(term.toLocaleLowerCase()))) {
        keys.push(dictIndex(facetKeyList, facetKeyMap, facet.key + ':' + tag.key));
      }
    }
  }
  return keys.length ? keys : null;
}

// 规划提示词分片：精选原库与 OpenNana 分开分片，支持按来源过滤搜索分片
const shardSlugByWorkId = new Map();
const shardPlan = [];
for (const c of cats.categories) {
  const slugBase = CAT_SLUG[c.name] || 'cat';
  const curItems = curatedWorks.filter((w) => w.category === c.name && w.prompt && w.prompt.trim());
  if (curItems.length) {
    const parts = Math.max(1, Math.ceil(curItems.length / SHARD_MAX));
    for (let i = 0; i < parts; i++) {
      const part = curItems.slice(i * SHARD_MAX, (i + 1) * SHARD_MAX);
      const slug = parts > 1 ? slugBase + '-' + (i + 1) : slugBase;
      for (const w of part) shardSlugByWorkId.set(w.id, slug);
      shardPlan.push({ slug, cat: c.name, count: part.length, source: 'curated', part });
    }
  }
  const onItems = openWorks.filter((w) => w.category === c.name && w.prompt && w.prompt.trim());
  if (onItems.length) {
    const parts = Math.max(1, Math.ceil(onItems.length / SHARD_MAX));
    for (let i = 0; i < parts; i++) {
      const part = onItems.slice(i * SHARD_MAX, (i + 1) * SHARD_MAX);
      const slug = parts > 1 ? 'on-' + slugBase + '-' + (i + 1) : 'on-' + slugBase;
      for (const w of part) shardSlugByWorkId.set(w.id, slug);
      shardPlan.push({ slug, cat: c.name, count: part.length, source: 'opennana', part });
    }
  }
}

// 1) 首屏轻量包 site/works.js（仅含精选原库 7,563 条，保持 ~525 KB gzip 秒开）
const subList = [], subMap = new Map();
const modelList = [], modelMap = new Map();
const imgExtList = [], imgExtMap = new Map();
const thumbExtList = [], thumbExtMap = new Map();
const facetKeyList = [], facetKeyMap = new Map();

const compactCuratedRows = curatedWorks.map((w) => {
  const promptStr = String(w.prompt || '');
  const hasPrompt = !!promptStr.trim();
  const promptLen = hasPrompt ? promptStr.length : 0;
  const excerpt = hasPrompt ? promptStr.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  const imgExt = w.image.startsWith('images/' + w.id + '.') ? w.image.slice(('images/' + w.id).length) : w.image;
  const thumbExt = w.thumb.startsWith('images/thumbs/' + w.id + '.') ? w.thumb.slice(('images/thumbs/' + w.id).length) : w.thumb;
  const extras = Array.isArray(w.extraImages) && w.extraImages.length
    ? w.extraImages.map((e) => (e.startsWith('images/extra/') ? e.slice('images/extra/'.length) : e))
    : null;
  const facetIdxs = computeFacetsFor(w, facetKeyList, facetKeyMap);
  const styleMeta = (w.titleEn || (w.keys && w.keys.length) || (w.colors && w.colors.length) || w.note)
    ? [w.titleEn || '', Array.isArray(w.keys) ? w.keys : [], Array.isArray(w.colors) ? w.colors : [], w.note || '']
    : null;
  const row = [
    w.id,
    w.title || '',
    dictIndex(catList, catMap, w.category),
    dictIndex(subList, subMap, w.subcategory),
    w.width || 0,
    w.height || 0,
    dictIndex(imgExtList, imgExtMap, imgExt),
    dictIndex(thumbExtList, thumbExtMap, thumbExt),
    promptLen,
    excerpt || null,
    w.model ? dictIndex(modelList, modelMap, w.model) : null,
    w.date || null,
    w.likes !== undefined ? w.likes : null,
    extras,
    facetIdxs,
    styleMeta,
  ];
  while (row.length > 9 && row[row.length - 1] === null) row.pop();
  return row;
});

// 2) 后台异步扩展包 site/works-opennana.json（URL 公共前缀表 + 字典压缩，不阻塞首屏）
const URL_PREFIXES = [
  'https://lukaizj.github.io/prompt-gallery-media/t/',
];
function packUrl(url) {
  const s = String(url || '');
  for (let i = 0; i < URL_PREFIXES.length; i++) {
    if (s.startsWith(URL_PREFIXES[i])) return [i, s.slice(URL_PREFIXES[i].length)];
  }
  return [-1, s];
}
const onSubList = [], onSubMap = new Map();
const onModelList = [], onModelMap = new Map();
const onShardList = [], onShardMap = new Map();
const onFacetList = [], onFacetMap = new Map();

const compactOpenRows = openWorks.map((w) => {
  const promptStr = String(w.prompt || '');
  const promptLen = promptStr.trim() ? promptStr.length : 0;
  const excerpt = promptLen ? promptStr.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
  const [ip, isuf] = packUrl(w.image);
  const sameThumb = w.thumb === w.image;
  const [tp, tsuf] = sameThumb ? [null, null] : packUrl(w.thumb);
  const facetIdxs = computeFacetsFor(w, onFacetList, onFacetMap);
  const row = [
    String(w.id).replace(/^on-/, ''),
    w.seq,
    w.title || '',
    dictIndex(catList, catMap, w.category),
    dictIndex(onSubList, onSubMap, w.subcategory),
    w.width || 0,
    w.height || 0,
    ip,
    isuf,
    tp,
    tsuf,
    promptLen,
    dictIndex(onShardList, onShardMap, shardSlugByWorkId.get(w.id) || ''),
    excerpt || null,
    w.model ? dictIndex(onModelList, onModelMap, w.model) : null,
    w.date || null,
    w.likes !== undefined ? w.likes : null,
    w.keywords || null,
    facetIdxs,
  ];
  while (row.length > 13 && row[row.length - 1] === null) row.pop();
  return row;
});

let openHash = '';
if (openWorks.length) {
  const openPayload = {
    p: URL_PREFIXES,
    c: catList,
    s: onSubList,
    m: onModelList,
    sh: onShardList,
    f: onFacetList,
    r: compactOpenRows,
  };
  const openJsonStr = JSON.stringify(openPayload);
  openHash = shortHash(openJsonStr);
  fs.writeFileSync(path.join(ROOT, 'site', 'works-opennana.json'), openJsonStr);
} else {
  const oldOn = path.join(ROOT, 'site', 'works-opennana.json');
  if (fs.existsSync(oldOn)) fs.unlinkSync(oldOn);
}

const promptsDir = path.join(ROOT, 'site', 'prompts');
fs.rmSync(promptsDir, { recursive: true, force: true });
fs.mkdirSync(promptsDir, { recursive: true });
const shards = [];
const promptDigest = crypto.createHash('sha256');
for (const plan of shardPlan) {
  const map = {};
  for (const w of plan.part) map[w.id] = w.prompt;
  const raw = JSON.stringify(map) + '\n';
  promptDigest.update(plan.slug).update(raw);
  fs.writeFileSync(path.join(promptsDir, plan.slug + '.json'), raw);
  shards.push({ slug: plan.slug, cat: plan.cat, count: plan.count, source: plan.source });
}
const promptsHash = promptDigest.digest('hex').slice(0, 10);
const oldPrompts = path.join(ROOT, 'site', 'prompts.js');
if (fs.existsSync(oldPrompts)) fs.unlinkSync(oldPrompts);

// 按分类拆分的精选原库完整数据（保持单文件轻量，OpenNana 另存 data/opennana/）
const byCatDir = path.join(ROOT, 'data', 'by-category');
fs.rmSync(byCatDir, { recursive: true, force: true });
fs.mkdirSync(byCatDir, { recursive: true });
const catIndex = [];
for (const c of cats.categories) {
  const list = curatedWorks.filter((w) => w.category === c.name);
  if (!list.length) continue;
  const slug = CAT_SLUG[c.name];
  fs.writeFileSync(path.join(byCatDir, slug + '.json'), JSON.stringify(list) + '\n');
  catIndex.push({ name: c.name, slug, count: list.length, file: slug + '.json' });
}
fs.writeFileSync(path.join(byCatDir, 'index.json'), JSON.stringify(catIndex, null, 1) + '\n');

const packed = {
  c: catList,
  s: subList,
  m: modelList,
  ie: imgExtList,
  te: thumbExtList,
  f: facetKeyList,
  r: compactCuratedRows,
};
const openModelTotals = new Map();
for (const w of allWorks) {
  if (w.model) openModelTotals.set(w.model, (openModelTotals.get(w.model) || 0) + 1);
}
const precomputedModels = Array.from(openModelTotals, ([name, count]) => ({ name, count }))
  .sort((a, b) => b.count - a.count);

const datedList = allWorks.map((w) => w.date).filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
const latestDate = datedList.length ? datedList[datedList.length - 1] : '';
const recentCount = latestDate ? allWorks.filter((w) => w.date === latestDate).length : 0;

const worksJs =
  '(function(d){\n' +
  'var c=d.c,s=d.s,m=d.m,ie=d.ie,te=d.te,fk=d.f,r=d.r,out=new Array(r.length);\n' +
  'for(var i=0;i<r.length;i++){\n' +
  'var x=r[i],id=x[0],ix=ie[x[6]],tx=te[x[7]],pl=x[8];\n' +
  'var o={id:id,seq:i+1,title:x[1],category:c[x[2]]||"",subcategory:s[x[3]]||"",width:x[4],height:x[5],' +
  'image:ix[0]==="."?"images/"+id+ix:ix,thumb:tx[0]==="."?"images/thumbs/"+id+tx:tx,hasPrompt:pl>0,promptLen:pl,source:"curated"};\n' +
  'if(x[9])o.excerpt=x[9];\n' +
  'if(x[10]!=null)o.model=m[x[10]];\n' +
  'if(x[11])o.date=x[11];\n' +
  'if(x[12]!=null)o.likes=x[12];\n' +
  'if(x[13]){var ex=x[13],ea=new Array(ex.length);for(var j=0;j<ex.length;j++)ea[j]=ex[j].indexOf("/")>=0?ex[j]:"images/extra/"+ex[j];o.extraImages=ea;}\n' +
  'if(x[14]){var fi=x[14],fa=new Array(fi.length);for(var k=0;k<fi.length;k++)fa[k]=fk[fi[k]];o.facets=fa;}\n' +
  'if(x[15]){var sm=x[15];if(sm[0])o.titleEn=sm[0];if(sm[1]&&sm[1].length)o.keys=sm[1];if(sm[2]&&sm[2].length)o.colors=sm[2];if(sm[3])o.note=sm[3];}\n' +
  'out[i]=o;\n' +
  '}\n' +
  'window.PG_WORKS=out;\n' +
  '})(' + JSON.stringify(packed) + ');\n' +
  'window.PG_CATEGORIES=' + JSON.stringify(cats.categories) + ';\n' +
  'window.PG_PROMPT_SHARDS=' + JSON.stringify(shards) + ';\n' +
  'window.PG_PROMPTS_VER=' + JSON.stringify(promptsHash) + ';\n' +
  'window.PG_RECENT=' + JSON.stringify(latestDate ? { date: latestDate, count: recentCount } : null) + ';\n' +
  'window.PG_OPENNANA=' + JSON.stringify(openWorks.length ? { file: 'works-opennana.json', v: openHash, count: openWorks.length, total: allWorks.length, models: precomputedModels } : null) + ';\n';

const worksHash = shortHash(worksJs);
fs.writeFileSync(path.join(ROOT, 'site', 'works.js'), worksJs);

// 轻量只缓存带内容哈希 ?v= 的 works.js（绝不拦截 HTML，确保主页面每次更新即时生效）
const swJs = `const CACHE_NAME = 'pg-static-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;
  if (!/\\/works\\.js$/.test(u.pathname) || !u.searchParams.get('v')) return;
  e.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            cache.keys().then((keys) => keys.forEach((k) => {
              if (/\\/works\\.js/.test(new URL(k.url).pathname) && k.url !== req.url) cache.delete(k);
            }));
            cache.put(req, res.clone()).catch(() => {});
          }
          return res;
        });
      })
    )
  );
});
`;
fs.writeFileSync(path.join(ROOT, 'site', 'sw.js'), swJs);

const totalFormatted = allWorks.length.toLocaleString('en-US');

let html = String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="奇点造物所 Prompt Gallery · __PG_TOTAL__ 张 AI 图像与可复制提示词合集，支持分类、标签、搜索和随机翻牌。">
<meta name="theme-color" content="#0d0c0b">
<title>Prompt Gallery · 奇点造物所</title>
<link rel="icon" href="../assets/singularity-mark.png" type="image/png">
<link rel="preload" href="works.js?v=__PG_WORKS_VER__" as="script">
<style>
:root{
  --bg: oklch(0.145 0.006 75);
  --bg-2: oklch(0.17 0.006 75);
  --surface: oklch(0.205 0.007 75);
  --surface-2: oklch(0.245 0.008 75);
  --line: oklch(0.30 0.008 75);
  --line-2: oklch(0.40 0.008 75);
  --line-soft: oklch(0.245 0.007 75);
  --fg: oklch(0.955 0.008 85);
  --fg-2: oklch(0.80 0.008 85);
  --fg-3: oklch(0.68 0.008 85);
  --accent: oklch(0.80 0.075 80);
  --accent-2: oklch(0.89 0.045 82);
  --dark: oklch(0.16 0.01 75);
  --ok: oklch(0.82 0.10 145);
  --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif;
  --serif: "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, Georgia, "Songti SC", "STSong", "Noto Serif SC", serif;
  --mono: ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, "PingFang SC", monospace;
  --ease: cubic-bezier(.22,1,.36,1);
  --z-sticky: 30;
  --z-dialog: 60;
  --z-toast: 80;
}
*{box-sizing:border-box}
html{background:var(--bg);color-scheme:dark}
body{
  margin:0;min-height:100vh;overflow-x:hidden;color:var(--fg);font:14px/1.6 var(--sans);
  background:
    radial-gradient(900px 560px at 88% -8%, oklch(0.80 0.075 80 / .10), transparent 70%),
    radial-gradient(700px 500px at 8% 108%, oklch(0.80 0.075 80 / .05), transparent 70%),
    var(--bg);
}
body::before,body::after{content:"";position:fixed;pointer-events:none;border-radius:50%;border:1px solid oklch(0.80 0.075 80 / .10);z-index:0}
body::before{width:min(64vw,880px);aspect-ratio:1;right:-29vw;top:-30vw}
body::after{width:min(26vw,360px);aspect-ratio:1;right:-8vw;top:-11vw;border-color:oklch(0.80 0.075 80 / .14)}
::selection{background:var(--accent);color:var(--dark)}
button,input,select{font:inherit}
button{cursor:pointer}
[hidden]{display:none !important}
:focus-visible{outline:2px solid var(--accent-2);outline-offset:2px}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.skip{position:absolute;left:-999px;top:0;z-index:100;background:var(--accent);color:var(--dark);padding:8px 12px;border-radius:0 0 8px 0;text-decoration:none;font-size:13px}
.skip:focus{left:0}

/* ---------- singularity entrance curtain ---------- */
.intro{
  position:fixed;inset:0;z-index:120;display:flex;align-items:center;justify-content:center;
  background:
    radial-gradient(700px 460px at 50% 44%, oklch(0.80 0.075 80 / .11), transparent 72%),
    var(--bg);
  transition:opacity .48s var(--ease),transform .54s var(--ease),visibility .54s;
  cursor:pointer;
}
.intro.is-out{opacity:0;transform:scale(1.028);visibility:hidden;pointer-events:none}
.intro-inner{display:flex;flex-direction:column;align-items:center;gap:16px;padding:24px;text-align:center}
.intro-orbit{position:relative;width:96px;height:96px;display:flex;align-items:center;justify-content:center;animation:introFade .48s var(--ease) both}
.intro-orbit::before,.intro-orbit::after{content:"";position:absolute;border-radius:50%;border:1px solid oklch(0.80 0.075 80 / .20)}
.intro-orbit::before{inset:0;border-top-color:var(--accent);border-right-color:oklch(0.80 0.075 80 / .42);animation:introSpin 2.6s linear infinite}
.intro-orbit::after{inset:12px;border-bottom-color:var(--accent-2);border-left-color:oklch(0.80 0.075 80 / .32);animation:introSpin 4.2s linear infinite reverse}
.intro-orbit img{width:42px;height:44px;object-fit:contain;border-radius:9px;animation:introPulse 1.8s ease-in-out infinite alternate}
.intro-title{margin:4px 0 0;font-family:var(--serif);font-size:clamp(2rem,5vw,3.1rem);font-weight:500;letter-spacing:-.02em;line-height:1;color:var(--fg);animation:introRise .55s var(--ease) .06s both}
.intro-title em{font-style:italic;font-weight:400;color:var(--accent)}
.intro-meta{font:10.5px/1 var(--mono);letter-spacing:.26em;color:var(--fg-3);animation:introRise .55s var(--ease) .14s both}
.intro-bar{position:relative;width:168px;height:1.5px;margin-top:6px;background:var(--line-soft);border-radius:999px;overflow:hidden;animation:introFade .4s ease .12s both}
.intro-bar::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent,var(--accent-2),var(--accent),transparent);transform:translateX(-100%);animation:introSweep 1.05s var(--ease) infinite}
@keyframes introSpin{to{transform:rotate(360deg)}}
@keyframes introPulse{from{opacity:.82;transform:scale(.97)}to{opacity:1;transform:scale(1.03)}}
@keyframes introFade{from{opacity:0}to{opacity:1}}
@keyframes introRise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes introSweep{0%{transform:translateX(-100%)}100%{transform:translateX(100%)}}

.shell{position:relative;z-index:1;display:grid;grid-template-columns:264px minmax(0,1fr);align-items:start;max-width:1760px;margin:0 auto;transition:opacity .42s var(--ease),transform .48s var(--ease)}
body.is-entering .shell{opacity:.12;transform:translateY(8px)}

/* ---------- sidebar ---------- */
.side{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;padding:24px 16px 18px 20px;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:var(--line) transparent;background:linear-gradient(180deg, oklch(0.168 0.006 75), oklch(0.145 0.006 75));border-right:1px solid var(--line-soft)}
.side::-webkit-scrollbar{width:4px}
.side::-webkit-scrollbar-track{background:transparent}
.side::-webkit-scrollbar-thumb{background:var(--line);border-radius:999px}
.brand{display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit;margin:0 0 24px;padding:0 6px}
.brand img{width:40px;height:42px;object-fit:contain;background:oklch(0.10 0.004 75);border-radius:9px;flex:0 0 auto}
.brand-cn{font-family:var(--serif);font-size:18px;font-weight:500;letter-spacing:.14em;line-height:1.25;color:var(--fg)}
.brand-en{font-family:var(--mono);font-size:9px;letter-spacing:.28em;color:var(--accent);margin-top:3px}
.side-label{display:flex;justify-content:space-between;align-items:baseline;font:10.5px/1 var(--mono);letter-spacing:.14em;color:var(--fg-3);padding:0 10px 9px;border-bottom:1px solid var(--line-soft);margin-bottom:8px}
.side-label span{color:var(--accent)}
.cats{display:flex;flex-direction:column;gap:1px}
.tab{display:flex;align-items:center;gap:10px;width:100%;padding:7.5px 10px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--fg-2);font:inherit;font-size:13.5px;text-align:left;transition:background .18s var(--ease),color .18s var(--ease),border-color .18s var(--ease)}
.tab .dot{width:5px;height:5px;border-radius:50%;border:1px solid var(--line-2);flex:0 0 auto;transition:background .18s,border-color .18s,box-shadow .18s}
.tab .nm{flex:1;white-space:nowrap}
.tab .ct{font:11px/1 var(--mono);letter-spacing:.04em;color:var(--fg-3)}
.tab:hover{background:var(--surface);color:var(--fg)}
.tab.on{background:oklch(0.80 0.075 80 / .10);color:var(--fg);border-color:oklch(0.80 0.075 80 / .26)}
.tab.on .dot{background:var(--accent);border-color:var(--accent);box-shadow:0 0 8px oklch(0.80 0.075 80 / .6)}
.tab.on .ct{color:var(--accent)}
.side-foot{margin-top:auto;padding-top:18px;display:flex;justify-content:space-between;gap:10px;font:10px/1 var(--mono);letter-spacing:.1em;color:var(--fg-3);border-top:1px solid var(--line-soft)}

/* ---------- main ---------- */
.main{min-width:0;padding:0 clamp(20px,4vw,56px)}
.masthead{padding:clamp(36px,6.5vh,76px) 0 clamp(22px,4vh,42px)}
.mast-row{display:flex;justify-content:space-between;align-items:flex-end;gap:28px 40px;flex-wrap:wrap}
.mast-title{font-family:var(--serif);font-weight:500;font-size:clamp(2.9rem,6.3vw,5.6rem);line-height:.98;letter-spacing:-.02em;margin:0;color:var(--fg)}
.mast-title em{font-style:italic;font-weight:400;color:var(--accent)}
.mast-aside{max-width:390px;padding-bottom:6px}
.mast-sub{margin:0 0 14px;color:var(--fg-2);font-size:13px;line-height:1.85}
.mast-links{display:flex;gap:10px 15px;flex-wrap:wrap}
.mast-link{font:11px/1 var(--mono);letter-spacing:.08em;color:var(--fg-2);text-decoration:none;border:0;border-bottom:1px solid var(--line);background:none;padding:0 0 4px;transition:color .18s,border-color .18s}
.mast-link.is-accent{color:var(--accent-2);border-bottom-color:oklch(0.80 0.075 80 / .55)}
.mast-link span{display:inline-block;transition:transform .2s var(--ease)}
.mast-link:hover{color:var(--accent);border-color:var(--accent)}
.mast-link:hover span{transform:translate(2px,-2px)}
.side-dock{margin-top:16px;padding-top:14px;border-top:1px solid var(--line-soft);display:flex;flex-direction:column;gap:11px}
.side-dock-head{display:flex;justify-content:space-between;align-items:baseline;padding:0 6px 2px;font:9.5px/1 var(--mono);letter-spacing:.18em;color:var(--fg-3)}
.side-dock-head span:last-child{color:oklch(0.80 0.075 80 / .68)}
.dock-card{
  --glow:222,191,134;--c-accent:#e6c98e;--rim-hi:rgba(240,218,172,.38);--rim-lo:rgba(255,255,255,.06);
  position:relative;isolation:isolate;display:flex;flex-direction:column;gap:8px;width:100%;padding:13px 13px 12px;
  border-radius:14px;border:1px solid transparent;color:var(--fg);text-decoration:none;text-align:left;overflow:hidden;
  background:
    radial-gradient(115% 95% at 96% -8%,rgba(var(--glow),.17) 0%,rgba(var(--glow),.05) 38%,transparent 68%) padding-box,
    linear-gradient(160deg,#1c1b19 0%,#131211 58%,#0e0d0c 100%) padding-box,
    linear-gradient(145deg,var(--rim-hi) 0%,rgba(var(--glow),.16) 42%,var(--rim-lo) 100%) border-box;
  box-shadow:
    0 14px 28px -10px rgba(0,0,0,.84),
    0 6px 12px -4px rgba(0,0,0,.62),
    inset 0 1px 0 rgba(255,255,255,.14),
    inset 0 -1px 0 rgba(0,0,0,.35);
  transition:transform .28s var(--ease),box-shadow .28s var(--ease),filter .28s var(--ease);
}
.dock-card::after{
  content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;opacity:0;
  background:linear-gradient(118deg,transparent 24%,rgba(255,255,255,.09) 48%,transparent 72%);
  transform:translateX(-35%);transition:opacity .35s var(--ease),transform .55s var(--ease);
}
.dock-card:hover{
  transform:translateY(-4px) scale(1.012);
  box-shadow:
    0 22px 38px -10px rgba(0,0,0,.92),
    0 10px 22px -6px rgba(var(--glow),.24),
    inset 0 1px 0 rgba(255,255,255,.22),
    inset 0 -1px 0 rgba(0,0,0,.30);
}
.dock-card:hover::after{opacity:1;transform:translateX(35%)}
.dock-card:active{transform:translateY(-1px) scale(.998)}
.dock-top{display:flex;align-items:center;gap:8px}
.dock-ico{
  width:26px;height:26px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;
  background:linear-gradient(160deg,rgba(var(--glow),.22),rgba(var(--glow),.07));
  border:1px solid rgba(var(--glow),.32);color:var(--c-accent);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 4px 10px -2px rgba(0,0,0,.55);
}
.dock-title{flex:1;min-width:0;font-size:13px;font-weight:600;line-height:1.2;letter-spacing:.015em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f6f4ef}
.dock-tag{padding:2px 6px;border-radius:999px;font:9px/1.25 var(--mono);letter-spacing:.05em;white-space:nowrap;flex:0 0 auto;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.11);color:rgba(244,242,238,.66)}
.dock-desc{margin:0;font-size:11px;line-height:1.4;letter-spacing:.01em;color:rgba(235,232,226,.64);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dock-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px}
.dock-brand{font-size:11px;font-weight:600;color:var(--c-accent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.02em;opacity:.92}
.dock-go{
  display:inline-flex;align-items:center;gap:2px;padding:3.5px 9px;border-radius:999px;
  font-size:10.5px;font-weight:600;letter-spacing:.02em;white-space:nowrap;flex:0 0 auto;
  background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.13);color:#f3f0ea;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 2px 6px rgba(0,0,0,.35);
  transition:transform .22s var(--ease),background .22s,border-color .22s,color .22s,box-shadow .22s;
}
.dock-card:hover .dock-go{transform:translateX(2px)}
/* 1) 环球巴士 · 黑曜翡翠玻璃悬浮推广卡（GoingBus 官网 #01c6b4 品牌青绿 + 暗奢悬浮质感） */
.dock-card.is-bus{
  --glow:1,198,180;--c-accent:#5eead4;--rim-hi:rgba(94,234,212,.58);--rim-lo:rgba(1,198,180,.10);
  background:
    radial-gradient(125% 100% at 95% -12%,rgba(1,198,180,.30) 0%,rgba(1,198,180,.08) 42%,transparent 72%) padding-box,
    radial-gradient(circle at 86% 152%,transparent 48px,rgba(1,198,180,.13) 49px,transparent 50px 66px,rgba(1,198,180,.08) 67px,transparent 68px) padding-box,
    linear-gradient(160deg,#122422 0%,#0c1615 56%,#091010 100%) padding-box,
    linear-gradient(140deg,rgba(110,242,224,.62) 0%,rgba(1,198,180,.28) 44%,rgba(1,198,180,.08) 100%) border-box;
  box-shadow:
    0 16px 32px -10px rgba(0,0,0,.88),
    0 8px 20px -6px rgba(1,198,180,.18),
    inset 0 1px 0 rgba(167,249,237,.28),
    inset 0 -1px 0 rgba(0,0,0,.40);
}
.dock-card.is-bus:hover{
  box-shadow:
    0 24px 40px -10px rgba(0,0,0,.94),
    0 12px 28px -6px rgba(1,198,180,.34),
    inset 0 1px 0 rgba(167,249,237,.42),
    inset 0 -1px 0 rgba(0,0,0,.30);
}
.dock-card.is-bus .dock-ico{
  background:linear-gradient(155deg,#19d8c5,#009e8f);border-color:rgba(167,249,237,.48);color:#03221e;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 6px 14px -2px rgba(1,198,180,.42);
}
.dock-card.is-bus .dock-tag{background:rgba(1,198,180,.14);border-color:rgba(94,234,212,.34);color:#8ff3e4}
.dock-card.is-bus .dock-desc{color:rgba(204,244,237,.78)}
.dock-card.is-bus .dock-go{
  background:linear-gradient(180deg,#19d8c5 0%,#01b8a7 100%);border-color:rgba(167,249,237,.42);color:#03221e;font-weight:700;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 4px 14px -2px rgba(1,198,180,.48);
}
.dock-card.is-bus:hover .dock-go{background:linear-gradient(180deg,#33e6d4 0%,#09c8b6 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 6px 18px -2px rgba(1,198,180,.62)}
/* 2) 视频提示词画廊 · 深空冷钛银辉悬浮卡 */
.dock-card.is-video{
  --glow:165,180,252;--c-accent:#c7d2fe;--rim-hi:rgba(199,210,254,.36);--rim-lo:rgba(255,255,255,.05);
  background:
    radial-gradient(115% 95% at 96% -8%,rgba(148,163,255,.17) 0%,rgba(148,163,255,.05) 40%,transparent 70%) padding-box,
    linear-gradient(160deg,#191b22 0%,#121318 58%,#0d0e12 100%) padding-box,
    linear-gradient(145deg,rgba(199,210,254,.36) 0%,rgba(148,163,255,.14) 44%,rgba(255,255,255,.05) 100%) border-box;
}
.dock-card.is-video:hover .dock-go{background:rgba(165,180,252,.18);border-color:rgba(199,210,254,.44);color:#eef2ff}
/* 3) 奇点造物所 · 液态香槟黑金悬浮卡 */
.dock-card.is-gold{
  --glow:218,186,126;--c-accent:#ead19c;--rim-hi:rgba(238,212,160,.40);--rim-lo:rgba(255,255,255,.05);
  background:
    radial-gradient(115% 95% at 96% -8%,rgba(218,186,126,.18) 0%,rgba(218,186,126,.05) 40%,transparent 70%) padding-box,
    linear-gradient(160deg,#1e1b16 0%,#141210 58%,#0f0e0c 100%) padding-box,
    linear-gradient(145deg,rgba(238,212,160,.40) 0%,rgba(218,186,126,.16) 44%,rgba(255,255,255,.05) 100%) border-box;
}
.dock-card.is-gold:hover .dock-go{background:rgba(218,186,126,.20);border-color:rgba(238,212,160,.48);color:#fff4dc}
.ad-pill{display:inline-flex;align-items:center;padding:1.5px 6px;border-radius:999px;background:rgba(1,198,180,.14);border:1px solid rgba(94,234,212,.34);color:#8ff3e4;font:9px/1.3 var(--mono);letter-spacing:.05em;flex:0 0 auto}
.panel-contact{
  margin-top:14px;padding:11px 13px;width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;
  border:1px solid transparent;border-radius:12px;
  background:
    radial-gradient(110% 100% at 96% 0%,rgba(218,186,126,.14),transparent 65%) padding-box,
    linear-gradient(160deg,#1d1a15 0%,#141210 65%,#0f0e0c 100%) padding-box,
    linear-gradient(145deg,rgba(238,212,160,.34),rgba(255,255,255,.06)) border-box;
  box-shadow:0 10px 22px -8px rgba(0,0,0,.78),inset 0 1px 0 rgba(255,255,255,.12);
  color:#ead5ab;font-size:11.5px;text-align:left;transition:transform .24s var(--ease),box-shadow .24s var(--ease),color .2s;
}
.panel-contact:hover{color:#fff3d6;transform:translateY(-2px);box-shadow:0 16px 28px -8px rgba(0,0,0,.86),0 6px 16px -6px rgba(218,186,126,.20),inset 0 1px 0 rgba(255,255,255,.20)}
.panel-sponsor{
  position:relative;margin-top:10px;padding:12px 13px;width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;overflow:hidden;
  border:1px solid transparent;border-radius:12px;
  background:
    radial-gradient(120% 105% at 95% -10%,rgba(1,198,180,.28) 0%,rgba(1,198,180,.07) 44%,transparent 72%) padding-box,
    linear-gradient(160deg,#122422 0%,#0c1615 58%,#091010 100%) padding-box,
    linear-gradient(140deg,rgba(110,242,224,.56) 0%,rgba(1,198,180,.24) 48%,rgba(1,198,180,.08) 100%) border-box;
  color:#ecfffb;text-decoration:none;
  box-shadow:0 12px 26px -8px rgba(0,0,0,.82),0 6px 16px -6px rgba(1,198,180,.18),inset 0 1px 0 rgba(167,249,237,.24);
  transition:transform .24s var(--ease),box-shadow .24s var(--ease);
}
.panel-sponsor:hover{transform:translateY(-2px);box-shadow:0 18px 34px -8px rgba(0,0,0,.90),0 10px 24px -6px rgba(1,198,180,.34),inset 0 1px 0 rgba(167,249,237,.38)}
.panel-sponsor-l{display:flex;flex-direction:column;gap:3px;min-width:0}
.panel-sponsor-t{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;color:#f5fffd;line-height:1.25}
.panel-sponsor-s{font-size:11px;color:rgba(196,242,234,.74);line-height:1.3}
.panel-sponsor-r{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;white-space:nowrap}
.panel-sponsor-cta{padding:4.5px 11px;border-radius:999px;background:linear-gradient(180deg,#19d8c5 0%,#01b8a7 100%);color:#03221e;font-size:11px;font-weight:700;box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 4px 12px -2px rgba(1,198,180,.46);transition:background .2s,box-shadow .2s}
.panel-sponsor:hover .panel-sponsor-cta{background:linear-gradient(180deg,#33e6d4 0%,#09c8b6 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 6px 16px -2px rgba(1,198,180,.62)}
.panel.is-rolling .panel-contact,.panel.is-rolling .panel-sponsor{display:none}
dialog.contact-dlg{width:min(520px,94vw);max-height:92vh;padding:0;border:1px solid oklch(0.80 0.075 80 / .35);border-radius:16px;background:var(--bg-2);box-shadow:0 24px 72px rgba(0,0,0,.72)}
.cdlg-wrap{padding:20px 22px 22px;overflow-y:auto;max-height:92vh}
.cdlg-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.cdlg-title{margin:0;font-family:var(--serif);font-size:20px;font-weight:500;color:var(--fg)}
.cdlg-sub{margin:3px 0 0;font-size:12px;color:var(--fg-3)}
.cdlg-qr-card{display:flex;flex-direction:column;align-items:center;padding:14px;border-radius:12px;background:var(--surface);border:1px solid var(--line-soft)}
.cdlg-qr-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%}
.cdlg-qr-col{display:flex;flex-direction:column;align-items:center}
.cdlg-qr-frame{width:100%;max-width:200px;padding:7px;border-radius:11px;background:#fff;box-shadow:0 8px 20px rgba(0,0,0,.32)}
.cdlg-qr-frame img{display:block;width:100%;height:auto;border-radius:5px}
.cdlg-qr-label{margin:8px 0 0;font-size:12px;font-weight:600;color:var(--accent-2);text-align:center}
.cdlg-qr-hint{margin:2px 0 0;font-size:10.5px;color:var(--fg-3);text-align:center}
.cdlg-note{margin:12px 0 10px;text-align:center;font-size:12px;color:var(--fg-2);line-height:1.55}
.cdlg-note strong{color:var(--accent-2);font-weight:600}
@media (max-width:480px){.cdlg-qr-grid{grid-template-columns:1fr;max-width:220px}}
.cdlg-copy-row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.cdlg-btn{height:32px;padding:0 12px;border:1px solid oklch(0.80 0.075 80 / .45);border-radius:999px;background:oklch(0.80 0.075 80 / .10);color:var(--accent-2);font-size:12px;font-weight:500;transition:background .16s,color .16s,border-color .16s}
.cdlg-btn:hover{background:var(--accent);border-color:var(--accent);color:var(--dark)}
.cdlg-mp{margin-top:12px;padding:12px;border-radius:12px;background:var(--surface);border:1px solid var(--line-soft);text-align:center}
.cdlg-mp img{display:block;width:100%;height:auto;border-radius:8px}
.cdlg-mp p{margin:8px 0 0;font-size:11.5px;color:var(--fg-3)}
.cdlg-proj{margin-top:10px;padding:11px 13px;display:flex;align-items:center;justify-content:space-between;gap:10px;border-radius:10px;border:1px solid var(--line);background:var(--surface);color:var(--fg);text-decoration:none;transition:border-color .18s,background .18s}
.cdlg-proj:hover{border-color:var(--accent);background:var(--surface-2)}
.cdlg-proj-t{display:block;font-size:12.5px;font-weight:600;color:var(--accent-2);line-height:1.35}
.cdlg-proj-s{display:block;margin-top:2px;font-size:11px;color:var(--fg-3);line-height:1.4}
.cdlg-proj-arr{color:var(--accent);font-size:13px;flex:0 0 auto}
.cdlg-proj-row{margin-top:10px;padding:11px 13px;border-radius:10px;border:1px solid oklch(0.72 0.11 148 / .32);background:var(--surface);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.cdlg-proj-links{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto}
.cdlg-proj-pill{display:inline-flex;align-items:center;height:26px;padding:0 9px;border-radius:999px;border:1px solid var(--line);background:var(--bg-2);color:var(--fg-2);font-size:11px;text-decoration:none;transition:border-color .16s,color .16s}
.cdlg-proj-pill.is-primary{border-color:oklch(0.72 0.11 148 / .55);color:oklch(0.84 0.10 148)}
.cdlg-proj-pill:hover{border-color:var(--accent);color:var(--accent-2)}

.toolbar{position:sticky;top:0;z-index:var(--z-sticky);display:flex;align-items:center;flex-wrap:wrap;gap:10px;padding:14px 0;background:oklch(0.145 0.006 75 / .90);backdrop-filter:blur(14px);border-bottom:1px solid var(--line-soft)}
.search-wrap{position:relative;flex:1 1 200px;display:flex;align-items:center;gap:8px;min-width:180px;height:42px;padding:0 10px 0 12px;background:var(--surface);border:1px solid var(--line);border-radius:10px;transition:border-color .18s}
.search-wrap:focus-within{border-color:var(--accent)}
.search-wrap svg{flex:0 0 auto;color:var(--fg-3)}
#q{flex:1;min-width:0;height:100%;background:none;border:0;outline:0;color:var(--fg);font:inherit;font-size:14px}
#q::placeholder{color:var(--fg-3);opacity:1}
.search-wrap kbd{font:10px/1 var(--mono);color:var(--fg-3);border:1px solid var(--line);border-radius:4px;padding:3px 6px;background:var(--bg-2)}
#q:not(:placeholder-shown) ~ kbd{display:none}
.qclear{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:50%;background:var(--surface-2);color:var(--fg-2);font-size:14px;line-height:1;padding:0;flex:0 0 auto}
.qclear:hover{background:var(--line);color:var(--fg)}
.field{display:flex;align-items:center;gap:6px;flex:0 0 auto}
.field label{font:10.5px/1 var(--mono);letter-spacing:.12em;color:var(--fg-3)}
.select-wrap{position:relative;display:flex}
.select-wrap::after{content:"▾";position:absolute;right:10px;top:50%;transform:translateY(-50%);color:var(--fg-3);font-size:11px;pointer-events:none}
select{appearance:none;-webkit-appearance:none;height:42px;max-width:146px;padding:0 26px 0 10px;background:var(--surface);border:1px solid var(--line);border-radius:10px;color:var(--fg);font:inherit;font-size:13px;cursor:pointer;text-overflow:ellipsis}
select:hover{border-color:var(--line-2)}
.shuffle{display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 14px;border:1px solid var(--line);border-radius:10px;background:transparent;color:var(--fg);font:inherit;font-size:13px;white-space:nowrap;transition:border-color .18s,color .18s}
.shuffle:hover:not(:disabled){border-color:var(--accent);color:var(--accent)}
.shuffle:disabled{opacity:.35;cursor:not-allowed}
.shuffle .ico{display:inline-flex;transition:transform .45s var(--ease)}
.shuffle.is-spin .ico{transform:rotate(180deg)}

.facet-panel{padding:14px 0 6px;border-bottom:1px dashed var(--line-soft)}
.facet-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:5px 12px;margin-bottom:4px}
.facet-title{font:11px/1 var(--mono);letter-spacing:.14em;color:var(--accent)}
.facet-help{font-size:12px;color:var(--fg-3)}
.facet-clear{margin-left:auto;background:none;border:1px solid var(--line);color:var(--fg-2);border-radius:999px;padding:4px 11px;font-size:11px;line-height:1.4}
.facet-clear:hover{border-color:var(--accent);color:var(--accent)}
.facet-group{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:8px 0}
.facet-label{min-width:36px;font:10.5px/1 var(--mono);letter-spacing:.08em;color:var(--fg-3)}
.tag{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border:1px solid var(--line);border-radius:999px;background:transparent;color:var(--fg-2);font-size:12px;line-height:1.5;transition:border-color .16s,color .16s,background .16s}
.tag .count{font:10px/1 var(--mono);color:var(--fg-3)}
.tag:hover{border-color:var(--line-2);color:var(--fg)}
.tag.on{background:var(--accent);border-color:var(--accent);color:var(--dark);font-weight:500}
.tag.on .count{color:inherit;opacity:.72}

.listbar{display:flex;align-items:center;gap:12px;padding:16px 0 14px;flex-wrap:wrap}
.results{font:11px/1.4 var(--mono);letter-spacing:.05em;color:var(--fg-2);white-space:nowrap}
.listbar-line{flex:1;min-width:20px;height:1px;background:var(--line-soft)}
.listbar-note{font:10px/1 var(--mono);letter-spacing:.12em;color:var(--fg-3);white-space:nowrap}
.listbar-acts{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;flex-wrap:wrap}
.sort-seg{display:inline-flex;align-items:center;padding:2px;border:1px solid var(--line);border-radius:999px;background:var(--surface)}
.sort-seg-btn{height:24px;padding:0 10px;border:0;border-radius:999px;background:transparent;color:var(--fg-3);font:11px/1 var(--sans);letter-spacing:.02em;white-space:nowrap;transition:color .16s,background .16s}
.sort-seg-btn:hover{color:var(--fg)}
.sort-seg-btn.is-active{background:oklch(0.80 0.075 80 / .18);color:var(--accent-2);font-weight:600}
.sort-btn{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border:1px solid var(--line);border-radius:999px;background:transparent;color:var(--fg-2);font:11px/1 var(--sans);letter-spacing:.02em;white-space:nowrap;transition:border-color .18s,color .18s,background .18s}
.sort-btn:hover{border-color:var(--accent);color:var(--accent)}
.sort-btn.is-active{border-color:oklch(0.80 0.075 80 / .45);color:var(--accent-2);background:oklch(0.80 0.075 80 / .08)}
.sort-btn .ico{display:inline-flex;transition:transform .42s var(--ease)}
.sort-btn.is-spin .ico{transform:rotate(360deg)}

.grid{display:flex;align-items:flex-start;gap:16px;padding:0 0 6px}
.grid-col{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:24px;contain:layout style}
.work{position:relative;margin:0;content-visibility:auto;contain-intrinsic-size:auto 340px}
.work-open{display:block;width:100%;padding:0;border:0;background:none;color:inherit;text-align:left;cursor:zoom-in}
.media{position:relative;display:block;width:100%;overflow:hidden;border-radius:10px;background:var(--surface);isolation:isolate}
.media img{position:relative;z-index:1;display:block;width:100%;height:100%;object-fit:cover;transition:transform .65s var(--ease)}
.media::before{content:"";position:absolute;inset:0;z-index:0;background:linear-gradient(100deg,var(--surface) 20%,var(--surface-2) 40%,var(--surface) 60%);background-size:200% 100%;animation:shimmer 1.8s linear infinite;transition:opacity .35s}
.media.is-loaded::before{animation:none;opacity:0}
.media::after{content:"";position:absolute;left:0;right:0;bottom:0;top:48%;z-index:2;background:linear-gradient(to bottom,transparent,rgba(4,4,4,.88));opacity:0;transition:opacity .3s var(--ease);pointer-events:none}
.badges{position:absolute;left:10px;top:10px;z-index:4;display:flex;align-items:center;gap:5px;pointer-events:none}
.no,.multi,.heat,.new-badge{font:10px/1 var(--mono);letter-spacing:.06em;padding:5px 6px;border-radius:4px}
.no{color:rgba(255,255,255,.9);background:rgba(8,8,8,.55)}
.multi{background:var(--accent);color:var(--dark);font-weight:600}
.heat{background:rgba(16,12,8,.74);border:1px solid oklch(0.80 0.075 80 / .45);color:var(--accent-2);font-weight:600}
.new-badge{background:linear-gradient(135deg,#ead19c,#c7a265);color:#12110e;font-weight:700;letter-spacing:.08em;box-shadow:0 2px 10px rgba(0,0,0,.5)}
.peek{position:absolute;left:12px;right:12px;bottom:12px;z-index:3;color:#f2eee7;font-size:11.5px;line-height:1.55;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;opacity:0;transform:translateY(5px);transition:opacity .25s var(--ease),transform .25s var(--ease);text-shadow:0 1px 10px rgba(0,0,0,.65);pointer-events:none}
.caption{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:9px 2px 0}
.c-title{font-size:13px;line-height:1.5;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:color .18s}
.c-cat{font:10px/1.5 var(--mono);letter-spacing:.04em;color:var(--fg-3);white-space:nowrap}
.card-acts{position:absolute;right:10px;top:10px;z-index:5;display:flex;align-items:center;gap:5px}
.fav-btn,.quick-copy{padding:5px 9px;border:1px solid rgba(255,255,255,.18);border-radius:6px;background:rgba(10,10,10,.72);color:#fff;font:10.5px/1 var(--mono);letter-spacing:.04em;opacity:0;transform:translateY(-4px);transition:opacity .2s,transform .2s,background .2s,color .2s,border-color .2s}
.fav-btn{padding:5px 7px;font-size:12px;line-height:1}
.fav-btn:hover,.quick-copy:hover{background:var(--accent);border-color:var(--accent);color:var(--dark)}
.fav-btn.is-fav{opacity:1;transform:none;background:rgba(16,14,12,.82);border-color:oklch(0.80 0.075 80 / .65);color:var(--accent)}
.quick-copy.is-done{opacity:1;transform:none;background:var(--accent);border-color:var(--accent);color:var(--dark)}
@media (hover:hover){
  .work:hover .media img{transform:scale(1.035)}
  .work:hover .media::after{opacity:1}
  .work:hover .peek{opacity:1;transform:none}
  .work:hover .fav-btn,.work:hover .quick-copy{opacity:1;transform:none}
  .work:hover .c-title{color:var(--accent-2)}
  .work-open:focus-visible .media::after{opacity:1}
  .work-open:focus-visible .peek{opacity:1;transform:none}
}
@media (hover:none){
  .fav-btn,.quick-copy{opacity:.9;transform:none}
}

.empty{padding:70px 20px;margin:10px 0 30px;text-align:center;color:var(--fg-2);border-top:1px solid var(--line-soft);border-bottom:1px solid var(--line-soft)}
.empty .glyph{font-family:var(--serif);font-size:56px;line-height:1;color:var(--line-2)}
.empty p{margin:10px 0 0}
.empty .hint{font-size:12.5px;color:var(--fg-3);margin-top:4px}
.empty button{margin-top:16px;padding:8px 18px;border:1px solid var(--accent);border-radius:999px;background:transparent;color:var(--accent);font-size:13px}
.empty button:hover{background:var(--accent);color:var(--dark)}
.load-more-wrap{padding:10px 0 48px;text-align:center}
.load-more{display:inline-flex;align-items:center;gap:10px;padding:11px 24px;border:1px solid var(--line);border-radius:999px;background:transparent;color:var(--fg);font-size:13px;letter-spacing:.02em;transition:border-color .2s,color .2s}
.load-more:hover{border-color:var(--accent);color:var(--accent)}
.foot{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:18px 0 34px;border-top:1px solid var(--line-soft);font:10.5px/1.5 var(--mono);letter-spacing:.08em;color:var(--fg-3)}

/* ---------- dialog / viewer ---------- */
dialog{width:min(1240px,96vw);max-width:none;max-height:92vh;margin:auto;padding:0;border:1px solid var(--line);border-radius:14px;background:var(--bg-2);color:var(--fg);overflow:hidden;transition:border-color .38s var(--ease),box-shadow .45s var(--ease)}
dialog.is-rolling{border-color:var(--line-2);box-shadow:0 24px 72px rgba(0,0,0,.62)}
dialog.is-winner{border-color:oklch(0.84 0.11 80 / .92);box-shadow:0 0 0 1px oklch(0.84 0.11 80 / .45),0 0 36px oklch(0.82 0.11 80 / .42),0 0 80px oklch(0.80 0.09 80 / .22),0 24px 72px rgba(0,0,0,.68)}
dialog::backdrop{background:oklch(0.06 0.004 75 / .90)}
dialog[open]{animation:dialogIn .22s var(--ease)}
@keyframes dialogIn{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
.viewer{display:grid;grid-template-columns:minmax(0,1fr) 400px;height:min(88vh,920px);min-height:0}
.stage{position:relative;display:flex;align-items:center;justify-content:center;min-width:0;min-height:0;overflow:hidden;background:#070706;contain:layout paint}
.stage-ambient{position:absolute;inset:0;width:100%;height:100%;opacity:.48;pointer-events:none;z-index:0;transition:opacity .22s ease}
.stage.is-rolling .stage-ambient{opacity:.52}
.stage.is-winner .stage-ambient{opacity:.68}
.stage::after{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;background:radial-gradient(ellipse 72% 72% at 50% 50%,rgba(7,7,6,.18) 25%,rgba(5,5,5,.82) 100%)}
.stage-img{position:absolute;inset:0;z-index:2;display:flex;align-items:center;justify-content:center;padding:46px 54px 78px}
.stage-img img{max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;border-radius:6px;box-shadow:0 16px 48px rgba(0,0,0,.55);transition:opacity .16s var(--ease)}
.stage-img canvas.stage-canvas{display:block;max-width:100%;max-height:100%;pointer-events:none}
.stage-img img.is-loading{opacity:.25}
.stage-top{position:absolute;left:16px;right:16px;top:14px;z-index:6;display:flex;justify-content:space-between;align-items:center;gap:10px;pointer-events:none}
.stage-top .mono{font:10.5px/1 var(--mono);letter-spacing:.1em;color:rgba(255,255,255,.84);text-shadow:0 1px 8px rgba(0,0,0,.7)}
.roll-pill{display:inline-flex;align-items:center;gap:7px;padding:5px 11px;border-radius:999px;border:1px solid oklch(0.80 0.075 80 / .36);background:rgba(12,11,10,.76);color:var(--accent-2);font:10px/1 var(--mono);letter-spacing:.12em;transition:opacity .25s var(--ease),border-color .25s,color .25s}
.roll-pill .rdot{width:6px;height:6px;border-radius:50%;background:var(--accent);box-shadow:0 0 8px oklch(0.80 0.075 80 / .85);animation:rollPulse .45s ease-in-out infinite alternate}
.roll-pill.is-done{border-color:oklch(0.84 0.08 80 / .72);color:var(--accent-2);box-shadow:0 0 18px oklch(0.80 0.075 80 / .28)}
.roll-pill.is-done .rdot{background:var(--accent-2);box-shadow:0 0 10px oklch(0.84 0.08 80 / .95);animation:none}
@keyframes rollPulse{from{opacity:.3;transform:scale(.8)}to{opacity:1;transform:scale(1.18)}}
.panel.is-rolling h2{text-wrap:normal;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.panel.is-rolling .meta-grid dd{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.panel.is-rolling #vprompt{height:112px;overflow:hidden;opacity:.72}
.iconbtn{width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:1px solid rgba(255,255,255,.22);border-radius:50%;background:rgba(8,8,8,.55);color:#fff;font-size:18px;line-height:1;pointer-events:auto;transition:border-color .18s,color .18s}
.iconbtn:hover{border-color:var(--accent);color:var(--accent)}
.nav{position:absolute;top:50%;transform:translateY(-50%);z-index:4;width:36px;height:52px;display:flex;align-items:center;justify-content:center;padding:0;border:1px solid rgba(255,255,255,.18);border-radius:6px;background:rgba(8,8,8,.55);color:#fff;font-size:26px;line-height:1;transition:border-color .18s,color .18s}
.nav.prev{left:12px}.nav.next{right:12px}
.nav:hover:not(:disabled){border-color:var(--accent);color:var(--accent)}
.nav:disabled{opacity:.2;cursor:default}
.stage-bottom{position:absolute;left:0;right:0;bottom:12px;z-index:4;display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none}
.film{display:flex;gap:5px;max-width:min(86%,540px);padding:4px 6px;overflow-x:auto;scrollbar-width:none;pointer-events:auto}
.film::-webkit-scrollbar{display:none}
.film-item{flex:0 0 auto;width:36px;height:36px;padding:0;border:1px solid transparent;border-radius:4px;overflow:hidden;background:#1a1a1a;opacity:.55;transition:opacity .18s,border-color .18s}
.film-item img{display:block;width:100%;height:100%;object-fit:cover}
.film-item:hover{opacity:.9}
.film-item.is-active{opacity:1;border-color:var(--accent)}
.img-count{font:10px/1 var(--mono);letter-spacing:.08em;color:rgba(255,255,255,.82);background:rgba(0,0,0,.55);padding:5px 8px;border-radius:4px}
.panel{min-width:0;min-height:0;border-left:1px solid var(--line);background:var(--bg-2);overflow:hidden}
.panel-scroll{height:100%;padding:22px 22px 18px;overflow-y:auto}
.panel-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}
.panel-head .mono{font:10px/1.4 var(--mono);letter-spacing:.08em;color:var(--accent)}
.iconbtn.side-close{width:auto;height:auto;padding:5px 10px;border-radius:6px;border-color:var(--line);background:transparent;color:var(--fg-2);font-size:11px;letter-spacing:.02em}
.iconbtn.side-close:hover{border-color:var(--accent);color:var(--accent)}
.panel h2{margin:0 0 16px;font-family:var(--serif);font-size:24px;line-height:1.3;font-weight:500;letter-spacing:-.01em;text-wrap:balance}
.panel h2.has-en{margin-bottom:4px}
.vtitle-en{margin:0 0 16px;font:11.5px/1.4 var(--mono);letter-spacing:.04em;color:var(--fg-3)}
.style-box{margin:0 0 16px;padding:12px 13px;border-radius:10px;background:oklch(0.19 0.007 75);border:1px solid var(--line-soft);display:flex;flex-direction:column;gap:10px}
.style-keys{display:flex;flex-wrap:wrap;gap:6px}
.style-key{padding:3px 9px;border-radius:999px;border:1px solid oklch(0.80 0.075 80 / .30);background:oklch(0.80 0.075 80 / .08);color:var(--accent-2);font-size:11.5px;line-height:1.45}
.style-colors{display:flex;flex-wrap:wrap;gap:6px}
.swatch{display:inline-flex;align-items:center;gap:6px;padding:4px 8px 4px 5px;border:1px solid var(--line);border-radius:7px;background:var(--bg-2);color:var(--fg-2);font:10.5px/1 var(--mono);letter-spacing:.03em;transition:border-color .16s,color .16s,transform .14s}
.swatch:hover{border-color:var(--accent);color:var(--fg);transform:translateY(-1px)}
.swatch-dot{width:14px;height:14px;border-radius:4px;border:1px solid rgba(255,255,255,.2);flex:0 0 auto}
.style-note{margin:0;padding-left:10px;border-left:2px solid oklch(0.80 0.075 80 / .55);font-size:12px;line-height:1.65;color:var(--fg-2)}
.panel.is-rolling .vtitle-en,.panel.is-rolling .style-box{display:none}
.meta-grid{display:grid;grid-template-columns:1fr 1fr;gap:1px;margin:0 0 18px;background:var(--line-soft);border:1px solid var(--line-soft);border-radius:8px;overflow:hidden}
.meta-grid div{padding:8px 10px;background:var(--bg-2)}
.meta-grid dt{margin-bottom:2px;font:9.5px/1.4 var(--mono);letter-spacing:.1em;color:var(--fg-3)}
.meta-grid dd{margin:0;font-size:12.5px;line-height:1.4;color:var(--fg)}
.prompt-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}
.prompt-head .mono{font:10px/1 var(--mono);letter-spacing:.12em;color:var(--fg-3)}
#vprompt{margin:0;padding:14px;max-height:36vh;overflow:auto;white-space:pre-wrap;word-break:break-word;background:var(--surface);border:1px solid var(--line-soft);border-radius:10px;font:13px/1.85 var(--sans);color:oklch(0.93 0.006 85)}
.panel-acts{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:10px;margin-top:16px}
.copy-main{min-height:44px;padding:0 14px;border:1px solid var(--accent);border-radius:9px;background:var(--accent);color:var(--dark);font:inherit;font-size:13.5px;font-weight:700;letter-spacing:.02em;box-shadow:0 0 16px oklch(0.80 0.075 80 / .30);transition:background .16s ease,box-shadow .16s ease,transform .14s ease,opacity .16s ease}
.copy-main:hover:not(:disabled){background:var(--accent-2);box-shadow:0 0 22px oklch(0.84 0.08 80 / .48);transform:translateY(-1px)}
.copy-main:active:not(:disabled){transform:translateY(1px)}
.copy-main:disabled{opacity:.5;cursor:not-allowed;transform:none;box-shadow:none}
.copy-main.is-ok{background:var(--ok);border-color:var(--ok);box-shadow:none}
.reroll-btn{min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:0 14px;border:1px solid oklch(0.50 0.012 75);border-radius:9px;background:linear-gradient(180deg,oklch(0.285 0.010 75),oklch(0.235 0.008 75));color:var(--fg);font:inherit;font-size:13.5px;font-weight:700;white-space:nowrap;box-shadow:0 1px 0 rgba(255,255,255,.10) inset,0 4px 12px rgba(0,0,0,.35);transition:border-color .16s ease,background .16s ease,color .16s ease,transform .14s ease,box-shadow .16s ease,opacity .16s ease}
.reroll-btn:hover:not(:disabled){border-color:var(--accent);background:linear-gradient(180deg,oklch(0.32 0.015 78),oklch(0.25 0.010 75));color:var(--accent-2);box-shadow:0 1px 0 rgba(255,255,255,.12) inset,0 6px 16px rgba(0,0,0,.42);transform:translateY(-1px)}
.reroll-btn:active:not(:disabled){transform:translateY(1px);box-shadow:0 1px 4px rgba(0,0,0,.45)}
.reroll-btn:disabled{opacity:.48;cursor:not-allowed;transform:none}
.reroll-btn .ico{display:inline-flex;align-items:center;justify-content:center;transition:transform .35s var(--ease)}
.reroll-btn:hover:not(:disabled) .ico{transform:rotate(45deg)}
.reroll-btn.is-spin .ico{animation:spinLoop .55s linear infinite}
@keyframes spinLoop{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
.panel-subacts{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;flex-wrap:wrap}
.history-btn,.fav-act{display:inline-flex;align-items:center;gap:5px;min-height:34px;padding:0 10px;border:1px solid var(--line);border-radius:7px;background:transparent;color:var(--fg-2);font:inherit;font-size:12px;font-weight:600;transition:color .16s ease,border-color .16s ease,background .16s ease}
.history-btn{border-color:transparent}
.history-btn:hover:not(:disabled),.fav-act:hover{color:var(--accent-2);background:var(--surface);border-color:var(--accent)}
.fav-act.is-fav{border-color:oklch(0.80 0.075 80 / .55);color:var(--accent);background:oklch(0.80 0.075 80 / .10)}
.history-btn:disabled{opacity:.4;cursor:not-allowed}
.ghost-link{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:34px;padding:0 12px;margin-left:auto;border:1px solid var(--line);border-radius:7px;background:transparent;color:var(--fg-2);text-decoration:none;font-size:12px;white-space:nowrap;transition:border-color .16s ease,color .16s ease,background .16s ease}
.ghost-link:hover{border-color:var(--accent);color:var(--accent-2);background:var(--surface)}
.keyhint{margin:14px 0 0;text-align:center;font:9.5px/1.5 var(--mono);letter-spacing:.1em;color:var(--fg-3)}
.sim-box{margin-top:18px;padding-top:14px;border-top:1px dashed var(--line-soft)}
.sim-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.sim-head .mono{font:10px/1 var(--mono);letter-spacing:.12em;color:var(--fg-3)}
.sim-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.sim-item{position:relative;display:block;padding:0;border:1px solid var(--line-soft);border-radius:8px;overflow:hidden;background:var(--surface);aspect-ratio:3/4;transition:border-color .18s,transform .18s}
.sim-item:hover{border-color:var(--accent);transform:translateY(-2px)}
.sim-item img{display:block;width:100%;height:100%;object-fit:cover}
.sim-item span{position:absolute;left:0;right:0;bottom:0;padding:16px 6px 5px;background:linear-gradient(to top,rgba(5,5,5,.86),transparent);color:#f3efe8;font-size:10px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}
.panel.is-rolling .sim-box{display:none}
.tab.is-fav-tab .dot{background:var(--accent);opacity:.65;border-radius:2px;transform:rotate(45deg)}
.tab.is-fav-tab.on .dot{opacity:1}
.tab.is-recent-tab .dot{background:var(--accent);border-color:var(--accent);box-shadow:0 0 8px oklch(0.80 0.075 80 / .75)}
.tab.is-recent-tab .nm{color:var(--accent-2);display:inline-flex;align-items:center;gap:6px}
.tab.is-recent-tab .ct{color:var(--accent);font-weight:600}
.tab-date-pill{padding:1.5px 5px;border-radius:4px;background:oklch(0.80 0.075 80 / .14);border:1px solid oklch(0.80 0.075 80 / .36);color:var(--accent-2);font:9px/1.25 var(--mono);letter-spacing:.04em}

.toast{position:fixed;left:50%;bottom:28px;z-index:var(--z-toast);transform:translate(-50%,10px);padding:8px 16px;border-radius:999px;background:var(--accent);color:var(--dark);font-size:12.5px;font-weight:500;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s var(--ease)}
.toast.is-show{opacity:1;transform:translate(-50%,0)}
@keyframes shimmer{from{background-position:200% 0}to{background-position:-200% 0}}

/* ---------- responsive ---------- */
@media (max-width:1180px){
  .grid{gap:12px}
  .grid-col{gap:20px}
}
@media (max-width:860px){
  .shell{display:block}
  .side{position:static;height:auto;padding:16px 16px 12px;overflow:visible;border-right:0;border-bottom:1px solid var(--line-soft);background:transparent}
  .brand{margin:0 0 12px;padding:0;gap:10px}
  .brand img{width:34px;height:36px}
  .brand-cn{font-size:15px}
  .brand-en{font-size:8px}
  .side-label,.side-dock,.side-foot{display:none}
  .cats{flex-direction:row;gap:6px;overflow-x:auto;padding-bottom:2px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
  .cats::-webkit-scrollbar{display:none}
  .tab{width:auto;flex:0 0 auto;padding:7px 12px;border:1px solid var(--line);border-radius:999px;font-size:12.5px;gap:6px}
  .tab .dot{display:none}
  .tab .ct{font-size:10px}
  .tab.on{border-color:oklch(0.80 0.075 80 / .5)}
  .main{padding:0 16px}
  .masthead{padding:24px 0 20px}
  .mast-title{font-size:clamp(2.3rem,11vw,3.4rem)}
  .mast-aside{max-width:none;padding-bottom:0}
  .mast-sub{font-size:12.5px;margin-bottom:10px}
  .toolbar{gap:8px;padding:10px 0}
  .search-wrap{flex:1 1 100%;height:40px}
  .field{flex:1 1 auto}
  .select-wrap{flex:1}
  select{width:100%;max-width:none;height:40px}
  .shuffle{height:40px;padding:0 12px}
  .listbar-note{display:none}
  .results{font-size:10px}
  .grid{gap:12px;padding-top:2px}
  .panel h2{font-size:20px}
  .viewer{grid-template-columns:1fr;grid-template-rows:46vh minmax(0,1fr);height:88vh;max-height:92vh}
  .panel{border-left:0;border-top:1px solid var(--line)}
  .panel-scroll{padding:16px 16px 14px}
  .stage-img{padding:44px 42px 66px}
  .film-item{width:30px;height:30px}
  dialog{width:calc(100vw - 16px);max-height:calc(100vh - 16px)}
}
@media (max-width:620px){
  .grid{gap:10px}
  .grid-col{gap:18px}
  .caption{padding-top:6px}
  .c-title{font-size:12px}
  .c-cat{display:none}
  .peek{display:none}
  .card-acts{top:8px;right:8px;gap:4px}
  .fav-btn,.quick-copy{font-size:9.5px;padding:4px 6px}
  .badges{left:8px;top:8px;gap:3px}
  .no,.multi,.heat,.new-badge{font-size:9px;padding:4px 5px}
  .mast-title{letter-spacing:-.02em}
  .listbar{padding:12px 0 10px;gap:10px}
}
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{animation:none !important;transition:none !important}
  html{scroll-behavior:auto}
}
</style>
</head>
<body class="is-entering">
<div class="intro" id="intro" role="status" aria-label="正在进入奇点造物所 Prompt Gallery">
  <div class="intro-inner">
    <div class="intro-orbit"><img src="../assets/singularity-mark.png" alt="" width="42" height="44"></div>
    <div class="intro-title">Prompt <em>Gallery</em></div>
    <div class="intro-meta">SINGULARITY ARCHIVE · __PG_TOTAL__ PROMPTS</div>
    <div class="intro-bar" aria-hidden="true"></div>
  </div>
</div>
<script>
(function(){
  window.__PG_INTRO_T0 = Date.now();
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.body.classList.remove('is-entering');
      var el = document.getElementById('intro');
      if (el) el.remove();
      return;
    }
  } catch (e) {}
  window.setTimeout(function(){
    document.body.classList.remove('is-entering');
    var el = document.getElementById('intro');
    if (el && !el.classList.contains('is-out')) { el.classList.add('is-out'); window.setTimeout(function(){ if (el.parentNode) el.remove(); }, 600); }
  }, 4500);
})();
</script>
<a class="skip" href="#grid">跳到作品列表</a>

<div class="shell">
  <aside class="side">
    <a class="brand" href="./index.html" aria-label="Prompt Gallery 首页">
      <img src="../assets/singularity-mark.png" alt="" width="42" height="44">
      <span>
        <span class="brand-cn">奇点造物所</span>
        <span class="brand-en">SINGULARITY</span>
      </span>
    </a>
    <div class="side-label"><span>分类索引</span><span>INDEX</span></div>
    <nav class="cats" id="cats" aria-label="按分类筛选"></nav>
    <div class="side-dock" aria-label="延伸入口">
      <div class="side-dock-head"><span>精选入口</span><span>FEATURED</span></div>
      <a class="dock-card is-bus" href="https://cn.goingbus.com/?s=3at9AXEueB" target="_blank" rel="noopener noreferrer sponsored">
        <span class="dock-top">
          <span class="dock-ico" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></span>
          <span class="dock-title">AI 账号合租</span>
          <span class="dock-tag">推广</span>
        </span>
        <span class="dock-desc">GPT / Gemini · 新用户首单 95 折</span>
        <span class="dock-foot">
          <span class="dock-brand">环球巴士</span>
          <span class="dock-go">前往 ↗</span>
        </span>
      </a>
      <a class="dock-card is-video" href="https://video.qidianforge.com/" target="_blank" rel="noopener">
        <span class="dock-top">
          <span class="dock-ico" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2.5"/><polygon points="10 9 15 12 10 15 10 9" fill="currentColor" stroke="none"/></svg></span>
          <span class="dock-title">视频提示词画廊</span>
          <span class="dock-tag">姐妹站</span>
        </span>
        <span class="dock-desc">6,399 条视频提示词 · 含 Muse</span>
        <span class="dock-foot">
          <span class="dock-brand">Video Prompt Hub</span>
          <span class="dock-go">逛逛 ↗</span>
        </span>
      </a>
      <button type="button" class="dock-card is-gold" data-open-contact="1">
        <span class="dock-top">
          <span class="dock-ico" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg></span>
          <span class="dock-title">奇点造物所 · 社群</span>
          <span class="dock-tag">微信</span>
        </span>
        <span class="dock-desc">公众号 · 原图打包 · 交流合作</span>
        <span class="dock-foot">
          <span class="dock-brand">主理人微信 / 进群</span>
          <span class="dock-go">扫码 →</span>
        </span>
      </button>
    </div>
    <div class="side-foot"><span>PROMPT GALLERY</span><span>2026</span></div>
  </aside>

  <main class="main">
    <header class="masthead">
      <div class="mast-row">
        <h1 class="mast-title">Prompt <em>Gallery</em></h1>
        <div class="mast-aside">
          <p class="mast-sub">为灵感而编的 AI 图像与提示词档案，持续更新中。每一张图，都带着完整的创作指令。</p>
          <div class="mast-links">
            <a class="mast-link is-accent" href="https://qidianforge.com/" target="_blank" rel="noopener" title="奇点造物所统一入口：图像画廊 / 视频画廊 / 开源工作流">工作站主页 <span aria-hidden="true">↗</span></a>
            <a class="mast-link is-accent" href="https://video.qidianforge.com/" target="_blank" rel="noopener" title="姐妹站：6,399 条 AI 视频提示词在线画廊">视频提示词站 <span aria-hidden="true">↗</span></a>
            <a class="mast-link" href="https://github.com/lukaizj/video-prompt-hub" target="_blank" rel="noopener" title="Video Prompt Hub GitHub 仓库">视频库 GitHub <span aria-hidden="true">↗</span></a>
            <a class="mast-link" href="https://github.com/lukaizj/prompt-gallery" target="_blank" rel="noopener">GitHub <span aria-hidden="true">↗</span></a>
            <a class="mast-link" href="https://github.com/lukaizj/prompt-gallery/releases" target="_blank" rel="noopener">原图 Release <span aria-hidden="true">↗</span></a>
            <a class="mast-link" href="https://github.com/lukaizj/gzh-article-pipeline" target="_blank" rel="noopener" title="同作者开源：微信公众号 AI 自动写稿排版推送 Skill">公众号写稿 Skill <span aria-hidden="true">↗</span></a>
            <button type="button" class="mast-link is-accent" data-open-contact="1">公众号 / 加微信 <span aria-hidden="true">✦</span></button>
          </div>
        </div>
      </div>
    </header>

    <div class="toolbar" role="search">
      <label class="sr-only" for="q">搜索标题、提示词或分类</label>
      <div class="search-wrap">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>
        <input id="q" type="text" placeholder="搜索标题、提示词或分类…" autocomplete="off" spellcheck="false">
        <kbd aria-hidden="true">/</kbd>
        <button class="qclear" id="qclear" type="button" aria-label="清空搜索" hidden>×</button>
      </div>
      <div class="field">
        <label for="sub">小类</label>
        <span class="select-wrap"><select id="sub"><option value="">全部小类</option></select></span>
      </div>
      <div class="field">
        <label for="model">模型</label>
        <span class="select-wrap"><select id="model"><option value="">全部模型</option></select></span>
      </div>
      <button class="shuffle" id="random" type="button" title="从当前结果里随机翻一张">
        <span>随机翻牌</span>
        <span class="ico" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M16 3h5v5M21 3l-7 7M8 21H3v-5M3 21l7-7M21 16v5h-5M14 14l7 7M3 8V3h5M10 10 3 3"/></svg></span>
      </button>
    </div>

    <section class="facet-panel" id="facetPanel" hidden aria-label="性感写真标签筛选"></section>

    <div class="listbar">
      <div class="results" id="results" aria-live="polite">正在加载作品…</div>
      <span class="listbar-line" aria-hidden="true"></span>
      <span class="listbar-note" id="listNote"></span>
      <div class="listbar-acts">
        <button type="button" class="sort-btn" id="exportFavBtn" hidden title="将已收藏的提示词导出为文本文件">导出收藏 ↓</button>
        <button type="button" class="sort-btn" id="reshuffleBtn" title="重新随机洗牌，换一批新图">
          <span class="ico" aria-hidden="true">↻</span>
          <span>换一批</span>
        </button>
        <div class="sort-seg" id="sortSeg" role="group" aria-label="排序方式">
          <button type="button" class="sort-seg-btn is-active" data-sort="shuffle" aria-pressed="true" title="随机漫游">随机</button>
          <button type="button" class="sort-seg-btn" data-sort="newest" aria-pressed="false" title="按最新入库日期倒序">最新</button>
          <button type="button" class="sort-seg-btn" data-sort="hot" aria-pressed="false" title="按热度从高到低排序">热度</button>
          <button type="button" class="sort-seg-btn" data-sort="seq" aria-pressed="false" title="按收录顺序排序">顺序</button>
        </div>
      </div>
    </div>

    <div class="grid" id="grid"></div>

    <div class="empty" id="empty" hidden>
      <div class="glyph" aria-hidden="true">∅</div>
      <p>没有找到符合条件的作品</p>
      <p class="hint">试试换一个分类，或者清空搜索与标签。</p>
      <button type="button" id="reset">清空筛选</button>
    </div>

    <div class="load-more-wrap"><button class="load-more" id="more" type="button" hidden>加载更多</button></div>

    <footer class="foot">
      <span>奇点造物所 · Prompt Gallery</span>
      <span>__PG_TOTAL__ 条 · 持续更新 · 2026</span>
    </footer>
  </main>
</div>

<dialog id="dlg" aria-labelledby="vtitle" aria-modal="true">
  <div class="viewer">
    <div class="stage" id="vstage">
      <canvas class="stage-ambient" id="vambient" width="14" height="14" aria-hidden="true"></canvas>
      <div class="stage-top">
        <span class="mono" id="vno"></span>
        <span class="roll-pill" id="vroll" hidden aria-live="polite"><span class="rdot" aria-hidden="true"></span><span id="vrollText">SHUFFLING</span></span>
        <button class="iconbtn" id="vclose" type="button" aria-label="关闭详情">×</button>
      </div>
      <div class="stage-img" id="vstageImg">
        <canvas class="stage-canvas" id="vcanvas" hidden aria-hidden="true"></canvas>
        <img id="vimg" alt="">
      </div>
      <button class="nav prev" id="vprev" type="button" aria-label="上一张">‹</button>
      <button class="nav next" id="vnext" type="button" aria-label="下一张">›</button>
      <div class="stage-bottom">
        <div class="film" id="vfilm" hidden></div>
        <div class="img-count" id="vcount" aria-live="polite" hidden></div>
      </div>
    </div>
    <aside class="panel" id="vpanel">
      <div class="panel-scroll">
        <div class="panel-head">
          <span class="mono" id="vcat"></span>
          <button class="iconbtn side-close" id="vcloseSide" type="button">关闭 ×</button>
        </div>
        <h2 id="vtitle"></h2>
        <p class="vtitle-en" id="vtitleEn" hidden></p>
        <div class="style-box" id="vstyleBox" hidden></div>
        <dl class="meta-grid" id="vmeta"></dl>
        <div class="prompt-head"><span class="mono">PROMPT</span><span class="mono" id="vchars"></span></div>
        <pre id="vprompt"></pre>
        <div class="panel-acts">
          <button class="copy-main" id="vcopy" type="button">复制提示词</button>
          <button class="reroll-btn" id="vreroll" type="button" title="从当前筛选结果再随机摇一张 (快捷键 R)">
            <span class="ico" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2v6h-6"/><path d="M21 13a9 9 0 1 1-2.64-6.36L21 8"/></svg></span>
            <span>再摇一次</span>
          </button>
        </div>
        <div class="panel-subacts">
          <button class="fav-act" id="vfav" type="button" title="收藏或取消收藏 (快捷键 F)">♡ 收藏</button>
          <button class="history-btn" id="vback" type="button" hidden title="回到上一张作品">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>
            <span id="vbackText">回看</span>
          </button>
          <a id="vopen" class="ghost-link" target="_blank" rel="noopener">打开图片 ↗</a>
        </div>
        <p class="keyhint">← → 切换图片 · R 再摇一次 · F 收藏 · ESC 关闭</p>
        <section class="sim-box" id="vsimBox" hidden aria-label="相似作品推荐">
          <div class="sim-head"><span class="mono">SIMILAR · 相似推荐</span></div>
          <div class="sim-grid" id="vsim"></div>
        </section>
        <button type="button" class="panel-contact" data-open-contact="1">
          <span>想要全套原图打包或进 AI 工具交流群？加主理人微信 / 关注公众号</span>
          <span aria-hidden="true">→</span>
        </button>
        <a class="panel-sponsor" href="https://cn.goingbus.com/?s=3at9AXEueB" target="_blank" rel="noopener noreferrer sponsored">
          <span class="panel-sponsor-l">
            <span class="panel-sponsor-t"><span>环球巴士 · AI 账号</span><span class="ad-pill">推广</span></span>
            <span class="panel-sponsor-s">GPT / Gemini 稳定合租 · 新用户首单 95 折</span>
          </span>
          <span class="panel-sponsor-r"><span class="panel-sponsor-cta">前往 ↗</span></span>
        </a>
      </div>
    </aside>
  </div>
</dialog>

<dialog id="contactDlg" class="contact-dlg" aria-labelledby="cdlgTitle" aria-modal="true">
  <div class="cdlg-wrap">
    <div class="cdlg-head">
      <div>
        <h3 class="cdlg-title" id="cdlgTitle">奇点造物所 · 交流与合作</h3>
        <p class="cdlg-sub">扫码加主理人微信或关注公众号，获取持续更新</p>
      </div>
      <button class="iconbtn side-close" id="cdlgClose" type="button" aria-label="关闭弹窗">关闭 ×</button>
    </div>
    <div class="cdlg-qr-card">
      <div class="cdlg-qr-grid">
        <div class="cdlg-qr-col">
          <div class="cdlg-qr-frame">
            <img src="../assets/wechat-group-2-0107.webp" alt="奇点造物所 AI 交流群 2 群二维码" loading="lazy" width="200" height="324">
          </div>
          <p class="cdlg-qr-label">AI 交流群【2 群】</p>
          <p class="cdlg-qr-hint">扫码直接入群（过期加右侧微信拉群）</p>
        </div>
        <div class="cdlg-qr-col">
          <div class="cdlg-qr-frame">
            <img src="../assets/wechat-qr.webp" alt="主理人微信二维码 LK" loading="lazy" width="200" height="295">
          </div>
          <p class="cdlg-qr-label">主理人微信 · LK</p>
          <p class="cdlg-qr-hint">备注「画廊」或「交流」</p>
        </div>
      </div>
      <div class="cdlg-copy-row" style="margin-top:12px">
        <button type="button" class="cdlg-btn" id="copyWxId">复制微信号 lukai391424</button>
        <button type="button" class="cdlg-btn" id="copyMpName">复制公众号「奇点造物所」</button>
      </div>
    </div>
    <div class="cdlg-mp">
      <img src="../assets/mp-qidian-card.png" alt="微信搜一搜：奇点造物所" loading="lazy">
      <p>关注公众号「奇点造物所」· 记录 AI 工具实测、踩坑日常与画廊更新</p>
    </div>
    <div class="cdlg-proj-row">
      <span>
        <span class="cdlg-proj-t">姐妹站 · Video Prompt Hub</span>
        <span class="cdlg-proj-s">6,399 条带真实画面的 AI 视频提示词暗房画廊（含 Muse 专区）</span>
      </span>
      <span class="cdlg-proj-links">
        <a class="cdlg-proj-pill is-primary" href="https://video.qidianforge.com/" target="_blank" rel="noopener">在线站 ↗</a>
        <a class="cdlg-proj-pill" href="https://github.com/lukaizj/video-prompt-hub" target="_blank" rel="noopener">GitHub ↗</a>
      </span>
    </div>
    <a class="cdlg-proj" href="https://github.com/lukaizj/gzh-article-pipeline" target="_blank" rel="noopener">
      <span>
        <span class="cdlg-proj-t">同作者开源 · 公众号自动写稿 Skill</span>
        <span class="cdlg-proj-s">gzh-article-pipeline：选题、AI 封面配图、排版到推草稿箱闭环</span>
      </span>
      <span class="cdlg-proj-arr" aria-hidden="true">↗</span>
    </a>
  </div>
</dialog>

<div class="toast" id="toast" role="status" aria-live="polite"></div>

<script src="works.js?v=__PG_WORKS_VER__"></script>
<script>
(function(){
'use strict';
var W = Array.isArray(window.PG_WORKS) ? window.PG_WORKS : [];
var CATS = Array.isArray(window.PG_CATEGORIES) ? window.PG_CATEGORIES : [];
var PROMPT_SHARDS = Array.isArray(window.PG_PROMPT_SHARDS) ? window.PG_PROMPT_SHARDS : [];
var PROMPTS_VER = window.PG_PROMPTS_VER || '';
var RECENT_META = window.PG_RECENT || null;
var OPENNANA_META = window.PG_OPENNANA || null;
var DATA_CACHE = 'pg-data-v1';
function cachedFetchJson(url, opts){
  if (!('caches' in window)) {
    return fetch(url, opts).then(function(res){ if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); });
  }
  return window.caches.open(DATA_CACHE).then(function(cache){
    return cache.match(url).then(function(hit){
      if (hit) return hit.json();
      return fetch(url, opts).then(function(res){
        if (!res.ok) throw new Error('HTTP ' + res.status);
        try { var putP = cache.put(url, res.clone()); if (putP && putP.catch) putP.catch(function(){}); } catch (e) {}
        return res.json();
      });
    });
  }).catch(function(err){
    if (err && err.name === 'AbortError') throw err;
    return fetch(url, opts).then(function(res){ if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); });
  });
}
var openNanaState = OPENNANA_META ? 'idle' : 'none';
var curatedCountTotal = W.length;
var promptMap = window.PG_PROMPTS || (window.PG_PROMPTS = Object.create(null));
var promptPromises = new Map();
var loadedShards = new Set();
var failedShards = new Set();
var inFlightShards = new Map();
var promptQueue = [];
var SHARD_CONCURRENCY = 6;
var PAGE_SIZE = 60;
var SEXY_CATEGORY = '性感写真';
var RECENT_CATEGORY = '__recent__';
var FAV_CATEGORY = '__fav__';
var FAV_STORAGE_KEY = 'pg_favs_v1';
var favIds = [];
var favSet = new Set();
try {
  var savedFavs = JSON.parse(window.localStorage.getItem(FAV_STORAGE_KEY) || '[]');
  if (Array.isArray(savedFavs)) {
    for (var fi0 = 0; fi0 < savedFavs.length; fi0++) {
      var fid = String(savedFavs[fi0] || '');
      if (fid && !favSet.has(fid)) { favSet.add(fid); favIds.push(fid); }
    }
  }
} catch (e) {}
function saveFavs(){
  try { window.localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(favIds)); } catch (e) {}
}
var FACETS = __PG_FACETS__;
var byId = function(id){ return document.getElementById(id); };
var grid = byId('grid'), catsEl = byId('cats'), srcEl = byId('src'), subEl = byId('sub'), modelEl = byId('model'), qEl = byId('q'), qclearEl = byId('qclear');
var facetPanel = byId('facetPanel'), resultsEl = byId('results'), emptyEl = byId('empty'), moreEl = byId('more');
var randomEl = byId('random'), resetEl = byId('reset'), toastEl = byId('toast');
var dlg = byId('dlg'), vstage = byId('vstage'), vstageImg = byId('vstageImg'), vambient = byId('vambient'), vcanvas = byId('vcanvas'), vpanel = byId('vpanel'), vroll = byId('vroll'), vrollText = byId('vrollText');
var vctx = vcanvas && vcanvas.getContext ? vcanvas.getContext('2d') : null;
var vambientCtx = vambient && vambient.getContext ? vambient.getContext('2d') : null;
var vimg = byId('vimg'), vtitle = byId('vtitle'), vtitleEn = byId('vtitleEn'), vstyleBox = byId('vstyleBox'), vmeta = byId('vmeta'), vprompt = byId('vprompt');
var vopen = byId('vopen'), vfav = byId('vfav'), vsimBox = byId('vsimBox'), vsim = byId('vsim'), vcopy = byId('vcopy'), vreroll = byId('vreroll'), vback = byId('vback'), vbackText = byId('vbackText'), vclose = byId('vclose'), vcloseSide = byId('vcloseSide');
var vprev = byId('vprev'), vnext = byId('vnext'), vcount = byId('vcount'), vfilm = byId('vfilm');
var vno = byId('vno'), vcat = byId('vcat'), vchars = byId('vchars');
var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!W.length) {
  document.body.classList.remove('is-entering');
  var stuckIntro = byId('intro');
  if (stuckIntro) stuckIntro.remove();
  resultsEl.textContent = '数据加载失败，请检查网络后刷新重试';
  moreEl.hidden = true;
  emptyEl.hidden = false;
  emptyEl.replaceChildren();
  var errGlyph = document.createElement('div'); errGlyph.className = 'glyph'; errGlyph.setAttribute('aria-hidden', 'true'); errGlyph.textContent = '!';
  var errTitle = document.createElement('p'); errTitle.textContent = '作品索引加载失败';
  var errHint = document.createElement('p'); errHint.className = 'hint'; errHint.textContent = '请检查网络连接，或稍后刷新页面重试。';
  var errBtn = document.createElement('button'); errBtn.type = 'button'; errBtn.textContent = '重新加载';
  errBtn.addEventListener('click', function(){ window.location.reload(); });
  emptyEl.append(errGlyph, errTitle, errHint, errBtn);
  return;
}

// 仅本地开发环境尝试优先加载全分辨率原图；线上 GitHub Pages 直接走缩略图，避免每次打开详情必发 404
var host = window.location.hostname;
var fullImageAvailable = window.location.protocol === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '[::1]';

// 预建 id -> work 索引和标签 Set 缓存，避免重复分配
var workById = new Map();
var shardBySlug = new Map();
for (var wi = 0; wi < W.length; wi++) {
  var item = W[wi];
  workById.set(item.id, item);
  if (Array.isArray(item.facets) && item.facets.length) item._tagSet = new Set(item.facets);
}
for (var si = 0; si < PROMPT_SHARDS.length; si++) shardBySlug.set(PROMPT_SHARDS[si].slug, PROMPT_SHARDS[si]);

var searchCache = new WeakMap();
var noteEl = byId('listNote');
var exportFavBtn = byId('exportFavBtn');
var reshuffleBtn = byId('reshuffleBtn');
var sortSegEl = byId('sortSeg');
var state = {cat:'', sub:'', src:'', model:'', q:'', sort:'shuffle', tags:new Set(), visibleCount:PAGE_SIZE};
var shuffleSeed = (Math.floor(Math.random() * 0x7fffffff) ^ (Date.now() & 0x7fffffff)) >>> 0;
function nextSeed(){
  shuffleSeed = (shuffleSeed + 0x9e3779b9 + Math.floor(Math.random() * 0x100000)) >>> 0;
}
function isBeautySpotlight(w){
  if (w.category === '性感写真') return true;
  if (w.category === '随手拍' && w.source === 'curated') return true;
  if (w.category === '人像写真') {
    var sub = w.subcategory || '';
    if (sub === '时尚人像' || sub === '高端女性杂志' || sub === '古风女生' || sub === '真人日漫' || sub === '时尚摄影') {
      return !/男性|男模|帅哥|男士|情侣|双人|油画|雕像/.test(w.title || '');
    }
    if (sub === '纯人物摄影') {
      var t = w.title || '';
      return /美女|少女|女生|女性|小姐姐|女模|御姐|甜妹|辣妹|女神/.test(t) && !/男|情侣|双人|油画|雕像|老人|儿童|合影|合照/.test(t);
    }
  }
  return false;
}
function seededShuffle(arr, seed){
  var n = arr.length;
  if (n < 2) return arr;
  var out = arr.slice();
  var s = (seed || 1) >>> 0;
  for (var i = n - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    var j = s % (i + 1);
    var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
  }
  return out;
}
function orderWorks(list){
  if (list.length < 2) return list;
  if (state.sort === 'newest') {
    return list.slice().sort(function(a, b){
      var da = a.date || '', db = b.date || '';
      if (db !== da) return db.localeCompare(da);
      return (a.seq || 0) - (b.seq || 0);
    });
  }
  if (state.sort === 'hot') {
    return list.slice().sort(function(a, b){
      var lb = Number(b.likes || 0), la = Number(a.likes || 0);
      if (lb !== la) return lb - la;
      return (a.seq || 0) - (b.seq || 0);
    });
  }
  if (state.cat === RECENT_CATEGORY) {
    return list.slice().sort(function(a, b){ return (a.seq || 0) - (b.seq || 0); });
  }
  if (state.sort === 'seq' || state.q.trim()) return list;
  // 全部视图下：首屏前 36 张优先从美女/写真/随手拍池中随机抽选，每次进来都养眼且不重样，后面全库自然混排
  if (!state.cat && !state.sub && !state.model) {
    var beauty = [], rest = [];
    for (var i = 0; i < list.length; i++) {
      if (isBeautySpotlight(list[i])) beauty.push(list[i]);
      else rest.push(list[i]);
    }
    var shBeauty = seededShuffle(beauty, shuffleSeed);
    var heroCount = Math.min(36, shBeauty.length);
    var hero = shBeauty.slice(0, heroCount);
    var tail = shBeauty.slice(heroCount).concat(rest);
    return hero.concat(seededShuffle(tail, (shuffleSeed ^ 0x5bf03635) >>> 0));
  }
  return seededShuffle(list, shuffleSeed);
}
function syncSortUI(){
  if (sortSegEl) {
    var btns = sortSegEl.querySelectorAll('button[data-sort]');
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].dataset.sort === state.sort;
      btns[i].classList.toggle('is-active', active);
      btns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }
  if (reshuffleBtn) reshuffleBtn.hidden = state.sort !== 'shuffle' || !!state.q.trim() || state.cat === FAV_CATEGORY || state.cat === RECENT_CATEGORY;
  if (exportFavBtn) exportFavBtn.hidden = state.cat !== FAV_CATEGORY || favSet.size === 0;
}
function syncFavModalBtn(){
  if (!vfav || !currentWork) return;
  var on = favSet.has(currentWork.id);
  vfav.classList.toggle('is-fav', on);
  vfav.textContent = on ? '♥ 已收藏' : '♡ 收藏';
  vfav.setAttribute('aria-pressed', on ? 'true' : 'false');
}
function toggleFavorite(work, cardBtn){
  if (!work) return;
  var on;
  if (favSet.has(work.id)) {
    favSet.delete(work.id);
    favIds = favIds.filter(function(id){ return id !== work.id; });
    on = false;
    showToast('已取消收藏');
  } else {
    favSet.add(work.id);
    favIds.unshift(work.id);
    on = true;
    showToast('已加入我的收藏');
  }
  saveFavs();
  if (cardBtn) {
    cardBtn.classList.toggle('is-fav', on);
    cardBtn.textContent = on ? '♥' : '♡';
    cardBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  } else {
    for (var i = 0; i < renderedCards.length; i++) {
      if (renderedCards[i].work.id === work.id) {
        var b = renderedCards[i].el.querySelector('.fav-btn');
        if (b) { b.classList.toggle('is-fav', on); b.textContent = on ? '♥' : '♡'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
        break;
      }
    }
  }
  if (currentWork && currentWork.id === work.id) syncFavModalBtn();
  if (state.cat === FAV_CATEGORY) {
    syncNavUI();
    applyFilters();
  } else {
    var favTabCt = catsEl.querySelector('button[data-cat="' + FAV_CATEGORY + '"] .ct');
    if (favTabCt) favTabCt.textContent = formatCount(favSet.size);
    syncSortUI();
  }
}
function exportFavorites(){
  if (!favIds.length) { showToast('收藏夹还是空的'); return; }
  var list = [];
  for (var i = 0; i < favIds.length; i++) {
    var w = workById.get(favIds[i]);
    if (w) list.push(w);
  }
  if (!list.length) { showToast('正在加载完整图库，请稍候再导出'); return; }
  showToast('正在整理 ' + list.length + ' 条收藏提示词…');
  Promise.all(list.map(function(w){
    return ensurePrompt(w).catch(function(){ return ''; }).then(function(p){ return {w:w, p:p}; });
  })).then(function(rows){
    var out = rows.map(function(r, idx){
      return '### ' + (idx + 1) + '. #' + r.w.seq + ' ' + (r.w.title || '未命名作品') +
        ' [' + [r.w.category, r.w.subcategory, r.w.model].filter(Boolean).join(' / ') + ']\n' +
        (r.p || '(无提示词)') + '\n';
    }).join('\n---\n\n');
    var blob = new Blob([out], {type: 'text/plain;charset=utf-8'});
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'prompt-gallery-favorites-' + rows.length + '.txt';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    showToast('已导出 ' + rows.length + ' 条收藏提示词');
  });
}
var filteredWorks = [];
var renderedCount = 0;
var gridCols = [];
var colHeights = [];
var renderedCards = [];
var currentWork = null;
var currentImages = [];
var currentImageIndex = 0;
var lastTrigger = null;
var rollSession = 0;
var rollRaf = 0;
var rollTimer = 0;
var landTimer = 0;
var isRolling = false;
var rollHistory = [];
var rollImgRefs = [];
var loadedThumbMap = new Map();
var lastRollIds = new Set();
var prewarmActive = false;
function cacheThumbImg(id, im){
  if (!im || !im.naturalWidth) return;
  if (loadedThumbMap.has(id)) loadedThumbMap.delete(id);
  loadedThumbMap.set(id, im);
  if (loadedThumbMap.size > 260) {
    var oldest = loadedThumbMap.keys().next().value;
    if (oldest !== undefined) loadedThumbMap.delete(oldest);
  }
}
function drawAmbient(im){
  if (!vambientCtx || !im || !im.naturalWidth) return;
  try {
    // 14x14 画布交由 GPU 双线性放大铺满背景，零 blur 着色器开销、丝滑过渡氛围色
    vambientCtx.drawImage(im, 0, 0, 14, 14);
  } catch (e) {}
}
function sizeRollCanvas(){
  if (!vcanvas || !vctx || !vstageImg) return;
  var cs = window.getComputedStyle(vstageImg);
  var pw = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  var ph = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  var boxW = Math.max(120, Math.round(vstageImg.clientWidth - pw));
  var boxH = Math.max(120, Math.round(vstageImg.clientHeight - ph));
  // 缩略图本身 <=720px，滚动期间用 1x 像素尺寸直接硬贴，避免 Retina 4 倍过度绘制
  vcanvas.width = boxW;
  vcanvas.height = boxH;
  vcanvas.style.width = boxW + 'px';
  vcanvas.style.height = boxH + 'px';
}
function drawRollCanvas(im){
  if (!vctx || !vcanvas || !im || !im.naturalWidth) return false;
  var nw = im.naturalWidth, nh = im.naturalHeight;
  var cw = vcanvas.width, ch = vcanvas.height;
  if (!cw || !ch) return false;
  var scale = Math.min(cw / nw, ch / nh);
  var dw = Math.round(nw * scale), dh = Math.round(nh * scale);
  var dx = Math.round((cw - dw) / 2), dy = Math.round((ch - dh) / 2);
  try {
    vctx.clearRect(0, 0, cw, ch);
    vctx.drawImage(im, dx, dy, dw, dh);
    return true;
  } catch (e) { return false; }
}
// 静默低并发预热（每次最多 2 路，不阻塞交互），让连续摇一摇永远有充足的已解码新图
function warmRandomDeck(pool, count){
  if (prewarmActive || !pool || !pool.length) return;
  var exclude = new Set(loadedThumbMap.keys());
  var picks = pickFreshRandoms(pool, exclude, count);
  if (!picks.length) return;
  prewarmActive = true;
  var idx = 0, inflight = 0;
  function pump(){
    if (isRolling) { prewarmActive = false; return; }
    while (inflight < 2 && idx < picks.length) {
      var w = picks[idx++];
      inflight++;
      (function(item){
        preloadDecodedThumb(assetPath(item.thumb), false).then(function(im){
          if (im) cacheThumbImg(item.id, im);
          inflight--;
          if (idx < picks.length && !isRolling) pump();
          else if (inflight === 0) prewarmActive = false;
        });
      })(w);
    }
    if (inflight === 0) prewarmActive = false;
  }
  pump();
}
var isComposing = false;
var searchTimer = 0;
var shardRefreshTimer = 0;
var resizeRaf = 0;
var toastTimer = 0;
var copyTimer = 0;

function formatCount(value){ return Number(value).toLocaleString('zh-CN'); }
function isRemoteUrl(value){ return /^https?:\/\//i.test(String(value || '')); }
function assetPath(value){
  if (!value) return '';
  return isRemoteUrl(value) || String(value).indexOf('data:') === 0 ? value : '../' + value;
}
function fullImagePath(work){ return assetPath(work.image); }
function extraThumbPath(value){
  if (isRemoteUrl(value)) return value;
  var name = String(value || '').split('/').pop().replace(/\.[^.]+$/, '');
  return '../images/thumbs/extra/' + name + '.webp';
}
function imageEntries(work){
  var entries = [{full:fullImagePath(work), thumb:assetPath(work.thumb)}];
  var extras = Array.isArray(work.extraImages) ? work.extraImages : [];
  for (var i = 0; i < extras.length; i++) {
    if (typeof extras[i] === 'string') entries.push({full:assetPath(extras[i]), thumb:extraThumbPath(extras[i])});
  }
  return entries;
}
function promptOf(work){
  if (!work || !work.hasPrompt) return '';
  var p = promptMap[work.id];
  return typeof p === 'string' ? p : '';
}
var promptShardPromises = new Map();
function loadPromptFromShard(work){
  if (!work || !work.promptShard) return Promise.reject(new Error('missing prompt shard'));
  var slug = work.promptShard;
  var pending = promptShardPromises.get(slug);
  if (!pending) {
    var shardUrl = 'prompts/' + encodeURIComponent(slug) + '.json' + (PROMPTS_VER ? '?v=' + encodeURIComponent(PROMPTS_VER) : '');
    pending = cachedFetchJson(shardUrl).then(function(map){
      promptShardPromises.delete(slug);
      return map;
    }).catch(function(error){
      promptShardPromises.delete(slug);
      throw error;
    });
    promptShardPromises.set(slug, pending);
  }
  return pending.then(function(map){
    if (map) {
      var ks = Object.keys(map);
      for (var i = 0; i < ks.length; i++) {
        promptMap[ks[i]] = map[ks[i]];
        var ww = workById.get(ks[i]);
        if (ww) searchCache.delete(ww);
      }
      loadedShards.add(slug);
    }
    if (!map || typeof map[work.id] !== 'string') throw new Error('prompt missing in shard');
    return map[work.id];
  });
}
function ensurePrompt(work){
  if (!work || !work.hasPrompt) return Promise.resolve('');
  var have = promptOf(work);
  if (have !== '') return Promise.resolve(have);
  if (promptPromises.has(work.id)) return promptPromises.get(work.id);
  var loadText;
  if (work.promptShard) {
    loadText = loadPromptFromShard(work);
  } else {
    loadText = fetch('../items/' + encodeURIComponent(work.id) + '.txt').then(function(res){
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    });
  }
  var p = loadText.then(function(text){
    var prompt = text.replace(/\n$/, '');
    promptMap[work.id] = prompt;
    searchCache.delete(work);
    promptPromises.delete(work.id);
    return prompt;
  }).catch(function(error){
    promptPromises.delete(work.id);
    throw error;
  });
  promptPromises.set(work.id, p);
  return p;
}
function workText(work){
  var value = searchCache.get(work);
  if (value === undefined) {
    var p = work.hasPrompt ? promptOf(work) : '';
    value = (work.title + ' ' + work.category + ' ' + work.subcategory + (work.model ? ' ' + work.model : '') + (work.keywords ? ' ' + work.keywords : '') + (p ? ' ' + p : '')).toLowerCase();
    searchCache.set(work, value);
  }
  return value;
}
function selectedInFacet(facetKey){
  var out = [];
  for (var f = 0; f < FACETS.length; f++) {
    if (FACETS[f].key !== facetKey) continue;
    for (var t = 0; t < FACETS[f].tags.length; t++) if (state.tags.has(FACETS[f].key + ':' + FACETS[f].tags[t].key)) out.push(FACETS[f].tags[t]);
  }
  return out;
}
function matchesFacet(work, facetKey){
  var sel = selectedInFacet(facetKey);
  if (!sel.length) return true;
  var tags = work._tagSet;
  if (!tags) return false;
  for (var i = 0; i < sel.length; i++) if (tags.has(facetKey + ':' + sel[i].key)) return true;
  return false;
}
function selectedTagsMatch(work){
  for (var f = 0; f < FACETS.length; f++) if (!matchesFacet(work, FACETS[f].key)) return false;
  return true;
}
function availableSubcategories(category){
  if (openNanaState === 'ready' || state.src) {
    var seenLive = new Map();
    for (var i = 0; i < W.length; i++) {
      var w = W[i];
      if (state.src && w.source !== state.src) continue;
      if (category && w.category !== category) continue;
      if (!w.subcategory) continue;
      seenLive.set(w.subcategory, (seenLive.get(w.subcategory) || 0) + 1);
    }
    return Array.from(seenLive, function(item){ return {name:item[0], count:item[1]}; }).sort(function(a, b){ return b.count - a.count || a.name.localeCompare(b.name, 'zh'); });
  }
  var list = category ? (CATS.find(function(item){ return item.name === category; }) || {subcategories:[]}).subcategories : CATS.reduce(function(acc, item){ return acc.concat(item.subcategories || []); }, []);
  var seen = new Map();
  for (var j = 0; j < list.length; j++) seen.set(list[j].name, (seen.get(list[j].name) || 0) + Number(list[j].count || 0));
  return Array.from(seen, function(item){ return {name:item[0], count:item[1]}; }).sort(function(a, b){ return b.count - a.count || a.name.localeCompare(b.name, 'zh'); });
}
function syncNavUI(push){
  var catCounts = null;
  var subCounts = new Map();
  var modelCounts = new Map();
  var useLive = !OPENNANA_META || openNanaState === 'ready' || state.src === 'curated';
  if (useLive) {
    if (state.src) catCounts = new Map();
    var targetSrc = state.src;
    var targetCat = (state.cat === FAV_CATEGORY || state.cat === RECENT_CATEGORY) ? '' : state.cat;
    for (var i = 0; i < W.length; i++) {
      var w = W[i];
      if (targetSrc && w.source !== targetSrc) continue;
      if (state.cat === FAV_CATEGORY && !favSet.has(w.id)) continue;
      if (state.cat === RECENT_CATEGORY && (!RECENT_META || w.date !== RECENT_META.date)) continue;
      if (catCounts) catCounts.set(w.category, (catCounts.get(w.category) || 0) + 1);
      if (targetCat && w.category !== targetCat) continue;
      if (w.subcategory) subCounts.set(w.subcategory, (subCounts.get(w.subcategory) || 0) + 1);
      if (w.model) modelCounts.set(w.model, (modelCounts.get(w.model) || 0) + 1);
    }
  }
  // 1) categories
  catsEl.replaceChildren();
  var allTotal = OPENNANA_META ? OPENNANA_META.total : W.length;
  if (state.src === 'curated') allTotal = curatedCountTotal;
  else if (state.src === 'opennana') allTotal = OPENNANA_META ? OPENNANA_META.count : 0;
  if (!useLive && state.src) {
    catCounts = new Map();
    for (var m = 0; m < CATS.length; m++) {
      catCounts.set(CATS[m].name, Math.max(0, Number(CATS[m].count || 0) - Number(CATS[m].curatedCount || 0)));
    }
  }
  var all = [{name:'', count:allTotal}];
  if (RECENT_META && RECENT_META.count > 0) {
    all.push({name:RECENT_CATEGORY, label:'最近更新', count:RECENT_META.count, isRecent:true, dateShort:String(RECENT_META.date || '').slice(5)});
  }
  all.push({name:FAV_CATEGORY, label:'我的收藏', count:favSet.size, isFav:true});
  all = all.concat(CATS.map(function(c){
    var ct = state.src ? (catCounts.get(c.name) || 0) : Number(c.count || 0);
    return {name:c.name, count:ct};
  }));
  for (var ci = 0; ci < all.length; ci++) {
    var item = all[ci];
    if (item.name && !item.isFav && !item.isRecent && !item.count && state.cat !== item.name) continue;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'tab' + (item.isFav ? ' is-fav-tab' : '') + (item.isRecent ? ' is-recent-tab' : '') + (state.cat === item.name ? ' on' : '');
    button.dataset.cat = item.name;
    button.setAttribute('aria-pressed', state.cat === item.name ? 'true' : 'false');
    var dot = document.createElement('span'); dot.className = 'dot'; dot.setAttribute('aria-hidden', 'true');
    var nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = item.label || item.name || '全部';
    if (item.isRecent && item.dateShort) {
      var dp = document.createElement('span'); dp.className = 'tab-date-pill'; dp.textContent = item.dateShort;
      nm.appendChild(dp);
    }
    var ct = document.createElement('span'); ct.className = 'ct'; ct.textContent = (item.isRecent ? '+' : '') + formatCount(item.count);
    button.append(dot, nm, ct);
    catsEl.appendChild(button);
  }
  // 2) subcategories
  subEl.replaceChildren();
  var subFirst = document.createElement('option'); subFirst.value = ''; subFirst.textContent = '全部小类'; subEl.appendChild(subFirst);
  var subList;
  if (useLive) {
    subList = Array.from(subCounts, function(x){ return {name:x[0], count:x[1]}; }).sort(function(a, b){ return b.count - a.count || a.name.localeCompare(b.name, 'zh'); });
  } else {
    subList = availableSubcategories(state.cat);
  }
  for (var si = 0; si < subList.length; si++) {
    var sopt = document.createElement('option');
    sopt.value = subList[si].name;
    sopt.textContent = subList[si].name + ' ' + formatCount(subList[si].count);
    subEl.appendChild(sopt);
  }
  subEl.value = subList.some(function(x){ return x.name === state.sub; }) ? state.sub : '';
  // 3) models
  if (modelEl) {
    modelEl.replaceChildren();
    var mFirst = document.createElement('option'); mFirst.value = ''; mFirst.textContent = '全部模型'; modelEl.appendChild(mFirst);
    var mList = useLive
      ? Array.from(modelCounts, function(x){ return {name:x[0], count:x[1]}; }).sort(function(a, b){ return b.count - a.count; })
      : (OPENNANA_META && Array.isArray(OPENNANA_META.models) && state.src !== 'curated' ? OPENNANA_META.models : []);
    for (var mi = 0; mi < mList.length; mi++) {
      var mopt = document.createElement('option');
      mopt.value = mList[mi].name;
      mopt.textContent = mList[mi].name + ' ' + formatCount(mList[mi].count);
      modelEl.appendChild(mopt);
    }
    modelEl.value = mList.some(function(x){ return x.name === state.model; }) ? state.model : '';
  }
  // 扩展库加载完成前，临时选项可能不包含直链指定的筛选值。
  var changed = useLive && (state.sub !== subEl.value || (modelEl && state.model !== modelEl.value));
  if (changed) {
    state.sub = subEl.value;
    if (modelEl) state.model = modelEl.value;
  }
  if (push || changed) syncUrl(!!push);
}
function fillSubs(){ syncNavUI(); }
function fillModels(){ syncNavUI(); }
function renderCategories(){ syncNavUI(); }
function renderFacetPanel(baseList){
  facetPanel.replaceChildren();
  facetPanel.hidden = state.cat !== SEXY_CATEGORY;
  if (facetPanel.hidden) return;
  var head = document.createElement('div'); head.className = 'facet-head';
  var title = document.createElement('span'); title.className = 'facet-title'; title.textContent = '标签筛选 / TAGS';
  var help = document.createElement('span'); help.className = 'facet-help'; help.textContent = '根据标题与提示词自动推导，可跨维度组合。';
  head.append(title, help);
  if (state.tags.size) {
    var clear = document.createElement('button'); clear.type = 'button'; clear.className = 'facet-clear'; clear.dataset.clear = '1'; clear.textContent = '清空标签 ×';
    head.appendChild(clear);
  }
  facetPanel.appendChild(head);
  for (var f = 0; f < FACETS.length; f++) {
    var facet = FACETS[f];
    var group = document.createElement('div'); group.className = 'facet-group';
    var label = document.createElement('span'); label.className = 'facet-label'; label.textContent = facet.label;
    group.appendChild(label);
    // 单次遍历统计当前维度下每个标签的命中数
    var counts = Object.create(null);
    var prefix = facet.key + ':';
    for (var w = 0; w < baseList.length; w++) {
      var work = baseList[w];
      var matchOthers = true;
      for (var j = 0; j < FACETS.length; j++) {
        if (FACETS[j].key === facet.key) continue;
        if (!matchesFacet(work, FACETS[j].key)) { matchOthers = false; break; }
      }
      if (!matchOthers || !work.facets) continue;
      for (var k = 0; k < work.facets.length; k++) {
        var fk = work.facets[k];
        if (fk.indexOf(prefix) === 0) counts[fk] = (counts[fk] || 0) + 1;
      }
    }
    for (var t = 0; t < facet.tags.length; t++) {
      var tag = facet.tags[t];
      var key = prefix + tag.key;
      var total = counts[key] || 0;
      if (!total && !state.tags.has(key)) continue;
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'tag' + (state.tags.has(key) ? ' on' : '');
      button.dataset.tag = key;
      button.setAttribute('aria-pressed', state.tags.has(key) ? 'true' : 'false');
      var tLabel = document.createElement('span'); tLabel.textContent = tag.label;
      var tCount = document.createElement('span'); tCount.className = 'count'; tCount.textContent = formatCount(total);
      button.append(tLabel, tCount);
      group.appendChild(button);
    }
    if (group.children.length > 1) facetPanel.appendChild(group);
  }
}
var SEARCH_SYNONYMS = {
  '赛博朋克':['cyberpunk'], 'cyberpunk':['赛博朋克'],
  '旗袍':['cheongsam','qipao'], 'cheongsam':['旗袍'], 'qipao':['旗袍'],
  '汉服':['hanfu'], 'hanfu':['汉服'],
  '古风':['chinese traditional','hanfu','古装'], '国风':['chinese style','水墨'],
  '水彩':['watercolor'], 'watercolor':['水彩'],
  '油画':['oil painting'], 'oil':['油画'],
  '水墨':['ink wash','ink painting'], '素描':['sketch','pencil drawing'], '线稿':['line art','lineart'],
  '胶片':['film','kodak','fujifilm','35mm','analog'], 'film':['胶片'],
  '日系':['japanese','tokyo'], '二次元':['anime','manga'], 'anime':['二次元','动漫'], '动漫':['anime','manga'],
  '极简':['minimalist','minimalism'], 'minimalist':['极简'],
  '黑丝':['black stockings','pantyhose','black tights'], '丝袜':['stockings','pantyhose','tights'], 'stockings':['丝袜','黑丝'],
  '比基尼':['bikini'], 'bikini':['比基尼'], '泳池':['pool','swimming pool'], '海滩':['beach'], 'beach':['海滩'],
  '樱花':['cherry blossom','sakura'], 'sakura':['樱花'],
  '霓虹':['neon'], 'neon':['霓虹'], '雨夜':['rainy night','rain'], '雨天':['rain','rainy'],
  '电影感':['cinematic'], 'cinematic':['电影感'], '写实':['photorealistic','hyperrealistic','realistic'],
  '海报':['poster'], 'poster':['海报'], '香水':['perfume'], '咖啡':['coffee'], '美食':['food','culinary'],
  '机甲':['mecha','cybernetic'], '跑车':['sports car','supercar'],
  '雪景':['snow','snowy','winter'], '森林':['forest'], '夕阳':['sunset','golden hour'], '日落':['sunset','golden hour'], 'sunset':['日落','夕阳'],
  '黑白':['black and white','monochrome'], 'monochrome':['黑白'],
  '微缩':['miniature','diorama','isometric'], '粘土':['clay'], '盲盒':['blind box','pop mart','chibi'],
  '蒸汽波':['vaporwave'], '哥特':['gothic'], '婚纱':['wedding dress','bridal'], '女仆':['maid'],
  '教室':['classroom'], '街头':['street'], '人像':['portrait'], '自拍':['selfie'],
  '建筑':['architecture'], '室内':['interior'], '星空':['starry sky','galaxy','milky way'],
  '复古':['retro','vintage'], 'vintage':['复古'], '奇幻':['fantasy'], '科幻':['sci-fi','scifi'],
  '像素':['pixel art'], '浮世绘':['ukiyo-e'], '吉卜力':['ghibli'], 'ghibli':['吉卜力'], '皮克斯':['pixar'], 'pixar':['皮克斯'],
  '猫':['cat','kitten'], '狗':['dog','puppy'], '花':['flower','floral']
};
function buildQueryGroups(raw){
  var trimmed = String(raw || '').trim().toLowerCase();
  if (!trimmed) return [];
  var tokens = trimmed.split(/\s+/).filter(Boolean);
  var groups = [];
  for (var i = 0; i < tokens.length; i++) {
    var tk = tokens[i];
    var syns = SEARCH_SYNONYMS[tk];
    groups.push(syns ? [tk].concat(syns) : [tk]);
  }
  return groups;
}
function textMatchesGroups(text, groups){
  for (var i = 0; i < groups.length; i++) {
    var alts = groups[i];
    var ok = false;
    for (var j = 0; j < alts.length; j++) {
      if (text.indexOf(alts[j]) !== -1) { ok = true; break; }
    }
    if (!ok) return false;
  }
  return true;
}
function baseFilter(){
  var groups = buildQueryGroups(state.q);
  var out = [];
  var src = state.src, cat = state.cat, sub = state.sub, model = state.model;
  if (cat === FAV_CATEGORY) {
    for (var f = 0; f < favIds.length; f++) {
      var fw = workById.get(favIds[f]);
      if (!fw) continue;
      if (src && fw.source !== src) continue;
      if (sub && fw.subcategory !== sub) continue;
      if (model && fw.model !== model) continue;
      if (groups.length && !textMatchesGroups(workText(fw), groups)) continue;
      out.push(fw);
    }
    return out;
  }
  for (var i = 0; i < W.length; i++) {
    var work = W[i];
    if (src && work.source !== src) continue;
    if (cat === RECENT_CATEGORY) {
      if (!RECENT_META || work.date !== RECENT_META.date) continue;
    } else if (cat && work.category !== cat) continue;
    if (sub && work.subcategory !== sub) continue;
    if (model && work.model !== model) continue;
    if (groups.length && !textMatchesGroups(workText(work), groups)) continue;
    out.push(work);
  }
  return out;
}
function applyFilters(){
  var base = baseFilter();
  renderFacetPanel(base);
  var matched = state.cat === SEXY_CATEGORY ? base.filter(selectedTagsMatch) : base;
  filteredWorks = orderWorks(matched);
  state.visibleCount = PAGE_SIZE;
  syncSortUI();
  renderGrid(true);
}
function showToast(msg){
  toastEl.textContent = msg;
  toastEl.classList.add('is-show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(function(){ toastEl.classList.remove('is-show'); }, 1500);
}
function copyText(text){
  if (!text) return Promise.resolve(false);
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(function(){ return true; }).catch(function(){ return legacyCopy(text); });
  }
  return Promise.resolve(legacyCopy(text));
}
function legacyCopy(text){
  try {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.appendChild(ta); ta.select();
    var ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (error) { return false; }
}
function neededPromptShards(){
  return PROMPT_SHARDS.filter(function(s){
    if (state.cat && state.cat !== FAV_CATEGORY && state.cat !== RECENT_CATEGORY && s.cat !== state.cat) return false;
    if (state.src && s.source && s.source !== state.src) return false;
    return true;
  });
}
function updateListNote(){
  if (!noteEl) return;
  if (openNanaState === 'loading' && state.src !== 'curated') {
    noteEl.textContent = '正在同步完整图库…';
    return;
  }
  if (!state.q.trim()) { noteEl.textContent = ''; return; }
  var needed = neededPromptShards();
  var done = 0, failed = 0, active = 0;
  for (var i = 0; i < needed.length; i++) {
    var slug = needed[i].slug;
    if (loadedShards.has(slug)) done++;
    else if (failedShards.has(slug)) failed++;
    else if (inFlightShards.has(slug) || promptQueue.indexOf(slug) >= 0) active++;
  }
  if (active > 0) {
    noteEl.textContent = '加载提示词索引 ' + done + '/' + needed.length + '…';
    return;
  }
  if (failed > 0) {
    noteEl.textContent = '部分提示词索引加载失败';
    return;
  }
  noteEl.textContent = '';
}
function cancelIrrelevantShards(){
  var neededSet = new Set();
  if (state.q.trim()) {
    var needed = neededPromptShards();
    for (var i = 0; i < needed.length; i++) neededSet.add(needed[i].slug);
  }
  promptQueue = promptQueue.filter(function(slug){ return neededSet.has(slug); });
  inFlightShards.forEach(function(controller, slug){
    if (!neededSet.has(slug)) {
      controller.abort();
      inFlightShards.delete(slug);
    }
  });
}
function refreshSearchIncremental(){
  var base = baseFilter();
  renderFacetPanel(base);
  var next = state.cat === SEXY_CATEGORY ? base.filter(selectedTagsMatch) : base;
  var samePrefix = renderedCount >= PAGE_SIZE && next.length >= renderedCount;
  if (samePrefix) {
    for (var i = 0; i < renderedCount; i++) {
      if (next[i] !== filteredWorks[i]) { samePrefix = false; break; }
    }
  }
  filteredWorks = next;
  if (samePrefix) {
    resultsEl.textContent = '共 ' + formatCount(filteredWorks.length) + ' 条 · 已显示 ' + formatCount(renderedCount) + ' 条';
    emptyEl.hidden = filteredWorks.length !== 0;
    moreEl.hidden = renderedCount >= filteredWorks.length;
    moreEl.textContent = moreEl.hidden ? '' : '加载更多 · 还有 ' + formatCount(filteredWorks.length - renderedCount) + ' 条 ↓';
    randomEl.disabled = filteredWorks.length === 0;
    updateListNote();
  } else {
    state.visibleCount = Math.max(PAGE_SIZE, renderedCount);
    renderGrid(true);
  }
}
function scheduleShardRefresh(){
  if (shardRefreshTimer || !state.q.trim()) return;
  shardRefreshTimer = window.setTimeout(function(){
    shardRefreshTimer = 0;
    if (state.q.trim()) refreshSearchIncremental();
  }, 240);
}
function loadShard(slug){
  var controller = typeof AbortController === 'function' ? new AbortController() : null;
  if (controller) inFlightShards.set(slug, controller);
  else inFlightShards.set(slug, {abort:function(){}});
  var shardUrl = 'prompts/' + slug + '.json' + (PROMPTS_VER ? '?v=' + encodeURIComponent(PROMPTS_VER) : '');
  return cachedFetchJson(shardUrl, controller ? {signal: controller.signal} : undefined).then(function(map){
    inFlightShards.delete(slug);
    loadedShards.add(slug);
    var groups = buildQueryGroups(state.q);
    var hasNewHit = false;
    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i++) {
      var id = keys[i], text = map[id];
      promptMap[id] = text;
      var w = workById.get(id);
      if (w) searchCache.delete(w);
      if (groups.length && !hasNewHit && text && textMatchesGroups(w ? workText(w) : text.toLowerCase(), groups)) hasNewHit = true;
    }
    if (hasNewHit) scheduleShardRefresh();
  }).catch(function(err){
    inFlightShards.delete(slug);
    if (err && err.name === 'AbortError') return;
    failedShards.add(slug);
  }).then(function(){
    pumpPromptQueue();
    if (!inFlightShards.size && !promptQueue.length && shardRefreshTimer && state.q.trim()) {
      window.clearTimeout(shardRefreshTimer);
      shardRefreshTimer = 0;
      refreshSearchIncremental();
    }
  });
}
function pumpPromptQueue(){
  if (!state.q.trim()) {
    cancelIrrelevantShards();
    updateListNote();
    return;
  }
  while (inFlightShards.size < SHARD_CONCURRENCY && promptQueue.length) {
    var slug = promptQueue.shift();
    if (!slug || loadedShards.has(slug) || failedShards.has(slug) || inFlightShards.has(slug)) continue;
    if (!shardBySlug.has(slug)) continue;
    loadShard(slug);
  }
  updateListNote();
}
function queuePromptSearch(){
  cancelIrrelevantShards();
  if (!state.q.trim()) { updateListNote(); return; }
  var needed = neededPromptShards();
  for (var i = 0; i < needed.length; i++) {
    var slug = needed[i].slug;
    if (loadedShards.has(slug) || failedShards.has(slug) || inFlightShards.has(slug) || promptQueue.indexOf(slug) >= 0) continue;
    promptQueue.push(slug);
  }
  pumpPromptQueue();
}
function quickCopy(work, button){
  if (!work.hasPrompt || button.dataset.busy === '1') return;
  button.dataset.busy = '1';
  if (!promptOf(work)) button.textContent = '读取中…';
  ensurePrompt(work).then(function(prompt){
    return copyText(prompt).then(function(ok){
      button.dataset.busy = '0';
      if (!ok) { button.textContent = '失败'; showToast('复制失败，请打开后手动复制'); }
      else { button.textContent = '已复制'; button.classList.add('is-done'); showToast('提示词已复制'); }
      window.setTimeout(function(){ button.textContent = '复制'; button.classList.remove('is-done'); }, 1300);
    });
  }).catch(function(){
    button.dataset.busy = '0'; button.textContent = '复制';
    showToast('提示词加载失败，请稍后重试');
  });
}
var firstScreenHeroReady = 0;
var firstScreenHeroCallback = null;
function markHeroImgSettled(){
  if (!firstScreenHeroCallback) return;
  firstScreenHeroReady++;
  if (firstScreenHeroReady >= 3) {
    var cb = firstScreenHeroCallback;
    firstScreenHeroCallback = null;
    cb();
  }
}
function cardFor(work, idx){
  var article = document.createElement('article');
  article.className = 'work';
  var openBtn = document.createElement('button');
  openBtn.type = 'button'; openBtn.className = 'work-open';
  openBtn.setAttribute('aria-label', '打开第 ' + work.seq + ' 条：' + (work.title || '未命名作品'));
  var media = document.createElement('span'); media.className = 'media';
  var hasKnownRatio = !!(work.width && work.height);
  media.style.aspectRatio = hasKnownRatio ? (work.width + ' / ' + work.height) : '3 / 4';
  var img = document.createElement('img');
  img.loading = idx < 6 ? 'eager' : 'lazy';
  img.decoding = 'async';
  if (idx < 3) img.fetchPriority = 'high';
  img.alt = '';
  img.src = assetPath(work.thumb);
  media.appendChild(img);
  var badges = document.createElement('span'); badges.className = 'badges';
  if (RECENT_META && work.date === RECENT_META.date) {
    var nb = document.createElement('span'); nb.className = 'new-badge'; nb.textContent = 'NEW';
    badges.appendChild(nb);
  }
  var no = document.createElement('span'); no.className = 'no'; no.textContent = String(work.seq).padStart(3, '0');
  badges.appendChild(no);
  var extraCount = Array.isArray(work.extraImages) ? work.extraImages.length : 0;
  if (extraCount) { var multi = document.createElement('span'); multi.className = 'multi'; multi.textContent = '+' + extraCount + ' 图'; badges.appendChild(multi); }
  if (state.sort === 'hot' && work.likes > 0) {
    var heat = document.createElement('span');
    heat.className = 'heat';
    heat.textContent = '♥ ' + formatCount(work.likes);
    badges.appendChild(heat);
  }
  media.appendChild(badges);
  if (work.excerpt) {
    var peek = document.createElement('span'); peek.className = 'peek';
    peek.textContent = work.excerpt;
    media.appendChild(peek);
  }
  var heroSettled = false;
  var settleHero = function(){ if (idx < 3 && !heroSettled) { heroSettled = true; markHeroImgSettled(); } };
  var onImgReady = function(){
    if (!hasKnownRatio && img.naturalWidth && img.naturalHeight) {
      media.style.aspectRatio = img.naturalWidth + ' / ' + img.naturalHeight;
    }
    media.classList.add('is-loaded');
    cacheThumbImg(work.id, img);
    settleHero();
  };
  img.addEventListener('load', onImgReady, {once:true});
  img.addEventListener('error', function(){ media.classList.add('is-loaded'); img.alt = '缩略图暂不可用'; settleHero(); }, {once:true});
  if (img.complete && img.naturalWidth) onImgReady();
  openBtn.appendChild(media);
  var caption = document.createElement('span'); caption.className = 'caption';
  var title = document.createElement('span'); title.className = 'c-title'; title.textContent = work.title || '未命名作品';
  var cat = document.createElement('span'); cat.className = 'c-cat'; cat.textContent = work.subcategory || work.category || '';
  caption.append(title, cat);
  openBtn.appendChild(caption);
  openBtn.addEventListener('click', function(){ openViewer(work, openBtn); });
  article.appendChild(openBtn);
  var acts = document.createElement('span');
  acts.className = 'card-acts';
  var isFav = favSet.has(work.id);
  var fb = document.createElement('button');
  fb.type = 'button';
  fb.className = 'fav-btn' + (isFav ? ' is-fav' : '');
  fb.textContent = isFav ? '♥' : '♡';
  fb.title = isFav ? '取消收藏' : '加入收藏';
  fb.setAttribute('aria-label', (isFav ? '取消收藏' : '收藏') + '第 ' + work.seq + ' 条');
  fb.setAttribute('aria-pressed', isFav ? 'true' : 'false');
  fb.addEventListener('click', function(event){ event.stopPropagation(); toggleFavorite(work, fb); });
  acts.appendChild(fb);
  if (work.hasPrompt) {
    var qc = document.createElement('button');
    qc.type = 'button'; qc.className = 'quick-copy'; qc.textContent = '复制';
    qc.title = '复制这条提示词';
    qc.setAttribute('aria-label', '复制第 ' + work.seq + ' 条的提示词');
    qc.addEventListener('click', function(event){ event.stopPropagation(); quickCopy(work, qc); });
    acts.appendChild(qc);
  }
  article.appendChild(acts);
  return article;
}
function calcColCount(){
  var vw = window.innerWidth;
  if (vw <= 620) return 2;
  var minW = vw <= 860 ? 200 : (vw <= 1180 ? 210 : 250);
  var gap = vw <= 1180 ? 12 : 16;
  var gw = grid.clientWidth || (vw - (vw > 860 ? 340 : 32));
  return Math.max(2, Math.floor((gw + gap) / (minW + gap)));
}
function cardWeight(work){
  var ratio = (work.width && work.height) ? (work.height / work.width) : 1.25;
  return Math.min(2.6, Math.max(0.45, ratio)) + 0.22;
}
function shortestColIndex(){
  var idx = 0, min = colHeights[0];
  for (var i = 1; i < colHeights.length; i++) {
    if (colHeights[i] < min) { min = colHeights[i]; idx = i; }
  }
  return idx;
}
function initColumns(count){
  grid.replaceChildren();
  gridCols = new Array(count);
  colHeights = new Array(count);
  var frag = document.createDocumentFragment();
  for (var i = 0; i < count; i++) {
    var col = document.createElement('div');
    col.className = 'grid-col';
    gridCols[i] = col;
    colHeights[i] = 0;
    frag.appendChild(col);
  }
  grid.appendChild(frag);
}
function relayoutColumns(){
  var count = calcColCount();
  if (count === gridCols.length || !renderedCards.length) return;
  initColumns(count);
  var frags = gridCols.map(function(){ return document.createDocumentFragment(); });
  for (var i = 0; i < renderedCards.length; i++) {
    var entry = renderedCards[i];
    var ci = shortestColIndex();
    frags[ci].appendChild(entry.el);
    colHeights[ci] += cardWeight(entry.work);
  }
  for (var c = 0; c < gridCols.length; c++) gridCols[c].appendChild(frags[c]);
}
var AUTO_LOAD_LIMIT = 4;
var autoLoadCount = 0;
function renderGrid(reset){
  if (reset) {
    renderedCount = 0;
    renderedCards = [];
    autoLoadCount = 0;
    initColumns(calcColCount());
  } else if (!gridCols.length) {
    initColumns(calcColCount());
  }
  var target = Math.min(state.visibleCount, filteredWorks.length);
  if (target > renderedCount) {
    var frags = gridCols.map(function(){ return document.createDocumentFragment(); });
    for (var i = renderedCount; i < target; i++) {
      var work = filteredWorks[i];
      var el = cardFor(work, i);
      var ci = shortestColIndex();
      frags[ci].appendChild(el);
      colHeights[ci] += cardWeight(work);
      renderedCards.push({work:work, el:el});
    }
    for (var c = 0; c < gridCols.length; c++) if (frags[c].childNodes.length) gridCols[c].appendChild(frags[c]);
    renderedCount = target;
  }
  var isFavEmpty = state.cat === FAV_CATEGORY && filteredWorks.length === 0 && !(openNanaState === 'loading' && favIds.length > 0);
  if (isFavEmpty) {
    var ep = emptyEl.querySelector('p:not(.hint)');
    var eh = emptyEl.querySelector('.hint');
    if (ep) ep.textContent = '收藏夹还是空的';
    if (eh) eh.textContent = '点击任意卡片右上角或详情弹窗里的 ♡，即可保存到本地收藏夹。';
  } else {
    var ep2 = emptyEl.querySelector('p:not(.hint)');
    var eh2 = emptyEl.querySelector('.hint');
    if (ep2) ep2.textContent = '没有找到符合条件的作品';
    if (eh2) eh2.textContent = '试试换一个分类，或者清空搜索与标签。';
  }
  resultsEl.textContent = (filteredWorks.length === 0 && openNanaState === 'loading' && state.src !== 'curated' && !(state.cat === FAV_CATEGORY && favIds.length === 0))
    ? '正在加载完整图库…'
    : ('共 ' + formatCount(filteredWorks.length) + ' 条 · 已显示 ' + formatCount(renderedCount) + ' 条');
  emptyEl.hidden = filteredWorks.length !== 0 || (openNanaState === 'loading' && state.src !== 'curated' && !(state.cat === FAV_CATEGORY && favIds.length === 0));
  moreEl.hidden = renderedCount >= filteredWorks.length;
  moreEl.textContent = moreEl.hidden ? '' : '加载更多 · 还有 ' + formatCount(filteredWorks.length - renderedCount) + ' 条 ↓';
  randomEl.disabled = filteredWorks.length === 0;
  updateListNote();
}
function syncUrl(push){
  var url = new URL(window.location.href);
  url.search = '';
  if (state.q) url.searchParams.set('q', state.q);
  if (state.cat) url.searchParams.set('cat', state.cat === FAV_CATEGORY ? 'fav' : state.cat === RECENT_CATEGORY ? 'recent' : state.cat);
  if (state.sub) url.searchParams.set('sub', state.sub);
  if (state.src) url.searchParams.set('src', state.src);
  if (state.model) url.searchParams.set('model', state.model);
  if (state.sort === 'seq' || state.sort === 'hot' || state.sort === 'newest') url.searchParams.set('sort', state.sort);
  if (state.tags.size) url.searchParams.set('tags', Array.from(state.tags).join(','));
  var next = url.pathname + (url.search ? url.search : '') + url.hash;
  if (next === window.location.pathname + window.location.search + window.location.hash) return;
  if (push) window.history.pushState(null, '', next);
  else window.history.replaceState(null, '', next);
}
function readUrl(){
  var params = new URLSearchParams(window.location.search);
  state.q = params.get('q') || '';
  var wantedSrc = params.get('src') || '';
  state.src = (wantedSrc === 'curated' || wantedSrc === 'opennana') ? wantedSrc : '';
  var wantedCat = params.get('cat') || '';
  state.cat = wantedCat === 'fav' ? FAV_CATEGORY : wantedCat === 'recent' ? RECENT_CATEGORY : (CATS.some(function(item){ return item.name === wantedCat; }) ? wantedCat : '');
  state.sub = params.get('sub') || '';
  state.model = params.get('model') || '';
  var wantedSort = params.get('sort') || '';
  state.sort = (wantedSort === 'seq' || wantedSort === 'hot' || wantedSort === 'newest') ? wantedSort : 'shuffle';
  state.tags.clear();
  if (state.cat === SEXY_CATEGORY) {
    var valid = new Set();
    FACETS.forEach(function(facet){ facet.tags.forEach(function(tag){ valid.add(facet.key + ':' + tag.key); }); });
    (params.get('tags') || '').split(',').forEach(function(tag){ if (valid.has(tag)) state.tags.add(tag); });
  }
}
function buildFilm(){
  vfilm.replaceChildren();
  vfilm.hidden = currentImages.length < 2;
  if (currentImages.length < 2) return;
  for (var i = 0; i < currentImages.length; i++) {
    (function(index){
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'film-item'; b.setAttribute('aria-label', '查看第 ' + (index + 1) + ' 张');
      var im = document.createElement('img'); im.src = currentImages[index].thumb; im.alt = ''; im.loading = 'lazy';
      b.appendChild(im);
      b.addEventListener('click', function(){ setViewerImage(index); });
      vfilm.appendChild(b);
    })(i);
  }
}
function setViewerImage(index){
  if (!currentImages.length) return;
  currentImageIndex = (index + currentImages.length) % currentImages.length;
  var entry = currentImages[currentImageIndex];
  var label = (currentWork && currentWork.title ? currentWork.title : '作品') + '，第 ' + (currentImageIndex + 1) + ' 张';
  var remoteFull = isRemoteUrl(entry.full);
  var primarySrc = ((fullImageAvailable || remoteFull) && entry.full) ? entry.full : entry.thumb;
  vimg.alt = label;
  vimg.dataset.fallback = primarySrc === entry.thumb ? '1' : '0';
  vimg.classList.add('is-loading');
  var revealFinal = function(){
    vimg.classList.remove('is-loading');
    if (vcanvas && !isRolling) { vcanvas.hidden = true; vimg.hidden = false; }
    drawAmbient(vimg);
  };
  vimg.onload = revealFinal;
  vimg.onerror = function(){
    if (vimg.dataset.fallback === '1') {
      vimg.classList.remove('is-loading');
      if (vcanvas && !isRolling) { vcanvas.hidden = true; vimg.hidden = false; }
      vimg.alt = label + '（图片暂不可用）';
      return;
    }
    if (!remoteFull) fullImageAvailable = false;
    vimg.dataset.fallback = '1';
    vopen.href = entry.thumb;
    vimg.src = entry.thumb;
  };
  vimg.src = primarySrc;
  if (vimg.complete && vimg.naturalWidth) revealFinal();
  else {
    var cachedThumb = currentWork ? loadedThumbMap.get(currentWork.id) : null;
    if (cachedThumb) drawAmbient(cachedThumb);
  }
  vopen.href = primarySrc;
  vcount.hidden = currentImages.length < 2;
  vcount.textContent = currentImages.length > 1 ? (currentImageIndex + 1) + ' / ' + currentImages.length : '';
  vprev.disabled = currentImages.length < 2;
  vnext.disabled = currentImages.length < 2;
  var items = vfilm.children;
  for (var i = 0; i < items.length; i++) {
    var active = i === currentImageIndex;
    items[i].classList.toggle('is-active', active);
    items[i].setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  var activeItem = items[currentImageIndex];
  if (activeItem && vfilm.scrollWidth > vfilm.clientWidth) {
    var br = activeItem.getBoundingClientRect(), fr = vfilm.getBoundingClientRect();
    var target = vfilm.scrollLeft + (br.left - fr.left) - (vfilm.clientWidth - br.width) / 2;
    vfilm.scrollTo({left: target, behavior: reduceMotion ? 'auto' : 'smooth'});
  }
}
function addMeta(label, value){
  if (!value) return;
  var wrap = document.createElement('div');
  var dt = document.createElement('dt'); dt.textContent = label;
  var dd = document.createElement('dd'); dd.textContent = value;
  wrap.append(dt, dd); vmeta.appendChild(wrap);
}
function cancelRoll(){
  rollSession++;
  isRolling = false;
  if (rollRaf) { window.cancelAnimationFrame(rollRaf); rollRaf = 0; }
  window.clearTimeout(rollTimer); rollTimer = 0;
  window.clearTimeout(landTimer); landTimer = 0;
  rollImgRefs = [];
  if (vcanvas) vcanvas.hidden = true;
  vimg.hidden = false;
  dlg.classList.remove('is-rolling', 'is-winner');
  vstage.classList.remove('is-rolling', 'is-winner');
  vpanel.classList.remove('is-rolling');
  vimg.classList.remove('is-landed');
  vreroll.classList.remove('is-spin');
  vroll.classList.remove('is-done');
  vroll.hidden = true;
  syncRollHistoryBtn();
}
function syncRollHistoryBtn(){
  var canBack = !isRolling && rollHistory.length > 1;
  vback.hidden = !canBack;
  vback.disabled = !canBack;
  if (canBack) vbackText.textContent = '回看 (' + (rollHistory.length - 1) + ')';
}
function syncRerollState(){
  var pool = filteredWorks.length ? filteredWorks : baseFilter();
  vreroll.disabled = isRolling || pool.length < 2;
  vreroll.title = pool.length < 2 ? '当前筛选仅 1 条作品' : '从当前筛选结果再随机摇一张 (快捷键 R)';
  syncRollHistoryBtn();
}
function renderStyleExtras(work){
  var hasEn = !!(work && work.titleEn);
  vtitle.classList.toggle('has-en', hasEn);
  vtitleEn.hidden = !hasEn;
  vtitleEn.textContent = hasEn ? work.titleEn : '';
  vstyleBox.replaceChildren();
  var hasKeys = !!(work && Array.isArray(work.keys) && work.keys.length);
  var hasColors = !!(work && Array.isArray(work.colors) && work.colors.length);
  var hasNote = !!(work && work.note);
  if (!hasKeys && !hasColors && !hasNote) {
    vstyleBox.hidden = true;
    return;
  }
  if (hasKeys) {
    var keysRow = document.createElement('div');
    keysRow.className = 'style-keys';
    for (var i = 0; i < work.keys.length; i++) {
      var pill = document.createElement('span');
      pill.className = 'style-key';
      pill.textContent = work.keys[i];
      keysRow.appendChild(pill);
    }
    vstyleBox.appendChild(keysRow);
  }
  if (hasColors) {
    var colRow = document.createElement('div');
    colRow.className = 'style-colors';
    for (var c = 0; c < work.colors.length; c++) {
      (function(hex){
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'swatch';
        btn.title = '点击复制色号 ' + hex;
        var dot = document.createElement('span');
        dot.className = 'swatch-dot';
        dot.style.background = hex;
        var code = document.createElement('span');
        code.textContent = hex;
        btn.append(dot, code);
        btn.addEventListener('click', function(){
          copyText(hex).then(function(ok){
            showToast(ok ? ('已复制色号 ' + hex) : '复制失败');
          });
        });
        colRow.appendChild(btn);
      })(work.colors[c]);
    }
    vstyleBox.appendChild(colRow);
  }
  if (hasNote) {
    var noteEl = document.createElement('p');
    noteEl.className = 'style-note';
    noteEl.textContent = work.note;
    vstyleBox.appendChild(noteEl);
  }
  vstyleBox.hidden = false;
}
function renderSimilarWorks(work){
  if (!vsimBox || !vsim || !work) return;
  vsim.replaceChildren();
  var sameSub = [], sameCat = [];
  for (var i = 0; i < W.length; i++) {
    var cand = W[i];
    if (cand.id === work.id) continue;
    if (cand.category !== work.category) continue;
    if (work.subcategory && cand.subcategory === work.subcategory) sameSub.push(cand);
    else sameCat.push(cand);
  }
  var picks = [];
  var seen = new Set([work.id]);
  function pickFrom(arr, need){
    var tries = 0;
    while (picks.length < need && arr.length && tries < need * 10) {
      tries++;
      var x = arr[Math.floor(Math.random() * arr.length)];
      if (!seen.has(x.id)) { seen.add(x.id); picks.push(x); }
    }
  }
  pickFrom(sameSub, 6);
  if (picks.length < 6) pickFrom(sameCat, 6);
  if (!picks.length) { vsimBox.hidden = true; return; }
  for (var j = 0; j < picks.length; j++) {
    (function(sw){
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sim-item';
      b.title = sw.title || ('#' + sw.seq);
      var im = document.createElement('img');
      im.src = assetPath(sw.thumb);
      im.loading = 'lazy';
      im.decoding = 'async';
      im.alt = '';
      var cap = document.createElement('span');
      cap.textContent = sw.title || ('#' + sw.seq);
      b.append(im, cap);
      b.addEventListener('click', function(){
        if (currentWork && (!rollHistory.length || rollHistory[rollHistory.length - 1] !== currentWork)) {
          rollHistory.push(currentWork);
        }
        rollHistory.push(sw);
        if (rollHistory.length > 30) rollHistory.shift();
        populateViewer(sw);
        var sc = vpanel.querySelector('.panel-scroll');
        if (sc) sc.scrollTop = 0;
      });
      vsim.appendChild(b);
    })(picks[j]);
  }
  vsimBox.hidden = false;
}
function populateViewer(work){
  currentWork = work;
  currentImages = imageEntries(work);
  vtitle.textContent = work.title || '未命名作品';
  renderStyleExtras(work);
  vno.textContent = 'No. ' + String(work.seq).padStart(3, '0');
  vcat.textContent = [work.category, work.subcategory].filter(Boolean).join(' / ');
  vmeta.replaceChildren();
  window.clearTimeout(copyTimer);
  vcopy.classList.remove('is-ok'); vcopy.dataset.busy = '0';
  if (!work.hasPrompt) {
    vchars.textContent = '';
    vprompt.textContent = '(无提示词)';
    vcopy.disabled = true; vcopy.textContent = '无提示词';
  } else {
    var cachedPrompt = promptOf(work);
    vchars.textContent = work.promptLen ? work.promptLen + ' 字' : '';
    if (cachedPrompt) {
      vprompt.textContent = cachedPrompt;
      vcopy.disabled = false; vcopy.textContent = '复制提示词';
    } else {
      vprompt.textContent = '提示词加载中…';
      vcopy.disabled = true; vcopy.textContent = '读取中…';
      ensurePrompt(work).then(function(prompt){
        if (currentWork !== work) return;
        vprompt.textContent = prompt || '(无提示词)';
        vcopy.disabled = false; vcopy.textContent = '复制提示词';
      }).catch(function(){
        if (currentWork !== work) return;
        vprompt.textContent = '提示词加载失败，请点击「重试」';
        vcopy.disabled = false; vcopy.textContent = '重试';
      });
    }
  }
  addMeta('分类', work.category);
  addMeta('小类', work.subcategory);
  if (work.width && work.height) addMeta('画幅', work.width + ' × ' + work.height);
  addMeta('编号', '#' + work.seq);
  if (work.model) addMeta('模型', work.model);
  if (work.date) addMeta('日期', work.date);
  if (work.likes !== undefined) addMeta('热度', '♥ ' + formatCount(work.likes));
  addMeta('图数', currentImages.length + ' 张');
  syncFavModalBtn();
  syncRerollState();
  buildFilm();
  setViewerImage(0);
  renderSimilarWorks(work);
}
function openViewer(work, trigger){
  cancelRoll();
  rollHistory = [];
  if (!dlg.open) lastTrigger = trigger || null;
  populateViewer(work);
  if (!dlg.open) { dlg.showModal(); vclose.focus(); }
}
function createRollingMetaSlots(){
  vmeta.replaceChildren();
  var labels = ['分类', '小类', '画幅', '编号'];
  var nodes = new Array(labels.length);
  for (var i = 0; i < labels.length; i++) {
    var wrap = document.createElement('div');
    var dt = document.createElement('dt'); dt.textContent = labels[i];
    var dd = document.createElement('dd');
    wrap.append(dt, dd);
    vmeta.appendChild(wrap);
    nodes[i] = dd;
  }
  return nodes;
}
function pickFreshRandoms(pool, excludeSet, count){
  var out = [];
  var guard = 0;
  while (out.length < count && excludeSet.size < pool.length && guard < count * 12) {
    guard++;
    var cand = pool[Math.floor(Math.random() * pool.length)];
    if (!excludeSet.has(cand.id)) { excludeSet.add(cand.id); out.push(cand); }
  }
  return out;
}
function shuffleArray(arr){
  for (var i = arr.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
  return arr;
}
function preloadDecodedThumb(src, highPriority){
  return new Promise(function(resolve){
    var im = new Image();
    im.decoding = 'async';
    if (highPriority) im.fetchPriority = 'high';
    var settled = false;
    var done = function(ok){ if (settled) return; settled = true; resolve(ok ? im : null); };
    var finishDecode = function(){
      if (typeof im.decode === 'function') im.decode().then(function(){ done(true); }, function(){ done(true); });
      else done(true);
    };
    im.onload = finishDecode;
    im.onerror = function(){ done(false); };
    im.src = src;
    if (im.complete && im.naturalWidth) finishDecode();
  });
}
function rollRandom(trigger){
  var pool = filteredWorks.length ? filteredWorks : baseFilter();
  if (!pool.length) return;
  if (isRolling) return;
  var wasOpen = dlg.open;
  var prevWork = wasOpen ? currentWork : null;
  if (!wasOpen) {
    lastTrigger = trigger || null;
    rollHistory = [];
  } else if (prevWork && (!rollHistory.length || rollHistory[rollHistory.length - 1] !== prevWork)) {
    rollHistory.push(prevWork);
  }
  cancelRoll();
  if (reduceMotion || pool.length === 1) {
    var singlePool = (pool.length > 1 && prevWork) ? pool.filter(function(w){ return w !== prevWork; }) : pool;
    var chosen = singlePool[Math.floor(Math.random() * singlePool.length)];
    rollHistory.push(chosen);
    populateViewer(chosen);
    dlg.classList.add('is-winner');
    vstage.classList.add('is-winner');
    if (!dlg.open) { dlg.showModal(); vreroll.focus(); }
    return;
  }

  // 选定最终中奖作品，并立即高优先级预加载中奖图 + 完整提示词
  var targetPool = (pool.length > 1 && prevWork) ? pool.filter(function(w){ return w !== prevWork; }) : pool;
  var targetWork = targetPool[Math.floor(Math.random() * targetPool.length)];

  // 1) 从全池所有已解码缓存里随机打乱抽取（每个元素自带真实 HTMLImageElement，同步 blit 0 延迟）
  var allCachedInPool = [];
  for (var i = 0; i < pool.length; i++) {
    var pw = pool[i];
    if (loadedThumbMap.has(pw.id) && pw.id !== targetWork.id && (!prevWork || pw.id !== prevWork.id)) {
      allCachedInPool.push(pw);
    }
  }
  shuffleArray(allCachedInPool);
  var cachedFreshFirst = [];
  var cachedOlder = [];
  for (var ci = 0; ci < allCachedInPool.length; ci++) {
    if (lastRollIds.has(allCachedInPool[ci].id)) cachedOlder.push(allCachedInPool[ci]);
    else cachedFreshFirst.push(allCachedInPool[ci]);
  }
  var cachedPool = cachedFreshFirst.concat(cachedOlder).slice(0, 32);

  // 2) 限流温和补给（最多 3 路并发，共 22 张新鲜随机图），杜绝 34 路并发解码抢占主线程造成掉帧！
  var freshExclude = new Set([targetWork.id]);
  if (prevWork) freshExclude.add(prevWork.id);
  lastRollIds.forEach(function(id){ if (pool.length > 80) freshExclude.add(id); });
  var freshCandidates = pickFreshRandoms(pool, freshExclude, 22);

  var session = ++rollSession;
  isRolling = true;
  currentWork = null;
  currentImages = [];
  rollImgRefs = [];

  var targetImgEl = loadedThumbMap.get(targetWork.id) || null;
  var targetImgDone = targetImgEl
    ? Promise.resolve(true)
    : preloadDecodedThumb(assetPath(targetWork.thumb), true).then(function(im){
        if (im && session === rollSession) {
          targetImgEl = im;
          rollImgRefs.push(im);
          cacheThumbImg(targetWork.id, im);
        }
        return !!im;
      });
  if (targetWork.hasPrompt) ensurePrompt(targetWork).catch(function(){});

  var freshQueue = [];
  var shownInRoll = new Set();
  var firstFreshResolve = null;
  var firstFreshPromise = new Promise(function(resolve){ firstFreshResolve = resolve; });
  var freshCursor = 0, freshInflight = 0;

  function pumpFreshStream(){
    if (session !== rollSession || !isRolling) return;
    while (freshInflight < 3 && freshCursor < freshCandidates.length) {
      var fw = freshCandidates[freshCursor++];
      var existing = loadedThumbMap.get(fw.id);
      if (existing) {
        if (!shownInRoll.has(fw.id)) freshQueue.push({work: fw, img: existing});
        if (freshQueue.length >= 2 && firstFreshResolve) { firstFreshResolve(); firstFreshResolve = null; }
        continue;
      }
      freshInflight++;
      (function(item){
        preloadDecodedThumb(assetPath(item.thumb), false).then(function(im){
          freshInflight--;
          if (im && session === rollSession) {
            rollImgRefs.push(im);
            cacheThumbImg(item.id, im);
            if (!shownInRoll.has(item.id)) freshQueue.push({work: item, img: im});
            if (freshQueue.length >= 2 && firstFreshResolve) { firstFreshResolve(); firstFreshResolve = null; }
          }
          pumpFreshStream();
        });
      })(fw);
    }
  }
  pumpFreshStream();

  // 严格对标参考站 3.1s 节奏曲线：前 2.0s 恒定 66.7ms (60Hz 整 4 帧) 巡航 -> 最后 ~1.0s 急刹 -> 停前最后一变定格
  var delays = [
    67, 67, 67, 67, 67, 67, 67, 67, 67, 67,
    67, 67, 67, 67, 67, 67, 67, 67, 67, 67,
    67, 67, 67, 67, 67, 67, 67, 67, 67, 67,
    83, 100, 125, 160, 217, 333
  ];
  // 预计算累计时间轴，用 requestAnimationFrame 锁死 vsync，彻底消除 setTimeout 抖动与掉拍
  var schedule = new Array(delays.length + 1);
  schedule[0] = 0;
  for (var si = 0; si < delays.length; si++) schedule[si + 1] = schedule[si] + delays[si];

  dlg.classList.remove('is-winner');
  dlg.classList.add('is-rolling');
  vstage.classList.remove('is-winner');
  vstage.classList.add('is-rolling');
  vpanel.classList.add('is-rolling');
  vreroll.classList.add('is-spin');
  syncRerollState();
  vroll.classList.remove('is-done');
  vrollText.textContent = '3 秒随机选中中…';
  vroll.hidden = false;
  vfilm.hidden = true;
  vcount.hidden = true;
  vprev.disabled = true;
  vnext.disabled = true;
  vcopy.disabled = true;
  vcopy.classList.remove('is-ok');
  vcopy.textContent = '抽选中…';
  vchars.textContent = '';

  if (!dlg.open) dlg.showModal();
  sizeRollCanvas();
  if (vcanvas && vctx) {
    vcanvas.hidden = false;
    vimg.hidden = true;
    if (prevWork) {
      var prevIm = loadedThumbMap.get(prevWork.id) || (vimg.complete && vimg.naturalWidth ? vimg : null);
      if (prevIm) drawRollCanvas(prevIm);
    }
  }

  var metaNodes = createRollingMetaSlots();
  var lastShownId = prevWork ? prevWork.id : '';
  var nextRollRecord = new Set();

  function showInterim(w, im, updateAmbient){
    var drawn = im ? drawRollCanvas(im) : false;
    if (!drawn) {
      if (vcanvas) vcanvas.hidden = true;
      vimg.hidden = false;
      vimg.src = assetPath(w.thumb);
    } else if (vcanvas && vcanvas.hidden) {
      vcanvas.hidden = false;
      vimg.hidden = true;
    }
    if (updateAmbient && im) drawAmbient(im);
    vno.textContent = 'No. ' + String(w.seq).padStart(3, '0');
    vcat.textContent = [w.category, w.subcategory].filter(Boolean).join(' / ');
    vtitle.textContent = w.title || '未命名作品';
    metaNodes[0].textContent = w.category || '';
    metaNodes[1].textContent = w.subcategory || '';
    metaNodes[2].textContent = (w.width && w.height) ? (w.width + ' × ' + w.height) : '';
    metaNodes[3].textContent = '#' + w.seq;
    vchars.textContent = w.promptLen ? w.promptLen + ' 字' : '';
    vprompt.textContent = w.excerpt ? (w.excerpt + '…') : '正在从 ' + formatCount(pool.length) + ' 条作品中随机翻牌…';
    lastShownId = w.id;
    shownInRoll.add(w.id);
    nextRollRecord.add(w.id);
  }

  // 已有足够缓存图时 0ms 立刻起跑；仅首次冷启动且缓存不足时最多等 150ms
  var startGate = cachedPool.length >= 6
    ? Promise.resolve()
    : Promise.race([firstFreshPromise, new Promise(function(resolve){ window.setTimeout(resolve, 150); })]);

  startGate.then(function(){
    if (session !== rollSession || !dlg.open) return;
    var cachedCursor = 0;
    var fallbackList = [];

    function nextReadyEntry(){
      while (freshQueue.length) {
        var fe = freshQueue.shift();
        if (!shownInRoll.has(fe.work.id) && fe.work.id !== targetWork.id && fe.img && fe.img.naturalWidth) {
          fallbackList.push(fe);
          return fe;
        }
      }
      while (cachedCursor < cachedPool.length) {
        var cw = cachedPool[cachedCursor++];
        var cim = loadedThumbMap.get(cw.id);
        if (cim && cim.naturalWidth && !shownInRoll.has(cw.id) && cw.id !== targetWork.id) {
          var ce = {work: cw, img: cim};
          fallbackList.push(ce);
          return ce;
        }
      }
      if (fallbackList.length > 1) {
        for (var t = 0; t < 6; t++) {
          var pick = fallbackList[Math.floor(Math.random() * fallbackList.length)];
          if (pick.work.id !== lastShownId && pick.work.id !== targetWork.id) return pick;
        }
      }
      if (fallbackList.length) return fallbackList[0];
      return {work: targetWork, img: targetImgEl};
    }

    function finishLock(){
      if (rollRaf) { window.cancelAnimationFrame(rollRaf); rollRaf = 0; }
      if (session !== rollSession || !dlg.open) return;
      isRolling = false;
      rollTimer = 0;
      lastRollIds = nextRollRecord;
      lastRollIds.add(targetWork.id);
      rollHistory.push(targetWork);
      if (rollHistory.length > 30) rollHistory.shift();
      if (targetImgEl && vcanvas && vctx) {
        drawRollCanvas(targetImgEl);
        drawAmbient(targetImgEl);
      }
      dlg.classList.remove('is-rolling');
      dlg.classList.add('is-winner');
      vstage.classList.remove('is-rolling');
      vstage.classList.add('is-winner');
      vpanel.classList.remove('is-rolling');
      vreroll.classList.remove('is-spin');
      populateViewer(targetWork);
      vroll.classList.add('is-done');
      vrollText.textContent = 'LOCKED · 已选中';
      if (document.activeElement !== vreroll) vreroll.focus();
      landTimer = window.setTimeout(function(){
        if (session !== rollSession) return;
        rollImgRefs = [];
        vroll.hidden = true;
        vroll.classList.remove('is-done');
        // 落定空闲后静默预热下一批 12 张随机图，让下次「再摇一次」0 延迟更丝滑
        warmRandomDeck(pool, 12);
      }, 950);
    }

    var startAt = 0;
    var stepIdx = 0;
    var finalStep = delays.length;

    function frameLoop(now){
      if (session !== rollSession || !dlg.open) return;
      if (!startAt) startAt = now;
      var elapsed = now - startAt;
      if (elapsed >= schedule[stepIdx]) {
        // 如果主线程偶发抖动跨越了时间点，只前进 1 帧并平滑校正，避免连跳失真
        if (stepIdx < finalStep) {
          var entry = nextReadyEntry();
          var isSlow = stepIdx >= finalStep - 6;
          showInterim(entry.work, entry.img, isSlow || (stepIdx % 2 === 0));
          if (stepIdx === finalStep - 4) vrollText.textContent = '即将锁定…';
          stepIdx++;
        } else {
          rollRaf = 0;
          if (targetImgEl) finishLock();
          else Promise.race([targetImgDone, new Promise(function(resolve){ window.setTimeout(resolve, 400); })]).then(finishLock);
          return;
        }
      }
      rollRaf = window.requestAnimationFrame(frameLoop);
    }
    rollRaf = window.requestAnimationFrame(frameLoop);
  });
}
function closeViewer(){ cancelRoll(); if (dlg.open) dlg.close(); }
function copyPrompt(){
  if (!currentWork) return;
  var work = currentWork;
  if (!work.hasPrompt) { showToast('这条没有提示词'); return; }
  if (vcopy.dataset.busy === '1') return;
  vcopy.dataset.busy = '1';
  if (!promptOf(work)) { vcopy.disabled = true; vcopy.textContent = '读取中…'; }
  ensurePrompt(work).then(function(prompt){
    if (currentWork !== work) return null;
    vprompt.textContent = prompt || '(无提示词)';
    vcopy.disabled = false;
    return copyText(prompt);
  }).then(function(ok){
    vcopy.dataset.busy = '0';
    if (ok === null) return;
    if (ok) { vcopy.textContent = '已复制 ✓'; vcopy.classList.add('is-ok'); showToast('提示词已复制'); }
    else { vcopy.textContent = '复制失败'; }
    window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(function(){ vcopy.textContent = '复制提示词'; vcopy.classList.remove('is-ok'); }, 1600);
  }).catch(function(){
    vcopy.dataset.busy = '0'; vcopy.disabled = false; vcopy.textContent = '重试';
    if (currentWork === work) vprompt.textContent = '提示词加载失败，请点击「重试」';
    showToast('提示词加载失败，请稍后重试');
  });
}
function isTypingTarget(target){
  if (!target) return false;
  var tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}
function triggerSearch(){
  state.q = qEl.value;
  qclearEl.hidden = !qEl.value;
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(function(){
    syncUrl(false);
    applyFilters();
    queuePromptSearch();
  }, 180);
}

function loadOpenNanaExpansion(){
  if (!OPENNANA_META || openNanaState !== 'idle') return;
  openNanaState = 'loading';
  updateListNote();
  var expUrl = OPENNANA_META.file + (OPENNANA_META.v ? '?v=' + encodeURIComponent(OPENNANA_META.v) : '');
  cachedFetchJson(expUrl).then(function(d){
    var p = d.p, c = d.c, s = d.s, m = d.m, sh = d.sh, fk = d.f, r = d.r;
    var expandUrl = function(pfxIdx, suf){ return pfxIdx >= 0 ? (p[pfxIdx] + suf) : suf; };
    var idx = 0, CHUNK = 3500;
    function hydrateChunk(){
      var end = Math.min(idx + CHUNK, r.length);
      for (; idx < end; idx++) {
        var x = r[idx];
        var id = 'on-' + x[0];
        var imgUrl = expandUrl(x[7], x[8]);
        var thumbUrl = x[10] == null ? imgUrl : expandUrl(x[9], x[10]);
        var o = {
          id: id,
          seq: x[1],
          title: x[2],
          category: c[x[3]] || '',
          subcategory: s[x[4]] || '',
          width: x[5] || 0,
          height: x[6] || 0,
          image: imgUrl,
          thumb: thumbUrl,
          hasPrompt: x[11] > 0,
          promptLen: x[11],
          promptShard: sh[x[12]] || '',
          source: 'opennana',
        };
        if (x[13]) o.excerpt = x[13];
        if (x[14] != null) o.model = m[x[14]];
        if (x[15]) o.date = x[15];
        if (x[16] != null) o.likes = x[16];
        if (x[17]) o.keywords = x[17];
        if (x[18]) {
          var fi = x[18], fa = new Array(fi.length);
          for (var k = 0; k < fi.length; k++) fa[k] = fk[fi[k]];
          o.facets = fa;
          o._tagSet = new Set(fa);
        }
        W.push(o);
        workById.set(id, o);
      }
      if (idx < r.length) { window.setTimeout(hydrateChunk, 0); return; }
      openNanaState = 'ready';
      syncNavUI();
      var prevCount = renderedCount;
      var base = baseFilter();
      renderFacetPanel(base);
      var matchedFull = state.cat === SEXY_CATEGORY ? base.filter(selectedTagsMatch) : base;
      var orderedFull = orderWorks(matchedFull);
      var hotTopChanged = state.sort === 'hot' && prevCount > 0 && orderedFull.length > 0 && orderedFull.slice(0, Math.min(prevCount, orderedFull.length)).some(function(w, idx){ return filteredWorks[idx] !== w; });
      if (prevCount === 0 || state.src === 'opennana' || state.model || state.q.trim() || state.cat === FAV_CATEGORY || hotTopChanged) {
        filteredWorks = orderedFull;
        state.visibleCount = PAGE_SIZE;
        renderGrid(true);
      } else {
        // 保留已渲染的首屏卡片不动（零闪屏），把新接入的扩展图混排到后续队列中
        var kept = filteredWorks.slice(0, prevCount);
        var keptIds = new Set();
        for (var ki = 0; ki < kept.length; ki++) keptIds.add(kept[ki].id);
        var tailRest = [];
        for (var oi = 0; oi < orderedFull.length; oi++) {
          if (!keptIds.has(orderedFull[oi].id)) tailRest.push(orderedFull[oi]);
        }
        filteredWorks = kept.concat(tailRest);
        resultsEl.textContent = '共 ' + formatCount(filteredWorks.length) + ' 条 · 已显示 ' + formatCount(renderedCount) + ' 条';
        moreEl.hidden = renderedCount >= filteredWorks.length;
        moreEl.textContent = moreEl.hidden ? '' : '加载更多 · 还有 ' + formatCount(filteredWorks.length - renderedCount) + ' 条 ↓';
        randomEl.disabled = filteredWorks.length === 0;
        updateListNote();
      }
      if (state.q.trim()) queuePromptSearch();
    }
    hydrateChunk();
  }).catch(function(){
    openNanaState = 'error';
    updateListNote();
    if (filteredWorks.length === 0) {
      resultsEl.textContent = '共 0 条 · 完整图库加载失败';
      emptyEl.hidden = false;
    }
  });
}

readUrl();
qEl.value = state.q;
qclearEl.hidden = !state.q;
if (srcEl) srcEl.value = state.src;
if (OPENNANA_META) openNanaState = 'loading';
syncNavUI();
applyFilters();
if (state.q.trim()) queuePromptSearch();
// 让首屏前 3 张高优图独占带宽先出图，再启动 1.65MB 扩展索引拉取（空视图如纯扩展分类/模型直链则 0ms 立即拉取）
if (OPENNANA_META) {
  var startExpansion = function(){
    if (openNanaState === 'loading') { openNanaState = 'idle'; loadOpenNanaExpansion(); }
  };
  if (filteredWorks.length === 0 || state.model || state.q.trim()) {
    startExpansion();
  } else {
    var expTimer = window.setTimeout(startExpansion, 650);
    firstScreenHeroCallback = function(){
      window.clearTimeout(expTimer);
      startExpansion();
    };
  }
}

// 奇点入场幕帘：首访展示约 460ms 优雅退场（与 works.js 下载自然重叠），同会话刷新迅速淡出，点击可立即跳过
(function dismissIntro(){
  var introEl = byId('intro');
  if (!introEl) { document.body.classList.remove('is-entering'); return; }
  var done = false;
  var finish = function(){
    if (done) return;
    done = true;
    document.body.classList.remove('is-entering');
    introEl.classList.add('is-out');
    window.setTimeout(function(){ if (introEl.parentNode) introEl.remove(); }, 580);
  };
  introEl.addEventListener('click', finish, {once:true});
  var seen = false;
  try { seen = window.sessionStorage.getItem('pg_entered') === '1'; window.sessionStorage.setItem('pg_entered', '1'); } catch (e) {}
  var minShow = reduceMotion ? 0 : (seen ? 140 : 460);
  var elapsed = Date.now() - (window.__PG_INTRO_T0 || Date.now());
  var wait = Math.max(0, minShow - elapsed);
  if (wait <= 16) window.requestAnimationFrame(finish);
  else window.setTimeout(finish, wait);
})();

// 页面空闲 2.4s 后静默低并发预热 16 张全库随机缩略图，避免与首屏图片及扩展索引抢占带宽
window.setTimeout(function(){
  warmRandomDeck(filteredWorks.length ? filteredWorks : W, 16);
}, 2400);

// 清理过期版本的本地 Cache Storage 数据 + 注册轻量 SW 持久化缓存带哈希的 works.js
window.setTimeout(function(){
  if ('caches' in window) {
    window.caches.open(DATA_CACHE).then(function(cache){
      return cache.keys().then(function(keys){
        for (var i = 0; i < keys.length; i++) {
          var u = new URL(keys[i].url);
          var v = u.searchParams.get('v') || '';
          if (u.pathname.indexOf('/works-opennana.json') >= 0 && OPENNANA_META && v !== OPENNANA_META.v) cache.delete(keys[i]);
          else if (u.pathname.indexOf('/prompts/') >= 0 && PROMPTS_VER && v !== PROMPTS_VER) cache.delete(keys[i]);
        }
      });
    }).catch(function(){});
  }
  if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || host === 'localhost' || host === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(function(){});
  }
}, 3200);

if (typeof ResizeObserver === 'function') {
  new ResizeObserver(function(){
    if (resizeRaf) return;
    resizeRaf = window.requestAnimationFrame(function(){ resizeRaf = 0; relayoutColumns(); });
  }).observe(grid);
} else {
  window.addEventListener('resize', function(){
    if (resizeRaf) return;
    resizeRaf = window.requestAnimationFrame(function(){ resizeRaf = 0; relayoutColumns(); });
  });
}

window.addEventListener('popstate', function(){
  readUrl();
  qEl.value = state.q;
  qclearEl.hidden = !state.q;
  if (srcEl) srcEl.value = state.src;
  syncNavUI();
  applyFilters();
  queuePromptSearch();
});

catsEl.addEventListener('click', function(event){
  var button = event.target.closest('button[data-cat]');
  if (!button) return;
  var nextCat = button.dataset.cat || '';
  if (nextCat === state.cat && !state.sub && !state.tags.size) return;
  state.cat = nextCat;
  state.sub = ''; state.tags.clear();
  syncNavUI(true); applyFilters();
  queuePromptSearch();
});
if (srcEl) srcEl.addEventListener('change', function(event){
  state.src = event.target.value;
  state.sub = '';
  syncNavUI(true); applyFilters();
  queuePromptSearch();
});
subEl.addEventListener('change', function(event){ state.sub = event.target.value; syncUrl(true); applyFilters(); });
if (modelEl) modelEl.addEventListener('change', function(event){ state.model = event.target.value; syncUrl(true); applyFilters(); });
facetPanel.addEventListener('click', function(event){
  if (event.target.closest('[data-clear]')) { state.tags.clear(); syncUrl(false); applyFilters(); return; }
  var button = event.target.closest('button[data-tag]');
  if (!button) return;
  var key = button.dataset.tag;
  if (state.tags.has(key)) state.tags.delete(key); else state.tags.add(key);
  syncUrl(false); applyFilters();
});
qEl.addEventListener('compositionstart', function(){ isComposing = true; });
qEl.addEventListener('compositionend', function(){ isComposing = false; triggerSearch(); });
qEl.addEventListener('input', function(){
  qclearEl.hidden = !qEl.value;
  if (!isComposing) triggerSearch();
});
qclearEl.addEventListener('click', function(){
  window.clearTimeout(searchTimer);
  qEl.value = ''; state.q = ''; qclearEl.hidden = true;
  cancelIrrelevantShards(); syncUrl(false); applyFilters(); qEl.focus();
});
resetEl.addEventListener('click', function(){
  window.clearTimeout(searchTimer);
  state.q = ''; state.cat = ''; state.sub = ''; state.src = ''; state.model = ''; state.tags.clear();
  qEl.value = ''; qclearEl.hidden = true;
  if (srcEl) srcEl.value = '';
  if (modelEl) modelEl.value = '';
  cancelIrrelevantShards(); syncNavUI(true); applyFilters(); qEl.focus();
});
randomEl.addEventListener('click', function(){
  randomEl.classList.add('is-spin');
  window.setTimeout(function(){ randomEl.classList.remove('is-spin'); }, 460);
  rollRandom(randomEl);
});
if (exportFavBtn) exportFavBtn.addEventListener('click', exportFavorites);
if (vfav) vfav.addEventListener('click', function(){ if (currentWork) toggleFavorite(currentWork, null); });
if (reshuffleBtn) reshuffleBtn.addEventListener('click', function(){
  state.sort = 'shuffle';
  nextSeed();
  reshuffleBtn.classList.remove('is-spin');
  void reshuffleBtn.offsetWidth;
  reshuffleBtn.classList.add('is-spin');
  window.setTimeout(function(){ reshuffleBtn.classList.remove('is-spin'); }, 440);
  syncUrl(false);
  applyFilters();
});
if (sortSegEl) sortSegEl.addEventListener('click', function(event){
  var btn = event.target.closest('button[data-sort]');
  if (!btn) return;
  var nextSort = btn.dataset.sort;
  if (!nextSort) return;
  if (nextSort === state.sort) {
    if (nextSort === 'shuffle') { nextSeed(); applyFilters(); }
    return;
  }
  state.sort = nextSort;
  if (nextSort === 'shuffle') nextSeed();
  syncUrl(true);
  applyFilters();
});
moreEl.addEventListener('click', function(){ state.visibleCount += PAGE_SIZE; renderGrid(false); });
if (typeof IntersectionObserver === 'function') {
  new IntersectionObserver(function(entries){
    if (!entries[0] || !entries[0].isIntersecting) return;
    if (moreEl.hidden || autoLoadCount >= AUTO_LOAD_LIMIT) return;
    autoLoadCount++;
    state.visibleCount += PAGE_SIZE;
    renderGrid(false);
  }, { rootMargin: '600px 0px' }).observe(moreEl);
}
vclose.addEventListener('click', closeViewer);
vcloseSide.addEventListener('click', closeViewer);
vprev.addEventListener('click', function(){ if (!isRolling) setViewerImage(currentImageIndex - 1); });
vnext.addEventListener('click', function(){ if (!isRolling) setViewerImage(currentImageIndex + 1); });
vcopy.addEventListener('click', copyPrompt);
vreroll.addEventListener('click', function(){ rollRandom(vreroll); });
vback.addEventListener('click', function(){
  if (isRolling || rollHistory.length < 2) return;
  rollHistory.pop();
  var prev = rollHistory[rollHistory.length - 1];
  if (!prev) return;
  populateViewer(prev);
  dlg.classList.add('is-winner');
  vstage.classList.add('is-winner');
  syncRollHistoryBtn();
});
var contactDlg = byId('contactDlg'), cdlgClose = byId('cdlgClose'), copyWxIdBtn = byId('copyWxId'), copyMpNameBtn = byId('copyMpName');
document.addEventListener('click', function(event){
  var trigger = event.target.closest('[data-open-contact]');
  if (!trigger || !contactDlg) return;
  if (!contactDlg.open) contactDlg.showModal();
});
if (cdlgClose && contactDlg) cdlgClose.addEventListener('click', function(){ contactDlg.close(); });
if (contactDlg) contactDlg.addEventListener('click', function(event){ if (event.target === contactDlg) contactDlg.close(); });
if (copyWxIdBtn) copyWxIdBtn.addEventListener('click', function(){
  copyText('lukai391424').then(function(ok){ showToast(ok ? '已复制微信号 lukai391424' : '复制失败，请手动搜索 lukai391424'); });
});
if (copyMpNameBtn) copyMpNameBtn.addEventListener('click', function(){
  copyText('奇点造物所').then(function(ok){ showToast(ok ? '已复制公众号名「奇点造物所」' : '复制失败'); });
});
dlg.addEventListener('click', function(event){ if (event.target === dlg) closeViewer(); });
dlg.addEventListener('close', function(){ cancelRoll(); if (lastTrigger && typeof lastTrigger.focus === 'function') { try { lastTrigger.focus({preventScroll:true}); } catch (e) { lastTrigger.focus(); } } });
document.addEventListener('keydown', function(event){
  if (!dlg.open) {
    if (event.key === '/' && !isTypingTarget(event.target)) { event.preventDefault(); qEl.focus(); }
    return;
  }
  if (event.key === 'ArrowLeft' && !isRolling) { event.preventDefault(); setViewerImage(currentImageIndex - 1); }
  if (event.key === 'ArrowRight' && !isRolling) { event.preventDefault(); setViewerImage(currentImageIndex + 1); }
  if ((event.key === 'f' || event.key === 'F') && !event.ctrlKey && !event.metaKey && !event.altKey && !isTypingTarget(event.target) && !isRolling) {
    event.preventDefault();
    if (currentWork) toggleFavorite(currentWork, null);
  }
  if ((event.key === 'r' || event.key === 'R') && !event.ctrlKey && !event.metaKey && !event.altKey && !isTypingTarget(event.target)) {
    event.preventDefault();
    rollRandom(vreroll);
  }
});
})();
</script>
</body>
</html>
`;
html = html
  .replace(/__PG_TOTAL__/g, totalFormatted)
  .replace(/__PG_RELEASE__/g, RELEASE_TAG)
  .replace(/__PG_WORKS_VER__/g, worksHash)
  .replace('__PG_FACETS__', JSON.stringify(facets));
fs.writeFileSync(path.join(ROOT, 'site', 'index.html'), html);
console.log('site rebuilt:', allWorks.length, 'works (curated', curatedWorks.length, '+ opennana', openWorks.length + '),', cats.categories.length, 'categories,', shards.length, 'prompt shards');
