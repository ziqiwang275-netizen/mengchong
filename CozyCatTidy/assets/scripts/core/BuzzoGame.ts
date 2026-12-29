// BuzzoGame Bridge 1.0, ordinary play. Only the site's paired frames negotiate
// a session. Standalone Web and the mini game keep their own preferences.
interface Player {
    start(language: 'zh' | 'en'): void;
    unlockAudio(): void;
    sync(): void;
    destroy(): void;
}

function parentOrigin(): string | undefined {
    if (window.parent === window) return;
    const { origin, hostname, protocol, port } = location;
    if (origin === 'https://cozy-cat.buzzogame.com') return 'https://buzzogame.com';
    if (origin === 'https://preview-cozy-cat.buzzogame.com') return 'https://preview.buzzogame.com';
    if (origin === 'http://127.0.0.1:3101') return 'http://localhost:3100';
    if (protocol === 'http:' && hostname === 'cozy-cat.localhost' && Number(port) >= 1024)
        return 'http://localhost:' + port;
}

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const size = (n: number) => Number.isSafeInteger(n) && n > 0;

export class BuzzoGame {
    private session = '';
    private received = 0;
    private sent = 0;
    private closed = false;
    private muted = true;
    private manual = false;
    private round = false;
    private measuring = false;
    private interacted = false;
    private pointerDown = false;
    private readonly canvas = document.getElementById('GameCanvas');
    private restoreCanvas?: () => void;
    private readonly delivery = new URL(location.href).searchParams.get('delivery');
    public held = false;
    public ready = false;

    public get silent(): boolean { return this.held || this.muted; }
    private get running(): boolean { return this.round && !this.held && !this.manual; }

    public static connect(player: Player): BuzzoGame | undefined {
        const site = parentOrigin();
        if (site) return new BuzzoGame(site, player);
    }

    private constructor(private site: string, private player: Player) {
        // Creator focuses the canvas at touchstart, before Chromium grants
        // activation to a cross-origin frame. Leave focus to the host until then.
        const canvas = this.canvas;
        if (canvas && navigator.userActivation) {
            const focus = canvas.focus;
            const touchAction = canvas.style.touchAction;
            canvas.style.touchAction = 'none';
            canvas.focus = options => {
                if (navigator.userActivation.isActive) focus.call(canvas, options);
            };
            // Keep the browser's activation gesture, but never give Creator
            // a second game move from its compatibility mouse events.
            const skipDuplicate = (e: MouseEvent) => {
                if (e.isTrusted && canvas.hasAttribute('data-native-tap')) e.stopPropagation();
            };
            canvas.addEventListener('mousedown', skipDuplicate, true);
            canvas.addEventListener('mouseup', skipDuplicate, true);
            this.restoreCanvas = () => {
                canvas.focus = focus;
                canvas.style.touchAction = touchAction;
                canvas.removeAttribute('data-native-tap');
                canvas.removeEventListener('mousedown', skipDuplicate, true);
                canvas.removeEventListener('mouseup', skipDuplicate, true);
            };
        }
        window.addEventListener('message', this.receive);
        window.addEventListener('pointerdown', this.input, true);
        window.addEventListener('pointerup', this.input, true);
        window.addEventListener('blur', this.blur);
        window.addEventListener('pagehide', this.leave);
        window.parent.postMessage({ version: 1, type: 'BRIDGE_READY',
            capabilities: ['PAUSE', 'RESUME', 'RESIZE', 'DESTROY', 'SET_MUTED', 'SET_ACTIVITY', 'PLAYER_POINTER'] }, site);
    }

    private send(type: string, fields: object = {}): void {
        if (!this.closed && this.session) window.parent.postMessage({
            version: 1, session: this.session, seq: ++this.sent, type, ...fields,
        }, this.site);
    }

    public loaded(failed: boolean): void {
        if (this.ready || this.closed) return;
        if (failed) {
            this.send('FAILED');
            this.dispose();
            return;
        }
        this.ready = true;
        this.player.sync();
        this.send('GAME_READY');
    }

    public begin(): void {
        if (this.round || !this.ready) return;
        this.round = true;
        this.send('GAME_START');
        if (!this.running) this.send('GAME_PAUSED');
    }

    public end(result: 'win' | 'lose' | 'abandoned'): void {
        if (this.round) this.send('GAME_END', { result });
        this.round = this.manual = false;
    }

    public pauseDialog(value: boolean): void {
        if (value === this.manual) return;
        this.manual = value;
        if (this.round && !this.held) this.send(value ? 'GAME_PAUSED' : 'GAME_RESUMED');
    }

    private hold(value: boolean): void {
        const changed = this.held !== value;
        this.held = value;
        if (value) this.pointerDown = false;
        this.player.sync();
        if (changed && this.round && !this.manual) this.send(value ? 'GAME_PAUSED' : 'GAME_RESUMED');
    }

    public background(): void {
        if (this.closed) return;
        this.muted = true;
        this.hold(true);
    }

