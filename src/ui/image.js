import { existsSync, readFileSync } from 'node:fs';
import wx from 'wx-node';
import { resolveFile } from '../files.js';
import { getImage } from '../http.js';
import { defineProperties, toBoolean } from './property.js';
import { View } from './view.js';

const CACHE_SIZE = 100;

/** An image in memory. */
export class ImageSource {
    /** @param source the path or the bytes of an image */
    constructor(source) {
        this.desktop = new wx.wxBitmap(source);
    }
    get width() {
        return this.desktop.GetSize().width;
    }
    get height() {
        return this.desktop.GetSize().height;
    }
}

/** The last images downloaded, by URL: the rows of a list ask for them again and again. */
const downloads = new Map();

/** Returns the promise of an ImageSource. A failed download is tried again the next time. */
function download(url) {
    const promise = downloads.get(url) ?? getImage(url);
    downloads.delete(url);
    downloads.set(url, promise);
    promise.catch(() => downloads.get(url) === promise && downloads.delete(url));
    if (CACHE_SIZE < downloads.size) downloads.delete(downloads.keys().next().value);
    return promise;
}

/** Shows an ImageSource, a URL, or an image file of the app or on the disk. */
export class Image extends View {
    capturesMouse = true;
    size = { width: 0, height: 0 };

    createNative(parent) {
        const image = new wx.wxStaticBitmap(parent, wx.wxID_ANY);
        image.SetBackgroundColour(this.backdrop);
        image.SetScaleMode(wx.wxStaticBitmap.Scale_AspectFit);
        return image;
    }

    applyBackground() {
        this.desktop.SetBackgroundColour(this.backdrop);
        this.desktop.Refresh();
    }

    get imageSource() {
        return this.src instanceof ImageSource ? this.src : null;
    }
    set imageSource(source) {
        this.src = source;
    }

    #readBitmap() {
        if (this.imageSource) return this.imageSource.desktop;
        const file = resolveFile(this.src);
        if (!existsSync(file)) {
            console.warn(`Image not found: ${this.src}`);
            return null;
        }
        const side = Math.round(this.toPixels(256));
        return file.endsWith('.svg') ? wx.wxBitmap.FromSVG(readFileSync(file, 'utf8'), [side, side]) : new wx.wxBitmap(file);
    }

    showImage() {
        this.isLoading = /^https?:/i.test(this.src);
        this.#showBitmap(this.src && !this.isLoading ? this.#readBitmap() : null);
        if (this.isLoading) this.#download(this.src);
    }

    #showBitmap(bitmap) {
        this.size = bitmap?.GetSize() ?? { width: 0, height: 0 };
        this.desktop.SetBitmap(bitmap);
    }

    /** The view may have another `src`, or be unloaded, when the image arrives. */
    async #download(url) {
        let source = null;
        try {
            source = await download(url);
        } catch (error) {
            console.warn(`Image not loaded: ${url} (${error.message})`);
        }
        if (url !== this.src) return;
        if (source && this.desktop) {
            this.#showBitmap(source.desktop);
            this.requestLayout();
        }
        this.isLoading = false;
    }

    measureContent(width, height) {
        const ratio = Math.min(1, width / this.size.width, height / this.size.height) || 0;
        return { width: this.size.width * ratio, height: this.size.height * ratio };
    }
}

defineProperties(Image, {
    src: { affectsLayout: true, apply: (view) => view.showImage() },
    isLoading: { default: false, parse: toBoolean },
    stretch: {
        default: 'aspectFit',
        apply: (view, value) => {
            const mode = { aspectFit: 'AspectFit', aspectFill: 'AspectFill', fill: 'Fill', none: 'None' }[value];
            view.desktop.SetScaleMode(wx.wxStaticBitmap[`Scale_${mode}`]);
        },
    },
});
