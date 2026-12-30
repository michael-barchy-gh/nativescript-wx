import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createSettings } from '../src/settings.js';

const temporary = mkdtempSync(path.join(os.tmpdir(), 'nativescript-wx-'));
after(() => rmSync(temporary, { recursive: true }));

test('Settings are kept in settings.json', () => {
    const folder = path.join(temporary, 'new', 'folder');
    const open = () => createSettings(folder);
    const settings = open();
    assert.deepEqual([settings.getString('name', 'none'), settings.getAllKeys(), existsSync(folder)], ['none', [], false]);
    settings.setString('name', 'Zoé "\\\n 😀');
    settings.setNumber('size', 1.5);
    settings.setBoolean('dark', false);
    settings.setNumber('__proto__', 3);
    const again = open();
    assert.deepEqual([again.getString('name'), again.getNumber('size'), again.getBoolean('dark', true)], ['Zoé "\\\n 😀', 1.5, false]);
    assert.deepEqual([again.getNumber('__proto__'), again.getNumber('name', 7), again.hasKey('Name')], [3, 7, false]);
    again.remove('size');
    again.remove('unknown');
    assert.deepEqual(settings.getAllKeys(), ['name', 'dark', '__proto__']);
    assert.deepEqual(readdirSync(folder), ['settings.json']);
    settings.clear();
    assert.equal(readFileSync(path.join(folder, 'settings.json'), 'utf8'), '{}');
});

test('A wrong setting is an error', () => {
    const settings = createSettings(path.join(temporary, 'wrong'));
    assert.throws(() => settings.getString(12), TypeError);
    assert.throws(() => settings.setNumber('size', '12'), TypeError);
    assert.throws(() => settings.setNumber('size', NaN), TypeError);
});

test('ApplicationSettings are found again by the next run', () => {
    const home = path.join(temporary, 'home');
    const app = path.join(temporary, 'my-app', 'app.mjs');
    mkdirSync(home);
    mkdirSync(path.dirname(app));
    const index = pathToFileURL(path.join(import.meta.dirname, '../src/index.js'));
    writeFileSync(app, `import { ApplicationSettings } from '${index}';
        const count = ApplicationSettings.getNumber('count', 0) + 1;
        ApplicationSettings.setNumber('count', count);
        ApplicationSettings.setString('text', 'é😀'.repeat(5000));
        console.log(count, ApplicationSettings.getString('text').length);`);
    const run = () => execFileSync(process.execPath, [app], { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } }).trim();
    assert.deepEqual([run(), run()], ['1 15000', '2 15000']);
    assert.deepEqual(readdirSync(path.join(home, '.my-app')), ['settings.json']);
});
