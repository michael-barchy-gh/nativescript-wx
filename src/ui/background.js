import { getChannels, mixColors, withAlpha } from '../color.js';
import { loadImage } from './image-source.js';
import { Length } from './length.js';

const GRADIENT = /^\s*linear-gradient\((.*)\)\s*$/is;
const LAYERS = 12;
/** A smaller image is stretched instead of being repeated more than this. */
const MAX_TILES = 2000;
const UNITS = { deg: Math.PI / 180, rad: 1, turn: 2 * Math.PI, grad: Math.PI / 200 };

const gradients = new Map();

/** Splits at the commas which are not in parentheses. */
const splitList = (text) => text.split(/,(?![^(]*\))/).map((part) => part.trim());

/** Reads `linear-gradient(to right, red, blue 80%)`: { x, y, angle, stops: [{ color, offset }] }, or null. */
function parseGradient(text) {
    const [, content] = GRADIENT.exec(text) ?? [];
    if (!content) return null;
    if (gradients.has(text)) return gradients.get(text);
    const parts = splitList(content);
    const [, value, unit] = /^(-?[\d.]+)(deg|g?rad|turn)$/i.exec(parts[0]) ?? [];
    const names = /^to\s/i.test(parts[0]) ? parts[0].toLowerCase().split(/\s+/) : null;
    const has = (name) => Number(Boolean(names?.includes(name)));
    const stops = parts.slice(unit || names ? 1 : 0).map((part) => {
        const [, color, offset] = /^(.*?)\s*(-?[\d.]+%)?$/.exec(part);
        return { color, offset: offset && Math.min(1, Math.max(0, parseFloat(offset) / 100)) };
    });
    if (2 > stops.length || stops.some(({ color }) => !color)) throw new Error(`Wrong gradient: ${text}`);
    stops[0].offset ??= 0;
    stops.at(-1).offset ??= 1;
    stops.forEach((stop, i) => {
        if (undefined !== stop.offset) return;
        const next = stops.findIndex(({ offset }, j) => j > i && undefined !== offset);
        const { offset } = stops[i - 1];
        stop.offset = offset + (stops[next].offset - offset) / (next - i + 1);
    });
    const angle = unit ? value * UNITS[unit.toLowerCase()] : Math.PI;
    const gradient = { x: has('right') - has('left'), y: has('bottom') - has('top'), angle, stops };
    gradients.set(text, gradient);
    return gradient;
}

/** Checks a gradient, but keeps its text. `none` hides the image of the styles. */
export function parseBackgroundImage(text) {
    parseGradient(text);
    return 'none' === text ? '' : text;
}

/** The colour which looks most like a gradient, for what cannot show it. */
export function getGradientColor(text) {
    const stops = text && parseGradient(text)?.stops;
    return stops ? mixColors(stops[0].color, stops.at(-1).color, 0.5) : undefined;
}

/** The wxGraphicsBrush of a gradient covering a box, or null. */
export function createGradientBrush(gc, text, width, height, opacity) {
    const gradient = parseGradient(text);
    if (!gradient) return null;
    /** Towards a corner, the colour in the middle goes through the two other corners. */
    const angle = gradient.x || gradient.y ? Math.atan2(gradient.x * (gradient.y ? height : 1), -gradient.y * (gradient.x ? width : 1)) : gradient.angle;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const half = (Math.abs(width * sin) + Math.abs(height * cos)) / 2;
    const stops = gradient.stops.map(({ color, offset }) => [withAlpha(color, opacity), offset]);
    if (0 < stops[0][1]) stops.unshift([stops[0][0], 0]);
    if (1 > stops.at(-1)[1]) stops.push([stops.at(-1)[0], 1]);
    const [x, y] = [width / 2, height / 2];
    return gc.CreateLinearGradientBrush(x - sin * half, y + cos * half, x + sin * half, y - cos * half, stops);
}

/** The size of a background image in pixels, from `auto`, `cover`, `contain` or `50% 100`. */
function getImageSize(view, image, width, height) {
    const text = view.backgroundSize ?? 'auto';
    const [ratioX, ratioY] = [width / image.width, height / image.height];
    const ratio = { auto: 1, cover: Math.max(ratioX, ratioY), contain: Math.min(ratioX, ratioY) }[text];
    if (ratio) return [image.width * ratio, image.height * ratio];
    const [first, second = 'auto'] = text.trim().split(/[\s,]+/);
    const [sizeX, sizeY] = [[first, width], [second, height]].map(([size, room]) => ('auto' === size ? 0 : view.toPixels(size, room)));
    return [sizeX || (sizeY * image.width) / image.height, sizeY || (sizeX * image.height) / image.width];
}

