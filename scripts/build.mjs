/**
 * ClayEngine 构建脚本（js / ts 两种形态）
 *
 *   node scripts/build.mjs js   → .target/clay-engine-js
 *   node scripts/build.mjs ts   → .target/clay-engine-ts
 *
 * npm 形态由 `rollup -c` 输出到 .target/clay-engine-npm
 *
 * js：保持源码目录结构，把 ts 转成 js；类型声明统一收进各顶层目录的 d.type，
 *     根目录保留 index.js + index.d.ts
 * ts：最小运行集，只拷 .ts 源码（不含 rollup 配置、tsconfig 等构建工具）
 *
 * 三种产物都会带上 README.md 与 docs/。
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const mode = process.argv[2]

if (mode !== 'js' && mode !== 'ts') {
    console.error('用法: node scripts/build.mjs <js|ts>')
    process.exit(1)
}

const TOP_DIRS = ['AutoData', 'CSSAssembler', 'Public', 'WebDom']
const outDir = path.join(root, '.target', `clay-engine-${mode}`)

/** 收集参与构建的 .ts 源码（排除 .d.ts、node_modules 与产物目录） */
function collectSources(dir = root) {
    const files = []
    for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name === 'clay-engine' || name === '.target' || name === '.git') continue
        const full = path.join(dir, name)
        if (statSync(full).isDirectory()) {
            if (dir === root && !TOP_DIRS.includes(name)) continue
            files.push(...collectSources(full))
        } else if (name.endsWith('.ts') && !name.endsWith('.d.ts')) {
            files.push(full)
        }
    }
    return files
}

/** 拷贝公共文件：README.md + docs/ */
function copyShared() {
    cpSync(path.join(root, 'README.md'), path.join(outDir, 'README.md'))
    cpSync(path.join(root, 'docs'), path.join(outDir, 'docs'), { recursive: true })
}

/** 生成运行时 package.json */
function writePackage(files, entry, types) {
    const pkg = {
        name: 'clay-engine',
        version: '1.0.0',
        type: 'module',
        description: 'ClayEngine：AutoData 响应式数据、CSSAssembler 运行时样式与公共 IoC 能力',
        main: entry,
        module: entry,
        types,
        exports: { '.': { types, import: entry } },
        files
    }
    writeFileSync(path.join(outDir, 'package.json'), `${JSON.stringify(pkg, null, 4)}\n`, 'utf8')
}

/** 把相对导入补成运行时可解析的 .js / /index.js */
function resolveJsSpecifier(spec, fromDir) {
    if (spec.endsWith('.js')) return spec
    const base = path.resolve(fromDir, spec)
    if (existsSync(`${base}.js`)) return `${spec}.js`
    if (existsSync(path.join(base, 'index.js'))) return `${spec.replace(/\/$/, '')}/index.js`
    return spec
}

function rewriteRelativeSpecifiers(code, outFile) {
    return code.replace(
        /(\bfrom\s*|\bimport\s*\(\s*)(['"])(\.[^'"]*)\2/g,
        (_all, prefix, quote, spec) =>
            `${prefix}${quote}${resolveJsSpecifier(spec, path.dirname(outFile))}${quote}`
    )
}

/** 根 index.d.ts：把 './AutoData' 之类指向各目录 d.type 下的声明 */
function rewriteRootDts(code) {
    return code.replace(
        /(\bfrom\s*|\bimport\s*\(\s*)(['"])(\.[^'"]*)\2/g,
        (all, prefix, quote, spec) => {
            const parts = spec.replace(/^\.\//, '').split('/')
            const top = parts[0]
            if (!TOP_DIRS.includes(top)) return all
            const next = './' + [top, 'd.type', ...parts.slice(1)].join('/')
            return `${prefix}${quote}${next}${quote}`
        }
    )
}

/** 生成类型声明：顶层目录的 d.ts 收进 <目录>/d.type，根入口 index.d.ts 留在根 */
function emitTypesForJs() {
    const read = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile)
    if (read.error) throw new Error('读取 tsconfig.json 失败')
    const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, root)
    const tmpDir = path.join(outDir, '.dts-tmp')
    const program = ts.createProgram(parsed.fileNames, {
        ...parsed.options,
        noEmit: false,
        declaration: true,
        declarationMap: false,
        emitDeclarationOnly: true,
        outDir: tmpDir,
        rootDir: root
    })

    let emitted = 0
    for (const sourceFile of program.getSourceFiles()) {
        if (sourceFile.isDeclarationFile) continue
        const rel = path.relative(root, sourceFile.fileName)
        if (rel.startsWith('..') || path.isAbsolute(rel)) continue

        program.emit(
            sourceFile,
            (fileName, data) => {
                if (!fileName.endsWith('.d.ts')) return
                const relDts = path.relative(tmpDir, fileName)
                const segments = relDts.split(path.sep)
                const isRootEntry = segments.length === 1 && segments[0] === 'index.d.ts'
                const target = isRootEntry
                    ? path.join(outDir, 'index.d.ts')
                    : path.join(outDir, segments[0], 'd.type', ...segments.slice(1))
                mkdirSync(path.dirname(target), { recursive: true })
                writeFileSync(target, isRootEntry ? rewriteRootDts(data) : data, 'utf8')
                emitted += 1
            },
            undefined,
            true
        )
    }
    rmSync(tmpDir, { recursive: true, force: true })
    return emitted
}

function buildJs(sources) {
    // 第一遍：ts → js（原样保留相对导入）
    for (const file of sources) {
        const rel = path.relative(root, file).replace(/\.ts$/, '.js')
        const outFile = path.join(outDir, rel)
        mkdirSync(path.dirname(outFile), { recursive: true })
        const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
            fileName: file,
            compilerOptions: {
                target: ts.ScriptTarget.ES2022,
                module: ts.ModuleKind.ESNext,
                useDefineForClassFields: true
            }
        })
        writeFileSync(outFile, outputText, 'utf8')
    }

    // 第二遍：所有 js 落盘后再补全导入后缀
    for (const file of sources) {
        const rel = path.relative(root, file).replace(/\.ts$/, '.js')
        const outFile = path.join(outDir, rel)
        writeFileSync(outFile, rewriteRelativeSpecifiers(readFileSync(outFile, 'utf8'), outFile), 'utf8')
    }

    const emitted = emitTypesForJs()
    writePackage(
        ['index.js', 'index.d.ts', ...TOP_DIRS, 'docs', 'README.md'],
        './index.js',
        './index.d.ts'
    )
    console.log(`[clay] js 完成：${sources.length} 个 js + ${emitted} 个 d.ts → ${outDir}`)
}

function buildTs(sources) {
    for (const file of sources) {
        const rel = path.relative(root, file)
        const target = path.join(outDir, rel)
        mkdirSync(path.dirname(target), { recursive: true })
        writeFileSync(target, readFileSync(file), 'utf8')
    }
    writePackage(['index.ts', ...TOP_DIRS, 'docs', 'README.md'], './index.ts', './index.ts')
    console.log(`[clay] ts 完成：${sources.length} 个 .ts → ${outDir}`)
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
copyShared()

const sources = collectSources()
if (mode === 'js') buildJs(sources)
else buildTs(sources)
