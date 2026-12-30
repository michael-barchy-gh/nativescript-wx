import { getFont } from './font.js';
import { defineProperties } from './property.js';
import { View } from './view.js';

/** A part of the text of a Label: it has properties and styles, but no wxWindow. */
class TextPart extends View {
    attach() {
        this.updateStyles();
        for (const child of this.children) child.attach();
    }

    applyProperty(name) {
        super.applyProperty(name);
        this.showText();
    }

    showText() {
        this.parent?.showText();
    }

    insertChild(view, index) {
        super.insertChild(view, index);
        this.showText();
    }
}

export class Span extends TextPart {
    static linkTapEvent = 'linkTap';
}

export class FormattedString extends TextPart {
    get spans() {
        return this.children;
    }

    toString() {
        return this.children.map(({ text }) => text ?? '').join('');
    }

    /**
     * Splits the spans into words, placed in lines.
     * @param window wxWindow measuring the text
     * @param maxWidth in pixels: Infinity not to wrap the text
     * @returns { width, height, words: [{ span, font, text, x, y, width, height }] }
     */
    flow(window, maxWidth) {
        const lines = [[]];
        let x = 0;
        for (const span of this.children) {
            const font = getFont(span);
            window.SetFont(font);
            for (const text of `${span.text ?? ''}`.match(/\r?\n|[^\S\n]+|\S+/g) ?? []) {
                const isSpace = /^\s/.test(text);
                const { width, height } = window.GetTextExtent(text.replace(/\r?\n/, ' '));
                const isBreak = text.endsWith('\n');
                if (isBreak || (0 < x && !isSpace && x + width > maxWidth)) {
                    lines.push([]);
                    x = 0;
                }
                lines.at(-1).push({ span, font, text: isBreak ? '' : text, x, width: isBreak ? 0 : width, height });
                if (!isBreak) x += width;
            }
        }
        let y = 0;
        for (const line of lines) {
            const lineHeight = Math.max(0, ...line.map(({ height }) => height));
            for (const word of line) word.y = y + lineHeight - word.height;
            y += lineHeight;
        }
        const width = Math.max(0, ...lines.flat().map((word) => (word.text.trim() ? word.x + word.width : 0)));
        return { width, height: y, words: lines.flat() };
    }
}

defineProperties(Span, { text: {} });
