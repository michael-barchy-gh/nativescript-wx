const messageType = { log: 0, info: 1, warn: 2, error: 3 };
const METHODS = ['log', 'info', 'warn', 'error'];
const NAMES = [
    'VisualTreeEvents',
    'Layout',
    'Style',
    'ViewHierarchy',
    'NativeLifecycle',
    'Debug',
    'Navigation',
    'Test',
    'Binding',
    'BindingError',
    'Error',
    'Animation',
    'Transition',
    'Livesync',
    'ModuleNameResolver',
    'MediaQuery',
];

const categories = {
    ...Object.fromEntries(NAMES.map((name) => [name, name])),
    separator: ',',
    All: NAMES.join(','),
    concat: (...names) => names.join(','),
};

class ConsoleWriter {
    write(message, category, type = messageType.log) {
        console[METHODS[type]](`${category}: ${message}`);
    }
}

class DefaultErrorHandler {
    handlerError(error) {
        throw error;
    }
}

const split = (names) => names.split(',').map((name) => name.trim());

let isEnabled = false;
let writers = [new ConsoleWriter()];
let shown = new Set();
let errorHandler = new DefaultErrorHandler();

/** Messages for the developer, by category. */
export const Trace = {
    messageType,
    categories,
    ConsoleWriter,
    DefaultErrorHandler,
    enable: () => void (isEnabled = true),
    disable: () => void (isEnabled = false),
    isEnabled: () => isEnabled,
    setCategories: (names) => void (shown = new Set(split(names))),
    addCategories: (names) => void (shown = new Set([...shown, ...split(names)])),
    isCategorySet: (name) => shown.has(name),
    addWriter: (writer) => void writers.push(writer),
    removeWriter: (writer) => void (writers = writers.filter((item) => writer !== item)),
    clearWriters: () => void (writers = []),
    /** Errors are always written, the rest if Trace is enabled for the category. */
    write(message, category, type) {
        if (messageType.error !== type && !(isEnabled && shown.has(category))) return;
        for (const writer of writers) writer.write(message, category, type);
    },
    getErrorHandler: () => errorHandler,
    setErrorHandler: (handler) => void (errorHandler = handler),
    error: (error) => errorHandler.handlerError('string' === typeof error ? new Error(error) : error),
};
