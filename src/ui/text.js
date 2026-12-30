import wx from 'wx-node';
import { defineProperties, toBoolean } from './property.js';
import { View } from './view.js';

const ALIGNMENTS = { center: 'wxALIGN_CENTRE_HORIZONTAL', right: 'wxALIGN_RIGHT' };
const TEXT_ALIGNMENTS = { center: 'wxTE_CENTRE', right: 'wxTE_RIGHT' };

export class Label extends View {
    #wrapWidth = 0;

    createNative(parent) {
        const style = wx[ALIGNMENTS[this.textAlignment]] ?? 0;
        const label = new wx.wxStaticText(parent, wx.wxID_ANY, '', null, null, style);
        label.SetBackgroundColour(this.backdrop);
        return label;
    }

    applyBackground() {
        this.desktop.SetBackgroundColour(this.backdrop);
        this.desktop.Refresh();
    }

    showText(width = 0) {
        this.#wrapWidth = width;
        this.desktop.SetLabel(`${this.text ?? ''}`.replaceAll('&', '&&'));
        if (width) this.desktop.Wrap(width);
    }

    /** The insets are not used: a wxStaticText has no padding. */
    measureContent(width) {
        const wrapWidth = this.textWrap && Infinity !== width ? Math.max(1, Math.floor(width)) : 0;
        if (wrapWidth !== this.#wrapWidth) this.showText(wrapWidth);
        return this.desktop.GetBestSize();
    }
}

export class Button extends View {
    createNative(parent) {
        return new wx.wxButton(parent);
    }

    /** wxEVT_BUTTON is sent for clicks and for the keyboard. */
    listenToTaps() {
        this.desktop.Bind(wx.wxEVT_BUTTON, () => this.raiseTap());
    }

    get insets() {
        return [0, 0, 0, 0];
    }

    showText() {
        this.desktop.SetLabel(`${this.text ?? ''}`.replaceAll('&', '&&'));
    }
}

class TextInput extends View {
    createNative(parent) {
        const style = this.nativeStyle | (wx[TEXT_ALIGNMENTS[this.textAlignment]] ?? 0);
        const field = new wx.wxTextCtrl(parent, wx.wxID_ANY, '', null, null, style);
        field.Bind(wx.wxEVT_TEXT, () => this.setFromNative('text', field.GetValue()));
        field.Bind(wx.wxEVT_SET_FOCUS, (event) => {
            event.Skip();
            this.notify({ eventName: 'focus' });
        });
        field.Bind(wx.wxEVT_KILL_FOCUS, (event) => {
            event.Skip();
            this.notify({ eventName: 'blur' });
        });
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
