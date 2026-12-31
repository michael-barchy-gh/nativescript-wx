import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

/** Folder of the built app: the one of the script given to node. */
export const appFolder = path.dirname(realpathSync(process.argv[1] ?? '.'));

/** Folder of the app in the home of the user: its settings and its downloads. */
export const userFolder = path.join(os.homedir(), `.${path.basename(appFolder)}`);

/** The names of this platform in the attributes and the style sheets: the last one wins. */
export const platforms = ['desktop', { win32: 'windows', darwin: 'macos', linux: 'linux' }[process.platform] ?? process.platform];

const appRequire = createRequire(path.join(appFolder, 'app.js'));

/** Path of a file of the app: `~/` is its folder. */
export const resolveFile = (name) => path.resolve(appFolder, name.replace(/^~\//, ''));

function find(name, extension) {
    const file = resolveFile(name) + extension;
    return existsSync(file) ? file : null;
}

const readText = (file) => readFileSync(file, 'utf8').replace(/^\uFEFF/, '');

/** Reads a style sheet, then those for this platform, such as `app.desktop.css` and `app.windows.css`, with the ones they import. */
export function readCss(name) {
    const files = ['', ...platforms.map((platform) => `.${platform}`)].map((suffix) => `${resolveFile(name)}${suffix}.css`);
    return files.filter(existsSync).map(readCssFile).join('\n');
}

function readCssFile(file) {
    return readText(file).replace(/@import\s+(?:url\()?\s*['"]([^'"]+)['"]\s*\)?\s*;/g, (rule, name) => {
        const candidates = [resolveFile(name), path.resolve(file, '..', name)];
        return readCssFile(candidates.find(existsSync) ?? appRequire.resolve(name.replace(/^~/, '')));
    });
}

/** Reads the files of a page or component: its XML, its styles and the exports of its script. */
export function readModule(name) {
    const xml = find(name, '.xml');
    const script = find(name, '.js');
    if (!xml && !script) throw new Error(`Cannot find ${name}.xml in ${appFolder}`);
    return { xml: xml && readText(xml), css: readCss(name), exports: script ? appRequire(script) : {} };
}
