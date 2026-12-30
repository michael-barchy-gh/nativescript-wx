import wx from 'wx-node';
import { defineProperties, toBoolean } from './property.js';
import { View } from './view.js';

export class Switch extends View {
    createNative(parent) {
        const box = new wx.wxCheckBox(parent, wx.wxID_ANY, '');
        box.Bind(wx.wxEVT_CHECKBOX, () => {
            this.setFromNative('checked', box.GetValue());
            this.refreshState('checked');
        });
        return box;
    }
}

export class Slider extends View {
    createNative(parent) {
        const slider = new wx.wxSlider(parent, wx.wxID_ANY, 0, 0, 100);
        slider.Bind(wx.wxEVT_SLIDER, () => this.setFromNative('value', slider.GetValue()));
        return slider;
    }
}

export class Progress extends View {
    createNative(parent) {
        return new wx.wxGauge(parent, wx.wxID_ANY, 100);
    }
}

export class ActivityIndicator extends View {
    createNative(parent) {
        return new wx.wxActivityIndicator(parent);
    }
}

const value = { default: 0, parse: Number, apply: (view, number) => view.desktop.SetValue(Math.round(number)) };

const applyChecked = (view, checked) => {
    view.desktop.SetValue(checked);
    view.refreshState('checked');
};

defineProperties(Switch, { checked: { default: false, parse: toBoolean, apply: applyChecked } });
defineProperties(Slider, {
    minValue: { default: 0, parse: Number, apply: (view) => view.desktop.SetRange(view.minValue, view.maxValue) },
    maxValue: { default: 100, parse: Number, apply: (view) => view.desktop.SetRange(view.minValue, view.maxValue) },
    value,
});
defineProperties(Progress, {
    maxValue: { default: 100, parse: Number, apply: (view, number) => view.desktop.SetRange(number) },
    value,
});
defineProperties(ActivityIndicator, {
    busy: { default: false, parse: toBoolean, apply: (view, busy) => (busy ? view.desktop.Start() : view.desktop.Stop()) },
});
