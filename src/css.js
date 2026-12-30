import { compile } from 'css-select';
import { generate, parse, walk } from 'css-tree';

const adapter = {
    isTag: () => true,
    getName: (view) => view.constructor.name.toLowerCase(),
    getAttributeValue: (view, name) => ({ class: view.className, id: view.id })[name] ?? view[name],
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
const WEIGHTS = { IdSelector: 10000, ClassSelector: 100, AttributeSelector: 100, TypeSelector: 1 };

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

const toPropertyName = (name) => NAMES[toCamelCase(name)] ?? toCamelCase(name);

/** The values given to the properties of a view by the declarations of a block. */
function readValues(block) {
    const values = {};
    block.children.forEach(({ type, property, value }) => {
        if ('Declaration' !== type) return;
        if ('transform' === property) Object.assign(values, parseTransform(generate(value)));
        else values[toPropertyName(property)] = generate(value);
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

/** Returns the rules of a style sheet. Selectors with states, such as `:highlighted`, are ignored. */
export function parseCss(text) {
    const rules = [];
    const isKeyframes = (atrule) => 'keyframes' === atrule?.name;
    walk(parse(text), function ({ type: nodeType, name, prelude, block }) {
        if ('Atrule' === nodeType && isKeyframes({ name })) {
            rules.push({ keyframes: generate(prelude), frames: readKeyframes(block), matches: () => false });
        } else if ('Rule' === nodeType && !isKeyframes(this.atrule)) {
            const values = readValues(block);
            prelude.children?.forEach((selector) => {
                let weight = 0;
                let hasState = false;
                walk(selector, ({ type }) => {
                    weight += WEIGHTS[type] ?? 0;
                    hasState ||= type.startsWith('Pseudo');
                });
                if (!hasState) rules.push({ matches: compile(generate(selector), { adapter }), weight, values });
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
