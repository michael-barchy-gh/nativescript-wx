import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { userFolder } from './files.js';
import { ImageSource } from './ui/image.js';

export const HttpResponseEncoding = { UTF8: 0, GBK: 1, 0: 'UTF8', 1: 'GBK' };

/** A text which is not in UTF-8 is read as Latin-1, as on iOS. */
function decode(data, encoding) {
    if (HttpResponseEncoding.GBK === encoding) return new TextDecoder('gb18030').decode(data);
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(data);
    } catch {
        return new TextDecoder('latin1').decode(data);
    }
}

/** Headers named as on mobile, such as `Content-Type`: fetch gives them in lower case. */
function readHeaders(headers) {
    const values = {};
    for (const [name, value] of headers) {
        values[name.replace(/(^|-)[a-z]/g, (letter) => letter.toUpperCase())] = value;
    }
    const cookies = headers.getSetCookie();
    if (1 < cookies.length) values['Set-Cookie'] = cookies;
    return values;
}

/** Without a path, a file takes the name it has in the URL. */
function getDownloadPath(url) {
    const name = path.basename(new URL(url).pathname);
    if (!name) throw new Error(`${url} has no file name: give the path of the file`);
    return path.join(userFolder, 'documents', name);
}

function createContent(raw, requestURL) {
    const content = {
        raw,
        requestURL,
        toArrayBuffer: () => raw,
        toString: (encoding) => decode(raw, encoding),
        toJSON: (encoding) => JSON.parse(content.toString(encoding)),
        toImage: async () => new ImageSource(new Uint8Array(raw)),
        toFile(destination = getDownloadPath(requestURL)) {
            const file = path.resolve(destination);
            mkdirSync(path.dirname(file), { recursive: true });
            writeFileSync(file, new Uint8Array(raw));
            return { path: file, name: path.basename(file), extension: path.extname(file) };
        },
    };
    return content;
}

/**
 * Sends a request. As on mobile, an answer such as 404 is not an error.
 * @param options { url, method, headers, content, timeout in milliseconds, dontFollowRedirects }
 */
export async function request({ url, method = 'GET', headers, content, timeout, dontFollowRedirects }) {
    try {
        const response = await fetch(url, {
            method,
            headers,
            body: content,
            redirect: dontFollowRedirects ? 'manual' : 'follow',
            signal: timeout ? AbortSignal.timeout(timeout) : undefined,
        });
        const raw = await response.arrayBuffer();
        return { statusCode: response.status, headers: readHeaders(response.headers), content: createContent(raw, url) };
    } catch (error) {
        const { cause = error } = error;
        throw new Error(`${method} ${url}: ${cause.message || cause.code}`, { cause: error });
    }
}

const get = async (options) => (await request('string' === typeof options ? { url: options } : options)).content;

export const getString = async (options) => (await get(options)).toString();
export const getJSON = async (options) => (await get(options)).toJSON();
export const getImage = async (options) => (await get(options)).toImage();
export const getBinary = async (options) => (await get(options)).toArrayBuffer();
export const getFile = async (options, destination) => (await get(options)).toFile(destination);
