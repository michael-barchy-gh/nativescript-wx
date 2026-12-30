import { existsSync } from 'node:fs';
import { resolveFile } from './files.js';
import { getScale } from './ui/length.js';

export const setTimeout = globalThis.setTimeout.bind(globalThis);
export const clearTimeout = globalThis.clearTimeout.bind(globalThis);

/** An address with a scheme, or null. Files are for `openFile()`: `C:` is not a scheme. */
function readUrl(text) {
    const url = URL.parse(text.trim());
    return url && 'file:' !== url.protocol && 2 < url.protocol.length ? url.href : null;
}

async function start(target) {
    try {
        const { default: open } = await import('open');
        await open(target);
        return true;
    } catch (error) {
        console.warn(`Cannot open ${target}: ${error.message}`);
        return false;
    }
}

/** Opens an address in the browser, or in the app for its scheme, such as `mailto:`. */
export async function openUrlAsync(text) {
    const url = readUrl(text);
    return Boolean(url) && start(url);
}

/** Returns false if this is not an address. */
export function openUrl(text) {
    const url = readUrl(text);
    if (url) start(url);
    return Boolean(url);
}

/** Opens a file in its usual app. Returns false if it does not exist. */
export function openFile(name) {
    const file = resolveFile(name);
    if (!existsSync(file)) return false;
    start(file);
    return true;
}

export function copyToClipboard(text) {
    if ('string' !== typeof text) throw new TypeError(`${text} must be a string`);
    import('clipboardy')
        .then(({ default: clipboard }) => clipboard.write(text))
        .catch((error) => console.warn(`Cannot copy to the clipboard: ${error.message}`));
}

export const layout = {
    getDisplayDensity: getScale,
    toDevicePixels: (value) => value * getScale(),
    toDeviceIndependentPixels: (value) => value / getScale(),
    round: (value) => Math.round(value) || Math.sign(value),
};

/** Calls a function some time after its last call. With `leading`, the first call is immediate too. */
export function debounce(callback, delay = 300, { leading = false } = {}) {
    let timer = null;
    return function (...args) {
        if (leading && !timer) callback.apply(this, args);
        clearTimeout(timer);
        timer = setTimeout(() => {
            timer = null;
            callback.apply(this, args);
        }, delay);
    };
}

/** Ignores the calls of a function for some time after each one. */
export function throttle(callback, delay = 300) {
    let isWaiting = false;
    return function (...args) {
        if (isWaiting) return;
        isWaiting = true;
        setTimeout(() => (isWaiting = false), delay);
        callback.apply(this, args);
    };
}

/** The app has a single thread, the one of the window. */
export const isMainThread = () => true;
export const executeOnMainThread = (callback) => callback();
export const mainThreadify = (callback) => callback;
export const queueMacrotask = (callback) => void setImmediate(callback);
export const dispatchToMainThread = queueMacrotask;
export const executeOnUIThread = queueMacrotask;

/** Collects the memory if Node runs with `--expose-gc`. */
export const GC = () => globalThis.gc?.();
export const queueGC = debounce(GC, 900);

/** There is no keyboard on the screen. */
export const dismissSoftInput = () => {};
export const dismissKeyboard = () => {};
export const isRealDevice = () => true;

/** Turns a text into a number or a boolean, if it is one. */
export function convertString(value) {
    if ('string' !== typeof value || '' === value.trim()) return value;
    if (!Number.isNaN(Number(value))) return Number(value);
    const isTrue = 'true' === value.toLowerCase();
    return isTrue || 'false' === value.toLowerCase() ? isTrue : value;
}

export const escapeRegexSymbols = (text) => text.replace(/[-[\]/{}()*+?.\\^$|]/g, '\\$&');
export const getFileExtension = (name) => (name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '');
export const isDataURI = (text) => 'string' === typeof text && /^\s*data:[^,]*base64/.test(text);
export const isEmoji = (text) => /\p{RGI_Emoji}/v.test(text);
export const mergeSort = (items, compare) => items.toSorted(compare);
export const eliminateDuplicates = (items) => [...new Set(items)];
export const hasDuplicates = (items) => items.length !== new Set(items).size;

export const isString = (value) => 'string' === typeof value || value instanceof String;
export const isNumber = (value) => 'number' === typeof value || value instanceof Number;
export const isBoolean = (value) => 'boolean' === typeof value || value instanceof Boolean;
export const isFunction = (value) => 'function' === typeof value;
export const isObject = (value) => null !== value && 'object' === typeof value;
export const isUndefined = (value) => undefined === value;
export const isDefined = (value) => undefined !== value;
export const isNullOrUndefined = (value) => undefined === value || null === value;
