import wx from 'wx-node';
import { Application } from './application.js';

const toOptions = (arg) => (arg && 'object' === typeof arg ? arg : { message: `${arg ?? ''}` });

/**
 * Shows a dialog, while Node keeps running.
 * @param options.buttons [[label, result]]
 * @param options.input text of an input field, if there must be one
 * @returns the result of the button, or undefined, and the text of the field
 */
async function show({ title = '', message, buttons, input }) {
    const dialog = new wx.wxDialog(Application.desktop, wx.wxID_ANY, title);
    const margin = dialog.FromDIP(12);
    const sizer = new wx.wxBoxSizer(wx.wxVERTICAL);
    const row = new wx.wxBoxSizer(wx.wxHORIZONTAL);
    let result;
    let field;
    if (message) sizer.Add(new wx.wxStaticText(dialog, wx.wxID_ANY, message), 0, wx.wxALL, margin);
    if (undefined !== input) {
        field = new wx.wxTextCtrl(dialog, wx.wxID_ANY, input, null, [dialog.FromDIP(280), -1]);
        sizer.Add(field, 0, wx.wxEXPAND | wx.wxLEFT | wx.wxRIGHT, margin);
    }
    for (const [label, value] of buttons) {
        const button = new wx.wxButton(dialog, wx.wxID_ANY, label);
        button.Bind(wx.wxEVT_BUTTON, () => {
            result = value;
            dialog.EndModal(wx.wxID_OK);
        });
        row.Add(button, 0, wx.wxLEFT, margin);
    }
    sizer.Add(row, 0, wx.wxALIGN_RIGHT | wx.wxALL, margin);
    dialog.SetSizer(sizer);
    sizer.Fit(dialog);
    dialog.Centre();
    await dialog.ShowModalAsync();
    const text = field?.GetValue();
    dialog.Destroy();
    return { result, text };
}

const getButtons = ({ okButtonText = 'OK', cancelButtonText = 'Cancel', neutralButtonText }) => [
    ...(neutralButtonText ? [[neutralButtonText, undefined]] : []),
    [cancelButtonText, false],
    [okButtonText, true],
];

export async function alert(arg) {
    const options = toOptions(arg);
    await show({ ...options, buttons: [[options.okButtonText ?? 'OK', true]] });
}

export async function confirm(arg) {
    const options = toOptions(arg);
    return (await show({ ...options, buttons: getButtons(options) })).result;
}

export async function prompt(arg, defaultText = '') {
    const options = { defaultText, ...toOptions(arg) };
    const { result, text } = await show({ ...options, input: options.defaultText, buttons: getButtons(options) });
    return { result: Boolean(result), text };
}

/** Returns the chosen action, or the text of the cancel button. */
export async function action(arg, cancelButtonText = 'Cancel', actions = []) {
    const options = { cancelButtonText, actions, ...toOptions(arg) };
    const labels = [...options.actions, options.cancelButtonText];
    const { result } = await show({ ...options, buttons: labels.map((label) => [label, label]) });
    return result ?? options.cancelButtonText;
}

export const Dialogs = { alert, confirm, prompt, action };
