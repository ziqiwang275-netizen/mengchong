import { AudioClip, AudioSource, Node, resources } from 'cc';
import { SaveManager } from './SaveManager';

export class AudioManager {
    private static _instance: AudioManager | null = null;
    private _bgmSource: AudioSource | null = null;
    private _sfxSource: AudioSource | null = null;
    private _clips: Map<string, AudioClip> = new Map();
    private loading = new Set<string>();
    private _activeBgmName: 'bgm_cozy' | 'bgm_rush' = 'bgm_cozy';

    public static get instance(): AudioManager {
        if (!this._instance) {
            this._instance = new AudioManager();
        }
        return this._instance;
    }

    public init(host: Node): void {
        const bgmNode = new Node('AudioBGM');
        host.addChild(bgmNode);
        this._bgmSource = bgmNode.addComponent(AudioSource);
        this._bgmSource.loop = true;
        this._bgmSource.volume = 0.28;

        const sfxNode = new Node('AudioSFX');
        host.addChild(sfxNode);
        this._sfxSource = sfxNode.addComponent(AudioSource);
        this._sfxSource.volume = 0.85;

        this.preloadHomeAudio();
    }

    private preloadHomeAudio(): void {
        const names = [
            'bgm_cozy',
            'sfx_pickup',
            'sfx_place',
            'sfx_btn',
            'sfx_match_1',
            'sfx_match_2',
            'sfx_match_3',
            'sfx_match_4',
            'sfx_match_5',
            'sfx_match_6',
            'sfx_tape',
            'sfx_water',
            'sfx_bubble',
            'sfx_dryer',
            'sfx_meow',
            'sfx_purr',
            'sfx_win',
            'sfx_hammer',
            'sfx_harvest',
        ];
        for (const name of names) this.loadClip(name);
    }

    private loadClip(name: string): void {
        if (this._clips.has(name) || this.loading.has(name)) return;
        this.loading.add(name);
        resources.load(`audio/${name}`, AudioClip, (err, clip) => {
            this.loading.delete(name);
            if (err || !clip) return;
            this._clips.set(name, clip);
            if (name === this._activeBgmName || (name === 'bgm_cozy' && !this._clips.has(this._activeBgmName))) {
                this.refreshBgm();
            }
        });
    }

    public setBgmTrack(track: 'cozy' | 'rush'): void {
        const nextName: 'bgm_cozy' | 'bgm_rush' = track === 'rush' ? 'bgm_rush' : 'bgm_cozy';
        if (this._activeBgmName === nextName && this._bgmSource?.playing
            && this._bgmSource.clip === this._clips.get(nextName)) return;
        this._activeBgmName = nextName;
        this.loadClip(nextName);
        this.refreshBgm();
    }

    public refreshBgm(): void {
        if (!this._bgmSource) return;
        const save = SaveManager.instance.data;
        const shouldPlay = save.bgmEnabled && !save.asmrPureMode;
        const clip = this._clips.get(this._activeBgmName) || this._clips.get('bgm_cozy');
        if (!clip) {
            if (!shouldPlay) this._bgmSource.stop();
            return;
        }
        if (shouldPlay) {
            if (this._bgmSource.clip !== clip) {
                this._bgmSource.stop();
                this._bgmSource.clip = clip;
                this._bgmSource.play();
            } else if (!this._bgmSource.playing) {
                this._bgmSource.play();
            }
        } else {
            this._bgmSource.stop();
        }
    }

    public playSfx(name: string, volumeScale = 1.0): void {
        if (!SaveManager.instance.data.sfxEnabled || !this._sfxSource) return;
        const clip = this._clips.get(name);
        if (clip) {
            this._sfxSource.playOneShot(clip, Math.min(1.0, volumeScale));
        } else {
            resources.load(`audio/${name}`, AudioClip, (err, loaded) => {
                if (!err && loaded && this._sfxSource) {
                    this._clips.set(name, loaded);
                    this._sfxSource.playOneShot(loaded, Math.min(1.0, volumeScale));
                }
            });
        }
    }

    public playMatchCombo(combo: number): void {
        const idx = Math.max(1, Math.min(6, combo));
        this.playSfx(`sfx_match_${idx}`, 0.95);
    }
}
