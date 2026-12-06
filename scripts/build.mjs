/**
 * ClayEngine 构建脚本（js / ts 两种形态）
 *
 *   node scripts/build.mjs js   → .target/clay-engine-js
 *   node scripts/build.mjs ts   → .target/clay-engine-ts
 *
 * npm 形态由 `rollup -c` 输出到 .target/clay-engine-npm
 *
 * js：保持源码目录结构，把 ts 转成 js + 精确对应的 .js.map（单遍 AST 补全相对导入后缀）；
 *     类型声明统一收进各顶层目录的 d.type，根目录保留 index.js + index.d.ts。
 *     可通过环境变量 CLAY_SOURCEMAP=true|hidden|inline|false 控制 Source Map 形态（默认 true，独立 .js.map）。
 * ts：最小运行集，只拷 .ts 源码（不含 rollup 配置、tsconfig 等构建工具）。
 *
 * 三种产物都会带上 README.md 与 docs/，版本号自动同步自根 package.json。
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import {
    ROOT_DIR,
    TOP_DIRS,
    TRANSPILE_OPTIONS,
    copySharedDocs,
    emitDeclarations,
    getExistingTopDirs,
    resolveJsImportSpecifier,
    resolveSourceMapMode,
    writeDistPackage
} from './build-shared.mjs'

const mode = process.argv[2]

if (mode !== 'js' && mode !== 'ts') {
    console.error('用法: node scripts/build.mjs <js|ts>')
    process.exit(1)
}

const outDir = path.join(ROOT_DIR, '.target', `clay-engine-${mode}`)

/** 收集参与构建的 .ts 源码（排除 .d.ts、node_modules 与产物目录） */
function collectSources(dir = ROOT_DIR) {
    const files = []
    for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name === 'clay-engine' || name === '.target' || name === '.git') continue
        const full = path.join(dir, name)
        if (statSync(full).isDirectory()) {
            if (dir === ROOT_DIR && !TOP_DIRS.includes(name)) continue
            files.push(...collectSources(full))
        } else if (name.endsWith('.ts') && !name.endsWith('.d.ts')) {
            files.push(full)
        }
    }
    return files
}

/**
 * TypeScript after-transformer：在单遍转译中直接把相对导入补全为 `.js` / `/index.js`，
 * 确保同步生成的 Source Map 行列映射与最终 JS 文件精确一致（不会被二次正则替换破坏）。
 */
function createRewriteSpecifiersTransformer(sourceFilePath) {
    return (context) => {
        const { factory } = context
        const visit = (node) => {
            if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
                const next = resolveJsImportSpecifier(node.moduleSpecifier.text, sourceFilePath)
                if (next !== node.moduleSpecifier.text) {
                    return factory.updateImportDeclaration(
                        node,
                        node.modifiers,
                        node.importClause,
                        factory.createStringLiteral(next),
                        node.attributes
                    )
                }
            } else if (
                ts.isExportDeclaration(node) &&
                node.moduleSpecifier &&
                ts.isStringLiteral(node.moduleSpecifier)
            ) {
                const next = resolveJsImportSpecifier(node.moduleSpecifier.text, sourceFilePath)
                if (next !== node.moduleSpecifier.text) {
                    return factory.updateExportDeclaration(
                        node,
                        node.modifiers,
                        node.isTypeOnly,
                        node.exportClause,
                        factory.createStringLiteral(next),
                        node.attributes
                    )
                }
            } else if (
                ts.isCallExpression(node) &&
                node.expression.kind === ts.SyntaxKind.ImportKeyword &&
                node.arguments.length === 1 &&
                ts.isStringLiteral(node.arguments[0])
            ) {
                const next = resolveJsImportSpecifier(node.arguments[0].text, sourceFilePath)
                if (next !== node.arguments[0].text) {
                    return factory.updateCallExpression(
                        node,
                        node.expression,
                        node.typeArguments,
                        [factory.createStringLiteral(next)]
                    )
                }
            }
            return ts.visitEachChild(node, visit, context)
        }
        return (sf) => ts.visitNode(sf, visit)
    }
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

function buildSubpathExports(topDirs, ext) {
    const exportsMap = {
        '.': {
            types: ext === 'js' ? './index.d.ts' : './index.ts',
            import: `./index.${ext}`
        }
    }
    for (const dir of topDirs) {
        if (dir !== 'Public') {
            exportsMap[`./${dir}`] = {
                types: ext === 'js' ? `./${dir}/d.type/index.d.ts` : `./${dir}/index.ts`,
                import: `./${dir}/index.${ext}`
            }
        }
        exportsMap[`./${dir}/*`] = `./${dir}/*`
    }
    return exportsMap
}

