/**
 * ClayEngine 打包脚本（npm 形态）
 *
 * 产物目录 .target/clay-engine-npm/：
 *   index.ts                 源码入口副本（供查阅 / 类型回溯）
 *   index.d.ts               入口类型声明
 *   package.json             生成的包描述（自动同步根 package.json 版本号）
 *   README.md                说明文档副本
 *   docs/                    使用文档副本
 *   AutoData|CSSAssembler|CompBuilder|Public/**\/*.d.ts   按源码目录镜像的类型声明
 *   vendor/chunk-*.js        运行时 ESM 产物：按模块分组拆分 + terser 压缩混淆
 *   vendor/chunk-*.js.map    独立 Source Map（默认 hidden 以便私有/分离分发，可通过 CLAY_SOURCEMAP 控制）
 *
 * 用法：npm run build:npm（js / ts 形态见 scripts/build.mjs）
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import terser from '@rollup/plugin-terser'
import {
    ROOT_DIR,
    TRANSPILE_OPTIONS,
    copySharedDocs,
    emitDeclarations,
    getExistingTopDirs,
    resolveSourceMapMode,
    resolveTsSource,
    writeDistPackage
} from './scripts/build-shared.mjs'

const outDir = path.join(ROOT_DIR, '.target', 'clay-engine-npm')
const entry = path.join(ROOT_DIR, 'index.ts')
const sourceMapMode = resolveSourceMapMode('hidden')

/** 每次构建前清空产物目录，避免旧的 chunk / d.ts 残留 */
function cleanOutDir() {
    return {
        name: 'clay-clean',
        buildStart() {
            rmSync(outDir, { recursive: true, force: true })
            mkdirSync(outDir, { recursive: true })
        }
    }
}

/** 相对路径解析：复用 scripts/build-shared.mjs 的 TS 路径解析规则 */
function resolveTypeScript() {
    return {
        name: 'clay-resolve',
        resolveId(source, importer) {
            return resolveTsSource(source, importer)
        }
    }
}

/** 用 TypeScript 做单文件转译并向上游传递 Source Map 供 Rollup / Terser 串接 */
function transformTypeScript() {
    return {
        name: 'clay-transform',
        transform(code, id) {
            if (!id.endsWith('.ts') || id.endsWith('.d.ts')) return null
            const { outputText, sourceMapText } = ts.transpileModule(code, {
                fileName: id,
                compilerOptions: {
                    ...TRANSPILE_OPTIONS,
                    sourceMap: sourceMapMode !== false
                }
            })
            return {
                code: outputText,
                map: sourceMapText ? JSON.parse(sourceMapText) : null
            }
        }
    }
}

/**
 * 生成包描述、拷贝入口源码与文档，并按源码目录镜像输出 .d.ts
 * 在 chunk 落盘后执行，保证 package.json 里的 chunk 文件名真实存在
 */
function emitPackage() {
    return {
        name: 'clay-package',
        writeBundle(_options, bundle) {
            const chunk = Object.values(bundle).find(item => item.type === 'chunk' && item.isEntry)
            if (!chunk) throw new Error('[clay] 未生成入口 chunk')
            const chunkPath = './' + chunk.fileName

            writeFileSync(path.join(outDir, 'index.ts'), readFileSync(entry, 'utf8'), 'utf8')
            copySharedDocs(outDir)

            const activeDirs = getExistingTopDirs()
            const pkg = writeDistPackage(outDir, {
                files: ['index.ts', 'index.d.ts', ...activeDirs, 'vendor', 'docs', 'README.md'],
                entry: chunkPath,
                types: './index.d.ts',
                exports: {
                    '.': { types: './index.d.ts', import: chunkPath }
                }
            })

            const emitted = emitDeclarations(outDir)
            console.log(
                `[clay] npm v${pkg.version} 完成：${chunk.fileName} (sourcemap=${String(sourceMapMode)}) + ${emitted} 个 .d.ts → ${outDir}`
            )
        }
    }
}

export default {
    input: entry,
    plugins: [
        cleanOutDir(),
        resolveTypeScript(),
        transformTypeScript(),
        // 压缩 + 名称混淆（保留导出名与属性名，避免破坏公共 API）
        terser({
            module: true,
            sourceMap: sourceMapMode !== false,
            compress: { passes: 2, drop_debugger: true },
            mangle: { toplevel: true, properties: false },
            format: { comments: false }
        }),
        emitPackage()
    ],
    output: {
        dir: outDir,
        format: 'es',
        sourcemap: sourceMapMode,
        sourcemapExcludeSources: true,
        entryFileNames: 'vendor/chunk-[name]-[hash].js',
        chunkFileNames: 'vendor/chunk-[name]-[hash].js',
        assetFileNames: 'vendor/[name]-[hash][extname]',
        // 按源码目录拆成多个 chunk，每个都带 chunk- 前缀 + 内容 hash
        manualChunks(id) {
            if (id.includes('node_modules')) return undefined
            const rel = path.relative(ROOT_DIR, id).split(path.sep).join('/')
            if (rel.startsWith('AutoData/')) return 'AutoData'
            if (rel.startsWith('CSSAssembler/')) return 'CSSAssembler'
            if (rel.startsWith('CompBuilder/')) return 'CompBuilder'
            if (rel.startsWith('Public/')) return 'Public'
            if (rel.startsWith('WebDom/')) return 'WebDom'
            return undefined
        }
    }
}
