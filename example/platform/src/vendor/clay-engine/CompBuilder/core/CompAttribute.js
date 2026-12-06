/**
 * 创建组件属性定义
 * @param ctor 属性类型构造函数
 * @param options 属性选项
 * @returns 组件属性定义
 */
export function createFieldDef(ctor, options = {}) {
    const { defaultVal, required = false, validator, formatter, } = options;
    return {
        type: ctor,
        required,
        ...(defaultVal !== undefined ? { default: defaultVal } : {}),
        ...(validator ? { validator } : {}),
        ...(formatter ? { formatter } : {}),
    };
}
//# sourceMappingURL=CompAttribute.js.map
