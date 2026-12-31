import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const ROOT = path.join(import.meta.dirname, '..');
const EXAMPLES = ['hello-world', 'clock', 'calculator', 'kitchen-sink'];
const PLATFORMS = { win32: 'windows', darwin: 'macos', linux: 'linux' };
const OPEN_TIMEOUT = 15000;
const PAINT_DELAY = 1500;

/** node-screenshots is not a dependency: it is only used here. */
function loadScreenshots() {
    try {
        return createRequire(import.meta.url)('node-screenshots');
    } catch (error) {
        if ('MODULE_NOT_FOUND' !== error.code) throw error;
        console.error('Install the capture module first: npm install --no-save --ignore-scripts node-screenshots');
        process.exit(1);
    }
}

const { Window } = loadScreenshots();

/** The largest window of a process, or undefined. */
function findWindow(pid) {
    const area = (window) => window.width() * window.height();
    return Window.all()
        .filter((window) => pid === window.pid() && !window.isMinimized() && 0 < area(window))
        .sort((a, b) => area(b) - area(a))[0];
}

/** Waits for the window of a process. Listing the windows can fail while one of them closes. */
async function waitForWindow(child, name) {
    const end = Date.now() + OPEN_TIMEOUT;
    let cause;
    while (Date.now() < end) {
        if (null !== child.exitCode) throw new Error(`${name} stopped with the code ${child.exitCode}`);
        try {
            const window = findWindow(child.pid);
            if (window) return window;
        } catch (error) {
            cause = error;
        }
        await wait(100);
    }
    throw new Error(`No window found for ${name}`, { cause });
}

/** Opens a built example, saves a picture of its window alone, then closes it. */
async function capture(name, folder) {
    const app = path.join(ROOT, 'examples', name, 'build', name, 'app.js');
    if (!existsSync(app)) throw new Error(`Build the example first: npm run build in examples/${name}`);
    const child = spawn(process.execPath, [app], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
    try {
        await waitForWindow(child, name);
        await wait(PAINT_DELAY);
        const window = await waitForWindow(child, name);
        const image = await window.captureImage();
        writeFileSync(path.join(folder, `${name}.png`), await image.toPng());
        console.log(`${name}.png: ${image.width} x ${image.height}`);
    } finally {
        if (child.kill()) await once(child, 'exit');
    }
}

const names = process.argv.slice(2);
const unknown = names.filter((name) => !EXAMPLES.includes(name));
if (0 < unknown.length) throw new Error(`Unknown: ${unknown}. Choose from ${EXAMPLES}`);
const folder = path.join(ROOT, 'screenshots', PLATFORMS[process.platform]);
mkdirSync(folder, { recursive: true });
for (const name of 0 < names.length ? names : EXAMPLES) await capture(name, folder);