function buildJs(sources) {
    const sourceMapMode = resolveSourceMapMode(true)
    const wantMap = sourceMapMode !== false
    const wantInline = sourceMapMode === 'inline'
    let mapsEmitted = 0

    for (const file of sources) {
        const rel = path.relative(ROOT_DIR, file).replace(/\.ts$/, '.js')
        const outFile = path.join(outDir, rel)
        const outFileDir = path.dirname(outFile)
        mkdirSync(outFileDir, { recursive: true })

        const sourceCode = readFileSync(file, 'utf8')
        const { outputText, sourceMapText } = ts.transpileModule(sourceCode, {
            fileName: file,
            compilerOptions: {
                ...TRANSPILE_OPTIONS,
                sourceMap: wantMap && !wantInline,
                inlineSourceMap: wantInline,
                inlineSources: wantInline
            },
            transformers: {
                after: [createRewriteSpecifiersTransformer(file)]
            }
        })

        let finalCode = outputText
        if (sourceMapText && wantMap && !wantInline) {
            const mapObj = JSON.parse(sourceMapText)
            const mapFileName = `${path.basename(outFile)}.map`
            // 统一将 sources 规范化为相对于输出 .js 文件指向原始 .ts 源码的 POSIX 路径
            mapObj.file = path.basename(outFile)
            mapObj.sources = [path.relative(outFileDir, file).split(path.sep).join('/')]
            writeFileSync(`${outFile}.map`, JSON.stringify(mapObj), 'utf8')
            mapsEmitted += 1

            if (sourceMapMode === 'hidden') {
                finalCode = finalCode.replace(/\n?\/\/# sourceMappingURL=.*$/m, '\n')
            } else if (!finalCode.includes('//# sourceMappingURL=')) {
                finalCode += `\n//# sourceMappingURL=${mapFileName}\n`
            } else {
                finalCode = finalCode.replace(
                    /\/\/# sourceMappingURL=.*$/m,
                    `//# sourceMappingURL=${mapFileName}`
                )
                if (!finalCode.endsWith('\n')) finalCode += '\n'
            }
        }

        writeFileSync(outFile, finalCode, 'utf8')
    }

    const emitted = emitDeclarations(outDir, {
        mapFile: (relDts, data) => {
            const segments = relDts.split(path.sep)
            const isRootEntry = segments.length === 1 && segments[0] === 'index.d.ts'
            const target = isRootEntry
                ? path.join(outDir, 'index.d.ts')
                : path.join(outDir, segments[0], 'd.type', ...segments.slice(1))
            return { target, content: isRootEntry ? rewriteRootDts(data) : data }
        }
    })

    const activeDirs = getExistingTopDirs()
    const pkg = writeDistPackage(outDir, {
        files: ['index.js', 'index.js.map', 'index.d.ts', ...activeDirs, 'docs', 'README.md'],
        entry: './index.js',
        types: './index.d.ts',
        exports: buildSubpathExports(activeDirs, 'js')
    })

    const mapInfo = wantInline ? ' + inline maps' : wantMap ? ` + ${mapsEmitted} 个 .js.map (${sourceMapMode === 'hidden' ? 'hidden' : 'linked'})` : ''
    console.log(`[clay] js v${pkg.version} 完成：${sources.length} 个 js${mapInfo} + ${emitted} 个 d.ts → ${outDir}`)
}

function buildTs(sources) {
    for (const file of sources) {
        const rel = path.relative(ROOT_DIR, file)
        const target = path.join(outDir, rel)
        mkdirSync(path.dirname(target), { recursive: true })
        writeFileSync(target, readFileSync(file), 'utf8')
    }
    const activeDirs = getExistingTopDirs()
    const pkg = writeDistPackage(outDir, {
        files: ['index.ts', ...activeDirs, 'docs', 'README.md'],
        entry: './index.ts',
        types: './index.ts',
        exports: buildSubpathExports(activeDirs, 'ts')
    })
    console.log(`[clay] ts v${pkg.version} 完成：${sources.length} 个 .ts → ${outDir}`)
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
copySharedDocs(outDir)

const sources = collectSources()
if (mode === 'js') buildJs(sources)
else buildTs(sources)
