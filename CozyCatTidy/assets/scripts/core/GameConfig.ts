import {
    CatDef,
    CatHatDef,
    ChapterThemeDef,
    DailyTaskDef,
    FurnitureDef,
    FurnitureStyle,
    GardenCropDef,
    ItemDef,
    LevelBuffDef,
    LevelDef,
    ManorZoneDef,
    MilestoneChestDef,
    ProsperityTierDef,
    RoomFinishStyleDef,
    RoomThemeDef,
    SevenDayRewardDef,
    WallDecorDef,
    ZoneStoryDef,
} from './Types';

// 接入正式激励视频前保持关闭。入口和回调共用此开关，不写入玩家存档。
export const REWARDED_ADS_ENABLED: boolean = false;

export const MODE_LABELS = {
    shelf: { full: '货架分拣', icon: 'a5/goods_jam_jar' },
    packing: { full: '空间装箱', icon: 'asmr/cardboard_box' },
    order_rush: { full: '甜品出餐', icon: 'a5/goods_pudding' },
    asmr_spa: { full: '猫咪洗护', icon: 'asmr/tool_shower' },
    asmr_clean: { full: '深度清洁', icon: 'asmr/tool_brush' },
    asmr_unbox: { full: '拆箱组装', icon: 'asmr/build_hammer' },
    asmr_onsen: { full: '樱花温泉', icon: 'furniture/furn_wooden_tub_s0' },
    asmr_garden: { full: '花房种植', icon: 'a5/starflower' },
    asmr_cake: { full: '手作蛋糕', icon: 'a5/goods_matcha_cake' },
};

// v7.0: 4 columns x 3 rows = 12 seamless themed manor rooms (720 x 920 each)
export const MANOR_WIDTH = 2880;
export const MANOR_HEIGHT = 2760;

export const MANOR_ZONES: ManorZoneDef[] = [
    // ===== 1F (centerY = -920) =====
    {
        id: 'shop',
        name: '杂货铺',
        icon: 'textures/shopHome/register',
        subtitle: '街角奶油杂货铺 · 梦想开始的地方',
        centerX: -360,
        centerY: -920,
        unlockFurnitureCount: 0,
    },
    {
        id: 'bakery',
        name: '烘焙坊',
        icon: 'textures/a5/goods_matcha_cake',
        subtitle: '焦糖猫咪烘焙坊 · 香甜刚出炉',
        centerX: -1080,
        centerY: -920,
        unlockFurnitureCount: 4,
    },
    // ===== 2F (centerY = 0) =====
    {
        id: 'cafe',
        name: '猫咖馆',
        icon: 'textures/a5/goods_coffee_pot',
        subtitle: '午后阳光猫咖馆 · 慵懒黑胶时光',
        centerX: -360,
        centerY: 0,
        unlockFurnitureCount: 9,
    },
    {
        id: 'terrace',
        name: '星空露台',
        icon: 'textures/furniture/furn_tent_s0',
        subtitle: '星空花园大露台 · 晚风与喵星',
        centerX: -1080,
        centerY: 0,
        unlockFurnitureCount: 14,
    },
    {
        id: 'onsen',
        name: '温泉屋',
        icon: 'textures/furniture/furn_wooden_tub_s0',
        subtitle: '和风猫咪温泉屋 · 樱花热汤治愈',
        centerX: 360,
        centerY: 0,
        unlockFurnitureCount: 19,
    },
    {
        id: 'playground',
        name: '游乐花园',
        icon: 'textures/furniture/furn_ferris_tower_s0',
        subtitle: '梦幻猫咪游乐花园 · 彩虹乐园',
        centerX: 360,
        centerY: -920,
        unlockFurnitureCount: 23,
    },
    // ===== v7.0 NEW ZONES 7 ~ 12 =====
    {
        id: 'flower_shop',
        name: '鲜花暖房',
        icon: 'textures/a5/starflower',
        subtitle: '玻璃玫瑰鲜花暖房 · 四季花香满屋',
        centerX: 1080,
        centerY: -920,
        unlockFurnitureCount: 28,
    },
    {
        id: 'library',
        name: '魔法书屋',
        icon: 'textures/a5/goods_book',
        subtitle: '二楼暖炉魔法书屋 · 书香与呼噜声',
        centerX: 1080,
        centerY: 0,
        unlockFurnitureCount: 31,
    },
    // ===== 3F (centerY = +920) =====
    {
        id: 'music_room',
        name: '音乐琴房',
        icon: 'textures/a6/music/clef',
        subtitle: '三楼奶油音乐琴房 · 优雅钢琴独奏',
        centerX: -1080,
        centerY: 920,
        unlockFurnitureCount: 34,
    },
    {
        id: 'art_studio',
        name: '奶油画室',
        icon: 'textures/furniture/furn_art_easel_s0',
        subtitle: '天窗阳光奶油画室 · 描绘猫咪童话',
        centerX: -360,
        centerY: 920,
        unlockFurnitureCount: 37,
    },
    {
        id: 'cinema',
        name: '星空影院',
        icon: 'textures/furniture/furn_popcorn_cart_s0',
        subtitle: '丝绒私享星空影院 · 焦糖爆米花夜场',
        centerX: 360,
        centerY: 920,
        unlockFurnitureCount: 41,
    },
    {
        id: 'observatory',
        name: '观星阁楼',
        icon: 'textures/furniture/furn_telescope_s0',
        subtitle: '穹顶银河观星阁楼 · 摘一颗星送给你',
        centerX: 1080,
        centerY: 920,
        unlockFurnitureCount: 45,
    },
];

export const ITEMS: ItemDef[] = [
    { id: 'tuna_can', name: '金枪鱼罐头', texture: 'textures/items/item_tuna_can', tintHex: '#8AC6E8' },
    { id: 'pink_can', name: '草莓猫罐头', texture: 'textures/items/item_pink_can', tintHex: '#FFA8B8' },
    { id: 'yarn_ball', name: '暖橙毛线球', texture: 'textures/items/item_yarn_ball', tintHex: '#FF947A' },
    { id: 'milk', name: '鲜奶小瓶', texture: 'textures/items/item_milk', tintHex: '#BAE4FC' },
    { id: 'paw_cup', name: '猫爪马克杯', texture: 'textures/items/item_paw_cup', tintHex: '#FFECC6' },
    { id: 'fish_bag', name: '小鱼干零食', texture: 'textures/items/item_fish_bag', tintHex: '#FFD470' },
    { id: 'matcha_cake', name: '抹茶猫蛋糕', texture: 'textures/items/item_matcha_cake', tintHex: '#94CE86' },
    { id: 'plant', name: '多肉小盆栽', texture: 'textures/items/item_plant', tintHex: '#90D692' },
    { id: 'bell', name: '薄荷铃铛', texture: 'textures/items/item_bell', tintHex: '#92DECE' },
    { id: 'cushion', name: '香芋猫抱枕', texture: 'textures/items/item_cushion', tintHex: '#D0BAF2' },
    { id: 'jam_jar', name: '蜂蜜果酱', texture: 'textures/items/item_jam_jar', tintHex: '#FFC252' },
    { id: 'coffee_pot', name: '手冲咖啡壶', texture: 'textures/items/item_coffee_pot', tintHex: '#B68468' },
    { id: 'candle', name: '奶油香薰烛', texture: 'textures/items/item_candle', tintHex: '#FFE8D6' },
    { id: 'book', name: '猫咪绘本', texture: 'textures/items/item_book', tintHex: '#7AAEA8' },
    { id: 'pudding', name: '焦糖布丁', texture: 'textures/items/item_pudding', tintHex: '#FFE48A' },
    { id: 'gift_box', name: '蝴蝶结礼盒', texture: 'textures/items/item_gift_box', tintHex: '#FFD6E0' },
];

export const ITEM_MAP: Record<string, ItemDef> = {};
ITEMS.forEach(item => { ITEM_MAP[item.id] = item; });

// 20 Collectible Cats across all 12 Manor Zones!
export const CATS: CatDef[] = [
    // Zones 1~6 (shifted cleanly by dx=-360, dy=-460 to align with 4x3 manor)
    { id: 'cat_orange', name: '奶糖', breed: '奶油大橘', zone: 'shop', texture: 'textures/cats/cat_orange', diary: '偷偷闻了三下鱼干，没偷吃喵！', unlockDesc: '初始店长猫咪', fishPerMin: 2, defaultX: -475, defaultY: -1115 },
    { id: 'cat_ragdoll', name: '云朵', breed: '甜心布偶', zone: 'shop', texture: 'textures/cats/cat_ragdoll', diary: '趴在猫爪地毯上晒太阳，暖乎乎～', unlockDesc: '杂货铺建造【猫爪地毯】吸引入住', fishPerMin: 3, defaultX: -245, defaultY: -1135 },
    { id: 'cat_calico', name: '花卷', breed: '招财三花', zone: 'shop', texture: 'textures/cats/cat_calico', diary: '洗香香，爬到架顶真威风！', unlockDesc: '通关第7关【流浪猫洗护SPA】收养', fishPerMin: 4, defaultX: -560, defaultY: -975 },
    { id: 'cat_blue', name: '蓝莓', breed: '英短蓝猫', zone: 'shop', texture: 'textures/cats/cat_blue', diary: '枕着绘本睡觉，呼噜呼噜……', unlockDesc: '杂货铺建造【原木展示架】吸引入住', fishPerMin: 4, defaultX: -165, defaultY: -995 },
    { id: 'cat_caramel', name: '布丁', breed: '焦糖虎斑', zone: 'bakery', texture: 'textures/cats/cat_caramel', diary: '叮！焦糖司康出炉，好香呀！', unlockDesc: '烘焙坊建造【甜品玻璃柜】吸引入住', fishPerMin: 5, defaultX: -1180, defaultY: -1120 },
    { id: 'cat_matcha', name: '团子', breed: '抹茶短腿', zone: 'bakery', texture: 'textures/cats/cat_matcha', diary: '下午茶要配猫薄荷花茶喵～', unlockDesc: '烘焙坊建造【马卡龙茶桌】吸引入住', fishPerMin: 6, defaultX: -960, defaultY: -1145 },
    { id: 'cat_latte', name: '拿铁', breed: '暹罗咖啡师', zone: 'cafe', texture: 'textures/cats/cat_latte', diary: '店长，听着唱片喝杯猫爪拿铁吧！', unlockDesc: '猫咖馆建造【手冲咖啡吧台】吸引入住', fishPerMin: 7, defaultX: -470, defaultY: -240 },
    { id: 'cat_tuxedo', name: '奥利奥', breed: '绅士奶牛猫', zone: 'cafe', texture: 'textures/cats/cat_tuxedo', diary: '听着黑胶，窝在沙发里打个盹。', unlockDesc: '猫咖馆建造【复古懒人沙发】吸引入住', fishPerMin: 7, defaultX: -225, defaultY: -255 },
    { id: 'cat_tabby', name: '栗子', breed: '治愈狸花', zone: 'terrace', texture: 'textures/cats/cat_tabby', diary: '吹着晚风，陪锦鲤数泡泡。', unlockDesc: '星空露台建造【锦鲤小喷泉】或通关第15关解锁', fishPerMin: 8, defaultX: -1200, defaultY: -245 },
    { id: 'cat_starlight', name: '星愿', breed: '星空紫罗兰波斯', zone: 'terrace', texture: 'textures/cats/cat_starlight', diary: '谢谢店长，帐篷里装满星星啦！', unlockDesc: '星空露台建造【星空露营帐篷】吸引入住', fishPerMin: 9, defaultX: -945, defaultY: -260 },
    { id: 'cat_sakura', name: '樱桃', breed: '樱花粉布偶', zone: 'onsen', texture: 'textures/cats/cat_sakura', diary: '泡着樱花温泉，耳尖都粉啦～', unlockDesc: '温泉屋建造【樱花温泉汤池】吸引入住', fishPerMin: 10, defaultX: 230, defaultY: -235 },
    { id: 'cat_shiba_cat', name: '柚子', breed: '和风招财橘白', zone: 'onsen', texture: 'textures/cats/cat_shiba_cat', diary: '泡完汤，坐在榻榻米上喝冰牛奶！', unlockDesc: '温泉屋建造【和风榻榻米茶席】或通关第21关解锁', fishPerMin: 11, defaultX: 495, defaultY: -255 },
    { id: 'cat_golden', name: '小金', breed: '黄金渐层', zone: 'playground', texture: 'textures/cats/cat_golden', diary: '摩天轮上有彩虹！来滑滑梯呀！', unlockDesc: '游乐花园建造【摩天轮猫爬塔】吸引入住', fishPerMin: 12, defaultX: 235, defaultY: -1115 },
    { id: 'cat_mint', name: '薄荷糖', breed: '清凉薄荷猫', zone: 'playground', texture: 'textures/cats/cat_mint', diary: '木马转呀转，笑声满庄园！', unlockDesc: '游乐花园建造【旋转木马猫窝】或通关第30关解锁', fishPerMin: 14, defaultX: 495, defaultY: -1135 },
    // v7.0 NEW Zones 7~12 Cats!
    { id: 'cat_rose', name: '蔷薇', breed: '玫瑰粉波斯', zone: 'flower_shop', texture: 'textures/cats/cat_rose', diary: '给玫瑰洒水，胡须也香啦～', unlockDesc: '鲜花暖房建造【玫瑰花架拱门】或通关第35关解锁', fishPerMin: 15, defaultX: 960, defaultY: -1125 },
    { id: 'cat_owl', name: '墨宝', breed: '书卷玳瑁猫', zone: 'library', texture: 'textures/cats/cat_owl', diary: '炉边翻翻《一千零一鱼干》。', unlockDesc: '魔法书屋建造【暖冬猫耳壁炉】或通关第40关解锁', fishPerMin: 16, defaultX: 965, defaultY: -245 },
    { id: 'cat_melody', name: '音符', breed: '银渐层音乐家', zone: 'music_room', texture: 'textures/cats/cat_melody', diary: '踩着琴键，来首《喵呜圆舞曲》！', unlockDesc: '音乐琴房建造【奶油三角钢琴】或通关第45关解锁', fishPerMin: 17, defaultX: -1180, defaultY: 675 },
    { id: 'cat_palette', name: '颜料', breed: '彩虹三花画家', zone: 'art_studio', texture: 'textures/cats/cat_palette', diary: '粉爪印落在画布上，开出梅花啦！', unlockDesc: '奶油画室建造【实木猫咪画架】或通关第50关解锁', fishPerMin: 18, defaultX: -460, defaultY: 670 },
    { id: 'cat_popcorn', name: '爆米花', breed: '奶油卷耳影迷', zone: 'cinema', texture: 'textures/cats/cat_popcorn', diary: '抱着爆米花看《猫和鱼干》！', unlockDesc: '星空影院建造【双人影院卡座】或通关第55关解锁', fishPerMin: 19, defaultX: 250, defaultY: 675 },
    { id: 'cat_cosmos', name: '星河', breed: '星空紫罗兰神猫', zone: 'observatory', texture: 'textures/cats/cat_cosmos', diary: '望远镜里有颗猫耳许愿星！', unlockDesc: '观星阁楼建造【黄铜天文望远镜】或通关第60关解锁', fishPerMin: 20, defaultX: 970, defaultY: 675 },
];

