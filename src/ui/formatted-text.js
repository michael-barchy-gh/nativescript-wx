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
}

defineProperties(Span, { text: {} });
