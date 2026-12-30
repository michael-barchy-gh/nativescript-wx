import wx from 'wx-node';
import { Application } from './application.js';
import { cancelPress } from './ui/gestures.js';

const toOptions = (arg) => (arg && 'object' === typeof arg ? arg : { message: `${arg ?? ''}` });

/**
 * Shows a dialog, while Node keeps running.
 * @param options.buttons [[label, result]]
 * @param options.inputs [{ value, hint, secure }]
 * @returns the result of the button, or undefined, and the texts of the fields
 */
async function show({ title = '', message, buttons, inputs = [] }) {
    const dialog = new wx.wxDialog(Application.activeWindow, wx.wxID_ANY, title);
    const margin = dialog.FromDIP(12);
    const sizer = new wx.wxBoxSizer(wx.wxVERTICAL);
    const row = new wx.wxBoxSizer(wx.wxHORIZONTAL);
    let result;
    if (message) sizer.Add(new wx.wxStaticText(dialog, wx.wxID_ANY, message), 0, wx.wxALL, margin);
    const fields = inputs.map(({ value = '', hint = '', secure }) => {
        const size = [dialog.FromDIP(280), -1];
        const field = new wx.wxTextCtrl(dialog, wx.wxID_ANY, value, null, size, secure ? wx.wxTE_PASSWORD : 0);
        field.SetHint(hint);
        sizer.Add(field, 0, wx.wxEXPAND | wx.wxLEFT | wx.wxRIGHT | wx.wxTOP, margin);
        return field;
    });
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
    cancelPress();
    await dialog.ShowModalAsync();
    const texts = fields.map((field) => field.GetValue());
    dialog.Destroy();
    return { result, texts };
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
    const inputs = [{ value: options.defaultText, secure: 'password' === options.inputType }];
    const { result, texts } = await show({ ...options, inputs, buttons: getButtons(options) });
    return { result: Boolean(result), text: texts[0] };
}

export async function login(arg, userName, password) {
    const options = { userName, password, ...toOptions(arg) };
    const inputs = [
        { value: options.userName, hint: options.userNameHint },
        { value: options.password, hint: options.passwordHint, secure: true },
    ];
    const { result, texts } = await show({ ...options, inputs, buttons: getButtons(options) });
    return { result: Boolean(result), userName: texts[0], password: texts[1] };
}

/** Returns the chosen action, or the text of the cancel button. */
export async function action(arg, cancelButtonText = 'Cancel', actions = []) {
    const options = { cancelButtonText, actions, ...toOptions(arg) };
    const labels = [...options.actions, options.cancelButtonText];
    const { result } = await show({ ...options, buttons: labels.map((label) => [label, label]) });
    return result ?? options.cancelButtonText;
}

export const Dialogs = { alert, confirm, prompt, login, action };
