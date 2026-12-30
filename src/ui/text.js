import wx from 'wx-node';
import { Span } from './formatted-text.js';
import { defineProperties, toBoolean } from './property.js';
import { View } from './view.js';

const ALIGNMENTS = { center: 'wxALIGN_CENTRE_HORIZONTAL', right: 'wxALIGN_RIGHT' };
const TEXT_ALIGNMENTS = { center: 'wxTE_CENTRE', right: 'wxTE_RIGHT' };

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
        return `${this.formattedText ?? this.text ?? ''}`;
    }
}

/** A wxStaticText, or a wxPanel painting the spans of `formattedText`, which must be there from the start. */
export class Label extends TextBase {
    capturesMouse = true;

    #wrapWidth = 0;
    #words = [];

    createNative(parent) {
        if (this.formattedText) return this.#createPanel(parent);
        const style = wx[ALIGNMENTS[this.textAlignment]] ?? 0;
        const label = new wx.wxStaticText(parent, wx.wxID_ANY, '', null, null, style);
        label.SetBackgroundColour(this.backdrop);
        return label;
    }

    #createPanel(parent) {
        const panel = new wx.wxPanel(parent, wx.wxID_ANY);
        panel.SetBackgroundStyle(wx.wxBG_STYLE_PAINT);
        panel.Bind(wx.wxEVT_PAINT, () => {
            const dc = new wx.wxAutoBufferedPaintDC(panel);
            dc.SetBackground(new wx.wxBrush(this.backdrop));
            dc.Clear();
            const gc = wx.wxGraphicsContext.Create(dc);
            for (const { span, font, text, x, y, width, height } of this.#words) {
                if (span.backgroundColor) {
                    gc.SetPen(null);
                    gc.SetBrush(new wx.wxBrush(this.fade(span.backgroundColor)));
                    gc.DrawRectangle(x, y, width, height);
                }
                gc.SetFont(font, this.fade(span.color ?? 'black'));
                if (text) gc.DrawText(text, x, y);
            }
        });
        return panel;
    }

    /** Tells the span under the mouse, or else the view. */
    raiseTap(point) {
        const { x, y } = point ? this.desktop.ScreenToClient(point) : { x: -1, y: -1 };
        const word = this.#words.find((item) => item.x <= x && item.x + item.width > x && item.y <= y && item.y + item.height > y);
        if (word?.span.hasListeners(Span.linkTapEvent)) word.span.notify({ eventName: Span.linkTapEvent });
        else super.raiseTap(point);
    }

    placeContent(x, y, width) {
        if (!this.formattedText) return;
        const { words, width: used } = this.formattedText.flow(this.desktop, this.textWrap ? width : Infinity);
        const offset = Math.max(0, width - used) * ({ center: 0.5, right: 1 }[this.textAlignment] ?? 0);
        this.#words = words.map((word) => ({ ...word, x: x + offset + word.x, y: y + word.y }));
        this.desktop.Refresh();
    }

    applyBackground() {
        this.desktop.SetBackgroundColour(this.backdrop);
        this.desktop.Refresh();
    }

    showText(width = 0) {
        if (this.formattedText) this.requestLayout();
        if (!this.desktop || this.formattedText) return;
        this.#wrapWidth = width;
        this.desktop.SetLabel(this.plainText.replaceAll('&', '&&'));
        if (width) this.desktop.Wrap(width);
    }

    /** A wxStaticText has no padding: its insets are only empty room at the right and at the bottom. */
    measureContent(width) {
        if (this.formattedText) return this.formattedText.flow(this.desktop, this.textWrap ? width : Infinity);
        const wrapWidth = this.textWrap && Infinity !== width ? Math.max(1, Math.floor(width)) : 0;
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
        view.notify({ eventName: 'blur' });
    });
}

class TextInput extends View {
    createNative(parent) {
        const style = this.nativeStyle | (wx[TEXT_ALIGNMENTS[this.textAlignment]] ?? 0);
        const field = new wx.wxTextCtrl(parent, wx.wxID_ANY, '', null, null, style);
        field.Bind(wx.wxEVT_TEXT, () => this.setFromNative('text', field.GetValue()));
        listenToFocus(this, field);
        return field;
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
        field.Bind(wx.wxEVT_TEXT_ENTER, () => this.notify({ eventName: 'returnPress' }));
        return field;
    }
}

export class TextView extends TextInput {
    get nativeStyle() {
        return wx.wxTE_MULTILINE;
    }
}

const text = { affectsLayout: true, apply: (view) => view.showText() };
const textAlignment = { inherited: true };

defineProperties(Label, { text, textAlignment, textWrap: { parse: toBoolean, affectsLayout: true } });
defineProperties(Button, { text });
defineProperties(TextInput, {
    text: { apply: (view) => view.showText() },
    hint: { apply: (view, value) => view.desktop.SetHint(value) },
    editable: { default: true, parse: toBoolean, apply: (view, value) => view.desktop.SetEditable(value) },
    maxLength: { parse: Number, apply: (view, value) => view.desktop.SetMaxLength(value) },
    textAlignment,
});
for (const Class of [TextField, TextView]) defineProperties(Class, { secure: { default: false, parse: toBoolean } });
