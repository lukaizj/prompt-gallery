<div align="center">
  <a href="https://image.qidianforge.com/">
    <img src="assets/singularity-logo.png" alt="奇点造物所 Prompt Gallery" width="112">
  </a>
  <h1>Prompt Gallery</h1>
  <p><b>简体中文</b> · <a href="README.en.md">English</a></p>
  <p><b>为灵感而编的 AI 图像与提示词档案</b></p>
  <p>
    <a href="https://github.com/lukaizj/prompt-gallery/stargazers"><img src="https://img.shields.io/github/stars/lukaizj/prompt-gallery?style=flat-square&label=Stars&color=c9a96e&labelColor=181614" alt="GitHub Stars"></a>
    <img src="https://img.shields.io/badge/Prompts-27%2C036-c9a96e?style=flat-square&labelColor=181614" alt="27,036 Prompts">
    <img src="https://img.shields.io/badge/Categories-14%20%E5%A4%A7%E7%B1%BB%20%C2%B7%20100%20%E5%B0%8F%E7%B1%BB-44403c?style=flat-square&labelColor=181614" alt="14 大类 · 100 小类">
    <img src="https://img.shields.io/badge/Status-%E6%8C%81%E7%BB%AD%E6%9B%B4%E6%96%B0-44403c?style=flat-square&labelColor=181614" alt="持续更新">
    <a href="https://linux.do/t/topic/3434185"><img src="https://img.shields.io/badge/LINUX%20DO-%E5%BC%80%E6%BA%90%E7%A4%BE%E5%8C%BA-F5B041.svg?style=flat-square&labelColor=181614" alt="LINUX DO" /></a>
  </p>
  <p>
    <a href="https://qidianforge.com/">
      <img src="https://img.shields.io/badge/%E5%A5%87%E7%82%B9%E9%80%A0%E7%89%A9%E6%89%80-qidianforge.com%20%E2%86%97-44403c?style=for-the-badge&labelColor=181614" alt="奇点造物所工作站主页">
    </a>
    &nbsp;
    <a href="https://image.qidianforge.com/">
      <img src="https://img.shields.io/badge/%E7%AB%8B%E5%8D%B3%E4%BD%93%E9%AA%8C-%E6%89%93%E5%BC%80%E5%9C%A8%E7%BA%BF%E7%94%BB%E5%BB%8A%20%E2%86%97-c9a96e?style=for-the-badge&labelColor=181614" alt="打开在线画廊">
    </a>
    &nbsp;
    <a href="https://video.qidianforge.com/">
      <img src="https://img.shields.io/badge/%E5%A7%90%E5%A6%B9%E7%AB%99-%E8%A7%86%E9%A2%91%E6%8F%90%E7%A4%BA%E8%AF%8D%E7%94%BB%E5%BB%8A%206%2C279%20%E6%9D%A1%20%E2%86%97-4fbf6a?style=for-the-badge&labelColor=181614" alt="打开姐妹站 Video Prompt Hub">
    </a>
  </p>
  <p>
    <a href="https://qidianforge.com/">工作站主页</a>
    &nbsp;·&nbsp;
    <a href="#分类概览">分类直达</a>
    &nbsp;·&nbsp;
    <a href="#开放数据">开放数据</a>
    &nbsp;·&nbsp;
    <a href="https://github.com/lukaizj/prompt-gallery/releases">原图 Release</a>
    &nbsp;·&nbsp;
    <a href="#交流支持-contact">交流支持</a>
  </p>
</div>

<p align="center">
  <a href="https://image.qidianforge.com/">
    <img src="docs/preview.webp" alt="Prompt Gallery 界面预览（点击进入在线画廊）" width="880">
  </a>
</p>

<p align="center">
  <img src="docs/samples.webp" alt="作品示例：人像写真 / 产品海报 / 插画 / 动漫" width="880">
</p>

<p align="center">
  <sub>收录 27,036 条 AI 图像与完整可复制提示词，统一按 14 个内容大类、100 种小类整理，支持按模型筛选、首屏随机漫游与一键复制。</sub>
</p>

---

## 核心特性

- **统一内容大类 + 多维筛选**：14 大类、100 种小类按内容主题统一归类；工具栏支持按「ChatGPT / Nano Banana Pro / SeeDream / Grok…」适用模型筛选，性感写真支持四维标签组合筛选。
- **首屏随机漫游 + 一键换一批**：每次进入首页自动呈现全新精选人像组合，不看重复面孔；列表栏支持一键「↻ 换一批」或切回「按收录顺序」。
- **首屏秒开 + 本地持久化缓存**：核心索引仅 ~530 KB gzip 同步秒出，其余分片后台异步接入，配合内容哈希 `Cache Storage` 与轻量 `Service Worker` 实现复访零网络秒开。
- **不跳动的自然瀑布流 + 触底自动续载**：最短列自适应排布，全部 27,035 张图预计算精确画幅 0 跳动；支持触底自动续载、悬停预览与一键复制 Prompt。
- **中英同义词检索 + 本地收藏与相似推荐**：按 `/` 快捷键直达搜索，内置中英同义词与多词组合匹配；支持本地收藏夹（`?cat=fav`）、一键导出提示词 `.txt`，以及详情弹窗底部 6 张相似推荐。
- **视频画风图鉴**：收录 32 种 AI 视频画风，详情页带英文副标题、风格关键词胶囊、可点击复制 Hex 色号的色板与艺术要点说明。
- **3 秒单卡聚光灯随机翻牌**：rAF 锁帧 60fps 流畅抽帧、急刹锁定、金色光晕与「再摇一次 / 回看」历史回溯。