/** The place of a background image, from `center`, `right top` or `10 50%`. */
function getImagePosition(view, room) {
    const words = (view.backgroundPosition ?? '0 0').trim().split(/[\s,]+/);
    if (1 === words.length) words.push('center');
    if (/top|bottom/.test(words[0]) || /left|right/.test(words[1])) words.reverse();
    return words.map((word, i) => {
        const text = { left: '0%', top: '0%', center: '50%', right: '100%', bottom: '100%' }[word] ?? word;
        return text.endsWith('%') ? (room[i] * parseFloat(text)) / 100 : view.toPixels(text);
    });
}

/** Paints the image of a view, given by a path, a URL or `url(...)`, once it is loaded. */
export function drawImage(gc, view, [left, top, right, bottom]) {
    const [width, height] = [right - left, bottom - top];
    const image = loadImage(view.backgroundImage.replace(/^\s*url\(\s*["']?(.*?)["']?\s*\)\s*$/i, '$1'), () => view.desktop?.Refresh());
    if (!image || 0 >= width || 0 >= height) return;
    let size = getImageSize(view, image, width, height);
    const repeat = view.backgroundRepeat ?? 'repeat';
    const repeats = [['repeat', 'repeat-x'], ['repeat', 'repeat-y']].map((names) => names.includes(repeat));
    const room = [width, height];
    const count = size.reduce((total, length, i) => total * (repeats[i] ? Math.ceil(room[i] / length) + 1 : 1), 1);
    if (MAX_TILES < count) size = size.map((length, i) => (repeats[i] ? room[i] : length));
    const position = getImagePosition(view, room.map((length, i) => length - size[i]));
    const starts = position.map((value, i) => (repeats[i] ? (value % size[i]) - (0 < value % size[i] ? size[i] : 0) : value));
    gc.PushState();
    gc.Clip(left, top, width, height);
    for (let x = starts[0]; x < width; x += size[0]) {
        for (let y = starts[1]; y < height; y += size[1]) {
            gc.DrawBitmap(image.desktop, left + x, top + y, ...size);
            if (!repeats[1]) break;
        }
        if (!repeats[0]) break;
    }
    gc.PopState();
}

/** Reads `0 2 4 1 rgba(0, 0, 0, 0.5), ...`: [{ x, y, blur, spread, color }]. Those `inset` are left out. */
export function parseShadows(text) {
    if (!text || 'none' === text) return [];
    return splitList(text).filter((shadow) => !/\binset\b/i.test(shadow)).map((shadow) => {
        const words = shadow.match(/[\w-]+\([^)]*\)|\S+/g) ?? [];
        const lengths = words.filter((word) => /^[-+.\d]/.test(word)).map(Length.parse);
        if (2 > lengths.length) throw new Error(`Wrong shadow: ${text}`);
        const [x, y, blur = 0, spread = 0] = lengths;
        return { x, y, blur, spread, color: words.find((word) => !/^[-+.\d]/.test(word)) ?? 'black' };
    });
}

/**
 * Calls a function for each layer of the shadows of a view, from the largest one: wxWidgets has no blur.
 * @param draw function receiving the colour of the layer, its offset, and how much larger than the view it is
 */
export function forEachShadowLayer(view, draw) {
    for (const shadow of parseShadows(view.boxShadow).reverse()) {
        const [x, y, blur, spread] = [shadow.x, shadow.y, shadow.blur, shadow.spread].map((length) => view.toPixels(length));
        const count = Math.min(LAYERS, Math.ceil(blur)) || 1;
        const alpha = (getChannels(shadow.color)[0] / 255) * view.opacity;
        const color = withAlpha(shadow.color, (1 - (1 - Math.min(0.99, alpha)) ** (1 / count)) / (getChannels(shadow.color)[0] / 255 || 1));
        for (let i = 0; i < count; i++) draw(color, x, y, spread + (1 < count ? blur * 0.75 * (1 - (2 * i) / (count - 1)) : 0));
    }
}
