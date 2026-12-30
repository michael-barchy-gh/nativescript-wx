import type { CreateViewEventData } from '@nativescript/core';
import { wx } from 'nativescript-wx';

/** Any control of wxWidgets, even without a component in NativeScript: wx is wx-node. */
export function createNativeView({ context }: CreateViewEventData) {
    return new wx.wxCheckBox(context, wx.wxID_ANY, 'A wxCheckBox made with wx-node');
}
