import { Application } from './application.js';
import { Observable, ObservableArray } from './observable.js';
import { Trace } from './trace.js';

const TEXT = /^\s*\{\{(.*)\}\}\s*$/s;
const TOKENS = /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\|\||[^]/g;
const STRINGS = /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g;
/** The dots before the name of a property, except those of `...items` and in texts. */
const DOTS = /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|(?<![.?])\.(?=[A-Za-z_$])/g;
const PATHS = /[A-Za-z_$][\w$]*(?:\??\.[\w$]+)*/g;
const PARAMETER = /^\s*(sourceProperty|expression|twoWay)\s*=(?!=)\s*(.*)$/s;
const CONVERTER = /^\s*([\w$.]+)\s*(?:\((.*)\))?\s*$/s;

const functions = new Map();
const expressions = new Map();

/** Splits a text at a separator, except in texts and in parentheses. */
function split(text, separator) {
    const parts = [''];
    let depth = 0;
    for (const [token] of text.matchAll(TOKENS)) {
        if ('([{'.includes(token)) depth++;
        else if (')]}'.includes(token)) depth--;
        if (separator === token && 0 === depth) parts.push('');
        else parts[parts.length - 1] += token;
    }
    return parts;
}

/** Turns JS into a function of a scope. A property of what does not exist yet, such as `user.name`, is undefined. */
function compileCode(code) {
    if (!functions.has(code)) {
        const compile = (text) => new Function('$scope', `with ($scope) { return (${text}); }`);
        let compiled = null;
        try {
            if (!code.includes('`')) compiled = compile(code.replace(DOTS, (token) => ('.' === token ? '?.' : token)));
        } catch {}
        functions.set(code, compiled ?? compile(code));
    }
    return functions.get(code);
}

const readPath = (text) => text.replaceAll('?', '').split('.');

