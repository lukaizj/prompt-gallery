# Prompt Gallery

**AI 图片与提示词合集 · 7,531 条**

个人整理的 AI 图像提示词合集：每条作品都成对保存「图片 ↔ 提示词 ↔ 分类」，可浏览、搜索、复制。

**GitHub**：https://github.com/lukaizj/prompt-gallery · **在线画廊**：https://lukaizj.github.io/prompt-gallery/

## 分类（11 大类 / 81 小类）

| 分类 | 条数 | 主要内容 |
|---|---:|---|
| 人像写真 | 2,581 | 时尚人像、杂志封面、棚拍胶片、古风人像、证件照、情侣婚礼、男性人像 |
| 动漫二次元 | 1,414 | 动漫插画、可爱向、角色设定图、动漫角色海报 |
| 海报设计 | 1,066 | 城市旅行、文字排版、体育、饮品甜品、电影海报、运营物料 |
| 性感写真 | 853 | 性感风写真 |
| 随手拍 | 557 | 生活抓拍 |
| 插画艺术 | 465 | 手绘标注、治愈系、纸艺、拆解图、国风 |
| 其他 | 199 | 直播 UI、表情包、动物、Logo、字体设计 |
| 产品电商 | 137 | 餐饮、美妆个护、3C 数码、文创周边 |
| 车辆机械 | 107 | 汽车、3D 渲染、拆解图 |
| 游戏 | 88 | 游戏视觉、IP 角色、机甲、卡牌 |
| 建筑空间 | 64 | 建筑、室内、空间场景 |

完整的大类 → 小类结构见 [data/categories.json](data/categories.json)。

## 结构

```
prompt-gallery/
├── README.md
├── data/
│   ├── works.json          7,531 条全量数据（含 prompt）
│   ├── categories.json     分类表（大类 → 小类 + 数量）
│   ├── index.md            作品目录表
│   ├── catalog.csv         目录（CSV）
│   └── summary.json        汇总统计
├── items/<id>.json | .txt  单条完整记录 / 纯文本提示词
├── images/
│   ├── <id>.<ext>          原图 7,531 张
│   ├── thumbs/<id>.<jpg|webp>  缩略图 7,531 张
│   ├── extra/<id>-<n>.<ext>    多图作品的副图 2,491 张
│   └── thumbs/extra/            副图缩略图 2,680 张
├── site/                   静态画廊（GitHub Pages）
│   ├── index.html
│   └── works.js
├── index.html              Pages 入口（跳转到 site/）
└── scripts/
    ├── build-site.js       生成 site/
    └── verify.js           完整性校验
```

## 数据字段（items/&lt;id&gt;.json）

| 字段 | 说明 |
|---|---|
| `id` | 编号 |
| `seq` | 全库连续编号 1–7531 |
| `title` | 标题 |
| `category` | 大类（11 个之一） |
| `subcategory` | 小类（81 个之一） |
| `width` / `height` | 原图像素尺寸 |
| `prompt` | 提示词（7,530 条有，1 条原样为空） |
| `image` / `thumb` | 本地相对路径 |
| `extraImages` | 多图作品的副图路径（1,080 条多图作品，2,680 张） |
| `model` / `date` | 可选元数据（980 条） |
| `likes` / `person` | 可选元数据（6,551 条） |

## 统计

- 作品总数：**7,531**；有提示词 7,530；提示词总字数约 837 万
- 分类：11 大类 · 81 小类
- 图片：原图 7,531 张 + 缩略图 7,531 张 + 副图 2,491 张 + 副图缩略图 2,680 张
- 约 11 GB（原图约 9 GB）

## 浏览

- 本地：`cd prompt-gallery && python3 -m http.server 8000` 后打开 `http://localhost:8000/site/`
- 在线：https://lukaizj.github.io/prompt-gallery/
- 目录表：[data/index.md](data/index.md)
- 全量 JSON：[data/works.json](data/works.json)

## GitHub 仓库版说明

- 为控制体积，仓库只收录 `data/ items/ site/ scripts/` + 全部缩略图（约 600 MB）；全分辨率原图不入 git。
- **原图 Release**：https://github.com/lukaizj/prompt-gallery/releases/tag/originals-2026-12-24
  共 6 个 zip 分卷（约 9.1 GB），解压到仓库根目录即可（目录结构与仓库一致）：
  `unzip -o <zip> -d .`，校验 `shasum -a 256 -c SHA256SUMS.txt`。
- 本地可直接 `node scripts/verify.js` 做完整性校验，`node scripts/build-site.js` 重建画廊。

## 声明

个人整理合集，仅供学习与研究使用。
