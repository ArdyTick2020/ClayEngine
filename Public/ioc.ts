import { Global } from './global';
import { mutex, type _Mutex } from './mutex';

const IOC_REGISTRY_KEY = 'tel_characters';
const IOC_MUTEX_KEY = 'tel_shared_mutex';
const IOC_P2P_SUB_KEY = 'tel_p2p_subscriptions';
const IOC_EVENT_KEY = 'tel_event_listeners';
const IOC_CONFIG_KEY = 'tel_ioc_config';

/// 传输状态标记：0 已接收已拆箱，1 已接收未拆箱，2 未接收
export type TransferFlag = 0 | 1 | 2;

/**
 * 消息载荷
 * - {@link senderId} 发送方 ID
 * - {@link receiverId} 接收方 ID（可选）
 * - {@link data} 业务数据
 * - {@link timestamp} 消息发送时间戳
 */
export interface TelPacketPayload<T = unknown> {
    senderId: number;
    receiverId?: number;
    data: T;
    timestamp: number;
}

/**
 * 发送队列项
 * - {@link packet} 发送的消息
 * - {@link resolve} 成功回调
 * - {@link reject} 失败回调
 */
export interface SendQueueItem<T = unknown> {
    packet: TelPacket<T>;
    resolve: (value: unknown) => void;
    reject: (reason?: unknown) => void;
}

/**
 * 通信角色选项
 * - {@link id} 角色 ID
 * - {@link send_chanel} 发送通道（可选）
 * - {@link receive_chanel} 接收通道（可选）
 * - {@link mutex} 互斥锁（可选）
 * - {@link sendQueue} 发送队列（可选）
 */
export interface TelCharacterOptions {
    id: number;
    send_chanel?: unknown;
    receive_chanel?: unknown;
    mutex?: _Mutex | null;
    sendQueue?: SendQueueItem[];
}

/**
 * 第三方 P2P 订阅通道句柄
 */
export interface P2pSubscriptionChannel<T = unknown, R = T> {
    readonly id: string;
    readonly publisherId: number;
    readonly subscriberId: number;
    readonly channelName: string;
    publish: (data: T) => Promise<R>;
    unsubscribe: () => boolean;
}

interface InternalP2pSubscription {
    id: string;
    publisherId: number;
    subscriberId: number;
    channelName: string;
    deliver: <T = unknown, R = T>(data: T) => Promise<R>;
}

/// 消息包装类
export class TelPacket<T = unknown> {
    public readonly id: string;
    public flag: TransferFlag;
    public payload: TelPacketPayload<T>;
    public retryCount: number;

