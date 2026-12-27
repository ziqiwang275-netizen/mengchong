import type { AudioClip, AudioSource } from 'cc';
import type { ManorZoneId } from './Types';

// A single bed under the existing music. Short accents give rooms that
// share a texture their own identity without a second continuous loop.
const ROOMS: Record<ManorZoneId, [string, string, string]> = {
    shop:        ['amb_room',  'room_bell',    'sfx_paper'],
    bakery:      ['amb_room',  'room_cup',     'room_oven'],
    cafe:        ['amb_vinyl', 'room_coffee',  'room_cup'],
    terrace:     ['amb_air',   'room_ripple',  'room_swing'],
    onsen:       ['amb_water', 'room_tub',     'room_ripple'],
    playground:  ['amb_air',   'room_chimes',  'room_horse'],
    flower_shop: ['amb_water', 'room_leaves',  'room_ripple'],
    library:     ['amb_fire',  'room_page',    'room_fire'],
    music_room:  ['amb_room',  'room_keys',    'room_musicbox'],
    art_studio:  ['amb_room',  'room_brush',   'room_ripple'],
    cinema:      ['amb_reel',  'room_pop',     'room_reel'],
    observatory: ['amb_air',   'room_crystal', 'room_brass'],
};

const CONTACT: Record<string, string> = {
    furn_counter: 'room_bell', furn_plant: 'room_leaves', furn_cat_tree: 'cat_paws',
    furn_rug: 'cat_knead', furn_shelf: 'sfx_paper', furn_lamp: 'room_chimes',
    furn_oven: 'room_oven', furn_tea_table: 'room_cup', furn_bakery_case: 'room_cup',
    furn_coffee_bar: 'room_coffee', furn_vinyl: 'room_needle', furn_sofa: 'cat_cloth',
    furn_swing: 'room_swing', furn_fountain: 'room_ripple', furn_tent: 'cat_cloth',
    furn_onsen_pool: 'room_ripple', furn_wooden_tub: 'room_tub', furn_tatami: 'cat_knead',
    furn_ferris_tower: 'room_chimes', furn_carousel_bed: 'room_horse', furn_splash_pool: 'room_ripple',
    furn_rose_arch: 'room_leaves', furn_flower_cart: 'room_leaves', furn_birdbath: 'room_ripple',
    furn_reading_desk: 'room_page', furn_arch_bookcase: 'room_page', furn_fireplace: 'room_fire',
    furn_grand_piano: 'room_keys', furn_phonograph: 'room_musicbox', furn_velvet_chair: 'cat_cloth',
    furn_art_easel: 'room_brush', furn_paint_cart: 'room_ripple', furn_gallery_rack: 'room_brush',
    furn_cinema_screen: 'room_reel', furn_film_lamp: 'room_reel', furn_popcorn_cart: 'room_pop', furn_cinema_sofa: 'cat_cloth', furn_star_rug: 'cat_knead',
    furn_telescope: 'room_brass', furn_orrery_lamp: 'room_crystal', furn_crystal_pool: 'room_crystal',
    furn_cloud_bed: 'cat_cloth',
};

export class ManorAudio {
    private zone: ManorZoneId | null = null;
    private elapsed = 0;
    private accentAt = 0;
    private accentIndex = 0;
    private catWait = 0;
    private catIndex = 0;
    private replies = 0;
    private bed = '';
    private gain = 0;
    private retryAt = 0;
    public quiet = true;

    constructor(private source: AudioSource,
        private clip: (name: string, request: boolean) => AudioClip | undefined,
        private play: (name: string, volume: number, idle: boolean) => boolean) {
        source.loop = true;
        source.volume = 0;
    }

    public silence(): void {
        this.quiet = true;
        if (this.source.clip) {
            this.source.stop();
            this.source.clip = null;
        }
        this.gain = this.source.volume = 0;
        this.bed = '';
        this.retryAt = 0;
    }

    public leave(): void {
        this.zone = null;
        this.silence();
    }

    public update(dt: number, zone: ManorZoneId | null, quiet: boolean, pure: boolean): void {
        dt = Math.min(dt, 0.1);
        if (zone !== this.zone) {
            this.zone = zone;
            this.elapsed = this.retryAt = this.accentIndex = 0;
            this.accentAt = 1.65;
        }
        const before = this.elapsed;
        this.elapsed += dt;
        this.quiet = !zone || quiet || this.elapsed < 0.45;
        if (!this.quiet) this.catWait = Math.max(0, this.catWait - dt);

        // Fade through silence over one second. A fast pan can reverse the
        // fade, and a late load can only fill the currently requested bed.
        const room = zone && ROOMS[zone];
        if (room && !pure && before < 0.25 && this.elapsed >= 0.25) {
            this.clip(room[1], true);
            this.clip(room[2], true);
        }
        const target = room && !pure ? room[0] : '';
        if (pure && this.bed) this.silence();
        if (this.bed && this.bed !== target) {
            this.gain = Math.max(0, this.gain - dt / 0.45);
            if (!this.gain) this.silence();
        } else if (target && this.elapsed >= 0.25) {
            if (!this.bed) {
                const request = this.elapsed >= this.retryAt;
                if (request) this.retryAt = this.elapsed + 6;
                const clip = this.clip(target, request);
                if (clip) {
                    this.bed = target;
                    this.source.clip = clip;
                    this.source.play();
                }
            }
            if (this.bed) this.gain = Math.min(1, this.gain + dt / 0.55);
        }
        const volume = this.gain * (quiet ? 0.024 : 0.059);
        if (Math.abs(this.source.volume - volume) > 0.0001) this.source.volume = volume;
        if (!room || this.quiet || pure || this.elapsed < this.accentAt) return;
        const sound = room[this.accentIndex % 2 ? 2 : 1];
        if (this.play(sound, 0.18, true)) {
            this.accentAt = this.elapsed + [21, 27, 18][this.accentIndex++ % 3];
        } else {
            this.accentAt = this.elapsed + 2;
        }
    }

    // Schedule from real pose edges only. Never queue a missed/offscreen
    // action or draw from the random stream used by levels and rewards.
    public motion(name: string): void {
        if (this.quiet || this.catWait > 0) return;
        if (this.play(name, name.startsWith('cat_') ? 0.39 : 0.32, true)) {
            this.catWait = [10, 13, 9, 12][this.catIndex++ % 4];
        }
    }

    public pet(resting: boolean, wish: boolean): void {
        const sounds = resting ? ['cat_sleepy', 'cat_rumble'] : ['cat_mew', 'cat_purr', 'cat_chirp'];
        const name = wish ? 'cat_chirp' : sounds[this.replies % sounds.length];
        if (this.play(name, wish ? 0.58 : 0.76, false)) {
            this.replies++;
            this.catWait = Math.max(this.catWait, 8);
        }
    }

    public touch(id: string): void {
        const sound = CONTACT[id];
        this.play(sound || 'sfx_btn', sound ? 0.59 : 0.75, false);
        this.accentAt = Math.max(this.accentAt, this.elapsed + 6);
    }
}
