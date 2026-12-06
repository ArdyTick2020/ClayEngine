/** 显式所有权：不用轮询 DOM，也不依赖 GC/FinalizationRegistry 何时执行。 */
export interface Resource { refs: number; pinned: boolean; drop(): void }
export type Owned<T> = T & { release(): void };
const releases = new WeakMap<object, () => void>();
export function releaseStyle(result: object): void { releases.get(result)?.(); }
export class StyleScope {
  readonly #resources = new Set<Resource>();
  readonly #children = new Set<StyleScope>();
  #closed = false;
  constructor(private readonly switchTo: <T>(scope: StyleScope, fn: () => T) => T,
    private readonly batch: <T>(fn: () => T) => T, private readonly parent?: StyleScope) { if (parent) parent.#add(this); }
  #add(child: StyleScope): void { this.#children.add(child); }
  #del(child: StyleScope): void { this.#children.delete(child); }
  run<T>(fn: () => T): T {
    if (this.#closed) throw new Error('样式作用域已释放');
    return this.switchTo(this, fn);
  }
  hold(resource: Resource): void {
    if (!this.#resources.has(resource)) { this.#resources.add(resource); resource.refs++; }
  }
  dispose(): void {
    if (this.#closed) return;
    this.#closed = true;
    if (this.parent) this.parent.#del(this);
    this.batch(() => {
      for (const c of this.#children) c.dispose();
      for (const e of this.#resources) if (--e.refs === 0 && !e.pinned) e.drop();
      this.#resources.clear(); this.#children.clear();
    });
  }
}
export function owned<T extends object>(scope: StyleScope, value: T): Owned<T> {
  const release = () => scope.dispose();
  releases.set(value, release); Object.defineProperty(value, 'release', {value: release, enumerable: false});
  return value as Owned<T>;
}
