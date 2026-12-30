import { Observable } from './observable.js';

const EXPRESSION = /^\s*\{\{(.*)\}\}\s*$/s;
const evaluators = new Map();

/** Returns the expression in `{{ }}`, or null. */
export const getExpression = (text) => EXPRESSION.exec(text)?.[1].trim() ?? null;

/** Evaluates an expression whose names are the properties of the context, or `$value` for the context itself. */
export function evaluate(expression, context) {
    if (!evaluators.has(expression)) {
        evaluators.set(expression, new Function('$context', `with ($context) { return (${expression}); }`));
    }
    const scope = new Proxy(Object(context ?? {}), {
        has: (target, name) => name in target || '$value' === name || !(name in globalThis),
        get: (target, name) => ('$value' === name ? context : target[name]),
    });
    return evaluators.get(expression)(scope);
}

/** Keeps a property, or an event, of a view up to date with an expression on its binding context. */
export class Binding {
    #view;
    #name;
    #expression;
    #context;
    #listener;
    #update = () => this.#apply();

    constructor(view, name, expression) {
        this.#view = view;
        this.#name = name;
        this.#expression = expression;
    }

    setContext(context) {
        if (this.#context instanceof Observable) this.#context.off(Observable.propertyChangeEvent, this.#update);
        this.#context = context;
        if (context instanceof Observable) context.on(Observable.propertyChangeEvent, this.#update);
        if (context !== undefined) this.#apply();
    }

    #apply() {
        const value = evaluate(this.#expression, this.#context);
        if ('function' !== typeof value) {
            this.#view[this.#name] = value;
            return;
        }
        if (this.#listener) this.#view.off(this.#name, this.#listener);
        this.#listener = value.bind(this.#context);
        this.#view.on(this.#name, this.#listener);
    }

    /** Copies a value entered by the user to the context, if the expression is only a property name. */
    updateSource(name, value) {
        if (name !== this.#name || !/^[\w$]+$/.test(this.#expression) || !this.#context) return;
        if (this.#context instanceof Observable) this.#context.set(this.#expression, value);
        else this.#context[this.#expression] = value;
    }
}
