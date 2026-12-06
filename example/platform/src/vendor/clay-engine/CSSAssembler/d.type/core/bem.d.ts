import type { Declaration } from '../CSSType.js';
/** 确定性的 64-bit 内容指纹（非安全用途）；活跃对象有二次签名碰撞检查。 */
export declare function fingerprint(s: string): string;
/** BEM 的 __ 和 -- 是分隔符。用户片段含保留序列时做可逆编码，避免 a__b 与 a 的子元素 b 撞名。 */
export declare function segment(s: string): string;
export interface Identity {
    name: string;
    hash: string;
}
export declare function bem(id: Identity, part: string, d?: Declaration): string;
