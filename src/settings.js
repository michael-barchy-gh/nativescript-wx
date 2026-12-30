import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { appFolder } from './files.js';

function check(value, type) {
    if (type !== typeof value) throw new TypeError(`${value} must be a ${type}`);
}

/**
 * Creates the functions of ApplicationSettings. Each change is written at once.
 * @param folder contains `settings.json`, and is created by the first change
 */
export function createSettings(folder) {
    const file = path.join(folder, 'settings.json');

    const read = () => {
        try {
            return new Map(Object.entries(JSON.parse(readFileSync(file, 'utf8'))));
        } catch (error) {
            if ('ENOENT' === error.code) return new Map();
            throw error;
        }
    };
    /** Replaces the file at once: it is never half written. */
    const write = (values) => {
        mkdirSync(folder, { recursive: true, mode: 0o700 });
        const temporary = `${file}.${process.pid}`;
        writeFileSync(temporary, JSON.stringify(Object.fromEntries(values), null, 4), { mode: 0o600 });
        renameSync(temporary, file);
    };
    /** A value of another type counts as a missing one. */
    const createGetter = (type) => (key, defaultValue) => {
        check(key, 'string');
        const value = read().get(key);
        return type === typeof value ? value : defaultValue;
    };
    const createSetter = (type) => (key, value) => {
        check(key, 'string');
        check(value, type);
        if ('number' === type && !Number.isFinite(value)) throw new TypeError(`${value} cannot be saved`);
        write(read().set(key, value));
    };

    return {
        hasKey(key) {
            check(key, 'string');
            return read().has(key);
        },
        getBoolean: createGetter('boolean'),
        getString: createGetter('string'),
        getNumber: createGetter('number'),
        setBoolean: createSetter('boolean'),
        setString: createSetter('string'),
        setNumber: createSetter('number'),
        remove(key) {
            check(key, 'string');
            const values = read();
            if (values.delete(key)) write(values);
        },
        clear: () => write(new Map()),
        flush: () => true,
        getAllKeys: () => [...read().keys()],
    };
}

/** The name of the app is the one of its folder. */
export const ApplicationSettings = createSettings(path.join(os.homedir(), `.${path.basename(appFolder)}`));
