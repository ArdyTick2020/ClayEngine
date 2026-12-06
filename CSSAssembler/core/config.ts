/** 所有结构化入参拒绝未知字段，错误带字段路径。CSS 完整属性文法仅在开发 lint 中加载。 */
export function fields<T>(value: T, keys: string, label: string): asserts value is T & Record<string, unknown> {
  if (!value || typeof value !== 'object' || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) throw new TypeError(`${label} 需要普通配置对象`);
  const allowed = ' ' + keys + ' ';
  for (const k of Object.keys(value)) if (!k || /\s/.test(k) || !allowed.includes(' ' + k + ' ')) throw new TypeError(`${label}.${k}：未知字段`);
}
export function token(value: unknown, re: RegExp, field: string): void {
  if (value !== undefined && (typeof value !== 'string' || !re.test(value))) throw new TypeError(`${field}：值或格式不合法`);
}
export const lengthUnit = '(?:px|em|rem|r?ex|r?ch|r?cap|r?ic|r?lh|cm|mm|in|pt|pc|q|(?:[sld]?v|cq)(?:w|h|i|b|min|max))';
export const lengthRE = new RegExp(`^[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:e[+-]?\\d+)?(?:${lengthUnit}|%)$`, 'i');
export const wideRE = /^(?:inherit|initial|unset|revert(?:-layer)?)$/;
export const functionRE = /^(?:var|calc|clamp|min|max|env|anchor-size)\(/i;
