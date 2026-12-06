/**
 * ClayEngine 打包脚本（npm 形态）
 *
 * 产物目录 .target/clay-engine-npm/（与 README 描述一致）：
 *   index.ts                 源码入口副本（供查阅 / 类型回溯）
 *   index.d.ts               入口类型声明
 *   package.json             生成的包描述（main / module / types 均指向 vendor chunk）
 *   README.md                说明文档副本
 *   docs/                    使用文档副本
 *   AutoData|CSSAssembler|Public|WebDom/**\/*.d.ts   按源码目录镜像的类型声明
 *   vendor/chunk-*.js        运行时 ESM 产物：按模块分组拆分 + terser 压缩混淆
 *
 * 用法：npm run build:npm（js / ts 形态见 scripts/build.mjs）
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import terser from '@rollup/plugin-terser'

const root = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.join(root, '.target', 'clay-engine-npm')
const entry = path.join(root, 'index.ts')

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

/**
 * 相对路径解析：Rollup 原生不认 TypeScript 的解析规则
 * 支持 `.js → .ts`、省略扩展名、目录 index.ts 三种写法
 */
function resolveTypeScript() {
    return {
        name: 'clay-resolve',
        resolveId(source, importer) {
            if (!importer || !source.startsWith('.')) return null
            const base = path.resolve(path.dirname(importer), source)
            const candidates = []
            if (base.endsWith('.js')) candidates.push(base.slice(0, -3) + '.ts')
            candidates.push(base + '.ts', path.join(base, 'index.ts'))
            for (const file of candidates) {
                if (existsSync(file)) return file
            }
            return null
        }
    }
}

/** 用 TypeScript 做单文件转译，产物保持 ESM 供 Rollup 拼装 */
function transformTypeScript() {
    return {
        name: 'clay-transform',
        transform(code, id) {
            if (!id.endsWith('.ts') || id.endsWith('.d.ts')) return null
            const { outputText } = ts.transpileModule(code, {
                fileName: id,
                compilerOptions: {
                    target: ts.ScriptTarget.ES2022,
                    module: ts.ModuleKind.ESNext,
                    useDefineForClassFields: true
                }
            })
            return { code: outputText, map: null }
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
            writeFileSync(
                path.join(outDir, 'README.md'),
                readFileSync(path.join(root, 'README.md'), 'utf8'),
                'utf8'
            )
            cpSync(path.join(root, 'docs'), path.join(outDir, 'docs'), { recursive: true })

            const pkg = {
                name: 'clay-engine',
                version: '1.0.0',
                type: 'module',
                description: 'ClayEngine：AutoData 响应式数据、CSSAssembler 运行时样式与公共 IoC 能力',
                main: chunkPath,
                module: chunkPath,
                types: './index.d.ts',
                exports: { '.': { types: './index.d.ts', import: chunkPath } },
                files: ['index.ts', 'index.d.ts', 'AutoData', 'CSSAssembler', 'Public', 'WebDom', 'vendor', 'docs', 'README.md']
            }
            writeFileSync(
                path.join(outDir, 'package.json'),
                `${JSON.stringify(pkg, null, 4)}\n`,
                'utf8'
            )

            const read = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile)
            if (read.error) throw new Error('[clay] 读取 tsconfig.json 失败')
            const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, root)
            const program = ts.createProgram(parsed.fileNames, {
                ...parsed.options,
                noEmit: false,
                declaration: true,
                declarationMap: false,
                emitDeclarationOnly: true,
                outDir,
                rootDir: root
            })

            let emitted = 0
            for (const sourceFile of program.getSourceFiles()) {
                if (sourceFile.isDeclarationFile) continue
                const relative = path.relative(root, sourceFile.fileName)
                if (relative.startsWith('..') || path.isAbsolute(relative)) continue

                program.emit(
                    sourceFile,
                    (fileName, data) => {
                        if (!fileName.endsWith('.d.ts')) return
                        mkdirSync(path.dirname(fileName), { recursive: true })
                        writeFileSync(fileName, data, 'utf8')
                        emitted += 1
                    },
                    undefined,
                    true
                )
            }

            console.log(`[clay] 完成：${chunk.fileName} + ${emitted} 个 .d.ts → ${outDir}`)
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
            compress: { passes: 2, drop_debugger: true },
            mangle: { toplevel: true, properties: false },
            format: { comments: false }
        }),
        emitPackage()
    ],
    output: {
        dir: outDir,
        format: 'es',
        entryFileNames: 'vendor/chunk-[name]-[hash].js',
        chunkFileNames: 'vendor/chunk-[name]-[hash].js',
        assetFileNames: 'vendor/[name]-[hash][extname]',
        // 按源码目录拆成多个 chunk，每个都带 chunk- 前缀 + 内容 hash
        manualChunks(id) {
            if (id.includes('node_modules')) return undefined
            const rel = path.relative(root, id).split(path.sep).join('/')
            if (rel.startsWith('AutoData/')) return 'AutoData'
            if (rel.startsWith('CSSAssembler/')) return 'CSSAssembler'
            if (rel.startsWith('Public/')) return 'Public'
            if (rel.startsWith('WebDom/')) return 'WebDom'
            return undefined
        }
    }
}
