import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import wx from 'wx-node';
import { resolveFile } from '../files.js';

const POINTS_PER_DIP = 'darwin' === process.platform ? 1 : 0.75;
const WEIGHTS = { normal: 400, bold: 700 };
const FAMILIES = { serif: 'wxFONTFAMILY_ROMAN', 'sans-serif': 'wxFONTFAMILY_SWISS', monospace: 'wxFONTFAMILY_TELETYPE' };

const fonts = new Map();
let areFilesLoaded = false;

/** Makes the files of the folder `fonts` of the app available by the name of their family. */
function loadFiles() {
    if (areFilesLoaded) return;
    areFilesLoaded = true;
    const folder = resolveFile('~/fonts');
    if (!existsSync(folder)) return;
    for (const name of readdirSync(folder)) {
        if (/\.(ttf|otf)$/i.test(name)) wx.wxFont.AddPrivateFont(path.join(folder, name));
    }
}

/** The wxFont for the font properties of a view. */
export function getFont({ fontFamily = '', fontSize, fontWeight, fontStyle, textDecoration }) {
    const key = [fontFamily, fontSize, fontWeight, fontStyle, textDecoration].join('|');
    if (!fonts.has(key)) {
        loadFiles();
        const [name] = fontFamily.split(',').map((family) => family.trim().replace(/^["']|["']$/g, ''));
        const font = new wx.wxFont(
            fontSize * POINTS_PER_DIP,
            wx[FAMILIES[name] ?? 'wxFONTFAMILY_DEFAULT'],
            'italic' === fontStyle ? wx.wxFONTSTYLE_ITALIC : wx.wxFONTSTYLE_NORMAL,
            WEIGHTS[fontWeight] ?? (Number(fontWeight) || WEIGHTS.normal),
            'underline' === textDecoration,
            FAMILIES[name] ? '' : name,
        );
        fonts.set(key, font);
    }
    return fonts.get(key);
}
