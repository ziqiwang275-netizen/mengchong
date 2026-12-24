import { assetManager, AssetManager, resources } from 'cc';
import { bundleIndex } from './BundleIndex';

type Ready = (bundle: AssetManager.Bundle | null) => void;
const pending = new Map<string, Ready[]>();

// One download per bundle even if an entire room requests its sprites together.
// The owning view/audio layer still decides whether a late asset is relevant.
export function withBundle(path: string, ready: Ready): void {
    const name = bundleIndex[path];
    if (!name) return ready(resources);
    const cached = assetManager.getBundle(name);
    if (cached) return ready(cached);
    const queue = pending.get(name);
    if (queue) {
        queue.push(ready);
        return;
    }

    const listeners = [ready];
    pending.set(name, listeners);
    // Creator already retries bundle downloads. One shared retry stays within
    // the board's loading budget on a rejected URL, without a second retry loop.
    assetManager.loadBundle(name, { maxRetryCount: 1 }, (error, bundle) => {
        pending.delete(name);
        for (const listener of listeners) listener(error ? null : bundle || null);
    });
}
