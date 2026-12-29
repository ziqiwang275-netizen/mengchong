import { AudioClip, AudioSource, Node, sys } from 'cc';
import { LEVEL_LOAD_SECONDS, withBundle } from './ResourceLoader';
import { bundleIndex } from './BundleIndex';
import { SaveManager } from './SaveManager';
import { ManorAudio } from './ManorAudio';
import type { LevelMode, ManorZoneId } from './Types';

const tracks = {
    cozy: 'bgm_cozy', rush: 'bgm_rush', tidy: 'scene_tidy',
    nap: 'scene_nap', stars: 'scene_stars', welcome: 'scene_home',
} as const;
type Track = keyof typeof tracks;
// Linear gains for the six masters: about -28 to -30 LUFS in normal play.
// Keep the softer nap track near -33 LUFS so touch textures stay in front.
const musicGain: Record<typeof tracks[Track], number> = {
    bgm_cozy: 0.83, scene_stars: 0.80, scene_home: 0.65,
    scene_tidy: 0.72, bgm_rush: 0.65, scene_nap: 0.62,
};
const topPhrase = [6, 5, 6, 4, 6, 5];
const nightRooms = new Set<ManorZoneId>(['terrace', 'library', 'music_room', 'observatory']);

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
const CONTACT_HOLD_MS = 55;
const CONTACT_FADE_MS = 105;
function contactGain(age: number): number {
    const remaining = Math.min(1, (CONTACT_HOLD_MS + CONTACT_FADE_MS - age) / CONTACT_FADE_MS);
    return remaining * remaining;
}

function layerOf(name: string): Layer {
    if (name.startsWith('asmr_loop_')) return 'detail';
    // The first party plays its win immediately. Keep the final knot on action.
    if (name === 'asmr_drop' || name === 'asmr_bloom' || name === 'asmr_berry') return 'reward';
    if (name === 'asmr_peel' || name === 'asmr_clear' || name === 'asmr_lock') return 'reward';
    // A fresh grab must not cut off a landing. Tape can start as the flaps close.
    if (name.startsWith('box_drop_') || name === 'box_fold' || name === 'box_clasp') return 'detail';
    if (name === 'tray_serve' || name === 'tray_streak' || name === 'tray_fever' || name === 'tray_gold') return 'detail';
    if (name === 'shelf_pack' || name === 'shelf_peel' || name === 'shelf_latch') return 'detail';
    if (name.startsWith('room_') || name.startsWith('cat_')) return 'detail';
    if (name.startsWith('sfx_match_') || name === 'sfx_win' || name === 'sfx_harvest') return 'reward';
    if (name === 'sfx_paper' || name === 'sfx_meow' || name === 'sfx_purr' || name === 'sfx_hammer') return 'detail';
    return 'action';
}

const mix: Record<string, number> = {
    asmr_loop_ripple: 0.50, asmr_drop: 0.53,
    asmr_loop_spade: 0.55, asmr_loop_soil: 0.45, asmr_loop_sprinkle: 0.48,
    asmr_loop_sun: 0.39, asmr_bloom: 0.56,
    asmr_loop_pipe: 0.53, asmr_loop_smooth: 0.48, asmr_berry: 0.62,
    asmr_loop_bake: 0.45, asmr_loop_satin: 0.45, asmr_knot: 0.53,
    asmr_loop_comb: 0.45, asmr_loop_suds: 0.47, asmr_loop_rinse: 0.46, asmr_loop_air: 0.34,
    asmr_loop_wipe: 0.45, asmr_loop_slice: 0.46, asmr_loop_wax: 0.56, asmr_loop_buff: 0.48,
    asmr_peel: 0.63, asmr_clear: 0.55, asmr_knock: 0.58, asmr_lock: 0.66,
    box_drop_soft: 0.64, box_drop_paper: 0.54, box_drop_wood: 0.58,
    box_drop_ceramic: 0.70, box_drop_glass: 0.76, box_drop_tin: 0.68,
    box_turn: 0.65, box_return: 0.48, box_fold: 0.69, box_tape: 0.73, box_clasp: 0.74,
    tray_cup: 0.68, tray_bottle: 0.76, tray_plate: 0.64, tray_paper: 0.65, tray_tin: 0.62,
    tray_serve: 0.60, tray_streak: 0.48, tray_fever: 0.53, tray_gold: 0.56,
    shelf_glass: 0.57, shelf_ceramic: 0.62, shelf_wood: 0.61, shelf_paper: 0.60,
    shelf_soft: 0.50, shelf_tin: 0.72, shelf_pack: 0.49, shelf_peel: 0.73, shelf_latch: 0.62,
    sfx_btn: 0.76, sfx_place: 0.82, sfx_paper: 0.50, sfx_hammer: 0.68,
    sfx_harvest: 0.69, sfx_win: 0.70, sfx_tape: 0.74, sfx_pickup: 0.77, sfx_meow: 0.62,
    cat_chirp: 0.85, cat_sleepy: 0.86, room_crystal: 0.85,
};
const gaps: Record<string, number> = {
    asmr_drop: 145, asmr_bloom: 160, asmr_berry: 130, asmr_knot: 200,
    asmr_knock: 175, asmr_lock: 125, asmr_clear: 145, asmr_peel: 125,
    box_turn: 85, box_return: 125,
    shelf_pack: 135, shelf_peel: 145, shelf_latch: 180,
    sfx_btn: 85, sfx_paper: 240, sfx_hammer: 155, sfx_win: 720, sfx_harvest: 320,
    sfx_meow: 460, sfx_purr: 580, sfx_tape: 260, sfx_bubble: 260, sfx_dryer: 380, sfx_water: 380,
};