## 分类概览

<p align="center"><sub>点击任意分类，直达在线画廊对应筛选视图</sub></p>

<table align="center" width="100%">
  <tr>
    <td align="center" width="14.2%"><a href="https://image.qidianforge.com/site/index.html?cat=%E4%BA%BA%E5%83%8F%E5%86%99%E7%9C%9F"><b>人像写真</b></a><br><sub>11,135</sub></td>
    <td align="center" width="14.2%"><a href="https://image.qidianforge.com/site/index.html?cat=%E6%B5%B7%E6%8A%A5%E8%AE%BE%E8%AE%A1"><b>海报设计</b></a><br><sub>4,290</sub></td>
    <td align="center" width="14.2%"><a href="https://image.qidianforge.com/site/index.html?cat=%E9%9A%8F%E6%89%8B%E6%8B%8D"><b>随手拍</b></a><br><sub>2,085</sub></td>
    <td align="center" width="14.2%"><a href="https://image.qidianforge.com/site/index.html?cat=%E6%8F%92%E7%94%BB%E8%89%BA%E6%9C%AF"><b>插画艺术</b></a><br><sub>1,976</sub></td>
    <td align="center" width="14.2%"><a href="https://image.qidianforge.com/site/index.html?cat=%E5%8A%A8%E6%BC%AB%E4%BA%8C%E6%AC%A1%E5%85%83"><b>动漫二次元</b></a><br><sub>1,875</sub></td>
    <td align="center" width="14.2%"><a href="https://image.qidianforge.com/site/index.html?cat=%E6%80%A7%E6%84%9F%E5%86%99%E7%9C%9F"><b>性感写真</b></a><br><sub>1,540</sub></td>
    <td align="center" width="14.2%"><a href="https://image.qidianforge.com/site/index.html?cat=%E4%BA%A7%E5%93%81%E7%94%B5%E5%95%86"><b>产品电商</b></a><br><sub>763</sub></td>
  </tr>
  <tr>
    <td align="center"><a href="https://image.qidianforge.com/site/index.html?cat=%E5%BB%BA%E7%AD%91%E7%A9%BA%E9%97%B4"><b>建筑空间</b></a><br><sub>246</sub></td>
    <td align="center"><a href="https://image.qidianforge.com/site/index.html?cat=%E8%BD%A6%E8%BE%86%E6%9C%BA%E6%A2%B0"><b>车辆机械</b></a><br><sub>235</sub></td>
    <td align="center"><a href="https://image.qidianforge.com/site/index.html?cat=%E8%87%AA%E7%84%B6%E9%A3%8E%E6%99%AF"><b>自然风景</b></a><br><sub>222</sub></td>
    <td align="center"><a href="https://image.qidianforge.com/site/index.html?cat=%E6%B8%B8%E6%88%8F"><b>游戏</b></a><br><sub>179</sub></td>
    <td align="center"><a href="https://image.qidianforge.com/site/index.html?cat=%E4%BF%AE%E5%9B%BE%E7%BC%96%E8%BE%91"><b>修图编辑</b></a><br><sub>82</sub></td>
    <td align="center"><a href="https://image.qidianforge.com/site/index.html?cat=%E7%94%BB%E9%A3%8E%E5%9B%BE%E9%89%B4"><b>画风图鉴</b></a><br><sub>32</sub></td>
    <td align="center"><a href="https://image.qidianforge.com/site/index.html?cat=%E5%85%B6%E4%BB%96"><b>其他</b></a><br><sub>2,376</sub></td>
  </tr>
  <tr>
    <td align="center" colspan="7"><a href="https://image.qidianforge.com/"><b>浏览全部作品 ↗</b></a> <sub>27,036</sub></td>
  </tr>
</table>

## 开放数据

除在线浏览外，仓库内的结构化数据均已按需拆好且单文件控制在 25 MB 以内，可直接取用：

