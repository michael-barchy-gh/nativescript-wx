import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { test } from 'node:test';
import { Utils } from '../src/index.js';

const wait = (delay) => new Promise((resolve) => setTimeout(resolve, delay));

test('Utils opens addresses and files', async (context) => {
    const commands = [];
    context.mock.method(childProcess, 'spawn', (command, args) => {
        const last = args.at(-1);
        commands.push('win32' === process.platform ? Buffer.from(last, 'base64').toString('utf16le') : last);
        const child = Object.assign(new EventEmitter(), { unref() {} });
        setImmediate(() => {
            child.emit('spawn');
            setImmediate(() => child.emit('close', 0));
        });
        return child;
    });
    assert.equal(await Utils.openUrlAsync(' https://example.com/?a=1&b=2 '), true);
    assert.equal(Utils.openUrl('mailto:ada@example.com'), true);
    const file = path.join(import.meta.dirname, 'utils.test.js');
    assert.equal(Utils.openFile(file), true);
    for (const text of ['example', 'C:\\app.exe', 'file:///C:/app.exe', '']) {
        assert.deepEqual([Utils.openUrl(text), await Utils.openUrlAsync(text)], [false, false]);
    }
    assert.equal(Utils.openFile('missing.txt'), false);
    await wait(200);
    assert.equal(commands.length, 3);
    for (const target of ['https://example.com/?a=1&b=2', 'mailto:ada@example.com', file]) {
        assert.ok(commands.some((command) => command.includes(target)), target);
    }
});

test('debounce() and throttle()', async () => {
    const calls = [];
    const record = (name) => (value) => calls.push(name + value);
    const functions = [
        Utils.debounce(record('last'), 30),
        Utils.debounce(record('both'), 30, { leading: true }),
        Utils.throttle(record('first'), 30),
    ];
    for (const value of [1, 2, 3]) for (const call of functions) call(value);
    assert.deepEqual(calls, ['both1', 'first1']);
    await wait(100);
    assert.deepEqual(calls.slice(2), ['last3', 'both3']);
    functions[2](4);
    assert.equal(calls.at(-1), 'first4');
});

test('Utils converts and tests values', () => {
    assert.deepEqual(['12', ' 1.5', 'TRUE', 'false', 'text', '', 3, 'constructor'].map(Utils.convertString), [12, 1.5, true, false, 'text', '', 3, 'constructor']);
    assert.ok(new RegExp(`^${Utils.escapeRegexSymbols('a[1]-(b).*/c$')}$`).test('a[1]-(b).*/c$'));
    assert.deepEqual(['a.b.txt', 'none'].map(Utils.getFileExtension), ['txt', '']);
    assert.deepEqual(['data:image/png;base64,AA', 'https://a.b/data:base64', null].map(Utils.isDataURI), [true, false, false]);
    assert.deepEqual(['👨‍👩‍👧', 'a', '1'].map(Utils.isEmoji), [true, false, false]);
    assert.deepEqual([Utils.hasDuplicates([1, 1]), Utils.eliminateDuplicates([1, 2, 1])], [true, [1, 2]]);
    assert.deepEqual([Utils.isObject(null), Utils.isNullOrUndefined(null), Utils.isString('')], [false, true, true]);
    assert.deepEqual([0.2, -0.2, 0, 1.5].map(Utils.layout.round), [1, -1, 0, 2]);
    assert.throws(() => Utils.copyToClipboard(12), TypeError);
});
