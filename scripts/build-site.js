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

const ROOT = path.resolve(__dirname, '..');
const works = require(path.join(ROOT, 'data', 'works.json'));
const cats = require(path.join(ROOT, 'data', 'categories.json'));
const facets = require(path.join(ROOT, 'data', 'facets.json'));
const SEXY_CATEGORY = '性感写真';
const RELEASE_TAG = 'originals-2026-12-24';

const CAT_SLUG = {
  '人像写真':'portrait', '动漫二次元':'anime', '海报设计':'poster', '性感写真':'sexy', '随手拍':'snapshot',
  '插画艺术':'illustration', '其他':'other', '产品电商':'product', '车辆机械':'vehicle', '游戏':'game', '建筑空间':'architecture', '画风图鉴':'styles'
};

// 字典压缩表：消除重复字符串与可推导路径，大幅减小 site/works.js 体积
const dictIndex = (list, map, val) => {
  if (!val) return -1;
  let idx = map.get(val);
  if (idx === undefined) { idx = list.length; list.push(val); map.set(val, idx); }
  return idx;
};
const catList = cats.categories.map((c) => c.name);
const catMap = new Map(catList.map((name, i) => [name, i]));
const subList = [], subMap = new Map();
const modelList = [], modelMap = new Map();
const imgExtList = [], imgExtMap = new Map();
const thumbExtList = [], thumbExtMap = new Map();
const facetKeyList = [], facetKeyMap = new Map();

