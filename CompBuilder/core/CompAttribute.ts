import { ABCNode, HTMLAttributes, HTMLSlots } from './NodeAttribute';

export type ConstructorOf<T> = abstract new (...args: any[]) => T;
export type ValueFactory<T> = () => T;

export type DefinedField<T> = FieldDef<T> & ExtraFieldConfig<T>;

export type EmitSource<
    E extends Record<string, (...args: any[]) => any> = Record<string, (...args: any[]) => any>,
> =
    | Array<keyof E & string>
    | string[]
    | ((...args: any[]) => void)
    | SetupContext<E>['emit'];

export type SetupSource<
    P extends Record<string, any> = Record<string, any>,
    E extends Record<string, (...args: any[]) => any> = Record<string, (...args: any[]) => any>,
> = LogicComponent<P, E>['setup'] | (() => ABCNode) | ABCNode;

/**
 * 组件属性额外配置
 * - {@link formatter} 属性值格式化函数
 */
export interface ExtraFieldConfig<T> {
    formatter?: (value: T) => T;
}

/**
 * 组件属性定义
 * - {@link type} 属性类型
 * - {@link required} 是否必填
 * - {@link default} 默认值
 * - {@link validator} 属性值校验函数
 * - {@link formatter} 属性值格式化函数
 */
export interface FieldDef<T, D = T> {
    type?: ConstructorOf<T> | Array<ConstructorOf<T>>;
    required?: boolean;
    default?: D | ValueFactory<D>;
    validator?: (value: unknown) => boolean;
    formatter?: (value: T) => T;
}

/**
 * 组件属性选项
 * - {@link defaultVal} 默认值
 * - {@link required} 是否必填
 * - {@link validator} 属性值校验函数
 * - {@link formatter} 属性值格式化函数
 */
export interface FieldOptions<T> {
    defaultVal?: T | ValueFactory<T>;
    required?: boolean;
    validator?: (value: unknown) => boolean;
    formatter?: (value: T) => T;
}

/**
 * 创建组件属性定义
 * @param ctor 属性类型构造函数
 * @param options 属性选项
 * @returns 组件属性定义
 */
export function createFieldDef<T>(
    ctor: ConstructorOf<T>,
    options: FieldOptions<T> = {},
): DefinedField<T> {
    const {
        defaultVal,
        required = false,
        validator,
        formatter,
    } = options;

    return {
        type: ctor,
        required,
        ...(defaultVal !== undefined ? { default: defaultVal } : {}),
        ...(validator ? { validator } : {}),
        ...(formatter ? { formatter } : {}),
    };
}

/**
 * 组件运行时上下文（独立于具体渲染引擎）
 * - {@link emit} 组件事件发射器
 * - {@link expose} 暴露组件属性
 * - {@link attrs} 组件属性
 * - {@link slots} 组件插槽
 */
export interface SetupContext<
    E extends Record<string, (...args: any[]) => any> = Record<string, (...args: any[]) => any>,
> {
    emit: <K extends keyof E>(event: K, ...args: Parameters<E[K]>) => void;
    expose: (exposed?: Record<string, any>) => void;
    attrs: HTMLAttributes;
    slots: HTMLSlots;
}

/**
 * 模板组件接口
 * - {@link render} 组件渲染函数
 */
export interface TempleteComponent {
    render(): ABCNode;
}

/**
 * 逻辑组件接口
 * - {@link setup} 组件 setup 函数
 * - {@link emit} 组件事件发射器
 */
export interface LogicComponent<
    P extends Record<string, any> = Record<string, any>,
    E extends Record<string, (...args: any[]) => any> = Record<string, (...args: any[]) => any>,
> {
    setup: (
        props: P,
        ctx: SetupContext<E>,
    ) => (() => ABCNode) | ABCNode;
    emit?: string[] | ((...args: any[]) => void) | SetupContext<E>['emit'];
}

/**
 * 命令组件接口
 * - {@link mount} 挂载组件到指定 host 元素
 */
export interface CommandComponent<T extends any[] = any[]> {
    mount(host?: HTMLElement, ...options: T): () => void;
}

/**
 * 组件描述结构（仅描述，不包含挂载/渲染实现）
 * - {@link name} 组件名称
 * - {@link props} 组件属性
 * - {@link emits} 组件事件
 * - {@link directives} 组件指令
 * - {@link node} 组件节点
 * - {@link render} 组件渲染函数
 * - {@link setup} 组件 setup 函数
 * - {@link rawEmits} 原始事件源
 * - {@link rawSetup} 原始 setup 函数
 */
export interface ComponentDescriptor<
    P extends Record<string, any> = Record<string, any>,
    E extends Record<string, (...args: any[]) => any> = Record<string, (...args: any[]) => any>,
> {
    name: string;
    props: Record<string, DefinedField<any>>;
    emits: Array<keyof E & string>;
    directives: Record<string, unknown>;
    node?: ABCNode;
    render?: TempleteComponent['render'];
    setup?: LogicComponent<P, E>['setup'];
    rawEmits?: EmitSource<E>;
    rawSetup?: SetupSource<P, E>;
}

/**
 * 组件构建器契约
 * - {@link setName} 设置组件名称
 * - {@link setProps} 设置组件属性
 * - {@link setEmits} 设置组件事件
 * - {@link setDirectives} 设置组件指令
 * - {@link setNode} 设置组件节点
 * - {@link setRender} 设置组件渲染函数
 * - {@link setSetup} 设置组件 setup 函数
 * - {@link build} 构建组件
 */
export interface ComponentBuilderContract<
    P extends Record<string, any> = Record<string, any>,
    E extends Record<string, (...args: any[]) => any> = Record<string, (...args: any[]) => any>,
> {
    setName(name: string): this;
    setProps(props: Record<string, DefinedField<any>>): this;
    setEmits(emits: EmitSource<E>): this;
    setDirectives(directives: Record<string, unknown>): this;
    setNode(node: ABCNode): this;
    setSetup(setup: SetupSource<P, E>): this;
    build(): ComponentDescriptor<P, E>;
}