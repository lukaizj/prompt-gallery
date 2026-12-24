#!/usr/bin/env node
/**
 * 生成统一静态画廊 site/：
 *   site/index.html  页面（分类索引、标签、搜索、随机翻牌、多图详情）
 *   site/works.js    window.PG_WORKS + window.PG_CATEGORIES
 *
 * 数据：data/works.json、data/categories.json
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const works = require(path.join(ROOT, 'data', 'works.json'));
const cats = require(path.join(ROOT, 'data', 'categories.json'));
const facets = require(path.join(ROOT, 'data', 'facets.json'));
const SEXY_CATEGORY = '性感写真';

// 轻量索引：不带完整 prompt 正文，首屏只下载这一份
const slim = works.map((w) => {
  const hasPrompt = !!(w.prompt && w.prompt.trim());
  const o = {
    id: w.id, seq: w.seq, title: w.title, category: w.category, subcategory: w.subcategory,
    width: w.width, height: w.height, image: w.image, thumb: w.thumb,
    hasPrompt, promptLen: w.prompt ? w.prompt.length : 0,
  };
  if (w.extraImages && w.extraImages.length) o.extraImages = w.extraImages;
  if (w.model) o.model = w.model;
  if (w.date) o.date = w.date;
  if (w.likes !== undefined) o.likes = w.likes;
  const excerpt = String(w.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (excerpt) o.excerpt = excerpt;
  if (w.category === SEXY_CATEGORY) {
    const text = [w.title, w.prompt, w.category, w.subcategory].filter(Boolean).join(' ').toLocaleLowerCase();
    const keys = [];
    for (const facet of facets) for (const tag of facet.tags) if (tag.terms.some((term) => text.includes(term.toLocaleLowerCase()))) keys.push(facet.key + ':' + tag.key);
    o.facets = keys;
  }
  return o;
});
const CAT_SLUG = {
  '人像写真':'portrait', '动漫二次元':'anime', '海报设计':'poster', '性感写真':'sexy', '随手拍':'snapshot',
  '插画艺术':'illustration', '其他':'other', '产品电商':'product', '车辆机械':'vehicle', '游戏':'game', '建筑空间':'architecture'
};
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
    fs.writeFileSync(path.join(promptsDir, slug + '.js'), 'Object.assign(window.PG_PROMPTS = window.PG_PROMPTS || {}, ' + JSON.stringify(map) + ');\n');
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

fs.writeFileSync(
  path.join(ROOT, 'site', 'works.js'),
  'window.PG_WORKS = ' + JSON.stringify(slim) + ';\nwindow.PG_CATEGORIES = ' + JSON.stringify(cats.categories) + ';\nwindow.PG_PROMPT_SHARDS = ' + JSON.stringify(shards) + ';\n'
);

let html = String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="奇点造物所 Prompt Gallery · 7,531 张 AI 图像与可复制提示词合集，支持分类、标签、搜索和随机翻牌。">
<meta name="theme-color" content="#0d0c0b">
<title>Prompt Gallery · 奇点造物所</title>
<link rel="icon" href="../assets/singularity-mark.png" type="image/png">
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

.shell{position:relative;z-index:1;display:grid;grid-template-columns:264px minmax(0,1fr);align-items:start;max-width:1760px;margin:0 auto}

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

.grid{column-width:250px;column-gap:16px;padding:0 0 6px}
.work{position:relative;break-inside:avoid;-webkit-column-break-inside:avoid;page-break-inside:avoid;margin:0 0 24px}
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
dialog{width:min(1240px,96vw);max-width:none;max-height:92vh;margin:auto;padding:0;border:1px solid var(--line);border-radius:14px;background:var(--bg-2);color:var(--fg);overflow:hidden}
dialog::backdrop{background:oklch(0.07 0.004 75 / .86);backdrop-filter:blur(8px)}
dialog[open]{animation:dialogIn .22s var(--ease)}
@keyframes dialogIn{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
.viewer{display:grid;grid-template-columns:minmax(0,1fr) 400px;height:min(88vh,920px);min-height:0}
.stage{position:relative;display:flex;align-items:center;justify-content:center;min-width:0;min-height:0;overflow:hidden;background:#050505}
.stage-img{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:46px 54px 78px}
.stage-img img{max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain}
.stage-top{position:absolute;left:16px;right:16px;top:14px;z-index:3;display:flex;justify-content:space-between;align-items:center;pointer-events:none}
.stage-top .mono{font:10.5px/1 var(--mono);letter-spacing:.1em;color:rgba(255,255,255,.78)}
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
.meta-grid{display:grid;grid-template-columns:1fr 1fr;gap:1px;margin:0 0 18px;background:var(--line-soft);border:1px solid var(--line-soft);border-radius:8px;overflow:hidden}
.meta-grid div{padding:8px 10px;background:var(--bg-2)}
.meta-grid dt{margin-bottom:2px;font:9.5px/1.4 var(--mono);letter-spacing:.1em;color:var(--fg-3)}
.meta-grid dd{margin:0;font-size:12.5px;line-height:1.4;color:var(--fg)}
.prompt-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}
.prompt-head .mono{font:10px/1 var(--mono);letter-spacing:.12em;color:var(--fg-3)}
#vprompt{margin:0;padding:14px;max-height:36vh;overflow:auto;white-space:pre-wrap;word-break:break-word;background:var(--surface);border:1px solid var(--line-soft);border-radius:10px;font:13px/1.85 var(--sans);color:oklch(0.93 0.006 85)}
.panel-acts{display:flex;gap:8px;align-items:stretch;margin-top:14px}
.copy-main{flex:1;padding:11px 12px;border:0;border-radius:8px;background:var(--accent);color:var(--dark);font:inherit;font-size:13px;font-weight:600;letter-spacing:.02em;transition:background .18s}
.copy-main:hover{background:var(--accent-2)}
.copy-main.is-ok{background:var(--ok)}
.ghost-link{display:inline-flex;align-items:center;justify-content:center;padding:11px 12px;border:1px solid var(--line);border-radius:8px;color:var(--fg);text-decoration:none;font-size:12.5px;white-space:nowrap;transition:border-color .18s,color .18s}
.ghost-link:hover{border-color:var(--accent);color:var(--accent)}
.keyhint{margin:16px 0 0;text-align:center;font:9.5px/1.5 var(--mono);letter-spacing:.1em;color:var(--fg-3)}

.toast{position:fixed;left:50%;bottom:28px;z-index:var(--z-toast);transform:translate(-50%,10px);padding:8px 16px;border-radius:999px;background:var(--accent);color:var(--dark);font-size:12.5px;font-weight:500;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s var(--ease)}
.toast.is-show{opacity:1;transform:translate(-50%,0)}
@keyframes shimmer{from{background-position:200% 0}to{background-position:-200% 0}}

/* ---------- responsive ---------- */
@media (max-width:1180px){
  .grid{column-width:210px;column-gap:12px}
  .work{margin-bottom:20px}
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
  .grid{column-width:200px;column-gap:12px;padding-top:2px}
  .panel h2{font-size:20px}
  .viewer{grid-template-columns:1fr;grid-template-rows:46vh minmax(0,1fr);height:88vh;max-height:92vh}
  .panel{border-left:0;border-top:1px solid var(--line)}
  .panel-scroll{padding:16px 16px 14px}
  .stage-img{padding:44px 42px 66px}
  .film-item{width:30px;height:30px}
  dialog{width:calc(100vw - 16px);max-height:calc(100vh - 16px)}
}
@media (max-width:620px){
  .grid{column-width:auto;column-count:2;column-gap:10px}
  .work{margin-bottom:18px}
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
<body>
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
            <a class="mast-link" href="https://github.com/lukaizj/prompt-gallery/releases/tag/originals-2026-12-24" target="_blank" rel="noopener">原图 Release <span aria-hidden="true">↗</span></a>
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
      <span>7,531 条 · 持续更新 · 2026</span>
    </footer>
  </main>
</div>

<dialog id="dlg" aria-labelledby="vtitle" aria-modal="true">
  <div class="viewer">
    <div class="stage">
      <div class="stage-top">
        <span class="mono" id="vno"></span>
        <button class="iconbtn" id="vclose" type="button" aria-label="关闭详情">×</button>
      </div>
      <div class="stage-img"><img id="vimg" alt=""></div>
      <button class="nav prev" id="vprev" type="button" aria-label="上一张">‹</button>
      <button class="nav next" id="vnext" type="button" aria-label="下一张">›</button>
      <div class="stage-bottom">
        <div class="film" id="vfilm" hidden></div>
        <div class="img-count" id="vcount" aria-live="polite" hidden></div>
      </div>
    </div>
    <aside class="panel">
      <div class="panel-scroll">
        <div class="panel-head">
          <span class="mono" id="vcat"></span>
          <button class="iconbtn side-close" id="vcloseSide" type="button">关闭 ×</button>
        </div>
        <h2 id="vtitle"></h2>
        <dl class="meta-grid" id="vmeta"></dl>
        <div class="prompt-head"><span class="mono">PROMPT</span><span class="mono" id="vchars"></span></div>
        <pre id="vprompt"></pre>
        <div class="panel-acts">
          <button class="copy-main" id="vcopy" type="button">复制提示词</button>
          <a id="vopen" class="ghost-link" target="_blank" rel="noopener">打开图片 ↗</a>
        </div>
        <p class="keyhint">← → 切换图片 · ESC 关闭</p>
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
var promptCache = new Map();
var promptPromises = new Map();
var PROMPT_SHARDS = Array.isArray(window.PG_PROMPT_SHARDS) ? window.PG_PROMPT_SHARDS : [];
var loadedShards = new Set();
var failedShards = new Set();
var promptQueue = [];
var promptLoading = false;
var PAGE_SIZE = 60;
var SEXY_CATEGORY = '性感写真';
var FACETS = __PG_FACETS__;
var byId = function(id){ return document.getElementById(id); };
var grid = byId('grid'), catsEl = byId('cats'), subEl = byId('sub'), qEl = byId('q'), qclearEl = byId('qclear');
var facetPanel = byId('facetPanel'), resultsEl = byId('results'), emptyEl = byId('empty'), moreEl = byId('more');
var randomEl = byId('random'), resetEl = byId('reset'), toastEl = byId('toast');
var dlg = byId('dlg'), vimg = byId('vimg'), vtitle = byId('vtitle'), vmeta = byId('vmeta'), vprompt = byId('vprompt');
var vopen = byId('vopen'), vcopy = byId('vcopy'), vclose = byId('vclose'), vcloseSide = byId('vcloseSide');
var vprev = byId('vprev'), vnext = byId('vnext'), vcount = byId('vcount'), vfilm = byId('vfilm');
var vno = byId('vno'), vcat = byId('vcat'), vchars = byId('vchars');
var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!W.length) {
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

var searchCache = new WeakMap();
var noteEl = document.querySelector('.listbar-note');
var state = {cat:'', sub:'', q:'', tags:new Set(), visibleCount:PAGE_SIZE};
var filteredWorks = [];
var renderedCount = 0;
var currentWork = null;
var currentImages = [];
var currentImageIndex = 0;
var lastTrigger = null;
var searchTimer = 0;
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
  if (window.PG_PROMPTS && Object.prototype.hasOwnProperty.call(window.PG_PROMPTS, work.id)) return window.PG_PROMPTS[work.id];
  if (promptCache.has(work.id)) return promptCache.get(work.id);
  return '';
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
    promptCache.set(work.id, prompt);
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
function tagsFor(work){
  return new Set(Array.isArray(work.facets) ? work.facets : []);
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
  var tags = tagsFor(work);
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
    // counts for this facet are computed after applying every OTHER facet's selections
    var basis = baseList.filter(function(work){
      for (var j = 0; j < FACETS.length; j++) {
        if (FACETS[j].key === facet.key) continue;
        if (!matchesFacet(work, FACETS[j].key)) return false;
      }
      return true;
    });
    for (var t = 0; t < facet.tags.length; t++) {
      var tag = facet.tags[t];
      var key = facet.key + ':' + tag.key;
      var total = 0;
      for (var w = 0; w < basis.length; w++) if (tagsFor(basis[w]).has(key)) total++;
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
function updateListNote(){
  if (!noteEl) return;
  if (!state.q.trim()) { noteEl.textContent = '按收录顺序 / BY SEQ'; return; }
  if (promptLoading) { noteEl.textContent = '正在加载提示词索引…'; return; }
  var needed = neededPromptShards();
  for (var i = 0; i < needed.length; i++) if (failedShards.has(needed[i].slug)) { noteEl.textContent = '部分提示词索引加载失败，仅匹配已加载内容'; return; }
  noteEl.textContent = '按收录顺序 / BY SEQ';
}
function neededPromptShards(){
  return PROMPT_SHARDS.filter(function(s){ return !state.cat || s.cat === state.cat; });
}
function loadShard(shard){
  return new Promise(function(resolve, reject){
    var script = document.createElement('script');
    script.src = 'prompts/' + shard.slug + '.js';
    script.async = true;
    script.onload = function(){ resolve(); };
    script.onerror = function(){ reject(new Error('shard ' + shard.slug)); };
    document.head.appendChild(script);
  });
}
function queuePromptSearch(){
  if (!state.q.trim()) { updateListNote(); return; }
  var needed = neededPromptShards();
  for (var i = 0; i < needed.length; i++) {
    var slug = needed[i].slug;
    if (loadedShards.has(slug) || failedShards.has(slug) || promptQueue.indexOf(slug) >= 0) continue;
    promptQueue.push(slug);
  }
  if (!promptLoading) processPromptQueue();
  else updateListNote();
}
function processPromptQueue(){
  if (promptLoading) return;
  if (!state.q.trim()) { promptQueue = []; promptLoading = false; updateListNote(); return; }
  var slug = promptQueue.shift();
  if (!slug) { promptLoading = false; updateListNote(); applyFilters(); return; }
  if (loadedShards.has(slug)) { processPromptQueue(); return; }
  var shard = null;
  for (var i = 0; i < PROMPT_SHARDS.length; i++) if (PROMPT_SHARDS[i].slug === slug) shard = PROMPT_SHARDS[i];
  if (!shard || failedShards.has(slug)) { processPromptQueue(); return; }
  promptLoading = true;
  updateListNote();
  loadShard(shard).then(function(){
    promptLoading = false;
    loadedShards.add(slug);
    searchCache = new WeakMap();
    processPromptQueue();
  }).catch(function(){
    promptLoading = false;
    failedShards.add(slug);
    processPromptQueue();
  });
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
function cardFor(work){
  var article = document.createElement('article');
  article.className = 'work';
  var openBtn = document.createElement('button');
  openBtn.type = 'button'; openBtn.className = 'work-open';
  openBtn.setAttribute('aria-label', '打开第 ' + work.seq + ' 条：' + (work.title || '未命名作品'));
  var media = document.createElement('span'); media.className = 'media';
  media.style.aspectRatio = (work.width && work.height) ? (work.width + ' / ' + work.height) : '4 / 5';
  var img = document.createElement('img');
  img.loading = 'lazy'; img.decoding = 'async'; img.alt = '';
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
  img.addEventListener('load', function(){ media.classList.add('is-loaded'); }, {once:true});
  img.addEventListener('error', function(){ media.classList.add('is-loaded'); img.alt = '缩略图暂不可用'; }, {once:true});
  if (img.complete && img.naturalWidth) media.classList.add('is-loaded');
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
function renderGrid(reset){
  if (reset) { grid.replaceChildren(); renderedCount = 0; }
  var target = Math.min(state.visibleCount, filteredWorks.length);
  var fragment = document.createDocumentFragment();
  for (var i = renderedCount; i < target; i++) fragment.appendChild(cardFor(filteredWorks[i]));
  grid.appendChild(fragment);
  renderedCount = target;
  resultsEl.textContent = '共 ' + formatCount(filteredWorks.length) + ' 条 · 已显示 ' + formatCount(renderedCount) + ' 条';
  emptyEl.hidden = filteredWorks.length !== 0;
  moreEl.hidden = renderedCount >= filteredWorks.length;
  moreEl.textContent = moreEl.hidden ? '' : '加载更多 · 还有 ' + formatCount(filteredWorks.length - renderedCount) + ' 条 ↓';
  randomEl.disabled = filteredWorks.length === 0;
  updateListNote();
}
function syncUrl(){
  var url = new URL(window.location.href);
  url.search = '';
  if (state.q) url.searchParams.set('q', state.q);
  if (state.cat) url.searchParams.set('cat', state.cat);
  if (state.sub) url.searchParams.set('sub', state.sub);
  if (state.tags.size) url.searchParams.set('tags', Array.from(state.tags).join(','));
  window.history.replaceState(null, '', url.pathname + (url.search ? url.search : '') + url.hash);
}
function readUrl(){
  var params = new URLSearchParams(window.location.search);
  state.q = params.get('q') || '';
  var wantedCat = params.get('cat') || '';
  state.cat = CATS.some(function(item){ return item.name === wantedCat; }) ? wantedCat : '';
  var wantedSub = params.get('sub') || '';
  state.sub = availableSubcategories(state.cat).some(function(item){ return item.name === wantedSub; }) ? wantedSub : '';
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
  vimg.alt = label;
  vimg.dataset.fallback = '0';
  vimg.onerror = function(){
    if (vimg.dataset.fallback === '1') { vimg.alt = label + '（图片暂不可用）'; return; }
    vimg.dataset.fallback = '1';
    vimg.src = entry.thumb;
  };
  vimg.src = entry.full || entry.thumb;
  vopen.href = entry.thumb;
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
function openViewer(work, trigger){
  currentWork = work; lastTrigger = trigger || null;
  currentImages = imageEntries(work);
  vtitle.textContent = work.title || '未命名作品';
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
  buildFilm();
  setViewerImage(0);
  dlg.showModal();
  vclose.focus();
}
function closeViewer(){ if (dlg.open) dlg.close(); }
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

readUrl();
qEl.value = state.q;
qclearEl.hidden = !state.q;
renderCategories();
fillSubs();
applyFilters();
if (state.q.trim()) queuePromptSearch();

catsEl.addEventListener('click', function(event){
  var button = event.target.closest('button[data-cat]');
  if (!button) return;
  state.cat = button.dataset.cat || '';
  state.sub = ''; state.tags.clear();
  renderCategories(); fillSubs(); syncUrl(); applyFilters();
  if (state.q.trim()) queuePromptSearch();
});
subEl.addEventListener('change', function(event){ state.sub = event.target.value; syncUrl(); applyFilters(); });
facetPanel.addEventListener('click', function(event){
  if (event.target.closest('[data-clear]')) { state.tags.clear(); syncUrl(); applyFilters(); return; }
  var button = event.target.closest('button[data-tag]');
  if (!button) return;
  var key = button.dataset.tag;
  if (state.tags.has(key)) state.tags.delete(key); else state.tags.add(key);
  syncUrl(); applyFilters();
});
qEl.addEventListener('input', function(){
  state.q = qEl.value;
  qclearEl.hidden = !qEl.value;
  syncUrl();
  queuePromptSearch();
  updateListNote();
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(applyFilters, 120);
});
qclearEl.addEventListener('click', function(){
  qEl.value = ''; state.q = ''; qclearEl.hidden = true; syncUrl(); applyFilters(); qEl.focus();
});
resetEl.addEventListener('click', function(){
  state.q = ''; state.cat = ''; state.sub = ''; state.tags.clear();
  qEl.value = ''; qclearEl.hidden = true;
  renderCategories(); fillSubs(); syncUrl(); applyFilters(); qEl.focus();
});
randomEl.addEventListener('click', function(){
  var pool = filteredWorks.length ? filteredWorks : baseFilter();
  if (!pool.length) return;
  randomEl.classList.add('is-spin');
  window.setTimeout(function(){ randomEl.classList.remove('is-spin'); }, 460);
  var work = pool[Math.floor(Math.random() * pool.length)];
  openViewer(work, randomEl);
});
moreEl.addEventListener('click', function(){ state.visibleCount += PAGE_SIZE; renderGrid(false); });
vclose.addEventListener('click', closeViewer);
vcloseSide.addEventListener('click', closeViewer);
vprev.addEventListener('click', function(){ setViewerImage(currentImageIndex - 1); });
vnext.addEventListener('click', function(){ setViewerImage(currentImageIndex + 1); });
vcopy.addEventListener('click', copyPrompt);
dlg.addEventListener('click', function(event){ if (event.target === dlg) closeViewer(); });
dlg.addEventListener('close', function(){ if (lastTrigger && typeof lastTrigger.focus === 'function') lastTrigger.focus(); });
document.addEventListener('keydown', function(event){
  if (!dlg.open) {
    if (event.key === '/' && !isTypingTarget(event.target)) { event.preventDefault(); qEl.focus(); }
    return;
  }
  if (event.key === 'ArrowLeft') { event.preventDefault(); setViewerImage(currentImageIndex - 1); }
  if (event.key === 'ArrowRight') { event.preventDefault(); setViewerImage(currentImageIndex + 1); }
});
})();
</script>
</body>
</html>
`;
html = html.replace('__PG_FACETS__', JSON.stringify(facets));
fs.writeFileSync(path.join(ROOT, 'site', 'index.html'), html);
console.log('site rebuilt:', works.length, 'works,', cats.categories.length, 'categories,', shards.length, 'prompt shards');
