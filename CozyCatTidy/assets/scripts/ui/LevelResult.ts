import { fmt, tr } from '../core/Language';
import { Color, Node } from 'cc';
import { REWARDED_ADS_ENABLED } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { guideAction } from './ActionGuide';
import {
    bindButtonPress, COLORS, createCozyButton, createLabel, createSpriteNode,
    createUINode, drawRoundedPanel, rewardBeat,
} from './UIHelper';

// One row for the actual payout. Streak and manor bonuses are already in the fish total.
export function drawPayout(card: Node, y: number, fish: number, stars: number, gems: number,
    bonuses: string[] = []): (quick?: boolean) => void {
    const box = createUINode('RewardBox', card);
    box.setPosition(0, y, 0);
    const prizes = [{ icon: 'shopHome/fish', text: fmt`鱼干 +${fish}` }];
    if (stars) prizes.push({ icon: 'ui/icon_star', text: fmt`星星 +${stars}` });
    if (gems) prizes.push({ icon: 'shopHome/gem', text: fmt`钻石 +${gems}` });
    const pitch = 510 / prizes.length;
    const offset = bonuses.length ? 20 : 0;
    drawRoundedPanel(box, 520, 126 + offset * 2, 28, new Color(255, 235, 194), COLORS.wood, 2, false);
    const icons = prizes.map(({ icon, text }, i) => {
        const x = (i - (prizes.length - 1) / 2) * pitch;
        const art = createSpriteNode(box, 'textures/' + icon, 62, 58, x, offset + 22);
        createLabel(box, text, 29, COLORS.textDark, x, offset - 30, true, pitch - 10);
        return art;
    });
    if (bonuses.length) {
        createLabel(box, tr('已含加成  ·  ') + bonuses.join('  ·  '), 23, COLORS.textMuted, 0, -54, false, 488);
    }
    // Shelf results are built while hidden. Start the beats only on reveal.
    return (quick = false) => icons.forEach((art, i) =>
        rewardBeat(art, quick ? 0.11 + i * 0.04 : 0.24 + i * 0.075, quick));
}

// The same stitched paw button as the shop. Leave room for its stamp and arrow.
export function drawResultActions(card: Node, y: number, primary: string, go: () => void,
    secondary: string, alternate: () => void, fish: number, watch: (onReward: () => void) => void,
    preview?: string, onPaid?: () => void): void {
    let state: 'ready' | 'watching' | 'paid' | 'left' = 'ready';
    const leave = (navigate: () => void) => () => {
        if (state === 'watching' || state === 'left' || !card.isValid) return;
        state = 'left';
        navigate();
    };
    const action = createSpriteNode(card, 'textures/shopHome/play', 516, 121, 0, y);
    action.name = 'Btn_' + primary;
    createLabel(action, primary, preview ? 33 : 35, COLORS.cream, 22, preview ? 19 : 4, true, 294);
    if (preview) createLabel(action, preview, 24, COLORS.cream, 22, -17, true, 294);
    bindButtonPress(action, leave(go));
    guideAction(card.parent!, action, 516, 121, true);
    if (!REWARDED_ADS_ENABLED) {
        createCozyButton(card, secondary, 360, 82, COLORS.woodSlot, leave(alternate), 0, y - 119, 27);
        return;
    }
    createCozyButton(card, secondary, 204, 82, COLORS.woodSlot, leave(alternate), -156, y - 119, 26);
    const claim = createCozyButton(card, fmt`看广告再领 ${fish} 鱼干`, 294, 82, COLORS.warmPanel, () => {
        if (state !== 'ready' || !card.isValid) return;
        state = 'watching';
        watch(() => {
            if (state !== 'watching' || !card.isValid || !card.parent?.isValid) return;
            state = 'paid';
            SaveManager.instance.addFish(fish);
            claim.active = false;
            const receipt = createUINode('ExtraFishReceipt', card);
            receipt.setPosition(111, y - 119, 0);
            drawRoundedPanel(receipt, 294, 78, 30, new Color(228, 244, 221), COLORS.seam, 2, false);
            const paw = createSpriteNode(receipt, 'textures/ui/cat_paw_overlay', 41, 41, -111, 0);
            createLabel(receipt, fmt`已加领 ${fish} 鱼干`, 25, COLORS.leafInk, 21, 0, true, 217);
            rewardBeat(paw, 0.08, true);
            onPaid?.();
        });
    }, 111, y - 119, 24, COLORS.textMuted, true);
}
