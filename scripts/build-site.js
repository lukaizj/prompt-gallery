#!/usr/bin/env node
/**
 * 生成统一静态画廊 site/：
 *   site/index.html  页面（分类浏览 + 搜索 + 复制提示词）
 *   site/works.js    window.PG_WORKS = 7531 条数据；window.PG_CATEGORIES = 分类表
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

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Prompt Gallery · AI 图片与提示词合集</title>
<style>
:root{--bg:#111110;--fg:#ececea;--mut:#9b9b98;--line:#2a2a28;--card:#1a1a19}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.6 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
header{padding:28px 20px 8px;max-width:1400px;margin:0 auto}
h1{margin:0 0 4px;font-size:22px}
.sub{color:var(--mut);font-size:13px}
.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:12px 20px;max-width:1400px;margin:0 auto;position:sticky;top:0;background:rgba(17,17,16,.94);z-index:5;backdrop-filter:blur(6px)}
.bar input{flex:1;min-width:200px;background:var(--card);border:1px solid var(--line);color:var(--fg);padding:8px 12px;border-radius:6px}
.tab{background:none;border:1px solid var(--line);color:var(--mut);padding:6px 12px;border-radius:99px;cursor:pointer;font-size:13px}
.tab.on{color:#111110;background:#ececea;border-color:#ececea}
select{background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:6px;padding:7px 10px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;padding:12px 20px 60px;max-width:1400px;margin:0 auto}
.cell{position:relative;background:var(--card);border-radius:6px;overflow:hidden;cursor:pointer;border:1px solid var(--line)}
.cell img{width:100%;display:block;aspect-ratio:3/4;object-fit:cover}
.cell .meta{padding:6px 8px;font-size:11px;color:var(--mut);display:flex;justify-content:space-between;gap:4px}
.cell .meta span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cell .no{position:absolute;left:6px;top:6px;background:rgba(0,0,0,.55);color:#fff;font-size:11px;padding:1px 6px;border-radius:4px}
dialog{padding:0;border:0;background:var(--bg);color:var(--fg);max-width:min(1200px,96vw);width:96vw;max-height:94vh;border-radius:8px;overflow:hidden}
dialog::backdrop{background:rgba(0,0,0,.75)}
.viewer{display:flex;height:94vh}
.viewer .pic{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;background:#000}
.viewer .pic img{max-width:100%;max-height:100%;object-fit:contain}
.viewer .side{width:400px;max-width:46vw;overflow:auto;padding:16px;border-left:1px solid var(--line)}
.side h2{font-size:15px;margin:0 0 8px}
.side .row{font-size:12px;color:var(--mut);margin-bottom:4px}
.side pre{white-space:pre-wrap;word-break:break-word;background:var(--card);border:1px solid var(--line);padding:12px;border-radius:6px;font:12.5px/1.7 inherit;max-height:50vh;overflow:auto}
.side .acts{display:flex;gap:8px;margin-top:10px}
.side .acts a,.side .acts button{flex:1;text-align:center;text-decoration:none;background:#ececea;color:#111110;border:0;border-radius:6px;padding:8px;cursor:pointer;font-size:13px}
.side .acts a.ghost{background:none;border:1px solid var(--line);color:var(--fg)}
@media(max-width:700px){.viewer{flex-direction:column}.viewer .side{width:auto;max-width:none;border-left:0}}
</style>
</head>
<body>
<header>
  <h1>Prompt Gallery</h1>
  <div class="sub">AI 图片与对应提示词合集 · <span id="count"></span> 条</div>
</header>
<div class="bar">
  <input id="q" placeholder="搜索标题 / 提示词 / 分类…">
  <span id="cats"></span>
  <select id="sub"><option value="">全部小类</option></select>
</div>
<div class="grid" id="grid"></div>
<dialog id="dlg"><div class="viewer">
  <div class="pic"><img id="vimg" alt=""></div>
  <div class="side">
    <h2 id="vtitle"></h2>
    <div class="row" id="vmeta"></div>
    <pre id="vprompt"></pre>
    <div class="acts"><button id="vcopy">复制提示词</button><a id="vopen" class="ghost" target="_blank">图片</a></div>
  </div>
</div></dialog>
<script src="works.js"></script>
<script>
const W = window.PG_WORKS;
const CATS = window.PG_CATEGORIES;
const grid = document.getElementById('grid');
let cat = '', q = '', sub = '';
document.getElementById('count').textContent = W.length;
const catBox = document.getElementById('cats');
const allBtn = document.createElement('button'); allBtn.className='tab on'; allBtn.textContent='全部 '+W.length; allBtn.dataset.cat=''; catBox.appendChild(allBtn);
CATS.forEach(c => { const b=document.createElement('button'); b.className='tab'; b.textContent=c.name+' '+c.count; b.dataset.cat=c.name; catBox.appendChild(b); });
function fillSubs() {
  const list = cat ? (CATS.find(c=>c.name===cat)||{subcategories:[]}).subcategories : CATS.flatMap(c=>c.subcategories||[]);
  const m = {}; list.forEach(s=>{ m[s.name]=(m[s.name]||0)+s.count; });
  const src = cat ? list.map(s=>[s.name]) : Object.keys(m).map(k=>[k]);
  const sel=document.getElementById('sub'); sel.innerHTML='<option value="">全部小类</option>';
  src.sort((a,b)=>a[0].localeCompare(b[0],'zh'));
  src.forEach(([n])=>{ const o=document.createElement('option'); o.value=o.textContent=n; sel.appendChild(o); });
}
fillSubs();
function imgSrc(w, kind) { return '../' + (kind === 'full' ? w.image : w.thumb); }
function render() {
  const kw = q.trim().toLowerCase();
  const list = W.filter(w => {
    if (cat && w.category !== cat) return false;
    if (sub && w.subcategory !== sub) return false;
    if (kw && !((w.title||'') + ' ' + (w.prompt||'') + ' ' + (w.category||'') + ' ' + (w.subcategory||'')).toLowerCase().includes(kw)) return false;
    return true;
  });
  grid.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (const w of list) {
    const a = document.createElement('div'); a.className = 'cell';
    a.innerHTML = '<span class="no">' + w.seq + '</span><img loading="lazy" src="' + imgSrc(w, 'thumb') + '" alt=""><div class="meta"><span>' + (w.title || '') + '</span><span>' + w.category + '</span></div>';
    a.onclick = () => open(w);
    frag.appendChild(a);
  }
  grid.appendChild(frag);
}
function open(w) {
  document.getElementById('vtitle').textContent = '#' + w.seq + ' · ' + w.title;
  document.getElementById('vmeta').textContent = [w.category, w.subcategory, w.width + '×' + w.height, w.model||'', w.date||'', w.likes!==undefined?'♥ '+w.likes:''].filter(Boolean).join(' · ');
  document.getElementById('vprompt').textContent = w.prompt || '(无提示词)';
  const vi = document.getElementById('vimg');
  vi.onerror = () => { vi.onerror = null; vi.src = imgSrc(w, 'thumb'); };
  vi.src = imgSrc(w, 'full');
  document.getElementById('vopen').href = imgSrc(w, 'thumb');
  const c = document.getElementById('vcopy');
  c.onclick = async () => { await navigator.clipboard.writeText(w.prompt); c.textContent = '已复制 ✓'; setTimeout(() => c.textContent = '复制提示词', 1500); };
  document.getElementById('dlg').showModal();
}
document.getElementById('dlg').onclick = (e) => { if (e.target.id === 'dlg') e.target.close(); };
document.getElementById('q').oninput = (e) => { q = e.target.value; render(); };
catBox.onclick = (e) => { const b = e.target.closest('.tab'); if (!b) return; document.querySelectorAll('#cats .tab').forEach(x=>x.classList.remove('on')); b.classList.add('on'); cat = b.dataset.cat || ''; sub=''; fillSubs(); render(); };
document.getElementById('sub').onchange = (e) => { sub = e.target.value; render(); };
render();
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(ROOT, 'site', 'index.html'), html);
console.log('site rebuilt:', works.length, 'works,', cats.categories.length, 'categories');
