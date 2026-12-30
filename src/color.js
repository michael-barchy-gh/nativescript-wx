import { Application } from './application.js';

const HEX = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const RGB = /^rgba?\(([^)]+)\)$/i;

const channels = new Map();

/** Alpha comes last with 4 or 8 digits, as in CSS. */
function parseHex(digits) {
    const pairs = 5 > digits.length ? [...digits].map((digit) => digit + digit) : digits.match(/../g);
    const [r, g, b, a = 255] = pairs.map((pair) => parseInt(pair, 16));
    return [a, r, g, b];
}

/** Names are known by wxWidgets: a window turns them into numbers. */
function parseName(name) {
    const window = Application.desktop;
    if (!window) throw new Error(`The color ${name} is only known once the app runs: use #rrggbb`);
    const old = window.GetBackgroundColour();
    window.SetBackgroundColour(name);
    const [r, g, b] = window.GetBackgroundColour().match(/\d+/g).map(Number);
    window.SetBackgroundColour(old);
    return [255, r, g, b];
}

/** Returns [alpha, red, green, blue], from 0 to 255. */
export function getChannels(color) {
    const text = `${color}`.trim();
    if (!channels.has(text)) {
        const [, digits] = HEX.exec(text) ?? [];
        const [, numbers] = RGB.exec(text) ?? [];
        if (digits) channels.set(text, parseHex(digits));
        else if ('transparent' === text.toLowerCase()) channels.set(text, [0, 0, 0, 0]);
        else if (numbers) {
            const [r, g, b, a = 1] = numbers.split(/[\s,/]+/).map(Number);
            channels.set(text, [Math.round(255 * a), r, g, b]);
        } else channels.set(text, parseName(text));
    }
    return channels.get(text);
}

/** Opacity of a colour, from 0 to 1. */
export const getAlpha = (color) => (/^(#|rgba|transparent$)/i.test(color) ? getChannels(color)[0] / 255 : 1);

/** A colour whose opacity is multiplied by a number. */
export function withAlpha(color, opacity) {
    const [a, r, g, b] = getChannels(color);
    return `rgba(${r}, ${g}, ${b}, ${Number(((a / 255) * opacity).toFixed(4))})`;
}

/** The opaque colour between two colours: `from` if progress is 0, `to` if it is 1. */
export function mixColors(from, to, progress) {
    const [start, end] = [getChannels(from), getChannels(to)];
    const mix = (i) => Math.round(Math.min(255, Math.max(0, start[i] + (end[i] - start[i]) * progress)));
    return `rgb(${mix(1)}, ${mix(2)}, ${mix(3)})`;
}

/** A colour given to a view is turned into its text. */
export class Color {
    #text;

    /** @param values a text, a number such as 0xffff0000, or alpha, red, green and blue */
    constructor(...values) {
        const [value] = values;
        const numbers = 1 < values.length ? values : [24, 16, 8, 0].map((shift) => (value >>> shift) & 255);
        const [a, r, g, b] = numbers;
        this.#text = 'string' === typeof value ? value : `rgba(${r}, ${g}, ${b}, ${a / 255})`;
    }

    get a() {
        return getChannels(this.#text)[0];
    }
    get r() {
        return getChannels(this.#text)[1];
    }
    get g() {
        return getChannels(this.#text)[2];
    }
    get b() {
        return getChannels(this.#text)[3];
    }
    get hex() {
        const [a, ...rgb] = getChannels(this.#text);
        const digits = [...rgb, ...(255 === a ? [] : [a])].map((value) => value.toString(16).padStart(2, '0'));
        return `#${digits.join('')}`.toUpperCase();
    }
    toString() {
        return this.#text;
    }
}
