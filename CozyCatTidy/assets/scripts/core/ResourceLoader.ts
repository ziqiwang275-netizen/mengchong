import { assetManager, AssetManager, resources } from 'cc';
import { bundleIndex } from './BundleIndex';

type Ready = (bundle: AssetManager.Bundle | null) => void;
export const LEVEL_LOAD_SECONDS = 12;
interface BundleRequest {
    listeners: Ready[];
    remaining: number;
}
const pending = new Map<string, BundleRequest>();

function finish(name: string, request: BundleRequest, result: AssetManager.Bundle | null): void {
    if (pending.get(name) !== request) return;
    pending.delete(name);
    const listeners = request.listeners;
    request.listeners = [];
    for (const listener of listeners) listener(result);
}

// Share the game's foreground clock. A suspended app cannot make download progress.
export function updateBundleLoads(dt: number): void {
    if (!pending.size) return;
    pending.forEach((request, name) => {
        if ((request.remaining -= dt) <= 0) finish(name, request, null);
    });
}

export function discardBundleLoads(): void {
    pending.forEach(request => request.listeners.length = 0);
    pending.clear();
}

// One download per bundle even if an entire room requests its sprites together.
// The owning view/audio layer still decides whether a late asset is relevant.
export function withBundle(path: string, ready: Ready): void {
    const name = bundleIndex[path];
    if (!name) return ready(resources);
    const cached = assetManager.getBundle(name);
    if (cached) return ready(cached);
    const queue = pending.get(name);
    if (queue) {
        queue.listeners.push(ready);
        return;
    }

    const request = { listeners: [ready], remaining: LEVEL_LOAD_SECONDS };
    pending.set(name, request);
    assetManager.loadBundle(name, { maxRetryCount: 1 },
        (error, bundle) => finish(name, request, error ? null : bundle || null));
}
