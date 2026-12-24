#!/usr/bin/env node
/**
 * 生成统一静态画廊 site/：
 *   site/index.html 页面（分类、标签、搜索、分页、详情弹窗）
 *   site/works.js 数据文件
 *
 * 数据来源：data/works.json、data/categories.json
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const works = require(path.join(ROOT, 'data', 'works.json'));
const cats = require(path.join(ROOT, 'data', 'categories.json'));

fs.writeFileSync(
  path.join(ROOT, 'site', 'works.js'),
  'window.PG_WORKS = ' + JSON.stringify(works) + ';\nwindow.PG_CATEGORIES = ' + JSON.stringify(cats.categories) + ';\n'
);

const html = String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="奇点造物所 Prompt Gallery，AI 图片与对应提示词合集，支持分类、标签筛选、搜索和复制提示词。">
<meta name="theme-color" content="#111110">
<title>Prompt Gallery · AI 图片与提示词合集</title>
<style>
:root{--bg:#111110;--fg:#ececea;--mut:#9b9b98;--line:#2a2a28;--card:#1a1a19;--accent:#c9a66b;--focus:#f1d39b}
*{box-sizing:border-box}
html{background:var(--bg)}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.6 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
button,input,select{font:inherit}
button{cursor:pointer}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
header{padding:28px 20px 8px;max-width:1400px;margin:0 auto}
.brand{display:flex;align-items:center;gap:12px}
.brand-mark{width:44px;height:44px;overflow:hidden;flex:0 0 auto;border-radius:10px}
.brand-logo{display:block;width:240px;height:60px;max-width:none;transform:translate(-9px,-9px)}
h1{margin:0 0 4px;font-size:22px;letter-spacing:.01em}
.brand-name{color:var(--accent);font-size:12px;letter-spacing:.16em;line-height:1.2}
.sub{color:var(--mut);font-size:13px}
.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:12px 20px;max-width:1400px;margin:0 auto;position:sticky;top:0;background:rgba(17,17,16,.94);z-index:5;backdrop-filter:blur(6px)}
.bar input{flex:1;min-width:220px;background:var(--card);border:1px solid var(--line);color:var(--fg);padding:8px 12px;border-radius:6px}
.bar input:focus,.bar select:focus,.tab:focus-visible,.tag:focus-visible,.cell:focus-visible,.load-more:focus-visible,.side button:focus-visible,.pic button:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.tabs{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.tab{background:none;border:1px solid var(--line);color:var(--mut);padding:6px 12px;border-radius:99px;font-size:13px}
.tab:hover,.tab.on{color:#111110;background:#ececea;border-color:#ececea}
.field{display:flex;align-items:center;gap:6px}
.field-label{color:var(--mut);font-size:12px}
select{background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:6px;padding:7px 10px;max-width:260px}
.facet-panel{max-width:1400px;margin:0 auto;padding:0 20px 8px}
.facet-panel[hidden]{display:none}
.facet-help{color:var(--mut);font-size:12px;margin:0 0 6px}
.facet-group{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:6px 0}
.facet-label{color:var(--mut);font-size:12px;min-width:48px}
.tag{background:var(--card);border:1px solid var(--line);color:var(--mut);padding:4px 9px;border-radius:99px;font-size:12px}
.tag:hover,.tag.on{color:var(--fg);border-color:var(--accent);background:rgba(201,166,107,.15)}
.results{max-width:1400px;margin:0 auto;padding:2px 20px 0;color:var(--mut);font-size:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;padding:12px 20px 24px;max-width:1400px;margin:0 auto}
.cell{position:relative;display:block;width:100%;padding:0;text-align:left;background:var(--card);color:var(--fg);border-radius:6px;overflow:hidden;border:1px solid var(--line)}
.cell:hover{border-color:#565650;transform:translateY(-1px)}
.cell img{width:100%;display:block;aspect-ratio:3/4;object-fit:cover;background:#090909}
.cell .meta{padding:6px 8px;font-size:11px;color:var(--mut);display:flex;justify-content:space-between;gap:4px}
.cell .meta span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cell .no{position:absolute;left:6px;top:6px;background:rgba(0,0,0,.55);color:#fff;font-size:11px;padding:1px 6px;border-radius:4px}
.load-more-wrap{text-align:center;padding:4px 20px 60px}
.load-more{background:var(--card);border:1px solid var(--line);color:var(--fg);border-radius:6px;padding:8px 16px}
.load-more:hover{border-color:var(--accent)}
.empty{max-width:1400px;margin:36px auto;padding:0 20px;text-align:center;color:var(--mut)}
.empty[hidden]{display:none}
dialog{padding:0;border:0;background:var(--bg);color:var(--fg);max-width:min(1200px,96vw);width:96vw;max-height:92vh;border-radius:8px;overflow:hidden}
dialog::backdrop{background:rgba(0,0,0,.78)}
.viewer{display:flex;height:92vh;max-height:900px;min-height:0}
.viewer .pic{position:relative;flex:1 1 auto;min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;background:#000}
.viewer .pic img{max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain}
.pic .close{position:absolute;right:12px;top:12px;z-index:2;width:36px;height:36px;border:1px solid rgba(255,255,255,.35);border-radius:50%;background:rgba(0,0,0,.62);color:#fff;font-size:24px;line-height:1}
.pic .nav{position:absolute;top:50%;z-index:2;width:38px;height:50px;margin-top:-25px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.5);color:#fff;font-size:28px;line-height:1}
.pic .nav.prev{left:12px;border-radius:6px 0 0 6px}
.pic .nav.next{right:12px;border-radius:0 6px 6px 0}
.pic .nav[disabled]{opacity:.25;cursor:default}
.img-count{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);background:rgba(0,0,0,.62);color:#fff;padding:2px 9px;border-radius:99px;font-size:12px}
.viewer .side{width:400px;max-width:46vw;min-width:0;overflow:auto;padding:16px;border-left:1px solid var(--line)}
.side-head{display:flex;align-items:flex-start;gap:10px}
.side-head h2{font-size:15px;margin:0 0 8px;flex:1}
.side-close{background:none;border:1px solid var(--line);color:var(--mut);border-radius:5px;padding:2px 8px;line-height:1.4}
.side .row{font-size:12px;color:var(--mut);margin-bottom:8px}
.side pre{white-space:pre-wrap;word-break:break-word;background:var(--card);border:1px solid var(--line);padding:12px;border-radius:6px;font:12.5px/1.7 inherit;max-height:50vh;overflow:auto;margin:0}
.side .acts{display:flex;gap:8px;margin-top:10px}
.side .acts a,.side .acts button{flex:1;text-align:center;text-decoration:none;background:#ececea;color:#111110;border:0;border-radius:6px;padding:8px;cursor:pointer;font-size:13px}
.side .acts a.ghost{background:none;border:1px solid var(--line);color:var(--fg)}
@media(max-width:700px){
 header{padding:20px 16px 8px}
 .bar{padding:10px 16px}
 .bar input{min-width:100%;order:-1}
 .field{width:100%}
 .field select{flex:1;max-width:none}
 .facet-panel{padding:0 16px 8px}
 .results{padding:2px 16px 0}
 .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:10px 16px 20px}
 .cell .meta{font-size:10px;padding:5px 6px}
 dialog{width:calc(100vw - 16px);max-width:none;max-height:calc(100vh - 16px);margin:8px}
 .viewer{height:92vh;max-height:none;display:flex;flex-direction:column}
 .viewer .pic{flex:0 0 54vh;min-height:230px}
 .viewer .side{width:auto;max-width:none;flex:1 1 auto;overflow:auto;border-left:0;border-top:1px solid var(--line);padding:14px}
 .side pre{max-height:none}
}
@media(max-width:420px){.grid{grid-template-columns:1fr}.viewer .pic{flex-basis:50vh}}
</style>
</head>
<body>
<header>
  <div class="brand">
    <span class="brand-mark" aria-hidden="true"><img class="brand-logo" src="../assets/singularity-logo.svg" alt="" onerror="this.parentElement.hidden=true"></span>
    <div>
      <div class="brand-name">奇点造物所</div>
      <h1>Prompt Gallery</h1>
      <div class="sub">AI 图片与对应提示词合集 · <span id="count"></span> 条</div>
    </div>
  </div>
</header>
<div class="bar">
  <label class="sr-only" for="q">搜索标题、提示词或分类</label>
  <input id="q" placeholder="搜索标题 / 提示词 / 分类…" autocomplete="off">
  <div class="tabs" id="cats" role="tablist" aria-label="按大类筛选"></div>
  <div class="field">
    <label class="field-label" for="sub">小类</label>
    <select id="sub"><option value="">全部小类</option></select>
  </div>
</div>
<section class="facet-panel" id="facetPanel" hidden aria-label="性感写真标签筛选"></section>
<div class="results" id="results" aria-live="polite"></div>
<div class="grid" id="grid"></div>
<div class="empty" id="empty" hidden>没有符合条件的作品，试试清空搜索或减少筛选条件。</div>
<div class="load-more-wrap"><button class="load-more" id="more" type="button">加载更多</button></div>
<dialog id="dlg" aria-labelledby="vtitle" aria-modal="true">
  <div class="viewer">
    <div class="pic">
      <button class="close" id="vclose" type="button" aria-label="关闭详情">×</button>
      <button class="nav prev" id="vprev" type="button" aria-label="上一张">‹</button>
      <img id="vimg" alt="">
      <button class="nav next" id="vnext" type="button" aria-label="下一张">›</button>
      <div class="img-count" id="vcount" aria-live="polite"></div>
    </div>
    <div class="side">
      <div class="side-head"><h2 id="vtitle"></h2><button class="side-close" id="vcloseSide" type="button">关闭</button></div>
      <div class="row" id="vmeta"></div>
      <pre id="vprompt"></pre>
      <div class="acts"><button id="vcopy" type="button">复制提示词</button><a id="vopen" class="ghost" target="_blank" rel="noopener">打开缩略图 ↗</a></div>
    </div>
  </div>
</dialog>
<script src="works.js"></script>
<script>
const W = Array.isArray(window.PG_WORKS) ? window.PG_WORKS : [];
const CATS = Array.isArray(window.PG_CATEGORIES) ? window.PG_CATEGORIES : [];
const PAGE_SIZE = 60;
const SEXY_CATEGORY = '性感写真';
const FACETS = [
  {key:'scene', label:'场景', tags:[
    {key:'bedroom', label:'卧室', terms:['卧室','寝室','bedroom']},
    {key:'bathroom', label:'浴室', terms:['浴室','浴缸','卫生间','bathroom']},
    {key:'street', label:'街头', terms:['街头','街拍','街道','巷弄','夜巷','street','urban']},
    {key:'beach', label:'海滩 / 泳池', terms:['海滩','海边','沙滩','泳池','游泳池','水上乐园','pool','beach']},
    {key:'night', label:'夜景', terms:['夜景','夜色','夜晚','深夜','夜店','夜雨','night']},
    {key:'window', label:'窗边', terms:['窗边','窗前','落地窗','window']},
    {key:'car', label:'车内', terms:['车内','副驾','车厢','car']},
    {key:'rooftop', label:'天台 / 露台', terms:['天台','露台','屋顶','rooftop','terrace']}
  ]},
  {key:'outfit', label:'穿搭', tags:[
    {key:'swimwear', label:'泳装 / 比基尼', terms:['泳装','比基尼','泳衣','swimsuit','bikini']},
    {key:'lace', label:'蕾丝', terms:['蕾丝','lace']},
    {key:'lingerie', label:'内衣', terms:['内衣','胸衣','bra','lingerie']},
    {key:'stockings', label:'丝袜 / 网袜', terms:['丝袜','网袜','长筒袜','stockings','thigh-high']},
    {key:'qipao', label:'旗袍', terms:['旗袍','qipao']},
    {key:'maid', label:'女仆装', terms:['女仆','女仆装','maid']},
    {key:'uniform', label:'制服', terms:['制服','校服','水手服','uniform']},
    {key:'heels', label:'高跟鞋', terms:['高跟','高跟鞋','heels']}
  ]},
  {key:'style', label:'风格', tags:[
    {key:'photo', label:'写实摄影', terms:['写实','摄影','照片','photo','photography','realistic']},
    {key:'ccd', label:'CCD / 胶片', terms:['ccd','胶片','film','数码相机']},
    {key:'anime', label:'二次元 / 动漫', terms:['动漫','二次元','插画','cosplay','cos']},
    {key:'ancient', label:'古风', terms:['古风','汉服','仙侠','唐代','宋代','古装','和服']},
    {key:'gothic', label:'哥特', terms:['哥特','暗黑','gothic']},
    {key:'cyber', label:'赛博朋克', terms:['赛博','朋克','霓虹','cyberpunk']},
    {key:'y2k', label:'Y2K', terms:['y2k','千禧']},
    {key:'sport', label:'运动', terms:['运动','网球','羽毛球','篮球','健身','sport']}
  ]},
  {key:'composition', label:'构图', tags:[
    {key:'selfie', label:'自拍', terms:['自拍','镜自拍','手机']},
    {key:'closeup', label:'特写', terms:['特写','近景','close-up','close up']},
    {key:'half', label:'半身', terms:['半身','上半身']},
    {key:'full', label:'全身', terms:['全身','立像','全身像']},
    {key:'sitting', label:'坐姿', terms:['坐姿','坐在','坐于','沙发']},
    {key:'lying', label:'躺姿', terms:['躺','侧卧','仰卧','卧床','躺椅']},
    {key:'standing', label:'站姿', terms:['站姿','站立','standing']}
  ]}
];
const grid = document.getElementById('grid');
const count = document.getElementById('count');
const cats = document.getElementById('cats');
const sub = document.getElementById('sub');
const query = document.getElementById('q');
const facetPanel = document.getElementById('facetPanel');
const results = document.getElementById('results');
const empty = document.getElementById('empty');
const more = document.getElementById('more');
const dlg = document.getElementById('dlg');
const vimg = document.getElementById('vimg');
const vtitle = document.getElementById('vtitle');
const vmeta = document.getElementById('vmeta');
const vprompt = document.getElementById('vprompt');
const vopen = document.getElementById('vopen');
const vcopy = document.getElementById('vcopy');
const vclose = document.getElementById('vclose');
const vcloseSide = document.getElementById('vcloseSide');
const vprev = document.getElementById('vprev');
const vnext = document.getElementById('vnext');
const vcount = document.getElementById('vcount');
const tagCache = new WeakMap();
const searchCache = new WeakMap();
const state = {cat:'', sub:'', q:'', tags:new Set(), visibleCount:PAGE_SIZE};
let filteredWorks = [];
let renderedCount = 0;
let currentWork = null;
let currentImages = [];
let currentImageIndex = 0;
let lastTrigger = null;
let searchTimer = null;

function formatCount(value) { return Number(value).toLocaleString('zh-CN'); }
function assetPath(value) { return value ? '../' + value : ''; }
function fullImagePath(work) { return assetPath(work.image); }
function extraThumbPath(value) {
  const name = String(value || '').split('/').pop().replace(/\.[^.]+$/, '');
  return '../images/thumbs/extra/' + name + '.webp';
}
function imageEntries(work) {
  const entries = [{full:fullImagePath(work), thumb:assetPath(work.thumb)}];
  for (const extra of Array.isArray(work.extraImages) ? work.extraImages : []) {
    if (typeof extra === 'string') entries.push({full:assetPath(extra), thumb:extraThumbPath(extra)});
  }
  return entries;
}
function workText(work) {
  let value = searchCache.get(work);
  if (value === undefined) {
    value = [work.title, work.prompt, work.category, work.subcategory].filter(Boolean).join(' ').toLocaleLowerCase();
    searchCache.set(work, value);
  }
  return value;
}
function tagsFor(work) {
  let value = tagCache.get(work);
  if (value) return value;
  const text = workText(work);
  value = new Set();
  for (const facet of FACETS) {
    for (const tag of facet.tags) {
      if (tag.terms.some(term => text.includes(term.toLocaleLowerCase()))) value.add(facet.key + ':' + tag.key);
    }
  }
  tagCache.set(work, value);
  return value;
}
function selectedTagsMatch(work) {
  if (!state.tags.size) return true;
  const tags = tagsFor(work);
  for (const facet of FACETS) {
    const selected = facet.tags.filter(tag => state.tags.has(facet.key + ':' + tag.key));
    if (selected.length && !selected.some(tag => tags.has(facet.key + ':' + tag.key))) return false;
  }
  return true;
}
function availableSubcategories(category) {
  const list = category ? (CATS.find(item => item.name === category) || {subcategories:[]}).subcategories : CATS.flatMap(item => item.subcategories || []);
  const seen = new Map();
  for (const item of list) seen.set(item.name, (seen.get(item.name) || 0) + Number(item.count || 0));
  return Array.from(seen, item => ({name:item[0], count:item[1]})).sort((a, b) => a.name.localeCompare(b.name, 'zh'));
}
function fillSubs() {
  sub.replaceChildren();
  const first = document.createElement('option');
  first.value = '';
  first.textContent = '全部小类';
  sub.appendChild(first);
  for (const item of availableSubcategories(state.cat)) {
    const option = document.createElement('option');
    option.value = item.name;
    option.textContent = item.name + ' ' + formatCount(item.count);
    sub.appendChild(option);
  }
  sub.value = state.sub;
}
function renderCategories() {
  cats.replaceChildren();
  const all = [{name:'', count:W.length}, ...CATS];
  for (const item of all) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tab' + (state.cat === item.name ? ' on' : '');
    button.dataset.cat = item.name;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', state.cat === item.name ? 'true' : 'false');
    button.textContent = (item.name || '全部') + ' ' + formatCount(item.count);
    cats.appendChild(button);
  }
}
function renderFacetPanel(baseList) {
  facetPanel.replaceChildren();
  facetPanel.hidden = state.cat !== SEXY_CATEGORY;
  if (facetPanel.hidden) return;
  const help = document.createElement('p');
  help.className = 'facet-help';
  help.textContent = '标签根据标题和提示词自动推导，可在不同维度中组合筛选。';
  facetPanel.appendChild(help);
  for (const facet of FACETS) {
    const group = document.createElement('div');
    group.className = 'facet-group';
    const label = document.createElement('span');
    label.className = 'facet-label';
    label.textContent = facet.label;
    group.appendChild(label);
    for (const tag of facet.tags) {
      const key = facet.key + ':' + tag.key;
      const total = baseList.reduce((sum, work) => sum + (tagsFor(work).has(key) ? 1 : 0), 0);
      if (!total && !state.tags.has(key)) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tag' + (state.tags.has(key) ? ' on' : '');
      button.dataset.tag = key;
      button.setAttribute('aria-pressed', state.tags.has(key) ? 'true' : 'false');
      button.textContent = tag.label + ' ' + formatCount(total);
      group.appendChild(button);
    }
    if (group.children.length > 1) facetPanel.appendChild(group);
  }
}
function baseFilter() {
  const keyword = state.q.trim().toLocaleLowerCase();
  return W.filter(work => {
    if (state.cat && work.category !== state.cat) return false;
    if (state.sub && work.subcategory !== state.sub) return false;
    if (keyword && !workText(work).includes(keyword)) return false;
    return true;
  });
}
function applyFilters() {
  const base = baseFilter();
  renderFacetPanel(base);
  filteredWorks = state.cat === SEXY_CATEGORY ? base.filter(selectedTagsMatch) : base;
  state.visibleCount = PAGE_SIZE;
  renderGrid(true);
}
function cardFor(work) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cell';
  button.setAttribute('aria-label', '打开第 ' + work.seq + ' 条：' + (work.title || '未命名作品'));
  const no = document.createElement('span');
  no.className = 'no';
  no.textContent = work.seq;
  const image = document.createElement('img');
  image.loading = 'lazy';
  image.src = assetPath(work.thumb);
  image.alt = [work.title, work.category].filter(Boolean).join('，') || ('第 ' + work.seq + ' 条作品');
  image.addEventListener('error', () => {
    image.removeAttribute('src');
    image.alt += '（缩略图暂不可用）';
  }, {once:true});
  const meta = document.createElement('div');
  meta.className = 'meta';
  const title = document.createElement('span');
  title.textContent = work.title || '未命名作品';
  const category = document.createElement('span');
  category.textContent = work.category || '';
  meta.append(title, category);
  button.append(no, image, meta);
  button.addEventListener('click', () => openViewer(work, button));
  return button;
}
function renderGrid(reset) {
  if (reset) {
    grid.replaceChildren();
    renderedCount = 0;
  }
  const target = Math.min(state.visibleCount, filteredWorks.length);
  const fragment = document.createDocumentFragment();
  for (let index = renderedCount; index < target; index += 1) fragment.appendChild(cardFor(filteredWorks[index]));
  grid.appendChild(fragment);
  renderedCount = target;
  results.textContent = '共 ' + formatCount(filteredWorks.length) + ' 条 · 已显示 ' + formatCount(renderedCount) + ' 条';
  empty.hidden = filteredWorks.length !== 0;
  more.hidden = renderedCount >= filteredWorks.length;
  more.textContent = more.hidden ? '没有更多作品' : '加载更多（剩余 ' + formatCount(filteredWorks.length - renderedCount) + ' 条）';
}
function syncUrl() {
  const url = new URL(window.location.href);
  url.search = '';
  if (state.q) url.searchParams.set('q', state.q);
  if (state.cat) url.searchParams.set('cat', state.cat);
  if (state.sub) url.searchParams.set('sub', state.sub);
  if (state.tags.size) url.searchParams.set('tags', Array.from(state.tags).join(','));
  window.history.replaceState(null, '', url.pathname + (url.search ? url.search : '') + url.hash);
}
function readUrl() {
  const params = new URLSearchParams(window.location.search);
  state.q = params.get('q') || '';
  state.cat = CATS.some(item => item.name === params.get('cat')) ? params.get('cat') : '';
  const wantedSub = params.get('sub') || '';
  state.sub = availableSubcategories(state.cat).some(item => item.name === wantedSub) ? wantedSub : '';
  if (state.cat === SEXY_CATEGORY) {
    const valid = new Set(FACETS.flatMap(facet => facet.tags.map(tag => facet.key + ':' + tag.key)));
    for (const tag of (params.get('tags') || '').split(',')) if (valid.has(tag)) state.tags.add(tag);
  }
}
function setViewerImage(index) {
  if (!currentImages.length) return;
  currentImageIndex = (index + currentImages.length) % currentImages.length;
  const entry = currentImages[currentImageIndex];
  const label = (currentWork.title || '作品') + '，第 ' + (currentImageIndex + 1) + ' 张';
  vimg.alt = label;
  vimg.dataset.fallback = '0';
  vimg.onerror = () => {
    if (vimg.dataset.fallback === '1') {
      vimg.alt = label + '（图片暂不可用）';
      return;
    }
    vimg.dataset.fallback = '1';
    vimg.src = entry.thumb;
  };
  vimg.src = entry.full || entry.thumb;
  vopen.href = entry.thumb;
  vopen.textContent = '打开缩略图 ↗';
  vcount.textContent = currentImages.length > 1 ? (currentImageIndex + 1) + ' / ' + currentImages.length : '1 / 1';
  vprev.disabled = currentImages.length < 2;
  vnext.disabled = currentImages.length < 2;
}
function openViewer(work, trigger) {
  currentWork = work;
  lastTrigger = trigger;
  currentImages = imageEntries(work);
  vtitle.textContent = '#' + work.seq + ' · ' + (work.title || '未命名作品');
  vmeta.textContent = [work.category, work.subcategory, work.width && work.height ? work.width + '×' + work.height : '', work.model || '', work.date || '', work.likes !== undefined ? '♥ ' + work.likes : ''].filter(Boolean).join(' · ');
  vprompt.textContent = work.prompt || '(无提示词)';
  setViewerImage(0);
  dlg.showModal();
  vclose.focus();
}
function closeViewer() { if (dlg.open) dlg.close(); }
async function copyPrompt() {
  try {
    await navigator.clipboard.writeText(currentWork ? (currentWork.prompt || '') : '');
    vcopy.textContent = '已复制 ✓';
  } catch (error) {
    vcopy.textContent = '复制失败';
  }
  window.setTimeout(() => { vcopy.textContent = '复制提示词'; }, 1500);
}
readUrl();
count.textContent = formatCount(W.length);
query.value = state.q;
renderCategories();
fillSubs();
applyFilters();

cats.addEventListener('click', event => {
  const button = event.target.closest('button[data-cat]');
  if (!button) return;
  state.cat = button.dataset.cat || '';
  state.sub = '';
  state.tags.clear();
  renderCategories();
  fillSubs();
  syncUrl();
  applyFilters();
});
sub.addEventListener('change', event => {
  state.sub = event.target.value;
  syncUrl();
  applyFilters();
});
facetPanel.addEventListener('click', event => {
  const button = event.target.closest('button[data-tag]');
  if (!button) return;
  const key = button.dataset.tag;
  if (state.tags.has(key)) state.tags.delete(key); else state.tags.add(key);
  syncUrl();
  applyFilters();
});
query.addEventListener('input', event => {
  state.q = event.target.value;
  syncUrl();
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(applyFilters, 120);
});
more.addEventListener('click', () => {
  state.visibleCount += PAGE_SIZE;
  renderGrid(false);
});
vclose.addEventListener('click', closeViewer);
vcloseSide.addEventListener('click', closeViewer);
vprev.addEventListener('click', () => setViewerImage(currentImageIndex - 1));
vnext.addEventListener('click', () => setViewerImage(currentImageIndex + 1));
vcopy.addEventListener('click', copyPrompt);
dlg.addEventListener('click', event => { if (event.target === dlg) closeViewer(); });
dlg.addEventListener('close', () => { if (lastTrigger) lastTrigger.focus(); });
document.addEventListener('keydown', event => {
  if (!dlg.open) return;
  if (event.key === 'ArrowLeft') { event.preventDefault(); setViewerImage(currentImageIndex - 1); }
  if (event.key === 'ArrowRight') { event.preventDefault(); setViewerImage(currentImageIndex + 1); }
});
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(ROOT, 'site', 'index.html'), html);
console.log('site rebuilt:', works.length, 'works,', cats.categories.length, 'categories');
