import { globSync } from 'node:fs';
import path from 'node:path';
import alias from '@rollup/plugin-alias';
import nodeResolve from '@rollup/plugin-node-resolve';
import typescript from '@rollup/plugin-typescript';
import copy from 'rollup-plugin-copy';

const output = 'build/kitchen-sink';
const scripts = globSync('app/**/*.ts').filter((file) => !/\.(android|ios|d)\.ts$/.test(file));

export default {
    input: Object.fromEntries(scripts.map((file) => [path.relative('app', file).slice(0, -3), file])),
    output: { dir: output, format: 'cjs', chunkFileNames: 'chunks/[name].js' },
    external: ['nativescript-wx'],
    plugins: [
        alias({
            entries: {
                '@nativescript/core': 'nativescript-wx',
                '~': path.resolve('app'),
            },
        }),
        nodeResolve({ extensions: ['.ts', '.js'] }),
        typescript({ outDir: output, compilerOptions: { moduleSuffixes: ['.desktop', ''] } }),
        copy({ targets: [{ src: ['app/**/*', '!app/**/*.ts'], dest: output }], flatten: false, onlyFiles: true }),
    ],
};
