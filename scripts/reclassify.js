#!/usr/bin/env node
/**
 * 统一重分类与数据质量清洗脚本（V4）：
 *   1. 对 data/opennana/part-*.json 全部 19,472 条执行 V4 精准分类：
 *      - 剔除上游自动抓取的噪声英文标签（如被乱打在幽灵图标/表情包/菜肴上的 vehicle/nature/cartoon）
 *      - 优先识别 Logo/App 图标/字效、表情包/贴纸、UI/截图、修图编辑、海报/展板、游戏
 *      - 严格区分「真实摄影/真人COS（人像写真）」vs「真二次元日漫（动漫二次元）」vs「3D卡通/皮克斯/粘土/微缩/绘本（插画艺术）」
 *      - 深度解析前 1,400 字提示词（含 JSON 结构化人像/产品字段），将 1,000+ 条误落入「其他/未归类」的作品归位
 *   2. 对 data/works.json（精选原库）仅做高置信度纠偏：
 *      - 清理「车辆机械/3D」和「车辆机械/车」里不含车辆/机械的 C4D 海报、微缩城、教程
 *      - 清理「人像写真/人物背景」里的纯海报/剪影拼贴/水墨插画
 *      - 清理「动漫二次元」里的纯真人摄影/泳装写真/科幻 UI 截图
 *      - 归类「其他/其他/未归类」中主题明确的 20+ 条作品
 *   3. 同步刷新 data/categories.json、data/summary.json、data/catalog.csv、data/index.md
 *
 * 用法：
 *   node scripts/reclassify.js --dry-run   # 仅预览变更统计与抽样，不落盘
 *   node scripts/reclassify.js             # 执行落盘（随后运行 node scripts/build-site.js && node scripts/verify.js）
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DRY_RUN = process.argv.includes('--dry-run');

const worksPath = path.join(ROOT, 'data', 'works.json');
const openDir = path.join(ROOT, 'data', 'opennana');
const openIdxPath = path.join(openDir, 'index.json');
const categoriesPath = path.join(ROOT, 'data', 'categories.json');
const summaryPath = path.join(ROOT, 'data', 'summary.json');
const catalogPath = path.join(ROOT, 'data', 'catalog.csv');
const indexMdPath = path.join(ROOT, 'data', 'index.md');

const curated = JSON.parse(fs.readFileSync(worksPath, 'utf8'));
const openIdx = JSON.parse(fs.readFileSync(openIdxPath, 'utf8'));
const existingCatsDoc = JSON.parse(fs.readFileSync(categoriesPath, 'utf8'));
const previousSummary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));

const openParts = openIdx.parts.map((p) => ({
  meta: p,
  rows: JSON.parse(fs.readFileSync(path.join(openDir, p.file), 'utf8')),
}));
const openWorks = openParts.flatMap((p) => p.rows);

// 过滤掉上游噪声英文标签（如随机挂在图标/美食/人像上的 vehicle/nature/landscape/cartoon/character）
const NOISY_TAGS = new Set([
  'vehicle', 'nature', 'landscape', 'character', 'creative', 'photography',
  'minimalist', 'retro', '8k', 'futuristic', 'neon', '3d', 'cartoon', 'toy',
  'portrait', 'fashion', 'illustration', 'architecture', 'interior', 'food',
  'product', 'branding', 'logo', 'poster', 'ui', 'sci-fi', 'fantasy', 'animal',
  'sculpture', 'clay', 'felt', 'paper-craft', 'pixel', 'typography', 'infographic',
  'gaming', 'emoji',
]);

function cleanChineseTags(tagsArr) {
  if (!Array.isArray(tagsArr)) return '';
  return tagsArr
    .filter((t) => t && !NOISY_TAGS.has(String(t).toLowerCase()))
    .join(' ');
}

// ---------- V4 分类正则库 ----------
const RE_LOGO_TITLE = /\blogo\b|标志|商标|徽标|品牌标识|app图标|应用图标|软件图标|\bicon\b|字效|字体设计|艺术字|书法体|手写体|印章设计|徽章设计|勋章|图腾标志|typography|lettering|calligraphy|monogram/i;
const RE_LOGO_PROMPT = /应用图标|app\s*icon|品牌标志|品牌\s*logo|logo\s*design|类似于应用图标或标志|扁平化设计.{0,24}(?:图标|标志|矢量艺术)|minimalist\s+(?:app\s+)?icon|flat\s+vector\s+(?:logo|icon)|brand\s+logo\s+design/i;

const RE_EMOJI = /表情包|微信表情|表情贴纸|表情符号|贴纸套图|贴纸集|贴纸设计|emoji|sticker\s*pack|meme\b|九宫格表情/i;
const RE_LIVE_UI = /直播画面|直播间|手机截图|朋友圈截图|聊天截图|通话界面|app界面|网页ui|网页界面|软件界面|系统界面|交互界面|操作界面|全息界面|仪表盘|数据流可视化|windows\s*界面|macos\s*界面|psd制作指南|dashboard|ui\s*design|interface\s*screenshot/i;

const RE_EDIT_TITLE = /修图|修复|手部修复|手指优化|换背景|换装|换发型|换脸|图生图|老照片|去水印|去路人|扩图|溶图|融图|场景融合|跨图|身份参考|真人实拍效果转换|转绘|高清修复|真实上色|改图|抠图|翻新|restore|retouch|inpaint|replace background|outfit swap|face swap|image-to-image|img2img|photo restoration/i;
const RE_EDIT_PROMPT = /^(?:请)?(?:请翻新这张附图|修复这张老照片|给这张老照片上色|去掉(?:图中|照片中的?)(?:水印|路人)|restore this old photo|remove (?:the )?(?:watermark|passersby))/i;

const RE_POSTER = /海报|封面|杂志封面|电影封面|排版|信息图|信息图表|手账|拼贴|剪贴簿|九宫格|9宫格|16宫格|四宫格|六宫格|三联|分镜图|分镜|名片|菜单|书封|书籍装帧|宣传单|宣传册|折页|主视觉|广告海报|招聘海报|节日海报|日历|票根|邮票|食谱|图解|流程图|PPT|卡片设计|贺卡|邀请函|画报|提案板|情绪板|灵感板|穿搭板|展板|展架|收藏卡|明信片|报纸排版|科普图|对比图|分屏对比|poster|magazine cover|infographic|collage|editorial layout|flyer|banner|movie poster|book cover|contact sheet|moodboard|lookbook|接触表/i;

const RE_GAME = /游戏|原神|芙宁娜|雷电将军|英雄联盟|王者荣耀|黑神话|明日方舟|崩坏|绝区零|最终幻想|赛博朋克2077|魔兽|GTA\d?|宝可梦|塞尔达|马里奥|街霸|拳皇|SNK|高达|机甲战士|rpg|mmorpg|手游|主机游戏|游戏界面|游戏角色|游戏原画|卡牌|塔罗牌|技能图标|道具图标|game ui|game art|gacha|genshin|league of legends|final fantasy|gundam|mecha/i;

// 真实摄影 / 真人实拍强信号（用于防止真人照/真人COS误入动漫二次元）
const RE_REAL_PHOTO = /真人|实拍|摄影棚|iphone|手机拍摄|手机竖屏|写实摄影|人像摄影|时尚摄影|商业摄影|商业人像|胶片摄影|写真集|抓拍|随手拍|对镜自拍|自拍|自然皮肤纹理|毛孔|真人cos|真人化|现实人物|超写实.{0,18}(?:摄影|照片|人像|肖像|电影感|随拍)|raw photo|photorealistic|candid photo|shot on iphone|real life photo|dslr|85mm|35mm lens|真实皮肤|写实人像/i;

// 纯正动漫二次元（剔除 萌妹 / 泛卡通 / 皮克斯 / 迪士尼 / 3D粘土 / 无前缀三视图）
const RE_ANIME_STRICT = /动漫|二次元|日漫|国漫|美漫|番剧|日本动画|动画截图|手绘动画|\bOVA\b|赛璐璐|赛璐珞|立绘|角色设定|角色板|角色卡|动漫角色|二次元角色|少女漫画|热血漫|吉卜力|新海诚|日系手绘插画|日系动漫|厚涂动漫|动漫插画|动漫风|像素风|像素艺术|anime|manga|cel shading|waifu|otaku|vtuber|ghibli|pixel art/i;
const RE_ANIME_SHEET = /(?:角色|人物|少女|女[生主]|男[生主]|英雄|机甲|动漫|二次元).{0,10}三视图|三视图.{0,8}(?:角色|人设|设定|参考板)|character sheet|turnaround sheet/i;

// 3D 卡通 / 皮克斯 / 黏土 / 毛毡 / 盲盒 / 微缩 / 绘本插画 → 插画艺术
const RE_3D_TOY_STYLE = /皮克斯|pixar|迪士尼|disney|3d卡通|3D大头|粘土|黏土|泥塑|毛毡|羊毛毡|定格动画|盲盒|微缩|等距|乐高|lego|拼豆|潮玩|人偶|BJD|公仔|手办|q版|chibi|miniature|diorama|isometric|claymation|clay|felt|blind box/i;
const RE_ILLUST = /插画|绘本|水彩|油画|水粉|版画|木刻|剪纸|纸艺|折纸|涂鸦|水墨|国画|工笔|素描|速写|彩铅|粉彩|厚涂|漫画|条漫|四格|绘卷|波普|构成主义|浮世绘|抽象艺术|超现实|雕塑|陶瓷雕塑|木雕|石雕|奇幻艺术|概念艺术|线稿|混合媒介|新稚拙|童趣|illustration|watercolor|oil painting|paper-craft|papercraft|doodle|sketch|comic|gouache|ukiyo-e|surreal|sculpture|concept art|mixed media/i;

// 人物主体（大幅补齐中文文学/摄影常用人物词）
const RE_HUMAN_SUBJ = /人像|肖像|写真|人物|现实人物|少女|女生|女性|女子|女士|美女|美人|小姐|双姝|神女|仙女|仙子|佳丽|佳人|女孩|男孩|男性|男子|男士|男人|女人|情侣|双人|闺蜜|合照|合影|群像|模特|男模|女模|名模|御姐|甜妹|辣妹|萌妹|拽姐|女神|女星|女演员|男演员|新娘|伴娘|孕妇|儿童|小孩|幼童|婴儿|老人|女郎|女球迷|明星|偶像|网红|\bOL\b|白领|职员|程序员|创业者|学生|学姐|学妹|高校生|公主|王女|女王|名媛|贵妇|绅士|帅哥|型男|潮男|舞者|歌手|博主|女仆|魔女|女巫|女武神|女剑修|女战士|女刺客|女骑士|女摄影师|蜘蛛女|蝙蝠女|猫娘|精灵女|武士|剑客|侠女|时尚大片|时装大片|时尚摄影|高定|穿搭|街拍|侧颜|回眸|红唇|长发|金发|红发|黑发|双马尾|裙摆|连衣裙|长裙|真丝裙|晚礼服|礼服|西装|汉服|旗袍|和服|JK|洛丽塔|水手服|居家服|体操服|制服|coser|cosplay|肖像照|人物摄影|全身像|半身像|背影|俯卧姿势|腹肌|妆容|男友视角|女友视角|portrait|woman|girl|female|man|boy|couple|model|selfie|fashion editorial|fashion photo/i;

const RE_HUMAN_PROMPT = /一名(?:年轻|成年|东亚|亚洲|欧美|日本|韩国|中国|二十多岁|优雅|美丽)?(?:女性|女生|少女|女孩|女子|男性|男子|男孩)|一位(?:年轻|成年|东亚|亚洲|欧美|日本|韩国|中国)?(?:女性|女生|少女|女孩|女子|男性|男子|男孩)|young (?:asian |east asian |japanese |korean |beautiful )?(?:woman|girl|man)|portrait of (?:a |an )|主体[：:].{0,30}(?:女|男|少女|人物|模特)|人物[：:]|"subject"\s*:\s*\{[^}]{0,350}(?:woman|girl|female|man|male|hair|face|skin|makeup|outfit|女性|少女|美女|长发|皮肤|妆容|穿搭)|"appearance"\s*:\s*\{[^}]{0,250}(?:hair|eyes|skin|face|长发|眼|皮肤)/i;

const RE_SEXY = /性感|比基尼|泳装|泳衣|内衣|蕾丝内衣|黑丝|白丝|丝袜|网袜|吊带袜|纯欲|酥胸|丰满|事业线|露背|深V|低胸|透视装|浴袍|床照|情趣|尤物|妩媚|撩衣|高衩|乳胶紧身衣|紧身衣|湿身|bikini|lingerie|sensual|boudoir|cleavage|fishnet|stockings|sexy|underwear/i;

const RE_SNAPSHOT = /随手拍|随拍|抓拍|日常拍|生活照|对镜自拍|镜子自拍|对镜|自拍|ccd|胶片抓拍|手机拍摄|iphone|实拍感|快照|快照风|candid|mirror selfie|snapshot|point and shoot/i;

const RE_VEHICLE_STRICT = /汽车|跑车|超跑|赛车|越野车|老爷车|摩托|机车|自行车|电动车|卡车|巴士|火车|高铁|电车|飞机|直升机|战机|飞船|太空船|火箭|游艇|帆船|军舰|潜艇|坦克|机甲|引擎|发动机|汽车拆解|保时捷|法拉利|兰博基尼|宝马|奔驰(?:跑车|轿车|SUV|车)|奥迪|特斯拉|杜卡迪|F1赛车|\bcar\b|supercar|sports car|motorcycle|aircraft|helicopter|spaceship|locomotive|yacht|porsche|ferrari|lamborghini/i;

const RE_PRODUCT = /产品|商品|电商|静物|广告摄影|产品摄影|商拍|包装|瓶身|香水|香氛|口红|化妆品|护肤品|精华液|精华|面霜|乳液|防晒|眼影|漱口水|喷雾|手表|腕表|珠宝|戒指|项链|耳环|球鞋|运动鞋|耳机|手机壳|音箱|相机机身|家电|咖啡机|键盘|鼠标|行李箱|灯具|台灯|茶具|瓷器|餐具|家具产品|人台|咖啡杯|饮品|饮料|奶茶|啤酒|红酒|香槟|鸡尾酒|威士忌|可乐|汽水|软饮|美食|菜品|料理|甜品|甜点|蛋糕|面包|冰淇淋|烤肉|圣代|水果|煎饼|蛋饼|拉面|汉堡|披萨|寿司|火锅|烧烤|牛排|炸鸡|巧克力|美食摄影|微距美食|护身符|御守|冰箱贴|文创|礼盒|product photography|commercial photography|still life|packaging|perfume|cosmetics|skincare|watch|jewelry|sneaker|food photography|dessert|beverage|figurine|"product"\s*:\s*\{/i;

const RE_ARCH = /建筑|建筑摄影|室内设计|家装|装修|翻新|客厅|卧室|厨房|书房|浴室|办公室|会议室|工作室|酒店大堂|展厅|展位|博物馆|美术馆|图书馆|教堂|寺庙|宫殿|神宫|神殿|古殿|廊桥|亭台楼阁|古建筑|现代建筑|摩天大楼|别墅|城堡|咖啡厅室内|餐厅室内|书店空间|空间设计|样板间|废弃旧屋|地标|architecture|interior design|architectural|living room|bedroom interior|office design|lobby|cathedral|museum|pavilion|building facade/i;
const RE_ARCH_STRICT = /建筑|建筑摄影|室内设计|空间设计|地标|神宫|宫殿|教堂|博物馆|办公室|书房|展厅|展位|architecture|interior design/i;

const RE_LANDSCAPE = /风景|风光|自然风光|山水|山脉|雪山|森林|草原|沙漠|荒漠|海洋|海浪|浪花|海滩|湖泊|瀑布|峡谷|火山|岛屿|日出|日落|晚霞|星空|银河|极光|云海|樱花林|花海|梯田|田园|航拍|俯瞰城市|城市天际线|雨夜街道|雪景|秋景|春景|烟火表演|烟花|天空之城|landscape|scenery|mountain|forest|ocean|sunset|sunrise|starry sky|aurora|waterfall|aerial view|cityscape/i;
const RE_LANDSCAPE_STRICT = /风景|风光|景观|山水|天际线|航拍|烟火表演|烟花|天空之城|landscape|scenery|cityscape/i;

const RE_ANIMAL = /小猫|猫咪|黑猫|橘猫|布偶猫|玳瑁猫|小狗|柯基|柴犬|金毛|哈士奇|宠物|动物|熊猫|狐狸|兔子|小鸟|玄凤|鹦鹉|鲸鱼|狮子|老虎|骏马|恐龙|海龟|猎豹|猫头鹰|\bcat\b|kitten|\bdog\b|puppy|panda|fox|rabbit|bird|whale|wildlife|animal/i;

function classifyWorkV4(title, tagsArr, prompt) {
  const t = String(title || '').trim();
  const tags = cleanChineseTags(tagsArr);
  const pFull = String(prompt || '');
  const pHead = pFull.slice(0, 1400);
  const pShort = pFull.slice(0, 400);
  const titleTail = t.slice(-8);

  const titleHasHuman = RE_HUMAN_SUBJ.test(t) || RE_SEXY.test(t);
  const tagsHasHuman = RE_HUMAN_SUBJ.test(tags) || RE_SEXY.test(tags);
  const promptHasHuman = RE_HUMAN_PROMPT.test(pHead);
  const hasHuman = titleHasHuman || tagsHasHuman;
  const titleIsArt = /动漫|二次元|插画|漫画|绘本|水彩|油画|手绘|涂鸦|像素|赛璐璐|赛璐珞|anime|manga|illustration/i.test(t) && !/真人|实拍|摄影|cos|写真|iphone|抓拍|自拍/i.test(t);
  const isRealPhoto = RE_REAL_PHOTO.test(t) || (!titleIsArt && RE_REAL_PHOTO.test(pHead) && !/动漫风格|二次元插画|赛璐璐|赛璐珞|anime style|manga style|3d render|pixar/i.test(t + ' ' + pShort));

  // Gate 1: 表情包 / 贴纸 / Emoji（优先级高于动漫/卡通，拦截 #26959 毛绒表情符号等）
  if (RE_EMOJI.test(t) || (RE_EMOJI.test(tags) && !RE_POSTER.test(t) && !titleHasHuman)) {
    return ['其他', '表情包'];
  }

  // Gate 2: UI / 截图 / 直播画面（拦截 #3034 宇航员通话界面科幻截图、#7303 PSD指南等）
  if (RE_LIVE_UI.test(t)) {
    return ['其他', '直播画面'];
  }

  // Gate 3: Logo / App 图标 / 品牌标识 / 字效（拦截 #26792 Kiro卡通幽灵！）
  const isLogoOrIcon =
    (RE_LOGO_TITLE.test(t) && !titleHasHuman && !RE_POSTER.test(t)) ||
    (RE_LOGO_PROMPT.test(pHead) && !titleHasHuman && !RE_POSTER.test(t));
  if (isLogoOrIcon) {
    return ['其他', /字体|字效|书法|手写|typography|lettering|calligraphy/i.test(t + ' ' + pShort) ? '手写体' : 'logo'];
  }

  // Gate 4: 修图编辑（明确修图/换装/换背景/修复/翻新/转绘任务）
  if (
    (RE_EDIT_TITLE.test(t) || RE_EDIT_TITLE.test(tags) || RE_EDIT_PROMPT.test(pShort)) &&
    !RE_POSTER.test(t) &&
    !/微观工匠|古董怀表/i.test(t)
  ) {
    let sub = '图生图与换装';
    if (/修复|老照片|高清|去水印|去路人|手部|手指|上色|retouch|restore/i.test(t + ' ' + tags)) sub = '人像修图';
    else if (/换背景|场景融合|融图|跨图|翻新|replace background/i.test(t + ' ' + tags + ' ' + pShort)) sub = '场景替换';
    else if (/转绘|风格转换|变成|化身|效果转换|turn this|transform/i.test(t + ' ' + tags)) sub = '风格转绘';
    return ['修图编辑', sub];
  }

  // Gate 5: 海报设计（标题明确是海报/封面/信息图/展板/提案板/邀请函/九宫格/拼贴/对比图）
  if (RE_POSTER.test(t)) {
    let sub = '创意海报';
    if (/九宫格|9宫格|16宫格|四宫格|六宫格|拼贴|手账|剪贴簿|接触表|分镜|对比图|分屏对比|collage|contact sheet/i.test(t)) sub = '9宫格';
    else if (/电影|movie/i.test(t)) sub = '电影封面';
    else if (/杂志|画报|magazine|lookbook/i.test(t)) sub = '艺术女性海报';
    else if (/信息图|图解|流程图|PPT|卡片|收藏卡|食谱|菜单|邮票|贺卡|提案板|情绪板|灵感板|穿搭板|展板|邀请函|明信片|科普|infographic|moodboard/i.test(t)) sub = '信息图与卡片';
    else if (/城市|旅行|旅游|city|travel/i.test(t)) sub = '城市海报';
    else if (/饮料|咖啡|奶茶|甜品|甜点|果汁|美食|茶|菜肴/i.test(t)) sub = '饮料甜品海报';
    else if (/体育|足球|篮球|运动|马拉松|世界杯/i.test(t)) sub = '体育海报';
    else if (/东方|新中式|水墨|国风|节气|古风|红楼梦|悟空/i.test(t)) sub = '东方文字海报';
    else if (/商业|广告|品牌|新品|宣传|电商|联名/i.test(t)) sub = '商业海报';
    else if (hasHuman) sub = '文字+人物海报';
    return ['海报设计', sub];
  }

  // Gate 6: 游戏
  if (RE_GAME.test(t)) {
    let sub = '游戏';
    if (/原神|芙宁娜|雷电将军|genshin/i.test(t + ' ' + pHead)) sub = '原神';
    else if (/英雄联盟|league of legends/i.test(t + ' ' + pHead)) sub = '英雄联盟';
    else if (/高达|gundam|机甲/i.test(t + ' ' + pHead)) sub = '高达';
    else if (/卡牌|塔罗|card/i.test(t + ' ' + pHead)) sub = '卡牌栅格';
    return ['游戏', sub];
  }

  // Gate 7: 真人 COS / 二次元真人化 / 真人动漫融合 → 直接归入「人像写真 / 真人日漫」（绝不混进动漫二次元或未归类）
  if (/真人cos|真人化|动漫角色真人|真人.{0,6}动漫|动漫.{0,6}真人|现实人物.{0,8}(?:动漫|Q版)|二次元.{0,8}(?:真人|商业人像|人像摄影)|真人.{0,8}二次元/i.test(t + ' ' + pShort) && !/分屏|对比/i.test(t)) {
    return ['人像写真', '真人日漫'];
  }

  // Gate 8: 3D卡通 / 皮克斯 / 迪士尼 / 粘土 / 毛毡 / 盲盒 / 微缩 → 归入「插画艺术 / 3D微缩与盲盒」（避免混进动漫二次元）
  if (RE_3D_TOY_STYLE.test(t) && !/赛璐璐|赛璐珞|日漫|二次元|anime|manga/i.test(t) && !isRealPhoto) {
    if (/手办|盲盒摆件|文创|冰箱贴/i.test(t) && !titleHasHuman) return ['产品电商', '手办与周边'];
    return ['插画艺术', '3D微缩与盲盒'];
  }

  // 主体优先 + 加权打分
  const score = {
    '人像写真': 0, '性感写真': 0, '随手拍': 0, '动漫二次元': 0,
    '插画艺术': 0, '海报设计': 0, '产品电商': 0, '车辆机械': 0,
    '游戏': 0, '建筑空间': 0, '自然风景': 0, '其他': 0,
  };
  const add = (cat, condTitle, condTail, condTags, condPrompt) => {
    if (condTail) score[cat] += 6;
    if (condTitle) score[cat] += 4;
    if (condTags) score[cat] += 2.2;
    if (condPrompt) score[cat] += 1.2;
  };

  const animeTitle = RE_ANIME_STRICT.test(t) || RE_ANIME_SHEET.test(t);
  const animeTail = RE_ANIME_STRICT.test(titleTail) || RE_ANIME_SHEET.test(t);
  const animeTags = RE_ANIME_STRICT.test(tags);
  const animePrompt = RE_ANIME_STRICT.test(pHead) || RE_ANIME_SHEET.test(pHead);

  add('人像写真', RE_HUMAN_SUBJ.test(t), RE_HUMAN_SUBJ.test(titleTail), RE_HUMAN_SUBJ.test(tags), promptHasHuman || RE_HUMAN_SUBJ.test(pHead));
  add('性感写真', RE_SEXY.test(t), RE_SEXY.test(titleTail), RE_SEXY.test(tags), RE_SEXY.test(pHead));
  add('随手拍', RE_SNAPSHOT.test(t), RE_SNAPSHOT.test(titleTail), RE_SNAPSHOT.test(tags), RE_SNAPSHOT.test(pShort));
  add('动漫二次元', animeTitle && !isRealPhoto, animeTail && !isRealPhoto, animeTags && !isRealPhoto, animePrompt && !isRealPhoto);
  add('插画艺术', RE_ILLUST.test(t) || RE_3D_TOY_STYLE.test(t), RE_ILLUST.test(titleTail), RE_ILLUST.test(tags) || RE_3D_TOY_STYLE.test(tags), RE_ILLUST.test(pShort) || RE_3D_TOY_STYLE.test(pShort));
  add('海报设计', RE_POSTER.test(t), RE_POSTER.test(titleTail), RE_POSTER.test(tags), RE_POSTER.test(pShort));
  add('产品电商', RE_PRODUCT.test(t), RE_PRODUCT.test(titleTail), RE_PRODUCT.test(tags), RE_PRODUCT.test(pHead));
  add('车辆机械', RE_VEHICLE_STRICT.test(t), RE_VEHICLE_STRICT.test(titleTail), RE_VEHICLE_STRICT.test(tags), RE_VEHICLE_STRICT.test(pHead));
  add('游戏', RE_GAME.test(t), RE_GAME.test(titleTail), RE_GAME.test(tags), RE_GAME.test(pShort));
  add('建筑空间', RE_ARCH.test(t), !titleHasHuman && RE_ARCH.test(titleTail), RE_ARCH.test(tags), RE_ARCH.test(pShort));
  add('自然风景', RE_LANDSCAPE.test(t), !titleHasHuman && RE_LANDSCAPE.test(titleTail), RE_LANDSCAPE.test(tags), RE_LANDSCAPE.test(pShort));
  add('其他', RE_ANIMAL.test(t), !titleHasHuman && RE_ANIMAL.test(titleTail), RE_ANIMAL.test(tags), RE_ANIMAL.test(pShort));

  // 人物主体保护：防止背景/道具词把人像抢走到风景/建筑/车辆/产品/动物
  if (titleHasHuman) {
    if (!RE_PRODUCT.test(titleTail)) score['产品电商'] *= 0.2;
    if (!RE_LANDSCAPE_STRICT.test(titleTail)) score['自然风景'] *= 0.15;
    if (!RE_ARCH_STRICT.test(titleTail)) score['建筑空间'] *= 0.15;
    if (!RE_VEHICLE_STRICT.test(titleTail)) score['车辆机械'] *= 0.25;
    if (!RE_ANIMAL.test(titleTail)) score['其他'] *= 0.2;
  } else if (
    promptHasHuman &&
    score['产品电商'] < 4 &&
    score['建筑空间'] < 4 &&
    score['自然风景'] < 4 &&
    score['车辆机械'] < 4 &&
    score['插画艺术'] < 4 &&
    score['动漫二次元'] < 4
  ) {
    score['人像写真'] += 3.0;
  }

  // 真人实拍强压动漫分（避免 iPhone 萌妹抓拍等落入动漫二次元；但不压制随手拍与性感写真）
  if (isRealPhoto) {
    score['动漫二次元'] *= 0.15;
    if ((hasHuman || promptHasHuman) && !RE_SNAPSHOT.test(t) && !RE_SEXY.test(t)) {
      score['人像写真'] += 2.5;
    }
  }
  if (score['性感写真'] >= 4 && !animeTitle) score['性感写真'] += 6;
  if (RE_SNAPSHOT.test(t) && score['性感写真'] < 4 && !animeTitle) score['随手拍'] += 6.5;
  if (animeTitle && !isRealPhoto) score['动漫二次元'] += 5.5;
  if ((RE_ILLUST.test(t) || RE_3D_TOY_STYLE.test(t)) && !isRealPhoto && !animeTitle) score['插画艺术'] += 3.8;

  let bestCat = '其他';
  let bestScore = 0;
  for (const [cat, sc] of Object.entries(score)) {
    if (sc > bestScore) { bestScore = sc; bestCat = cat; }
  }
  if (bestScore < 1.2) return ['其他', '其他/未归类'];

  const allText = t + ' ' + tags + ' ' + pShort;
  if (bestCat === '人像写真') {
    if (/古风|汉服|旗袍|新中式|仙侠|唐风|国风|仕女/i.test(allText)) return ['人像写真', '古风女生'];
    if (/情侣|双人|婚纱|婚礼|couple/i.test(allText)) return ['人像写真', '情侣合照'];
    if (/多人|合照|合影|闺蜜|聚会|全家|群像|三女星|三人/i.test(allText)) return ['人像写真', '多人合照'];
    if (/证件照|简历照|工牌/i.test(allText)) return ['人像写真', '证件照'];
    if (/男性|男士|男人|男孩|帅哥|男模|绅士|型男|潮男|\bman\b|\bboy\b/i.test(t + ' ' + tags) && !/女|少女|女士|girl|woman/i.test(t)) return ['人像写真', '男性'];
    if (/杂志|大片|高定|奢华|editorial|vogue|fashion/i.test(allText)) return ['人像写真', '高端女性杂志'];
    if (/cos|cosplay|二次元|真人日漫|动漫角色/i.test(allText)) return ['人像写真', '真人日漫'];
    if (/时尚|穿搭|街拍|造型/i.test(allText)) return ['人像写真', '时尚人像'];
    return ['人像写真', '纯人物摄影'];
  }
  if (bestCat === '性感写真') {
    if (/二次元|动漫|anime/i.test(allText)) return ['性感写真', '二次元大凶美女'];
    if (/古风|汉服|旗袍/i.test(allText)) return ['性感写真', '古风大凶美女'];
    if (/丰满|酥胸|深V|低胸|比基尼|bikini/i.test(allText)) return ['性感写真', '大凶美女'];
    return ['性感写真', '不漏诱惑'];
  }
  if (bestCat === '随手拍') return ['随手拍', '随手拍'];
  if (bestCat === '动漫二次元') {
    if (/三视图|设定|角色板|角色卡|character sheet/i.test(allText)) return ['动漫二次元', '角色板or三视图'];
    if (/q版|可爱|萌|chibi|cute/i.test(allText)) return ['动漫二次元', '可爱动漫'];
    if (/复古|90年代|80年代|赛璐璐|赛璐珞|ova|retro/i.test(allText)) return ['动漫二次元', '复古动漫'];
    return ['动漫二次元', '动漫插画'];
  }
  if (bestCat === '插画艺术') {
    if (RE_3D_TOY_STYLE.test(allText) || /3d|立体|c4d/i.test(allText)) return ['插画艺术', '3D微缩与盲盒'];
    if (/水彩|油画|水粉|厚涂|watercolor|oil|gouache/i.test(allText)) return ['插画艺术', '油画or水彩'];
    if (/剪纸|折纸|纸艺|paper/i.test(allText)) return ['插画艺术', '手工剪纸'];
    if (/涂鸦|doodle|graffiti/i.test(allText)) return ['插画艺术', '涂鸦画'];
    if (/水墨|国画|工笔|中国古代|古风/i.test(allText)) return ['插画艺术', '中国古代'];
    if (/漫画|四格|comic/i.test(allText)) return ['插画艺术', '漫画'];
    if (/超现实|梦核|抽象|surreal/i.test(allText)) return ['插画艺术', '超现实艺术'];
    if (/手绘|标注|素描|线稿|sketch/i.test(allText)) return ['插画艺术', '手绘标注'];
    return ['插画艺术', '治愈风格'];
  }
  if (bestCat === '海报设计') return ['海报设计', '创意海报'];
  if (bestCat === '产品电商') {
    if (/美食|咖啡|奶茶|饮品|甜品|甜点|蛋糕|料理|菜|面包|酒|茶|烤肉|圣代|可乐|煎饼|蛋饼|拉面|汉堡|披萨|寿司|火锅|烧烤|牛排|巧克力|food|coffee|drink|dessert/i.test(allText)) return ['产品电商', '美食产品海报'];
    if (/香水|香氛|口红|护肤|精华|面霜|美妆|珠宝|首饰|包|perfume|cosmetic|jewelry/i.test(allText)) return ['产品电商', '女性产品海报'];
    if (/手机|耳机|音箱|手表|相机|数码|科技|3c|键盘|鼠标|咖啡机|watch|headphone/i.test(allText)) return ['产品电商', '电子产品海报'];
    if (/手办|盲盒|公仔|玩偶|模型|摆件|护身符|御守|木雕|figurine|toy/i.test(allText)) return ['产品电商', '手办与周边'];
    return ['产品电商', '商品与静物'];
  }
  if (bestCat === '车辆机械') {
    if (/拆解|剖面|爆炸图|exploded/i.test(allText)) return ['车辆机械', '汽车拆解'];
    if (/3d|渲染|机甲|飞船|引擎/i.test(allText)) return ['车辆机械', '3D'];
    return ['车辆机械', '车'];
  }
  if (bestCat === '游戏') return ['游戏', '游戏'];
  if (bestCat === '建筑空间') return ['建筑空间', '建筑or空间'];
  if (bestCat === '自然风景') {
    if (/城市|街道|夜景|霓虹|天际线|桥|地铁|city|street|urban/i.test(allText)) return ['自然风景', '城市夜景'];
    if (/奇幻|仙境|科幻|外星|赛博|天空之城|fantasy|sci-fi/i.test(allText)) return ['自然风景', '奇幻景观'];
    return ['自然风景', '自然风光'];
  }
  if (RE_ANIMAL.test(allText)) return ['其他', '动物'];
  return ['其他', '其他/未归类'];
}

// 1) 重分类全部 opennana（19,472 条）
const beforeCat = new Map();
const afterCat = new Map();
const moves = new Map();
const movedSamples = new Map();

function bump(map, k) { map.set(k, (map.get(k) || 0) + 1); }

let openChanged = 0;
for (const w of openWorks) {
  bump(beforeCat, w.category);
  const [newCat, newSub] = classifyWorkV4(w.title, w.tags || [], w.prompt || '');
  bump(afterCat, newCat);
  if (newCat !== w.category || newSub !== w.subcategory) {
    if (newCat !== w.category) {
      openChanged += 1;
      const key = `${w.category} -> ${newCat}`;
      bump(moves, key);
      if (!movedSamples.has(key)) movedSamples.set(key, []);
      if (movedSamples.get(key).length < 6) movedSamples.get(key).push(`#${w.seq}(${newSub}) ${w.title}`);
    }
    w.category = newCat;
    w.subcategory = newSub;
  }
}

// 2) 对精选原库 data/works.json 做高置信度外科手术纠偏（不动绝大多数人工标注）
let curatedChanged = 0;
const curatedMoves = [];
for (const w of curated) {
  bump(beforeCat, w.category);
  const t = String(w.title || '');
  const p = String(w.prompt || '').slice(0, 500);
  let target = null;

  // 2a. 车辆机械里不含任何车辆/机械的 C4D 海报、微缩、PSD 指南、纯人像
  if (w.category === '车辆机械' && !RE_VEHICLE_STRICT.test(t + ' ' + p) && !/机械|坦克|船|舰|bike|train|plane|ship|mech|engine|bmw|audi|benz|ford|toyota|honda|ducati|f1/i.test(t + ' ' + p)) {
    const [nc, ns] = classifyWorkV4(t, [], w.prompt || '');
    if (nc !== '车辆机械') target = [nc, ns];
  }
  // 2b. 人像写真/人物背景 里明确是海报/插画/拼贴的作品
  else if (w.category === '人像写真' && w.subcategory === '人物背景') {
    const [nc, ns] = classifyWorkV4(t, [], w.prompt || '');
    if (nc === '海报设计' || nc === '插画艺术' || nc === '动漫二次元') target = [nc, ns];
  }
  // 2c. 动漫二次元里明确是真人摄影/泳装写真/UI 截图且无任何动漫词的作品
  else if (
    w.category === '动漫二次元' &&
    !RE_ANIME_STRICT.test(t + ' ' + p) &&
    (/写真集|肖像摄影|真人摄影|通话界面|科幻截图|实拍照片/i.test(t) || (RE_LIVE_UI.test(t)))
  ) {
    const [nc, ns] = classifyWorkV4(t, [], w.prompt || '');
    if (nc !== '动漫二次元') target = [nc, ns];
  }
  // 2d. 其他/其他/未归类 中主题明确的作品
  else if (w.category === '其他' && w.subcategory === '其他/未归类') {
    const [nc, ns] = classifyWorkV4(t, [], w.prompt || '');
    if (!(nc === '其他' && ns === '其他/未归类')) target = [nc, ns];
  }

  if (target) {
    curatedMoves.push(`#${w.seq} ${w.category}/${w.subcategory} -> ${target[0]}/${target[1]} | ${t}`);
    w.category = target[0];
    w.subcategory = target[1];
    curatedChanged += 1;
  }
  bump(afterCat, w.category);
}

console.log(`=== RECLASSIFY V4 SUMMARY (dryRun=${DRY_RUN}) ===`);
console.log(`OpenNana major-cat moved: ${openChanged} / ${openWorks.length}`);
console.log(`Curated surgical fixes:   ${curatedChanged} / ${curated.length}`);
console.log('\nCategory counts (before -> after):');
const CAT_ORDER = [
  '人像写真', '海报设计', '动漫二次元', '随手拍', '插画艺术',
  '性感写真', '产品电商', '自然风景', '建筑空间', '车辆机械',
  '修图编辑', '游戏', '画风图鉴', '其他',
];
for (const c of CAT_ORDER) {
  const b = beforeCat.get(c) || 0;
  const a = afterCat.get(c) || 0;
  const diff = a - b;
  console.log(`  ${c.padEnd(6, '　')} ${String(b).padStart(5)} -> ${String(a).padStart(5)} (${diff >= 0 ? '+' : ''}${diff})`);
}

console.log('\nTop OpenNana cross-category moves:');
for (const [k, cnt] of [...moves.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22)) {
  console.log(`  ${k} (${cnt}): ${(movedSamples.get(k) || []).slice(0, 4).join(' | ')}`);
}

console.log('\nCurated surgical fixes sample (first 25):');
for (const line of curatedMoves.slice(0, 25)) console.log('  ' + line);

// Verify #26792 specifically
const w26792 = openWorks.find((w) => w.seq === 26792);
console.log('\nCheck #26792:', w26792.category, '/', w26792.subcategory, '|', w26792.title);

if (DRY_RUN) process.exit(0);

// 3) 落盘写回 data/works.json、items/<id>.json（保持与 works.json 一致）& data/opennana/part-*.json
fs.writeFileSync(worksPath, JSON.stringify(curated, null, 2) + '\n');
let itemsSynced = 0;
for (const w of curated) {
  const jf = path.join(ROOT, 'items', w.id + '.json');
  if (!fs.existsSync(jf)) continue;
  const it = JSON.parse(fs.readFileSync(jf, 'utf8'));
  if (it.category !== w.category || it.subcategory !== w.subcategory) {
    it.category = w.category;
    it.subcategory = w.subcategory;
    fs.writeFileSync(jf, JSON.stringify(it, null, 2) + '\n');
    itemsSynced += 1;
  }
}
for (const part of openParts) {
  fs.writeFileSync(path.join(openDir, part.meta.file), JSON.stringify(part.rows) + '\n');
}
console.log('Synced curated items/*.json:', itemsSynced);

// 4) 重建 data/categories.json
const allWorks = curated.concat(openWorks);
const origDescMap = new Map();
for (const c of existingCatsDoc.categories) origDescMap.set(c.name, c.description || '');
const catAcc = new Map();
for (const name of CAT_ORDER) {
  catAcc.set(name, { name, count: 0, curatedCount: 0, subMap: new Map(), description: origDescMap.get(name) || '' });
}
for (const w of allWorks) {
  let c = catAcc.get(w.category);
  if (!c) {
    c = { name: w.category, count: 0, curatedCount: 0, subMap: new Map(), description: '' };
    catAcc.set(w.category, c);
  }
  c.count += 1;
  if (w.source !== 'opennana') c.curatedCount += 1;
  c.subMap.set(w.subcategory, (c.subMap.get(w.subcategory) || 0) + 1);
}
const unifiedCategories = [];
for (const c of catAcc.values()) {
  if (!c.count) continue;
  const subs = Array.from(c.subMap, ([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh'));
  const entry = { name: c.name, count: c.count, curatedCount: c.curatedCount, subcategories: subs };
  if (c.description) entry.description = c.description;
  unifiedCategories.push(entry);
}
fs.writeFileSync(categoriesPath, JSON.stringify({
  total: allWorks.length,
  curatedTotal: curated.length,
  opennanaTotal: openWorks.length,
  categories: unifiedCategories,
}, null, 2) + '\n');

// 5) 重建 data/summary.json、data/catalog.csv、data/index.md
const categoryCounts = {};
let withPrompt = 0;
let promptChars = 0;
for (const w of allWorks) {
  categoryCounts[w.category] = (categoryCounts[w.category] || 0) + 1;
  if (w.prompt && w.prompt.trim()) {
    withPrompt += 1;
    promptChars += w.prompt.length;
  }
}
const nextSummary = {
  ...previousSummary,
  total: allWorks.length,
  curatedTotal: curated.length,
  opennanaTotal: openWorks.length,
  withPrompt,
  promptChars,
  categories: categoryCounts,
  subcategories: unifiedCategories.reduce((sum, c) => sum + c.subcategories.length, 0),
};
fs.writeFileSync(summaryPath, JSON.stringify(nextSummary, null, 2) + '\n');

function csv(v) {
  const s = v === undefined || v === null ? '' : String(v);
  return '"' + s.replace(/"/g, '""') + '"';
}
const catalogLines = ['id,seq,title,category,subcategory,width,height,image,thumb,prompt_chars,model,date,likes,source'];
for (const w of allWorks) {
  catalogLines.push([
    csv(w.id), csv(w.seq), csv(w.title), csv(w.category), csv(w.subcategory),
    csv(w.width || ''), csv(w.height || ''), csv(w.image), csv(w.thumb),
    csv(String(w.prompt || '').length), csv(w.model || ''), csv(w.date || ''),
    csv(w.likes === undefined ? '' : w.likes), csv(w.source || 'curated'),
  ].join(','));
}
fs.writeFileSync(catalogPath, catalogLines.join('\n') + '\n');

const indexLines = [
  '# 作品目录（共 ' + allWorks.length + ' 条）',
  '',
  '| # | id | 标题 | 分类 | 小类 |',
  '|---|---|---|---|---|',
];
for (const w of allWorks) {
  const title = String(w.title || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  indexLines.push('| ' + w.seq + ' | ' + w.id + ' | ' + title + ' | ' + w.category + ' | ' + w.subcategory + ' |');
}
fs.writeFileSync(indexMdPath, indexLines.join('\n') + '\n');

console.log('\nWrote updated data/works.json, data/opennana/part-*.json, categories.json, summary.json, catalog.csv, index.md');