    public constructor(
        data: T,
        senderId: number,
        receiverId?: number,
        flag: TransferFlag = 2,
        retryCount = 0,
        id?: string
    ) {
        this.id = id ?? `pkt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        this.flag = flag;
        this.retryCount = retryCount;
        this.payload = {
            senderId,
            receiverId,
            data,
            timestamp: Date.now()
        };
    }

    /// 标记为已接收（未拆箱 -> 标记为 1）
    public markReceived(): void {
        if (this.flag === 2) {
            this.flag = 1;
        }
    }

    /// 返回业务数据（拆箱完成 -> 标记为 0）
    public unbox(): T {
        this.flag = 0;
        return this.payload.data;
    }

    /// 退回发送方重传（重置为未接收 -> 标记为 2）
    public markReturned(): void {
        this.flag = 2;
    }
}

/// 通信角色（纯数据载体）
export class TelCharacter {
    public id: number;
    public send_chanel: unknown;
    public receive_chanel: unknown;
    public mutex: _Mutex | null;
    public sendQueue: SendQueueItem[];

    public constructor(options: TelCharacterOptions) {
        const sharedMutex = options.mutex ?? Global.get<_Mutex>(IOC_MUTEX_KEY) ?? mutex;
        if (!Global.has(IOC_MUTEX_KEY)) {
            Global.set<_Mutex>(IOC_MUTEX_KEY, sharedMutex);
        }

        this.id = options.id;
        this.send_chanel = options.send_chanel ?? null;
        this.receive_chanel = options.receive_chanel ?? null;
        this.mutex = sharedMutex;
        this.sendQueue = options.sendQueue ?? [];
        this.mutex?.ensureParticipant(this.id);

        let registry = Global.get(IOC_REGISTRY_KEY) as Map<number, TelCharacter> | undefined;
        if (!registry) {
            registry = new Map<number, TelCharacter>();
            Global.set(IOC_REGISTRY_KEY, registry);
        }
        registry.set(this.id, this);
    }
}

/** Ioc 运行参数：构造时可传，也可链式配置后 effect() 全局生效 */
export interface IocConfig {
    ackTimeoutMs?: number;
    maxRetries?: number;
    registryKey?: string;
    mutexKey?: string;
    subKey?: string;
}

export interface IocOptions extends IocConfig {}

/// 控制反转调度类：统一管理角色的加锁、队列发送、超时退回重试与接收拆箱校验
export class Ioc {
    /// 当前实例的待生效配置：构造入参 / 链式设置都先落在这里
    private readonly pending: IocConfig = {};
    private readonly drainingCharacters = new Set<number>();
    private readonly receivingCharacters = new Set<number>();

    public constructor(options: IocOptions = {}) {
        Object.assign(this.pending, options);
        this.ensureStores();
    }

    private get ackTimeoutMs(): number {
        return Math.max(
            10,
            this.pending.ackTimeoutMs ?? Global.get<IocConfig>(IOC_CONFIG_KEY)?.ackTimeoutMs ?? 120
        );
    }

    private get maxRetries(): number {
        return Math.max(
            0,
            this.pending.maxRetries ?? Global.get<IocConfig>(IOC_CONFIG_KEY)?.maxRetries ?? 3
        );
    }

    private get registryKey(): string {
        return (
            this.pending.registryKey ??
            Global.get<IocConfig>(IOC_CONFIG_KEY)?.registryKey ??
            IOC_REGISTRY_KEY
        );
    }

    private get mutexKey(): string {
        return (
            this.pending.mutexKey ?? Global.get<IocConfig>(IOC_CONFIG_KEY)?.mutexKey ?? IOC_MUTEX_KEY
        );
    }

    private get subKey(): string {
        return this.pending.subKey ?? Global.get<IocConfig>(IOC_CONFIG_KEY)?.subKey ?? IOC_P2P_SUB_KEY;
    }

    /// 链式配置：单次确认超时（ms）
    public ackTimeout(ms: number): this {
        this.pending.ackTimeoutMs = Math.max(10, ms);
        return this;
    }

    /// 链式配置：失败重试次数
    public retries(count: number): this {
        this.pending.maxRetries = Math.max(0, Math.floor(count));
        return this;
    }

    /// 链式配置：角色注册表在 Global 中的 key
    public registry(key: string): this {
        this.pending.registryKey = key;
        return this;
    }

    /// 链式配置：共享锁在 Global 中的 key
    public mutex(key: string): this {
        this.pending.mutexKey = key;
        return this;
    }

    /// 链式配置：P2P 订阅表在 Global 中的 key
    public subs(key: string): this {
        this.pending.subKey = key;
        return this;
    }

    /// 使配置生效：写入 Global 并初始化对应存储，之后正常使用共享单例 ioc 即可
    public effect(): Ioc {
        const config: Required<IocConfig> = {
            ackTimeoutMs: this.ackTimeoutMs,
            maxRetries: this.maxRetries,
            registryKey: this.registryKey,
            mutexKey: this.mutexKey,
            subKey: this.subKey
        };
        Global.set(IOC_CONFIG_KEY, config);
        this.ensureStores();
        return ioc;
    }

    /// 按当前 key 初始化 Global 中的锁 / 注册表 / 订阅表 / 事件表
    private ensureStores(): void {
        if (!Global.has(this.mutexKey)) {
            Global.set<_Mutex>(this.mutexKey, mutex);
        }
        if (!Global.has(this.registryKey)) {
            Global.set(
                this.registryKey,
                new Map<number, TelCharacter>() as Map<number, TelCharacter>
            );
        }
        if (!Global.has(this.subKey)) {
            Global.set(
                this.subKey,
                new Map<string, InternalP2pSubscription>() as Map<string, InternalP2pSubscription>
            );
        }
        if (!Global.has(IOC_EVENT_KEY)) {
            Global.set(
                IOC_EVENT_KEY,
                new Map<string, Set<(senderId: number) => void>>() as Map<
                    string,
                    Set<(senderId: number) => void>
                >
            );
        }
    }

    private getSubMap(): Map<string, InternalP2pSubscription> {
        let map = Global.get(this.subKey) as Map<string, InternalP2pSubscription> | undefined;
        if (!map) {
            map = new Map<string, InternalP2pSubscription>();
            Global.set(this.subKey, map);
        }
        return map;
    }

    private getEventMap(): Map<string, Set<(senderId: number) => void>> {
        let map = Global.get(IOC_EVENT_KEY) as
            | Map<string, Set<(senderId: number) => void>>
            | undefined;
        if (!map) {
            map = new Map<string, Set<(senderId: number) => void>>();
            Global.set(IOC_EVENT_KEY, map);
        }
        return map;
    }

    /**
     * 订阅单工事件提醒：触发时仅传入发送方 ID，不传输数据
     */
    public on(event: string, listener: (senderId: number) => void): () => void {
        const eventMap = this.getEventMap();
        let listeners = eventMap.get(event);
        if (!listeners) {
            listeners = new Set<(senderId: number) => void>();
            eventMap.set(event, listeners);
        }
        listeners.add(listener);
        return () => {
            listeners?.delete(listener);
        };
    }

    /**
     * 触发单工事件提醒：将 senderId 传给对应事件的监听者
     */
    public emit(event: string, sender: TelCharacter | number): void {
        const senderId = typeof sender === 'number' ? sender : sender.id;
        const listeners = this.getEventMap().get(event);
        if (!listeners || listeners.size === 0) return;
        for (const listener of Array.from(listeners)) {
            listener(senderId);
        }
    }

    /**
     * 在两个角色之间建立独立的第三方 P2P 订阅通道：
     * publisher 向该通道 publish 数据时，经独立中继通道打包并交由 subscriber 的 receive 流程处理。
     */
    public subscribe<T = unknown, R = T>(
        publisher: TelCharacter | number,
        subscriber: TelCharacter | number,
        validator?: (unboxed: T, pkt: TelPacket<T>) => R | Promise<R>,
        channelName = 'default'
    ): P2pSubscriptionChannel<T, R> {
        const registry = Global.get(this.registryKey) as Map<number, TelCharacter> | undefined;
        const pubId = typeof publisher === 'number' ? publisher : publisher.id;
        const subId = typeof subscriber === 'number' ? subscriber : subscriber.id;
        const pubChar = typeof publisher === 'number' ? registry?.get(pubId) : publisher;
        const subChar = typeof subscriber === 'number' ? registry?.get(subId) : subscriber;

        if (!pubChar || !subChar) {
            throw new Error(`P2P subscribe failed: character not found (${pubId} -> ${subId})`);
        }

        const subIdKey = `p2p:${pubId}->${subId}:${channelName}`;
        const subMap = this.getSubMap();

        const deliver = async <U = T, V = R>(data: U): Promise<V> => {
            if (!subMap.has(subIdKey)) {
                throw new Error(`P2P channel[${subIdKey}] is closed`);
            }
            const target = (Global.get(this.registryKey) as Map<number, TelCharacter> | undefined)?.get(
                subId
            ) ?? subChar;
            const packet = new TelPacket<U>(data, pubId, subId, 2, 0);
            return await this.receive<U, V>(
                target,
                packet,
                validator as unknown as ((unboxed: U, pkt: TelPacket<U>) => V | Promise<V>) | undefined
            );
        };

        const entry: InternalP2pSubscription = {
            id: subIdKey,
            publisherId: pubId,
            subscriberId: subId,
            channelName,
            deliver
        };

        // 第三方中继通道对象，不覆盖角色原有的 send_chanel / receive_chanel
        subMap.set(subIdKey, entry);

        return {
            id: subIdKey,
            publisherId: pubId,
            subscriberId: subId,
            channelName,
            publish: <U = T, V = R>(data: U) => deliver<U, V>(data) as unknown as Promise<R>,
            unsubscribe: () => this.unsubscribe(subIdKey)
        };
    }

    /**
     * 断开/移除两个角色之间的第三方 P2P 订阅通道：
     * - 传入订阅 ID 字符串：精确移除该通道
     * - 传入 `(publisher, subscriber, channelName?)`：移除匹配的 P2P 通道（省略 channelName 则移除该对角色间全部 P2P 通道）
     */
    public unsubscribe(
        subscriptionOrPublisher: string | TelCharacter | number,
        subscriber?: TelCharacter | number,
        channelName?: string
    ): boolean {
        const subMap = this.getSubMap();

        if (typeof subscriptionOrPublisher === 'string') {
            return subMap.delete(subscriptionOrPublisher);
        }

        if (subscriber === undefined) {
            return false;
        }

        const pubId =
            typeof subscriptionOrPublisher === 'number'
                ? subscriptionOrPublisher
                : subscriptionOrPublisher.id;
        const subId = typeof subscriber === 'number' ? subscriber : subscriber.id;

        if (typeof channelName === 'string') {
            return subMap.delete(`p2p:${pubId}->${subId}:${channelName}`);
        }

        let removed = false;
        const prefix = `p2p:${pubId}->${subId}:`;
        for (const key of Array.from(subMap.keys())) {
            if (key.startsWith(prefix)) {
                subMap.delete(key);
                removed = true;
            }
        }
        return removed;
    }

    /// 角色自身加锁执行临界区逻辑
    public async lockRun<T>(character: TelCharacter, fn: () => T | Promise<T>): Promise<T> {
        const lock = character.mutex ?? Global.get<_Mutex>(this.mutexKey) ?? mutex;
        lock.ensureParticipant(character.id);
        return await lock.runExclusive(character.id, fn);
    }

    /**
     * 连续发送接口：消息进入角色的数组队列排队；
     * 超时或未达到 flag === 0 则退回队列重试，最多重试 maxRetries 次；
     * 超限仍未完成则抛出错误但不影响后续消息与主程序运行。
     */
    public send<T = unknown>(
        sender: TelCharacter,
        data: T,
        receiverId?: number
    ): Promise<unknown> {
        const packet = new TelPacket<T>(data, sender.id, receiverId, 2, 0);

        return new Promise((resolve, reject) => {
            sender.sendQueue.push({ packet, resolve, reject });
            void this.drainSendQueue(sender);
        });
    }

    /**
     * 接收接口：收到消息后通过 lockRun 自动加锁，完成签收(1) -> 拆箱校验(0)，
     * 接收期间禁止连续/并发接收，校验后返回结果给发送方/调用方。
     */
    public async receive<T = unknown, R = T>(
        receiver: TelCharacter,
        packet: TelPacket<T>,
        validator?: (unboxed: T, pkt: TelPacket<T>) => R | Promise<R>
    ): Promise<R> {
        return await this.lockRun(receiver, async () => {
            if (this.receivingCharacters.has(receiver.id)) {
                throw new Error(
                    `TelCharacter[${receiver.id}] is already receiving; concurrent receive is blocked`
                );
            }
            this.receivingCharacters.add(receiver.id);

            try {
                // 1. 已接收未拆箱（flag = 1）
                packet.markReceived();

                // 2. 拆箱并校验（flag = 0）
                const rawData = packet.unbox();
                const verified = validator ? await validator(rawData, packet) : (rawData as unknown as R);
                packet.flag = 0;

                this.notifyReceiveChannel(receiver, packet, verified);
                return verified;
            } finally {
                this.receivingCharacters.delete(receiver.id);
            }
        });
    }

    private async drainSendQueue(sender: TelCharacter): Promise<void> {
        if (this.drainingCharacters.has(sender.id)) return;
        this.drainingCharacters.add(sender.id);

        try {
            while (sender.sendQueue.length > 0) {
                const item = sender.sendQueue.shift()!;
                const { packet, resolve, reject } = item;

                try {
                    const result = await this.dispatchOnceWithTimeout(sender, packet);
                    packet.flag = 0;
                    resolve(result);
                } catch (err) {
                    // 未达到 flag === 0 或超时：退回队列（flag = 2）重试
                    packet.markReturned();

                    if (packet.retryCount < this.maxRetries) {
                        packet.retryCount += 1;
                        sender.sendQueue.push({ packet, resolve, reject });
                    } else {
                        reject(
                            new Error(
                                `TelCharacter[${sender.id}] packet[${packet.id}] failed after ${this.maxRetries} retries (flag=${packet.flag}): ${
                                    err instanceof Error ? err.message : String(err)
                                }`
                            )
                        );
                    }
                }
            }
        } finally {
            this.drainingCharacters.delete(sender.id);
            if (sender.sendQueue.length > 0) {
                void this.drainSendQueue(sender);
            }
        }
    }

    private async dispatchOnceWithTimeout<T>(
        sender: TelCharacter,
        packet: TelPacket<T>
    ): Promise<unknown> {
        return await new Promise((resolve, reject) => {
            let settled = false;
            const timer = setTimeout(() => {
                if (settled) return;
                settled = true;
                reject(new Error(`Ack timeout (${this.ackTimeoutMs}ms) with flag=${packet.flag}`));
            }, this.ackTimeoutMs);

            const finishOk = (val: unknown) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(val);
            };

            const finishErr = (reason: unknown) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                reject(reason);
            };

            Promise.resolve()
                .then(() => this.invokeSendChannel(sender, packet))
                .then((res) => {
                    if (packet.flag === 0) {
                        finishOk(res);
                    } else {
                        finishErr(new Error(`Packet not unboxed, current flag=${packet.flag}`));
                    }
                })
                .catch(finishErr);
        });
    }

    private invokeSendChannel<T>(sender: TelCharacter, packet: TelPacket<T>): unknown {
        const ch = sender.send_chanel;
        if (typeof ch === 'function') {
            return (ch as (pkt: TelPacket<T>, senderId: number) => unknown)(packet, sender.id);
        }
        if (
            ch &&
            typeof ch === 'object' &&
            'send' in ch &&
            typeof (ch as { send?: unknown }).send === 'function'
        ) {
            return (ch as { send: (pkt: TelPacket<T>) => unknown }).send(packet);
        }
        if (typeof packet.payload.receiverId === 'number') {
            const registry = Global.get(this.registryKey) as Map<number, TelCharacter> | undefined;
            const target = registry?.get(packet.payload.receiverId);
            if (target) {
                return this.receive(target, packet);
            }
        }
        throw new Error(`TelCharacter[${sender.id}] send_chanel is not configured`);
    }

    private notifyReceiveChannel<T, R>(
        receiver: TelCharacter,
        packet: TelPacket<T>,
        verified: R
    ): void {
        const ch = receiver.receive_chanel;
        if (typeof ch === 'function') {
            (ch as (verified: R, pkt: TelPacket<T>, receiverId: number) => void)(
                verified,
                packet,
                receiver.id
            );
            return;
        }
        if (
            ch &&
            typeof ch === 'object' &&
            'send' in ch &&
            typeof (ch as { send?: unknown }).send === 'function'
        ) {
            (ch as { send: (data: R) => void }).send(verified);
        }
    }
}

export const ioc = new Ioc();