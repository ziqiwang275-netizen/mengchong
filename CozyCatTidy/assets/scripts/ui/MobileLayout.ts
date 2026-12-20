interface Rect { top: number; bottom: number; left: number; right: number }
interface WindowInfo {
    windowWidth: number;
    windowHeight: number;
    statusBarHeight?: number;
    safeArea?: Rect;
}
declare const wx: {
    getWindowInfo?: () => WindowInfo;
    getSystemInfoSync?: () => WindowInfo;
    getMenuButtonBoundingClientRect?: () => Rect;
};

export function mobileLayout(info: WindowInfo, menu?: Rect) {
    const { windowWidth: w, windowHeight: h, safeArea: safe } = info;
    // Some clients return screen-relative bounds beyond the game window.
    // Preserve valid insets on the other edges when clamping those bounds.
    const left = safe && safe.left >= 0 && safe.left < w / 4 ? safe.left : 0;
    const right = safe && safe.right > w * 0.75 && safe.right <= w ? w - safe.right : 0;
    const bottom = safe && safe.bottom > h * 0.75 && safe.bottom <= h ? h - safe.bottom : 0;
    const status = info.statusBarHeight || 0;
    const top = Math.max(safe && safe.top > 0 && safe.top < h / 3 ? safe.top : 0,
        status > 0 && status < h / 3 ? status : 0,
        menu && menu.top >= 0 && menu.bottom > menu.top && menu.bottom < h / 3 ? menu.bottom + 4 : 0);

    // Keep board coordinates fixed. Extra space belongs to the HUD and backdrop.
    const scale = Math.min((w - left - right) / 720, (h - top - bottom) / 1280);
    const dx = (left - right) / (2 * scale);
    const dy = (bottom - top) / (2 * scale);
    const width = w / scale;
    const height = h / scale;
    return {
        width, height, dx, dy,
        fullW: width + 2 * Math.abs(dx), fullH: height + 2 * Math.abs(dy),
        spare: Math.max(0, Math.min(240, ((h - top - bottom) / scale - 1280) / 2)),
        hit: Math.ceil(44 / scale),
    };
}

export function readLayout(windowWidth: number, windowHeight: number) {
    let info: WindowInfo | undefined;
    let menu: Rect | undefined;
    if (typeof wx !== 'undefined') {
        try { info = wx.getWindowInfo?.(); } catch { /* older clients */ }
        if (!info?.windowWidth || !info?.windowHeight) {
            try { info = wx.getSystemInfoSync?.(); } catch { /* use engine dimensions */ }
        }
        try { menu = wx.getMenuButtonBoundingClientRect?.(); } catch { /* status bar only */ }
    }
    const bounds = info && info.windowWidth > 0 && info.windowHeight > 0
        ? info : { windowWidth, windowHeight };
    if (typeof wx !== 'undefined' && !(menu && menu.top >= 0 && menu.bottom > menu.top
        && menu.bottom < bounds.windowHeight / 3 && menu.right > menu.left)) {
        // During startup the capsule can be missing or all zeros. Reserve a
        // temporary row below the status bar until the next resize/show.
        const validTop = (v = 0) => v > 0 && v < bounds.windowHeight / 3 ? v : 0;
        const top = Math.max(validTop(bounds.statusBarHeight), validTop(bounds.safeArea?.top), 24);
        menu = { left: 0, right: bounds.windowWidth, top, bottom: top + 40 };
    }
    return mobileLayout(bounds, menu);
}
