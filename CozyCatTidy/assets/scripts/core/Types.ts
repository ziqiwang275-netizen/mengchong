export type LevelMode =
    | 'shelf'
    | 'packing'
    | 'order_rush'
    | 'asmr_unbox'
    | 'asmr_spa'
    | 'asmr_clean'
    | 'asmr_cake'
    | 'asmr_onsen'
    | 'asmr_garden';

export type ManorZoneId =
    | 'shop'
    | 'bakery'
    | 'cafe'
    | 'terrace'
    | 'onsen'
    | 'playground'
    | 'flower_shop'
    | 'library'
    | 'music_room'
    | 'art_studio'
    | 'cinema'
    | 'observatory';

export interface ManorZoneDef {
    id: ManorZoneId;
    name: string;
    icon: string;
    subtitle: string;
    centerX: number;
    centerY: number;
    unlockFurnitureCount: number;
}

export interface ItemDef {
    id: string;
    name: string;
    texture: string;
    tintHex: string;
}

export interface ShelfLevelConfig {
    rows: number;
    cols: number;
    itemTypes: number;
    triplesPerType: number;
    layers: number;
    timeLimit: number;
    hasTape: boolean;
    hasCatPaw: boolean;
    hasOrders: boolean;
    hasConveyor: boolean;
    hasMystery?: boolean;
    hasLockedCabinet?: boolean;
    hasGoldenItems?: boolean;
}

export type LevelBuffId =
    | 'fever_master'
    | 'vip_gold'
    | 'golden_feast'
    | 'gentle_paw'
    | 'extra_time'
    | 'open_luck';

export interface LevelBuffDef {
    id: LevelBuffId;
    icon: string;
    name: string;
    desc: string;
    colorHex: string;
}

export interface RoomFinishStyleDef {
    id: string;
    name: string;
    cost: number;
    primaryHex: string;
    secondaryHex: string;
    pattern: 'none' | 'stripe' | 'checker' | 'diamond' | 'plush';
}

export interface WallDecorDef {
    id: string;
    name: string;
    zone: ManorZoneId;
    texture: string;
    width: number;
    height: number;
    x: number;
    y: number;
    desc: string;
}

export interface PackingPieceDef {
    id: string;
    itemId: string;
    label: string;
    colorHex: string;
    shape: number[][];
}

export interface PackingLevelConfig {
    gridCols: number;
    gridRows: number;
    timeLimit: number;
    blockedCells?: [number, number][]; // [row, col] fixed wooden divider pillars!
    insulatedCell?: [number, number];  // [row, col] golden insulated bonus cell!
    pieces: PackingPieceDef[];
}

export interface OrderRushLevelConfig {
    targetOrders: number;
    timeLimit: number;
    maxIngredientsPerOrder: number;
    themeLabel: string;
    ingredientIds: string[];
    goldenChance?: number;
}

export interface SevenDayRewardDef {
    day: number;
    title: string;
    fish: number;
    gems: number;
    stars: number;
    prop?: 'undo' | 'magnet' | 'extraSlot' | 'shuffle';
    propCount?: number;
    freeFinish?: { zoneId: ManorZoneId; kind: 'wall' | 'floor'; styleId: string };
}

export interface ProsperityTierDef {
    level: number;
    minScore: number;
    title: string;
    badgeIcon: string;
}

export interface ChapterThemeDef {
    id: 'shop' | 'bakery' | 'cafe' | 'onsen';
    name: string;
    bgTexture: string;
    cabinetHex: string;
    cabinetInnerHex: string;
    slotBgHex: string;
    plankHex: string;
}

export interface ZoneStoryLine {
    speakerCatId: string;
    speakerName: string;
    mood: string;
    text: string;
}

export interface ZoneStoryDef {
    zoneId: ManorZoneId;
    title: string;
    rewardFish: number;
    lines: ZoneStoryLine[];
}

export interface AsmrLevelConfig {
    subtitle: string;
    rewardCatId?: string;
    rewardFurnitureId?: string;
}