export function getSpaCat(level: LevelDef): CatDef {
    return CATS.find(cat => cat.id === level.asmr?.rewardCatId) || CATS[0];
}

function make3Styles(id: string): FurnitureStyle[] {
    return [
        { name: '奶油原木', desc: '温润木质与经典圆角造型', texture: `textures/furniture/${id}_s0` },
        { name: '甜心公主', desc: '粉金皇冠与波浪蕾丝雕花', texture: `textures/furniture/${id}_s1` },
        { name: '森系星夜', desc: '绿意藤蔓与星月童话造型', texture: `textures/furniture/${id}_s2` },
    ];
}

/**
 * v7.0 Calibrated 60 Furniture pieces across 12 zones (~60,885 total fish).
 * Paired with 1.00x -> 3.20x 12-zone prosperity multiplier (+20%/zone) & 42 -> 136 base level rewards,
 * pure active play progresses smoothly from 1.19 levels/piece (Z1) to 4.97 levels/piece (Z12)
 * with zero early blowout and zero late-game cliff!
 */
export const FURNITURE_LIST: FurnitureDef[] = [
    // ===== ZONE 1: 街角杂货铺 (Center: -360, -920) — 6 pieces (0, 80 ~ 200 fish) =====
    { id: 'furn_counter', name: '奶油收银台', zone: 'shop', width: 320, height: 170, cost: 0, defaultX: -360, defaultY: -965, scale: 0.85, draggable: false, styles: make3Styles('furn_counter') },
    { id: 'furn_rug', name: '猫爪地毯', zone: 'shop', width: 320, height: 120, cost: 80, defaultX: -360, defaultY: -1150, scale: 0.92, draggable: true, attractCatId: 'cat_ragdoll', styles: make3Styles('furn_rug') },
    { id: 'furn_plant', name: '森系大盆栽', zone: 'shop', width: 150, height: 190, cost: 105, defaultX: -590, defaultY: -1180, scale: 0.8, draggable: true, styles: make3Styles('furn_plant') },
    { id: 'furn_cat_tree', name: '梦幻猫爬架', zone: 'shop', width: 210, height: 270, cost: 135, defaultX: -570, defaultY: -980, scale: 0.82, draggable: true, styles: make3Styles('furn_cat_tree') },
    { id: 'furn_lamp', name: '暖光吊灯', zone: 'shop', width: 140, height: 150, cost: 165, defaultX: -360, defaultY: -655, scale: 0.88, draggable: false, styles: make3Styles('furn_lamp') },
    { id: 'furn_shelf', name: '原木展示架', zone: 'shop', width: 190, height: 240, cost: 200, defaultX: -145, defaultY: -975, scale: 0.84, draggable: true, attractCatId: 'cat_blue', styles: make3Styles('furn_shelf') },

    // ===== ZONE 2: 焦糖烘焙坊 (Center: -1080, -920) — 5 pieces (210 ~ 330 fish) =====
    { id: 'furn_bakery_case', name: '甜品玻璃柜', zone: 'bakery', width: 240, height: 175, cost: 210, defaultX: -1080, defaultY: -970, scale: 0.92, draggable: true, attractCatId: 'cat_caramel', styles: make3Styles('furn_bakery_case') },
    { id: 'furn_oven', name: '猫咪烘焙烤箱', zone: 'bakery', width: 190, height: 210, cost: 235, defaultX: -1295, defaultY: -975, scale: 0.86, draggable: true, styles: make3Styles('furn_oven') },
    { id: 'furn_bakery_sign', name: '甜甜圈招牌灯', zone: 'bakery', width: 170, height: 120, cost: 265, defaultX: -1080, defaultY: -665, scale: 0.9, draggable: false, styles: make3Styles('furn_bakery_sign') },
    { id: 'furn_tea_table', name: '马卡龙茶桌', zone: 'bakery', width: 220, height: 155, cost: 295, defaultX: -1030, defaultY: -1170, scale: 0.94, draggable: true, attractCatId: 'cat_matcha', styles: make3Styles('furn_tea_table') },
    { id: 'furn_cake_stand', name: '三层甜品塔', zone: 'bakery', width: 160, height: 185, cost: 330, defaultX: -865, defaultY: -1005, scale: 0.85, draggable: true, styles: make3Styles('furn_cake_stand') },

    // ===== ZONE 3: 午后猫咖馆 (Center: -360, 0) — 5 pieces (350 ~ 485 fish) =====
    { id: 'furn_coffee_bar', name: '手冲咖啡吧台', zone: 'cafe', width: 280, height: 165, cost: 350, defaultX: -370, defaultY: -95, scale: 0.92, draggable: true, attractCatId: 'cat_latte', styles: make3Styles('furn_coffee_bar') },
    { id: 'furn_cafe_rug', name: '复古猫咖地毯', zone: 'cafe', width: 280, height: 115, cost: 380, defaultX: -350, defaultY: -295, scale: 0.92, draggable: true, styles: make3Styles('furn_cafe_rug') },
    { id: 'furn_vinyl', name: '黑胶唱片机', zone: 'cafe', width: 160, height: 180, cost: 415, defaultX: -565, defaultY: -255, scale: 0.86, draggable: true, styles: make3Styles('furn_vinyl') },
    { id: 'furn_sofa', name: '复古懒人沙发', zone: 'cafe', width: 240, height: 155, cost: 450, defaultX: -250, defaultY: -265, scale: 0.92, draggable: true, attractCatId: 'cat_tuxedo', styles: make3Styles('furn_sofa') },
    { id: 'furn_bookwall', name: '落地猫咪书墙', zone: 'cafe', width: 200, height: 235, cost: 485, defaultX: -135, defaultY: -70, scale: 0.85, draggable: true, styles: make3Styles('furn_bookwall') },

    // ===== ZONE 4: 星空花园露台 (Center: -1080, 0) — 5 pieces (490 ~ 640 fish) =====
    { id: 'furn_fairy_lantern', name: '星月暖光挂灯', zone: 'terrace', width: 150, height: 160, cost: 490, defaultX: -1080, defaultY: 215, scale: 0.88, draggable: false, styles: make3Styles('furn_fairy_lantern') },
    { id: 'furn_swing', name: '猫咪吊篮秋千', zone: 'terrace', width: 210, height: 220, cost: 525, defaultX: -1270, defaultY: -110, scale: 0.86, draggable: true, styles: make3Styles('furn_swing') },
    { id: 'furn_fountain', name: '锦鲤小喷泉', zone: 'terrace', width: 220, height: 175, cost: 560, defaultX: -1120, defaultY: -295, scale: 0.9, draggable: true, attractCatId: 'cat_tabby', styles: make3Styles('furn_fountain') },
    { id: 'furn_greenhouse', name: '阳光迷你花房', zone: 'terrace', width: 210, height: 215, cost: 600, defaultX: -880, defaultY: -95, scale: 0.84, draggable: true, styles: make3Styles('furn_greenhouse') },
    { id: 'furn_tent', name: '星空露营帐篷', zone: 'terrace', width: 230, height: 200, cost: 640, defaultX: -905, defaultY: -295, scale: 0.88, draggable: true, attractCatId: 'cat_starlight', styles: make3Styles('furn_tent') },

    // ===== ZONE 5: 和风猫咪温泉屋 (Center: +360, 0) — 5 pieces (650 ~ 825 fish) =====
    { id: 'furn_onsen_pool', name: '樱花温泉汤池', zone: 'onsen', width: 270, height: 185, cost: 650, defaultX: 330, defaultY: -105, scale: 0.94, draggable: true, attractCatId: 'cat_sakura', styles: make3Styles('furn_onsen_pool') },
    { id: 'furn_sakura_lantern', name: '和风樱花灯笼', zone: 'onsen', width: 150, height: 175, cost: 690, defaultX: 360, defaultY: 215, scale: 0.88, draggable: false, styles: make3Styles('furn_sakura_lantern') },
    { id: 'furn_wooden_tub', name: '桧木泡澡桶', zone: 'onsen', width: 190, height: 165, cost: 735, defaultX: 160, defaultY: -275, scale: 0.88, draggable: true, styles: make3Styles('furn_wooden_tub') },
    { id: 'furn_tatami', name: '和风榻榻米茶席', zone: 'onsen', width: 240, height: 150, cost: 780, defaultX: 470, defaultY: -275, scale: 0.92, draggable: true, attractCatId: 'cat_shiba_cat', styles: make3Styles('furn_tatami') },
    { id: 'furn_bonsai', name: '招财松竹盆景', zone: 'onsen', width: 160, height: 195, cost: 825, defaultX: 575, defaultY: -80, scale: 0.85, draggable: true, styles: make3Styles('furn_bonsai') },

    // ===== ZONE 6: 梦幻猫咪游乐花园 (Center: +360, -920) — 4 pieces (840 ~ 990 fish) =====
    { id: 'furn_ferris_tower', name: '摩天轮猫爬塔', zone: 'playground', width: 220, height: 260, cost: 840, defaultX: 165, defaultY: -970, scale: 0.86, draggable: true, attractCatId: 'cat_golden', styles: make3Styles('furn_ferris_tower') },
    { id: 'furn_splash_pool', name: '小鱼干喷水池', zone: 'playground', width: 240, height: 165, cost: 890, defaultX: 360, defaultY: -1165, scale: 0.92, draggable: true, styles: make3Styles('furn_splash_pool') },
    { id: 'furn_rainbow_slide', name: '彩虹猫咪滑梯', zone: 'playground', width: 240, height: 190, cost: 940, defaultX: 360, defaultY: -965, scale: 0.88, draggable: true, styles: make3Styles('furn_rainbow_slide') },
    { id: 'furn_carousel_bed', name: '旋转木马猫窝', zone: 'playground', width: 230, height: 200, cost: 990, defaultX: 560, defaultY: -1005, scale: 0.88, draggable: true, attractCatId: 'cat_mint', styles: make3Styles('furn_carousel_bed') },

    // ===== ZONE 7: 鲜花暖房 (Center: +1080, -920) — 5 pieces (980 ~ 1200 fish) =====
    { id: 'furn_flower_counter', name: '花艺工作台', zone: 'flower_shop', width: 260, height: 170, cost: 980, defaultX: 1080, defaultY: -985, scale: 0.92, draggable: true, styles: make3Styles('furn_flower_counter') },
    { id: 'furn_rose_arch', name: '玫瑰花架拱门', zone: 'flower_shop', width: 220, height: 230, cost: 1030, defaultX: 870, defaultY: -960, scale: 0.88, draggable: true, attractCatId: 'cat_rose', styles: make3Styles('furn_rose_arch') },
    { id: 'furn_flower_cart', name: '复古鲜花推车', zone: 'flower_shop', width: 240, height: 180, cost: 1080, defaultX: 1265, defaultY: -1125, scale: 0.9, draggable: true, styles: make3Styles('furn_flower_cart') },
    { id: 'furn_wreath_lamp', name: '花环吊灯', zone: 'flower_shop', width: 160, height: 160, cost: 1140, defaultX: 1080, defaultY: -660, scale: 0.88, draggable: false, styles: make3Styles('furn_wreath_lamp') },
    { id: 'furn_birdbath', name: '花园沐浴喷泉', zone: 'flower_shop', width: 200, height: 175, cost: 1200, defaultX: 935, defaultY: -1155, scale: 0.9, draggable: true, styles: make3Styles('furn_birdbath') },

    // ===== ZONE 8: 魔法书屋 (Center: +1080, 0) — 5 pieces (1160 ~ 1400 fish) =====
    { id: 'furn_arch_bookcase', name: '拱形魔法书柜', zone: 'library', width: 200, height: 240, cost: 1160, defaultX: 865, defaultY: -75, scale: 0.86, draggable: true, styles: make3Styles('furn_arch_bookcase') },
    { id: 'furn_fireplace', name: '暖冬猫耳壁炉', zone: 'library', width: 220, height: 200, cost: 1220, defaultX: 1080, defaultY: -85, scale: 0.92, draggable: true, attractCatId: 'cat_owl', styles: make3Styles('furn_fireplace') },
    { id: 'furn_reading_desk', name: '橡木阅读书桌', zone: 'library', width: 250, height: 170, cost: 1280, defaultX: 1065, defaultY: -275, scale: 0.92, draggable: true, styles: make3Styles('furn_reading_desk') },
    { id: 'furn_globe_stand', name: '复古地球仪架', zone: 'library', width: 160, height: 185, cost: 1340, defaultX: 1295, defaultY: -110, scale: 0.88, draggable: true, styles: make3Styles('furn_globe_stand') },
    { id: 'furn_stained_lamp', name: '彩绘玻璃吊灯', zone: 'library', width: 150, height: 150, cost: 1400, defaultX: 1080, defaultY: 220, scale: 0.9, draggable: false, styles: make3Styles('furn_stained_lamp') },

    // ===== ZONE 9: 音乐琴房 (Center: -1080, +920) — 5 pieces (1380 ~ 1650 fish) =====
    { id: 'furn_grand_piano', name: '奶油三角钢琴', zone: 'music_room', width: 270, height: 200, cost: 1380, defaultX: -1080, defaultY: 820, scale: 0.94, draggable: true, attractCatId: 'cat_melody', styles: make3Styles('furn_grand_piano') },
    { id: 'furn_cello_stand', name: '古典大提琴架', zone: 'music_room', width: 160, height: 205, cost: 1440, defaultX: -1290, defaultY: 830, scale: 0.88, draggable: true, styles: make3Styles('furn_cello_stand') },
    { id: 'furn_velvet_chair', name: '天鹅绒听音椅', zone: 'music_room', width: 190, height: 165, cost: 1510, defaultX: -1150, defaultY: 635, scale: 0.92, draggable: true, styles: make3Styles('furn_velvet_chair') },
    { id: 'furn_music_lamp', name: '音符霓虹灯饰', zone: 'music_room', width: 180, height: 125, cost: 1580, defaultX: -1080, defaultY: 1145, scale: 0.9, draggable: false, styles: make3Styles('furn_music_lamp') },
    { id: 'furn_phonograph', name: '留声机八音盒', zone: 'music_room', width: 180, height: 180, cost: 1650, defaultX: -875, defaultY: 690, scale: 0.88, draggable: true, styles: make3Styles('furn_phonograph') },

    // ===== ZONE 10: 奶油画室 (Center: -360, +920) — 5 pieces (1600 ~ 1920 fish) =====
    { id: 'furn_art_easel', name: '实木猫咪画架', zone: 'art_studio', width: 200, height: 228, cost: 1600, defaultX: -365, defaultY: 820, scale: 0.9, draggable: true, attractCatId: 'cat_palette', styles: make3Styles('furn_art_easel') },
    { id: 'furn_paint_cart', name: '颜料彩虹推车', zone: 'art_studio', width: 200, height: 180, cost: 1680, defaultX: -545, defaultY: 660, scale: 0.9, draggable: true, styles: make3Styles('furn_paint_cart') },
    { id: 'furn_cat_statue', name: '石膏猫雕塑台', zone: 'art_studio', width: 180, height: 212, cost: 1760, defaultX: -565, defaultY: 835, scale: 0.88, draggable: true, styles: make3Styles('furn_cat_statue') },
    { id: 'furn_gallery_rack', name: '油画作品展示架', zone: 'art_studio', width: 230, height: 192, cost: 1840, defaultX: -165, defaultY: 790, scale: 0.9, draggable: true, styles: make3Styles('furn_gallery_rack') },
    { id: 'furn_skylight_lamp', name: '画室轨道射灯', zone: 'art_studio', width: 180, height: 115, cost: 1920, defaultX: -360, defaultY: 1155, scale: 0.92, draggable: false, styles: make3Styles('furn_skylight_lamp') },

    // ===== ZONE 11: 星空影院 (Center: +360, +920) — 5 pieces (1880 ~ 2240 fish) =====
    { id: 'furn_cinema_screen', name: '巨幕放映银幕', zone: 'cinema', width: 280, height: 186, cost: 1880, defaultX: 360, defaultY: 1020, scale: 0.96, draggable: false, styles: make3Styles('furn_cinema_screen') },
    { id: 'furn_popcorn_cart', name: '焦糖爆米花车', zone: 'cinema', width: 200, height: 196, cost: 1960, defaultX: 155, defaultY: 815, scale: 0.88, draggable: true, styles: make3Styles('furn_popcorn_cart') },
    { id: 'furn_star_rug', name: '星光影院地毯', zone: 'cinema', width: 280, height: 120, cost: 2050, defaultX: 360, defaultY: 640, scale: 0.94, draggable: true, styles: make3Styles('furn_star_rug') },
    { id: 'furn_cinema_sofa', name: '双人影院卡座', zone: 'cinema', width: 250, height: 160, cost: 2140, defaultX: 430, defaultY: 745, scale: 0.92, draggable: true, attractCatId: 'cat_popcorn', styles: make3Styles('furn_cinema_sofa') },
    { id: 'furn_film_lamp', name: '胶片放映吊灯', zone: 'cinema', width: 150, height: 145, cost: 2240, defaultX: 565, defaultY: 1145, scale: 0.9, draggable: false, styles: make3Styles('furn_film_lamp') },

    // ===== ZONE 12: 观星阁楼 (Center: +1080, +920) — 5 pieces (2180 ~ 2620 fish) =====
    { id: 'furn_telescope', name: '黄铜天文望远镜', zone: 'observatory', width: 220, height: 216, cost: 2180, defaultX: 890, defaultY: 820, scale: 0.92, draggable: true, attractCatId: 'cat_cosmos', styles: make3Styles('furn_telescope') },
    { id: 'furn_orrery_lamp', name: '星象仪吊灯', zone: 'observatory', width: 160, height: 155, cost: 2280, defaultX: 1080, defaultY: 1145, scale: 0.92, draggable: false, styles: make3Styles('furn_orrery_lamp') },
    { id: 'furn_star_table', name: '星盘占星茶桌', zone: 'observatory', width: 220, height: 160, cost: 2380, defaultX: 1255, defaultY: 810, scale: 0.9, draggable: true, styles: make3Styles('furn_star_table') },
    { id: 'furn_cloud_bed', name: '星云月亮猫窝', zone: 'observatory', width: 240, height: 158, cost: 2490, defaultX: 935, defaultY: 635, scale: 0.92, draggable: true, styles: make3Styles('furn_cloud_bed') },
    { id: 'furn_crystal_pool', name: '星辉水晶许愿池', zone: 'observatory', width: 250, height: 166, cost: 2620, defaultX: 1215, defaultY: 645, scale: 0.94, draggable: true, styles: make3Styles('furn_crystal_pool') },
];