const compactRows = works.map((w) => {
  const promptStr = String(w.prompt || '');
  const hasPrompt = !!promptStr.trim();
  const promptLen = hasPrompt ? promptStr.length : 0;
  const excerpt = hasPrompt ? promptStr.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  const imgExt = w.image.startsWith('images/' + w.id + '.') ? w.image.slice(('images/' + w.id).length) : w.image;
  const thumbExt = w.thumb.startsWith('images/thumbs/' + w.id + '.') ? w.thumb.slice(('images/thumbs/' + w.id).length) : w.thumb;
  const extras = Array.isArray(w.extraImages) && w.extraImages.length
    ? w.extraImages.map((e) => (e.startsWith('images/extra/') ? e.slice('images/extra/'.length) : e))
    : null;
  let facetIdxs = null;
  if (w.category === SEXY_CATEGORY) {
    const text = [w.title, w.prompt, w.category, w.subcategory].filter(Boolean).join(' ').toLocaleLowerCase();
    const keys = [];
    for (const facet of facets) {
      for (const tag of facet.tags) {
        if (tag.terms.some((term) => text.includes(term.toLocaleLowerCase()))) {
          keys.push(dictIndex(facetKeyList, facetKeyMap, facet.key + ':' + tag.key));
        }
      }
    }
    if (keys.length) facetIdxs = keys;
  }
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

const SHARD_MAX = 800;
const promptsDir = path.join(ROOT, 'site', 'prompts');
fs.rmSync(promptsDir, { recursive: true, force: true });
fs.mkdirSync(promptsDir, { recursive: true });
const shards = [];
for (const c of cats.categories) {
  const items = works.filter((w) => w.category === c.name && w.prompt && w.prompt.trim());
  const parts = Math.max(1, Math.ceil(items.length / SHARD_MAX));
  for (let i = 0; i < parts; i++) {
    const part = items.slice(i * SHARD_MAX, (i + 1) * SHARD_MAX);
    const slug = parts > 1 ? CAT_SLUG[c.name] + '-' + (i + 1) : CAT_SLUG[c.name];
    const map = {};
    for (const w of part) map[w.id] = w.prompt;
    fs.writeFileSync(path.join(promptsDir, slug + '.json'), JSON.stringify(map) + '\n');
    shards.push({ slug, cat: c.name, count: part.length });
  }
}
const oldPrompts = path.join(ROOT, 'site', 'prompts.js');
if (fs.existsSync(oldPrompts)) fs.unlinkSync(oldPrompts);

// 按分类拆分的完整数据（方便只要某一类，比如 海报设计 / 产品电商）
const byCatDir = path.join(ROOT, 'data', 'by-category');
fs.rmSync(byCatDir, { recursive: true, force: true });
fs.mkdirSync(byCatDir, { recursive: true });
const catIndex = [];
for (const c of cats.categories) {
  const list = works.filter((w) => w.category === c.name);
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
  r: compactRows,
};
const worksJs =
  '(function(d){\n' +
  'var c=d.c,s=d.s,m=d.m,ie=d.ie,te=d.te,fk=d.f,r=d.r,out=new Array(r.length);\n' +
  'for(var i=0;i<r.length;i++){\n' +
  'var x=r[i],id=x[0],ix=ie[x[6]],tx=te[x[7]],pl=x[8];\n' +
  'var o={id:id,seq:i+1,title:x[1],category:c[x[2]]||"",subcategory:s[x[3]]||"",width:x[4],height:x[5],' +
  'image:ix[0]==="."?"images/"+id+ix:ix,thumb:tx[0]==="."?"images/thumbs/"+id+tx:tx,hasPrompt:pl>0,promptLen:pl};\n' +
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
  'window.PG_PROMPT_SHARDS=' + JSON.stringify(shards) + ';\n';

fs.writeFileSync(path.join(ROOT, 'site', 'works.js'), worksJs);

const totalFormatted = works.length.toLocaleString('en-US');

let html = String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="奇点造物所 Prompt Gallery · __PG_TOTAL__ 张 AI 图像与可复制提示词合集，支持分类、标签、搜索和随机翻牌。">
<meta name="theme-color" content="#0d0c0b">
<title>Prompt Gallery · 奇点造物所</title>
<link rel="icon" href="../assets/singularity-mark.png" type="image/png">
<link rel="preload" href="works.js" as="script">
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
.side{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;padding:26px 18px 20px 22px;overflow:auto;background:linear-gradient(180deg, oklch(0.168 0.006 75), oklch(0.145 0.006 75));border-right:1px solid var(--line-soft)}
.brand{display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit;margin:0 0 34px;padding:0 6px}
.brand img{width:42px;height:44px;object-fit:contain;background:oklch(0.10 0.004 75);border-radius:9px;flex:0 0 auto}
.brand-cn{font-family:var(--serif);font-size:18px;font-weight:500;letter-spacing:.14em;line-height:1.25;color:var(--fg)}
.brand-en{font-family:var(--mono);font-size:9px;letter-spacing:.28em;color:var(--accent);margin-top:3px}
.side-label{display:flex;justify-content:space-between;align-items:baseline;font:10.5px/1 var(--mono);letter-spacing:.14em;color:var(--fg-3);padding:0 12px 10px;border-bottom:1px solid var(--line-soft);margin-bottom:10px}
.side-label span{color:var(--accent)}
.cats{display:flex;flex-direction:column;gap:2px}
.tab{display:flex;align-items:center;gap:10px;width:100%;padding:9px 12px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--fg-2);font:inherit;font-size:14px;text-align:left;transition:background .18s var(--ease),color .18s var(--ease),border-color .18s var(--ease)}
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
.mast-aside{max-width:310px;padding-bottom:6px}
.mast-sub{margin:0 0 14px;color:var(--fg-2);font-size:13px;line-height:1.85}
.mast-links{display:flex;gap:18px;flex-wrap:wrap}
.mast-link{font:11px/1 var(--mono);letter-spacing:.08em;color:var(--fg-2);text-decoration:none;border-bottom:1px solid var(--line);padding-bottom:4px;transition:color .18s,border-color .18s}
.mast-link span{display:inline-block;transition:transform .2s var(--ease)}
.mast-link:hover{color:var(--accent);border-color:var(--accent)}
.mast-link:hover span{transform:translate(2px,-2px)}

.toolbar{position:sticky;top:0;z-index:var(--z-sticky);display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:14px 0;background:oklch(0.145 0.006 75 / .90);backdrop-filter:blur(14px);border-bottom:1px solid var(--line-soft)}
.search-wrap{position:relative;flex:1 1 280px;display:flex;align-items:center;gap:8px;min-width:220px;height:42px;padding:0 10px 0 12px;background:var(--surface);border:1px solid var(--line);border-radius:10px;transition:border-color .18s}
.search-wrap:focus-within{border-color:var(--accent)}
.search-wrap svg{flex:0 0 auto;color:var(--fg-3)}
#q{flex:1;min-width:0;height:100%;background:none;border:0;outline:0;color:var(--fg);font:inherit;font-size:14px}
#q::placeholder{color:var(--fg-3);opacity:1}
.search-wrap kbd{font:10px/1 var(--mono);color:var(--fg-3);border:1px solid var(--line);border-radius:4px;padding:3px 6px;background:var(--bg-2)}
#q:not(:placeholder-shown) ~ kbd{display:none}
.qclear{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:50%;background:var(--surface-2);color:var(--fg-2);font-size:14px;line-height:1;padding:0;flex:0 0 auto}
.qclear:hover{background:var(--line);color:var(--fg)}
.field{display:flex;align-items:center;gap:8px;flex:0 0 auto}
.field label{font:10.5px/1 var(--mono);letter-spacing:.12em;color:var(--fg-3)}
.select-wrap{position:relative;display:flex}
.select-wrap::after{content:"▾";position:absolute;right:11px;top:50%;transform:translateY(-50%);color:var(--fg-3);font-size:11px;pointer-events:none}
select{appearance:none;-webkit-appearance:none;height:42px;max-width:240px;padding:0 30px 0 12px;background:var(--surface);border:1px solid var(--line);border-radius:10px;color:var(--fg);font:inherit;font-size:13px;cursor:pointer}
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

.listbar{display:flex;align-items:center;gap:14px;padding:16px 0 14px}
.results{font:11px/1.4 var(--mono);letter-spacing:.05em;color:var(--fg-2);white-space:nowrap}
.listbar-line{flex:1;height:1px;background:var(--line-soft)}
.listbar-note{font:10px/1 var(--mono);letter-spacing:.14em;color:var(--fg-3);white-space:nowrap}

.grid{display:flex;align-items:flex-start;gap:16px;padding:0 0 6px}
.grid-col{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:24px}
.work{position:relative;margin:0}
.work-open{display:block;width:100%;padding:0;border:0;background:none;color:inherit;text-align:left;cursor:zoom-in}
.media{position:relative;display:block;width:100%;overflow:hidden;border-radius:10px;background:var(--surface);isolation:isolate}
.media img{position:relative;z-index:1;display:block;width:100%;height:100%;object-fit:cover;transition:transform .65s var(--ease)}
.media::before{content:"";position:absolute;inset:0;z-index:0;background:linear-gradient(100deg,var(--surface) 20%,var(--surface-2) 40%,var(--surface) 60%);background-size:200% 100%;animation:shimmer 1.8s linear infinite;transition:opacity .35s}
.media.is-loaded::before{animation:none;opacity:0}
.media::after{content:"";position:absolute;left:0;right:0;bottom:0;top:48%;z-index:2;background:linear-gradient(to bottom,transparent,rgba(4,4,4,.88));opacity:0;transition:opacity .3s var(--ease);pointer-events:none}
.badges{position:absolute;left:10px;top:10px;z-index:4;display:flex;align-items:center;gap:5px;pointer-events:none}
.no,.multi{font:10px/1 var(--mono);letter-spacing:.06em;padding:5px 6px;border-radius:4px}
.no{color:rgba(255,255,255,.9);background:rgba(8,8,8,.55)}
.multi{background:var(--accent);color:var(--dark);font-weight:600}
.peek{position:absolute;left:12px;right:12px;bottom:12px;z-index:3;color:#f2eee7;font-size:11.5px;line-height:1.55;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;opacity:0;transform:translateY(5px);transition:opacity .25s var(--ease),transform .25s var(--ease);text-shadow:0 1px 10px rgba(0,0,0,.65);pointer-events:none}
.caption{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:9px 2px 0}
.c-title{font-size:13px;line-height:1.5;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:color .18s}
.c-cat{font:10px/1.5 var(--mono);letter-spacing:.04em;color:var(--fg-3);white-space:nowrap}
.quick-copy{position:absolute;right:10px;top:10px;z-index:5;padding:5px 9px;border:1px solid rgba(255,255,255,.18);border-radius:6px;background:rgba(10,10,10,.72);color:#fff;font:10.5px/1 var(--mono);letter-spacing:.04em;opacity:0;transform:translateY(-4px);transition:opacity .2s,transform .2s,background .2s,color .2s}
.quick-copy:hover{background:var(--accent);border-color:var(--accent);color:var(--dark)}
.quick-copy.is-done{opacity:1;transform:none;background:var(--accent);border-color:var(--accent);color:var(--dark)}
@media (hover:hover){
  .work:hover .media img{transform:scale(1.035)}
  .work:hover .media::after{opacity:1}
  .work:hover .peek{opacity:1;transform:none}
  .work:hover .quick-copy{opacity:1;transform:none}
  .work:hover .c-title{color:var(--accent-2)}
  .work-open:focus-visible .media::after{opacity:1}
  .work-open:focus-visible .peek{opacity:1;transform:none}
}
@media (hover:none){
  .quick-copy{opacity:.9;transform:none}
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
.panel-subacts{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px}
.history-btn{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 10px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--fg-2);font:inherit;font-size:12.5px;font-weight:600;transition:color .16s ease,border-color .16s ease,background .16s ease}
.history-btn:hover:not(:disabled){color:var(--accent-2);background:var(--surface);border-color:var(--line)}
.history-btn:disabled{opacity:.4;cursor:not-allowed}
.ghost-link{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:34px;padding:0 12px;margin-left:auto;border:1px solid var(--line);border-radius:7px;background:transparent;color:var(--fg-2);text-decoration:none;font-size:12px;white-space:nowrap;transition:border-color .16s ease,color .16s ease,background .16s ease}
.ghost-link:hover{border-color:var(--accent);color:var(--accent-2);background:var(--surface)}
.keyhint{margin:16px 0 0;text-align:center;font:9.5px/1.5 var(--mono);letter-spacing:.1em;color:var(--fg-3)}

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
  .side-label,.side-foot{display:none}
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
  .quick-copy{top:8px;right:8px;font-size:9.5px;padding:4px 6px}
  .badges{left:8px;top:8px;gap:3px}
  .no,.multi{font-size:9px;padding:4px 5px}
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
    <div class="side-foot"><span>PROMPT GALLERY</span><span>2026</span></div>
  </aside>

  <main class="main">
    <header class="masthead">
      <div class="mast-row">
        <h1 class="mast-title">Prompt <em>Gallery</em></h1>
        <div class="mast-aside">
          <p class="mast-sub">为灵感而编的 AI 图像与提示词档案，持续更新中。每一张图，都带着完整的创作指令。</p>
          <div class="mast-links">
            <a class="mast-link" href="https://github.com/lukaizj/prompt-gallery" target="_blank" rel="noopener">GitHub <span aria-hidden="true">↗</span></a>
            <a class="mast-link" href="https://github.com/lukaizj/prompt-gallery/releases/tag/__PG_RELEASE__" target="_blank" rel="noopener">原图 Release <span aria-hidden="true">↗</span></a>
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
      <button class="shuffle" id="random" type="button" title="从当前结果里随机翻一张">
        <span>随机翻牌</span>
        <span class="ico" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M16 3h5v5M21 3l-7 7M8 21H3v-5M3 21l7-7M21 16v5h-5M14 14l7 7M3 8V3h5M10 10 3 3"/></svg></span>
      </button>
    </div>

    <section class="facet-panel" id="facetPanel" hidden aria-label="性感写真标签筛选"></section>

    <div class="listbar">
      <div class="results" id="results" aria-live="polite">正在加载作品…</div>
      <span class="listbar-line" aria-hidden="true"></span>
      <span class="listbar-note">按收录顺序 / BY SEQ</span>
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
          <button class="history-btn" id="vback" type="button" hidden title="回到上一张摇到的作品">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>
            <span id="vbackText">回看</span>
          </button>
          <a id="vopen" class="ghost-link" target="_blank" rel="noopener">打开图片 ↗</a>
        </div>
        <p class="keyhint">← → 切换图片 · R 再摇一次 · ESC 关闭</p>
      </div>
    </aside>
  </div>
</dialog>

<div class="toast" id="toast" role="status" aria-live="polite"></div>

<script src="works.js"></script>
<script>
(function(){
'use strict';
var W = Array.isArray(window.PG_WORKS) ? window.PG_WORKS : [];
var CATS = Array.isArray(window.PG_CATEGORIES) ? window.PG_CATEGORIES : [];
var PROMPT_SHARDS = Array.isArray(window.PG_PROMPT_SHARDS) ? window.PG_PROMPT_SHARDS : [];
var promptMap = window.PG_PROMPTS || (window.PG_PROMPTS = Object.create(null));
var promptPromises = new Map();
var loadedShards = new Set();
var failedShards = new Set();
var inFlightShards = new Map();
var promptQueue = [];
var SHARD_CONCURRENCY = 3;
var PAGE_SIZE = 60;
var SEXY_CATEGORY = '性感写真';
var FACETS = __PG_FACETS__;
var byId = function(id){ return document.getElementById(id); };
var grid = byId('grid'), catsEl = byId('cats'), subEl = byId('sub'), qEl = byId('q'), qclearEl = byId('qclear');
var facetPanel = byId('facetPanel'), resultsEl = byId('results'), emptyEl = byId('empty'), moreEl = byId('more');
var randomEl = byId('random'), resetEl = byId('reset'), toastEl = byId('toast');
var dlg = byId('dlg'), vstage = byId('vstage'), vstageImg = byId('vstageImg'), vambient = byId('vambient'), vcanvas = byId('vcanvas'), vpanel = byId('vpanel'), vroll = byId('vroll'), vrollText = byId('vrollText');
var vctx = vcanvas && vcanvas.getContext ? vcanvas.getContext('2d') : null;
var vambientCtx = vambient && vambient.getContext ? vambient.getContext('2d') : null;
var vimg = byId('vimg'), vtitle = byId('vtitle'), vtitleEn = byId('vtitleEn'), vstyleBox = byId('vstyleBox'), vmeta = byId('vmeta'), vprompt = byId('vprompt');
var vopen = byId('vopen'), vcopy = byId('vcopy'), vreroll = byId('vreroll'), vback = byId('vback'), vbackText = byId('vbackText'), vclose = byId('vclose'), vcloseSide = byId('vcloseSide');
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
var noteEl = document.querySelector('.listbar-note');
var state = {cat:'', sub:'', q:'', tags:new Set(), visibleCount:PAGE_SIZE};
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
function assetPath(value){ return value ? '../' + value : ''; }
function fullImagePath(work){ return assetPath(work.image); }
function extraThumbPath(value){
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
function ensurePrompt(work){
  if (!work || !work.hasPrompt) return Promise.resolve('');
  var have = promptOf(work);
  if (have !== '') return Promise.resolve(have);
  if (promptPromises.has(work.id)) return promptPromises.get(work.id);
  var p = fetch('../items/' + encodeURIComponent(work.id) + '.txt').then(function(res){
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.text();
  }).then(function(text){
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
    value = [work.title, work.category, work.subcategory, work.hasPrompt ? promptOf(work) : ''].filter(Boolean).join(' ').toLocaleLowerCase();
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
  var list = category ? (CATS.find(function(item){ return item.name === category; }) || {subcategories:[]}).subcategories : CATS.reduce(function(acc, item){ return acc.concat(item.subcategories || []); }, []);
  var seen = new Map();
  for (var i = 0; i < list.length; i++) seen.set(list[i].name, (seen.get(list[i].name) || 0) + Number(list[i].count || 0));
  return Array.from(seen, function(item){ return {name:item[0], count:item[1]}; }).sort(function(a, b){ return a.name.localeCompare(b.name, 'zh'); });
}
function fillSubs(){
  subEl.replaceChildren();
  var first = document.createElement('option'); first.value = ''; first.textContent = '全部小类'; subEl.appendChild(first);
  var list = availableSubcategories(state.cat);
  for (var i = 0; i < list.length; i++) {
    var option = document.createElement('option');
    option.value = list[i].name;
    option.textContent = list[i].name + ' ' + formatCount(list[i].count);
    subEl.appendChild(option);
  }
  subEl.value = state.sub;
}
function renderCategories(){
  catsEl.replaceChildren();
  var all = [{name:'', count:W.length}].concat(CATS);
  for (var i = 0; i < all.length; i++) {
    var item = all[i];
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'tab' + (state.cat === item.name ? ' on' : '');
    button.dataset.cat = item.name;
    button.setAttribute('aria-pressed', state.cat === item.name ? 'true' : 'false');
    var dot = document.createElement('span'); dot.className = 'dot'; dot.setAttribute('aria-hidden', 'true');
    var nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = item.name || '全部';
    var ct = document.createElement('span'); ct.className = 'ct'; ct.textContent = formatCount(item.count);
    button.append(dot, nm, ct);
    catsEl.appendChild(button);
  }
}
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
function baseFilter(){
  var keyword = state.q.trim().toLocaleLowerCase();
  return W.filter(function(work){
    if (state.cat && work.category !== state.cat) return false;
    if (state.sub && work.subcategory !== state.sub) return false;
    if (keyword && !workText(work).includes(keyword)) return false;
    return true;
  });
}
function applyFilters(){
  var base = baseFilter();
  renderFacetPanel(base);
  filteredWorks = state.cat === SEXY_CATEGORY ? base.filter(selectedTagsMatch) : base;
  state.visibleCount = PAGE_SIZE;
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
  return PROMPT_SHARDS.filter(function(s){ return !state.cat || s.cat === state.cat; });
}
function updateListNote(){
  if (!noteEl) return;
  if (!state.q.trim()) { noteEl.textContent = '按收录顺序 / BY SEQ'; return; }
  var needed = neededPromptShards();
  var done = 0, failed = 0, active = 0;
  for (var i = 0; i < needed.length; i++) {
    var slug = needed[i].slug;
    if (loadedShards.has(slug)) done++;
    else if (failedShards.has(slug)) failed++;
    else if (inFlightShards.has(slug) || promptQueue.indexOf(slug) >= 0) active++;
  }
  if (active > 0) {
    noteEl.textContent = '正在加载提示词索引 ' + done + '/' + needed.length + '…';
    return;
  }
  if (failed > 0) {
    noteEl.textContent = '部分提示词索引加载失败，仅匹配已加载内容';
    return;
  }
  noteEl.textContent = '按收录顺序 / BY SEQ';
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
function scheduleShardRefresh(){
  if (shardRefreshTimer || !state.q.trim()) return;
  shardRefreshTimer = window.setTimeout(function(){
    shardRefreshTimer = 0;
    if (state.q.trim()) applyFilters();
  }, 160);
}
function loadShard(slug){
  var controller = typeof AbortController === 'function' ? new AbortController() : null;
  if (controller) inFlightShards.set(slug, controller);
  else inFlightShards.set(slug, {abort:function(){}});
  return fetch('prompts/' + slug + '.json', controller ? {signal: controller.signal} : undefined).then(function(res){
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }).then(function(map){
    inFlightShards.delete(slug);
    loadedShards.add(slug);
    var keyword = state.q.trim().toLocaleLowerCase();
    var hasNewHit = false;
    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i++) {
      var id = keys[i], text = map[id];
      promptMap[id] = text;
      var w = workById.get(id);
      if (w) searchCache.delete(w);
      if (keyword && !hasNewHit && text && text.toLocaleLowerCase().indexOf(keyword) >= 0) hasNewHit = true;
    }
    if (hasNewHit) scheduleShardRefresh();
  }).catch(function(err){
    inFlightShards.delete(slug);
    if (err && err.name === 'AbortError') return;
    failedShards.add(slug);
  }).then(function(){
    pumpPromptQueue();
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
function cardFor(work, idx){
  var article = document.createElement('article');
  article.className = 'work';
  var openBtn = document.createElement('button');
  openBtn.type = 'button'; openBtn.className = 'work-open';
  openBtn.setAttribute('aria-label', '打开第 ' + work.seq + ' 条：' + (work.title || '未命名作品'));
  var media = document.createElement('span'); media.className = 'media';
  media.style.aspectRatio = (work.width && work.height) ? (work.width + ' / ' + work.height) : '4 / 5';
  var img = document.createElement('img');
  img.loading = idx < 8 ? 'eager' : 'lazy';
  img.decoding = 'async';
  if (idx < 4) img.fetchPriority = 'high';
  img.alt = '';
  img.src = assetPath(work.thumb);
  media.appendChild(img);
  var badges = document.createElement('span'); badges.className = 'badges';
  var no = document.createElement('span'); no.className = 'no'; no.textContent = String(work.seq).padStart(3, '0');
  badges.appendChild(no);
  var extraCount = Array.isArray(work.extraImages) ? work.extraImages.length : 0;
  if (extraCount) { var multi = document.createElement('span'); multi.className = 'multi'; multi.textContent = '+' + extraCount + ' 图'; badges.appendChild(multi); }
  media.appendChild(badges);
  if (work.excerpt) {
    var peek = document.createElement('span'); peek.className = 'peek';
    peek.textContent = work.excerpt;
    media.appendChild(peek);
  }
  img.addEventListener('load', function(){ media.classList.add('is-loaded'); cacheThumbImg(work.id, img); }, {once:true});
  img.addEventListener('error', function(){ media.classList.add('is-loaded'); img.alt = '缩略图暂不可用'; }, {once:true});
  if (img.complete && img.naturalWidth) { media.classList.add('is-loaded'); cacheThumbImg(work.id, img); }
  openBtn.appendChild(media);
  var caption = document.createElement('span'); caption.className = 'caption';
  var title = document.createElement('span'); title.className = 'c-title'; title.textContent = work.title || '未命名作品';
  var cat = document.createElement('span'); cat.className = 'c-cat'; cat.textContent = work.subcategory || work.category || '';
  caption.append(title, cat);
  openBtn.appendChild(caption);
  openBtn.addEventListener('click', function(){ openViewer(work, openBtn); });
  article.appendChild(openBtn);
  if (work.hasPrompt) {
    var qc = document.createElement('button');
    qc.type = 'button'; qc.className = 'quick-copy'; qc.textContent = '复制';
    qc.title = '复制这条提示词';
    qc.setAttribute('aria-label', '复制第 ' + work.seq + ' 条的提示词');
    qc.addEventListener('click', function(event){ event.stopPropagation(); quickCopy(work, qc); });
    article.appendChild(qc);
  }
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
function renderGrid(reset){
  if (reset) {
    renderedCount = 0;
    renderedCards = [];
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
  resultsEl.textContent = '共 ' + formatCount(filteredWorks.length) + ' 条 · 已显示 ' + formatCount(renderedCount) + ' 条';
  emptyEl.hidden = filteredWorks.length !== 0;
  moreEl.hidden = renderedCount >= filteredWorks.length;
  moreEl.textContent = moreEl.hidden ? '' : '加载更多 · 还有 ' + formatCount(filteredWorks.length - renderedCount) + ' 条 ↓';
  randomEl.disabled = filteredWorks.length === 0;
  updateListNote();
}
function syncUrl(push){
  var url = new URL(window.location.href);
  url.search = '';
  if (state.q) url.searchParams.set('q', state.q);
  if (state.cat) url.searchParams.set('cat', state.cat);
  if (state.sub) url.searchParams.set('sub', state.sub);
  if (state.tags.size) url.searchParams.set('tags', Array.from(state.tags).join(','));
  var next = url.pathname + (url.search ? url.search : '') + url.hash;
  if (next === window.location.pathname + window.location.search + window.location.hash) return;
  if (push) window.history.pushState(null, '', next);
  else window.history.replaceState(null, '', next);
}
function readUrl(){
  var params = new URLSearchParams(window.location.search);
  state.q = params.get('q') || '';
  var wantedCat = params.get('cat') || '';
  state.cat = CATS.some(function(item){ return item.name === wantedCat; }) ? wantedCat : '';
  var wantedSub = params.get('sub') || '';
  state.sub = availableSubcategories(state.cat).some(function(item){ return item.name === wantedSub; }) ? wantedSub : '';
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
  var primarySrc = (fullImageAvailable && entry.full) ? entry.full : entry.thumb;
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
    fullImageAvailable = false;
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
  addMeta('画幅', work.width && work.height ? work.width + ' × ' + work.height : '');
  addMeta('编号', '#' + work.seq);
  if (work.model) addMeta('模型', work.model);
  if (work.date) addMeta('日期', work.date);
  if (work.likes !== undefined) addMeta('热度', '♥ ' + formatCount(work.likes));
  addMeta('图数', currentImages.length + ' 张');
  syncRerollState();
  buildFilm();
  setViewerImage(0);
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

readUrl();
qEl.value = state.q;
qclearEl.hidden = !state.q;
renderCategories();
fillSubs();
applyFilters();
if (state.q.trim()) queuePromptSearch();

// 奇点入场幕帘：首访展示约 680ms 优雅退场（与 works.js 下载自然重叠），同会话刷新迅速淡出，点击可立即跳过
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
  var minShow = reduceMotion ? 0 : (seen ? 160 : 680);
  var elapsed = Date.now() - (window.__PG_INTRO_T0 || Date.now());
  var wait = Math.max(0, minShow - elapsed);
  if (wait <= 16) window.requestAnimationFrame(finish);
  else window.setTimeout(finish, wait);
})();

// 页面空闲 1.2s 后静默低并发预热 16 张全库随机缩略图，让首次「随机翻牌」0ms 开摇且张张全新不卡顿
window.setTimeout(function(){
  warmRandomDeck(filteredWorks.length ? filteredWorks : W, 16);
}, 1200);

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
  renderCategories();
  fillSubs();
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
  renderCategories(); fillSubs(); syncUrl(true); applyFilters();
  queuePromptSearch();
});
subEl.addEventListener('change', function(event){ state.sub = event.target.value; syncUrl(true); applyFilters(); });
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
  state.q = ''; state.cat = ''; state.sub = ''; state.tags.clear();
  qEl.value = ''; qclearEl.hidden = true;
  cancelIrrelevantShards(); renderCategories(); fillSubs(); syncUrl(true); applyFilters(); qEl.focus();
});
randomEl.addEventListener('click', function(){
  randomEl.classList.add('is-spin');
  window.setTimeout(function(){ randomEl.classList.remove('is-spin'); }, 460);
  rollRandom(randomEl);
});
moreEl.addEventListener('click', function(){ state.visibleCount += PAGE_SIZE; renderGrid(false); });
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
dlg.addEventListener('click', function(event){ if (event.target === dlg) closeViewer(); });
dlg.addEventListener('close', function(){ cancelRoll(); if (lastTrigger && typeof lastTrigger.focus === 'function') lastTrigger.focus(); });
document.addEventListener('keydown', function(event){
  if (!dlg.open) {
    if (event.key === '/' && !isTypingTarget(event.target)) { event.preventDefault(); qEl.focus(); }
    return;
  }
  if (event.key === 'ArrowLeft' && !isRolling) { event.preventDefault(); setViewerImage(currentImageIndex - 1); }
  if (event.key === 'ArrowRight' && !isRolling) { event.preventDefault(); setViewerImage(currentImageIndex + 1); }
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
  .replace('__PG_FACETS__', JSON.stringify(facets));
fs.writeFileSync(path.join(ROOT, 'site', 'index.html'), html);
console.log('site rebuilt:', works.length, 'works,', cats.categories.length, 'categories,', shards.length, 'prompt shards');
