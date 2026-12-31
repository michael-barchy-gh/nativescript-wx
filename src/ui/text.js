import wx from 'wx-node';
import { withAlpha } from '../color.js';
import { parseShadows } from './background.js';
import { borderProperties } from './borders.js';
import { hasImageBehind, paintBox } from './box.js';
import { Span } from './formatted-text.js';
import { defineProperties, toBoolean } from './property.js';
import { correctSize, flowText, transformText } from './text-flow.js';
import { View } from './view.js';

const ALIGNMENTS = { center: 'wxALIGN_CENTER_HORIZONTAL', right: 'wxALIGN_RIGHT' };
const TEXT_ALIGNMENTS = { center: 'wxTE_CENTRE', right: 'wxTE_RIGHT' };

/** The characters refused by the keyboards of numbers. */
const FORBIDDEN = { integer: /\D/g, number: /[^\d.,-]/g };

/** Texts that can be made of spans, given as `<FormattedString>` in XML. */
class TextBase extends View {
    get formattedText() {
        return this.children[0];
    }
    set formattedText(formattedText) {
        for (const child of this.children) this.removeChild(child);
        if (formattedText) this.addChild(formattedText);
        this.showText();
    }

    attach(parent) {
        super.attach(parent);
        if (this.formattedText) this.showText();
    }

    get plainText() {
        return transformText(`${this.formattedText ?? this.text ?? ''}`, this.textTransform);
    }
}

/** The properties that a wxStaticText does not know. */
const PAINTED = ['formattedText', 'backgroundImage', 'textShadow', 'maxLines', 'lineHeight', 'letterSpacing', 'padding', ...['Top', 'Right', 'Bottom', 'Left'].map((side) => `padding${side}`)];
const BORDERS = Object.keys(borderProperties).filter((name) => !name.endsWith('Color'));

/** A wxStaticText, or a wxPanel painting the text if it needs more: what it needs must be there from the start. */
export class Label extends TextBase {
    capturesMouse = true;

    #isPainted = false;
    #wrapWidth = 0;
    #words = [];

    createNative(parent) {
        this.#isPainted = [...PAINTED, ...BORDERS].some((name) => this[name]) || hasImageBehind(this);
        if (this.#isPainted) return this.#createPanel(parent);
        const style = wx[ALIGNMENTS[this.textAlignment]] ?? 0;
        const label = new wx.wxStaticText(parent, wx.wxID_ANY, '', null, null, style);
        label.SetBackgroundColour(this.backdrop);
        return label;
    }

    #createPanel(parent) {
        const panel = new wx.wxPanel(parent, wx.wxID_ANY);
        panel.SetBackgroundStyle(wx.wxBG_STYLE_PAINT);
        panel.Bind(wx.wxEVT_PAINT, () => {
            const gc = paintBox(this, new wx.wxAutoBufferedPaintDC(panel));
            const [shadow] = parseShadows(this.textShadow);
            const [dx, dy] = shadow ? [this.toPixels(shadow.x), this.toPixels(shadow.y)] : [];
            let isWrong = false;
            for (const { span, font, glyphs, x, y, width, height } of this.#words) {
                if (span.backgroundColor && this !== span) {
                    gc.SetPen(null);
                    gc.SetBrush(new wx.wxBrush(this.fade(span.backgroundColor)));
                    gc.DrawRectangle(x, y, width, height);
                }
                const draw = (color, left, top) => {
                    gc.SetFont(font, color);
                    for (const glyph of glyphs) gc.DrawText(glyph.text, left + glyph.x, top);
                };
                if (shadow) draw(withAlpha(shadow.color, this.opacity), x + dx, y + dy);
                draw(this.fade(span.color ?? 'black'), x, y);
                for (const { text } of glyphs) isWrong = correctSize(panel, gc, font, text) || isWrong;
            }
            if (isWrong) this.requestLayout();
        });
        return panel;
    }

    get paintsBox() {
        return this.#isPainted;
    }

    /** The text read by the tools for blind people: they already know the one of a wxStaticText. */
    applyAccessibility() {
        if (this.#isPainted) this.desktop.SetLabel(this.accessibilityLabel ?? this.plainText);
    }

    get wraps() {
        return this.textWrap ?? 'normal' === this.whiteSpace;
    }

    #flow(width) {
        return flowText(this, this.formattedText?.spans ?? [this], width);
    }

    /** Tells the span under the mouse, or else the view. */
    raiseTap(point) {
        const { x, y } = point ? this.desktop.ScreenToClient(point) : { x: -1, y: -1 };
        const word = this.#words.find((item) => item.x <= x && item.x + item.width > x && item.y <= y && item.y + item.height > y);
        if (word?.span.hasListeners(Span.linkTapEvent)) word.span.notify({ eventName: Span.linkTapEvent });
        else super.raiseTap(point);
    }

