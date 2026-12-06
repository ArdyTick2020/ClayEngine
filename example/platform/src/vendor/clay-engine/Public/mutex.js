export class _Mutex {
    lock;
    yieldTick;
    constructor(participantCount = 2, yieldTick) {
        const size = Number.isFinite(participantCount)
            ? Math.max(1, Math.floor(participantCount))
            : 2;
        this.lock = {
            count: size,
            choosing: new Array(size).fill(false),
            tickets: new Array(size).fill(0),
            owner: null
        };
        this.yieldTick = yieldTick ?? (() => Promise.resolve());
    }
    /**
     * 确保参与者 ID 有对应槽位（仅在动态扩容场景调用）
     * @param id 参与者 ID
     */
    ensureParticipant(id) {
        if (!Number.isInteger(id) || id < 0) {
            throw new RangeError('Participant id must be a non-negative integer');
        }
        if (id >= this.lock.count) {
            const targetCount = id + 1;
            while (this.lock.count < targetCount) {
                this.lock.choosing.push(false);
                this.lock.tickets.push(0);
                this.lock.count += 1;
            }
        }
    }
    /**
     * 申请互斥锁
     * @param id 参与者 ID
     * @returns 释放锁的函数
     */
    async acquire(id) {
        this.ensureParticipant(id);
        const { choosing, tickets } = this.lock;
        try {
            // 1. 取号阶段：先声明正在取号，再取当前最大号 + 1（实时读取 this.lock.count 应对并发扩容）
            choosing[id] = true;
            await this.yieldTick();
            let maxTicket = 0;
            for (let j = 0; j < this.lock.count; j++) {
                if (tickets[j] > maxTicket) {
                    maxTicket = tickets[j];
                }
            }
            tickets[id] = maxTicket + 1;
            choosing[id] = false;
            await this.yieldTick();
            // 2. 等待阶段：对所有其他参与者 j，等待其完成取号，且当前轮到 id
            for (let j = 0; j < this.lock.count; j++) {
                if (j === id)
                    continue;
                while (choosing[j]) {
                    await this.yieldTick();
                }
                while (tickets[j] !== 0 &&
                    (tickets[j] < tickets[id] || (tickets[j] === tickets[id] && j < id))) {
                    await this.yieldTick();
                }
            }
        }
        catch (err) {
            choosing[id] = false;
            tickets[id] = 0;
            throw err;
        }
        // 3. 进入临界区
        this.lock.owner = id;
        let released = false;
        return () => {
            if (released)
                return;
            released = true;
            if (this.lock.owner === id) {
                this.lock.owner = null;
            }
            this.lock.tickets[id] = 0;
        };
    }
    /**
     * 在互斥锁保护下执行临界区逻辑
     * @param id 参与者 ID
     * @param task 临界区逻辑函数
     * @returns 临界区逻辑函数的返回值或 Promise 解析值
     */
    async runExclusive(id, task) {
        const release = await this.acquire(id);
        try {
            return await task();
        }
        finally {
            release();
        }
    }
}
export const mutex = new _Mutex();
//# sourceMappingURL=mutex.js.map
