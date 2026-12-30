import { mixColors } from '../color.js';

const DEFAULT_DURATION = 300;
const LENGTHS = ['width', 'height', 'translateX', 'translateY'];
const FRAME_DURATION = 1000 / 60;

class CubicBezierAnimationCurve {
    constructor(x1, y1, x2, y2) {
        Object.assign(this, { x1, y1, x2, y2 });
    }
}

export const CoreTypes = {
    zeroLength: { value: 0, unit: 'px' },
    AnimationCurve: {
        ease: 'ease',
        easeIn: 'easeIn',
        easeOut: 'easeOut',
        easeInOut: 'easeInOut',
        linear: 'linear',
        spring: 'spring',
        cubicBezier: (...points) => new CubicBezierAnimationCurve(...points),
    },
};

/** Points of the curves, by their names in NativeScript and in CSS. */
const CURVES = {
    ease: [0.25, 0.1, 0.25, 1],
    easein: [0.42, 0, 1, 1],
    easeout: [0, 0, 0.58, 1],
    easeinout: [0.42, 0, 0.58, 1],
    linear: [0, 0, 1, 1],
    spring: [0.2, 1.4, 0.4, 1],
};

/** Returns the function giving the progress of the values from the progress of the time. */
export function getCurve(curve = 'easeInOut') {
    const { x1, y1, x2, y2 } = curve;
    const numbers = `${curve}`.match(/-?[\d.]+/g)?.map(Number);
    const points = undefined !== x1 ? [x1, y1, x2, y2] : 4 === numbers?.length ? numbers : null;
    const [ax, ay, bx, by] = points ?? CURVES[`${curve}`.replaceAll('-', '').toLowerCase()] ?? CURVES.easeinout;
    const at = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
    return (progress) => {
        let [low, high] = [0, 1];
        for (let i = 0; 20 > i; i++) {
            const middle = (low + high) / 2;
            if (at(middle, ax, bx) < progress) low = middle;
            else high = middle;
        }
        return at((low + high) / 2, ay, by);
    };
}

/** The properties of a view changed by the definition of an animation. */
function getTargets({ translate, scale, rotate, opacity, backgroundColor, width, height }) {
    const values = {
        translateX: translate?.x,
        translateY: translate?.y,
        scaleX: scale?.x,
        scaleY: scale?.y,
        rotate: rotate?.z ?? rotate,
        opacity,
        backgroundColor: backgroundColor && `${backgroundColor}`,
        width,
        height,
    };
    return Object.entries(values).filter(([, value]) => undefined !== value && null !== value);
}

/** The value to start from: the current one, as a number or a colour. */
export function getStartValue(view, name) {
    if ('backgroundColor' === name) return view.plainBackdrop;
    if ('color' === name) return view.color ?? 'black';
    if ('width' === name || 'height' === name) return view.getActualSize()[name];
    return toAnimated(view, name, view[name]);
}

/** A length is animated in DIPs. The current size is the target of an automatic one. */
export function toAnimated(view, name, value) {
    if (!LENGTHS.includes(name)) return value;
    return 'auto' === value ? view.getActualSize()[name] : view.toDips(value, name);
}

/** The value between two others: numbers, or colours. */
export function interpolate(from, to, progress) {
    if ('string' === typeof to && Number.isNaN(parseFloat(to))) return mixColors(from, to, progress);
    return parseFloat(from) + (parseFloat(to) - parseFloat(from)) * progress;
}

/**
 * Calls `update(time)` for each frame, with the time in milliseconds, until it returns false or the view is unloaded.
 * @returns a function stopping the calls
 */
export function runFrames(view, update, onUnloaded, onError) {
    const start = performance.now();
    const timer = setInterval(() => {
        if (!view.desktop?.IsAlive()) {
            clearInterval(timer);
            onUnloaded?.();
            return;
        }
        try {
            if (false === update(performance.now() - start)) clearInterval(timer);
        } catch (error) {
            clearInterval(timer);
            if (!onError) throw error;
            onError(error);
        }
    }, FRAME_DURATION);
    return () => clearInterval(timer);
}

function createCancelError() {
    return Object.assign(new Error('Animation cancelled.'), { name: 'AbortError' });
}

/** Animates views. Each definition has a `target`, and the values of `View.animate()`. */
export class Animation {
    #definitions;
    #playSequentially;
    #stops = new Set();
    #promise = null;
    /** Rejects the promise of the current play: null if there is none. */
    #reject = null;

    constructor(definitions, playSequentially = false) {
        this.#definitions = definitions;
        this.#playSequentially = playSequentially;
    }

    get isPlaying() {
        return Boolean(this.#reject);
    }

    /** Returns a promise which also has `cancel()`. */
    play() {
        if (this.isPlaying) return Promise.reject(new Error('Animation is already playing.'));
        const { promise: cancelled, reject } = Promise.withResolvers();
        this.#reject = reject;
        this.#promise = Promise.race([this.#playAll(reject), cancelled]).finally(() => {
            if (reject === this.#reject) this.#end();
        });
        return Object.assign(this.#promise, { cancel: () => this.cancel() });
    }

    /** The promise is rejected, but Node does not stop if nothing handles it. */
    cancel() {
        if (!this.isPlaying) return;
        this.#promise.catch(() => {});
        this.#reject(createCancelError());
        this.#end();
    }

    #end() {
        for (const stop of this.#stops) stop();
        this.#stops.clear();
        this.#reject = null;
    }

    /** @param token what `#reject` is during this play */
    async #playAll(token) {
        if (!this.#playSequentially) {
            await Promise.all(this.#definitions.map((definition) => this.#playOne(definition, token)));
            return;
        }
        for (const definition of this.#definitions) {
            await this.#playOne(definition, token);
            if (token !== this.#reject) return;
        }
    }

    async #playOne({ target, duration = DEFAULT_DURATION, delay = 0, iterations = 1, curve, ...definition }, token) {
        if (!target.isLoaded) await new Promise((resolve) => target.once('loaded', resolve));
        if (token !== this.#reject) return;
        const getProgress = getCurve(curve);
        let changes = null;
        await new Promise((resolve, reject) => {
            const stop = runFrames(
                target,
                (time) => {
                    if (time < delay) return true;
                    changes ??= getTargets(definition).map(([name, value]) => {
                        return { name, value, from: getStartValue(target, name), to: toAnimated(target, name, value) };
                    });
                    const played = duration ? (time - delay) / duration : iterations;
                    const isEnded = played >= iterations;
                    for (const { name, value, from, to } of changes) {
                        target[name] = isEnded ? value : interpolate(from, to, getProgress(played % 1));
                    }
                    if (isEnded) resolve();
                    return !isEnded;
                },
                resolve,
                reject,
            );
            this.#stops.add(stop);
        });
    }
}
