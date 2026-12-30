import { Color } from '../color.js';

/**
 * Adds properties to a class of views. The value is the one set on the view, else the one of the styles,
 * else the one of the parent if it is inherited.
 * @param properties name => { default, parse(text), inherited, affectsLayout, apply(view, value) }
 */
export function defineProperties(Class, properties) {
    Class.properties = { ...Class.properties, ...properties };
    for (const [name, { parse, inherited, default: defaultValue }] of Object.entries(properties)) {
        Object.defineProperty(Class.prototype, name, {
            configurable: true,
            get() {
                const own = this.values[name] ?? this.styles[name];
                if (undefined !== own) return own;
                return (inherited ? this.parent?.[name] : undefined) ?? defaultValue;
            },
            set(newValue) {
                const value = newValue instanceof Color ? `${newValue}` : newValue;
                const oldValue = this[name];
                this.values[name] = 'string' === typeof value && parse ? parse(value) : value;
                if (oldValue === this[name]) return;
                this.applyProperty(name);
                this.notifyPropertyChange(name, this[name], oldValue);
            },
        });
    }
}

export const toBoolean = (text) => 'true' === text;