export interface LevelDef {
    id: number;
    title: string;
    mode: LevelMode;
    rewardFish: number;
    isDailyChallenge?: boolean;
    shelf?: ShelfLevelConfig;
    packing?: PackingLevelConfig;
    orderRush?: OrderRushLevelConfig;
    asmr?: AsmrLevelConfig;
}

export interface CatDef {
    id: string;
    name: string;
    breed: string;
    zone: ManorZoneId;
    texture: string;
    diary: string;
    unlockDesc: string;
    fishPerMin: number;
    defaultX: number;
    defaultY: number;
}

export interface FurnitureStyle {
    name: string;
    desc: string;
    texture: string; // Genuinely distinct sprite texture per style!
}

export interface FurnitureDef {
    id: string;
    name: string;
    zone: ManorZoneId;
    width: number;
    height: number;
    cost: number;
    defaultX: number;
    defaultY: number;
    scale: number;
    draggable: boolean;
    attractCatId?: string;
    styles: FurnitureStyle[];
}

export interface CatHatDef {
    id: string;
    name: string;
    texture: string;
    cost: number;
    bonusDesc: string;
    offsetY: number;
}

export interface RoomThemeDef {
    id: string;
    name: string;
    desc: string;
    cost: number;
    overlayHex: string;
    overlayAlpha: number;
    bgHex: string;
}

export interface GardenCropDef {
    id: string;
    name: string;
    texture: string;
    seedCost: number;
    levelsToGrow: number; // Completing levels accelerates growth!
    rewardFish: number;
    rewardProp?: 'undo' | 'magnet' | 'extraSlot' | 'shuffle';
}

export interface GardenPlotState {
    cropId: string | null;
    progress: number; // 0..levelsToGrow
}

export interface DailyTaskDef {
    id: string;
    title: string;
    metric: 'matches' | 'pets' | 'furniture' | 'levels' | 'harvests' | 'hats' | 'wishes' | 'gacha';
    target: number;
    rewardFish: number;
    rewardProp?: 'undo' | 'magnet' | 'extraSlot' | 'shuffle';
}

export interface MilestoneChestDef {
    id: string;
    requiredFurniture: number;
    title: string;
    rewardFish: number;
    rewardMagnet: number;
    rewardExtraSlot: number;
}

export interface PropInventory {
    undo: number;
    magnet: number;
    extraSlot: number;
    shuffle: number;
}

export interface SaveData {
    currentLevel: number;
    maxUnlockedLevel: number;
    fish: number;
    stars: number;
    gems: number;
    winStreak: number;
    bestWinStreak: number;
    totalMatches: number;
    totalPets: number;
    totalHarvests: number;
    claimedTasks: string[];
    claimedChests: string[];
    props: PropInventory;
    packingHintConfirmed: boolean;
    firstRugGuideSkipped: boolean;
    unlockedCats: string[];
    ownedFurniture: string[];
    furnitureStyleIndex: Record<string, number>;
    furniturePos: Record<string, { x: number; y: number; shopHeight?: number }>;
    // Non-furniture long-term content!
    ownedHats: string[];
    catEquippedHat: Record<string, string>; // catId -> hatId
    ownedThemes: string[];
    activeThemeId: string;
    gardenPlots: GardenPlotState[];
    // v4 House Renovation Details & Meta-Progression!
    roomWallStyle: Record<string, string>;
    roomFloorStyle: Record<string, string>;
    ownedRoomFinishes: string[]; // `${zoneId}_${kind}_${styleId}`
    ownedWallDecor: string[];
    catAffection: Record<string, number>;
    totalWishesFulfilled: number;
    totalGachaSpins: number;
    viewedZoneStories: string[];
    totalRushOrdersServed: number;
    checkInDaysClaimed: number;
    lastCheckInDate: string;
    lastDailyChallengeDate: string;
    bgmEnabled: boolean;
    sfxEnabled: boolean;
    asmrPureMode: boolean;
    // Only present while pure mode temporarily enables effects for a muted profile.
    restoreSfxOff?: boolean;
    noAdsPurchased: boolean;
    lastOnlineTimestamp: number;
    completedLevels: number[];
    firstPartySeen: boolean;
}
