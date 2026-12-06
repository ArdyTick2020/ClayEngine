import { ComponentBuilderContract, ComponentDescriptor, DefinedField, EmitSource, SetupSource } from './core/CompAttribute';
import { ABCNode } from './core/NodeAttribute';
export declare class ComponentBuilder<P extends Record<string, any> = Record<string, any>, E extends Record<string, (...args: any[]) => any> = Record<string, (...args: any[]) => any>> implements ComponentBuilderContract<P, E> {
    private name;
    private props;
    private emitSource;
    private directives;
    private node;
    private setupSource;
    constructor();
    constructor(descriptor: Partial<ComponentDescriptor<P, E>>);
    setName(name: string): this;
    setProps(props: Record<string, DefinedField<any>>): this;
    setEmits(emits: EmitSource<E>): this;
    setEmit(emit: EmitSource<E>): this;
    setDirectives(directives: Record<string, unknown>): this;
    setNode(node: ABCNode): this;
    setSetup(setup: SetupSource<P, E>): this;
    build(): ComponentDescriptor<P, E>;
}
