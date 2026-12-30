import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import nodePath from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { File, Folder, knownFolders, path } from '../src/index.js';

const temporary = mkdtempSync(nodePath.join(os.tmpdir(), 'nativescript-wx-'));
const root = Folder.fromPath(temporary);
after(() => rmSync(temporary, { recursive: true }));

test('A File is created, written and read', async () => {
    const file = root.getFolder('texts').getFile('note.txt');
    assert.deepEqual([file.name, file.extension, file.size, file.parent.name], ['note.txt', 'txt', 0, 'texts']);
    await file.writeText('Zoé');
    file.appendTextSync(' 😀');
    await file.appendText('!');
    assert.equal(await file.readText(), 'Zoé 😀!');
    assert.equal(File.fromPath(file.path).readTextSync(), 'Zoé 😀!');
    assert.ok(1000 > Math.abs(Date.now() - file.lastModified));
    file.writeSync(new Uint8Array([65]).buffer);
    await file.append(new Uint8Array([66]));
    assert.deepEqual([...file.readSync()], [65, 66]);
    file.writeTextSync('é', undefined, 'latin1');
    assert.deepEqual([...(await file.read())], [0xe9]);
});

test('A File is copied, renamed and removed', async () => {
    const file = root.getFile('a.txt');
    file.writeTextSync('text');
    const copy = path.join(temporary, 'b.txt');
    assert.equal(await file.copy(copy), true);
    assert.equal(File.fromPath(copy).readTextSync(), 'text');
    await file.rename('c.md');
    assert.deepEqual([file.name, file.extension, file.path], ['c.md', 'md', path.join(temporary, 'c.md')]);
    assert.deepEqual([root.contains('a.txt'), File.exists(file.path)], [false, true]);
    await file.remove();
    assert.equal(File.exists(file.path), false);
});

test('A File is locked while it is written', async () => {
    const file = root.getFile('locked.txt');
    const writing = file.writeText('text');
    assert.equal(file.isLocked, true);
    assert.throws(() => file.readTextSync(), /locked/);
    await assert.rejects(file.readText(), /locked/);
    await writing;
    assert.deepEqual([file.isLocked, file.readTextSync()], [false, 'text']);
});

test('A Folder gives its files and folders', async () => {
    const folder = root.getFolder('tree');
    folder.getFile('one');
    folder.getFolder('two.d').getFile('inside.txt');
    folder.getFile('z.txt');
    const entities = await folder.getEntities();
    assert.deepEqual(entities.map((entity) => [entity.name, entity instanceof Folder]), [['one', false], ['two.d', true], ['z.txt', false]]);
    const seen = [];
    folder.eachEntity(({ name }) => {
        seen.push(name);
        return 'two.d' !== name;
    });
    assert.deepEqual(seen, ['one', 'two.d']);
    await folder.clear();
    assert.deepEqual([folder.getEntitiesSync(), Folder.exists(folder.path)], [[], true]);
    await folder.remove();
    assert.equal(Folder.exists(folder.path), false);
});

test('Errors are thrown, or given to onError', async () => {
    const file = root.getFile('gone.txt');
    file.removeSync();
    assert.throws(() => file.readTextSync(), { code: 'ENOENT' });
    await assert.rejects(file.readText(), { code: 'ENOENT' });
    const errors = [];
    assert.equal(file.readTextSync((error) => errors.push(error.code)), undefined);
    assert.equal(new Folder(file.path).getEntitiesSync((error) => errors.push(error.code)), null);
    assert.deepEqual(errors, ['ENOENT', 'ENOENT']);
});

test('A known folder cannot be removed or renamed', async () => {
    const folder = knownFolders.currentApp();
    assert.equal(folder.isKnown, true);
    assert.throws(() => folder.removeSync(), /known folder/);
    await assert.rejects(folder.rename('other'), /known folder/);
    assert.ok(existsSync(folder.path));
});

test('knownFolders are in the home of the user', () => {
    const home = path.join(temporary, 'home');
    const app = path.join(temporary, 'my-app', 'app.mjs');
    mkdirSync(home);
    mkdirSync(nodePath.dirname(app));
    const index = pathToFileURL(nodePath.join(import.meta.dirname, '../src/index.js'));
    writeFileSync(app, `import { knownFolders } from '${index}';
        knownFolders.documents().getFile('note.txt').writeTextSync('text');
        console.log(JSON.stringify(['documents', 'externalDocuments', 'temp', 'currentApp'].map((name) => knownFolders[name]().path)));`);
    const output = execFileSync(process.execPath, [app], { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } });
    const [documents, external, temp, currentApp] = JSON.parse(output);
    assert.deepEqual([documents, external, temp], ['documents', 'documents', 'temp'].map((name) => path.join(home, '.my-app', name)));
    assert.equal(nodePath.basename(currentApp), 'my-app');
    assert.equal(File.fromPath(path.join(documents, 'note.txt')).readTextSync(), 'text');
    assert.ok(Folder.exists(temp));
});

test('path uses the separator of the platform', () => {
    const { sep } = nodePath;
    assert.equal(path.separator, sep);
    assert.equal(path.join('a', 'b/c', '..', 'd.txt'), ['a', 'b', 'd.txt'].join(sep));
    assert.equal(path.normalize('a//b/./c/../d.txt'), ['a', 'b', 'd.txt'].join(sep));
    assert.throws(() => path.join('a', 12), TypeError);
});
