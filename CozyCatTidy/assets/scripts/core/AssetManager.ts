import { ImageAsset, resources, SpriteFrame, Texture2D } from 'cc';

type FrameCallback = (sf: SpriteFrame | null) => void;

export class AssetManager {
    private static frames = new Map<string, { frame: SpriteFrame; view: number }>();
    private static pending = new Map<string, { view: number; callbacks: FrameCallback[] }>();
    private static view = 0;

    // Keep one adjacent view warm for a retry or return home. Never force-release
    // textures shared with another Cocos owner or the outgoing frame.
    public static beginView(): void {
        this.view++;
        // A shared in-flight request may be adopted by the next view. Only its
        // new listeners should run, even if the previous nodes are still fading.
        for (const batch of this.pending.values()) batch.callbacks.length = 0;
        this.frames.forEach(({ frame, view }, path) => {
            if (view >= this.view - 1) return;
            this.frames.delete(path);
            if (frame.isValid) frame.decRef();
        });
    }

    public static get viewReady(): boolean {
        for (const batch of this.pending.values()) {
            if (batch.view === this.view) return false;
        }
        return true;
    }

    private static complete(path: string, frame: SpriteFrame | null): void {
        const batch = this.pending.get(path)!;
        this.pending.delete(path);
        if (frame) {
            frame.addRef();
            this.frames.set(path, { frame, view: batch.view });
        }
        for (const cb of batch.callbacks) cb(frame);
    }

    public static loadSpriteFrame(path: string, cb: FrameCallback): void {
        const cached = this.frames.get(path);
        if (cached?.frame.isValid) {
            cached.view = this.view;
            cb(cached.frame);
            return;
        }
        const batch = this.pending.get(path);
        if (batch) {
            batch.view = this.view;
            batch.callbacks.push(cb);
            return;
        }
        this.pending.set(path, { view: this.view, callbacks: [cb] });

        // Primary path for Cocos Creator 3.8 SpriteFrame sub-asset
        resources.load(`${path}/spriteFrame`, SpriteFrame, (err, sf) => {
            if (!err && sf) {
                this.complete(path, sf);
                return;
            }
            // Fallback: load ImageAsset and construct SpriteFrame at runtime
            resources.load(path, ImageAsset, (err2, img) => {
                if (!err2 && img) {
                    const tex = new Texture2D();
                    tex.image = img;
                    const created = new SpriteFrame();
                    created.texture = tex;
                    this.complete(path, created);
                    return;
                }
                this.complete(path, null);
            });
        });
    }
}
