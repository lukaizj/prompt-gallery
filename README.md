<div align="center">
  <img src="assets/singularity-logo.png" alt="奇点造物所 Prompt Gallery" width="120">
  <h1>Prompt Gallery</h1>
  <p><b>为灵感而编的 AI 图像与提示词档案</b></p>
  <p>7,531 张 AI 图片 · 11 大类 · 81 种小类 · 每条都带可复制提示词 · 持续更新</p>
  <p>
    <a href="https://lukaizj.github.io/prompt-gallery/"><b>在线画廊 ↗</b></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/lukaizj/prompt-gallery/releases/tag/originals-2026-12-24">原图 Release</a>
    &nbsp;·&nbsp;
    <a href="https://github.com/lukaizj/prompt-gallery">GitHub</a>
  </p>
</div>

<p align="center">
  <img src="docs/preview.webp" alt="Prompt Gallery 界面预览" width="880">
</p>

<p align="center">
  <img src="docs/samples.webp" alt="作品示例：人像写真 / 产品海报 / 插画 / 动漫" width="880">
</p>

个人整理的 AI 图片与提示词合集，持续更新中；支持分类浏览、搜索和复制 Prompt。

## 核心功能

- 11 个大类、81 种小类，左侧分类索引
- 自然比例瀑布流，悬停可直接预览并复制 Prompt
- 搜索标题、提示词和分类，支持 `/` 快捷键
- 首屏轻量索引，提示词按需加载，弱网也能先看图
- 「随机翻牌」从当前筛选结果里随机抽一张
- 性感写真支持场景、穿搭、风格、构图标签筛选
- 多图作品带胶片条浏览，详情页一键复制提示词
- 在线页面默认使用缩略图，完整原图见 [Release](https://github.com/lukaizj/prompt-gallery/releases/tag/originals-2026-12-24)

## 分类概览

<p align="center"><sub>点击分类可直达在线画廊的对应筛选</sub></p>

<table align="center" width="100%">
  <tr>
    <td align="center"><a href="https://lukaizj.github.io/prompt-gallery/site/index.html?cat=%E4%BA%BA%E5%83%8F%E5%86%99%E7%9C%9F"><b>人像写真</b></a><br><sub>2,581</sub></td>
    <td align="center"><a href="https://lukaizj.github.io/prompt-gallery/site/index.html?cat=%E5%8A%A8%E6%BC%AB%E4%BA%8C%E6%AC%A1%E5%85%83"><b>动漫二次元</b></a><br><sub>1,414</sub></td>
    <td align="center"><a href="https://lukaizj.github.io/prompt-gallery/site/index.html?cat=%E6%B5%B7%E6%8A%A5%E8%AE%BE%E8%AE%A1"><b>海报设计</b></a><br><sub>1,066</sub></td>
    <td align="center"><a href="https://lukaizj.github.io/prompt-gallery/site/index.html?cat=%E6%80%A7%E6%84%9F%E5%86%99%E7%9C%9F"><b>性感写真</b></a><br><sub>853</sub></td>
    <td align="center"><a href="https://lukaizj.github.io/prompt-gallery/site/index.html?cat=%E9%9A%8F%E6%89%8B%E6%8B%8D"><b>随手拍</b></a><br><sub>557</sub></td>
    <td align="center"><a href="https://lukaizj.github.io/prompt-gallery/site/index.html?cat=%E6%8F%92%E7%94%BB%E8%89%BA%E6%9C%AF"><b>插画艺术</b></a><br><sub>465</sub></td>
  </tr>
  <tr>
    <td align="center"><a href="https://lukaizj.github.io/prompt-gallery/site/index.html?cat=%E5%85%B6%E4%BB%96"><b>其他</b></a><br><sub>199</sub></td>
    <td align="center"><a href="https://lukaizj.github.io/prompt-gallery/site/index.html?cat=%E4%BA%A7%E5%93%81%E7%94%B5%E5%95%86"><b>产品电商</b></a><br><sub>137</sub></td>
    <td align="center"><a href="https://lukaizj.github.io/prompt-gallery/site/index.html?cat=%E8%BD%A6%E8%BE%86%E6%9C%BA%E6%A2%B0"><b>车辆机械</b></a><br><sub>107</sub></td>
    <td align="center"><a href="https://lukaizj.github.io/prompt-gallery/site/index.html?cat=%E6%B8%B8%E6%88%8F"><b>游戏</b></a><br><sub>88</sub></td>
    <td align="center"><a href="https://lukaizj.github.io/prompt-gallery/site/index.html?cat=%E5%BB%BA%E7%AD%91%E7%A9%BA%E9%97%B4"><b>建筑空间</b></a><br><sub>64</sub></td>
    <td align="center">&nbsp;</td>
  </tr>
</table>

<p align="center"><sub>按分类拆分的完整数据见 <a href="data/by-category/">data/by-category/</a>（如 <code>poster.json</code> 海报设计、<code>product.json</code> 产品电商），可只取其中一类使用。</sub></p>

## 开始使用

在线浏览 [Prompt Gallery](https://lukaizj.github.io/prompt-gallery/)。

本地运行

```bash
git clone https://github.com/lukaizj/prompt-gallery.git
cd prompt-gallery
python3 -m http.server 8000
```

然后打开 <http://localhost:8000/site/>。

重建站点或校验数据

```bash
node scripts/build-site.js
node scripts/verify.js
```

## 内容说明

项目用于学习、研究和灵感参考。仓库包含“性感写真”分类，使用前请确认场景适合。图片、提示词和元数据来自个人整理，使用或再发布前请自行核验相关权利。

---

## 交流支持 (Contact)

欢迎 [Issue](https://github.com/lukaizj/prompt-gallery/issues) / PR 或 [Star](https://github.com/lukaizj/prompt-gallery) 支持。

特别感谢 [linux.sb](https://linux.sb) 社区兄弟们的支持！

<table>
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

| AI 好用工具交流群 | 赞赏支持 |
| :---: | :---: |
| <img src="assets/wechat-group-1230.jpg" width="160" alt="奇点造物所 AI 好用工具交流群" style="border-radius: 8px;" /> | <img src="assets/sponsor.png" width="160" alt="微信赞赏支持" style="border-radius: 8px;" /> |
| **扫码入群（过期请加主理人微信备注 <code>开源</code> 拉群）** | **觉得省时，请作者喝杯冰美式** |

</details>

## Star History

<a href="https://www.star-history.com/#lukaizj/prompt-gallery&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=lukaizj/prompt-gallery&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=lukaizj/prompt-gallery&type=Date" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=lukaizj/prompt-gallery&type=Date" />
 </picture>
</a>
