import { CATS, FURNITURE_LIST, MANOR_ZONES, MILESTONE_CHESTS } from '../core/GameConfig';
import type { FurnitureDef, ManorZoneId, SaveData } from '../core/Types';

// Recommendations only. A choice is affordable on its own, not a shopping basket.
export function renovationOptions(data: SaveData, preferred?: ManorZoneId) {
    const owned = data.ownedFurniture;
    const rooms = MANOR_ZONES.filter(z => owned.length >= z.unlockFurnitureCount);
    const missing = FURNITURE_LIST.filter(f => !owned.includes(f.id) && rooms.some(z => z.id === f.zone));
    const ready = missing.filter(f => f.cost <= data.fish);
    const pool = ready.length ? ready : missing;
    const local = pool.filter(f => f.zone === preferred);
    const choices = local.length ? local : pool;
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

export function renovationHint(data: SaveData, preferred?: ManorZoneId): string {
    const { piece, count } = renovationOptions(data, preferred);
    if (!piece) return '';
    const zone = MANOR_ZONES.find(z => z.id === piece.zone)!;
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
