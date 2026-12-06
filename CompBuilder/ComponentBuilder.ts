import {
    ComponentBuilderContract,
    ComponentDescriptor,
    DefinedField,
    EmitSource,
    LogicComponent,
    SetupSource,
} from './core/CompAttribute';
import { ABCNode } from './core/NodeAttribute';

export class ComponentBuilder<
    P extends Record<string, any> = Record<string, any>,
    E extends Record<string, (...args: any[]) => any> = Record<string, (...args: any[]) => any>,
> implements ComponentBuilderContract<P, E> {
    private name: string = '';
    private props: Record<string, DefinedField<any>> = {};
    private emitSource: EmitSource<E> = [];
    private directives: Record<string, unknown> = {};
    private node: ABCNode | undefined = undefined;
    private setupSource: SetupSource<P, E> | undefined = undefined;

    constructor();
    constructor(descriptor: Partial<ComponentDescriptor<P, E>>);
    constructor(descriptor?: Partial<ComponentDescriptor<P, E>>) {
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
    public setName(name: string): this {
        this.name = name;
        return this;
    }

    /// 设置组件属性
    public setProps(props: Record<string, DefinedField<any>>): this {
        this.props = { ...this.props, ...props };
        return this;
    }

    /// 接收事件名数组或 logic.emit 引用
    public setEmits(emits: EmitSource<E>): this {
        this.emitSource = Array.isArray(emits) ? [...emits] : emits;
        return this;
    }

    /// 兼容单数写法，直接委托给 setEmits
    public setEmit(emit: EmitSource<E>): this {
        return this.setEmits(emit);
    }

    /// 设置组件指令
    public setDirectives(directives: Record<string, unknown>): this {
        this.directives = { ...this.directives, ...directives };
        return this;
    }

    /// 仅接受单节点/节点树描述 ABCNode 
    public setNode(node: ABCNode): this {
        this.node = node;
        return this;
    }

    /// 直接接收瞬时传入的 logic.setup / ABCNode，不包懒加载
    public setSetup(setup: SetupSource<P, E>): this {
        this.setupSource = setup;
        return this;
    }

    /// 构建组件
    public build(): ComponentDescriptor<P, E> {
        const normalizedEmits: Array<keyof E & string> = Array.isArray(this.emitSource)
            ? ([...this.emitSource] as Array<keyof E & string>)
            : [];

        const resolvedNode =
            this.node ??
            (this.setupSource !== undefined && typeof this.setupSource !== 'function'
                ? this.setupSource
                : undefined);

        const resolvedSetup =
            typeof this.setupSource === 'function'
                ? (this.setupSource as LogicComponent<P, E>['setup'])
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