// Painted contact coordinates stay in the original local space. Each entry
// supplies a uniform art multiplier and the recommended room-relative centre.
// The shop has its own responsive slots in FurnishedShop.
const ROOM_LAYOUT: Record<string, [number, number, number]> = {
    furn_bakery_case: [1.12, 8, -54], furn_oven: [1.1, -220, -49], furn_bakery_sign: [1.06, 0, 255], furn_tea_table: [1.02, 42, -253], furn_cake_stand: [0.74, 222, -92],
    furn_coffee_bar: [1.21, -38, -68], furn_cafe_rug: [1.17, -8, -286], furn_vinyl: [0.81, -231, -259], furn_sofa: [1.06, 113, -264], furn_bookwall: [1.18, 222, -47],
    furn_fairy_lantern: [0.92, 0, 215], furn_swing: [1.13, -177, -108], furn_fountain: [0.91, -53, -294], furn_greenhouse: [0.91, 210, -82], furn_tent: [1.1, 190, -281],
    furn_onsen_pool: [1.23, -48, -69], furn_sakura_lantern: [0.92, 0, 215], furn_wooden_tub: [1.01, -205, -266], furn_tatami: [1.07, 94, -271], furn_bonsai: [0.84, 223, -96],
    furn_ferris_tower: [1.24, -218, -24], furn_splash_pool: [1.09, -16, -257], furn_rainbow_slide: [1.13, 8, -57], furn_carousel_bed: [0.98, 218, -112],
    furn_flower_counter: [1.16, 35, -56], furn_rose_arch: [1.13, -213, -33], furn_flower_cart: [0.92, 193, -218], furn_wreath_lamp: [0.93, 0, 260], furn_birdbath: [0.98, -144, -245],
    furn_arch_bookcase: [1.25, -220, -37], furn_fireplace: [1.13, -4, -66], furn_reading_desk: [1.12, -25, -267], furn_globe_stand: [0.8, 228, -100], furn_stained_lamp: [0.96, 0, 220],
    furn_grand_piano: [1.25, 30, -62], furn_cello_stand: [1.04, -223, -85], furn_velvet_chair: [1.04, -96, -274], furn_music_lamp: [0.95, 0, 225], furn_phonograph: [0.8, 219, -244],
    furn_art_easel: [1.19, -15, -66], furn_paint_cart: [0.94, -197, -253], furn_cat_statue: [0.83, -226, -94], furn_gallery_rack: [0.96, 212, -115], furn_skylight_lamp: [1.05, 0, 235],
    furn_cinema_screen: [1.45, 0, 98], furn_popcorn_cart: [0.95, -222, -124], furn_star_rug: [1.19, 20, -282], furn_cinema_sofa: [1.08, 68, -166], furn_film_lamp: [0.86, 254, 225],
    furn_telescope: [1.24, -171, -56], furn_orrery_lamp: [0.94, 0, 225], furn_star_table: [0.92, 189, -104], furn_cloud_bed: [1.04, -147, -283], furn_crystal_pool: [0.93, 151, -273],
};

export function roomScale(id: string): number {
    return ROOM_LAYOUT[id]?.[0] ?? 1;
}

for (const piece of FURNITURE_LIST) {
    const layout = ROOM_LAYOUT[piece.id];
    if (!layout) continue;
    const zone = MANOR_ZONES.find(z => z.id === piece.zone)!;
    piece.scale *= layout[0];
    piece.defaultX = zone.centerX + layout[1];
    piece.defaultY = zone.centerY + layout[2];
}

// ==================== NON-FURNITURE EXPANSION CONTENT ====================
export const CAT_HATS: CatHatDef[] = [
    { id: 'hat_beret', name: '甜心贝雷帽', texture: 'textures/wardrobe/hat_beret', cost: 140, bonusDesc: '佩戴猫咪离线产鱼干 +20%', offsetY: 46 },
    { id: 'hat_flower', name: '森系小花环', texture: 'textures/wardrobe/hat_flower', cost: 190, bonusDesc: '佩戴猫咪离线产鱼干 +20%', offsetY: 42 },
    { id: 'hat_chef', name: '烘焙主厨帽', texture: 'textures/wardrobe/hat_chef', cost: 260, bonusDesc: '佩戴猫咪离线产鱼干 +20%', offsetY: 50 },
    { id: 'hat_shades', name: '酷喵墨镜', texture: 'textures/wardrobe/hat_shades', cost: 320, bonusDesc: '佩戴猫咪离线产鱼干 +20%', offsetY: 16 },
    { id: 'hat_crown', name: '黄金小皇冠', texture: 'textures/wardrobe/hat_crown', cost: 450, bonusDesc: '佩戴猫咪离线产鱼干 +20%', offsetY: 48 },
    { id: 'hat_wizard', name: '星夜魔法帽', texture: 'textures/wardrobe/hat_wizard', cost: 580, bonusDesc: '佩戴猫咪离线产鱼干 +20%', offsetY: 52 },
];

export const ROOM_THEMES: RoomThemeDef[] = [
    { id: 'theme_morning', name: '晨光奶油（默认）', desc: '柔和清晨暖阳光感', cost: 0, overlayHex: '#FFFFFF', overlayAlpha: 0, bgHex: '#F3E3CF' },
    { id: 'theme_sakura', name: '樱花微醺滤镜', desc: '全庄园笼罩粉色花瓣浪漫氛围', cost: 280, overlayHex: '#FFB6C8', overlayAlpha: 38, bgHex: '#F7DFEA' },
    { id: 'theme_sunset', name: '焦糖落日余晖', desc: '金色琥珀午后暖阳色调', cost: 460, overlayHex: '#FFB464', overlayAlpha: 42, bgHex: '#F2D8BA' },
    { id: 'theme_starlight', name: '梦境星夜氛围', desc: '静谧紫罗兰治愈助眠夜色', cost: 680, overlayHex: '#7A68C8', overlayAlpha: 48, bgHex: '#DED7F0' },
];

export const GARDEN_CROPS: GardenCropDef[] = [
    { id: 'crop_catnip', name: '新鲜猫薄荷', texture: 'textures/garden/wish_crop_catnip', seedCost: 20, levelsToGrow: 1, rewardFish: 55 },
    { id: 'crop_berry', name: '奶油大草莓', texture: 'textures/garden/wish_crop_berry', seedCost: 45, levelsToGrow: 2, rewardFish: 115, rewardProp: 'undo' },
    { id: 'crop_sunflower', name: '阳光向日葵', texture: 'textures/garden/wish_crop_sunflower', seedCost: 80, levelsToGrow: 3, rewardFish: 195, rewardProp: 'shuffle' },
    { id: 'crop_starflower', name: '奇迹星愿花', texture: 'textures/garden/wish_crop_starflower', seedCost: 130, levelsToGrow: 4, rewardFish: 310, rewardProp: 'magnet' },
];

export const DAILY_TASKS: DailyTaskDef[] = [
    { id: 'task_pet_5', title: '摸摸猫咪 5 次', metric: 'pets', target: 5, rewardFish: 45 },
    { id: 'task_match_10', title: '打包 10 组商品', metric: 'matches', target: 10, rewardFish: 65, rewardProp: 'undo' },
    { id: 'task_wish_2', title: '完成 2 个猫咪心愿', metric: 'wishes', target: 2, rewardFish: 75, rewardProp: 'shuffle' },
    { id: 'task_gacha_1', title: '扭蛋 1 次', metric: 'gacha', target: 1, rewardFish: 85, rewardProp: 'magnet' },
    { id: 'task_harvest_1', title: '收获 1 株植物', metric: 'harvests', target: 1, rewardFish: 65, rewardProp: 'shuffle' },
    { id: 'task_furn_4', title: '添置 4 件家具，开放烘焙坊', metric: 'furniture', target: 4, rewardFish: 110, rewardProp: 'magnet' },
    { id: 'task_hat_1', title: '买 1 顶猫咪头饰', metric: 'hats', target: 1, rewardFish: 80 },
    { id: 'task_lvl_10', title: '通关 10 个关卡', metric: 'levels', target: 10, rewardFish: 180, rewardProp: 'extraSlot' },
];

// ==================== v4 TACTICAL LEVEL BUFFS (3-CHOOSE-1) ====================
export const LEVEL_BUFFS: LevelBuffDef[] = [
    { id: 'fever_master', icon: 'textures/ui/icon_star', name: '狂欢大师', desc: '每组充能 50%，狂欢 11 秒', colorHex: '#FFD2B4' },
    { id: 'vip_gold', icon: 'textures/wardrobe/hat_crown', name: '贵宾小费', desc: 'VIP 单 24 鱼干起，连单更多', colorHex: '#FFE49C' },
    { id: 'golden_feast', icon: 'textures/shopHome/fish', name: '黄金特供', desc: '多 2 种黄金商品，每组 +10 鱼干', colorHex: '#FFF0B4' },
    { id: 'gentle_paw', icon: 'textures/shopHome/cat', name: '温柔安抚', desc: '捣乱间隔翻倍，摸头 +5 鱼干', colorHex: '#FFD6E0' },
    { id: 'extra_time', icon: 'textures/walldecor/wall_clock', name: '悠闲营业', desc: '加时 35 秒，连击时间更宽裕', colorHex: '#CDEEDB' },
    { id: 'open_luck', icon: 'textures/a5/goods_gift_box', name: '开门大吉', desc: '开局清 1 组，解 1 处胶带或锁', colorHex: '#FFE1C2' },
];

// ==================== v4 PER-ROOM WALLPAPER & FLOOR FINISHES ====================
export const ROOM_WALL_STYLES: RoomFinishStyleDef[] = [
    { id: 'default', name: '原装经典壁纸', cost: 0, primaryHex: '#FFFFFF', secondaryHex: '#FFFFFF', pattern: 'none' },
    { id: 'sweet_pink', name: '甜心樱粉条纹', cost: 90, primaryHex: '#FFE0EA', secondaryHex: '#FFD0DF', pattern: 'stripe' },
    { id: 'forest_mint', name: '森系薄荷格纹', cost: 110, primaryHex: '#D8EFE0', secondaryHex: '#C4E4D0', pattern: 'checker' },
    { id: 'vintage_gold', name: '暖金奶油菱格', cost: 135, primaryHex: '#FBEBC8', secondaryHex: '#F3DCAC', pattern: 'diamond' },
];

export const ROOM_FLOOR_STYLES: RoomFinishStyleDef[] = [
    { id: 'default', name: '原装经典地板', cost: 0, primaryHex: '#FFFFFF', secondaryHex: '#FFFFFF', pattern: 'none' },
    { id: 'cream_tile', name: '奶油棋盘拼砖', cost: 95, primaryHex: '#FBF0DC', secondaryHex: '#ECD5B4', pattern: 'checker' },
    { id: 'honey_wood', name: '焦糖暖木拼板', cost: 115, primaryHex: '#DFB384', secondaryHex: '#CC9A68', pattern: 'stripe' },
    { id: 'rose_plush', name: '柔粉花韵地坪', cost: 140, primaryHex: '#F7D8DF', secondaryHex: '#ECC2CC', pattern: 'plush' },
];

