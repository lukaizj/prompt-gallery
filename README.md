<div align="center">
  <img src="assets/singularity-logo.png" alt="奇点造物所 Prompt Gallery" width="160">
  <h1>Prompt Gallery</h1>
  <p>7,531 张 AI 图片，配套可复制提示词</p>
  <p>
    <a href="https://lukaizj.github.io/prompt-gallery/">在线画廊</a>
    ·
    <a href="https://github.com/lukaizj/prompt-gallery/releases/tag/originals-2026-12-24">原图 Release</a>
  </p>
</div>

<p align="center">
  <img src="docs/preview.webp" alt="Prompt Gallery 视觉预览" width="760">
</p>

<p align="center">
  <img src="images/thumbs/002.jpg" alt="街头写真示例" width="150">
  <img src="images/thumbs/003.jpg" alt="时尚人像示例" width="150">
  <img src="images/thumbs/13510.webp" alt="产品海报人像示例" width="150">
</p>

个人整理的 AI 图片与提示词合集，支持分类浏览、搜索和复制 Prompt。

## 核心功能

- 11 个大类、81 种小类，左侧分类索引
- 自然比例瀑布流，悬停可直接预览并复制 Prompt
- 搜索标题、提示词和分类，支持 `/` 快捷键
- 「随机翻牌」从当前筛选结果里随机抽一张
- 性感写真支持场景、穿搭、风格、构图标签筛选
- 多图作品带胶片条浏览，详情页一键复制提示词
- 在线页面默认使用缩略图，完整原图见 [Release](https://github.com/lukaizj/prompt-gallery/releases/tag/originals-2026-12-24)

## 分类概览

| 分类 | 数量 |
|---|---:|
| 人像写真 | 2,581 |
| 动漫二次元 | 1,414 |
| 海报设计 | 1,066 |
| 性感写真 | 853 |
| 随手拍 | 557 |
| 插画艺术 | 465 |
| 其他 | 199 |
| 产品电商 | 137 |
| 车辆机械 | 107 |
| 游戏 | 88 |
| 建筑空间 | 64 |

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
