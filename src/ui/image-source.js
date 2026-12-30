import { readFileSync, writeFileSync } from 'node:fs';
import wx from 'wx-node';
import { resolveFile } from '../files.js';
import { getImage } from '../http.js';

const CACHE_SIZE = 100;
const SIGNATURES = { png: '89504e47', jpeg: 'ffd8ff' };

/** Returns null for what is not an image, as on mobile. */
function create(source) {
    try {
        return new ImageSource(source);
    } catch {
        return null;
    }
}

/** An image in memory. */
export class ImageSource {
    #source;

    /** @param source the path or the bytes of an image */
    constructor(source) {
        this.desktop = new wx.wxBitmap(source);
        this.#source = source;
    }

    static fromFileSync(path) {
        return create(resolveFile(path));
    }
    static async fromFile(path) {
        return ImageSource.fromFileSync(path);
    }
    static fromFileOrResourceSync(path) {
        return ImageSource.fromFileSync(path);
    }
    /** @param data Uint8Array or ArrayBuffer */
    static fromDataSync(data) {
        return create(new Uint8Array(data));
    }
    static async fromData(data) {
        return ImageSource.fromDataSync(data);
    }
    /** Also accepts `data:image/png;base64,...`. */
    static fromBase64Sync(text) {
        return create(new Uint8Array(Buffer.from(text.replace(/^\s*data:[^,]*,/, ''), 'base64')));
    }
    static async fromBase64(text) {
        return ImageSource.fromBase64Sync(text);
    }
    static fromUrl(url) {
        return getImage(url);
    }

    get width() {
        return this.desktop.GetSize().width;
    }
    get height() {
        return this.desktop.GetSize().height;
    }

    /** The bytes of the image, which must already have this format: wx-node cannot convert it. */
    #read(format) {
        const bytes = 'string' === typeof this.#source ? readFileSync(this.#source) : Buffer.from(this.#source);
        const signature = SIGNATURES[format.toLowerCase().replace('jpg', 'jpeg')];
        if (!signature || !bytes.toString('hex', 0, 4).startsWith(signature)) {
            throw new Error(`An image can only be saved in its own format, which is not ${format}`);
        }
        return bytes;
    }

    /** Returns false if the file cannot be written. */
    saveToFile(path, format) {
        const bytes = this.#read(format);
        try {
            writeFileSync(path, bytes);
            return true;
        } catch {
            return false;
        }
    }
    async saveToFileAsync(path, format) {
        return this.saveToFile(path, format);
    }

    toBase64String(format) {
        return this.#read(format).toString('base64');
    }
    async toBase64StringAsync(format) {
        return this.toBase64String(format);
    }
}

/** The last images downloaded, by URL: the rows of a list ask for them again and again. */
const downloads = new Map();

/** Returns the promise of an ImageSource. A failed download is tried again the next time. */
export function download(url) {
    const promise = downloads.get(url) ?? getImage(url);
    downloads.delete(url);
    downloads.set(url, promise);
    promise.catch(() => downloads.get(url) === promise && downloads.delete(url));
    if (CACHE_SIZE < downloads.size) downloads.delete(downloads.keys().next().value);
    return promise;
}

/** The images of the backgrounds, by address: null for those which are not loaded. */
const loaded = new Map();

/** Returns an ImageSource, or null. A URL is downloaded: `onLoaded` is called once its image is there. */
export function loadImage(address, onLoaded) {
    if (!loaded.has(address)) {
        const isUrl = /^https?:/i.test(address);
        const isData = /^\s*data:/.test(address);
        const image = isUrl ? null : isData ? ImageSource.fromBase64Sync(address) : ImageSource.fromFileSync(address);
        loaded.set(address, image);
        if (!isUrl && !image) console.warn(`Image not found: ${address}`);
    }
    if (null === loaded.get(address) && /^https?:/i.test(address)) {
        download(address).then(
            (image) => {
                loaded.set(address, image);
                onLoaded();
            },
            (error) => console.warn(`Image not loaded: ${address} (${error.message})`),
        );
    }
    return loaded.get(address);
}
