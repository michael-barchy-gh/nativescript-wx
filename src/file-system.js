import fs from 'node:fs';
import nodePath from 'node:path';
import { appFolder, userFolder } from './files.js';

export const path = {
    normalize: (text) => nodePath.normalize(text),
    join: (...paths) => nodePath.join(...paths),
    separator: nodePath.sep,
};

const getStats = (name) => fs.statSync(name, { throwIfNoEntry: false });

/** Gives an error to `onError`. Without it, the error is thrown: it would be lost on mobile. */
function attempt(action, onError) {
    try {
        return action();
    } catch (error) {
        if (!onError) throw error;
        onError(error);
        return undefined;
    }
}

const toBytes = (content) => (content instanceof ArrayBuffer ? new Uint8Array(content) : content);

export class FileSystemEntity {
    #path;

    /** @param isKnown true for a folder of `knownFolders`, which cannot be removed or renamed */
    constructor(name, isKnown = false) {
        this.#path = nodePath.resolve(name);
        this.isKnown = isKnown;
    }

    get path() {
        return this.#path;
    }
    get name() {
        return nodePath.basename(this.#path);
    }
    get parent() {
        return new Folder(nodePath.dirname(this.#path));
    }
    get lastModified() {
        return getStats(this.#path)?.mtime ?? new Date();
    }

    #checkUnknown() {
        if (this.isKnown) throw new Error(`Cannot remove or rename a known folder: ${this.#path}`);
    }

    removeSync(onError) {
        attempt(() => {
            this.#checkUnknown();
            fs.rmSync(this.#path, { recursive: this instanceof Folder });
        }, onError);
    }

    /** @param name the new one, in the same folder */
    renameSync(name, onError) {
        attempt(() => {
            this.#checkUnknown();
            const newPath = nodePath.join(nodePath.dirname(this.#path), name);
            fs.renameSync(this.#path, newPath);
            this.#path = newPath;
        }, onError);
    }

    async remove() {
        this.removeSync();
        return true;
    }
    async rename(name) {
        this.renameSync(name);
        return true;
    }
}

/** The functions without `Sync` do not block the window. Meanwhile, the file is locked. */
export class File extends FileSystemEntity {
    #isLocked = false;

    static exists(name) {
        return fs.existsSync(name);
    }

    /** Creates the file, and its folders, if it does not exist. */
    static fromPath(name) {
        const file = new File(name);
        if (!fs.existsSync(file.path)) {
            fs.mkdirSync(nodePath.dirname(file.path), { recursive: true });
            fs.writeFileSync(file.path, '');
        }
        return file;
    }

    /** Without its dot. */
    get extension() {
        return nodePath.extname(this.path).slice(1);
    }
    get size() {
        return getStats(this.path)?.size ?? 0;
    }
    get isLocked() {
        return this.#isLocked;
    }

    #checkAccess() {
        if (this.#isLocked) throw new Error(`Cannot access a locked file: ${this.path}`);
    }

    #run(action, onError) {
        this.#checkAccess();
        return attempt(action, onError);
    }

    async #runLocked(action) {
        this.#checkAccess();
        this.#isLocked = true;
        try {
            return await action();
        } finally {
            this.#isLocked = false;
        }
    }

    readSync(onError) {
        return this.#run(() => fs.readFileSync(this.path), onError);
    }
    readTextSync(onError, encoding = 'utf8') {
        return this.#run(() => fs.readFileSync(this.path, encoding), onError);
    }
    writeSync(content, onError) {
        this.#run(() => fs.writeFileSync(this.path, toBytes(content)), onError);
    }
    writeTextSync(content, onError, encoding = 'utf8') {
        this.#run(() => fs.writeFileSync(this.path, content, encoding), onError);
    }
    appendSync(content, onError) {
        this.#run(() => fs.appendFileSync(this.path, toBytes(content)), onError);
    }
    appendTextSync(content, onError, encoding = 'utf8') {
        this.#run(() => fs.appendFileSync(this.path, content, encoding), onError);
    }
    copySync(destination, onError) {
        return this.#run(() => {
            fs.copyFileSync(this.path, destination);
            return true;
        }, onError);
    }

    read() {
        return this.#runLocked(() => fs.promises.readFile(this.path));
    }
    readText(encoding = 'utf8') {
        return this.#runLocked(() => fs.promises.readFile(this.path, encoding));
    }
    write(content) {
        return this.#runLocked(() => fs.promises.writeFile(this.path, toBytes(content)));
    }
    writeText(content, encoding = 'utf8') {
        return this.#runLocked(() => fs.promises.writeFile(this.path, content, encoding));
    }
    append(content) {
        return this.#runLocked(() => fs.promises.appendFile(this.path, toBytes(content)));
    }
    appendText(content, encoding = 'utf8') {
        return this.#runLocked(() => fs.promises.appendFile(this.path, content, encoding));
    }
    async copy(destination) {
        await this.#runLocked(() => fs.promises.copyFile(this.path, destination));
        return true;
    }
}

export class Folder extends FileSystemEntity {
    static exists(name) {
        return Boolean(getStats(name)?.isDirectory());
    }

    /** Creates the folder, and those around it, if it does not exist. */
    static fromPath(name) {
        const folder = new Folder(name);
        fs.mkdirSync(folder.path, { recursive: true });
        return folder;
    }

    contains(name) {
        return fs.existsSync(nodePath.join(this.path, name));
    }
    getFile(name) {
        return File.fromPath(nodePath.join(this.path, name));
    }
    getFolder(name) {
        return Folder.fromPath(nodePath.join(this.path, name));
    }

    getEntitiesSync(onError) {
        const read = () =>
            fs.readdirSync(this.path).map((name) => {
                const child = nodePath.join(this.path, name);
                return Folder.exists(child) ? new Folder(child) : new File(child);
            });
        return attempt(read, onError) ?? null;
    }
    async getEntities() {
        return this.getEntitiesSync();
    }

    /** Calls a function for each file and folder, until it returns false. */
    eachEntity(onEntity) {
        for (const entity of this.getEntitiesSync()) if (false === onEntity(entity)) return;
    }

    clearSync(onError) {
        attempt(() => {
            for (const entity of this.getEntitiesSync()) entity.removeSync();
        }, onError);
    }
    async clear() {
        this.clearSync();
        return true;
    }
}

/** A folder of the app in the home of the user, which nobody else can read. */
function getUserFolder(name) {
    const folder = new Folder(nodePath.join(userFolder, name), true);
    fs.mkdirSync(folder.path, { recursive: true, mode: 0o700 });
    return folder;
}

export const knownFolders = {
    documents: () => getUserFolder('documents'),
    externalDocuments: () => getUserFolder('documents'),
    temp: () => getUserFolder('temp'),
    currentApp: () => new Folder(appFolder, true),
};
