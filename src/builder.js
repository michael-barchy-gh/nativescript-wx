import { SaxesParser } from 'saxes';
import { Binding, parseBinding } from './binding.js';
import { parseCss } from './css.js';
import { readModule } from './files.js';
import * as components from './index.js';

/** The prefixes of the attributes read here: the last one wins. */
const PREFIXES = ['desktop', { win32: 'windows', darwin: 'macos', linux: 'linux' }[process.platform] ?? process.platform];
const OTHER_PLATFORMS = ['android', 'ios', 'visionos'];

/** Parses XML into a tree of { name, attributes, children }, without the parts for other platforms. */
function parseXml(text) {
    const root = { children: [] };
    const stack = [root];
    const parser = new SaxesParser();
    parser.on('error', (error) => {
        throw error;
    });
    parser.on('opentag', ({ name, attributes }) => {
        const node = { name, attributes, children: [] };
        if (!OTHER_PLATFORMS.includes(name)) stack.at(-1).children.push(node);
        stack.push(node);
    });
    parser.on('closetag', () => stack.pop());
    parser.write(text).close();
    return root.children[0];
}

/** The attributes for this system: `windows:text` replaces `desktop:text`, which replaces `text`, in any order. */
function selectAttributes(attributes) {
    const selected = {};
    for (const prefix of [undefined, ...PREFIXES]) {
        for (const [name, value] of Object.entries(attributes)) {
            const [property, platform] = name.split(':').reverse();
            if (prefix === platform) selected[property] = value;
        }
    }
    return selected;
}

function setAttribute(view, name, value, handlers) {
    const binding = parseBinding(value);
    if (binding) view.bindings.push(new Binding(view, name, binding));
    else if ('function' === typeof handlers[value] && !(name in view)) view.on(name, handlers[value]);
    else view[name] = value;
}

function build(node, handlers) {
    const Component = components[node.name];
    if (!Component) throw new Error(`<${node.name}> has no desktop version`);
    const view = new Component();
    for (const [name, value] of Object.entries(selectAttributes(node.attributes))) setAttribute(view, name, value, handlers);
    for (const child of node.children) {
        const [, property] = child.name.split('.');
        if ('itemTemplates' === property) {
            view.itemTemplates = child.children.map(({ attributes, children }) => ({
                key: attributes.key,
                createView: () => build(children[0], handlers),
            }));
        } else if (property?.endsWith('Template')) view[property] = () => build(child.children[0], handlers);
        else if (property) for (const item of child.children) view.addChild(build(item, handlers));
        else view.addChild(build(child, handlers));
    }
    return view;
}

export const Builder = {
    /** Creates the views of an XML text. The functions in `handlers` can be the listeners of their events. */
    parse(xml, handlers = {}) {
        return build(parseXml(xml), handlers);
    },

    /** Creates the views of a module: a page or component, with its styles and its script. */
    createViewFromEntry({ moduleName, create }) {
        if (create) return create();
        const { xml, css, exports } = readModule(moduleName);
        const view = xml ? Builder.parse(xml, exports) : exports.createPage();
        view.cssRules = parseCss(css);
        return view;
    },
};
