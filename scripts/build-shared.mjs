/**
 * ClayEngine 共享构建辅助模块
 *
 * 统一 rollup.config.js（npm 形态）与 scripts/build.mjs（js / ts 形态）之间
 * 真正重叠的元信息读取、路径解析、公共文件拷贝、package.json 生成与 .d.ts 发射逻辑；
 * Rollup 打包混淆与单文件 JS/TS 产出各自的专属职责仍保留在各自入口文件中。
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** 参与构建的顶层源码目录（仅列出仓库实际存在的目录时通过 getExistingTopDirs() 过滤） */
export const TOP_DIRS = ['AutoData', 'CSSAssembler', 'CompBuilder', 'Public', 'WebDom']

export function getExistingTopDirs(rootDir = ROOT_DIR) {
    return TOP_DIRS.filter((dir) => existsSync(path.join(rootDir, dir)))
}

/** 共享单文件 TypeScript 转译选项 */
export const TRANSPILE_OPTIONS = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    useDefineForClassFields: true
}

/** 从根 package.json 动态读取包元信息（单一版本来源，杜绝硬编码版本号） */
export function readRootPackage(rootDir = ROOT_DIR) {
    const pkgPath = path.join(rootDir, 'package.json')
    const raw = JSON.parse(readFileSync(pkgPath, 'utf8'))
    if (!raw.version || typeof raw.version !== 'string') {
        throw new Error(`[clay] 根 package.json 缺少有效的 version 字段: ${pkgPath}`)
    }
    return raw
}

/** 解析 Source Map 开关：true（默认 linked）/ 'hidden' / false */
export function resolveSourceMapMode(defaultMode = true) {
    const raw = process.env.CLAY_SOURCEMAP
    if (raw === undefined || raw === '') return defaultMode
    const v = raw.trim().toLowerCase()
    if (v === 'false' || v === '0' || v === 'off' || v === 'none') return false
    if (v === 'hidden') return 'hidden'
    if (v === 'inline') return 'inline'
    if (v === 'true' || v === '1' || v === 'linked') return true
    return defaultMode
}

/**
 * 解析相对导入对应的 TypeScript 源文件绝对路径
 * 支持：`.js → .ts`、省略扩展名、目录 `index.ts` 三种写法
 */
export function resolveTsSource(specifier, importerFile) {
    if (!importerFile || !specifier.startsWith('.')) return null
    const base = path.resolve(path.dirname(importerFile), specifier)
    const candidates = []
    if (base.endsWith('.js')) {
        candidates.push(base.slice(0, -3) + '.ts')
    } else if (base.endsWith('.ts')) {
        candidates.push(base)
    }
    candidates.push(base + '.ts', path.join(base, 'index.ts'))
    for (const file of candidates) {
        if (existsSync(file)) return file
    }
    return null
}

/**
 * 将相对导入路径转为运行时可解析的 `.js` / `/index.js`  specifier（基于源 .ts 文件定位）
 */
export function resolveJsImportSpecifier(specifier, sourceFile) {
    if (!specifier.startsWith('.')) return specifier
    if (specifier.endsWith('.js')) return specifier
    const targetTs = resolveTsSource(specifier, sourceFile)
    if (!targetTs) return specifier
    const base = path.resolve(path.dirname(sourceFile), specifier)
    if (targetTs === base + '.ts') return `${specifier}.js`
    if (targetTs === path.join(base, 'index.ts')) {
        return `${specifier.replace(/\/$/, '')}/index.js`
    }
    const rel = path.relative(path.dirname(sourceFile), targetTs).split(path.sep).join('/').replace(/\.ts$/, '.js')
    return rel.startsWith('.') ? rel : `./${rel}`
}

/** 拷贝公共文档文件：README.md + docs/ */
export function copySharedDocs(outDir, rootDir = ROOT_DIR) {
    cpSync(path.join(rootDir, 'README.md'), path.join(outDir, 'README.md'))
    cpSync(path.join(rootDir, 'docs'), path.join(outDir, 'docs'), { recursive: true })
}

/** 基于根 package.json 生成产物 package.json（自动同步 version / name / description） */
export function writeDistPackage(outDir, { files, entry, types, exports: exportsMap }, rootDir = ROOT_DIR) {
    const rootPkg = readRootPackage(rootDir)
    const pkg = {
        name: rootPkg.name || 'clay-engine',
        version: rootPkg.version,
        type: 'module',
        description: rootPkg.description || '',
        main: entry,
        module: entry,
        types,
        exports: exportsMap ?? { '.': { types, import: entry } },
        files
    }
    for (const field of ['license', 'author', 'repository', 'keywords']) {
        if (rootPkg[field] !== undefined) pkg[field] = rootPkg[field]
    }
    writeFileSync(path.join(outDir, 'package.json'), `${JSON.stringify(pkg, null, 4)}\n`, 'utf8')
    return pkg
}

/**
 * 统一读取 tsconfig.json 并按需镜像输出 `.d.ts` 声明文件
 * @param {string} outDir 目标目录
 * @param {{ rootDir?: string, mapFile?: (relDts: string, content: string) => { target: string, content: string } }} [options]
 */
export function emitDeclarations(outDir, options = {}) {
    const rootDir = options.rootDir ?? ROOT_DIR
    const read = ts.readConfigFile(path.join(rootDir, 'tsconfig.json'), ts.sys.readFile)
    if (read.error) throw new Error('[clay] 读取 tsconfig.json 失败')
    const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, rootDir)

    const tmpDir = options.mapFile ? path.join(outDir, '.dts-tmp') : outDir
    const program = ts.createProgram(parsed.fileNames, {
        ...parsed.options,
        noEmit: false,
        declaration: true,
        declarationMap: false,
        emitDeclarationOnly: true,
        outDir: tmpDir,
        rootDir
    })

    let emitted = 0
    for (const sourceFile of program.getSourceFiles()) {
        if (sourceFile.isDeclarationFile) continue
        const rel = path.relative(rootDir, sourceFile.fileName)
        if (rel.startsWith('..') || path.isAbsolute(rel)) continue

        program.emit(
            sourceFile,
            (fileName, data) => {
                if (!fileName.endsWith('.d.ts')) return
                if (options.mapFile) {
                    const relDts = path.relative(tmpDir, fileName)
                    const mapped = options.mapFile(relDts, data)
                    mkdirSync(path.dirname(mapped.target), { recursive: true })
                    writeFileSync(mapped.target, mapped.content, 'utf8')
                } else {
                    mkdirSync(path.dirname(fileName), { recursive: true })
                    writeFileSync(fileName, data, 'utf8')
                }
                emitted += 1
            },
            undefined,
            true
        )
    }

    if (options.mapFile) {
        rmSync(tmpDir, { recursive: true, force: true })
    }
    return emitted
}
