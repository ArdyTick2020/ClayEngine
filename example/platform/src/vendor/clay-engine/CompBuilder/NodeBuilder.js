export class NodeBuilder {
    tag = 'div';
    key = undefined;
    attrs = {};
    events = {};
    extraProps = {};
    children = undefined;
    slots = {};
    setTag(tag) {
        this.tag = tag;
        return this;
    }
    setKey(key) {
        this.key = key;
        return this;
    }
    setHTMLParams(params) {
        this.attrs = { ...this.attrs, ...params };
        return this;
    }
    setHTMLEvents(events) {
        this.events = { ...this.events, ...events };
        return this;
    }
    setExtraParams(params) {
        this.extraProps = { ...this.extraProps, ...params };
        return this;
    }
    setChildren(children) {
        this.children = children;
        return this;
    }
    setSlots(slots) {
        this.slots = { ...this.slots, ...slots };
        return this;
    }
    build() {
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
//# sourceMappingURL=NodeBuilder.js.map