// ==================== v4 COLLECTIBLE GACHA WALL HANGINGS (shifted dx=-360, dy=-460) ====================
export const WALL_DECORS: WallDecorDef[] = [
    { id: 'wall_bell', name: '招财金铃挂饰', zone: 'shop', texture: 'textures/garden/wish_wall_bell', width: 78, height: 78, x: -605, y: -690, desc: '挂在【杂货铺】墙头，带来满满财运~' },
    { id: 'wall_clock', name: '猫耳复古挂钟', zone: 'bakery', texture: 'textures/garden/wish_wall_clock', width: 82, height: 82, x: -840, y: -685, desc: '挂在【烘焙坊】墙面，精准记录出炉时间！' },
    { id: 'wall_frame', name: '猫咪全家福画框', zone: 'cafe', texture: 'textures/garden/wish_wall_frame', width: 100, height: 84, x: -595, y: 230, desc: '挂在【猫咖馆】墙面，定格最温馨笑容~' },
    { id: 'wall_dreamcatcher', name: '星月捕梦网', zone: 'terrace', texture: 'textures/garden/wish_wall_dreamcatcher', width: 78, height: 94, x: -855, y: 235, desc: '挂在【星空露台】护栏上方，守护甜梦~' },
    { id: 'wall_windchime', name: '樱花玻璃风铃', zone: 'onsen', texture: 'textures/garden/wish_wall_windchime', width: 76, height: 92, x: 118, y: 230, desc: '挂在【温泉屋】窗边，晚风吹来叮咚作响~' },
    { id: 'wall_bunting', name: '彩虹派对挂旗', zone: 'playground', texture: 'textures/garden/wish_wall_bunting', width: 186, height: 72, x: 360, y: -580, desc: '挂在【游乐花园】彩虹下，天天都是派对日！' },
];

// Chest IDs are permanent v3 save keys. Only requiredFurniture sets the threshold.
export const MILESTONE_CHESTS: MilestoneChestDef[] = [
    { id: 'chest_4', requiredFurniture: 4, title: '烘焙坊开业礼盒', rewardFish: 100, rewardMagnet: 1, rewardExtraSlot: 1 },
    { id: 'chest_9', requiredFurniture: 9, title: '猫咖馆落成宝箱', rewardFish: 160, rewardMagnet: 1, rewardExtraSlot: 1 },
    { id: 'chest_14', requiredFurniture: 14, title: '星空露台尊享礼盒', rewardFish: 220, rewardMagnet: 2, rewardExtraSlot: 1 },
    { id: 'chest_19', requiredFurniture: 19, title: '和风温泉开业宝箱', rewardFish: 290, rewardMagnet: 2, rewardExtraSlot: 2 },
    { id: 'chest_24', requiredFurniture: 23, title: '游乐花园盛典宝箱', rewardFish: 360, rewardMagnet: 2, rewardExtraSlot: 2 },
    { id: 'chest_29', requiredFurniture: 28, title: '鲜花暖房花神礼盒', rewardFish: 440, rewardMagnet: 3, rewardExtraSlot: 2 },
    { id: 'chest_34', requiredFurniture: 31, title: '魔法书屋典藏宝箱', rewardFish: 530, rewardMagnet: 3, rewardExtraSlot: 2 },
    { id: 'chest_39', requiredFurniture: 34, title: '音乐琴房金曲宝箱', rewardFish: 640, rewardMagnet: 3, rewardExtraSlot: 3 },
    { id: 'chest_44', requiredFurniture: 37, title: '奶油画室艺术宝箱', rewardFish: 760, rewardMagnet: 4, rewardExtraSlot: 3 },
    { id: 'chest_49', requiredFurniture: 41, title: '星空影院首映宝箱', rewardFish: 900, rewardMagnet: 4, rewardExtraSlot: 3 },
    { id: 'chest_54', requiredFurniture: 45, title: '观星阁楼银河宝箱', rewardFish: 1100, rewardMagnet: 5, rewardExtraSlot: 4 },
    { id: 'chest_60', requiredFurniture: 60, title: '传奇12区满级庄园大宝箱', rewardFish: 1600, rewardMagnet: 6, rewardExtraSlot: 6 },
];

// ==================== v6.5 CHAPTER GAMEPLAY THEME SKINS (4 THEMES) ====================
export const CHAPTER_THEMES: ChapterThemeDef[] = [
    {
        id: 'shop',
        name: '奶油杂货铺',
        bgTexture: 'textures/shop/bg_gameplay',
        cabinetHex: '#E0B286',
        cabinetInnerHex: '#BC8A5E',
        slotBgHex: '#F8E8CE',
        plankHex: '#E0B286',
    },
    {
        id: 'bakery',
        name: '焦糖烘焙坊',
        bgTexture: 'textures/shop/bg_gameplay_bakery',
        cabinetHex: '#F4B4C4',
        cabinetInnerHex: '#D88EA2',
        slotBgHex: '#FFF0F4',
        plankHex: '#F6C2D0',
    },
    {
        id: 'cafe',
        name: '午后猫咖馆',
        bgTexture: 'textures/shop/bg_gameplay_cafe',
        cabinetHex: '#9EC4A6',
        cabinetInnerHex: '#6F997B',
        slotBgHex: '#EEF7F0',
        plankHex: '#B2D4B8',
    },
    {
        id: 'onsen',
        name: '樱花温泉屋',
        bgTexture: 'textures/shop/bg_gameplay_onsen',
        cabinetHex: '#E6BEA2',
        cabinetInnerHex: '#BE8978',
        slotBgHex: '#FFF4EE',
        plankHex: '#F4B6C4',
    },
];

// Artwork follows the activity title without changing chapter or unlock data.
interface StageArt {
    backdrop: string;
    flowerShop?: boolean;
    library?: boolean;
    music?: boolean;
    studio?: boolean;
    cinema?: boolean;
    observatory?: boolean;
    shelf?: {
        cubby: string; name: string; frame: string; inset: string;
        goods?: Partial<Record<string, Pick<ItemDef, 'texture' | 'name'>>>;
    };
    box?: { liner: string; lid: string; silk?: boolean };
    service?: 'tea' | 'fair' | 'rose' | 'library' | 'music' | 'studio' | 'cinema' | 'observatory';
    rainbowCake?: boolean;
}

const ROSE_ROOM = { backdrop: 'textures/a6/stage', flowerShop: true };
const READING_ROOM = { backdrop: 'textures/a6/library/stage', library: true };
const MUSIC_ROOM = { backdrop: 'textures/a6/music/stage', music: true };
const OBSERVATORY = { backdrop: 'textures/a6/observatory/stage', observatory: true };
const CINEMA = { backdrop: 'textures/a6/cinema/stage', cinema: true };
const ART_STUDIO = { backdrop: 'textures/a6/studio/stage', studio: true };
const STAGE_ART: Partial<Record<number, StageArt>> = {
    16: { backdrop: 'textures/a2/bakery',
        shelf: { cubby: 'textures/a5/wheat', name: '焦糖烘焙坊', frame: '#EFA99C', inset: '#BE7355' } },
    17: { backdrop: 'textures/a2/cafe',
        shelf: { cubby: 'textures/a5/walnut', name: '午后猫咖馆', frame: '#97BEA3', inset: '#657F68' } },
    18: { backdrop: 'textures/a5/twilight', box: { liner: 'textures/a5/chiller', lid: 'textures/a5/sealed' } },
    19: { backdrop: 'textures/a5/spring', service: 'tea' },
    20: { backdrop: 'textures/a5/market',
        shelf: { cubby: 'textures/a5/festival', name: '露台周末集市', frame: '#F6C364', inset: '#589E9A' } },
    21: { backdrop: 'textures/a5/spring' },
    22: { backdrop: 'textures/a5/bathhouse',
        shelf: { cubby: 'textures/a5/cedar', name: '樱花温泉屋', frame: '#F3B597', inset: '#AB5F4B',
            goods: {
                cushion: { name: '樱花毛巾', texture: 'textures/a5/towels' },
                yarn_ball: { name: '花瓣浴球', texture: 'textures/a5/bathball' },
                coffee_pot: { name: '桧木浴桶', texture: 'textures/a5/pail' },
            } } },
    23: { backdrop: 'textures/a5/bathhouse',
        box: { liner: 'textures/a5/hinoki', lid: 'textures/a5/furoshiki', silk: true } },
    24: { backdrop: 'textures/a5/picnic',
        shelf: { cubby: 'textures/a5/gingham', name: '星空野餐露台', frame: '#E8B56E', inset: '#514F77',
            goods: {
                gift_box: { name: '野餐篮', texture: 'textures/a5/basket' },
                milk: { name: '柠檬汽水', texture: 'textures/a5/lemon' },
                matcha_cake: { name: '竹叶饭团', texture: 'textures/a5/rice' },
            } } },
    25: { backdrop: 'textures/a5/glasshouse' },
    26: { backdrop: 'textures/a5/fair', service: 'fair' },
    27: { backdrop: 'textures/a5/fair',
        shelf: { cubby: 'textures/a5/sky_shelf', name: '彩虹乐园', frame: '#92B9C8', inset: '#628698',
            goods: {
                yarn_ball: { name: '小风车', texture: 'textures/a5/windmill' },
                fish_bag: { name: '爆米花', texture: 'textures/a5/corn' },
                bell: { name: '蓝气球', texture: 'textures/a5/balloon' },
            } } },
    28: { backdrop: 'textures/a5/fair',
        box: { liner: 'textures/a5/fair_box', lid: 'textures/a5/fair_lid' } },
    29: { backdrop: 'textures/a5/fair',
        shelf: { cubby: 'textures/a5/leaf_shelf', name: '游乐花园', frame: '#ADC49A', inset: '#738964',
            goods: {
                plant: { name: '胡萝卜', texture: 'textures/a5/carrot' },
                cushion: { name: '兔子玩偶', texture: 'textures/a5/bunny' },
                matcha_cake: { name: '西瓜片', texture: 'textures/a5/melon' },
                pudding: { name: '星星饼干', texture: 'textures/a5/cookie' },
            } } },
    30: { backdrop: 'textures/a5/fair', rainbowCake: true },
    31: { ...ROSE_ROOM,
        shelf: { cubby: 'textures/a6/sage', name: '鲜花暖房', frame: '#A6BD91', inset: '#667D5A' } },
    32: { ...ROSE_ROOM,
        shelf: { cubby: 'textures/a6/blush', name: '玫瑰花茶礼盒', frame: '#EFA6A4', inset: '#A66C59' } },
    33: { ...ROSE_ROOM, box: { liner: 'textures/a6/liner', lid: 'textures/a6/lid' } },
    34: { ...ROSE_ROOM, service: 'rose' },
    35: ROSE_ROOM,
    36: { ...READING_ROOM,
        shelf: { cubby: 'textures/a6/library/oak', name: '魔法书屋', frame: '#D89B5B', inset: '#865033' } },
    37: { ...READING_ROOM, service: 'library' },
    38: { ...READING_ROOM, box: { liner: 'textures/a6/library/liner', lid: 'textures/a6/library/lid' } },
    39: { ...READING_ROOM,
        shelf: { cubby: 'textures/a6/library/teal', name: '月光藏书阁', frame: '#91AA94', inset: '#365E59' } },
    40: READING_ROOM,
    41: { ...MUSIC_ROOM,
        shelf: { cubby: 'textures/a6/music/ivory', name: '琴房乐谱架', frame: '#F1C584', inset: '#9F6552' } },
    42: { ...MUSIC_ROOM, service: 'music' },
    43: { ...MUSIC_ROOM, box: { liner: 'textures/a6/music/liner', lid: 'textures/a6/music/lid' } },
    44: { ...MUSIC_ROOM,
        shelf: { cubby: 'textures/a6/music/walnut', name: '黑胶唱片架', frame: '#C39064', inset: '#705054' } },
    45: MUSIC_ROOM,
    46: { ...ART_STUDIO,
        shelf: { cubby: 'textures/a6/studio/ivory', name: '画室颜料柜', frame: '#EAB378', inset: '#926246' } },
    47: { ...ART_STUDIO, service: 'studio' },
    48: { ...ART_STUDIO, box: { liner: 'textures/a6/studio/liner', lid: 'textures/a6/studio/lid' } },
    49: { ...ART_STUDIO,
        shelf: { cubby: 'textures/a6/studio/sage', name: '阳光画展', frame: '#AEC69A', inset: '#547E69' } },
    50: ART_STUDIO,
    51: { ...CINEMA,
        shelf: { cubby: 'textures/a6/cinema/stripe', name: '影院零食铺', frame: '#F5BE74', inset: '#A4443B' } },
    52: { ...CINEMA, service: 'cinema' },
    53: { ...CINEMA, box: { liner: 'textures/a6/cinema/liner', lid: 'textures/a6/cinema/lid' } },
    54: { ...CINEMA,
        shelf: { cubby: 'textures/a6/cinema/film', name: '影院胶片库', frame: '#E6B875', inset: '#58436E' } },
    55: CINEMA,
    56: { ...OBSERVATORY,
        shelf: { cubby: 'textures/furniture/furn_tent_s0', name: '阁楼星盘柜', frame: '#EAC17A', inset: '#88523D' } },
    57: { ...OBSERVATORY, service: 'observatory' },
    58: { ...OBSERVATORY, box: { liner: 'textures/a6/observatory/liner', lid: 'textures/a6/observatory/lid' } },
    59: { ...OBSERVATORY,
        shelf: { cubby: 'textures/a6/observatory/orbit', name: '银河盛典', frame: '#DAB364', inset: '#356575' } },
    60: OBSERVATORY,
};

// Keep the painting and the puzzle on the same rotation. Never substitute the
// fixed LevelDef at runtime: its grants and story triggers belong to that level.
const PACK_TEMPLATES = [18, 23, 28, 33, 38, 43, 48, 53, 58];
const ASMR_TEMPLATES = [3, 7, 11, 15, 21, 25];
// Two passes through the five menus. Reserve the star tea set for the biscuit
// menu, and the flower shop for tea (its fish-bag sprite is lavender).
const RUSH_SCENES = [17, 52, 34, 37, 57, 42, 26, 12, 19, 47];

export function stageTemplateId(level: LevelDef): number | undefined {
    if (level.isDailyChallenge) {
        return level.id === 9001 && level.mode === 'order_rush' ? 47 : undefined;
    }
    if (level.id <= LEVELS.length) return level.id;
    const round = Math.floor((level.id - 61) / 6);
    if (level.mode === 'packing') return PACK_TEMPLATES[round % PACK_TEMPLATES.length];
    if (level.mode === 'order_rush') return RUSH_SCENES[round % RUSH_SCENES.length];
    if (level.asmr) return ASMR_TEMPLATES[round % ASMR_TEMPLATES.length];
    return undefined; // Shelves already rotate their own painted cabinets.
}

