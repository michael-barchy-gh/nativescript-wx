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

const toPropertyName = (name) => NAMES[toCamelCase(name)] ?? toCamelCase(name);

/** Returns the rules of a style sheet. Selectors with states, such as `:highlighted`, are ignored. */
export function parseCss(text) {
    const rules = [];
    walk(parse(text), {
        visit: 'Rule',
        enter({ prelude, block }) {
            const values = {};
            block.children.forEach(({ type, property, value }) => {
                if ('Declaration' === type) values[toPropertyName(property)] = generate(value);
            });
            prelude.children?.forEach((selector) => {
                let weight = 0;
                let hasState = false;
                walk(selector, ({ type }) => {
                    weight += WEIGHTS[type] ?? 0;
                    hasState ||= type.startsWith('Pseudo');
                });
                if (!hasState) rules.push({ matches: compile(generate(selector), { adapter }), weight, values });
            });
        },
    });
    return rules;
}

/** Returns the values that the rules give to the properties of a view. */
export function getStyle(view, rules) {
    const matching = rules.filter(({ matches }) => matches(view)).sort((a, b) => a.weight - b.weight);
    return Object.assign({}, ...matching.map(({ values }) => values));
}
