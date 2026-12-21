import { BlockInputEvents, Color, Node, tween, Tween, UIOpacity, Vec3 } from 'cc';
import { AudioManager } from '../core/AudioManager';
import { CATS, FURNITURE_LIST, MANOR_ZONES, PARTY_CAT_ID, PARTY_LEVEL } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { CatDef, SaveData } from '../core/Types';
import { COLORS, createCozyButton, createLabel, createSpriteNode, createUINode, drawPaperPanel, drawRoundedPanel, spawnSparkles } from './UIHelper';

export const CAKE_SPOTS: [number, number][] = [[-112, 92], [112, 92], [0, 8], [-108, -108], [108, -108]];

// The decorations belong to the cake, independent of the disposable puzzle markers.
export function createPartyCake(parent: Node, finished = false): Node {
    const cake = createUINode('PartyCake', parent);
    createSpriteNode(cake, 'textures/a2/cake', 504, 504, 0, -12);
    if (finished) {
        for (const [x, y] of CAKE_SPOTS) {
            for (const kind of ['cream', 'petal', 'polish']) decorateCake(cake, x, y, kind);
        }
        decorateCake(cake, 0, -172, 'ribbon');
    }
    return cake;
}

export function decorateCake(cake: Node, x: number, y: number, kind: string, rainbow = false): void {
    // Each rosette and its fruit follow the cake into the celebration and summary.
    const name = `Rosette_${x}_${y}`;
    const size = rainbow ? 103 : 122;
    if (kind === 'cream') {
        const cream = createSpriteNode(cake, rainbow ? 'textures/a5/icing' : 'textures/a2/cream', size, size, x, y + 8);
        cream.name = name;
    } else if (kind === 'petal') {
        createSpriteNode(cake, rainbow ? 'textures/a5/strawberry' : 'textures/a2/berry', 66, 66, x, y + 29);
    } else if (kind === 'polish') {
        const cream = cake.getChildByName(name);
        const baked = createSpriteNode(cake, rainbow ? 'textures/a5/caramel' : 'textures/a2/toasted', size, size, x, y + 8);
        if (cream) {
            baked.setSiblingIndex(cream.getSiblingIndex());
            cream.destroy();
        }
        if (!rainbow) createSpriteNode(cake, 'textures/a2/glint', 34, 34, x + 44, y + 39);
    } else if (kind === 'ribbon') {
        if (rainbow) {
            createSpriteNode(cake, 'textures/a5/knot', 157, 157, x, y - 8);
            return;
        }
        const band = createUINode('SatinBand', cake);
        band.setPosition(x, y - 8, 0);
        drawRoundedPanel(band, 392, 23, 9, COLORS.pink, new Color(176, 68, 66), 3, false);
        createSpriteNode(cake, 'textures/a2/bow', 145, 135, x, y);
    }
}

export function partyGoal(data: SaveData): string {
    const owned = data.ownedFurniture.length;
    const available = FURNITURE_LIST.filter(f => f.attractCatId && f.cost <= data.fish
        && data.ownedFurniture.indexOf(f.id) < 0 && data.unlockedCats.indexOf(f.attractCatId) < 0
        && MANOR_ZONES.some(z => z.id === f.zone && owned >= z.unlockFurnitureCount))
        .sort((a, b) => a.cost - b.cost)[0];
    if (available) {
        const cat = CATS.find(c => c.id === available.attractCatId)!;
        return `花 ${available.cost} 小鱼干添置${available.name}，迎接${cat.name}！`;
    }
    const next = MANOR_ZONES.find(z => z.unlockFurnitureCount > owned);
    return next ? `再添 ${next.unlockFurnitureCount - owned} 件家具，就能开启${next.name}！` : '去第 16 关继续营业吧！';
}

export function partyGuests(ids: string[], featuredId = PARTY_CAT_ID): CatDef[] {
    // The final missing level may award its own cat, e.g. Calico on level 7.
    return ids.filter((id, index) => id !== featuredId && ids.indexOf(id) === index)
        .map(id => CATS.find(c => c.id === id))
        .filter((cat): cat is CatDef => !!cat).slice(0, 4);
}

interface PartyOptions {
    cake?: Node;
    newCatId?: string;
    fish: number;
    stars: number;
    gems: number;
    home: () => void;
    next: () => void;
    double: (onReward: () => void) => void;
}