export function stageArt(level: LevelDef): StageArt | undefined {
    const id = stageTemplateId(level);
    if (id === undefined) return undefined;
    if (level.mode === 'order_rush' && id === 17) return undefined; // Café backdrop only.
    return STAGE_ART[id];
}

// Presentation only. The shared item definitions still drive draws, scoring and later chapters.
const SMALL_GOODS: Record<string, ItemDef> = {};
for (const item of ITEMS) {
    SMALL_GOODS[item.id] = { ...item, texture: 'textures/a5/goods_' + item.id };
}

// Endless and daily shelves rotate chapter scenery, but keep the regular
// product names and materials (no fixed-stage towel or bathball substitutions).
export function rotatingShelfArt(theme: ChapterThemeDef) {
    const room = theme.id === 'bakery' ? STAGE_ART[16]
        : theme.id === 'cafe' ? STAGE_ART[17] : theme.id === 'onsen' ? STAGE_ART[22] : undefined;
    return {
        backdrop: room?.backdrop ?? 'textures/a2/store',
        cubby: room?.shelf?.cubby ?? 'textures/a2/cubby',
        frame: room?.shelf?.frame ?? theme.cabinetHex,
        inset: room?.shelf?.inset ?? theme.cabinetInnerHex,
        goods: SMALL_GOODS,
    };
}

// One set of silhouettes for shelf orders, cold storage and the tea counter.
const ROSE_GOODS: Record<string, ItemDef> = { ...SMALL_GOODS };
for (const [id, name, sprite, tintHex] of [
    ['plant', '玫瑰盆栽', 'plant', '#DB867D'],
    ['gift_box', '花艺礼盒', 'gift_box', '#9AC593'],
    ['candle', '花香蜡烛', 'candle', '#F5AD9A'],
    ['jam_jar', '花蜜罐', 'jam_jar', '#F6B548'],
    ['paw_cup', '玫瑰花茶', 'paw_cup', '#EAB486'],
    ['coffee_pot', '花茶壶', 'coffee_pot', '#9CCA89'],
    ['fish_bag', '薰衣草束', 'lavender', '#AC90CA'],
    ['pink_can', '草莓花挞', 'tart', '#FA9BA6'],
]) {
    ROSE_GOODS[id] = { ...ITEM_MAP[id], name, texture: 'textures/a6/' + sprite, tintHex };
}

// Shared silhouettes across the reading counter, shelving and the archive crate.
const LIBRARY_GOODS: Record<string, ItemDef> = { ...SMALL_GOODS };
for (const [id, name, tintHex] of [
    ['book', '月牙典藏卷', '#B55250'],
    ['cushion', '星绣读书枕', '#99AD78'],
    ['candle', '黄铜长烛台', '#FFE7AF'],
    ['coffee_pot', '红铜咖啡壶', '#BE7149'],
    ['paw_cup', '月牙热可可', '#AFBEDC'],
    ['jam_jar', '蜂蜜罐', '#F4B84A'],
    ['bell', '书签铃', '#EAB550'],
    ['pudding', '樱桃布丁', '#FFD780'],
]) {
    LIBRARY_GOODS[id] = { ...ITEM_MAP[id], name, texture: 'textures/a6/library/' + id, tintHex };
}

const MUSIC_GOODS: Record<string, ItemDef> = { ...SMALL_GOODS };
for (const [id, name, tintHex] of [
    ['book', '独奏总谱', '#65A9AE'],
    ['bell', '调音叉', '#89AFCA'],
    ['cushion', '绒面琴凳垫', '#DC8999'],
    ['candle', '琥珀琴灯', '#F8B869'],
    ['gift_box', '丝带琴谱盒', '#F599B3'],
    ['pink_can', '草莓音符杯糕', '#EE829C'],
    ['coffee_pot', '蓝瓷咖啡壶', '#85AFCE'],
    ['matcha_cake', '抹茶乐章蛋糕', '#9ABC60'],
    ['yarn_ball', '黑胶唱片', '#66556C'],
]) {
    MUSIC_GOODS[id] = { ...ITEM_MAP[id], name, texture: 'textures/a6/music/' + id, tintHex };
}

const STUDIO_GOODS: Record<string, ItemDef> = { ...SMALL_GOODS };
for (const [id, name, tintHex] of [
    ['gift_box', '调色盘', '#DE975E'],
    ['yarn_ball', '画笔组', '#DE8054'],
    ['book', '素描本', '#68B8AE'],
    ['jam_jar', '珊瑚红颜料', '#E26353'],
    ['plant', '静物盆', '#9EBF63'],
    ['milk', '洗笔瓶', '#89C9EB'],
    ['candle', '松节油', '#DB9648'],
    ['matcha_cake', '花园抹茶糕', '#96BE74'],
    ['pudding', '樱桃布丁', '#F9BD58'],
    ['coffee_pot', '雏菊咖啡壶', '#80B2D3'],
    ['tuna_can', '蓝莓挞', '#848DCB'],
    ['pink_can', '草莓马卡龙', '#F19FA5'],
]) {
    STUDIO_GOODS[id] = { ...ITEM_MAP[id], name, texture: 'textures/a6/studio/' + id, tintHex };
}

const CINEMA_GOODS: Record<string, ItemDef> = { ...SMALL_GOODS };
for (const [id, name, tintHex] of [
    ['pudding', '焦糖爆米花', '#F4B451'],
    ['fish_bag', '小鱼干桶', '#55BBAE'],
    ['pink_can', '草莓汽水', '#EC728C'],
    ['milk', '星星鲜奶', '#90CBED'],
    ['tuna_can', '金枪鱼三明治', '#EB995A'],
    ['paw_cup', '香芋奶昔', '#B296DF'],
    ['cushion', '3D眼镜', '#6D88C6'],
    ['matcha_cake', '抹茶卷', '#AACA73'],
    ['yarn_ball', '胶片盘', '#8495B7'],
    ['book', '金色电影票', '#F5B549'],
    ['bell', '场记板', '#787490'],
    ['gift_box', '星星抱枕', '#F3BF5C'],
]) {
    CINEMA_GOODS[id] = { ...ITEM_MAP[id], name, texture: 'textures/a6/cinema/' + id, tintHex };
}

const OBSERVATORY_GOODS: Record<string, ItemDef> = {};
for (const [id, name, tintHex] of [
    ['tuna_can', '黄铜镜筒', '#6CB9E9'],
    ['pink_can', '星光水晶', '#F48996'],
    ['yarn_ball', '紫罗兰星球', '#A489DD'],
    ['milk', '月光鲜奶', '#8DC9F0'],
    ['paw_cup', '星空夜茶', '#788BC8'],
    ['fish_bag', '小鱼饼干', '#EEA855'],
    ['matcha_cake', '星星抹茶糕', '#99C669'],
    ['plant', '星芽盆栽', '#A9CB74'],
    ['bell', '星象仪', '#6AC8C9'],
    ['cushion', '云朵枕', '#C7BDE8'],
    ['jam_jar', '蜜糖罐', '#F9B442'],
    ['coffee_pot', '银河茶壶', '#58BEB9'],
    ['candle', '星光烛', '#F9CE8F'],
    ['book', '星图册', '#7995D2'],
    ['pudding', '焦糖布丁', '#EE975C'],
    ['gift_box', '星愿礼盒', '#E994BF'],
]) {
    OBSERVATORY_GOODS[id] = { ...ITEM_MAP[id], name, texture: 'textures/a6/observatory/' + id, tintHex };
}

export function displayGoods(level: LevelDef, id: string): ItemDef {
    const art = stageArt(level);
    if (art?.observatory) return OBSERVATORY_GOODS[id];
    if (art?.cinema) return CINEMA_GOODS[id];
    // Keep the brush jar and paint off the tea counter.
    if (art?.studio) return art.service && (id === 'milk' || (id === 'jam_jar' && level.id > LEVELS.length))
        ? SMALL_GOODS[id] : STUDIO_GOODS[id];
    if (art?.music) return MUSIC_GOODS[id];
    if (art?.library) return LIBRARY_GOODS[id];
    if (art?.flowerShop) return ROSE_GOODS[id];
    return openingBackdrop(level) ? SMALL_GOODS[id] : ITEM_MAP[id];
}

export function openingBackdrop(level: LevelDef): string | null {
    const id = stageTemplateId(level);
    if (id === undefined || id < 1) return null;
    if (id > PARTY_LEVEL) return STAGE_ART[id]?.backdrop ?? null;
    return 'textures/a2/' + (id <= 6 ? 'store' : id <= 13 ? 'bakery' : 'cafe');
}

export function getChapterTheme(levelId: number): ChapterThemeDef {
    if (levelId >= 9000) {
        const dayIdx = (new Date().getDate() % 3) + 1;
        return CHAPTER_THEMES[dayIdx];
    }
    if (levelId <= 6) return CHAPTER_THEMES[0];
    if (levelId <= 13) return CHAPTER_THEMES[1];
    if (levelId <= 20) return CHAPTER_THEMES[2];
    if (levelId <= 30) return CHAPTER_THEMES[3];
    // L31~L60 & Endless rotate across all 4 lush chapter skins every 5 levels!
    const idx = Math.floor((levelId - 31) / 5) % CHAPTER_THEMES.length;
    return CHAPTER_THEMES[idx];
}

// ==================== v6/v7 SEVEN-DAY CHECK-IN & 10-LEVEL PROSPERITY TIERS ====================
export const SEVEN_DAY_REWARDS: SevenDayRewardDef[] = [
    { day: 1, title: '90 鱼干 · 5 钻石 · 魔法打包 ×1', fish: 90, gems: 5, stars: 0, prop: 'magnet', propCount: 1 },
    { day: 2, title: '120 鱼干 · 10 钻石 · 樱粉壁纸', fish: 120, gems: 10, stars: 0, freeFinish: { zoneId: 'shop', kind: 'wall', styleId: 'sweet_pink' } },
    { day: 3, title: '150 鱼干 · 10 钻石 · 收纳筐 ×2', fish: 150, gems: 10, stars: 0, prop: 'extraSlot', propCount: 2 },
    { day: 4, title: '80 鱼干 · 15 钻石 · 闯关星 ×3', fish: 80, gems: 15, stars: 3 },
    { day: 5, title: '220 鱼干 · 15 钻石 · 洗牌 ×2', fish: 220, gems: 15, stars: 0, prop: 'shuffle', propCount: 2 },
    { day: 6, title: '150 鱼干 · 20 钻石 · 闯关星 ×6', fish: 150, gems: 20, stars: 6 },
    { day: 7, title: '480 鱼干 · 30 钻石 · 闯关星 ×3 · 魔法打包 ×3', fish: 480, gems: 30, stars: 3, prop: 'magnet', propCount: 3 },
];

export const PROSPERITY_TIERS: ProsperityTierDef[] = [
    { level: 1, minScore: 0, title: '街角萌新店长', badgeIcon: 'textures/shopHome/garden' },
    { level: 2, minScore: 100, title: '奶油收纳达人', badgeIcon: 'textures/shopHome/chair' },
    { level: 3, minScore: 240, title: '焦糖甜品主理人', badgeIcon: 'textures/a5/goods_matcha_cake' },
    { level: 4, minScore: 420, title: '午后猫咖馆长', badgeIcon: 'textures/a5/goods_coffee_pot' },
    { level: 5, minScore: 640, title: '星空花园造梦师', badgeIcon: 'textures/ui/icon_star' },
    { level: 6, minScore: 880, title: '樱花温泉治愈师', badgeIcon: 'textures/furniture/furn_wooden_tub_s0' },
    { level: 7, minScore: 1140, title: '玫瑰花房守护者', badgeIcon: 'textures/a5/starflower' },
    { level: 8, minScore: 1440, title: '琴韵画室艺术家', badgeIcon: 'textures/a6/music/clef' },
    { level: 9, minScore: 1780, title: '星空影院大亨', badgeIcon: 'textures/furniture/furn_popcorn_cart_s0' },
    { level: 10, minScore: 2150, title: '传奇12区庄园主', badgeIcon: 'textures/wardrobe/hat_crown' },
];

export function getTodayDateKey(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    return `${y}-${m < 10 ? '0' : ''}${m}-${day < 10 ? '0' : ''}${day}`;
}

// The activity preview and settlement use the same base amounts, before play and manor bonuses.
export const DAILY_CHALLENGE_REWARDS = {
    first: { fish: 180, stars: 3, gems: 10 },
    replay: { fish: 45, stars: 0, gems: 0 },
} as const;

export function getDailyChallengeLevel(dateKey: string = getTodayDateKey()): LevelDef {
    let hash = 0;
    for (let i = 0; i < dateKey.length; i++) {
        hash = (hash * 31 + dateKey.charCodeAt(i)) % 997;
    }
    const isRush = hash % 2 === 1;
    if (isRush) {
        return {
            id: 9001,
            title: `今日挑战 · 黄金急单甜品狂潮`,
            mode: 'order_rush',
            rewardFish: DAILY_CHALLENGE_REWARDS.first.fish,
            isDailyChallenge: true,
            orderRush: {
                targetOrders: 10,
                timeLimit: 65,
                maxIngredientsPerOrder: 3,
                themeLabel: '黄金急单额外送 15 鱼干和随机道具',
                ingredientIds: ['coffee_pot', 'milk', 'matcha_cake', 'pudding', 'tuna_can', 'pink_can'],
                goldenChance: 0.55,
            },
        };
    }
    return {
        id: 9002,
        title: `今日挑战 · 全盲盒黄金货架`,
        mode: 'shelf',
        rewardFish: DAILY_CHALLENGE_REWARDS.first.fish,
        isDailyChallenge: true,
        shelf: {
            rows: 4,
            cols: 3,
            itemTypes: 10,
            triplesPerType: 2,
            layers: 3,
            timeLimit: 180,
            hasTape: true,
            hasCatPaw: true,
            hasOrders: true,
            hasConveyor: false,
            hasMystery: true,
            hasLockedCabinet: true,
            hasGoldenItems: true,
        },
    };
}

