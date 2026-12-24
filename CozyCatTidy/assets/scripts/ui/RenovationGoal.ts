import { fmt } from '../core/Language';
import { CATS, FURNITURE_LIST, LEVELS, MANOR_ZONES, MILESTONE_CHESTS, PARTY_LEVEL } from '../core/GameConfig';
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
    return next ? fmt`再添 ${next.remaining} 件开${next.target}` : '庄园家具已集齐';
}

// The first shop and the next room are separate milestones. An immediate unlock wins.
function shopRemaining(data: SaveData): number {
    return FURNITURE_LIST.filter(f => f.zone === 'shop' && !data.ownedFurniture.includes(f.id)).length;
}

export function pieceBenefit(data: SaveData, f: FurnitureDef): string {
    const owned = data.ownedFurniture;
    const next = renovationMilestone(owned.length);
    if (next?.remaining === 1) return fmt`添好就能开${next.target}`;
    const cat = CATS.find(c => c.id === f.attractCatId && !data.unlockedCats.includes(c.id));
    if (f.zone === 'shop' && !data.firstPartySeen) {
        const left = shopRemaining(data);
        if (left === 1) return '添上这件，杂货铺就齐啦';
        if (left === 2) return '杂货铺还差两件就齐啦';
    }
    return cat && f.zone !== 'shop' ? fmt`添好就能迎接${cat.name}入住` : progressHint(owned.length);
}

export function renovationHint(data: SaveData, preferred?: ManorZoneId, next?: LevelDef): string {
    const visitor = CATS.find(c => c.id === next?.asmr?.rewardCatId && !data.unlockedCats.includes(c.id));
    if (visitor && next?.id === PARTY_LEVEL) return fmt`下一关做猫爪蛋糕，迎接${visitor.name}！`;
    if (visitor) return next?.mode === 'asmr_spa'
        ? fmt`${visitor.name}在等你洗护，洗香香就搬来啦！`
        : fmt`下一关，迎接新伙伴${visitor.name}入住庄园`;
    const reward = FURNITURE_LIST.find(f => f.id === next?.asmr?.rewardFurnitureId);
    if (reward && !data.ownedFurniture.includes(reward.id)) return fmt`下一关拆快递，免费领${reward.name}`;
    const { piece, count } = renovationOptions(data, preferred);
    if (!piece) return '';
    const gift = furnitureGift(piece);
    if (gift) return fmt`通关第 ${gift.id} 关，免费获得${piece.name}`;
    const zone = MANOR_ZONES.find(z => z.id === piece.zone)!;
    if (next && count) {
        const milestone = renovationMilestone(data.ownedFurniture.length);
        if (milestone?.remaining === 1) return fmt`添上${piece.name}，就能开启${milestone.target}`;
        const cat = CATS.find(c => c.id === piece.attractCatId && !data.unlockedCats.includes(c.id));
        if (piece.zone === 'shop' && !data.firstPartySeen && shopRemaining(data) === 1) {
            return fmt`添上${piece.name}，杂货铺就布置好啦`;
        }
        if (cat) return fmt`可添${piece.name}，迎接${cat.name}入住`;
    }
    if (count) return fmt`${zone.name}可添${piece.name} · ${piece.cost} 鱼干`;
    return fmt`${piece.name}还差 ${piece.cost - data.fish} 鱼干`;
}

export function residentHint(data: SaveData, catId: string): string {
    const cat = CATS.find(c => c.id === catId);
    const room = MANOR_ZONES.find(z => z.id === cat?.zone);
    if (!cat || !room) return '';
    const remaining = room.unlockFurnitureCount - data.ownedFurniture.length;
    return remaining > 0 ? fmt`${cat.name}已入住 · 再添 ${remaining} 件开${room.name}` : '';
}
