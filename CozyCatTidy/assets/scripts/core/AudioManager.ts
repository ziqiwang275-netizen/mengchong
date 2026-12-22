import { AudioClip, AudioSource, Node, resources, sys } from 'cc';
import { SaveManager } from './SaveManager';
import { ManorAudio } from './ManorAudio';
import type { ManorZoneId } from './Types';

interface Cue {
    name: string;
    time: number;
    scale: number;
    idle: boolean;
}

interface Voice {
    source: AudioSource;
    pending?: Cue;
    last?: Cue;
}

// One controllable voice per layer. An input never steals a combo or the victory chime.
type Layer = 'action' | 'reward' | 'detail';
function layerOf(name: string): Layer {
    if (name.startsWith('room_') || name.startsWith('cat_')) return 'detail';
    if (name.startsWith('sfx_match_') || name === 'sfx_win' || name === 'sfx_harvest') return 'reward';
    if (name === 'sfx_paper' || name === 'sfx_meow' || name === 'sfx_purr' || name === 'sfx_hammer') return 'detail';
    return 'action';
}

const mix: Record<string, number> = {
    sfx_btn: 0.67, sfx_place: 0.82, sfx_paper: 0.50, sfx_hammer: 0.68,
    sfx_harvest: 0.72, sfx_win: 0.78, sfx_tape: 0.82,
};
const gaps: Record<string, number> = {
    sfx_btn: 85, sfx_paper: 240, sfx_hammer: 155, sfx_win: 720, sfx_harvest: 320,
    sfx_meow: 460, sfx_purr: 580, sfx_tape: 260, sfx_bubble: 260, sfx_dryer: 380, sfx_water: 380,
};

export class AudioManager {
    private static _instance: AudioManager | null = null;
    private _bgmSource: AudioSource | null = null;
    private voices = new Map<Layer, Voice>();
    private _clips = new Map<string, AudioClip>();
    private loading = new Set<string>();
    private _activeBgmName: 'bgm_cozy' | 'bgm_rush' = 'bgm_cozy';
    public manor: ManorAudio;
    private hidden = false;
    private waitingForGesture = false;
    private context = 0;
    private musicRequested = false;

    public static get instance(): AudioManager {
        if (!this._instance) this._instance = new AudioManager();
        return this._instance;
    }

    public init(host: Node): void {
        const makeSource = (name: string) => {
            const node = new Node(name);
            host.addChild(node);
            const source = node.addComponent(AudioSource);
            source.playOnAwake = false;
            return source;
        };
        this.hidden = false;
        this.waitingForGesture = sys.isBrowser;
        this._activeBgmName = 'bgm_cozy';
        this._bgmSource = makeSource('AudioBGM');
        this._bgmSource.loop = true;
        this._bgmSource.volume = 0.28;
        for (const layer of ['action', 'reward', 'detail'] as const) {
            this.voices.set(layer, { source: makeSource('AudioSFX-' + layer) });
        }
        this.manor = new ManorAudio(makeSource('AudioManor'), (name, request) => {
            if (request) this.loadClip(name);
            return this._clips.get(name);
        }, (name, volume, idle) => this.requestSfx(name, volume, idle));
        this.preloadHomeAudio();
    }

    public dispose(): void {
        this.context++;
        this.hidden = true;
        this.musicRequested = false;
        this.voices.clear();
        this._bgmSource = null; // The host owns and destroys the audio nodes.
    }

    private preloadHomeAudio(): void {
        this.refreshBgm();
        if (SaveManager.instance.data.sfxEnabled) this.loadClip('sfx_btn');
    }

    // A preload and any number of taps share one request. Only the latest
    // pending cue on that layer can still be relevant when the file arrives.
    private loadClip(name: string): void {
        if (this._clips.has(name) || this.loading.has(name)) return;
        this.loading.add(name);
        resources.load(`audio/${name}`, AudioClip, (err, clip) => {
            this.loading.delete(name);
            const voice = this.voices.get(layerOf(name));
            const cue = voice?.pending;
            if (voice && cue?.name === name) voice.pending = undefined;
            if (err || !clip) return;
            this._clips.set(name, clip);
            if (name === this._activeBgmName || (name === 'bgm_cozy' && !this._clips.has(this._activeBgmName))) {
                this.refreshBgm();
            } else if (voice && cue?.name === name) {
                this.playCue(voice, cue, clip);
            }
        });
    }

    public setBgmTrack(track: 'cozy' | 'rush'): void {
        this._activeBgmName = track === 'rush' ? 'bgm_rush' : 'bgm_cozy';
        this.refreshBgm();
    }

    public refreshBgm(): void {
        const source = this._bgmSource;
        if (!source || this.hidden) return;
        const save = SaveManager.instance.data;
        if (!save.sfxEnabled) this.clearEffects('all');
        if (save.asmrPureMode) this.manor?.silence();
        if (!save.bgmEnabled || save.asmrPureMode) {
            if (source.clip) source.stop();
            this.musicRequested = false;
            return;
        }
        this.loadClip(this._activeBgmName);
        const clip = this._clips.get(this._activeBgmName) || this._clips.get('bgm_cozy');
        if (!clip) return;
        if (source.clip !== clip) {
            if (source.clip) source.stop();
            source.clip = clip;
            source.play();
            this.musicRequested = true;
            return;
        }
        // AudioSource.playing is still false while Cocos is preparing the player.
        if (!this.musicRequested && !source.playing) source.play();
        this.musicRequested = true;
    }