export function showFirstParty(parent: Node, options: PartyOptions): void {
    const save = SaveManager.instance;
    const data = save.data;
    const tabby = CATS.find(c => c.id === PARTY_CAT_ID && data.unlockedCats.indexOf(c.id) >= 0);
    const newcomer = CATS.find(c => c.id === options.newCatId && data.unlockedCats.indexOf(c.id) >= 0);
    const featured = newcomer || tabby;
    const guests = partyGuests(data.unlockedCats, featured?.id);
    const caption = newcomer ? `新伙伴 · ${newcomer.name}，欢迎回家！` : tabby ? `${tabby.name}和大家一起庆祝！` : '大家一起庆祝吧！';
    const mask = createUINode('FirstParty', parent);
    drawRoundedPanel(mask, 720, 1280, 0, new Color(57, 31, 31, 170), null, 0, false);
    mask.addComponent(BlockInputEvents);
    const cake = options.cake || createPartyCake(mask, true);

    let closed = false;
    const summary = () => {
        if (closed || !mask.isValid || !mask.parent) return;
        closed = true;
        Tween.stopAllByTarget(cake);
        const card = createUINode('PartySummary', mask);
        drawPaperPanel(card, 634, 1080, 40);
        createLabel(card, '第一次猫咪派对！', 46, COLORS.textDark, 0, 466);
        createLabel(card, `已完成前 ${PARTY_LEVEL} 个营业关卡`, 25, COLORS.textMuted, 0, 402);
        cake.setParent(card);
        cake.setScale(0.39, 0.39, 1);
        cake.setPosition(0, 260, 0);
        guests.forEach((cat, i) => {
            const x = [-186, 188, -200, 200][i];
            createSpriteNode(card, cat.texture, 124, 124, x, i < 2 ? 315 : 205);
        });
        if (featured) createSpriteNode(card, featured.texture, 112, 112, -205, 81);
        const greeting = !options.cake && newcomer ? `新伙伴 · ${newcomer.name}（${newcomer.breed}）` : caption;
        createLabel(card, greeting, 27, new Color(171, 69, 72), featured ? 42 : 0, 76, true, 398);
        const stats = createUINode('PartyStats', card);
        stats.setPosition(0, -48, 0);
        drawRoundedPanel(stats, 560, 116, 24, COLORS.warmPanel, null, 0, false);
        const counts = [data.unlockedCats.length, data.ownedFurniture.length, save.getUnlockedZoneCount(), data.winStreak];
        ['入住猫咪', '拥有家具', '开放区域', '当前连胜'].forEach((label, i) => {
            const x = (i - 1.5) * 136;
            createLabel(stats, label, 24, COLORS.textMuted, x, 24);
            createLabel(stats, String(counts[i]), 34, COLORS.textDark, x, -19);
        });
        createSpriteNode(card, 'textures/ui/icon_fish', 46, 46, -186, -165);
        const gems = options.gems ? `   钻石 +${options.gems}` : '';
        createLabel(card, `+${options.fish} 小鱼干   星星 +${options.stars}${gems}`, 29, COLORS.textDark, 33, -165, true, 408);
        createLabel(card, partyGoal(data), 24, new Color(53, 128, 81), 0, -245, true, 564);
        createCozyButton(card, '回庄园看看大家', 524, 90, COLORS.mint, options.home, 0, -342, 30);
        createCozyButton(card, '继续第 16 关', 252, 76, COLORS.pinkSoft, options.next, -138, -452, 26);
        let claiming = false;
        createCozyButton(card, `广告双倍 · 再领 ${options.fish}`, 248, 76, COLORS.warmPanel, () => {
            if (claiming) return;
            claiming = true;
            options.double(() => {
                if (!claiming || !mask.isValid || !mask.parent) return;
                claiming = false;
                save.addFish(options.fish);
                options.home();
            });
        }, 138, -452, 21);
    };

    // A missing earlier level was just filled in. Only show the milestone card.
    if (!options.cake) return summary();

    const stage = createUINode('PartyStage', mask);
    const backdrop = createSpriteNode(stage, 'textures/a5/awning', 1002, 1280);
    const opacity = backdrop.addComponent(UIOpacity);
    opacity.opacity = 0;
    tween(opacity).to(0.75, { opacity: 255 }).start();
    cake.setParent(stage);
    tween(cake).to(0.78, { scale: new Vec3(1.07, 1.07, 1), position: new Vec3(0, -29, 0) }).start();
    for (const sign of [-1, 1]) {
        createSpriteNode(stage, 'textures/a2/bow', 102, 102, sign * 296, 532);
        for (let i = 0; i < 3; i++) {
            createSpriteNode(stage, 'textures/a2/glint', 36 + i * 9, 36 + i * 9, sign * (136 + i * 57), 392 - 27 * i);
        }
    }
    const banner = createUINode('PartyBanner', stage);
    banner.setPosition(0, 481, 0);
    drawRoundedPanel(banner, 510, 92, 38, COLORS.cream, COLORS.outline, 4);
    createLabel(banner, '第一次猫咪派对！', 37);
    guests.forEach((cat, i) => {
        const side = i % 2 === 0 ? -1 : 1;
        const y = i < 2 ? 237 : -322;
        const wave = cat.id === 'cat_orange' ? 'textures/cats/cat_orange_happy' : `textures/a3/${cat.id}_happy`;
        const node = createSpriteNode(stage, wave, 179, 179, side * 462, y);
        tween(node).delay(0.8).to(0.98, { position: new Vec3(side * 234, y, 0) }, { easing: 'backOut' })
            .delay(0.45).by(0.18, { position: new Vec3(0, 35, 0) }).by(0.18, { position: new Vec3(0, -35, 0) }).start();
    });
    if (tabby) {
        const cat = createSpriteNode(stage, 'textures/a3/cat_tabby_jump', 204, 204, 0, 294);
        cat.setScale(0, 0, 1);
        tween(cat).delay(1.8).to(0.54, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
    }
    const note = createUINode('PartyWelcome', stage);
    note.setPosition(0, -445, 0);
    drawRoundedPanel(note, 484, 76, 30, COLORS.cream);
    createLabel(note, caption, 28, COLORS.textDark, 0, 0, true, 452);
    note.active = false;
    const finish = () => {
        if (closed) return;
        Tween.stopAllByTarget(stage);
        summary();
        stage.destroy();
    };
    createCozyButton(stage, '跳过', 144, 62, COLORS.cream, finish, 0, -558, 26);
    tween(stage).delay(1.8).call(() => {
        note.active = true;
        AudioManager.instance.playSfx('sfx_meow');
    }).delay(1).call(() => {
        for (const x of [-222, 222]) {
            spawnSparkles(stage, x, 65, 14, '#FFD452');
            spawnSparkles(stage, x, -105, 10, '#FF879A');
        }
    }).delay(2.6).call(finish).start();
}
