import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const JS_BUILD_DIR = path.join(ROOT, '.target', 'clay-engine-js');

/** Create an isolated mock browser localStorage/sessionStorage */
export function createMockStorage({ throwOnGet = false, throwOnSet = false, throwOnRemove = false } = {}) {
    const map = new Map();
    return {
        get length() { return map.size; },
        key(i) { return Array.from(map.keys())[i] ?? null; },
        getItem(k) {
            if (throwOnGet) throw new Error('Storage getItem blocked');
            return map.has(k) ? map.get(k) : null;
        },
        setItem(k, v) {
            if (throwOnSet) throw new Error('QuotaExceededError');
            map.set(String(k), String(v));
        },
        removeItem(k) {
            if (throwOnRemove) throw new Error('Storage removeItem blocked');
            map.delete(String(k));
        },
        clear() { map.clear(); },
        _dump() { return Object.fromEntries(map.entries()); },
    };
}

/** Create a lightweight mock DOM Document for StyleLoader tests */
export function createMockDocument() {
    const createEl = (tag) => {
        const attrs = new Map();
        const children = [];
        const el = {
            tagName: tag.toUpperCase(),
            textContent: '',
            parentNode: null,
            children,
            dataset: {},
            setAttribute(k, v) { attrs.set(k, String(v)); },
            getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
            hasAttribute(k) { return attrs.has(k); },
            appendChild(child) {
                child.parentNode = el;
                children.push(child);
                return child;
            },
            removeChild(child) {
                const idx = children.indexOf(child);
                if (idx >= 0) { children.splice(idx, 1); child.parentNode = null; }
                return child;
            },
            remove() {
                if (el.parentNode) el.parentNode.removeChild(el);
            },
            contains(node) {
                if (node === el) return true;
                return children.some((c) => typeof c.contains === 'function' ? c.contains(node) : c === node);
            },
        };
        return el;
    };
    const head = createEl('head');
    const documentElement = createEl('html');
    documentElement.appendChild(head);
    return {
        head,
        documentElement,
        createElement: createEl,
    };
}

/** Ensure window exists in Node for tests needing browser globals */
export function installMockWindow() {
    const localStorage = createMockStorage();
    const sessionStorage = createMockStorage();
    const win = { localStorage, sessionStorage };
    globalThis.window = win;
    return win;
}

/** Transpile CompBuilder TS files to a temp directory under .target for direct testing */
export async function loadCompBuilder() {
    const srcRoot = path.join(ROOT, 'CompBuilder');
    const outRoot = path.join(ROOT, '.target', '.test-compbuilder');
    fs.rmSync(outRoot, { recursive: true, force: true });
    const files = [];
    const walk = (dir) => {
        for (const name of fs.readdirSync(dir)) {
            const full = path.join(dir, name);
            if (fs.statSync(full).isDirectory()) walk(full);
            else if (name.endsWith('.ts')) files.push(full);
        }
    };
    walk(srcRoot);
    for (const file of files) {
        const rel = path.relative(srcRoot, file).replace(/\.ts$/, '.js');
        const outFile = path.join(outRoot, rel);
        fs.mkdirSync(path.dirname(outFile), { recursive: true });
        const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
            fileName: file,
            compilerOptions: {
                target: ts.ScriptTarget.ES2022,
                module: ts.ModuleKind.ESNext,
                useDefineForClassFields: true,
            },
        });
        fs.writeFileSync(outFile, outputText, 'utf8');
    }
    for (const file of files) {
        const rel = path.relative(srcRoot, file).replace(/\.ts$/, '.js');
        const outFile = path.join(outRoot, rel);
        const code = fs.readFileSync(outFile, 'utf8').replace(
            /(\bfrom\s*)(['"])(\.[^'"]*)\2/g,
            (_all, prefix, q, spec) => {
                if (spec.endsWith('.js')) return `${prefix}${q}${spec}${q}`;
                return `${prefix}${q}${spec}.js${q}`;
            }
        );
        fs.writeFileSync(outFile, code, 'utf8');
    }
    return import(pathToFileURL(path.join(outRoot, 'index.js')).href + `?t=${Date.now()}`);
}

export function buildImportUrl(relPath) {
    return pathToFileURL(path.join(JS_BUILD_DIR, relPath)).href;
}