    public setHidden(hidden: boolean): void {
        if (this.hidden === hidden) return;
        this.hidden = hidden;
        if (hidden) {
            this.clearEffects('all');
            if (this._bgmSource?.clip) this._bgmSource.pause();
            this.musicRequested = false;
        } else {
            this.refreshBgm();
        }
    }

    public onFirstTouch(): void {
        this.waitingForGesture = false;
        this.refreshBgm();
    }

    public updateManor(dt: number, zone: ManorZoneId | null, quiet: boolean): void {
        // Web Audio can hold play() until a gesture. Don't queue a pose or
        // a room accent that would then fire on the player's first tap.
        if (this.hidden || (this.waitingForGesture && !this._bgmSource?.playing)) return;
        this.waitingForGesture = false;
        const save = SaveManager.instance.data;
        if (!save.sfxEnabled) {
            this.manor.silence();
            return;
        }
        this.manor.update(dt, zone, quiet, save.asmrPureMode);
        const detail = this.voices.get('detail')!;
        if (this.manor.quiet && detail.pending?.idle) detail.pending = undefined;
    }

    // Timed home reactions can outlive the room that scheduled them.
    public delayedEffect(name: string): () => void {
        const context = this.context;
        return () => {
            if (context === this.context) this.playSfx(name);
        };
    }

    public clearEffects(scope: 'view' | 'popup' | 'all'): void {
        this.context++;
        if (scope === 'all') this.manor?.silence();
        for (const voice of this.voices.values()) {
            // Let the button that opened the next page finish. A result panel
            // belongs to the reward that opened it, including a cold-load win.
            const name = (voice.pending ?? voice.last)?.name;
            if (scope === 'popup' && (name === 'sfx_win' || name === 'sfx_harvest' || name === 'sfx_hammer')) continue;
            voice.pending = undefined;
            if (scope !== 'all' && voice.last?.name === 'sfx_btn') continue;
            voice.last = undefined;
            if (voice.source.clip) {
                voice.source.stop();
                voice.source.clip = null;
            }
        }
    }

    public playSfx(name: string, volumeScale = 1.0): void {
        this.requestSfx(name, volumeScale, false);
    }

    private requestSfx(name: string, scale: number, idle: boolean): boolean {
        const voice = this.voices.get(layerOf(name));
        if (!voice || this.hidden || !SaveManager.instance.data.sfxEnabled) return false;
        const cue = { name, time: Date.now(), scale, idle };
        if (idle) {
            for (const v of this.voices.values()) {
                if ((v.pending && cue.time - v.pending.time < 450) || (v.last && cue.time - v.last.time < 1700)) return false;
            }
        }
        if (this.blocked(voice, cue)) return false;
        if (voice.pending) {
            const age = cue.time - voice.pending.time;
            if (voice.pending.name === 'sfx_win' && age < 450) return false;
            if (name === 'sfx_paper' && age < 180) return false;
            if (!idle && !voice.pending.idle && age < 180 && this.catVoice(voice.pending.name) && this.catVoice(name)) return false;
        }
        const clip = this._clips.get(name);
        voice.pending = clip ? undefined : cue;
        if (clip) this.playCue(voice, cue, clip);
        else this.loadClip(name);
        return true;
    }

    private catVoice(name: string): boolean {
        return name === 'sfx_meow' || name === 'sfx_purr' ||
            (name.startsWith('cat_') && name !== 'cat_knead' && name !== 'cat_paws' && name !== 'cat_cloth');
    }

    private blocked(voice: Voice, cue: Cue): boolean {
        const last = voice.last;
        if (!last || (last.idle && !cue.idle)) return false;
        const age = cue.time - last.time;
        if (age < 0) return false;
        if (this.catVoice(last.name) && this.catVoice(cue.name)) return age < (gaps[last.name] ?? 460);
        if (last.name === cue.name) return age < (gaps[cue.name] ?? (cue.name.startsWith('room_') ? 320 : 65));
        if (last.name === 'sfx_win') return age < 580;
        if (cue.name === 'sfx_paper') return age < 460;
        return false;
    }

    private playCue(voice: Voice, cue: Cue, clip: AudioClip): void {
        const now = Date.now();
        const age = now - cue.time;
        if (this.hidden || !SaveManager.instance.data.sfxEnabled || age < 0
            || age > (cue.name === 'sfx_win' ? 450 : 180)) return;
        if (cue.idle && this.manor.quiet) return;
        const { source } = voice;
        const reward = this.voices.get('reward')?.last;
        const softer = this.catVoice(cue.name) && reward && now - reward.time < 350;
        const level = cue.scale * (mix[cue.name] ?? 1) * (softer ? 0.55 : 1);
        if (source.clip && source.clip !== clip) source.stop();
        source.clip = clip;
        source.volume = 0.85 * Math.max(0, Math.min(1, level));
        source.play();
        voice.last = { ...cue, time: now };
    }

    public playMatchCombo(combo: number): void {
        const idx = Math.max(1, Math.min(6, combo));
        this.playSfx(`sfx_match_${idx}`, 0.95);
    }
}
