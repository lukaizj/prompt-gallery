#!/usr/bin/env node
/**
 * 统一重分类与数据质量清洗脚本（V5 · 主体优先 + 高精度专类门禁）：
 *   核心原则：
 *     1. 词根防误伤：预先剥离复合误伤词（虚幻引擎/机车靴/火箭筒/打赏大火箭/森林绿/吉利银河/建筑感/巧克力唇等）
 *     2. 主体优先于场景与道具：人在车旁/游艇上/飞机里/卧室浴室/海滩雪山 → 归入「人像写真 / 随手拍 / 性感写真」，绝不污染车辆、建筑、风景
 *     3. 专类高精度门禁：
 *        - 「车辆机械」「建筑空间」「自然风景」「游戏」「修图编辑」必须由标题明确体现主体，拒绝正文偶发词串台
 *        - 卧室/浴室/厨房/客厅/书房/工作室/办公室不再单独触发「建筑空间」（必须是建筑/室内设计/地标/蓝图/方案图）
 *        - 「老照片」仅在包含修复/还原/上色/翻新/焕新等动词时才入「修图编辑」
 *     4. 同时对 data/works.json（精选原库）中的明显串台（车辆/建筑/游戏/动漫/人物背景/未归类）做高置信度纠偏，并同步更新 items/<id>.json
 *
 * 用法：
 *   node scripts/reclassify.js --dry-run
 *   node scripts/reclassify.js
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

// 过滤掉上游自动打的噪声英文标签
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
  return tagsArr.filter((t) => t && !NOISY_TAGS.has(String(t).toLowerCase())).join(' ');
}

// 词根防误伤清洗函数（仅用于对应分类的匹配检测，不修改原标题）
function stripVehicleNoise(s) {
  return s
    .replace(/虚幻引擎|物理引擎|渲染引擎|游戏引擎|搜索引擎|AI引擎|unreal engine/gi, ' ')
    .replace(/机车靴|机车夹克|机车皮衣|机车风|机车服|机车包|法拉利夹克|赛车服/gi, ' ')
    .replace(/俏皮卡|皮卡丘/gi, ' ')
    .replace(/火箭筒|打赏.{0,6}火箭|大火箭|刷火箭|香蕉火箭/gi, ' ')
    .replace(/车厘子|风车|水车|马车|木马车|购物车|婴儿车|餐车|花车|手推车|雪橇车|汽车人|机械骨骼|生物机械/gi, ' ');
}
function stripLandscapeNoise(s) {
  return s
    .replace(/森林绿|海蓝色|天空蓝|大地色|沙漠金|雪白|银河灰|吉利银河|海淘|海量|云端|云上|烟火气/gi, ' ');
}
function stripArchNoise(s) {
  return s
    .replace(/建筑感|美食建筑学|微型建筑工|建筑工地广告|毁灭建筑学|弗莱舍工作室|专业工作室|高端工作室|产品的工作室|品牌工作室|米色工作室/gi, ' ');
}
function stripProductNoise(s) {
  return s
    .replace(/巧克力唇|巧克力肤色|牛奶肌|奶油肌|蜜桃粉|樱桃唇|草莓妆|戴着?耳机|戴耳机|玩手机|手持手机|拿着手机|手机拍摄|手机竖屏|手机抓拍|手机随拍|手机人像|手机自拍|咖啡馆|咖啡厅|茶馆/gi, ' ');
}

// ---------- V5 正则库 ----------
const RE_LOGO_TITLE = /\blogo\b|标志|商标|徽标|品牌标识|图标|\bicon\b|字效|字体设计|艺术字|书法体|手写体|签名设计|姓名转签名|印章设计|徽章设计|勋章|图腾标志|typography|lettering|calligraphy|monogram/i;
const RE_LOGO_PROMPT = /应用图标|app\s*icon|品牌标志|品牌\s*logo|logo\s*design|类似于应用图标或标志|扁平化设计.{0,24}(?:图标|标志|矢量艺术)|minimalist\s+(?:app\s+)?icon|flat\s+vector\s+(?:logo|icon)|brand\s+logo\s+design/i;

const RE_EMOJI = /表情包|微信表情|表情贴纸|表情符号|贴纸套图|贴纸集|贴纸合集|贴纸设计|emoji|sticker\s*pack|meme\b|九宫格表情/i;
const RE_LIVE_UI = /直播画面|直播间|手机截图|朋友圈截图|聊天截图|通话界面|app界面|网页ui|网页界面|网页设计|网页落地页|落地页设计|中控界面|软件界面|系统界面|交互界面|操作界面|全息界面|外卖UI|仪表盘|数据流可视化|windows\s*界面|macos\s*界面|psd制作指南|网页截图|dashboard|ui\s*design|interface\s*screenshot/i;

const RE_EDIT_TITLE = /修图|手部修复|手指优化|画质修复|图像修复|人像修复|高清修复|无损修复|换背景|换装|换发型|换脸|图生图|老照片.{0,12}(?:修复|还原|上色|翻新|焕新|重生|无损|破损|高清|重塑|滤镜)|(?:修复|还原|上色|翻新|焕新|重生|无损|破损|高清|重塑).{0,10}老照片|旧照片修复|去水印|去路人|扩图|溶图|融图|场景融合|跨图|身份参考|真人实拍效果转换|转绘|真实上色|改图|抠图|restore|retouch|inpaint|replace background|outfit swap|face swap|image-to-image|img2img|photo restoration/i;
const RE_EDIT_PROMPT = /^(?:请)?(?:请翻新这张附图|修复这张老照片|给这张老照片上色|去掉(?:图中|照片中的?)(?:水印|路人)|restore this old photo|remove (?:the )?(?:watermark|passersby))/i;

const RE_POSTER = /海报|海報|封面|杂志封面|电影封面|排版|信息图|信息图表|手账|拼贴|剪贴簿|九宫格|9宫格|16宫格|四宫格|4宫格|六宫格|三联|分镜图|分镜|名片|菜单|书封|书籍装帧|書籍設計|宣传单|宣传册|折页|主视觉|广告海报|招聘海报|节日海报|日历|票根|邮票|食谱|图解|流程图|PPT|卡片设计|贺卡|邀请函|画报|提案板|展示板|设计板|情绪板|灵感板|穿搭板|展板|展架|收藏卡|明信片|报纸排版|头版头条|科普图|对比图|分屏对比|参考页|百科全书|手册|设定集|样机|作品集|形象板|设计目录|视觉提案|poster|magazine cover|infographic|collage|editorial layout|flyer|banner|movie poster|book cover|contact sheet|moodboard|lookbook|接触表/i;

// 严格电子游戏/IP/塔罗卡牌（剔除派对游戏/惩罚游戏，且「胡桃」绝不误伤「胡桃木」）
const RE_GAME_TITLE = /(?:电子|电脑|手机|主机|开放世界|即时战略|第一人称|像素|养成|动作|射击|赛车|冒险|仙侠)?游戏(?!厅)|游戏厅|手游|网游|ARPG|RPG|MMORPG|原神|芙宁娜|雷电将军|八重神子|刻晴|胡桃(?!木|夹|仁)|凝光|琴团长|玛薇卡|英雄联盟|王者荣耀|黑神话|明日方舟|崩坏|绝区零|最终幻想|赛博朋克2077|魔兽世界|GTA\s*[56IV]*|宝可梦|塞尔达|王国之泪|马里奥|路易吉|索尼克|街霸|拳皇|SNK|高达|任天堂|PS1|俄罗斯方块|我的世界|生化危机|游戏角色|游戏原画|游戏界面|游戏截图|游戏手柄|游戏机|游戏盒|塔罗牌|塔罗|典藏卡牌|角色卡牌|龙珠卡牌|圣斗士卡牌|卡牌插画|game ui|game art|genshin|league of legends|final fantasy|gundam|pokemon|mario/i;
const RE_GAME_FALSE = /惩罚游戏|派对.{0,4}游戏|过夜派对|游戏厅.*(?:写真|少女|美女|女性|自拍|COS|抓拍)/i;

// 真实摄影 / 真人实拍强信号
const RE_REAL_PHOTO = /真人|实拍|摄影棚|iphone|手机拍摄|手机竖屏|写实摄影|人像摄影|时尚摄影|商业摄影|商业人像|胶片摄影|写真集|抓拍|随手拍|随拍|对镜自拍|自拍|自然皮肤纹理|毛孔|真人cos|真人化|现实人物|超写实.{0,18}(?:摄影|照片|人像|肖像|电影感|随拍)|raw photo|photorealistic|candid photo|shot on iphone|real life photo|dslr|85mm|35mm lens|真实皮肤|写实人像/i;

// 纯正动漫二次元
const RE_ANIME_STRICT = /动漫|二次元|日漫|国漫|美漫|番剧|日本动画|动画截图|手绘动画|\bOVA\b|赛璐璐|赛璐珞|立绘|角色设定|角色板|角色卡|动漫角色|二次元角色|少女漫画|热血漫|吉卜力|新海诚|日系手绘插画|日系动漫|厚涂动漫|动漫插画|动漫风|像素风|像素艺术|anime|manga|cel shading|waifu|otaku|vtuber|ghibli|pixel art/i;
const RE_ANIME_SHEET = /(?:角色|人物|少女|女[生主]|男[生主]|英雄|机甲|动漫|二次元).{0,10}三视图|三视图.{0,8}(?:角色|人设|设定|参考板)|character sheet|turnaround sheet/i;

// 3D 卡通 / 皮克斯 / 粘土 / 毛毡 / 盲盒 / 微缩 / 绘本插画 → 插画艺术
const RE_3D_TOY_STYLE = /皮克斯|pixar|迪士尼|disney|3d卡通|3D大头|粘土|黏土|泥塑|毛毡|羊毛毡|定格动画|盲盒|微缩|等距|等轴|乐高|lego|拼豆|潮玩|人偶|BJD|公仔|手办|q版|chibi|miniature|diorama|isometric|claymation|clay|felt|blind box/i;
const RE_ILLUST = /插画|绘本|水彩|油画|水粉|版画|木刻|剪纸|纸艺|纸雕|折纸|涂鸦|水墨|国画|工笔|素描|速写|彩铅|粉彩|厚涂|漫画|条漫|四格|绘卷|丹青|波普|构成主义|浮世绘|抽象艺术|超现实|雕塑|陶瓷雕塑|木雕|石雕|奇幻艺术|概念艺术|线稿|混合媒介|新稚拙|童趣|鱼拓|绿雕|虚幻引擎|3D渲染|立体透视|illustration|watercolor|oil painting|paper-craft|papercraft|doodle|sketch|comic|gouache|ukiyo-e|surreal|sculpture|concept art|mixed media/i;

// 全面人物主体词库（包含人像姿态/关系/职业/常见人名/私房词）
const RE_HUMAN_SUBJ = /人像|肖像|写真|人物|现实人物|少女|女生|女性|女子|女士|美女|美人|小姐|双姝|三姝|神女|仙女|仙子|佳丽|佳人|丽人|丽影|女孩|男孩|男性|男子|男士|男人|女人|黑衣男|情侣|恋人|双人|夫妇|夫妻|闺蜜|三姐妹|姐妹|合照|合影|群像|模特|车模|男模|女模|名模|超模|名伶|御姐|甜妹|辣妹|萌妹|拽姐|女神|女星|女演员|男演员|新娘|伴娘|孕妇|儿童|小孩|幼童|萌娃|萌宝|婴儿|老人|长者|少年|青年|女郎|女球迷|明星|偶像|网红|千金|富豪|女富豪|空姐|技师|女技师|特工|幸存者|骑士|女骑士|赛车手|老司机|消防员|摄影师|女摄影师|雇佣兵|刀客|剑客|侠女|武士|忍者|王者|\bOL\b|白领|职员|程序员|创业者|精英|打工人|学生|学姐|学妹|高校生|公主|王女|女王|名媛|贵妇|绅士|帅哥|型男|潮男|舞者|歌手|博主|女仆|魔女|女巫|巫女|女武神|女剑修|女战士|女刺客|蜘蛛女|蝙蝠女|猫娘|精灵|缪斯|安娜|阿玛斯|凯莉|詹娜|金珍妮|斯威尼|梅根|施瓦辛格|特朗普|萨尔曼|卡米拉|潘金莲|金莲|肖邦|时尚大片|时装大片|时尚摄影|冬日风尚|高定|穿搭|街拍|侧颜|侧影|回眸|红唇|长发|金发|红发|黑发|双马尾|丸子头|裙摆|连衣裙|长裙|黑裙|金裙|真丝裙|襦裙|长袍|晚礼服|晚礼|礼服|婚纱|西装|汉服|旗袍|和服|JK|洛丽塔|水手服|居家服|家居服|体操服|制服|丝绸|蕾丝|私房|浴巾|腿袜|美腿|腿部|美背|指尖|眼神|凝视|大笑|微笑|欢聚|嬉戏|拥抱|相拥|拥吻|亲吻|一吻|亲密特写|膝枕|壁咚|土下座|坐姿|俯卧姿势|倚靠|手势|英姿|魅影|攀岩|coser|cosplay|肖像照|人物摄影|全身像|半身像|背影|腹肌|妆容|男友视角|女友视角|狂飙女|portrait|woman|girl|female|man|boy|couple|model|selfie|fashion editorial|fashion photo/i;

const RE_HUMAN_PROMPT = /一名(?:年轻|成年|东亚|亚洲|欧美|日本|韩国|中国|二十多岁|优雅|美丽)?(?:女性|女生|少女|女孩|女子|男性|男子|男孩)|一位(?:年轻|成年|东亚|亚洲|欧美|日本|韩国|中国)?(?:女性|女生|少女|女孩|女子|男性|男子|男孩)|young (?:asian |east asian |japanese |korean |beautiful )?(?:woman|girl|man)|portrait of (?:a |an )|主体[：:].{0,30}(?:女|男|少女|人物|模特)|人物[：:]|"subject"\s*:\s*\{[^}]{0,350}(?:woman|girl|female|man|male|hair|face|skin|makeup|outfit|女性|少女|美女|长发|皮肤|妆容|穿搭)|"appearance"\s*:\s*\{[^}]{0,250}(?:hair|eyes|skin|face|长发|眼|皮肤)/i;

const RE_SEXY = /性感|比基尼|泳装|泳衣|内衣|蕾丝内衣|黑丝|白丝|丝袜|网袜|吊带袜|腿袜|纯欲|酥胸|丰满|事业线|露背|深V|低胸|透视装|浴袍|床照|私房|情趣|尤物|妩媚|撩衣|高衩|乳胶紧身衣|紧身衣|湿身|bikini|lingerie|sensual|boudoir|cleavage|fishnet|stockings|sexy|underwear/i;

const RE_SNAPSHOT = /随手拍|随拍|抓拍|日常拍|生活照|对镜自拍|镜子自拍|对镜|自拍|ccd|胶片抓拍|手机拍摄|iphone|实拍感|快照|快照风|candid|mirror selfie|snapshot|point and shoot/i;

// 严格车辆机械（仅匹配标题，且先经 stripVehicleNoise 清洗）
const RE_VEHICLE_TITLE = /汽车|跑车|超跑|赛车|越野车|老爷车|轿车|概念车|车型|车模|摩托|机车|哈雷|踏板车|伟士牌|皮卡|吉普|自行车|电动车|电车|卡车|巴士|火车|高铁|飞机|战机|直升机|飞船|太空船|火箭|游艇|帆船|军舰|潜艇|坦克|机甲|擎天柱|德罗宁|引擎|发动机|汽车拆解|保时捷|法拉利|兰博基尼|布加迪|宝马|BMW|奔驰|奥迪|特斯拉|小米汽车|SU7|马自达|本田|铃木|福特|F1赛车|F3赛车|Alpine|Porsche|Ferrari|Lamborghini|\bCAR\b|supercar|sports car|motorcycle|aircraft|helicopter|spaceship|locomotive|yacht/i;
const RE_VEHICLE_AD = /汽车广告|跑车广告|超跑广告|超跑海报|汽车海报|汽车杂志|车型海报|发布海报|品牌宣传|车展|车模展示|拆解|蓝图|三视图|技术解析|工业设计|百科图鉴|零部件|剖面图|白底展示/i;

// 严格产品电商
const RE_PRODUCT = /产品|商品|电商|静物|广告摄影|产品摄影|商拍|包装|瓶身|香水|香氛|香薰|口红|化妆品|护肤|护肤品|磨砂膏|精华液|精华|面霜|乳液|防晒|眼影|漱口水|喷雾|手表|腕表|珠宝|戒指|项链|耳环|球鞋|运动鞋|耳机|手机壳|音箱|麦克风|相机机身|吹风机|笔记本电脑|MacBook|家电|咖啡机|键盘|鼠标|行李箱|水壶|灯具|台灯|茶具|瓷器|花瓶|餐具|家具|人台|咖啡杯|饮品|饮料|奶茶|拿铁|啤酒|红酒|香槟|鸡尾酒|威士忌|可乐|汽水|软饮|美食|菜品|料理|甜品|甜点|蛋糕|面包|曲奇|三明治|冰淇淋|烤肉|圣代|水果|可可果|煎饼|蛋饼|拉面|汉堡|披萨|寿司|火锅|烧烤|牛排|炸鸡|薯片|佛卡夏|零食|丝巾|美食摄影|微距美食|护身符|御守|冰箱贴|文创|礼盒|product photography|commercial photography|still life|packaging|perfume|cosmetics|skincare|watch|jewelry|sneaker|food photography|dessert|beverage|figurine|"product"\s*:\s*\{/i;

// 严格建筑空间（绝不再包含普通室内背景词：卧室/浴室/厨房/客厅/书房/工作室/办公室）
const RE_ARCH_TITLE = /建筑|室内设计|室内摄影|室内渲染|家装|装修|翻新|平面图|建筑蓝图|建筑剖面|建筑模型|建筑立面|建筑摄影|摩天大楼|别墅|豪宅|住宅|复式.{0,6}公寓|玻璃公寓|蜂巢公寓|宫殿|神宫|天阙|寝殿|教堂|寺庙|城堡|博物馆|美术馆|大本钟|埃菲尔铁塔|紫禁城|天坛|秦王宫|晴空塔|地标|柱廊|石廊|拱廊|骑楼|大堂|展馆|展厅|空间构图|空间设计|空间透视|方案图|设计提案|样板间|废弃旧屋|前哨站|岗哨塔|指挥大院|舞台概念|温室|书架|凉亭|办公大楼|architecture|interior design|architectural|cathedral|skyscraper|pavilion|building facade/i;

// 严格自然风景（仅匹配标题，先经 stripLandscapeNoise 清洗）
const RE_LANDSCAPE_TITLE = /风景|风光|自然风光|山水|山脉|雪山|高山|老君山|黄山|武当山|阿尔卑斯|喜马拉雅|森林|密林|草原|沙漠|荒漠|海洋|海浪|浪花|海滩|海岸|湖泊|因特拉肯|瀑布|峡谷|火山|岛屿|日出|日落|晚霞|星空|银河|极光|云海|花海|樱花林|梯田|田园|航拍|俯瞰城市|城市天际线|城市夜景|海滨城市|夜景|雨夜街道|雪景|秋景|春景|烟火表演|烟火|烟花|天空之城|运河|洞穴奇观|星形洞穴|山洪|landscape|scenery|mountain|forest|ocean|sunset|sunrise|starry sky|aurora|waterfall|aerial view|cityscape/i;

const RE_ANIMAL = /小猫|猫咪|黑猫|橘猫|布偶猫|玳瑁猫|萌猫|小狗|柯基|柴犬|金毛|哈士奇|宠物|动物|熊猫|狐狸|赤狐|兔子|小鸟|玄凤|鹦鹉|鲸鱼|狮子|萌狮|老虎|骏马|恐龙|海龟|猎豹|猫头鹰|白熊|萌熊|大象|幼鹿|幻鹿|黑猩猩|羊驼|企鹅|\bcat\b|kitten|\bdog\b|puppy|panda|fox|rabbit|bird|whale|wildlife|animal/i;

function classifyWorkV5(title, tagsArr, prompt) {
  const t = String(title || '').trim();
  const tags = cleanChineseTags(tagsArr);
  const pFull = String(prompt || '');
  const pHead = pFull.slice(0, 1400);
  const pShort = pFull.slice(0, 400);
  const titleTail = t.slice(-8);

  const tVeh = stripVehicleNoise(t);
  const tLand = stripLandscapeNoise(t);
  const tArch = stripArchNoise(t);
  const tProd = stripProductNoise(t);

  const titleHasHuman = RE_HUMAN_SUBJ.test(t) || RE_SEXY.test(t);
  const tagsHasHuman = RE_HUMAN_SUBJ.test(tags) || RE_SEXY.test(tags);
  const promptHasHuman = RE_HUMAN_PROMPT.test(pHead);
  const hasHuman = titleHasHuman || tagsHasHuman;
  const titleIsArt = /动漫|二次元|插画|漫画|绘本|水彩|油画|手绘|涂鸦|像素|赛璐璐|赛璐珞|虚幻引擎|3D渲染|皮克斯|迪士尼|粘土|黏土|毛毡|anime|manga|illustration/i.test(t) && !/真人|实拍|摄影|cos|写真|iphone|抓拍|自拍/i.test(t);
  const isRealPhoto = RE_REAL_PHOTO.test(t) || (!titleIsArt && RE_REAL_PHOTO.test(pHead) && !/动漫风格|二次元插画|赛璐璐|赛璐珞|anime style|manga style|3d render|pixar|虚幻引擎/i.test(t + ' ' + pShort));

  // Gate 1: 表情包 / 贴纸 / Emoji
  if (RE_EMOJI.test(t) || (RE_EMOJI.test(tags) && !RE_POSTER.test(t) && !titleHasHuman)) {
    return ['其他', '表情包'];
  }

  // Gate 2: UI / 截图 / 网页落地页 / 直播画面
  if (RE_LIVE_UI.test(t)) {
    return ['其他', '直播画面'];
  }

  // Gate 3: Logo / App 图标 / 签名 / 字效（不抢电商主图/商品摄影）
  if (
    (RE_LOGO_TITLE.test(t) && !titleHasHuman && !RE_POSTER.test(t) && !/电商主图|电商图|商品组合/i.test(t)) ||
    (RE_LOGO_PROMPT.test(pHead) && !titleHasHuman && !RE_POSTER.test(t) && !RE_PRODUCT.test(tProd))
  ) {
    return ['其他', /字体|字效|书法|手写|签名|typography|lettering|calligraphy/i.test(t + ' ' + pShort) ? '手写体' : 'logo'];
  }

  // Gate 4: 修图编辑（严格：仅标题明确是修图/修复/换装/换脸/转绘，或提示词开头明确老照片修复/翻新）
  if (
    (RE_EDIT_TITLE.test(t) || RE_EDIT_PROMPT.test(pShort)) &&
    !RE_POSTER.test(t) &&
    !/微观工匠|古董怀表|四格漫画|头版头条/i.test(t)
  ) {
    let sub = '图生图与换装';
    if (/修复|老照片|旧照片|高清|去水印|去路人|手部|手指|上色|retouch|restore/i.test(t)) sub = '人像修图';
    else if (/换背景|场景融合|融图|跨图|翻新|replace background/i.test(t + ' ' + pShort)) sub = '场景替换';
    else if (/转绘|风格转换|效果转换|转皮克斯|turn this|transform/i.test(t)) sub = '风格转绘';
    return ['修图编辑', sub];
  }

  // Gate 5: 海报设计（排除汽车广告海报，让汽车海报留在车辆机械）
  const isVehicleAd = RE_VEHICLE_TITLE.test(tVeh) && RE_VEHICLE_AD.test(t);
  if (RE_POSTER.test(t) && !isVehicleAd) {
    let sub = '创意海报';
    if (/九宫格|9宫格|16宫格|四宫格|4宫格|六宫格|拼贴|手账|剪贴簿|接触表|分镜|对比图|分屏对比|collage|contact sheet/i.test(t)) sub = '9宫格';
    else if (/电影|movie/i.test(t)) sub = '电影封面';
    else if (/杂志|画报|magazine|lookbook/i.test(t)) sub = '艺术女性海报';
    else if (/信息图|图解|流程图|PPT|卡片|收藏卡|食谱|菜单|邮票|贺卡|提案板|情绪板|灵感板|穿搭板|展板|邀请函|明信片|样机|形象板|设计目录|视觉提案|科普|infographic|moodboard/i.test(t)) sub = '信息图与卡片';
    else if (/城市|旅行|旅游|海岸|洱海|东京|上海|新宿|马拉喀什|city|travel/i.test(t)) sub = '城市海报';
    else if (/饮料|咖啡|拿铁|奶茶|甜品|甜点|果汁|美食|茶|拉面|菜肴/i.test(t)) sub = '饮料甜品海报';
    else if (/体育|足球|篮球|网球|红土赛|运动|马拉松|世界杯/i.test(t)) sub = '体育海报';
    else if (/东方|新中式|水墨|国风|节气|古风|红楼梦|悟空/i.test(t)) sub = '东方文字海报';
    else if (/商业|广告|品牌|新品|宣传|电商|联名/i.test(t)) sub = '商业海报';
    else if (hasHuman) sub = '文字+人物海报';
    return ['海报设计', sub];
  }

  // Gate 6: 游戏（仅标题命中，且排除派对游戏/惩罚游戏/饮品联名）
  if (RE_GAME_TITLE.test(t) && !RE_GAME_FALSE.test(t) && !/百事可乐|可口可乐|饮料联名/i.test(t)) {
    let sub = '游戏';
    if (/原神|芙宁娜|雷电将军|八重神子|刻晴|胡桃|凝光|琴团长|玛薇卡|genshin/i.test(t)) sub = '原神';
    else if (/英雄联盟|league of legends/i.test(t)) sub = '英雄联盟';
    else if (/高达|gundam|机甲战士/i.test(t)) sub = '高达';
    else if (/卡牌|塔罗|card/i.test(t)) sub = '卡牌栅格';
    return ['游戏', sub];
  }

  // Gate 7: 车辆机械（高精度：必须标题命中纯净车辆/机甲词；排除自拍/随拍/微缩模型/手办/咖啡机/机甲少女/人像）
  if (RE_VEHICLE_TITLE.test(tVeh) && !RE_SNAPSHOT.test(t) && !/咖啡机|手办|潮玩|微缩模型|等距微缩|乐高|Q版|机甲少女|装甲少女|美少女/i.test(t)) {
    const vehicleIsHero =
      isVehicleAd ||
      (!titleHasHuman && !/动物|猫|狗|大象|黑猩猩|饼干|旅游|旅行广告|度假|画卷|抽象|青春|公路旅行|街头双雄/i.test(t)) ||
      /汽车拆解|剖面图|爆炸图|三视图|技术解析|白底展示/i.test(tVeh);
    if (vehicleIsHero && !/漫画|插画|水彩|涂鸦|人像|服装展示|服装主题|外装/i.test(t)) {
      if (/拆解|剖面|爆炸图|零部件|蓝图|三视图|exploded/i.test(t + ' ' + pShort)) return ['车辆机械', '汽车拆解'];
      if (/3d|渲染|机甲|飞船|引擎|等轴|液态铬|爆破|白底展示/i.test(t)) return ['车辆机械', '3D'];
      return ['车辆机械', '车'];
    }
  }

  // Gate 8: 真人 COS / 二次元真人化摄影 → 人像写真 / 真人日漫
  if (/真人cos|真人化|动漫角色真人|真人.{0,6}动漫|动漫.{0,6}真人|现实人物.{0,8}(?:动漫|Q版)|二次元.{0,8}(?:真人|商业人像|人像摄影)|真人.{0,8}二次元/i.test(t + ' ' + pShort) && !/分屏|对比/i.test(t)) {
    return ['人像写真', '真人日漫'];
  }

  // Gate 9: 3D 卡通 / 皮克斯 / 粘土 / 毛毡 / 盲盒 / 微缩 / 虚幻引擎3D角色 → 插画艺术
  if ((RE_3D_TOY_STYLE.test(t) || /虚幻引擎|3D渲染风格/i.test(t)) && !/赛璐璐|赛璐珞|日漫|二次元|anime|manga/i.test(t) && !isRealPhoto) {
    if (/手办|盲盒摆件|文创|冰箱贴/i.test(t) && !titleHasHuman) return ['产品电商', '手办与周边'];
    return ['插画艺术', '3D微缩与盲盒'];
  }

  // Gate 10: 建筑空间（高精度：必须标题命中建筑/室内设计/地标/蓝图，且无人物主体、非商品静物）
  if (
    RE_ARCH_TITLE.test(tArch) &&
    !titleHasHuman &&
    !RE_PRODUCT.test(tProd) &&
    !/贴纸|杂志|样机|海报|像素|哥斯拉|玩偶|章鱼|动物|猫|狗|食物|雕塑|家具/i.test(t)
  ) {
    return ['建筑空间', '建筑or空间'];
  }

  // 主体优先 + 加权打分（剩余大类：人像写真 / 性感写真 / 随手拍 / 动漫二次元 / 插画艺术 / 产品电商 / 自然风景 / 其他）
  const score = {
    '人像写真': 0, '性感写真': 0, '随手拍': 0, '动漫二次元': 0,
    '插画艺术': 0, '海报设计': 0, '产品电商': 0, '自然风景': 0, '其他': 0,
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
  add('产品电商', RE_PRODUCT.test(tProd), RE_PRODUCT.test(stripProductNoise(titleTail)), RE_PRODUCT.test(tags), RE_PRODUCT.test(stripProductNoise(pHead)));
  // 自然风景：严格要求标题有风景词，且不能带人物、产品、微缩、地图、纸币、插画、鱼拓、能量饮料、追逐/公路旅行
  const landTitle =
    RE_LANDSCAPE_TITLE.test(tLand) &&
    !titleHasHuman &&
    !RE_PRODUCT.test(tProd) &&
    !/微缩|盲盒|插画|山水画|水墨|丹青|鱼拓|纸币|地图|手绘|3D|萌熊|幼崽|白熊|巨蛇|巨兽|巨龙|动物|猫|狗|狐|鹿|大象|广告|大片|时尚|丝巾|药丸|玉米|怪兽能量|湿婆|试探|逃亡|财富自由|电话|陆巡|警匪追逐|公路旅行/i.test(t);
  if (landTitle) {
    score['自然风景'] += 10;
  }
  add('其他', RE_ANIMAL.test(t), !titleHasHuman && RE_ANIMAL.test(titleTail), RE_ANIMAL.test(tags), RE_ANIMAL.test(pShort));

  // 人物主体保护：防止背景/道具词把人像抢走到产品/动物
  if (titleHasHuman) {
    if (!RE_PRODUCT.test(stripProductNoise(titleTail))) score['产品电商'] *= 0.18;
    if (!RE_ANIMAL.test(titleTail)) score['其他'] *= 0.2;
  } else if (
    promptHasHuman &&
    score['产品电商'] < 4 &&
    score['自然风景'] < 4 &&
    score['插画艺术'] < 4 &&
    score['动漫二次元'] < 4
  ) {
    score['人像写真'] += 3.0;
  }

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
    if (/古风|汉服|旗袍|新中式|仙侠|唐风|国风|仕女|武侠|刀客/i.test(allText)) return ['人像写真', '古风女生'];
    if (/情侣|恋人|夫妇|夫妻|双人|婚纱|婚礼|拥抱|相拥|拥吻|亲吻|一吻|couple/i.test(allText)) return ['人像写真', '情侣合照'];
    if (/多人|合照|合影|闺蜜|三姐妹|三姝|聚会|全家|群像|三女星|三人/i.test(allText)) return ['人像写真', '多人合照'];
    if (/证件照|简历照|工牌/i.test(allText)) return ['人像写真', '证件照'];
    if (/男性|男士|男人|男孩|少年|青年|帅哥|男模|绅士|型男|潮男|长者|施瓦辛格|特朗普|萨尔曼|\bman\b|\bboy\b/i.test(t + ' ' + tags) && !/女|少女|女士|girl|woman|情侣|夫妇|恋人|拥抱|亲吻/i.test(t)) return ['人像写真', '男性'];
    if (/杂志|大片|高定|奢华|度假|名伶|超模|名模|editorial|vogue|fashion/i.test(allText)) return ['人像写真', '高端女性杂志'];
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
    if (RE_3D_TOY_STYLE.test(allText) || /3d|立体|c4d|虚幻引擎/i.test(allText)) return ['插画艺术', '3D微缩与盲盒'];
    if (/水彩|油画|水粉|厚涂|watercolor|oil|gouache/i.test(allText)) return ['插画艺术', '油画or水彩'];
    if (/剪纸|折纸|纸艺|纸雕|paper/i.test(allText)) return ['插画艺术', '手工剪纸'];
    if (/涂鸦|doodle|graffiti/i.test(allText)) return ['插画艺术', '涂鸦画'];
    if (/水墨|国画|工笔|丹青|中国古代|古风/i.test(allText)) return ['插画艺术', '中国古代'];
    if (/漫画|四格|comic/i.test(allText)) return ['插画艺术', '漫画'];
    if (/超现实|梦核|抽象|surreal/i.test(allText)) return ['插画艺术', '超现实艺术'];
    if (/手绘|标注|素描|线稿|sketch/i.test(allText)) return ['插画艺术', '手绘标注'];
    return ['插画艺术', '治愈风格'];
  }
  if (bestCat === '产品电商') {
    if (/美食|咖啡|奶茶|拿铁|饮品|饮料|甜品|甜点|蛋糕|面包|曲奇|三明治|料理|菜|酒|茶|烤肉|圣代|可乐|汽水|软饮|煎饼|蛋饼|拉面|汉堡|披萨|寿司|火锅|烧烤|牛排|炸鸡|薯片|可可果|零食|food|coffee|drink|dessert/i.test(allText)) return ['产品电商', '美食产品海报'];
    if (/香水|香氛|香薰|口红|护肤|磨砂膏|精华|面霜|美妆|珠宝|首饰|丝巾|包|perfume|cosmetic|jewelry/i.test(allText)) return ['产品电商', '女性产品海报'];
    if (/手机|耳机|音箱|麦克风|手表|相机|吹风机|笔记本|MacBook|数码|科技|3c|键盘|鼠标|咖啡机|watch|headphone/i.test(allText)) return ['产品电商', '电子产品海报'];
    if (/手办|盲盒|公仔|玩偶|模型|摆件|护身符|御守|木雕|冰箱贴|figurine|toy/i.test(allText)) return ['产品电商', '手办与周边'];
    return ['产品电商', '商品与静物'];
  }
  if (bestCat === '自然风景') {
    if (/城市|街道|夜景|霓虹|天际线|维多利亚港|老北京|海滨城市|city|street|urban/i.test(allText)) return ['自然风景', '城市夜景'];
    if (/奇幻|仙境|科幻|外星|赛博|天空之城|云顶天宫|魔法|异星|fantasy|sci-fi/i.test(allText)) return ['自然风景', '奇幻景观'];
    return ['自然风景', '自然风光'];
  }
  if (RE_ANIMAL.test(t)) return ['其他', '动物'];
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
  const [newCat, newSub] = classifyWorkV5(w.title, w.tags || [], w.prompt || '');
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

// 2) 对精选原库 data/works.json 做高置信度纠偏（专治车辆/建筑/游戏/动漫/人物背景/未归类里的明显串台）
let curatedChanged = 0;
const curatedMoves = [];
for (const w of curated) {
  bump(beforeCat, w.category);
  const t = String(w.title || '');
  const tVeh = stripVehicleNoise(t);
  const tArch = stripArchNoise(t);
  const p = String(w.prompt || '').slice(0, 500);
  let target = null;

  // 2a. curated 车辆机械：保留真正的汽车/摩托海报，仅清出明显非车辆项；警匪追逐画面归游戏
  if (w.category === '自然风景' && /警匪追逐/i.test(t)) {
    target = ['游戏', '游戏'];
  }
  else if (w.category === '车辆机械' && !/GT3|皇家恩菲尔德|Bear 650|车电影感|车海报|复古汽车旅行/i.test(t) && (!RE_VEHICLE_TITLE.test(tVeh) || /女性动漫海报|电影感女性|亚裔女性回眸|潘通墨盒|产品组装拆解|工业设计产品展示|阿马尔菲|洱海苍山|Editorial style|机械女神|红衣老司机/i.test(t))) {
    const [nc, ns] = classifyWorkV5(t, [], w.prompt || '');
    if (nc !== '车辆机械') target = [nc, ns];
    else if (/女性|少女/i.test(t)) target = ['人像写真', '时尚人像'];
  }
  // 2b. curated 建筑空间：标题不含建筑/空间词，且明确是海报/产品/UI截图/插画（保留蓝图与渲染图、港口横截面）
  else if (w.category === '建筑空间' && !RE_ARCH_TITLE.test(tArch) && !/街道|街景|城|桥|门|舞台|餐厅|甜品店|冰淇淋店|卧室|客厅|厨房|蓝图与渲染图|港口3D横截面/i.test(t)) {
    const [nc, ns] = classifyWorkV5(t, [], w.prompt || '');
    if (nc !== '建筑空间') target = [nc, ns];
  }
  // 2b2. curated 建筑空间里的明确电商/海报/流程图/网页截图
  else if (w.category === '建筑空间' && /拉面排名海报|科技美学封面|罗兰·加洛斯|学术诚信主题海报|网页截图|电商主图|电商图|产品盒|香薰套装|植物基零食|台灯.*摄影|流程图|模块设计|拿铁季节海报|作品集样机|品牌形象板|品牌视觉展示图/i.test(t)) {
    const [nc, ns] = classifyWorkV5(t, [], w.prompt || '');
    if (nc !== '建筑空间') target = [nc, ns];
  }
  // 2c. curated 游戏：明显的美食/非游戏串台
  else if (w.category === '游戏' && /咖啡馆内手机抓拍美食/i.test(t)) {
    target = ['产品电商', '美食产品海报'];
  }
  // 2d. curated 人像写真/人物背景 里明确是海报/插画/拼贴
  else if (w.category === '人像写真' && w.subcategory === '人物背景') {
    const [nc, ns] = classifyWorkV5(t, [], w.prompt || '');
    if (nc === '海报设计' || nc === '插画艺术' || nc === '动漫二次元') target = [nc, ns];
  }
  // 2e. curated 动漫二次元里明确是真人摄影/UI截图且无动漫词
  else if (
    w.category === '动漫二次元' &&
    !RE_ANIME_STRICT.test(t + ' ' + p) &&
    (/写真集|肖像摄影|真人摄影|通话界面|科幻截图|实拍照片/i.test(t) || RE_LIVE_UI.test(t))
  ) {
    const [nc, ns] = classifyWorkV5(t, [], w.prompt || '');
    if (nc !== '动漫二次元') target = [nc, ns];
  }
  // 2f. curated 其他/其他/未归类
  else if (w.category === '其他' && w.subcategory === '其他/未归类') {
    const [nc, ns] = classifyWorkV5(t, [], w.prompt || '');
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

console.log(`=== RECLASSIFY V5 SUMMARY (dryRun=${DRY_RUN}) ===`);
console.log(`OpenNana major-cat moved: ${openChanged} / ${openWorks.length}`);
console.log(`Curated surgical fixes:   ${curatedChanged} / ${curated.length}`);
const CAT_ORDER = [
  '人像写真', '海报设计', '动漫二次元', '随手拍', '插画艺术',
  '性感写真', '产品电商', '自然风景', '建筑空间', '车辆机械',
  '修图编辑', '游戏', '画风图鉴', '其他',
];
console.log('\nCategory counts (before -> after):');
for (const c of CAT_ORDER) {
  const b = beforeCat.get(c) || 0;
  const a = afterCat.get(c) || 0;
  const diff = a - b;
  console.log(`  ${c.padEnd(6, '　')} ${String(b).padStart(5)} -> ${String(a).padStart(5)} (${diff >= 0 ? '+' : ''}${diff})`);
}

console.log('\nTop OpenNana cross-category moves:');
for (const [k, cnt] of [...moves.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18)) {
  console.log(`  ${k} (${cnt}): ${(movedSamples.get(k) || []).slice(0, 4).join(' | ')}`);
}

console.log('\nCurated surgical fixes:');
for (const line of curatedMoves) console.log('  ' + line);

// Print ALL remaining opennana items in 车辆机械 and 自然风景 to verify purity!
const allNow = curated.concat(openWorks);
for (const checkCat of ['车辆机械', '自然风景', '修图编辑']) {
  const items = allNow.filter((w) => w.category === checkCat && w.source === 'opennana');
  console.log(`\n=== ALL REMAINING OPENNANA ${checkCat} (${items.length}) ===`);
  console.log(items.map((w) => `#${w.seq}(${w.subcategory}) ${w.title}`).join('\n'));
}

if (DRY_RUN) process.exit(0);

// 3) 落盘写回 data/works.json、items/<id>.json & data/opennana/part-*.json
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
console.log('\nSynced curated items/*.json:', itemsSynced);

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

console.log('Wrote updated data files.');
