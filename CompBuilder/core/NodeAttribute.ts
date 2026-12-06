export type Booleanish = boolean | 'true' | 'false';
export type Numberish = number | `${number}`;

export type StyleObject = Record<string, string | number | undefined>;
export type StyleValue = string | StyleObject | Array<string | StyleObject | undefined>;

export type ClassObject = Record<string, boolean | undefined | null>;
export type ClassValue = string | ClassObject | Array<string | ClassObject | undefined | null>;

export type ChildAtom = ABCNode | Node | string | number | boolean | null | undefined;
export type ChildArray = Array<ChildAtom | ChildArray>;
export type ChildNodeValue = ChildAtom | ChildArray;
export type ChildNodeInput = ChildNodeValue | ChildFactory;

export type ChildFactory<Args extends any[] = any[]> = (...args: Args) => ChildNodeInput;
export type SlotRenderer<Args extends any[] = any[]> = (...args: Args) => ChildNodeValue;
export type SlotContent<Args extends any[] = any[]> = ChildNodeValue | SlotRenderer<Args>;

/// 通用 HTML 全局属性（对应 HTMLElement / Element 常见全局属性与无障碍属性）
export interface HTMLAttributes {
    id?: string;
    class?: ClassValue;
    style?: StyleValue;
    title?: string;
    lang?: string;
    dir?: 'ltr' | 'rtl' | 'auto' | (string & {});
    hidden?: Booleanish | '' | 'hidden' | 'until-found';
    inert?: Booleanish;
    tabindex?: Numberish;
    accesskey?: string;
    slot?: string;
    part?: string;
    exportparts?: string;
    is?: string;
    nonce?: string;

    contenteditable?: Booleanish | 'inherit' | 'plaintext-only';
    draggable?: Booleanish;
    enterkeyhint?: 'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send';
    inputmode?: 'none' | 'text' | 'tel' | 'url' | 'email' | 'numeric' | 'decimal' | 'search';
    spellcheck?: Booleanish;
    autocapitalize?: 'off' | 'none' | 'on' | 'sentences' | 'words' | 'characters' | (string & {});
    autocorrect?: 'on' | 'off' | (string & {});
    translate?: 'yes' | 'no';
    role?: string;

    'aria-label'?: string;
    'aria-labelledby'?: string;
    'aria-describedby'?: string;
    'aria-hidden'?: Booleanish;
    'aria-disabled'?: Booleanish;
    'aria-expanded'?: Booleanish;
    'aria-selected'?: Booleanish;
    'aria-checked'?: Booleanish | 'mixed';
    'aria-pressed'?: Booleanish | 'mixed';
    'aria-live'?: 'off' | 'polite' | 'assertive';
    'aria-busy'?: Booleanish;
    'aria-controls'?: string;
    'aria-current'?: Booleanish | 'page' | 'step' | 'location' | 'date' | 'time';

    [dataAttr: `data-${string}`]: string | number | boolean | undefined;
}

/// 事件处理函数类型
export interface HTMLEvents {
    onClick?: (event: MouseEvent) => void;
    onDblClick?: (event: MouseEvent) => void;
    onMouseDown?: (event: MouseEvent) => void;
    onMouseUp?: (event: MouseEvent) => void;
    onMouseMove?: (event: MouseEvent) => void;
    onMouseEnter?: (event: MouseEvent) => void;
    onMouseLeave?: (event: MouseEvent) => void;
    onMouseOver?: (event: MouseEvent) => void;
    onMouseOut?: (event: MouseEvent) => void;
    onContextMenu?: (event: MouseEvent) => void;
    onWheel?: (event: WheelEvent) => void;

    onPointerDown?: (event: PointerEvent) => void;
    onPointerUp?: (event: PointerEvent) => void;
    onPointerMove?: (event: PointerEvent) => void;
    onPointerEnter?: (event: PointerEvent) => void;
    onPointerLeave?: (event: PointerEvent) => void;
    onPointerCancel?: (event: PointerEvent) => void;

    onKeyDown?: (event: KeyboardEvent) => void;
    onKeyUp?: (event: KeyboardEvent) => void;
    onInput?: (event: Event) => void;
    onBeforeInput?: (event: InputEvent) => void;
    onChange?: (event: Event) => void;
    onSubmit?: (event: Event) => void;
    onReset?: (event: Event) => void;

    onFocus?: (event: FocusEvent) => void;
    onBlur?: (event: FocusEvent) => void;
    onFocusIn?: (event: FocusEvent) => void;
    onFocusOut?: (event: FocusEvent) => void;

    onCopy?: (event: ClipboardEvent) => void;
    onCut?: (event: ClipboardEvent) => void;
    onPaste?: (event: ClipboardEvent) => void;

    onDrag?: (event: DragEvent) => void;
    onDragStart?: (event: DragEvent) => void;
    onDragEnd?: (event: DragEvent) => void;
    onDragEnter?: (event: DragEvent) => void;
    onDragOver?: (event: DragEvent) => void;
    onDragLeave?: (event: DragEvent) => void;
    onDrop?: (event: DragEvent) => void;

    onScroll?: (event: Event) => void;
    onScrollEnd?: (event: Event) => void;
    onAnimationStart?: (event: AnimationEvent) => void;
    onAnimationEnd?: (event: AnimationEvent) => void;
    onAnimationIteration?: (event: AnimationEvent) => void;
    onTransitionEnd?: (event: TransitionEvent) => void;
}

/**
 * 插槽内容映射
 * - {@link default} 默认插槽内容
 * - {@link [slotName: string]} 具名插槽内容
 */
export interface HTMLSlots {
    default?: SlotContent;
    [slotName: string]: SlotContent | undefined;
}

/**
 * 单节点子节点集合描述（支持直接子节点列表与具名/默认插槽）
 * - {@link children} 直接子节点（单个、嵌套数组、工厂函数或 ABCNode 树）
 * - {@link slots} 当前节点承载的插槽内容
 */
export interface HTMLChildrenNodes {
    children?: ChildNodeInput;
    slots?: HTMLSlots;
}

/**
 * 单个节点的声明式描述对象（对应一个 DOM 节点的结构与配置，不涉及真实挂载）
 * - {@link tag} 节点标签名或标识（如 'div'、'span'、'button'）
 * - {@link key} 节点唯一标识（可选，用于列表/结构对比）
 * - {@link attrs} HTML 全局属性
 * - {@link events} DOM 事件回调
 * - {@link extraProps} 扩展/自定义参数
 * - {@link children} 直接子节点（单个、嵌套数组、工厂函数或 ABCNode 树）
 * - {@link slots} 当前节点承载的插槽内容
 */
export interface ABCNode {
    tag: string;
    key?: PropertyKey;
    attrs: HTMLAttributes;
    events: HTMLEvents;
    extraProps: Record<string, unknown>;
    children?: ChildNodeInput;
    slots: HTMLSlots;
}