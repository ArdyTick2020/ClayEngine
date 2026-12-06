/**
 * 面包店算法实现的互斥锁状态
 * - {@link count} 当前参与者总数
 * - {@link choosing} 标记某参与者是否正在取号
 * - {@link tickets} 各参与者当前持有的排队号（0 表示未排队/不在临界区）
 * - {@link owner} 当前持有锁的参与者 ID（无则为 null）
 */
export interface BakeryLockState {
    count: number;
    choosing: boolean[];
    tickets: number[];
    owner: number | null;
}
export declare class _Mutex {
    lock: BakeryLockState;
    private readonly yieldTick;
    constructor(participantCount?: number, yieldTick?: () => Promise<void>);
    /**
     * 确保参与者 ID 有对应槽位（仅在动态扩容场景调用）
     * @param id 参与者 ID
     */
    ensureParticipant(id: number): void;
    /**
     * 申请互斥锁
     * @param id 参与者 ID
     * @returns 释放锁的函数
     */
    acquire(id: number): Promise<() => void>;
    /**
     * 在互斥锁保护下执行临界区逻辑
     * @param id 参与者 ID
     * @param task 临界区逻辑函数
     * @returns 临界区逻辑函数的返回值或 Promise 解析值
     */
    runExclusive<T>(id: number, task: () => T | Promise<T>): Promise<T>;
}
export declare const mutex: _Mutex;
