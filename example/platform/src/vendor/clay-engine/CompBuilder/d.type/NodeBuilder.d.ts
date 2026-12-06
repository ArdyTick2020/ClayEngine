import { ABCNode, ChildNodeInput, HTMLAttributes, HTMLEvents, HTMLSlots } from './core/NodeAttribute';
/**
 * 单节点构建器接口
 * - {@link setTag} 设置节点标签名
 * - {@link setKey} 设置节点唯一标识（可选）
 * - {@link setHTMLParams} 设置 HTML 全局属性
 * - {@link setHTMLEvents} 设置事件处理函数
 * - {@link setExtraParams} 设置额外属性（如自定义属性）
 * - {@link setChildren} 设置直接子节点
 * - {@link setSlots} 设置插槽内容
 * - {@link build} 构建节点
 */
export interface NodeBuilderContract {
    setTag(tag: string): this;
    setKey(key: PropertyKey): this;
    setHTMLParams(params: HTMLAttributes): this;
    setHTMLEvents(events: HTMLEvents): this;
    setExtraParams(params: Record<string, unknown>): this;
    setChildren(children: ChildNodeInput): this;
    setSlots(slots: HTMLSlots): this;
    build(): ABCNode;
}
export declare class NodeBuilder implements NodeBuilderContract {
    private tag;
    private key;
    private attrs;
    private events;
    private extraProps;
    private children;
    private slots;
    setTag(tag: string): this;
    setKey(key: PropertyKey): this;
    setHTMLParams(params: HTMLAttributes): this;
    setHTMLEvents(events: HTMLEvents): this;
    setExtraParams(params: Record<string, unknown>): this;
    setChildren(children: ChildNodeInput): this;
    setSlots(slots: HTMLSlots): this;
    build(): ABCNode;
}
