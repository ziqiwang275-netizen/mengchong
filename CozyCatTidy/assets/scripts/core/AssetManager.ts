import { ImageAsset, resources, SpriteFrame, Texture2D } from 'cc';

export class AssetManager {
    private static _cache: Map<string, SpriteFrame> = new Map();

    public static loadSpriteFrame(path: string, cb: (sf: SpriteFrame | null) => void): void {
        const cached = this._cache.get(path);
        if (cached && cached.isValid) {
            cb(cached);
            return;
        }

        // Primary path for Cocos Creator 3.8 SpriteFrame sub-asset
        resources.load(`${path}/spriteFrame`, SpriteFrame, (err, sf) => {
            if (!err && sf) {
                this._cache.set(path, sf);
                cb(sf);
                return;
            }
            // Fallback: load ImageAsset and construct SpriteFrame at runtime
            resources.load(path, ImageAsset, (err2, img) => {
                if (!err2 && img) {
                    const tex = new Texture2D();
                    tex.image = img;
                    const created = new SpriteFrame();
                    created.texture = tex;
                    this._cache.set(path, created);
                    cb(created);
                    return;
                }
                cb(null);
            });
        });
    }
}
