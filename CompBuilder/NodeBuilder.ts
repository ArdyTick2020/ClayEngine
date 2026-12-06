import {
    ABCNode,
    ChildNodeInput,
    HTMLAttributes,
    HTMLEvents,
    HTMLSlots,
} from './core/NodeAttribute';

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

export class NodeBuilder implements NodeBuilderContract {
    private tag: string = 'div';
    private key: PropertyKey | undefined = undefined;
    private attrs: HTMLAttributes = {};
    private events: HTMLEvents = {};
    private extraProps: Record<string, unknown> = {};
    private children: ChildNodeInput | undefined = undefined;
    private slots: HTMLSlots = {};

    public setTag(tag: string): this {
        this.tag = tag;
        return this;
    }

    public setKey(key: PropertyKey): this {
        this.key = key;
        return this;
    }

    public setHTMLParams(params: HTMLAttributes): this {
        this.attrs = { ...this.attrs, ...params };
        return this;
    }

    public setHTMLEvents(events: HTMLEvents): this {
        this.events = { ...this.events, ...events };
        return this;
    }

    public setExtraParams(params: Record<string, unknown>): this {
        this.extraProps = { ...this.extraProps, ...params };
        return this;
    }

    public setChildren(children: ChildNodeInput): this {
        this.children = children;
        return this;
    }

    public setSlots(slots: HTMLSlots): this {
        this.slots = { ...this.slots, ...slots };
        return this;
    }

    public build(): ABCNode {
        return {
            tag: this.tag,
            ...(this.key !== undefined ? { key: this.key } : {}),
            attrs: { ...this.attrs },
            events: { ...this.events },
            extraProps: { ...this.extraProps },
            ...(this.children !== undefined ? { children: this.children } : {}),
            slots: { ...this.slots },
        };
    }
}