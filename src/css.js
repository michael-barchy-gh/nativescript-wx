import { compile } from 'css-select';
import { generate, parse, walk } from 'css-tree';
import { Application } from './application.js';

const adapter = {
    isTag: () => true,
    getName: (view) => view.constructor.name.toLowerCase(),
    getAttributeValue(view, name) {
        if ('class' === name && !view.parent) return `${view.className ?? ''} ${Application.rootClasses}`;
        return ({ class: view.className, id: view.id })[name] ?? view[name];
    },
    hasAttrib: (view, name) => undefined !== adapter.getAttributeValue(view, name),
    getChildren: (view) => view.children,
    getParent: (view) => view.parent ?? null,
    getSiblings: (view) => view.parent?.children ?? [view],
    getText: (view) => view.text ?? '',
    existsOne: (test, views) => views.some((view) => test(view) || adapter.existsOne(test, view.children)),
    findAll: (test, views) => views.flatMap((view) => [...(test(view) ? [view] : []), ...adapter.findAll(test, view.children)]),
    removeSubsets: (views) => views,
    equals: (a, b) => a === b,
};
const WEIGHTS = { IdSelector: 10000, ClassSelector: 100, AttributeSelector: 100, PseudoClassSelector: 100, TypeSelector: 1 };

/** The pseudo-classes about the place of a view, known by css-select. The others are states. */
const STRUCTURE = /^(first|last|only|nth|not|is|where|has|root|empty)\b/;

/** What `background` can have instead of a colour. */
const IMAGE = /linear-gradient\(.*\)|url\([^)]*\)/;

const SCHEME = /prefers-color-scheme:\s*(\w+)/;

/** Other names of a state. */
const STATES = { pressed: 'highlighted', active: 'highlighted' };

const isInState = (view, state) => {
    if ('disabled' === state) return !view.isEnabled;
    return ('checked' === state && true === view.checked) || view.cssPseudoClasses.has(state);
};

/** CSS properties whose name is not the one of the property of the view. */
const NAMES = {
    background: 'backgroundColor',
    textAlign: 'textAlignment',
    horizontalAlign: 'horizontalAlignment',
    verticalAlign: 'verticalAlignment',
};

const toCamelCase = (name) => name.replace(/-(\w)/g, (text, letter) => letter.toUpperCase());

/** The properties of a view for `translate(10, 20) scale(2) rotate(45deg)`. */
function parseTransform(text) {
    const values = { translateX: 0, translateY: 0, scaleX: 1, scaleY: 1, rotate: 0 };
    for (const [, name, args] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
        const [first, second] = args.split(/[\s,]+/).map(parseFloat);
        if ('scale' === name) Object.assign(values, { scaleX: first, scaleY: second ?? first });
        else if ('translate' === name) Object.assign(values, { translateX: first, translateY: second ?? 0 });
        else if (name in values) values[name] = first;
    }
    return values;
}

/** The text of a value, with only the useful spaces. css-tree would write `2 2 #fff` as `2 2#fff`. */
const readText = ({ value }) => value.replace(/\/\*.*?\*\//gs, '').replace(/\s*,\s*/g, ',').replace(/\(\s+|\s+\)/g, (text) => text.trim()).replace(/\s+/g, ' ').trim();

const toPropertyName = (name) => name.startsWith('--') ? name : NAMES[toCamelCase(name)] ?? toCamelCase(name);

/** The values given to the properties of a view by the declarations of a block. */
function readValues(block) {
    const values = {};
    block.children.forEach(({ type, property, value }) => {
        if ('Declaration' !== type) return;
        if ('transform' === property) Object.assign(values, parseTransform(readText(value)));
        else {
            const text = readText(value);
            const [image] = 'background' === property ? (IMAGE.exec(text) ?? []) : [];
            values[image ? 'backgroundImage' : toPropertyName(property)] = image ?? text;
        }
    });
    return values;
}

/** The keyframes of an animation, in the order of their offsets: [{ offset, values }]. */
function readKeyframes(block) {
    const frames = block.children.toArray().flatMap((rule) => {
        const values = readValues(rule.block);
        return generate(rule.prelude)
            .split(',')
            .map((name) => ({ offset: { from: 0, to: 1 }[name] ?? parseFloat(name) / 100, values }));
    });
    return frames.sort((a, b) => a.offset - b.offset);
}

/**
 * Returns the rules of a style sheet. `states` has the states in the selector, such as `:highlighted`. They are renamed
 * for css-select, which has its own `:disabled` and `:checked`. Selectors like `::before` are ignored.
 */
export function parseCss(text) {
    const rules = [];
    const isKeyframes = (atrule) => 'keyframes' === atrule?.name;
    walk(parse(text, { parseValue: false }), function ({ type: nodeType, name, prelude, block }) {
        if ('Atrule' === nodeType && isKeyframes({ name })) {
            rules.push({ keyframes: generate(prelude), frames: readKeyframes(block), matches: () => false });
        } else if ('Rule' === nodeType && !isKeyframes(this.atrule)) {
            const values = readValues(block);
            const [, scheme] = SCHEME.exec(this.atrule?.prelude ? generate(this.atrule.prelude) : '') ?? [];
            prelude.children?.forEach((selector) => {
                let weight = 0;
                const states = [];
                const pseudos = {};
                let isKnown = true;
                walk(selector, (node) => {
                    weight += WEIGHTS[node.type] ?? 0;
                    if ('PseudoElementSelector' === node.type) isKnown = false;
                    if ('PseudoClassSelector' !== node.type || STRUCTURE.test(node.name)) return;
                    if (node.children) isKnown = false;
                    const state = STATES[node.name] ?? node.name;
                    states.push(state);
                    node.name = `state-${state}`;
                    pseudos[node.name] = (view) => isInState(view, state);
                });
                if (!isKnown) return;
                const isMatching = compile(generate(selector), { adapter, pseudos, cacheResults: false });
                const matches = (view) => (!scheme || scheme === Application.systemAppearance()) && isMatching(view);
                rules.push({ matches, weight, values, states });
            });
        }
    });
    return rules;
}

/** Returns the keyframes of an animation, or undefined. */
export const getKeyframes = (name, rules) => rules.findLast(({ keyframes }) => name === keyframes)?.frames;

/** Returns the values that the rules give to the properties of a view. */
export function getStyle(view, rules) {
    const matching = rules.filter(({ matches }) => matches(view)).sort((a, b) => a.weight - b.weight);
    return Object.assign({}, ...matching.map(({ values }) => values));
}
