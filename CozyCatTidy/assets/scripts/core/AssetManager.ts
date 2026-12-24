import { ImageAsset, SpriteFrame, Texture2D } from 'cc';
import { bundleIndex } from './BundleIndex';
import { withBundle } from './ResourceLoader';

type FrameCallback = (sf: SpriteFrame | null) => void;

export class AssetManager {
    private static frames = new Map<string, { frame: SpriteFrame; view: number }>();
    private static pending = new Map<string, { view: number; callbacks: FrameCallback[] }>();
    private static view = 0;
    private static missing = false;
    public static readonly splitBuild = Object.keys(bundleIndex).length > 0;

    public static get viewFailed(): boolean {
        return this.missing;
    }

    // A rejected board did not replace the visible page. Keep its predecessor
    // alive through the recovery fade, just like a normal outgoing page.
    public static keepOutgoingView(): void {
        for (const entry of this.frames.values()) {
            if (entry.view === this.view - 1) entry.view = this.view;
        }
    }

    // Keep one adjacent view warm for a retry or return home. Never force-release
    // textures shared with another Cocos owner or the outgoing frame.
    public static beginView(): void {
        this.view++;
        this.missing = false;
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
        if (!frame && batch.view === this.view) this.missing = true;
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

        withBundle(path, bundle => {
            // A bundle can arrive long after the player left the area. A newer
            // view may adopt this request, otherwise skip the native download.
            if (!this.pending.get(path)?.callbacks.length) return this.complete(path, null);
            if (!bundle) return this.complete(path, null);
            // Primary path for Cocos Creator 3.8 SpriteFrame sub-asset
            bundle.load(`${path}/spriteFrame`, SpriteFrame, (err, sf) => {
                if (!err && sf) {
                    this.complete(path, sf);
                    return;
                }
                // Fallback: load ImageAsset and construct SpriteFrame at runtime
                bundle.load(path, ImageAsset, (err2, img) => {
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
        });
    }
}
