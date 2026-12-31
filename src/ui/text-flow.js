import { getFont } from './font.js';

const ELLIPSIS = '…';
const TRANSFORMS = {
    uppercase: (text) => text.toUpperCase(),
    lowercase: (text) => text.toLowerCase(),
    capitalize: (text) => text.replace(/(^|\s)(\S)/g, (match, space, letter) => space + letter.toUpperCase()),
};

/** Applies `text-transform` to a text. */
export const transformText = (text, name) => TRANSFORMS[name]?.(text) ?? text;

const getRight = (line) => Math.max(0, ...line.map(({ text, x, width }) => (text.trim() ? x + width : 0)));

/** The sizes of the texts already measured, for each wxFont and number of pixels per DIP. */
const sizes = new WeakMap();
const MAX_SIZES = 5000;

/** Creates a function which measures a text: wxWidgets takes about 1 ms for each. */
function createMeter(window, font) {
    const scale = window.FromDIP(1000);
    if (!sizes.has(font)) sizes.set(font, new Map());
    const known = sizes.get(font);
    return (text) => {
        const key = `${scale}|${text}`;
        if (!known.has(key)) {
            if (MAX_SIZES <= known.size) known.clear();
            window.SetFont(font);
            known.set(key, toSize(window.GetTextExtent(text)));
        }
        return known.get(key);
    };
}

/** Letters that every font has: the others may come from another font. */
const COMMON = /^[\0-\u024f\u2010-\u2026]*$/;

/**
 * Corrects the size of a text while it is painted: a wxWindow measures a symbol, such as ⌫, with the wrong font.
 * @returns true if the size was wrong: a new layout is needed
 */
export function correctSize(window, gc, font, text) {
    if (COMMON.test(text)) return false;
    const { width, height } = gc.GetTextExtent(text);
    const known = createMeter(window, font)(text);
    if (1 >= Math.abs(width - known.width) && 1 >= Math.abs(height - known.height)) return false;
    Object.assign(known, { width: Math.ceil(width), height: Math.ceil(height) });
    return true;
}

/** Measures a word. With a space between the letters, each of them is painted alone. */
function createWord(window, span, text, spacing) {
    const font = getFont(span);
    const measure = createMeter(window, font);
    if (!spacing) return { span, font, text, glyphs: [{ text, x: 0 }], ...measure(text) };
    let width = 0;
    const glyphs = [...text].map((letter) => {
        const x = width;
        width += measure(letter).width + spacing;
        return { text: letter, x };
    });
    return { span, font, text, glyphs, width, height: measure(text).height };
}
const toSize = ({ width, height }) => ({ width, height });

/** Ends a line with an ellipsis, without going over the width. */
function truncate(line, maxWidth, create) {
    while (line.length) {
        const { span, text, x, ...word } = line.pop();
        const letters = [...text.trimEnd()];
        for (let count = letters.length; 0 < count; count--) {
            const shortened = create(span, letters.slice(0, count).join('') + ELLIPSIS);
            if (x + shortened.width > maxWidth && (1 < count || line.length)) continue;
            line.push({ ...word, ...shortened, x });
            return;
        }
    }
}

/**
 * Splits the text of a Label into words, placed in lines.
 * @param label tells how lines are made: `wraps`, `maxLines`, `lineHeight`
 * @param spans views having a text and its styles
 * @param width in pixels
 * @returns { width, height, words: [{ span, font, text, glyphs, x, y, width, height, lineWidth }] }
 */
export function flowText(label, spans, width) {
    const window = label.desktop;
    /** The width given to the view may be rounded. */
    const maxWidth = width + 1;
    const create = (span, text) => createWord(window, span, text, span.letterSpacing * label.toPixels(span.fontSize));
    let lines = [[]];
    let x = 0;
    for (const span of spans) {
        for (const text of transformText(`${span.text ?? ''}`, span.textTransform).match(/\r?\n|[^\S\n]+|\S+/g) ?? []) {
            const isBreak = text.endsWith('\n');
            const word = create(span, isBreak ? ' ' : text);
            if (isBreak || (label.wraps && 0 < x && text.trim() && x + word.width > maxWidth)) {
                lines.push([]);
                x = 0;
            }
            lines.at(-1).push(isBreak ? { ...word, text: '', glyphs: [], x, width: 0 } : { ...word, x });
            if (!isBreak) x += word.width;
        }
    }
    if (label.maxLines) {
        const isCut = lines.length > label.maxLines;
        lines = lines.slice(0, label.maxLines);
        lines.forEach((line, i) => {
            if ((isCut && i === lines.length - 1) || getRight(line) > maxWidth) truncate(line, maxWidth, create);
        });
    }
    const emptyHeight = create(spans[0] ?? label, ' ').height;
    let y = 0;
    for (const line of lines) {
        const textHeight = Math.max(0, ...line.map(({ height }) => height)) || emptyHeight;
        const lineHeight = label.toPixels(label.lineHeight) || textHeight;
        const lineWidth = getRight(line);
        for (const word of line) Object.assign(word, { y: y + (lineHeight + textHeight) / 2 - word.height, lineWidth });
        y += lineHeight;
    }
    return { width: Math.max(0, ...lines.map(getRight)), height: y, words: lines.flat() };
}
