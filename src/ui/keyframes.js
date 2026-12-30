import { getKeyframes } from '../css.js';
import { getCurve, getStartValue, interpolate, runFrames, toAnimated } from './animation.js';

const NAMES = ['Name', 'Duration', 'TimingFunction', 'Delay', 'IterationCount', 'Direction', 'FillMode'];
const DIRECTIONS = ['normal', 'reverse', 'alternate', 'alternate-reverse'];
const FILL_MODES = ['none', 'forwards', 'backwards', 'both'];
const CURVE = /^(ease(-in)?(-out)?|linear|spring|cubic-bezier\(.*)$/;
const ANIMATED = ['translateX', 'translateY', 'scaleX', 'scaleY', 'rotate', 'opacity', 'backgroundColor', 'color', 'width', 'height'];

const toMilliseconds = (text = '0') => parseFloat(text) * (text.endsWith('ms') ? 1 : 1000);

/** Splits `slide 1s ease-in 200ms infinite alternate` into the properties it stands for. */
function parseShorthand(text) {
    const settings = {};
    for (const part of text.match(/[\w-]+\([^)]*\)|[^\s]+/g) ?? []) {
        if (/^[\d.]+m?s$/.test(part)) settings[settings.Duration ? 'Delay' : 'Duration'] = part;
        else if (CURVE.test(part)) settings.TimingFunction = part;
        else if ('infinite' === part || /^[\d.]+$/.test(part)) settings.IterationCount = part;
        else if (DIRECTIONS.includes(part)) settings.Direction = part;
        else if (FILL_MODES.includes(part) && 'none' !== part) settings.FillMode = part;
        else settings.Name = part;
    }
    return settings;
}

function getSettings(view) {
    const settings = parseShorthand(view.animation ?? '');
    for (const name of NAMES) settings[name] = view[`animation${name}`] ?? settings[name];
    return settings;
}

/** The value of a property at some progress: between the two keyframes around it. */
function getValue(points, progress, getProgress) {
    const next = points.findIndex(({ offset }) => offset > progress);
    if (-1 === next) return points.at(-1).value;
    const [from, to] = [points[next - 1], points[next]];
    return interpolate(from.value, to.value, getProgress((progress - from.offset) / (to.offset - from.offset)));
}

/** The keyframes of a property, starting from its current value and going back to it if they don't say more. */
function getPoints(view, name, frames) {
    const { parse = (text) => text } = view.constructor.properties[name];
    const read = (text) => toAnimated(view, name, parse(text));
    const points = frames.filter(({ values }) => name in values).map(({ offset, values }) => ({ offset, value: read(values[name]) }));
    const value = getStartValue(view, name);
    if (0 < points[0].offset) points.unshift({ offset: 0, value });
    if (1 > points.at(-1).offset) points.push({ offset: 1, value });
    return points;
}

/** Plays the CSS animation of a view, given by its styles. Returns a function stopping it. */
export function playKeyframes(view, rules) {
    const settings = getSettings(view);
    const frames = settings.Name && getKeyframes(settings.Name, rules);
    if (!frames) return null;
    const names = ANIMATED.filter((name) => frames.some(({ values }) => name in values));
    const duration = toMilliseconds(settings.Duration);
    const delay = toMilliseconds(settings.Delay);
    const iterations = 'infinite' === settings.IterationCount ? Infinity : Number(settings.IterationCount ?? 1);
    const { Direction: direction = 'normal', FillMode: fillMode = 'none' } = settings;
    const getProgress = getCurve(settings.TimingFunction ?? 'ease');
    const old = Object.fromEntries(names.map((name) => [name, view.values[name]]));
    let points = null;

    const show = (played) => {
        const iteration = Math.min(Math.ceil(iterations) - 1, Math.floor(played));
        const isOdd = 1 === iteration % 2;
        const isReversed = direction.startsWith('alternate') ? isOdd !== direction.endsWith('reverse') : 'reverse' === direction;
        const progress = Math.min(1, played - iteration);
        points ??= names.map((name) => getPoints(view, name, frames));
        names.forEach((name, i) => {
            view[name] = getValue(points[i], isReversed ? 1 - progress : progress, getProgress);
        });
    };
    const restore = () => {
        for (const name of names) view[name] = old[name];
    };
    if (['backwards', 'both'].includes(fillMode)) show(0);
    const stop = runFrames(view, (time) => {
        if (time < delay) return true;
        const played = duration ? (time - delay) / duration : iterations;
        show(Math.min(played, iterations));
        if (played < iterations) return true;
        if (!['forwards', 'both'].includes(fillMode)) restore();
        view.notify({ eventName: 'animationEnd' });
        return false;
    });
    return () => {
        stop();
        restore();
    };
}
