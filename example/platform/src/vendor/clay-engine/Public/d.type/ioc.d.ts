import { type _Mutex } from './mutex';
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
 * - {@link registryKey} 可选角色注册表 key（默认跟随当前 effect() 生效配置或 'tel_characters'）
 * - {@link mutexKey} 可选共享锁 key（默认跟随当前 effect() 生效配置或 'tel_shared_mutex'）
 */
export interface TelCharacterOptions {
    id: number;
    send_chanel?: unknown;
    receive_chanel?: unknown;
    mutex?: _Mutex | null;
    sendQueue?: SendQueueItem[];
    registryKey?: string;
    mutexKey?: string;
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
export declare class TelPacket<T = unknown> {
    readonly id: string;
    flag: TransferFlag;
    payload: TelPacketPayload<T>;
    retryCount: number;
    constructor(data: T, senderId: number, receiverId?: number, flag?: TransferFlag, retryCount?: number, id?: string);
    markReceived(): void;
    unbox(): T;
    markReturned(): void;
}
export declare class TelCharacter {
    id: number;
    send_chanel: unknown;
    receive_chanel: unknown;
    mutex: _Mutex | null;
    sendQueue: SendQueueItem[];
    readonly registryKey: string;
    constructor(options: TelCharacterOptions);
}
/** Ioc 运行参数：构造时可传，也可链式配置后 effect() 全局生效 */
export interface IocConfig {
    ackTimeoutMs?: number;
    maxRetries?: number;
    registryKey?: string;
    mutexKey?: string;
    subKey?: string;
    eventKey?: string;
}
export interface IocOptions extends IocConfig {
    /** 可选命名空间：一次性隔离 registryKey / mutexKey / subKey / eventKey，避免多模块互相污染 */
    scope?: string;
}
export declare class Ioc {
    private readonly pending;
    private readonly drainingCharacters;
    private readonly receivingCharacters;
    constructor(options?: IocOptions);
    private resolveConfig;
    private get ackTimeoutMs();
    private get maxRetries();
    private get registryKey();
    private get mutexKey();
    private get subKey();
    private get eventKey();
    ackTimeout(ms: number): this;
    retries(count: number): this;
    registry(key: string): this;
    mutex(key: string): this;
    subs(key: string): this;
    events(key: string): this;
    scope(namespace: string): this;
    register(character: TelCharacter): this;
    effect(): Ioc;
    private ensureStores;
    private getSubMap;
    private getEventMap;
    /**
     * 订阅单工事件提醒：触发时仅传入发送方 ID，不传输数据
     */
    on(event: string, listener: (senderId: number) => void): () => void;
    /**
     * 触发单工事件提醒：将 senderId 传给对应事件的监听者
     */
    emit(event: string, sender: TelCharacter | number): void;
    /**
     * 在两个角色之间建立独立的第三方 P2P 订阅通道：
     * publisher 向该通道 publish 数据时，经独立中继通道打包并交由 subscriber 的 receive 流程处理。
     */
    subscribe<T = unknown, R = T>(publisher: TelCharacter | number, subscriber: TelCharacter | number, validator?: (unboxed: T, pkt: TelPacket<T>) => R | Promise<R>, channelName?: string): P2pSubscriptionChannel<T, R>;
    /**
     * 断开/移除两个角色之间的第三方 P2P 订阅通道：
     * - 传入订阅 ID 字符串：精确移除该通道
     * - 传入 `(publisher, subscriber, channelName?)`：移除匹配的 P2P 通道（省略 channelName 则移除该对角色间全部 P2P 通道）
     */
    unsubscribe(subscriptionOrPublisher: string | TelCharacter | number, subscriber?: TelCharacter | number, channelName?: string): boolean;
    lockRun<T>(character: TelCharacter, fn: () => T | Promise<T>): Promise<T>;
    /**
     * 连续发送接口：消息进入角色的数组队列排队；
     * 超时或未达到 flag === 0 则退回队列重试，最多重试 maxRetries 次；
     * 超限仍未完成则抛出错误但不影响后续消息与主程序运行。
     */
    send<T = unknown>(sender: TelCharacter, data: T, receiverId?: number): Promise<unknown>;
    /**
     * 接收接口：收到消息后通过 lockRun 自动加锁，完成签收(1) -> 拆箱校验(0)，
     * 接收期间禁止连续/并发接收，校验后返回结果给发送方/调用方。
     */
    receive<T = unknown, R = T>(receiver: TelCharacter, packet: TelPacket<T>, validator?: (unboxed: T, pkt: TelPacket<T>) => R | Promise<R>): Promise<R>;
    private drainSendQueue;
    private dispatchOnceWithTimeout;
    private invokeSendChannel;
    private notifyReceiveChannel;
}
export declare const ioc: Ioc;
