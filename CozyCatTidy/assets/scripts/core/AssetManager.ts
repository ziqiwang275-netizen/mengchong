import { ImageAsset, SpriteFrame, Texture2D } from 'cc';
import { LEVEL_LOAD_SECONDS, withBundle } from './ResourceLoader';

type FrameCallback = (sf: SpriteFrame | null) => void;

interface FrameRequest {
    view: number;
    callbacks: FrameCallback[];
    remaining: number;
    retryPending: boolean;
    retried: boolean;
}

export class AssetManager {
    private static frames = new Map<string, { frame: SpriteFrame; view: number }>();
    private static pending = new Map<string, FrameRequest>();
    private static view = 0;
    private static missing = false;
    // A retry of a timed-out board needs fresh requests, even for the same paths.
    public static discardPendingView(): void {
        for (const [path, batch] of this.pending) {
            if (batch.view !== this.view) continue;
            batch.callbacks.length = 0;
            this.pending.delete(path);
        }
    }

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
        this.pending.forEach((batch, path) => {
            batch.callbacks.length = 0;
            if (batch.retryPending || batch.view < this.view - 1) this.pending.delete(path);
        });
        this.frames.forEach(({ frame, view }, path) => {
            if (view >= this.view - 1) return;
            this.frames.delete(path);
            if (frame.isValid) frame.decRef();
        });
    }

    public static dispose(): void {
        this.pending.forEach(batch => batch.callbacks.length = 0);
        this.pending.clear();
        this.frames.forEach(({ frame }) => {
            if (frame.isValid) frame.decRef();
        });
        this.frames.clear();
        this.missing = false;
    }

    public static get viewReady(): boolean {
        for (const batch of this.pending.values()) {
            if (batch.view === this.view) return false;
        }
        return true;
    }

    // The board entry deadline still takes priority. Home art and sprites first
    // requested during play also need a deadline when the native loader stalls.
    public static updateLoads(dt: number): void {
        if (!this.pending.size) return;
        this.pending.forEach((batch, path) => {
            if ((batch.remaining -= dt) > 0) return;
            if (batch.retryPending) {
                const callbacks = batch.callbacks;
                batch.callbacks = [];
                this.requestFrame(path, callbacks, true);
            } else {
                this.complete(path, null);
            }
        });
    }

    private static complete(path: string, frame: SpriteFrame | null): void {
        const batch = this.pending.get(path)!;
        if (!frame && batch.callbacks.length && !batch.retried) {
            batch.retryPending = true;
            batch.remaining = 1.25;
            return;
        }
        this.pending.delete(path);
        if (!batch.callbacks.length) return;
        if (!frame && batch.view === this.view) this.missing = true;
        if (frame) {
            frame.addRef();
            this.frames.set(path, { frame, view: batch.view });
        }
        const callbacks = batch.callbacks;
        batch.callbacks = [];
        for (const cb of callbacks) cb(frame);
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
        this.requestFrame(path, [cb], false);
    }

    private static requestFrame(path: string, callbacks: FrameCallback[], retried: boolean): void {
        const request = { view: this.view, callbacks, retried, remaining: Infinity, retryPending: false };
        this.pending.set(path, request);
        const current = () => this.pending.get(path) === request && !request.retryPending;

        withBundle(path, bundle => {
            // A bundle can arrive long after the player left the area. A newer
            // view may adopt this request, otherwise skip the native download.
            if (!current()) return;
            if (!request.callbacks.length) return this.complete(path, null);
            if (!bundle) return this.complete(path, null);
            request.remaining = LEVEL_LOAD_SECONDS;
            // Primary path for Cocos Creator 3.8 SpriteFrame sub-asset
            bundle.load(`${path}/spriteFrame`, SpriteFrame, (err, sf) => {
                if (!current()) return;
                if (!err && sf) {
                    this.complete(path, sf);
                    return;
                }
                if (!request.callbacks.length) return this.complete(path, null);
                // Fallback: load ImageAsset and construct SpriteFrame at runtime
                bundle.load(path, ImageAsset, (err2, img) => {
                    if (!current()) return;
                    if (!request.callbacks.length) return this.complete(path, null);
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