| 路径 | 说明 |
| :--- | :--- |
| [`data/works.json`](data/works.json) | 精选原库 7,564 条作品的完整元数据与提示词 |
| [`data/by-category/`](data/by-category/) | 精选原库按大类拆分的独立 JSON（如 `poster.json`、`styles.json`、`product.json`） |
| [`data/catalog.csv`](data/catalog.csv) | 全量 27,036 条轻量目录清单（标题、分类、模型、日期等），适合表格检索与统计 |
| [`items/`](items/) | 精选原库 7,564 条按 ID 拆分的单条 `.json` 与 `.txt` 纯文本提示词 |
| [原图 Release（全量 27,035 张）](https://github.com/lukaizj/prompt-gallery/releases) | 全库完整高分辨率原图归档（[第一期 7,563 张](https://github.com/lukaizj/prompt-gallery/releases/tag/originals-2026-12-24) + [第二期 19,472 张](https://github.com/lukaizj/prompt-gallery/releases/tag/originals-2026-12-29)，含 SHA256 校验） |

## 本地运行

```bash
git clone https://github.com/lukaizj/prompt-gallery.git
cd prompt-gallery
python3 -m http.server 8000
```

浏览器访问 <http://localhost:8000/site/> 即可本地浏览。

重建静态站点或校验数据完整性：

```bash
node scripts/build-site.js
node scripts/verify.js
```

## 同作者开源

- **[Video Prompt Hub](https://github.com/lukaizj/video-prompt-hub)** ![Stars](https://img.shields.io/github/stars/lukaizj/video-prompt-hub?style=flat-square&color=c9a96e&labelColor=181614) — 6,279 条带真实画面的 AI 视频提示词暗房画廊（15 大类 / 79 模型 + 377 条 Muse 专区），支持 **[在线站直接体验 ↗](https://video.qidianforge.com/)**。
- **[gzh-article-pipeline](https://github.com/lukaizj/gzh-article-pipeline)** ![Stars](https://img.shields.io/github/stars/lukaizj/gzh-article-pipeline?style=flat-square&color=c9a96e&labelColor=181614) — 微信公众号 AI 全自动写稿、封面配图、质检排版与草稿箱推送闭环 Skill。

## 内容说明

项目用于学习、研究与灵感参考。仓库包含「性感写真」分类，使用前请确认场景适合。图片、提示词与元数据来自个人整理与收集，商用或再发布前请自行核验相关权利；如有版权问题请通过 Issue 联系处理。

---

## 社区交流（LINUX DO）

欢迎来自 [LINUX DO](https://linux.do) 社区的佬友们体验、反馈与共建：

- 有想补充的图像风格、分类标签或使用建议，欢迎在 [LINUX DO 讨论帖](https://linux.do/t/topic/3434185) 回复交流，或直接提交 [GitHub Issue](https://github.com/lukaizj/prompt-gallery/issues)。

## 交流支持 (Contact)

> [!TIP]
> 欢迎 [Issue](https://github.com/lukaizj/prompt-gallery/issues) / PR 或点个 [Star](https://github.com/lukaizj/prompt-gallery) 支持持续更新。  
> **商务合作 / 赞助**：站内赞助位、AI 工具推广合作、授权转载或私有化定制，请加主理人微信并备注 **`合作`**（非诚勿扰）。

<table align="center" width="100%">
  <tr>
    <th align="center" width="50%">公众号：奇点造物所</th>
    <th align="center" width="50%">主理人微信（备注 <code>开源</code> 或 <code>交流</code>）</th>
  </tr>
  <tr>
    <td align="center"><img src="assets/mp-qidian-card.png" width="260" alt="微信搜一搜：奇点造物所" /></td>
    <td align="center"><img src="assets/wechat-card.png" width="260" alt="微信搜一搜：lukai391424" /></td>
  </tr>
</table>

<details open>
<summary><strong>微信交流群与赞赏支持</strong></summary>
<br>
<table align="center" width="100%">
  <tr>
    <th align="center" width="33%">AI 好用工具交流群（1 群）</th>
    <th align="center" width="33%">AI 交流群（2 群）</th>
    <th align="center" width="33%">赞赏支持</th>
  </tr>
  <tr>
    <td align="center"><img src="assets/wechat-group-0105.jpg" width="150" alt="奇点造物所 AI 好用工具交流群 1 群" /></td>
    <td align="center"><img src="assets/wechat-group-2-0107.png" width="150" alt="奇点造物所 AI 交流群 2 群" /></td>
    <td align="center"><img src="assets/sponsor.png" width="150" alt="微信赞赏支持" /></td>
  </tr>
  <tr>
    <td align="center" colspan="2"><sub>1 群已满或过期请扫 2 群（仍失效请加主理人微信备注 <code>开源</code> 拉群）</sub></td>
    <td align="center"><sub>觉得省时，请作者喝杯冰美式</sub></td>
  </tr>
</table>
</details>

## Star History

<a href="https://www.star-history.com/#lukaizj/prompt-gallery&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=lukaizj/prompt-gallery&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=lukaizj/prompt-gallery&type=Date" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=lukaizj/prompt-gallery&type=Date" />
 </picture>
</a>
