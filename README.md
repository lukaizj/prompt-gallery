<div align="center">
  <img src="assets/singularity-logo.png" alt="奇点造物所 Prompt Gallery" width="300">
  <h1>Prompt Gallery</h1>
  <p>AI 图片与提示词合集 · 7,531 条</p>
  <p>
    <a href="https://lukaizj.github.io/prompt-gallery/">在线打开画廊</a>
    ·
    <a href="https://github.com/lukaizj/prompt-gallery">查看 GitHub 仓库</a>
    ·
    <a href="https://github.com/lukaizj/prompt-gallery/releases/tag/originals-2026-12-24">下载原图 Release</a>
  </p>
</div>

<p align="center">
  <img src="docs/preview.webp" alt="Prompt Gallery 视觉预览" width="900">
</p>

### 人像写真示例

<p align="center">
  <img src="images/thumbs/002.jpg" alt="街头写真示例" width="180">
  <img src="images/thumbs/003.jpg" alt="时尚人像示例" width="180">
  <img src="images/thumbs/13510.webp" alt="产品海报人像示例" width="180">
</p>

这是一个个人整理的 AI 图像提示词画廊。每条记录把图片、提示词和分类放在一起，支持按分类浏览、全文搜索和复制提示词，适合做灵感参考、提示词学习和视觉方向探索。

## 你可以做什么

- **快速浏览**：在 [在线画廊](https://lukaizj.github.io/prompt-gallery/) 中按 11 个大类和 81 个小类筛选。
- **搜索与复制**：搜索标题、提示词或分类，打开作品后直接复制 prompt。
- **本地研究**：从 `data/works.json`、`items/` 和 `data/catalog.csv` 读取结构化数据。
- **获取原图**：仓库保留缩略图，完整原图通过 [原图 Release](https://github.com/lukaizj/prompt-gallery/releases/tag/originals-2026-12-24) 分卷提供。

## 数据概览

| 项目 | 数量 |
|---|---:|
| 作品 | **7,531** |
| 有提示词的作品 | **7,530** |
| 大类 / 小类 | **11 / 81** |
| 提示词总字数 | 约 **837 万** |
| 主图记录 / 主图缩略图 | **7,531 / 7,531** |
| 多图作品 / `extraImages` 记录 | **1,080 / 2,680** |
| 副图原图 / 副图缩略图 | **2,491 / 2,680** |

当前数据快照对应仓库中的 `2026-12-24` 版本。副图字段中有 189 条记录没有对应的本地副图原文件，使用时请以实际路径为准。

## 分类

| 分类 | 条数 | 主要内容 |
|---|---:|---|
| 人像写真 | 2,581 | 时尚人像、杂志封面、棚拍胶片、古风人像、证件照、情侣合照、男性人像 |
| 动漫二次元 | 1,414 | 动漫插画、可爱向、角色设定图、动漫角色海报 |
| 海报设计 | 1,066 | 城市旅行、文字排版、体育、饮品甜品、电影海报、运营物料 |
| 性感写真 | 853 | 性感风格人像与相关衍生 |
| 随手拍 | 557 | 生活抓拍风 |
| 插画艺术 | 465 | 手绘标注、治愈系、纸艺、拆解图、国风 |
| 其他 | 199 | 直播 UI、表情包、动物、Logo、字体设计 |
| 产品电商 | 137 | 餐饮、美妆个护、3C 数码、文创周边 |
| 车辆机械 | 107 | 汽车、3D 渲染、拆解图 |
| 游戏 | 88 | 游戏视觉、IP 角色、机甲、卡牌 |
| 建筑空间 | 64 | 建筑、室内、空间场景 |

完整的大类 → 小类结构见 [`data/categories.json`](data/categories.json)，全量目录见 [`data/index.md`](data/index.md)。

## 快速开始

### 在线浏览

打开 [lukaizj.github.io/prompt-gallery](https://lukaizj.github.io/prompt-gallery/)。

### 本地运行

```bash
git clone https://github.com/lukaizj/prompt-gallery.git
cd prompt-gallery
python3 -m http.server 8000
```

然后打开 <http://localhost:8000/site/>。仓库中的站点默认使用缩略图。需要查看完整原图时，先下载并解压原图 Release。

### 校验和重建

```bash
# 完整校验（先解压原图 Release）
node scripts/verify.js

# 修改 data/works.json 或 data/categories.json 后重建静态画廊
node scripts/build-site.js
```

## 仓库结构

```text
prompt-gallery/
├── README.md
├── assets/singularity-logo.png   品牌主标识
├── assets/singularity-mark.png   品牌图形标识
├── docs/preview.webp             README 视觉预览
├── data/
│   ├── works.json                7,531 条全量记录（含 prompt）
│   ├── categories.json           大类 → 小类 + 数量
│   ├── index.md                  作品目录表
│   ├── catalog.csv               目录 CSV
│   └── summary.json              汇总统计
├── items/<id>.json | .txt        单条完整记录 / 纯文本提示词
├── images/thumbs/                主图缩略图
├── images/thumbs/extra/          副图缩略图
├── site/                         GitHub Pages 静态画廊
└── scripts/                      构建和完整性校验脚本
```

完整原图和部分副图原文件不进入 Git 历史。解压 Release 后，目录结构可以直接覆盖到仓库根目录。

## 数据字段

| 字段 | 说明 |
|---|---|
| `id` | 原始编号 |
| `seq` | 全库连续编号 1–7531 |
| `title` | 作品标题 |
| `category` / `subcategory` | 大类 / 小类 |
| `width` / `height` | 原图像素尺寸 |
| `prompt` | 提示词，7,530 条非空 |
| `image` / `thumb` | 主图 / 缩略图相对路径 |
| `extraImages` | 多图作品的副图路径 |
| `model` / `date` | 可选模型和日期元数据 |
| `likes` / `person` | 可选互动和人物标记元数据 |

## 原图 Release

Git 仓库版本为了控制体积，主要收录数据、脚本、站点和缩略图，约 600 MB。完整原图 Release 由 6 个 zip 分卷组成，约 9.1 GB。

1. 从 [`originals-2026-12-24`](https://github.com/lukaizj/prompt-gallery/releases/tag/originals-2026-12-24) 下载全部分卷。
2. 在仓库根目录解压：

   ```bash
   unzip -o <zip> -d .
   ```

3. 使用 Release 中的校验文件核对：

   ```bash
   shasum -a 256 -c SHA256SUMS.txt
   ```

## 内容分级、来源与使用

- **内容分级**：仓库包含“性感写真”分类，共 853 条，部分图片带有明显的成人向审美表达。预览和使用前请确认场景适合，并遵守所在地区和平台规则。
- **来源说明**：这是个人整理合集。不同记录的图片、提示词、模型和日期信息完整度不同，仓库不对每条内容的原始来源或授权状态作统一保证。
- **使用说明**：本项目适合学习、研究和灵感参考。再次发布、训练、商用或生成与真实人物相似的内容前，请自行核验图片、提示词、肖像和商标相关权利，并遵守对应生成平台的使用条款。
- **许可证**：当前仓库未声明统一的开源许可证，仓库内容不会自动授予第三方再分发或商业使用权。

如果你发现错误分类、缺失文件或更好的提示词整理方式，欢迎提交 Issue 或 Pull Request，并尽量附上作品编号和可复现说明。

## 声明

个人整理合集，仅供学习与研究使用。