// ==================== 12 MANOR ZONE OPENING STORY CUTSCENES ====================
export const ZONE_STORIES: ZoneStoryDef[] = [
    {
        zoneId: 'shop',
        title: '杂货铺 · 开门啦',
        rewardFish: 30,
        lines: [
            { speakerCatId: 'cat_orange', speakerName: '奶糖店长', mood: '元气满满', text: '早呀！趁着阳光好，理理货架吧。' },
            { speakerCatId: 'cat_ragdoll', speakerName: '云朵', mood: '软乎乎', text: '攒下的小鱼干，够换一张软地毯吗？' },
            { speakerCatId: 'cat_orange', speakerName: '奶糖店长', mood: '干劲十足', text: '先收好这份开张礼。地毯就挑你喜欢的！' },
        ],
    },
    {
        zoneId: 'bakery',
        title: '烘焙坊 · 第一盘司康',
        rewardFish: 45,
        lines: [
            { speakerCatId: 'cat_caramel', speakerName: '布丁', mood: '闻香而来', text: '门还没推开，我就闻到焦糖司康的香味了。' },
            { speakerCatId: 'cat_matcha', speakerName: '团子', mood: '慢悠悠', text: '我去泡壶猫薄荷茶。靠窗的座位留给店长。' },
            { speakerCatId: 'cat_caramel', speakerName: '布丁', mood: '撒花庆祝', text: '司康还烫，先收下我攒的小鱼干吧。' },
        ],
    },
    {
        zoneId: 'cafe',
        title: '猫咖馆 · 一杯猫爪拿铁',
        rewardFish: 60,
        lines: [
            { speakerCatId: 'cat_latte', speakerName: '拿铁', mood: '专业拉花', text: '店长，今天给你画一只奶泡小爪子。' },
            { speakerCatId: 'cat_tuxedo', speakerName: '奥利奥', mood: '优雅打盹', text: '我去翻张唱片。小声点，别吵醒沙发上的客人。' },
            { speakerCatId: 'cat_latte', speakerName: '拿铁', mood: '暖心致谢', text: '这是今天的分红。下次端着咖啡去露台坐坐？' },
        ],
    },
    {
        zoneId: 'terrace',
        title: '星空露台 · 晚风',
        rewardFish: 75,
        lines: [
            { speakerCatId: 'cat_starlight', speakerName: '星愿', mood: '仰望星空', text: '风一吹，吊篮就自己摇起来了。' },
            { speakerCatId: 'cat_tabby', speakerName: '栗子', mood: '偷看锦鲤', text: '等帐篷搭好，我要在这里睡一整个夏天。' },
            { speakerCatId: 'cat_starlight', speakerName: '星愿', mood: '星光祝福', text: '给，今晚的星光小鱼干。别让栗子偷偷吃掉。' },
        ],
    },
    {
        zoneId: 'onsen',
        title: '温泉屋 · 泡一会儿',
        rewardFish: 90,
        lines: [
            { speakerCatId: 'cat_sakura', speakerName: '樱桃', mood: '粉红微醺', text: '呼，樱花瓣又飘到我耳朵上了。' },
            { speakerCatId: 'cat_shiba_cat', speakerName: '柚子', mood: '顶着柚子', text: '冰牛奶在榻榻米旁，刚好一人一瓶。' },
            { speakerCatId: 'cat_sakura', speakerName: '樱桃', mood: '温泉谢礼', text: '开张礼放在这里啦。店长也来泡一会儿吧。' },
        ],
    },
    {
        zoneId: 'playground',
        title: '游乐花园 · 雨后彩虹',
        rewardFish: 110,
        lines: [
            { speakerCatId: 'cat_golden', speakerName: '小金', mood: '兴奋起跳', text: '看，滑梯上面又多了一道彩虹！' },
            { speakerCatId: 'cat_mint', speakerName: '薄荷糖', mood: '转圈圈', text: '从最高处，还能看见隔壁的玻璃花房呢。' },
            { speakerCatId: 'cat_golden', speakerName: '小金', mood: '盛典礼金', text: '这是花园的开张礼。待会儿一起去看花吧。' },
        ],
    },
    {
        zoneId: 'flower_shop',
        title: '鲜花暖房 · 清晨的玫瑰',
        rewardFish: 130,
        lines: [
            { speakerCatId: 'cat_rose', speakerName: '蔷薇', mood: '花香四溢', text: '早上好。第一朵玫瑰刚刚开了。' },
            { speakerCatId: 'cat_ragdoll', speakerName: '云朵', mood: '采花篮', text: '把小推车推到门口吧，每个房间送一枝。' },
            { speakerCatId: 'cat_rose', speakerName: '蔷薇', mood: '花神馈赠', text: '这一枝留给店长。小鱼干也藏在花束里了。' },
        ],
    },
    {
        zoneId: 'library',
        title: '魔法书屋 · 炉边故事',
        rewardFish: 155,
        lines: [
            { speakerCatId: 'cat_owl', speakerName: '墨宝', mood: '博学多才', text: '嘘，书架顶上藏着一本很旧的猫咪食谱。' },
            { speakerCatId: 'cat_blue', speakerName: '蓝莓', mood: '烤火呼噜', text: '往炉边挪一点，我也想看看鱼干饼怎么做。' },
            { speakerCatId: 'cat_owl', speakerName: '墨宝', mood: '藏书谢礼', text: '先收下书屋的开张礼。楼上传来琴声了。' },
        ],
    },
    {
        zoneId: 'music_room',
        title: '音乐琴房 · 第一次合奏',
        rewardFish: 185,
        lines: [
            { speakerCatId: 'cat_melody', speakerName: '音符', mood: '优雅行礼', text: '刚才那两个音，是我跳上琴凳时踩的。' },
            { speakerCatId: 'cat_tuxedo', speakerName: '奥利奥', mood: '陶醉摇摆', text: '再来一遍？这次我用大提琴陪你。' },
            { speakerCatId: 'cat_melody', speakerName: '音符', mood: '乐章礼金', text: '店长，第一场演出的分红，给你。' },
        ],
    },
    {
        zoneId: 'art_studio',
        title: '奶油画室 · 全家福',
        rewardFish: 215,
        lines: [
            { speakerCatId: 'cat_palette', speakerName: '颜料', mood: '灵感爆发', text: '天窗下的光刚刚好。谁来当第一个模特？' },
            { speakerCatId: 'cat_orange', speakerName: '奶糖店长', mood: '摆好姿势', text: '画我们大家吧！我的蝴蝶结要画大一点。' },
            { speakerCatId: 'cat_palette', speakerName: '颜料', mood: '艺术回礼', text: '好呀。画架旁那份开张礼，记得拿走。' },
        ],
    },
    {
        zoneId: 'cinema',
        title: '星空影院 · 第一排',
        rewardFish: 250,
        lines: [
            { speakerCatId: 'cat_popcorn', speakerName: '爆米花', mood: '香脆满格', text: '灯要暗了，爆米花还热着呢。' },
            { speakerCatId: 'cat_caramel', speakerName: '布丁', mood: '抢前排', text: '我留了两个座位。店长，快坐这儿！' },
            { speakerCatId: 'cat_popcorn', speakerName: '爆米花', mood: '票房分红', text: '散场啦。这是首映分红，待会儿去阁楼看星星吧。' },
        ],
    },
    {
        zoneId: 'observatory',
        title: '观星阁楼 · 猫耳星',
        rewardFish: 320,
        lines: [
            { speakerCatId: 'cat_cosmos', speakerName: '星河', mood: '银河璀璨', text: '看见那两颗挨在一起的星星了吗？像一对猫耳朵。' },
            { speakerCatId: 'cat_starlight', speakerName: '星愿', mood: '荣耀时刻', text: '从小小的杂货铺走到这里，十二个房间都亮灯了。' },
            { speakerCatId: 'cat_cosmos', speakerName: '星河', mood: '银河大礼', text: '这份礼物送给你。明晚还在这里看星星，好吗？' },
        ],
    },
];

