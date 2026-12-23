import { CATS, FURNITURE_LIST, LEVELS, MANOR_ZONES, MILESTONE_CHESTS } from '../core/GameConfig';
import type { FurnitureDef, LevelDef, ManorZoneId, SaveData } from '../core/Types';

export function furnitureGift(f: FurnitureDef) {
    return LEVELS.find(level => level.asmr?.rewardFurnitureId === f.id);
}

// Keep the purchase available, but prefer an affordable alternative near a free reward.
export function upcomingGift(data: SaveData, f: FurnitureDef) {
    const gift = furnitureGift(f);
    return gift && data.maxUnlockedLevel >= gift.id - 1 && !data.ownedFurniture.includes(f.id)
        ? gift : undefined;
}

// Recommendations only. A choice is affordable on its own, not a shopping basket.
export function renovationOptions(data: SaveData, preferred?: ManorZoneId) {
    const owned = data.ownedFurniture;
    const rooms = MANOR_ZONES.filter(z => owned.length >= z.unlockFurnitureCount);
    const missing = FURNITURE_LIST.filter(f => !owned.includes(f.id) && rooms.some(z => z.id === f.zone));
    const ready = missing.filter(f => f.cost <= data.fish);
    const pool = ready.length ? ready : missing;
    const local = pool.filter(f => f.zone === preferred);
    const candidates = local.length ? local : pool;
    const alternatives = ready.length ? candidates.filter(f => !upcomingGift(data, f)) : [];
    const choices = alternatives.length ? alternatives : candidates;
    const piece = choices.reduce<FurnitureDef | undefined>((best, f) =>
        !best || f.cost < best.cost ? f : best, undefined);
    return { piece, count: ready.length };
}

// Count all owned pieces, including the starting counter and ASMR gift.
export function renovationMilestone(owned: number) {
    const zone = MANOR_ZONES.find(z => z.unlockFurnitureCount > owned);
    if (zone) return { remaining: zone.unlockFurnitureCount - owned, target: zone.name };
    const chest = MILESTONE_CHESTS.find(c => c.requiredFurniture > owned);
    if (chest) return { remaining: chest.requiredFurniture - owned, target: '庄园大宝箱' };
    return undefined;
}

export function progressHint(owned: number): string {
    const next = renovationMilestone(owned);
    return next ? `再添 ${next.remaining} 件开${next.target}` : '庄园家具已集齐';
}

export function renovationHint(data: SaveData, preferred?: ManorZoneId, next?: LevelDef): string {
    const visitor = CATS.find(c => c.id === next?.asmr?.rewardCatId && !data.unlockedCats.includes(c.id));
    if (visitor) return next?.mode === 'asmr_spa'
        ? `${visitor.name}在等你洗护，洗香香就搬来啦！`
        : `下一关，迎接新伙伴${visitor.name}入住庄园`;
    const reward = FURNITURE_LIST.find(f => f.id === next?.asmr?.rewardFurnitureId);
    if (reward && !data.ownedFurniture.includes(reward.id)) return `下一关拆快递，免费领${reward.name}`;
    const { piece, count } = renovationOptions(data, preferred);
    if (!piece) return '';
    const gift = furnitureGift(piece);
    if (gift) return `通关第 ${gift.id} 关，免费获得${piece.name}`;
    const zone = MANOR_ZONES.find(z => z.id === piece.zone)!;
    if (next && count) {
        const milestone = renovationMilestone(data.ownedFurniture.length);
        if (milestone?.remaining === 1) return `添上${piece.name}，就能开启${milestone.target}`;
        const cat = CATS.find(c => c.id === piece.attractCatId && !data.unlockedCats.includes(c.id));
        if (cat) return `可添${piece.name}，迎接${cat.name}入住`;
    }
    if (count) return `${zone.name}可添${piece.name} · ${piece.cost} 鱼干`;
    return `${piece.name}还差 ${piece.cost - data.fish} 鱼干`;
}

export function residentHint(data: SaveData, catId: string): string {
    const cat = CATS.find(c => c.id === catId);
    const room = MANOR_ZONES.find(z => z.id === cat?.zone);
    if (!cat || !room) return '';
    const remaining = room.unlockFurnitureCount - data.ownedFurniture.length;
    return remaining > 0 ? `${cat.name}已入住 · 再添 ${remaining} 件开${room.name}` : '';
}
