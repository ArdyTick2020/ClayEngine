const NUMBER = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[a-zA-Z%]+)?$/;
const TOKEN = /\s*(?:(?:\d+(?:\.\d*)?|\.\d+)(?:[a-zA-Z%]+)?|[()+*/-])/y;
/**
 * Parse the arithmetic subset of calc() into a small expression tree.
 * Unit compatibility is deliberately left to the browser's CSS value engine.
 */
function parseCalc(input) {
    if (typeof input !== 'string' || !input.trim())
        throw new TypeError('cssCalc 需要非空表达式');
    const tokens = [];
    let cursor = 0;
    while (cursor < input.length) {
        TOKEN.lastIndex = cursor;
        const match = TOKEN.exec(input);
        if (!match) {
            if (/^\s*$/.test(input.slice(cursor)))
                break;
            throw new TypeError(`cssCalc 表达式包含不支持的内容：${input.slice(cursor)}`);
        }
        tokens.push(match[0].trim());
        cursor = TOKEN.lastIndex;
    }
    let index = 0;
    const peek = () => tokens[index];
    function primary() {
        const token = tokens[index++];
        if (!token)
            throw new TypeError('cssCalc 表达式不完整');
        if (token === '(') {
            const child = expression(0);
            if (tokens[index++] !== ')')
                throw new TypeError('cssCalc 括号不匹配');
            return { type: 'group', child };
        }
        if (!NUMBER.test(token))
            throw new TypeError(`cssCalc 不支持的值：${token}`);
        return { type: 'literal', value: token };
    }
    const precedence = { '+': 1, '-': 1, '*': 2, '/': 2 };
    function expression(min) {
        let left = primary();
        while (true) {
            const op = peek();
            const priority = op ? precedence[op] : undefined;
            if (priority === undefined || priority < min)
                break;
            index++;
            if (index >= tokens.length || tokens[index] === ')' || precedence[tokens[index]] !== undefined) {
                throw new TypeError('cssCalc 运算符缺少右侧值');
            }
            const right = expression(priority + 1);
            left = { type: 'binary', op: op, left, right };
        }
        return left;
    }
    const tree = expression(0);
    if (index !== tokens.length)
        throw new TypeError(`cssCalc 表达式有多余内容：${tokens.slice(index).join(' ')}`);
    return tree;
}
function serialize(node) {
    if (node.type === 'literal')
        return node.value;
    if (node.type === 'group')
        return `(${serialize(node.child)})`;
    return `${serialize(node.left)} ${node.op} ${serialize(node.right)}`;
}
/** Build a validated calc() value; CSS dimensional/type checking remains native to the browser. */
export function cssCalc(expression) {
    const ast = parseCalc(expression);
    const css = `calc(${serialize(ast)})`;
    return Object.freeze({ kind: 'calc', ast, css, toString: () => css });
}
//# sourceMappingURL=expressions.js.map
