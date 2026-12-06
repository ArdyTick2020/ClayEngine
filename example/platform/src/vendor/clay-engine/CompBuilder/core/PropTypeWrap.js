import { createFieldDef } from "./CompAttribute.js";
function wrapField(ctor, defaultValidator, defaultVal, required = false, validator, formatter) {
    return createFieldDef(ctor, {
        defaultVal,
        required,
        validator: validator ?? defaultValidator,
        formatter,
    });
}
/// 字符串类型包装器
export function dfString(defaultVal, required = false, validator, formatter) {
    return wrapField(String, (v) => typeof v === 'string', defaultVal, required, validator, formatter);
}
/// 数字类型包装器
export function dfNumber(defaultVal, required = false, validator, formatter) {
    return wrapField(Number, (v) => typeof v === 'number' && !Number.isNaN(v), defaultVal, required, validator, formatter);
}
/// 布尔类型包装器
export function dfBoolean(defaultVal, required = false, validator, formatter) {
    return wrapField(Boolean, (v) => typeof v === 'boolean', defaultVal, required, validator, formatter);
}
/// 对象类型包装器
export function dfObject(defaultVal, required = false, validator, formatter) {
    return wrapField(Object, (v) => typeof v === 'object' && v !== null && !Array.isArray(v), defaultVal, required, validator, formatter);
}
/// 函数类型包装器
export function dfFunction(defaultVal, required = false, validator, formatter) {
    return wrapField(Function, (v) => typeof v === 'function', defaultVal, required, validator, formatter);
}
/// 数组类型包装器
export function dfArray(defaultVal, required = false, validator, formatter) {
    return wrapField(Array, (v) => Array.isArray(v), defaultVal, required, validator, formatter);
}
/// Map类型包装器
export function dfMap(defaultVal, required = false, validator, formatter) {
    return wrapField(Map, (v) => v instanceof Map, defaultVal, required, validator, formatter);
}
//# sourceMappingURL=PropTypeWrap.js.map
