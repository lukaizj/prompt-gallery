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

- 11 个大类、81 个小类
- 搜索标题、提示词和分类
- 性感写真支持场景、穿搭、风格、构图标签筛选
- 支持多图作品浏览和提示词复制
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

## 相关文件

- 全量数据：[data/works.json](data/works.json)
- 分类数据：[data/categories.json](data/categories.json)
- 作品目录：[data/index.md](data/index.md)
- 品牌标识：[assets/singularity-logo.png](assets/singularity-logo.png)

个人整理合集，仅供学习与研究使用。
