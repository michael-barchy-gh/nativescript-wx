import { existsSync, readFileSync } from 'node:fs';
import wx from 'wx-node';
import { resolveFile } from '../files.js';
import { defineProperties } from './property.js';
import { View } from './view.js';

/** Shows an image file of the app, or on the disk. */
export class Image extends View {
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

    showImage() {
        this.size = { width: 0, height: 0 };
        const file = resolveFile(this.src ?? '');
        if (!this.src || !existsSync(file)) {
            if (this.src) console.warn(`Image not found: ${this.src}`);
            return;
        }
        const side = Math.round(this.toPixels(256));
        const bitmap = file.endsWith('.svg')
            ? wx.wxBitmap.FromSVG(readFileSync(file, 'utf8'), [side, side])
            : new wx.wxBitmap(file);
        this.size = bitmap.GetSize();
        this.desktop.SetBitmap(bitmap);
    }

    measureContent(width, height) {
        const ratio = Math.min(1, width / this.size.width, height / this.size.height) || 0;
        return { width: this.size.width * ratio, height: this.size.height * ratio };
    }
}

defineProperties(Image, {
    src: { affectsLayout: true, apply: (view) => view.showImage() },
    stretch: {
        default: 'aspectFit',
        apply: (view, value) => {
            const mode = { aspectFit: 'AspectFit', aspectFill: 'AspectFill', fill: 'Fill', none: 'None' }[value];
            view.desktop.SetScaleMode(wx.wxStaticBitmap[`Scale_${mode}`]);
        },
    },
});
