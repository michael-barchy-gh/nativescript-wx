import wx from 'wx-node';
import { defineItems, Items } from './items.js';
import { defineProperties } from './property.js';
import { listenToFocus } from './text.js';
import { View } from './view.js';

const toDate = (text) => new Date(text);

/** A wxListBox, instead of the wheel of the phones. */
export class ListPicker extends View {
    static selectedIndexChangeEvent = 'selectedIndexChange';

    source = new Items(() => this.refresh());

    createNative(parent) {
        const list = new wx.wxListBox(parent);
        list.Bind(wx.wxEVT_LISTBOX, () => this.setFromNative('selectedIndex', list.GetSelection()));
        return list;
    }

    attach(parent) {
        super.attach(parent);
        this.refresh();
    }

    /** The value of the selected item: the item itself, or its property `valueField`. */
    get selectedValue() {
        const item = this.source.get(this.selectedIndex);
        return this.valueField ? item?.[this.valueField] : item;
    }

    refresh() {
        if (!this.desktop) return;
        this.desktop.Set(this.source.toArray().map((item) => `${this.textField ? item[this.textField] : item}`));
        this.showSelection();
        this.requestLayout();
    }

    showSelection() {
        const { selectedIndex } = this;
        if (0 <= selectedIndex && selectedIndex < this.desktop.GetCount()) this.desktop.SetSelection(selectedIndex);
    }
}

export class DatePicker extends View {
    createNative(parent) {
        const picker = new wx.wxDatePickerCtrl(parent, wx.wxID_ANY, this.date);
        picker.Bind(wx.wxEVT_DATE_CHANGED, () => this.setFromNative('date', picker.GetValue()));
        return picker;
    }

    /** Keeps the day within the month: February 30th becomes the last day of February. */
    #change({ year = this.year, month = this.month, day = this.day }) {
        const lastDay = new Date(year, month, 0).getDate();
        this.date = new Date(year, month - 1, Math.min(day, lastDay));
    }

    get year() {
        return this.date.getFullYear();
    }
    set year(value) {
        this.#change({ year: Number(value) });
    }
    /** From 1 to 12. */
    get month() {
        return this.date.getMonth() + 1;
    }
    set month(value) {
        this.#change({ month: Number(value) });
    }
    get day() {
        return this.date.getDate();
    }
    set day(value) {
        this.#change({ day: Number(value) });
    }

    showRange() {
        this.desktop.SetRange(this.minDate ?? null, this.maxDate ?? null);
    }
}

export class TimePicker extends View {
    createNative(parent) {
        const picker = new wx.wxTimePickerCtrl(parent);
        picker.SetTime(this.hour, this.minute, 0);
        picker.Bind(wx.wxEVT_TIME_CHANGED, () => {
            const [hour, minute] = picker.GetTime();
            const { time } = this;
            if (hour === this.hour && minute === this.minute) return;
            this.setFromNative('hour', hour);
            this.setFromNative('minute', minute);
            for (const binding of this.bindings) binding.updateSource('time', this.time);
            this.notifyPropertyChange('time', this.time, time);
        });
        return picker;
    }

    /** Today, at the time shown. */
    get time() {
        return new Date(new Date().setHours(this.hour, this.minute, 0, 0));
    }
    set time(value) {
        const time = new Date(value);
        this.hour = time.getHours();
        this.minute = time.getMinutes();
    }

    showTime() {
        this.desktop.SetTime(this.hour, this.minute, 0);
    }
}

export class SearchBar extends View {
    static submitEvent = 'submit';
    static clearEvent = 'clear';

    createNative(parent) {
        const field = new wx.wxSearchCtrl(parent, wx.wxID_ANY, '', null, null, wx.wxTE_PROCESS_ENTER);
        field.ShowCancelButton(true);
        listenToFocus(this, field);
        field.Bind(wx.wxEVT_TEXT, () => this.setFromNative('text', field.GetValue()));
        field.Bind(wx.wxEVT_SEARCH, () => this.notify({ eventName: SearchBar.submitEvent }));
        field.Bind(wx.wxEVT_SEARCH_CANCEL, () => {
            field.SetValue('');
            this.notify({ eventName: SearchBar.clearEvent });
        });
        return field;
    }

    showText() {
        const text = `${this.text ?? ''}`;
        if (text !== this.desktop.GetValue()) this.desktop.ChangeValue(text);
    }
}

defineItems(ListPicker);
defineProperties(ListPicker, {
    textField: { apply: (view) => view.refresh() },
    valueField: {},
    selectedIndex: { default: 0, parse: Number, apply: (view) => view.showSelection() },
});
defineProperties(DatePicker, {
    minDate: { parse: toDate, apply: (view) => view.showRange() },
    maxDate: { parse: toDate, apply: (view) => view.showRange() },
    date: { default: new Date(), parse: toDate, apply: (view, date) => view.desktop.SetValue(date) },
});
defineProperties(TimePicker, {
    hour: { default: new Date().getHours(), parse: Number, apply: (view) => view.showTime() },
    minute: { default: new Date().getMinutes(), parse: Number, apply: (view) => view.showTime() },
});
defineProperties(SearchBar, {
    text: { apply: (view) => view.showText() },
    hint: { apply: (view, value) => view.desktop.SetHint(value) },
});
