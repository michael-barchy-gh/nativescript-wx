import assert from 'node:assert/strict';
import { readFileSync, rmSync, mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { Http, HttpResponseEncoding } from '../src/index.js';

const picture = readFileSync(path.join(import.meta.dirname, '../examples/hello-world/app/images/globe.png'));
const folder = mkdtempSync(path.join(os.tmpdir(), 'nativescript-wx-'));
let url;

const routes = {
    '/json': (request, response) => response.setHeader('Set-Cookie', ['a=1', 'b=2']).end('{ "name": "Zoé" }'),
    '/latin': (request, response) => response.end(Buffer.from('Zoé', 'latin1')),
    '/gbk': (request, response) => response.end(Buffer.from([0xc4, 0xe3])),
    '/globe.png': (request, response) => response.end(picture),
    '/redirect': (request, response) => response.writeHead(302, { Location: '/json' }).end(),
    '/slow': () => {},
    '/echo': async (request, response) => {
        const chunks = await request.toArray();
        const { 'content-type': type, 'x-test': test } = request.headers;
        response.end(JSON.stringify({ method: request.method, type, test, body: Buffer.concat(chunks).toString() }));
    },
};
const server = createServer((request, response) => {
    const route = routes[request.url];
    if (route) route(request, response);
    else response.writeHead(404).end('missing');
});

before(async () => {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
    server.close();
    server.closeAllConnections();
    rmSync(folder, { recursive: true });
});

test('Http reads texts, JSON and binaries', async () => {
    assert.equal(await Http.getString(`${url}/json`), '{ "name": "Zoé" }');
    assert.deepEqual(await Http.getJSON({ url: `${url}/json`, method: 'GET' }), { name: 'Zoé' });
    assert.equal(await Http.getString(`${url}/latin`), 'Zoé');
    const { content } = await Http.request({ url: `${url}/gbk`, method: 'GET' });
    assert.equal(content.toString(HttpResponseEncoding.GBK), '你');
    const binary = await Http.getBinary(`${url}/globe.png`);
    assert.ok(binary instanceof ArrayBuffer);
    assert.ok(picture.equals(Buffer.from(binary)));
});

test('Http.request() sends a method, headers and a content', async () => {
    const send = async (content, headers) => (await Http.request({ url: `${url}/echo`, method: 'POST', headers, content })).content.toJSON();
    const json = await send('{"a":1}', { 'Content-Type': 'application/json', 'X-Test': 'yes' });
    assert.deepEqual(json, { method: 'POST', type: 'application/json', test: 'yes', body: '{"a":1}' });
    assert.equal((await send(new Uint8Array([65, 66]))).body, 'AB');
    const form = new FormData();
    form.set('field', 'value');
    const { type, body } = await send(form);
    assert.match(type, /^multipart\/form-data; boundary=/);
    assert.match(body, /name="field"\r\n\r\nvalue/);
});

test('Http.request() gives the status and the headers', async () => {
    const missing = await Http.request({ url: `${url}/unknown`, method: 'GET' });
    assert.deepEqual([missing.statusCode, missing.content.toString()], [404, 'missing']);
    const redirect = await Http.request({ url: `${url}/redirect`, method: 'GET', dontFollowRedirects: true });
    assert.deepEqual([redirect.statusCode, redirect.headers.Location], [302, '/json']);
    const followed = await Http.request({ url: `${url}/redirect`, method: 'GET' });
    assert.deepEqual([followed.statusCode, followed.headers['Set-Cookie']], [200, ['a=1', 'b=2']]);
});

test('A request without an answer is an error', async () => {
    await assert.rejects(Http.request({ url: `${url}/slow`, method: 'GET', timeout: 100 }), /timeout/);
    await assert.rejects(Http.getString('http://127.0.0.1:1/'), /GET http:\/\/127\.0\.0\.1:1\/: ./);
    await assert.rejects(Http.getString('not a url'), /Invalid URL/);
    await assert.rejects(Http.getJSON(`${url}/unknown`), SyntaxError);
});

test('Http.getFile() writes a file', async () => {
    const file = await Http.getFile(`${url}/globe.png`, path.join(folder, 'new', 'picture.png'));
    assert.deepEqual([file.name, file.extension], ['picture.png', '.png']);
    assert.ok(picture.equals(readFileSync(file.path)));
    await assert.rejects(Http.getFile(`${url}/`), /no file name/);
});
