/**
 * 显式所有权：不用轮询 DOM，也不依赖 GC/FinalizationRegistry 自动释放样式。
 *
 * 注意：调用 format() / formatTree() 返回的 Owned<T> 不会因 JS 引用被丢弃而自动释放；
 * 必须显式调用 owned.release() / releaseStyle(owned)，或在 loadStyle(fn) / StyleScope
 * 内部创建以随父作用域统一回收。开发期可通过 setStyleDevWarnings(true) 启用泄漏与重复释放诊断。
 */
export interface Resource { refs: number; pinned: boolean; drop(): void }
export type Owned<T> = T & { release(): void };

const releases = new WeakMap<object, () => void>();
const scopes = new WeakMap<object, StyleScope>();

let devWarningsEnabled = false;
let devWarnReporter: (message: string) => void = (msg) => {
  if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn(msg);
};
let leakRegistry: FinalizationRegistry<string> | undefined;

function getLeakRegistry(): FinalizationRegistry<string> | undefined {
  if (!devWarningsEnabled || typeof FinalizationRegistry === 'undefined') return undefined;
  if (!leakRegistry) {
    leakRegistry = new FinalizationRegistry<string>((label) => {
      if (devWarningsEnabled) {
        devWarnReporter(
          `[CSSAssembler] 检测到未显式释放的独立 Owned 样式句柄（${label}）已被 GC 回收。` +
          `Owned 采用显式引用计数，不会自动从 StyleBucket 移除；请保留句柄并在卸载时调用 .release()，或置于 loadStyle(fn) 作用域内管理。`
        );
      }
    });
  }
  return leakRegistry;
}

/** 开关开发期生命周期警告（默认关闭，生产环境零开销）。 */
export function setStyleDevWarnings(enabled: boolean, reporter?: (message: string) => void): void {
  devWarningsEnabled = Boolean(enabled);
  if (reporter) devWarnReporter = reporter;
  else if (!enabled) {
    devWarnReporter = (msg) => {
      if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn(msg);
    };
  }
}

/** 查询当前是否已开启开发期生命周期警告。 */
export function getStyleDevWarnings(): boolean {
  return devWarningsEnabled;
}

/** 释放由 format() / formatTree() / FormatKeyframe() 等返回的 Owned 句柄（幂等）。 */
export function releaseStyle(result: object): void {
  releases.get(result)?.();
}

/** 查询指定 Owned 句柄是否已被释放；非 Owned 对象返回 false。 */
export function isStyleReleased(result: object): boolean {
  const scope = scopes.get(result);
  return scope ? scope.closed : false;
}

export class StyleScope {
  readonly #resources = new Set<Resource>();
  readonly #children = new Set<StyleScope>();
  #closed = false;
  #token: object | undefined;
  constructor(
    private readonly switchTo: <T>(scope: StyleScope, fn: () => T) => T,
    private readonly batch: <T>(fn: () => T) => T,
    private readonly parent?: StyleScope
  ) {
    if (parent) parent.#add(this);
  }
  get closed(): boolean { return this.#closed; }
  get isStandalone(): boolean { return !this.parent; }
  #add(child: StyleScope): void { this.#children.add(child); }
  #del(child: StyleScope): void { this.#children.delete(child); }
  /** @internal 供 owned() 在开发诊断模式下绑定 GC 令牌 */
  trackToken(token: object): void { this.#token = token; }
  run<T>(fn: () => T): T {
    if (this.#closed) throw new Error('样式作用域已释放');
    return this.switchTo(this, fn);
  }
  hold(resource: Resource): void {
    if (this.#closed) throw new Error('样式作用域已释放，无法继续持有资源');
    if (!this.#resources.has(resource)) { this.#resources.add(resource); resource.refs++; }
  }
  dispose(): void {
    if (this.#closed) {
      if (devWarningsEnabled) {
        devWarnReporter('[CSSAssembler] 检测到对已释放的 Owned / StyleScope 重复调用 release()/dispose()（已幂等忽略）。');
      }
      return;
    }
    this.#closed = true;
    if (this.#token) {
      leakRegistry?.unregister(this.#token);
      this.#token = undefined;
    }
    if (this.parent) this.parent.#del(this);
    this.batch(() => {
      for (const c of this.#children) c.dispose();
      for (const e of this.#resources) if (--e.refs === 0 && !e.pinned) e.drop();
      this.#resources.clear();
      this.#children.clear();
    });
  }
}

export function owned<T extends object>(scope: StyleScope, value: T, label = 'anonymous'): Owned<T> {
  const release = () => scope.dispose();
  releases.set(value, release);
  scopes.set(value, scope);
  Object.defineProperty(value, 'release', { value: release, enumerable: false });
  if (devWarningsEnabled && scope.isStandalone) {
    const reg = getLeakRegistry();
    if (reg) {
      const token = {};
      scope.trackToken(token);
      reg.register(value, label, token);
    }
  }
  return value as Owned<T>;
}