// ==================== 60 HANDCRAFTED LEVELS (+ ENDLESS BEYOND 60) ====================
// Calibrated v7 economy curve: base rewardFish rises smoothly from 42 (L1) -> 92 (L30) -> 136 (L60).
export const LEVELS: LevelDef[] = [
    // ===== CHAPTER 1: 街角杂货铺 (L1 ~ L10) =====
    { id: 1, title: '第1关 · 开店首日整理', mode: 'shelf', rewardFish: 42, shelf: { rows: 2, cols: 2, itemTypes: 3, triplesPerType: 1, layers: 1, timeLimit: 0, hasTape: false, hasCatPaw: false, hasOrders: false, hasConveyor: false } },
    { id: 2, title: '第2关 · 双层货架进货', mode: 'shelf', rewardFish: 44, shelf: { rows: 3, cols: 2, itemTypes: 5, triplesPerType: 1, layers: 2, timeLimit: 120, hasTape: false, hasCatPaw: false, hasOrders: false, hasConveyor: false, hasGoldenItems: true } },
    { id: 3, title: '第3关 · ASMR拆快递组装', mode: 'asmr_unbox', rewardFish: 52, asmr: { subtitle: '撕开胶带，拆箱组装小店的治愈摆件吧~', rewardFurnitureId: 'furn_plant' } },
    {
        id: 4, title: '第4关 · 进货箱严丝合缝', mode: 'packing', rewardFish: 46,
        packing: {
            gridCols: 4, gridRows: 4, timeLimit: 0,
            pieces: [
                { id: 'p1', itemId: 'tuna_can', label: '罐头盒', colorHex: '#8AC6E8', shape: [[1, 1], [1, 1]] },
                { id: 'p2', itemId: 'yarn_ball', label: '毛线组', colorHex: '#FF9E86', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p3', itemId: 'milk', label: '鲜奶排', colorHex: '#A8DCFA', shape: [[1, 1], [0, 1]] },
                { id: 'p4', itemId: 'matcha_cake', label: '抹茶条', colorHex: '#9AD48E', shape: [[1, 1, 1]] },
                { id: 'p5', itemId: 'paw_cup', label: '马克杯', colorHex: '#FFD599', shape: [[1, 1]] },
            ],
        },
    },
    { id: 5, title: '第5关 · 撕开胶带与VIP订单', mode: 'shelf', rewardFish: 48, shelf: { rows: 3, cols: 3, itemTypes: 6, triplesPerType: 2, layers: 2, timeLimit: 170, hasTape: true, hasCatPaw: false, hasOrders: true, hasConveyor: false, hasGoldenItems: true } },
    {
        id: 6, title: '第6关 · 午后猫咖极速出餐', mode: 'order_rush', rewardFish: 52,
        orderRush: {
            targetOrders: 7, timeLimit: 55, maxIngredientsPerOrder: 2,
            themeLabel: '午后猫咖甜品台 · 按猫咪点单闪电出餐！',
            ingredientIds: ['coffee_pot', 'milk', 'matcha_cake', 'pudding', 'jam_jar', 'pink_can'],
        },
    },
    { id: 7, title: '第7关 · ASMR流浪猫洗护SPA', mode: 'asmr_spa', rewardFish: 60, asmr: { subtitle: '帮雨夜捡来的小脏猫洗香香、吹干蓬松毛发~', rewardCatId: 'cat_calico' } },
    {
        id: 8, title: '第8关 · 旅行箱强迫症打包', mode: 'packing', rewardFish: 50,
        packing: {
            gridCols: 5, gridRows: 4, timeLimit: 120,
            pieces: [
                { id: 'p1', itemId: 'cushion', label: '猫抱枕', colorHex: '#D0BAF2', shape: [[1, 1], [1, 1]] },
                { id: 'p2', itemId: 'book', label: '绘本套', colorHex: '#84BEB8', shape: [[1, 1, 1], [0, 1, 0]] },
                { id: 'p3', itemId: 'fish_bag', label: '鱼干箱', colorHex: '#FFD470', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p4', itemId: 'pink_can', label: '粉罐头', colorHex: '#FFA8B8', shape: [[1, 1, 0], [0, 1, 1]] },
                { id: 'p5', itemId: 'jam_jar', label: '果酱组', colorHex: '#FFC252', shape: [[1, 1, 1]] },
                { id: 'p6', itemId: 'candle', label: '香薰烛', colorHex: '#F7C6A3', shape: [[1]] },
            ],
        },
    },
    { id: 9, title: '第9关 · 神秘盲盒与玻璃锁柜', mode: 'shelf', rewardFish: 54, shelf: { rows: 3, cols: 3, itemTypes: 8, triplesPerType: 2, layers: 2, timeLimit: 165, hasTape: true, hasCatPaw: false, hasOrders: true, hasConveyor: false, hasMystery: true, hasLockedCabinet: true, hasGoldenItems: true } },
    { id: 10, title: '第10关 · 货架大整理挑战', mode: 'shelf', rewardFish: 58, shelf: { rows: 4, cols: 3, itemTypes: 9, triplesPerType: 2, layers: 3, timeLimit: 185, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: false, hasMystery: true, hasLockedCabinet: true, hasGoldenItems: true } },

    // ===== CHAPTER 2: 焦糖烘焙坊 & 猫咖馆 (L11 ~ L20) =====
    { id: 11, title: '第11关 · ASMR深度清洁橱窗', mode: 'asmr_clean', rewardFish: 60, asmr: { subtitle: '粘走猫毛、擦亮玻璃上的小爪印，焕然一新~' } },
    {
        id: 12, title: '第12关 · 焦糖烘焙早高峰出餐', mode: 'order_rush', rewardFish: 58,
        orderRush: {
            targetOrders: 9, timeLimit: 65, maxIngredientsPerOrder: 3,
            themeLabel: '焦糖烘焙甜品出餐 · 连击触发狂欢冻结时间！',
            ingredientIds: ['matcha_cake', 'pudding', 'jam_jar', 'milk', 'paw_cup', 'fish_bag'],
        },
    },
    {
        id: 13, title: '第13关 · 精致礼盒完美封箱', mode: 'packing', rewardFish: 58,
        packing: {
            gridCols: 5, gridRows: 5, timeLimit: 140,
            pieces: [
                { id: 'p1', itemId: 'gift_box', label: '大礼盒', colorHex: '#FFB6C8', shape: [[1, 1], [1, 1]] },
                { id: 'p2', itemId: 'coffee_pot', label: '咖啡组', colorHex: '#C79678', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p3', itemId: 'pudding', label: '布丁排', colorHex: '#FFE082', shape: [[1, 1, 1, 1]] },
                { id: 'p4', itemId: 'matcha_cake', label: '抹茶卷', colorHex: '#9AD48E', shape: [[1, 1, 0], [0, 1, 1]] },
                { id: 'p5', itemId: 'bell', label: '铃铛盒', colorHex: '#92DECE', shape: [[1, 1, 1], [0, 1, 0]] },
                { id: 'p6', itemId: 'plant', label: '小盆栽', colorHex: '#A2DE96', shape: [[1, 1], [0, 1]] },
                { id: 'p7', itemId: 'paw_cup', label: '猫爪杯', colorHex: '#FFD599', shape: [[1, 1]] },
            ],
        },
    },
    { id: 14, title: '第14关 · 传送带动态理货', mode: 'shelf', rewardFish: 62, shelf: { rows: 4, cols: 3, itemTypes: 10, triplesPerType: 2, layers: 3, timeLimit: 195, hasTape: false, hasCatPaw: false, hasOrders: true, hasConveyor: true, hasLockedCabinet: true, hasGoldenItems: true } },
    { id: 15, title: '第15关 · ASMR手作猫爪蛋糕', mode: 'asmr_cake', rewardFish: 72, asmr: { subtitle: '挤奶油、放草莓、系丝带，庆祝庄园升级！', rewardCatId: 'cat_tabby' } },
    { id: 16, title: '第16关 · 烘焙坊早高峰', mode: 'shelf', rewardFish: 62, shelf: { rows: 4, cols: 3, itemTypes: 10, triplesPerType: 2, layers: 2, timeLimit: 190, hasTape: true, hasCatPaw: false, hasOrders: true, hasConveyor: false, hasMystery: true, hasGoldenItems: true } },
    { id: 17, title: '第17关 · 午后咖啡豆分装', mode: 'shelf', rewardFish: 64, shelf: { rows: 4, cols: 3, itemTypes: 11, triplesPerType: 2, layers: 3, timeLimit: 190, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: false, hasLockedCabinet: true, hasGoldenItems: true } },
    {
        id: 18, title: '第18关 · 隔板冷链大木箱', mode: 'packing', rewardFish: 66,
        packing: {
            gridCols: 6, gridRows: 4, timeLimit: 155,
            blockedCells: [[1, 2], [2, 3]],
            insulatedCell: [0, 5],
            pieces: [
                { id: 'p1', itemId: 'matcha_cake', label: '大蛋糕', colorHex: '#9AD48E', shape: [[1, 1], [1, 1]] },
                { id: 'p2', itemId: 'coffee_pot', label: '咖啡具', colorHex: '#C79678', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p3', itemId: 'pudding', label: '布丁塔', colorHex: '#FFE082', shape: [[1, 1, 1], [0, 1, 0]] },
                { id: 'p4', itemId: 'jam_jar', label: '蜂蜜排', colorHex: '#FFC252', shape: [[1, 1, 1]] },
                { id: 'p5', itemId: 'pink_can', label: '草莓罐', colorHex: '#FFA8B8', shape: [[1, 1], [0, 1]] },
                { id: 'p6', itemId: 'milk', label: '鲜奶对', colorHex: '#A8DCFA', shape: [[1, 1]] },
                { id: 'p7', itemId: 'candle', label: '香薰对', colorHex: '#F7C6A3', shape: [[1, 1]] },
            ],
        },
    },
    {
        id: 19, title: '第19关 · 温泉茶席极速点单', mode: 'order_rush', rewardFish: 68,
        orderRush: {
            targetOrders: 10, timeLimit: 62, maxIngredientsPerOrder: 3,
            themeLabel: '和风温泉茶席 · 给泡完汤的猫咪速送冰奶与点心！',
            ingredientIds: ['milk', 'paw_cup', 'matcha_cake', 'pudding', 'tuna_can', 'coffee_pot'],
        },
    },
    { id: 20, title: '第20关 · 庄园周末大促销', mode: 'shelf', rewardFish: 70, shelf: { rows: 4, cols: 3, itemTypes: 12, triplesPerType: 2, layers: 3, timeLimit: 190, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: false, hasGoldenItems: true } },

    // ===== CHAPTER 3: 星空露台 & 温泉屋 & 游乐花园 (L21 ~ L30) =====
    { id: 21, title: '第21关 · ASMR和风樱花温泉汤', mode: 'asmr_onsen', rewardFish: 76, asmr: { subtitle: '撒下樱花花瓣、调好暖呼呼温泉水，帮猫咪泡个治愈汤~', rewardCatId: 'cat_shiba_cat' } },
    { id: 22, title: '第22关 · 温泉屋毛巾与浴球', mode: 'shelf', rewardFish: 70, shelf: { rows: 4, cols: 3, itemTypes: 12, triplesPerType: 2, layers: 3, timeLimit: 185, hasTape: false, hasCatPaw: false, hasOrders: true, hasConveyor: true, hasMystery: true } },
    {
        id: 23, title: '第23关 · 中心隔柱温泉礼盒', mode: 'packing', rewardFish: 72,
        packing: {
            gridCols: 5, gridRows: 5, timeLimit: 155,
            blockedCells: [[2, 2]],
            insulatedCell: [0, 2],
            pieces: [
                { id: 'p1', itemId: 'book', label: '温泉券', colorHex: '#84BEB8', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p2', itemId: 'cushion', label: '浴衣卷', colorHex: '#D0BAF2', shape: [[1, 1, 1], [0, 1, 0]] },
                { id: 'p3', itemId: 'bell', label: '风铃组', colorHex: '#92DECE', shape: [[1, 1, 0], [0, 1, 1]] },
                { id: 'p4', itemId: 'gift_box', label: '木浴盒', colorHex: '#FFB6C8', shape: [[1, 1], [1, 1]] },
                { id: 'p5', itemId: 'fish_bag', label: '鱼干排', colorHex: '#FFD470', shape: [[1, 1, 1]] },
                { id: 'p6', itemId: 'plant', label: '小竹盆', colorHex: '#9AD48E', shape: [[1, 1], [0, 1]] },
                { id: 'p7', itemId: 'paw_cup', label: '清茶杯', colorHex: '#FFD599', shape: [[1, 1]] },
            ],
        },
    },
    { id: 24, title: '第24关 · 星空露台野餐筹备', mode: 'shelf', rewardFish: 74, shelf: { rows: 4, cols: 3, itemTypes: 13, triplesPerType: 2, layers: 3, timeLimit: 190, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: false, hasMystery: true, hasLockedCabinet: true, hasGoldenItems: true } },
    { id: 25, title: '第25关 · ASMR魔法花房种植', mode: 'asmr_garden', rewardFish: 80, asmr: { subtitle: '松土、播种、浇水，听着水滴声看星愿花绽放吧~' } },
    {
        id: 26, title: '第26关 · 彩虹乐园派对出餐', mode: 'order_rush', rewardFish: 76,
        orderRush: {
            targetOrders: 11, timeLimit: 65, maxIngredientsPerOrder: 3,
            themeLabel: '游乐花园派对餐车 · 疯狂连击拿满小费！',
            ingredientIds: ['pink_can', 'tuna_can', 'matcha_cake', 'pudding', 'fish_bag', 'milk'],
        },
    },
    { id: 27, title: '第27关 · 彩虹乐园限定周边', mode: 'shelf', rewardFish: 78, shelf: { rows: 4, cols: 3, itemTypes: 14, triplesPerType: 2, layers: 3, timeLimit: 195, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: false, hasMystery: true, hasGoldenItems: true } },
    {
        id: 28, title: '第28关 · 双柱游乐园大礼包', mode: 'packing', rewardFish: 80,
        packing: {
            gridCols: 6, gridRows: 4, timeLimit: 160,
            blockedCells: [[1, 1], [2, 4]],
            insulatedCell: [0, 0],
            pieces: [
                { id: 'p1', itemId: 'yarn_ball', label: '毛球组', colorHex: '#FF9E86', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p2', itemId: 'gift_box', label: 'T型礼盒', colorHex: '#FFB6C8', shape: [[1, 1, 1], [0, 1, 0]] },
                { id: 'p3', itemId: 'matcha_cake', label: 'Z型蛋糕', colorHex: '#9AD48E', shape: [[1, 1, 0], [0, 1, 1]] },
                { id: 'p4', itemId: 'tuna_can', label: '长罐头', colorHex: '#8AC6E8', shape: [[1, 1, 1, 1]] },
                { id: 'p5', itemId: 'pudding', label: '焦糖盒', colorHex: '#FFE082', shape: [[1, 1], [0, 1]] },
                { id: 'p6', itemId: 'bell', label: '铃铛对', colorHex: '#92DECE', shape: [[1, 1]] },
                { id: 'p7', itemId: 'candle', label: '迷你烛', colorHex: '#F7C6A3', shape: [[1]] },
            ],
        },
    },
    { id: 29, title: '第29关 · 游乐花园终极理货', mode: 'shelf', rewardFish: 82, shelf: { rows: 4, cols: 3, itemTypes: 14, triplesPerType: 2, layers: 3, timeLimit: 195, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: true, hasLockedCabinet: true, hasGoldenItems: true } },
    { id: 30, title: '第30关 · ASMR彩虹庆典蛋糕', mode: 'asmr_cake', rewardFish: 92, asmr: { subtitle: '制作庄园彩虹庆典蛋糕，欢迎薄荷糖入住！', rewardCatId: 'cat_mint' } },

    // ===== CHAPTER 4: 鲜花暖房 & 魔法书屋 (v7.0 NEW L31 ~ L40) =====
    { id: 31, title: '第31关 · 鲜花暖房晨露备货', mode: 'shelf', rewardFish: 84, shelf: { rows: 4, cols: 3, itemTypes: 12, triplesPerType: 2, layers: 3, timeLimit: 190, hasTape: true, hasCatPaw: false, hasOrders: true, hasConveyor: false, hasMystery: true, hasGoldenItems: true } },
    { id: 32, title: '第32关 · 玫瑰花茶礼盒分拣', mode: 'shelf', rewardFish: 86, shelf: { rows: 4, cols: 3, itemTypes: 13, triplesPerType: 2, layers: 3, timeLimit: 190, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: true, hasLockedCabinet: true, hasGoldenItems: true } },
    {
        id: 33, title: '第33关 · 鲜花冷链保鲜装箱', mode: 'packing', rewardFish: 88,
        packing: {
            gridCols: 6, gridRows: 4, timeLimit: 165,
            blockedCells: [[0, 2], [3, 3]],
            insulatedCell: [0, 5],
            pieces: [
                { id: 'p1', itemId: 'plant', label: '玫瑰盆', colorHex: '#9AD48E', shape: [[1, 1], [1, 1]] },
                { id: 'p2', itemId: 'gift_box', label: '花艺盒', colorHex: '#FFB6C8', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p3', itemId: 'candle', label: '香薰组', colorHex: '#F7C6A3', shape: [[1, 1, 1], [0, 1, 0]] },
                { id: 'p4', itemId: 'jam_jar', label: '花蜜罐', colorHex: '#FFC252', shape: [[1, 1, 0], [0, 1, 1]] },
                { id: 'p5', itemId: 'bell', label: '风铃排', colorHex: '#92DECE', shape: [[1, 1, 1]] },
                { id: 'p6', itemId: 'paw_cup', label: '花茶杯', colorHex: '#FFD599', shape: [[1, 1], [0, 1]] },
            ],
        },
    },
    {
        id: 34, title: '第34关 · 鲜花茶室急单狂潮', mode: 'order_rush', rewardFish: 90,
        orderRush: {
            targetOrders: 11, timeLimit: 64, maxIngredientsPerOrder: 3, goldenChance: 0.35,
            themeLabel: '玻璃鲜花茶室 · 给赏花猫咪奉上花茶与鲜奶甜点！',
            ingredientIds: ['jam_jar', 'paw_cup', 'milk', 'matcha_cake', 'pudding', 'pink_can'],
        },
    },
    { id: 35, title: '第35关 · ASMR玫瑰花房培育', mode: 'asmr_garden', rewardFish: 96, asmr: { subtitle: '悉心培育玫瑰星愿花，迎回玫瑰粉波斯【蔷薇】！', rewardCatId: 'cat_rose' } },
    { id: 36, title: '第36关 · 魔法书屋古籍归架', mode: 'shelf', rewardFish: 90, shelf: { rows: 4, cols: 3, itemTypes: 13, triplesPerType: 2, layers: 3, timeLimit: 195, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: false, hasMystery: true, hasLockedCabinet: true, hasGoldenItems: true } },
    { id: 37, title: '第37关 · 暖炉读书夜急单', mode: 'order_rush', rewardFish: 92,
        orderRush: {
            targetOrders: 12, timeLimit: 65, maxIngredientsPerOrder: 3, goldenChance: 0.35,
            themeLabel: '魔法书屋夜读吧 · 热咖啡、蜂蜜酱与布丁火速送达！',
            ingredientIds: ['coffee_pot', 'paw_cup', 'pudding', 'jam_jar', 'milk', 'fish_bag'],
        },
    },
    {
        id: 38, title: '第38关 · 珍藏绘本木箱封存', mode: 'packing', rewardFish: 94,
        packing: {
            gridCols: 5, gridRows: 5, timeLimit: 165,
            blockedCells: [[1, 1], [3, 3]],
            insulatedCell: [0, 4],
            pieces: [
                { id: 'p1', itemId: 'book', label: '典藏卷', colorHex: '#84BEB8', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p2', itemId: 'cushion', label: '读书枕', colorHex: '#D0BAF2', shape: [[1, 1, 1], [0, 1, 0]] },
                { id: 'p3', itemId: 'coffee_pot', label: '咖啡套', colorHex: '#C79678', shape: [[1, 1, 0], [0, 1, 1]] },
                { id: 'p4', itemId: 'candle', label: '长烛台', colorHex: '#F7C6A3', shape: [[1, 1, 1, 1]] },
                { id: 'p5', itemId: 'paw_cup', label: '茶杯角', colorHex: '#FFD599', shape: [[1, 1], [0, 1]] },
                { id: 'p6', itemId: 'bell', label: '书签铃', colorHex: '#92DECE', shape: [[1, 1]] },
                { id: 'p7', itemId: 'fish_bag', label: '鱼干袋', colorHex: '#FFD470', shape: [[1, 1]] },
            ],
        },
    },
    { id: 39, title: '第39关 · 魔法书屋传送带整理', mode: 'shelf', rewardFish: 96, shelf: { rows: 4, cols: 3, itemTypes: 14, triplesPerType: 2, layers: 3, timeLimit: 195, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: true, hasMystery: true, hasGoldenItems: true } },
    { id: 40, title: '第40关 · ASMR拆开古籍快递箱', mode: 'asmr_unbox', rewardFish: 102, asmr: { subtitle: '拆封百年猫咪绘本典藏箱，书卷玳瑁【墨宝】报到！', rewardCatId: 'cat_owl' } },

    // ===== CHAPTER 5: 音乐琴房 & 奶油画室 (v7.0 NEW L41 ~ L50) =====
    { id: 41, title: '第41关 · 音乐琴房乐谱分拣', mode: 'shelf', rewardFish: 98, shelf: { rows: 4, cols: 3, itemTypes: 14, triplesPerType: 2, layers: 3, timeLimit: 195, hasTape: true, hasCatPaw: false, hasOrders: true, hasConveyor: false, hasMystery: true, hasLockedCabinet: true, hasGoldenItems: true } },
    { id: 42, title: '第42关 · 独奏沙龙甜点急单', mode: 'order_rush', rewardFish: 100,
        orderRush: {
            targetOrders: 12, timeLimit: 64, maxIngredientsPerOrder: 3, goldenChance: 0.4,
            themeLabel: '奶油琴房音乐沙龙 · 优雅连击赚满黄金小费！',
            ingredientIds: ['coffee_pot', 'matcha_cake', 'pudding', 'milk', 'pink_can', 'jam_jar'],
        },
    },
    {
        id: 43, title: '第43关 · 巡演乐器航空箱打包', mode: 'packing', rewardFish: 102,
        packing: {
            gridCols: 6, gridRows: 4, timeLimit: 170,
            blockedCells: [[1, 0], [2, 5]],
            insulatedCell: [0, 3],
            pieces: [
                { id: 'p1', itemId: 'gift_box', label: '琴谱盒', colorHex: '#FFB6C8', shape: [[1, 1], [1, 1]] },
                { id: 'p2', itemId: 'book', label: '总谱条', colorHex: '#84BEB8', shape: [[1, 1, 1, 1]] },
                { id: 'p3', itemId: 'bell', label: '音叉组', colorHex: '#92DECE', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p4', itemId: 'cushion', label: '琴凳垫', colorHex: '#D0BAF2', shape: [[1, 1, 1], [0, 1, 0]] },
                { id: 'p5', itemId: 'candle', label: '台灯排', colorHex: '#F7C6A3', shape: [[1, 1, 1]] },
                { id: 'p6', itemId: 'paw_cup', label: '润喉茶', colorHex: '#FFD599', shape: [[1, 1], [0, 1]] },
            ],
        },
    },
    { id: 44, title: '第44关 · 琴房黑胶与香薰盘点', mode: 'shelf', rewardFish: 104, shelf: { rows: 4, cols: 3, itemTypes: 14, triplesPerType: 2, layers: 3, timeLimit: 195, hasTape: false, hasCatPaw: true, hasOrders: true, hasConveyor: true, hasLockedCabinet: true, hasGoldenItems: true } },
    { id: 45, title: '第45关 · ASMR琴房洗护焕新', mode: 'asmr_spa', rewardFish: 110, asmr: { subtitle: '帮银渐层音乐家【音符】梳亮毛发准备登台！', rewardCatId: 'cat_melody' } },
    { id: 46, title: '第46关 · 奶油画室颜料罐归类', mode: 'shelf', rewardFish: 104, shelf: { rows: 4, cols: 3, itemTypes: 15, triplesPerType: 2, layers: 3, timeLimit: 200, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: false, hasMystery: true, hasLockedCabinet: true, hasGoldenItems: true } },
    { id: 47, title: '第47关 · 画展茶歇闪电出餐', mode: 'order_rush', rewardFish: 106,
        orderRush: {
            targetOrders: 13, timeLimit: 66, maxIngredientsPerOrder: 3, goldenChance: 0.4,
            themeLabel: '奶油画室开幕茶歇 · 疯狂连击解锁黄金贵宾奖励！',
            ingredientIds: ['matcha_cake', 'pudding', 'coffee_pot', 'milk', 'tuna_can', 'pink_can'],
        },
    },
    {
        id: 48, title: '第48关 · 画材写生木箱严丝合缝', mode: 'packing', rewardFish: 108,
        packing: {
            gridCols: 5, gridRows: 5, timeLimit: 170,
            blockedCells: [[0, 2], [2, 2]],
            insulatedCell: [4, 2],
            pieces: [
                { id: 'p1', itemId: 'gift_box', label: '调色盘', colorHex: '#FFB6C8', shape: [[1, 1], [1, 1]] },
                { id: 'p2', itemId: 'yarn_ball', label: '画笔组', colorHex: '#FF9E86', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p3', itemId: 'book', label: '素描本', colorHex: '#84BEB8', shape: [[1, 1, 1], [0, 1, 0]] },
                { id: 'p4', itemId: 'jam_jar', label: '颜料罐', colorHex: '#FFC252', shape: [[1, 1, 0], [0, 1, 1]] },
                { id: 'p5', itemId: 'plant', label: '静物盆', colorHex: '#9AD48E', shape: [[1, 1, 1]] },
                { id: 'p6', itemId: 'milk', label: '洗笔瓶', colorHex: '#A8DCFA', shape: [[1, 1]] },
                { id: 'p7', itemId: 'candle', label: '松节油', colorHex: '#F7C6A3', shape: [[1, 1]] },
            ],
        },
    },
    { id: 49, title: '第49关 · 画室作品展传送带', mode: 'shelf', rewardFish: 110, shelf: { rows: 4, cols: 3, itemTypes: 15, triplesPerType: 2, layers: 3, timeLimit: 200, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: true, hasMystery: true, hasGoldenItems: true } },
    { id: 50, title: '第50关 · ASMR清洁画室大天窗', mode: 'asmr_clean', rewardFish: 116, asmr: { subtitle: '擦净天窗上的颜料爪印，三花画家【颜料】开心入驻！', rewardCatId: 'cat_palette' } },

    // ===== CHAPTER 6: 星空影院 & 观星阁楼 (v7.0 NEW L51 ~ L60) =====
    { id: 51, title: '第51关 · 星空影院零食铺理货', mode: 'shelf', rewardFish: 112, shelf: { rows: 4, cols: 3, itemTypes: 15, triplesPerType: 2, layers: 3, timeLimit: 200, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: false, hasMystery: true, hasLockedCabinet: false, hasGoldenItems: true } },
    { id: 52, title: '第52关 · 影院首映爆米花狂潮', mode: 'order_rush', rewardFish: 114,
        orderRush: {
            targetOrders: 13, timeLimit: 66, maxIngredientsPerOrder: 3, goldenChance: 0.45,
            themeLabel: '星空影院首映夜 · 黄金皇冠影迷大驾光临！',
            ingredientIds: ['pudding', 'fish_bag', 'milk', 'pink_can', 'tuna_can', 'paw_cup'],
        },
    },
    {
        id: 53, title: '第53关 · 三柱影院零食大补给箱', mode: 'packing', rewardFish: 116,
        packing: {
            gridCols: 6, gridRows: 4, timeLimit: 175,
            blockedCells: [[0, 0], [3, 5], [1, 3]],
            insulatedCell: [0, 5],
            pieces: [
                { id: 'p1', itemId: 'fish_bag', label: '鱼干桶', colorHex: '#FFD470', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p2', itemId: 'pudding', label: '爆米花', colorHex: '#FFE082', shape: [[1, 1, 1], [0, 1, 0]] },
                { id: 'p3', itemId: 'pink_can', label: '汽水排', colorHex: '#FFA8B8', shape: [[1, 1, 0], [0, 1, 1]] },
                { id: 'p4', itemId: 'cushion', label: '3D眼镜', colorHex: '#D0BAF2', shape: [[1, 1], [1, 1]] },
                { id: 'p5', itemId: 'matcha_cake', label: '甜点条', colorHex: '#9AD48E', shape: [[1, 1, 1]] },
                { id: 'p6', itemId: 'milk', label: '鲜奶对', colorHex: '#A8DCFA', shape: [[1, 1]] },
            ],
        },
    },
    { id: 54, title: '第54关 · 影院胶片库动态分拣', mode: 'shelf', rewardFish: 118, shelf: { rows: 4, cols: 3, itemTypes: 15, triplesPerType: 2, layers: 3, timeLimit: 200, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: true, hasLockedCabinet: true, hasGoldenItems: true } },
    { id: 55, title: '第55关 · ASMR星空温泉夜疗愈', mode: 'asmr_onsen', rewardFish: 124, asmr: { subtitle: '首映夜后泡个香汤放松，卷耳影迷【爆米花】入住！', rewardCatId: 'cat_popcorn' } },
    { id: 56, title: '第56关 · 观星阁楼星盘整理', mode: 'shelf', rewardFish: 118, shelf: { rows: 4, cols: 3, itemTypes: 16, triplesPerType: 2, layers: 3, timeLimit: 205, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: false, hasMystery: true, hasLockedCabinet: true, hasGoldenItems: true } },
    { id: 57, title: '第57关 · 银河夜宵极速送达', mode: 'order_rush', rewardFish: 120,
        orderRush: {
            targetOrders: 14, timeLimit: 68, maxIngredientsPerOrder: 3, goldenChance: 0.5,
            themeLabel: '观星阁楼银河茶会 · 终极手速与连击挑战！',
            ingredientIds: ['coffee_pot', 'milk', 'matcha_cake', 'pudding', 'jam_jar', 'fish_bag'],
        },
    },
    {
        id: 58, title: '第58关 · 观星仪器珍藏箱封箱', mode: 'packing', rewardFish: 122,
        packing: {
            gridCols: 5, gridRows: 5, timeLimit: 175,
            blockedCells: [[1, 2], [3, 2]],
            insulatedCell: [2, 4],
            pieces: [
                { id: 'p1', itemId: 'book', label: '星图册', colorHex: '#84BEB8', shape: [[1, 1, 1], [1, 0, 0]] },
                { id: 'p2', itemId: 'bell', label: '星象仪', colorHex: '#92DECE', shape: [[1, 1, 1], [0, 1, 0]] },
                { id: 'p3', itemId: 'cushion', label: '云朵枕', colorHex: '#D0BAF2', shape: [[1, 1, 0], [0, 1, 1]] },
                { id: 'p4', itemId: 'tuna_can', label: '镜筒条', colorHex: '#8AC6E8', shape: [[1, 1, 1, 1]] },
                { id: 'p5', itemId: 'candle', label: '星光烛', colorHex: '#F7C6A3', shape: [[1, 1, 1]] },
                { id: 'p6', itemId: 'paw_cup', label: '夜茶对', colorHex: '#FFD599', shape: [[1, 1]] },
                { id: 'p7', itemId: 'jam_jar', label: '蜜糖罐', colorHex: '#FFC252', shape: [[1, 1]] },
            ],
        },
    },
    { id: 59, title: '第59关 · 十二区银河盛典终极货架', mode: 'shelf', rewardFish: 126, shelf: { rows: 4, cols: 3, itemTypes: 16, triplesPerType: 2, layers: 3, timeLimit: 205, hasTape: true, hasCatPaw: true, hasOrders: true, hasConveyor: true, hasMystery: true, hasLockedCabinet: true, hasGoldenItems: true } },
    { id: 60, title: '第60关 · ASMR银河十二区庆典蛋糕', mode: 'asmr_cake', rewardFish: 136, asmr: { subtitle: '亲手制作银河星空大蛋糕，恭迎紫罗兰神猫【星河】！', rewardCatId: 'cat_cosmos' } },
];

export const PARTY_LEVEL = 15;
export const PARTY_CAT_ID = LEVELS.find(level => level.id === PARTY_LEVEL)!.asmr!.rewardCatId!;

// Each row covers the three shelf positions in a six-level round (offsets 0, 1, 3).
// Keep the conveyor free of obstacles that would block the top row.
const ENDLESS_SHELF_VARIANTS = {
    A: { hasTape: true,  hasCatPaw: true,  hasMystery: false, hasLockedCabinet: true,  hasConveyor: false },
    B: { hasTape: true,  hasCatPaw: false, hasMystery: true,  hasLockedCabinet: true,  hasConveyor: false },
    C: { hasTape: false, hasCatPaw: false, hasMystery: true,  hasLockedCabinet: false, hasConveyor: true },
    D: { hasTape: true,  hasCatPaw: true,  hasMystery: false, hasLockedCabinet: false, hasConveyor: false },
    E: { hasTape: false, hasCatPaw: true,  hasMystery: false, hasLockedCabinet: true,  hasConveyor: false },
};
const ENDLESS_SHELF_ROTATION = [
    ['B', 'A', 'C'], // 61, 62, 64
    ['D', 'A', 'E'], // 67, 68, 70
    ['C', 'D', 'E'], // 73, 74, 76
    ['A', 'D', 'C'], // 79, 80, 82
] as const;

// Independent rotations pair every menu with all four targets over 40 rush rounds.
const ENDLESS_RUSH_TARGETS = [13, 15, 14, 15, 14, 12, 14, 15] as const;
const ENDLESS_RUSH_MENUS = [
    ['coffee_pot', 'milk', 'matcha_cake', 'pudding', 'jam_jar', 'pink_can'],
    ['coffee_pot', 'milk', 'matcha_cake', 'tuna_can', 'jam_jar', 'pink_can'],
    ['coffee_pot', 'milk', 'matcha_cake', 'pudding', 'jam_jar', 'paw_cup'],
    ['coffee_pot', 'fish_bag', 'matcha_cake', 'tuna_can', 'jam_jar', 'pink_can'],
    ['coffee_pot', 'milk', 'matcha_cake', 'pudding', 'jam_jar', 'fish_bag'],
] as const;

export function getLevelConfig(levelId: number): LevelDef {
    const fixed = LEVELS.find(l => l.id === levelId);
    if (fixed) return fixed;

    const cycle = (levelId - 61) % 6;
    // Packing, rush and ASMR each occur once per six levels.
    const round = Math.floor((levelId - 61) / 6);
    const endlessBonus = Math.min(35, Math.floor((levelId - 60) / 3));
    if (cycle === 2) {
        const base = LEVELS[PACK_TEMPLATES[round % PACK_TEMPLATES.length] - 1];
        return {
            ...base,
            id: levelId,
            title: `第${levelId}关 · 大师空间装箱`,
            rewardFish: 126 + endlessBonus,
        };
    }
    if (cycle === 4) {
        return {
            id: levelId,
            title: `第${levelId}关 · 庄园甜品极速出餐`,
            mode: 'order_rush',
            rewardFish: 128 + endlessBonus,
            orderRush: {
                targetOrders: ENDLESS_RUSH_TARGETS[round % ENDLESS_RUSH_TARGETS.length],
                timeLimit: 66,
                maxIngredientsPerOrder: 3,
                goldenChance: 0.45,
                themeLabel: '十二区美食餐车 · 极速出餐拿满连击小费！',
                ingredientIds: [...ENDLESS_RUSH_MENUS[round % ENDLESS_RUSH_MENUS.length]],
            },
        };
    }
    if (cycle === 5) {
        const pick = LEVELS[ASMR_TEMPLATES[round % ASMR_TEMPLATES.length] - 1];
        return {
            ...pick,
            id: levelId,
            title: `第${levelId}关 · 治愈ASMR特别时刻`,
            rewardFish: 132 + endlessBonus,
            asmr: { subtitle: pick.asmr?.subtitle || '放松享受极致解压时刻~' },
        };
    }

    const shelfRound = ENDLESS_SHELF_ROTATION[round % ENDLESS_SHELF_ROTATION.length];
    const variant = shelfRound[cycle === 3 ? 2 : cycle];
    return {
        id: levelId,
        title: `第${levelId}关 · 繁华12区大庄园`,
        mode: 'shelf',
        rewardFish: 125 + endlessBonus,
        shelf: {
            rows: 4,
            cols: 3,
            itemTypes: Math.min(16, 13 + (levelId % 4)),
            triplesPerType: 2,
            layers: 3,
            timeLimit: 200,
            hasOrders: true,
            hasGoldenItems: true,
            ...ENDLESS_SHELF_VARIANTS[variant],
        },
    };
}