    private blur = () => { if (this.ready) this.send('FRAME_BLUR'); };
    private leave = (e: PageTransitionEvent) => { if (!e.persisted) this.dispose(); };
    private input = (e: PointerEvent) => {
        if (!e.isTrusted || !e.isPrimary || e.button !== 0 || !this.canvas || e.target !== this.canvas) return;
        if (e.type === 'pointerdown' && navigator.userActivation) {
            this.canvas.toggleAttribute('data-native-tap', e.pointerType === 'touch' && !navigator.userActivation.isActive);
        }
        this.activity(e.type === 'pointerdown');
    };

    private activity(nativePress = false): void {
        if (!this.ready || this.held || document.hidden) return;
        if (!this.interacted) {
            if (nativePress) this.player.unlockAudio();
            this.interacted = true;
            this.send('FIRST_INTERACTION');
        }
        if (this.measuring && this.running) this.send('PLAY_ACTIVITY');
    }

    // Only the platform's scaled input layer uses forwarded CSS coordinates.
    private pointer({ delivery, action, x, y }): void {
        if (!this.ready || this.held || document.hidden || !this.delivery || this.delivery !== delivery
            || !uuid.test(delivery) || !Number.isFinite(x) || !Number.isFinite(y)) return;
        const canvas = this.canvas;
        if (!canvas || !['mousedown', 'mousemove', 'mouseup'].includes(action)) return;
        if (action === 'mousedown' ? this.pointerDown : !this.pointerDown) return;
        const cancel = action === 'mouseup' && x === -1 && y === -1;
        if (!cancel && (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight)) return;
        this.pointerDown = action !== 'mouseup';
        if (!cancel && action !== 'mousemove') this.activity();
        canvas.dispatchEvent(new MouseEvent(action, { view: window, bubbles: true, cancelable: true,
            buttons: this.pointerDown ? 1 : 0, clientX: x, clientY: y }));
    }

    private receive = (event: MessageEvent) => {
        const c = event.data;
        if (this.closed || event.source !== window.parent || event.origin !== this.site || !c) return;
        if (c.type === 'PLAYER_POINTER') return this.pointer(c);
        if (c.version !== 1 || c.seq !== this.received + 1 || typeof c.session !== 'string'
            || !uuid.test(c.session) || (this.session ? c.session !== this.session : c.type !== 'INIT')) return;
        if (!this.session) this.session = c.session;
        this.received++;
        let state: object | undefined;
        try {
            switch (c.type) {
                case 'INIT':
                    if (c.seq !== 1 || !size(c.width) || !size(c.height) || typeof c.blocked !== 'boolean'
                        || typeof c.muted !== 'boolean' || !['en', 'zh-CN'].includes(c.language)) break;
                    this.held = c.blocked;
                    this.muted = c.muted;
                    document.documentElement.lang = c.language;
                    this.player.start(c.language === 'en' ? 'en' : 'zh');
                    state = { initialized: true, blocked: this.held, muted: this.muted, language: c.language };
                    break;
                case 'PAUSE':
                    if (c.reason !== 'menu' && c.reason !== 'background') break;
                    if (c.reason === 'background') this.background();
                    else this.hold(true);
                    state = { blocked: true, running: false, muted: this.silent };
                    break;
                case 'RESUME':
                    if (c.requested !== undefined && typeof c.requested !== 'boolean') break;
                    this.hold(false);
                    state = { blocked: false, running: this.running };
                    break;
                case 'SET_MUTED':
                    if (typeof c.muted !== 'boolean') break;
                    this.muted = c.muted;
                    this.player.sync();
                    state = { muted: this.muted };
                    break;
                case 'SET_ACTIVITY':
                    if (typeof c.enabled !== 'boolean') break;
                    this.measuring = c.enabled;
                    state = { activity: this.measuring };
                    break;
                case 'RESIZE':
                    if (!size(c.width) || !size(c.height)) break;
                    window.dispatchEvent(new Event('resize'));
                    state = { width: innerWidth, height: innerHeight };
                    break;
                case 'DESTROY':
                    // The host has already ended the visit. It accepts only the
                    // next numbered ACK, not another round event during teardown.
                    this.round = false;
                    this.hold(true);
                    this.player.destroy();
                    state = { destroyed: true };
                    break;
            }
        } catch {
            state = undefined;
        }
        this.send(state ? 'ACK' : 'NACK', { replyTo: c.seq, state });
        if (c.type === 'DESTROY' || (!state && c.seq === 1)) this.dispose(c.type !== 'DESTROY');
    };

    public dispose(stop = true): void {
        if (this.closed) return;
        this.closed = true;
        window.removeEventListener('message', this.receive);
        window.removeEventListener('pointerdown', this.input, true);
        window.removeEventListener('pointerup', this.input, true);
        window.removeEventListener('blur', this.blur);
        window.removeEventListener('pagehide', this.leave);
        this.restoreCanvas?.();
        if (stop) this.player.destroy();
    }
}
