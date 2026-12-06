/** 所有结构化入参拒绝未知字段，错误带字段路径。CSS 完整属性文法仅在开发 lint 中加载。 */
export declare function fields<T>(value: T, keys: string, label: string): asserts value is T & Record<string, unknown>;
export declare function token(value: unknown, re: RegExp, field: string): void;
export declare const lengthUnit = "(?:px|em|rem|r?ex|r?ch|r?cap|r?ic|r?lh|cm|mm|in|pt|pc|q|(?:[sld]?v|cq)(?:w|h|i|b|min|max))";
export declare const lengthRE: RegExp;
export declare const wideRE: RegExp;
export declare const functionRE: RegExp;