    placeContent(x, y, width, height) {
        if (!this.#isPainted) return;
        const { words, height: usedHeight } = this.#flow(width);
        const ratio = { center: 0.5, right: 1 }[this.textAlignment] ?? 0;
        const top = y + Math.max(0, height - usedHeight) / 2;
        this.#words = words.map((word) => ({ ...word, x: x + Math.max(0, width - word.lineWidth) * ratio + word.x, y: top + word.y }));
        this.desktop.Refresh();
    }

    applyBackground() {
        this.desktop.SetBackgroundColour(this.backdrop);
        this.desktop.Refresh();
    }

    showText(width = 0) {
        if (!this.desktop?.IsAlive()) return;
        if (this.#isPainted) {
            this.applyAccessibility();
            this.requestLayout();
            return;
        }
        this.#wrapWidth = width;
        this.desktop.SetLabel(this.plainText.replaceAll('&', '&&'));
        if (width) this.desktop.Wrap(width);
    }

    measureContent(width) {
        if (!this.desktop?.IsAlive()) return { width: 0, height: 0, words: [] };
        if (this.#isPainted) return this.#flow(width);
        const wrapWidth = this.wraps && Infinity !== width ? Math.max(1, Math.floor(width)) : 0;
        if (wrapWidth !== this.#wrapWidth) this.showText(wrapWidth);
        return this.desktop.GetBestSize();
    }
}

export class Button extends TextBase {
    createNative(parent) {
        const button = new wx.wxButton(parent, wx.wxID_ANY);
        button.Bind(wx.wxEVT_BUTTON, () => {
            if (!this.ignoresNextTap) this.raiseTap();
            this.ignoresNextTap = false;
        });
        return button;
    }

    /** wxEVT_BUTTON is sent for clicks and for the keyboard. */
    get hasNativeTap() {
        return true;
    }

    get insets() {
        return [0, 0, 0, 0];
    }

    /** The spans have no style of their own in a wxButton. */
    showText() {
        this.desktop?.SetLabel(this.plainText.replaceAll('&', '&&'));
    }

    /** Native macOS buttons draw their own text and background colours. */
    applyBackground() {
        if ('darwin' === process.platform) return;
        View.prototype.applyBackground.call(this);
    }

    /** Native macOS buttons draw their own text and background colours. */
    applyColor(value) {
        if ('darwin' === process.platform) return;
        View.prototype.applyColor.call(this, value);
    }
}

/** Sends the events `focus` and `blur` of a field, which is `:focus` in between. */
export function listenToFocus(view, field) {
    field.Bind(wx.wxEVT_SET_FOCUS, (event) => {
        event.Skip();
        view.addPseudoClass('focus');
        view.notify({ eventName: 'focus' });
    });
    field.Bind(wx.wxEVT_KILL_FOCUS, (event) => {
        event.Skip();
        view.deletePseudoClass('focus');
        view.commitText?.();
        view.notify({ eventName: 'blur' });
    });
}

class TextInput extends View {
    createNative(parent) {
        const style = this.nativeStyle | (wx[TEXT_ALIGNMENTS[this.textAlignment]] ?? 0);
        const field = new wx.wxTextCtrl(parent, wx.wxID_ANY, '', null, null, style);
        field.Bind(wx.wxEVT_TEXT, () => {
            this.#formatText();
            if ('focusLost' !== this.updateTextTrigger) this.commitText();
        });
        listenToFocus(this, field);
        return field;
    }

    /** Keeps the characters allowed by `keyboardType`, then calls `valueFormatter`. */
    #formatText() {
        const text = this.desktop.GetValue();
        const allowed = text.replace(FORBIDDEN[this.keyboardType] ?? '', '');
        const formatted = this.valueFormatter ? `${this.valueFormatter(allowed)}` : allowed;
        if (text === formatted) return;
        this.desktop.ChangeValue(formatted);
        this.setSelection(formatted.length);
    }

    /** Gives the text entered to the property `text`, and to its binding. */
    commitText() {
        if (this.desktop) this.setFromNative('text', this.desktop.GetValue());
    }

    /** Selects the whole text, or moves to its end: wx-node has nothing for a part of the text. */
    setSelection(start, stop = start) {
        if (!this.desktop) return;
        const { length } = this.desktop.GetValue();
        if (0 >= start && length <= stop) this.desktop.SelectAll();
        else if (length <= start) this.#moveToEnd();
        else console.warn('setSelection() can only select the whole text, or move to its end');
    }
    /** An empty text would replace the selection. */
    #moveToEnd() {
        this.desktop.ChangeValue(this.desktop.GetValue());
        this.desktop.AppendText('');
    }

    get insets() {
        return [0, 0, 0, 0];
    }

    showText() {
        const text = `${this.text ?? ''}`;
        if (text !== this.desktop.GetValue()) this.desktop.ChangeValue(text);
    }
}

export class TextField extends TextInput {
    get nativeStyle() {
        return wx.wxTE_PROCESS_ENTER | (this.secure ? wx.wxTE_PASSWORD : 0);
    }

    createNative(parent) {
        const field = super.createNative(parent);
        field.Bind(wx.wxEVT_TEXT_ENTER, () => {
            this.commitText();
            this.notify({ eventName: 'returnPress' });
        });
        return field;
    }
}

export class TextView extends TextInput {
    get nativeStyle() {
        return wx.wxTE_MULTILINE;
    }
}

const text = { affectsLayout: true, apply: (view) => view.showText() };

defineProperties(Label, { text, textWrap: { parse: toBoolean, affectsLayout: true }, maxLines: { ...text, parse: (value) => parseInt(value) || 0 } });
defineProperties(Button, { text });
defineProperties(TextInput, {
    text: { apply: (view) => view.showText() },
    hint: { apply: (view, value) => view.desktop.SetHint(value) },
    editable: { default: true, parse: toBoolean, apply: (view, value) => view.desktop.SetEditable(value) },
    updateTextTrigger: { default: 'textChanged' },
    keyboardType: {},
    valueFormatter: {},
    maxLength: { parse: Number, apply: (view, value) => view.desktop.SetMaxLength(value) },
});
for (const Class of [TextField, TextView]) defineProperties(Class, { secure: { default: false, parse: toBoolean } });