export class AudioManager {
    private static _instance: AudioManager | null = null;
    private _bgmSource: AudioSource | null = null;
    private voices = new Map<Layer, Voice>();
    private _clips = new Map<string, AudioClip>();
    private strokeRetry = new Map<string, number>();
    private loading = new Map<string, { remaining: number; expire: () => void }>();
    private _activeBgmName: typeof tracks[Track] = tracks.cozy;
    private roomTrack: 'cozy' | 'stars' = 'cozy';
    private roomChangeTime = 0;
    public manor: ManorAudio;
    private hidden = false;
    private waitingForGesture = false;
    private homeMusicDelay = 0;
    private context = 0;
    private musicRequested = false;
    private musicRetryIn = 0;
    private switching = false;
    private musicLevel = musicGain.bgm_cozy;
    private duck = 1;
    private duckTime = 0;
    private phraseStep = 0;
    private lastTop = 0;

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
        this._activeBgmName = tracks.cozy;
        this.roomTrack = 'cozy';
        this.roomChangeTime = 0;
        this._bgmSource = makeSource('AudioBGM');
        this._bgmSource.node?.on(AudioSource.EventType.ENDED, this.finishWelcome, this);
        this._bgmSource.loop = true;
        this._bgmSource.volume = 0.002;
        this.switching = false;
        this.duck = 1;
        this.duckTime = this.phraseStep = 0;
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
        this.stopStroke();
        this._bgmSource?.node?.off(AudioSource.EventType.ENDED, this.finishWelcome, this);
        this.context++;
        this.hidden = true;
        this.musicRequested = false;
        this.voices.clear();
        this.loading.clear();
        this._clips.clear();
        this.strokeRetry.clear();
        if (AudioManager._instance === this) AudioManager._instance = null;
        this._bgmSource = null; // The host owns and destroys the audio nodes.
    }

    private preloadHomeAudio(): void {
        this.refreshBgm();
        const save = SaveManager.instance.data;
        if (save.sfxEnabled || (this.waitingForGesture && save.bgmEnabled && !save.asmrPureMode))
            this.loadClip('sfx_btn');
    }

    public prepareLevel(mode: LevelMode): void {
        if (!SaveManager.instance.data.sfxEnabled || this.hidden) return;
        if (mode === 'shelf' || mode === 'order_rush') {
            this.loadClip('sfx_pickup');
            this.loadClip('sfx_match_1');
            this.loadClip(mode === 'shelf' ? 'shelf_pack' : 'tray_serve');
        } else if (mode === 'packing') {
            this.loadClip('sfx_pickup');
            this.loadClip('box_turn');
        }
        // Warm short cues on scene entry. A cold remote fetch often outlasts
        // the 180 ms cue deadline, so a late tap must never replay out of sync.
        const group = mode === 'packing' ? 'boxSounds' : mode === 'order_rush' ? 'traySounds' : null;
        if (group) {
            for (const path of Object.keys(bundleIndex)) {
                if (bundleIndex[path] === group) this.loadClip(path.slice('audio/'.length));
            }
        } else if (mode.startsWith('asmr_') && bundleIndex['audio/asmr_clear'] !== 'asmrSounds') {
            withBundle('audio/asmr_clear', () => {});
        }
    }

    public prepareTouchSounds(textures: string[], accents: string[]): void {
        if (this.hidden || !SaveManager.instance.data.sfxEnabled || bundleIndex['audio/asmr_clear'] !== 'asmrSounds') return;
        for (const texture of textures) this.loadClip('asmr_loop_' + texture);
        for (const name of accents) this.loadClip('asmr_' + name);
    }

    // A preload and any number of taps share one request. Only the latest
    // pending cue on that layer can still be relevant when the file arrives.
    private loadClip(name: string, allowRetry = true): void {
        if (this._clips.has(name) || this.loading.has(name)) return;
        const done = (err: Error | null, clip?: AudioClip) => {
            if (this.loading.get(name) !== request) return;
            this.loading.delete(name);
            const voice = this.voices.get(layerOf(name));
            const cue = voice?.pending;
            if (voice && cue?.name === name) voice.pending = undefined;
            if (err || !clip) {
                if (name !== this._activeBgmName) {
                    // Continuous scrubbing can produce many samples per frame while offline.
                    if (name.startsWith('asmr_loop_')) this.strokeRetry.set(name, 1.25);
                    return;
                }
                if (name === tracks.welcome) this.setBgmTrack(this.roomTrack);
                else if (allowRetry && !this.hidden && SaveManager.instance.data.bgmEnabled
                    && !SaveManager.instance.data.asmrPureMode) this.musicRetryIn = 1.25;
                return;
            }
            this.strokeRetry.delete(name);
            this._clips.set(name, clip);
            if (name === this._activeBgmName || (name === 'bgm_cozy' && !this._clips.has(this._activeBgmName))) {
                this.refreshBgm();
            } else if (voice && cue?.name === name) {
                this.playCue(voice, cue, clip);
            }
        };
        // Bundle discovery has its own timeout. Time the file separately, using
        // foreground time so a suspended game doesn't expire all clips on resume.
        const request = { remaining: Infinity, expire: () => done(new Error('Audio file timed out')) };
        this.loading.set(name, request);
        const path = `audio/${name}`;
        withBundle(path, bundle => {
            if (this.loading.get(name) !== request) return;
            if (!bundle) return done(new Error('Audio bundle unavailable'));
            request.remaining = LEVEL_LOAD_SECONDS;
            bundle.load(path, AudioClip, done);
        });
    }

    public setBgmTrack(track: Track): void {
        if (track === 'cozy' || track === 'stars') this.roomTrack = track;
        this.roomChangeTime = 0;
        this._activeBgmName = tracks[track];
        this.refreshBgm();
    }

    private finishWelcome(): void {
        if (this._activeBgmName === tracks.welcome && this._bgmSource?.clip === this._clips.get(tracks.welcome)) {
            this.setBgmTrack(this.roomTrack);
        }
    }

    public refreshBgm(): void {
        this.homeMusicDelay = 0;
        this.musicRetryIn = 0;
        const source = this._bgmSource;
        if (!source || this.hidden) return;
        this.switching = false;
        const save = SaveManager.instance.data;
        if (!save.sfxEnabled) this.clearEffects('all');
        if (save.asmrPureMode) this.manor?.silence();
        if (!save.bgmEnabled || save.asmrPureMode) {
            if (this._activeBgmName === tracks.welcome) this._activeBgmName = tracks[this.roomTrack];
            if (source.clip) source.stop();
            source.volume = 0.002;
            this.duck = 1;
            this.duckTime = 0;
            this.musicRequested = false;
            return;
        }
        // Web audio starts on the first gesture. Keep the opening track off
        // the critical path and choose the current track when input arrives.
        if (this.waitingForGesture) return;
        this.loadClip(this._activeBgmName);
        // Keep the current music while the next scene loads, without a detour via the shop.
        const clip = this._clips.get(this._activeBgmName) || (this.musicRequested && source.playing ? source.clip : this._clips.get(tracks.cozy));
        if (!clip) return;
        if (source.clip !== clip) {
            // Fade only once the replacement has loaded. A newer request can
            // cancel the fade without ever starting the intermediate track.
            if (this.musicRequested && source.playing && source.volume > 0.003) {
                this.switching = true;
                return;
            }
            if (source.clip) source.stop();
            this.musicLevel = musicGain[clip === this._clips.get(tracks.cozy) ? tracks.cozy : this._activeBgmName];
            source.volume = 0.002;
            source.loop = clip !== this._clips.get(tracks.welcome);
            source.clip = clip;
            source.play();
            this.musicRequested = true;
            return;
        }
        // AudioSource.playing is still false while Cocos is preparing the player.
        if (!this.musicRequested && !source.playing) source.play();
        this.musicRequested = true;
    }

    public updateMix(dt: number): void {
        const source = this._bgmSource;
        if (!source || this.hidden) return;
        if (this.homeMusicDelay > 0) {
            this.homeMusicDelay = Math.max(0, this.homeMusicDelay - dt);
            if (!this.homeMusicDelay) this.refreshBgm();
        }
        // A failed subpackage may return after the first touch. Retry the active
        // track once, even when no player has started. A new request supersedes it.
        if (this.musicRetryIn > 0) {
            this.musicRetryIn = Math.max(0, this.musicRetryIn - dt);
            if (!this.musicRetryIn) this.loadClip(this._activeBgmName, false);
        }
        if (this.strokeRetry.size) this.strokeRetry.forEach((remaining, name) => {
            if (remaining <= dt) this.strokeRetry.delete(name);
            else this.strokeRetry.set(name, remaining - dt);
        });
        for (const request of this.loading.values()) {
            if ((request.remaining -= dt) <= 0) request.expire();
        }
        if (!this.musicRequested || (this.waitingForGesture && !source.playing)) return;
        const step = Math.min(dt, 0.08);
        const volume = source.volume;
        // Scale ramps with the current track so a louder mix doesn't delay switches.
        const ramp = step * this.musicLevel;
        if (this.switching) {
            source.volume = Math.max(0, volume - ramp / 0.15);
            if (source.volume <= 0.003) this.refreshBgm();
            return;
        }
        if (this.duckTime > 0) {
            this.duckTime -= step;
            if (this.duckTime <= 0) this.duck = 1;
        }
        const target = this.musicLevel * this.duck;
        if (Math.abs(volume - target) < 0.0001) return;
        // Fast, shallow attack. Recover more slowly so successive matches
        // share one dip instead of pumping the soundtrack on every tap.
        const speed = volume > target ? 3.6 : volume < this.musicLevel * 0.68 ? 3 : 0.8;
        source.volume = volume + Math.sign(target - volume) * Math.min(Math.abs(target - volume), ramp * speed);
    }

    public setHidden(hidden: boolean): void {
        if (this.hidden === hidden) return;
        this.hidden = hidden;
        if (hidden) {
            this.clearEffects('all');
            if (this._bgmSource?.clip) {
                this._bgmSource.pause();
                this._bgmSource.volume = 0.002;
            }
            this.musicRequested = false;
        } else {
            this.refreshBgm();
        }
    }

    // The native pointerdown precedes touchend even when Creator dispatches
    // its own touch events together next frame. Prime WebKit at zero volume.
    public unlockWebAudio(): void {
        const button = this._clips.get('sfx_btn');
        if (this.waitingForGesture && button) this._bgmSource?.playOneShot(button, 0);
    }

    public onFirstTouch(): void {
        // StartShop selects its track on touch end. Give a normal tap time
        // to do that before fetching the home track on touch start.
        const deferHome = this.waitingForGesture && this._activeBgmName === tracks.cozy;
        this.waitingForGesture = false;
        if (deferHome) this.homeMusicDelay = 0.25;
        else this.refreshBgm();
    }

    public updateManor(dt: number, zone: ManorZoneId | null, quiet: boolean): void {
        // Web Audio can hold play() until a gesture. Don't queue a pose or
        // a room accent that would then fire on the player's first tap.
        if (this.hidden || (this.waitingForGesture && !this._bgmSource?.playing)) return;
        this.waitingForGesture = false;
        // Ignore transient regions while panning. Music still follows the room with SFX off.
        const target = zone && nightRooms.has(zone) ? 'stars' : 'cozy';
        this.roomChangeTime = target === this.roomTrack ? 0 : this.roomChangeTime + Math.min(dt, 0.1);
        if (this.roomChangeTime >= 0.45) {
            this.roomTrack = target;
            if (this._activeBgmName !== tracks.welcome) this.setBgmTrack(target);
        }
        const save = SaveManager.instance.data;
        if (!save.sfxEnabled) {
            this.manor.silence();
            return;
        }
        this.manor.update(dt, zone, quiet, save.asmrPureMode);
        const detail = this.voices.get('detail')!;
        if (this.manor.quiet && detail.pending?.idle) detail.pending = undefined;
    }

    // Timed reactions and win chimes can outlive the view that scheduled them.
    public delayedEffect(name: string): () => void {
        const context = this.context;
        return () => {
            if (context === this.context) this.playSfx(name);
        };
    }

    public clearEffects(scope: 'view' | 'popup' | 'all'): void {
        this.stopStroke();
        this.context++;
        if (scope !== 'popup') {
            this.duck = 1;
            this.duckTime = this.phraseStep = 0;
        }
        if (scope === 'all') this.manor?.silence();
        for (const voice of this.voices.values()) {
            // Let the button that opened the next page finish. A result panel
            // belongs to the reward that opened it, including a cold-load win.
            const name = (voice.pending ?? voice.last)?.name;
            if (scope === 'popup' && (name === 'sfx_win' || name === 'sfx_harvest'
                || name === 'sfx_hammer' || name === 'asmr_knot')) continue;
            voice.pending = undefined;
            if (scope !== 'all' && voice.last?.name === 'sfx_btn') continue;
            voice.last = undefined;
            if (voice.source.clip) {
                voice.source.stop();
                voice.source.clip = null;
            }
        }
    }

    // Only a successful sample of the scrub path renews contact. A held
    // finger, a miss and a pause between move events all decay on their own.
    public playStroke(texture: string): void {
        const voice = this.voices.get('detail');
        if (!voice || this.hidden || !SaveManager.instance.data.sfxEnabled) return;
        const name = 'asmr_loop_' + texture;
        if (this.strokeRetry.has(name)) return;
        const cue = voice.pending ?? voice.last;
        if (cue?.name === name) {
            cue.time = Date.now();
            return;
        }
        this.stopStroke();
        this.playSfx(name);
    }

    public updateStroke(release = false): void {
        const voice = this.voices.get('detail');
        const cue = voice?.pending ?? voice?.last;
        if (!voice || !cue?.name.startsWith('asmr_loop_')) return;
        const now = Date.now();
        if (release) cue.time = Math.min(cue.time, now - CONTACT_HOLD_MS);
        const age = now - cue.time;
        if (age < 0 || age >= CONTACT_HOLD_MS + CONTACT_FADE_MS || !SaveManager.instance.data.sfxEnabled) {
            this.stopStroke();
        } else if (!voice.pending) {
            voice.source.volume = 0.85 * (mix[cue.name] ?? 1) * contactGain(age);
        }
    }

    public stopStroke(): void {
        const voice = this.voices.get('detail');
        if (!voice) return;
        if (voice.pending?.name.startsWith('asmr_loop_')) voice.pending = undefined;
        if (!voice.last?.name.startsWith('asmr_loop_')) return;
        voice.source.stop();
        voice.source.loop = false;
        voice.last = undefined;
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
        const loop = cue.name.startsWith('asmr_loop_');
        if (loop && age >= CONTACT_HOLD_MS + CONTACT_FADE_MS) return;
        const { source } = voice;
        const reward = this.voices.get('reward')?.last;
        const softer = this.catVoice(cue.name) && reward && now - reward.time < 350;
        const rapid = !loop && voice.last?.name === cue.name && now - voice.last.time < 240;
        const level = cue.scale * (mix[cue.name] ?? 1) * (softer ? 0.55 : rapid ? 0.82 : 1);
        if (source.clip && source.clip !== clip) source.stop();
        source.clip = clip;
        source.loop = loop;
        source.volume = 0.85 * Math.max(0, Math.min(1, level)) * (loop ? contactGain(age) : 1);
        source.play();
        voice.last = loop ? cue : { ...cue, time: now };
        if (!this.musicRequested || !source.volume) return;
        if (cue.name === 'sfx_win') {
            this.duck = 0.78;
            this.duckTime = 0.65;
        } else if (cue.name.startsWith('sfx_match_') || cue.name === 'box_clasp' || cue.name === 'sfx_harvest') {
            this.duck = Math.min(this.duck, 0.90);
            this.duckTime = Math.max(this.duckTime, 0.23);
        }
    }

    public playMatchCombo(combo: number, volumeScale = 0.95): void {
        const now = Date.now();
        if (combo < 6 || now - this.lastTop > 3000) this.phraseStep = 0;
        const idx = combo >= 6 ? topPhrase[this.phraseStep] : Math.max(1, combo);
        if (this.requestSfx(`sfx_match_${idx}`, volumeScale, false) && combo >= 6) {
            this.phraseStep = (this.phraseStep + 1) % topPhrase.length;
            this.lastTop = now;
        }
    }
}
