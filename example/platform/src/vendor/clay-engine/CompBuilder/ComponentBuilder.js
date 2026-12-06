export class ComponentBuilder {
    name = '';
    props = {};
    emitSource = [];
    directives = {};
    node = undefined;
    setupSource = undefined;
    constructor(descriptor) {
        if (descriptor) {
            this.name = descriptor.name ?? '';
            this.props = descriptor.props ? { ...descriptor.props } : {};
            const rawEmits = descriptor.rawEmits ?? descriptor.emits ?? [];
            this.emitSource = Array.isArray(rawEmits) ? [...rawEmits] : rawEmits;
            this.directives = descriptor.directives ? { ...descriptor.directives } : {};
            this.node = descriptor.node;
            this.setupSource = descriptor.rawSetup ?? descriptor.setup;
        }
    }
    /// 设置组件名称
    setName(name) {
        this.name = name;
        return this;
    }
    /// 设置组件属性
    setProps(props) {
        this.props = { ...this.props, ...props };
        return this;
    }
    /// 接收事件名数组或 logic.emit 引用
    setEmits(emits) {
        this.emitSource = Array.isArray(emits) ? [...emits] : emits;
        return this;
    }
    /// 兼容单数写法，直接委托给 setEmits
    setEmit(emit) {
        return this.setEmits(emit);
    }
    /// 设置组件指令
    setDirectives(directives) {
        this.directives = { ...this.directives, ...directives };
        return this;
    }
    /// 仅接受单节点/节点树描述 ABCNode 
    setNode(node) {
        this.node = node;
        return this;
    }
    /// 直接接收瞬时传入的 logic.setup / ABCNode，不包懒加载
    setSetup(setup) {
        this.setupSource = setup;
        return this;
    }
    /// 构建组件
    build() {
        const normalizedEmits = Array.isArray(this.emitSource)
            ? [...this.emitSource]
            : [];
        const resolvedNode = this.node ??
            (this.setupSource !== undefined && typeof this.setupSource !== 'function'
                ? this.setupSource
                : undefined);
        const resolvedSetup = typeof this.setupSource === 'function'
            ? this.setupSource
            : undefined;
        return {
            name: this.name,
            props: { ...this.props },
            emits: normalizedEmits,
            directives: { ...this.directives },
            ...(resolvedNode !== undefined ? { node: resolvedNode } : {}),
            ...(resolvedSetup !== undefined ? { setup: resolvedSetup } : {}),
            rawEmits: this.emitSource,
            ...(this.setupSource !== undefined ? { rawSetup: this.setupSource } : {}),
        };
    }
}
//# sourceMappingURL=ComponentBuilder.js.map