/** Reads `source | converter(argument)`. */
function parseExpression(expression) {
    if (!expressions.has(expression)) {
        const [code, ...converters] = split(expression, '|');
        const flat = expression.replace(/\[\s*(['"]?)([\w$]+)\1\s*\]/g, '.$2');
        const isPath = !converters.length && /^\s*[A-Za-z_$][\w$]*(\.[\w$]+)*\s*$/.test(flat);
        expressions.set(expression, {
            isPath,
            read: compileCode(code),
            converters: converters.map((text) => {
                const [, name, args = ''] = CONVERTER.exec(text) ?? [];
                if (!name) throw new SyntaxError(`Wrong converter in {{ ${expression} }}`);
                return { name, find: compileCode(name), readArguments: compileCode(`[${args}]`) };
            }),
            paths: (flat.replace(STRINGS, "''").match(PATHS) ?? []).map(readPath),
            usesParents: /\$parents?\b/.test(expression),
        });
    }
    return expressions.get(expression);
}

/** The contexts of the views around a view: `$parents[0]`, or `$parents['ListView']`. */
const createParents = (view) =>
    new Proxy({}, {
        get(target, name) {
            if ('string' !== typeof name) return undefined;
            let parent = view?.parent;
            for (let i = Number(name); 0 < i; i--) parent = parent?.parent;
            const isFound = (item) => item.constructor.name.toLowerCase() === name.toLowerCase();
            if (Number.isNaN(Number(name))) while (parent && !isFound(parent)) parent = parent.parent;
            return parent?.bindingContext;
        },
    });

/** The names of an expression: properties of the context, then resources of the app, then globals. */
function createScope(context, view) {
    const names = {
        $value: () => context,
        $parent: () => view?.parent?.bindingContext,
        $parents: () => createParents(view),
    };
    return new Proxy(Object(context ?? {}), {
        has: (target, name) => name in target || Object.hasOwn(names, name) || name in Application.getResources() || !(name in globalThis),
        get(target, name) {
            if ('symbol' === typeof name) return undefined;
            if (Object.hasOwn(names, name)) return names[name]();
            if (!(name in target)) return Application.getResources()[name];
            const value = target[name];
            return 'function' === typeof value ? value.bind(target) : value;
        },
    });
}

/** The converters of an expression in this scope: { converter, args }. A converter is a function, or { toView, toModel }. */
const findConverters = ({ converters }, scope) =>
    converters.map(({ name, find, readArguments }) => {
        const converter = find(scope);
        if (!converter) throw new Error(`the converter ${name} does not exist`);
        return { converter, args: readArguments(scope) };
    });

/** Evaluates an expression, such as `count + 1` or `date | format('short')`. */
export function evaluate(expression, context, view) {
    const parsed = parseExpression(expression);
    const scope = createScope(context, view);
    return findConverters(parsed, scope).reduce((value, { converter, args }) => {
        if ('function' === typeof converter) return converter(value, ...args);
        return converter.toView ? converter.toView(value, ...args) : value;
    }, parsed.read(scope));
}

/**
 * Reads the text of an attribute: `{{ expression }}`, or `{{ source, expression, twoWay }}`.
 * @returns the options of a Binding, or null if there are no braces
 */
export function parseBinding(text) {
    const [, content] = TEXT.exec(text) ?? [];
    if (undefined === content) return null;
    const parts = split(content, ',');
    const named = Object.fromEntries(parts.flatMap((part) => (PARAMETER.exec(part) ? [PARAMETER.exec(part).slice(1)] : [])));
    const [first, second, third = 'true'] = parts;
    const { sourceProperty = first, expression = second ?? sourceProperty, twoWay = third } = Object.keys(named).length
        ? { sourceProperty: named.expression, expression: named.sourceProperty, ...named }
        : {};
    return { source: sourceProperty.trim(), expression: expression.trim(), isTwoWay: 'false' !== twoWay.trim() };
}

/** Keeps a property, or an event, of a view up to date with an expression on its binding context. */
export class Binding {
    #view;
    #expression;
    #source;
    #isTwoWay;
    #context;
    #listener = null;
    #isUpdating = false;
    /** The Observables read by the expression. */
    #observed = new Set();

    #onChange = ({ propertyName }) => {
        const { isPath, paths } = parseExpression(this.#expression);
        if (!isPath || undefined === propertyName || paths[0].includes(propertyName)) this.#refresh();
    };

    /** @param options { source: path of the property to change, expression, isTwoWay, context: if it is not the one of the view } */
    constructor(view, name, { source, expression = source, isTwoWay = false, context }) {
        this.#view = view;
        this.name = name;
        this.#expression = expression;
        this.#source = source;
        this.#isTwoWay = isTwoWay;
        this.fixedContext = context;
        parseExpression(expression);
    }

    setContext(viewContext) {
        const context = this.fixedContext ?? viewContext;
        const { usesParents } = parseExpression(this.#expression);
        if (context === this.#context && !usesParents) return;
        this.#context = context;
        this.#refresh();
    }

    #refresh() {
        if (undefined !== this.#context && !this.#isUpdating) this.#apply();
        this.#observe(undefined === this.#context ? new Set() : this.#findObservables());
    }

    #apply() {
        let value;
        try {
            value = evaluate(this.#expression, this.#context, this.#view);
        } catch (error) {
            const message = `${this.name}="{{ ${this.#expression} }}" of ${this.#view.constructor.name}: ${error.message}`;
            Trace.write(message, Trace.categories.Binding, Trace.messageType.error);
            return;
        }
        if (this.#listener) this.#view.off(this.name, this.#listener);
        this.#listener = null;
        if ('function' !== typeof value || this.name in this.#view) {
            this.#view[this.name] = value;
            return;
        }
        this.#listener = value.bind(this.#getHolder(this.#expression) ?? this.#context);
        this.#view.on(this.name, this.#listener);
    }

    /** The objects read along a path, the last one having the property. */
    #walk([first, ...names]) {
        const scope = createScope(this.#context, this.#view);
        const objects = [first.startsWith('$') ? null : this.#context];
        let value = scope[first];
        for (const name of names) {
            objects.push(value);
            value = value?.[name];
        }
        return objects;
    }

    #getHolder(expression) {
        const { isPath, paths } = parseExpression(expression);
        return isPath ? this.#walk(paths[0]).at(-1) : null;
    }

    #findObservables() {
        const objects = parseExpression(this.#expression).paths.flatMap((path) => this.#walk(path));
        return new Set([this.#context, ...objects].filter((item) => item instanceof Observable));
    }

    #observe(observables) {
        const events = [Observable.propertyChangeEvent, ObservableArray.changeEvent].join();
        for (const item of this.#observed.difference(observables)) item.off(events, this.#onChange);
        for (const item of observables.difference(this.#observed)) item.on(events, this.#onChange);
        this.#observed = observables;
    }

    /** Copies a value entered by the user to the context. The converters must have a `toModel()`. */
    updateSource(name, value) {
        if (name !== this.name || !this.#isTwoWay || !this.#context) return;
        const [source] = split(this.#source, '|');
        const holder = this.#getHolder(source.trim());
        if (!holder) return;
        const scope = createScope(this.#context, this.#view);
        const converters = findConverters(parseExpression(this.#expression), scope).reverse();
        if (converters.some(({ converter }) => !converter.toModel)) return;
        const modelValue = converters.reduce((result, { converter, args }) => converter.toModel(result, ...args), value);
        const property = parseExpression(source.trim()).paths[0].at(-1);
        this.#isUpdating = true;
        try {
            if (holder instanceof Observable) holder.set(property, modelValue);
            else holder[property] = modelValue;
        } finally {
            this.#isUpdating = false;
        }
    }
}
