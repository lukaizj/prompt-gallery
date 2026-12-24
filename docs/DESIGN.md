# Design

## Theme

暗色档案室（editorial archive）：暖黑底、象牙白文字、古铜金 accent；角落有两道极细的奇点圆环。单页产品界面，左侧分类索引（sticky）+ 主内容。

## Tokens

- bg oklch(0.145 0.006 75) / surface oklch(0.205 0.007 75) / line oklch(0.30 0.008 75)
- fg oklch(0.955 0.008 85) / fg-2 oklch(0.80 0.008 85) / fg-3 oklch(0.68 0.008 85)
- accent oklch(0.80 0.075 80) 古铜金；dark oklch(0.16 0.01 75) 用于金底文字
- 圆角：卡片 10px，控件 8–10px，tag/按钮 999px，dialog 14px

## Typography

- 显示：Iowan Old Style / Palatino / Songti SC serif；H1 clamp 2.9–5.6rem，字距 -0.02em；Gallery 斜体金色
- 正文：系统 sans；数据/元信息：ui-monospace
- 商品式标题（卡片）用 sans 13px；详情 h2 用 serif 24px

## Layout

- Desktop ≥861px：grid 264px 侧栏 + 主区（max 1760 居中）；工具栏 sticky；瀑布流 CSS columns column-width 250px（主区约 4 列）
- ≤860px：侧栏变顶部品牌 + 横向滚动分类 chip；grid 3 列
- ≤620px：grid 2 列；隐藏卡片小类与 peek；quick-copy 始终可见
- 详情 dialog：90/10 双栏（图台 + 400px 面板）；移动端上下堆叠（46vh + 余下滚动）

## Components

- 侧栏分类：dot + 名称 + mono 计数；选中 = 金色 dot + 淡金底 + 金边
- 搜索：42px 圆角框，kbd "/" 提示；qclear 圆形按钮；按 / 聚焦
- 随机翻牌：描边按钮 + 图标旋转反馈
- 作品卡：自然比例 media（aspect-ratio 来自宽高）；序号 No.badge；多图 +N 图 badge；hover 底部深色渐变 + 2 行 prompt peek + 右上 quick copy；下方 caption 标题 + 小类
- 标签筛选（仅性感写真）：场景/穿搭/风格/构图四组；计数按"其他维度已选"计算；可清空
- 详情：左侧图台 + prev/next + 底部胶片条（多图）+ 计数；右侧 serif 标题、2列 dl 元信息、mono PROMPT 标签 + 字数、pre prompt、金色复制按钮、描边打开图片按钮、键盘提示
- Toast：底部居中金色胶囊
- 空状态：∅ + 文案 + 清空筛选按钮

## Motion

- 卡片 hover：img scale 1.035 (650ms ease-out-quart)、渐变/peek/quick-copy 淡入 200–300ms
- dialog 进入 220ms fade+translate+scale；shimmer 1.8s 仅加载中
- prefers-reduced-motion: 全局关闭动画过渡
