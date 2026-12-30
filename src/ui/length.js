import { Application } from '../application.js';

const UNITS = { '%': 0.01, px: 1 };
const KEYWORDS = ['auto', 'initial', 'inherit', 'unset', 'revert'];

let rootFontSize = 16;

const isAuto = (length) => KEYWORDS.includes(length);

/**
 * Reads `10`, `10px`, `2rem` or `50%`: a number is in DIPs, the others are { value, unit }, with a value of 0.5 for 50%.
 * What is not a text is returned as it is.
 */
function parseLength(length) {
    if ('string' !== typeof length) return length;
    const text = length.trim();
    const value = parseFloat(text);
    if (Number.isNaN(value) || /%./.test(text)) throw new Error(`Invalid length: ${length}`);
    if (text.endsWith('rem')) return value * rootFontSize;
    const unit = Object.keys(UNITS).find((name) => text.endsWith(name));
    return unit ? { value: value * UNITS[unit], unit } : value;
}

/**
 * Turns a length into pixels, without rounding it.
 * @param scale pixels for a DIP
 * @param auto returned if there is no length
 * @param available room for a percentage
 */
export function convertLength(length, scale, auto, available) {
    if (undefined === length || null === length || isAuto(length)) return auto;
    if ('number' === typeof length) return length * scale;
    const { value, unit } = length;
    if ('%' === unit) return value * available;
    return 'px' === unit ? value : value * scale;
}

/** Pixels for a DIP, on the screen of the window of the app. */
export function getScale() {
    const window = Application.desktop;
    if (!window) throw new Error('The size of a pixel is only known once the app runs');
    return window.FromDIP(1000) / 1000;
}

function toDevicePixels(length, auto = NaN, available = NaN) {
    return Math.round(convertLength(length, getScale(), auto, available));
}

function convertToString(length) {
    if (isAuto(length)) return 'auto';
    if ('number' === typeof length) return `${length}`;
    const { value, unit } = length;
    return `${parseFloat((value / (UNITS[unit] ?? 1)).toPrecision(12))}${unit}`;
}

function equals(a, b) {
    if (isAuto(a) || isAuto(b)) return isAuto(a) && isAuto(b);
    const [first, second] = [a, b].map((length) => ('number' === typeof length ? { value: length, unit: 'dip' } : length));
    return Boolean(first && second) && first.value === second.value && first.unit === second.unit;
}

const common = { equals, convertToString, toDevicePixels };

export const FixedLength = { ...common, parse: parseLength };

/** Also accepts percentages. */
export const PercentLength = { ...common, parse: (length) => (isAuto(length) ? 'auto' : parseLength(length)) };

export const Length = {
    ...PercentLength,
    getRootFontSize: () => rootFontSize,
    /** Changes the size of a `rem`, for the lengths read from now on. */
    setRootFontSize(size) {
        if (0 < size && Number.isFinite(size)) rootFontSize = size;
    },
};

/** The lengths of the four sides, from a value such as `10` or `10 5%`: top, right, bottom, left. */
export function parseSides(value) {
    const lengths = 'string' === typeof value ? value.trim().split(/[\s,]+/).map(PercentLength.parse) : [value];
    const [top, right = top, bottom = top, left = right] = lengths;
    return [top, right, bottom, left];
}
