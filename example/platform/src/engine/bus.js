import { Global, Ioc, TelCharacter, _Mutex, ioc } from './clay.js';

export const CHARACTER_IDS = Object.freeze({
  CATALOG: 1,
  CART: 2,
  ORDER: 3,
  ACCOUNT: 4,
  NOTIFY: 5,
  ANALYTICS: 6,
});

export const EVENTS = Object.freeze({
  AUTH_CHANGED: 'claymart:auth-changed',
  CART_CHANGED: 'claymart:cart-changed',
  ORDER_CHANGED: 'claymart:order-changed',
  ADDRESS_CHANGED: 'claymart:address-changed',
  AUDIT_UPDATED: 'claymart:audit-updated',
  PERF_UPDATED: 'claymart:perf-updated',
});

let initialized = false;
const macroTick = () => new Promise((r) => setTimeout(r, 0));

/**
 * 初始化 Clay Engine 全局 IoC 调度与通信角色
 *
 * 工程实践要点：
 * 默认 TelCharacter 共用同一个 Global 互斥锁（tel_shared_mutex），
 * 跨角色嵌套 lockRun -> publish 会发生死锁；因此此处为每个业务域角色分配独立 _Mutex，
 * 并采用宏任务 yieldTick 避免阻塞浏览器主线程渲染。
 */
export function initClayBus() {
  if (initialized) return Global.get('characters');
  initialized = true;

  new Ioc().ackTimeout(3000).retries(2).effect();

  const characters = {
    CATALOG: new TelCharacter({ id: CHARACTER_IDS.CATALOG, mutex: new _Mutex(8, macroTick) }),
    CART: new TelCharacter({ id: CHARACTER_IDS.CART, mutex: new _Mutex(8, macroTick) }),
    ORDER: new TelCharacter({ id: CHARACTER_IDS.ORDER, mutex: new _Mutex(8, macroTick) }),
    ACCOUNT: new TelCharacter({ id: CHARACTER_IDS.ACCOUNT, mutex: new _Mutex(8, macroTick) }),
    NOTIFY: new TelCharacter({
      id: CHARACTER_IDS.NOTIFY,
      mutex: new _Mutex(8, macroTick),
      receive_chanel: (verified) => {
        const logs = Global.get('channelLogs', []);
        logs.unshift({
          time: new Date().toLocaleTimeString(),
          target: 'NOTIFY',
          payload: verified,
        });
        if (logs.length > 30) logs.length = 30;
        Global.set('channelLogs', logs);
      },
    }),
    ANALYTICS: new TelCharacter({ id: CHARACTER_IDS.ANALYTICS, mutex: new _Mutex(8, macroTick) }),
  };

  Global.set('characters', characters);
  Global.set('auditLogs', []);
  Global.set('perfReports', []);
  Global.set('channelLogs', []);
  Global.set('eventStats', {});
  Global.set('services', {});
  Global.set('appConfig', {
    appName: 'ClayMart',
    apiPrefix: '/api',
    freeShippingThreshold: 199,
    bootTime: new Date().toISOString(),
  });

  // 统计各单工事件触发次数，便于 Inspector 实时观测
  for (const evt of Object.values(EVENTS)) {
    ioc.on(evt, (senderId) => {
      const stats = Global.get('eventStats', {});
      stats[evt] = { count: (stats[evt]?.count ?? 0) + 1, lastSenderId: senderId, at: new Date().toLocaleTimeString() };
      Global.set('eventStats', stats);
    });
  }

  return characters;
}

export function getCharacter(key) {
  const map = Global.get('characters') ?? initClayBus();
  return map[key];
}

export function pushAuditLog(entry) {
  const logs = Global.get('auditLogs', []);
  logs.unshift({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    time: new Date().toLocaleTimeString(),
    ...entry,
  });
  if (logs.length > 60) logs.length = 60;
  Global.set('auditLogs', logs);
  ioc.emit(EVENTS.AUDIT_UPDATED, CHARACTER_IDS.ANALYTICS);
}

/** 建立或获取跨模块 P2P 校验通道 */
export function registerP2pChannel(name, pubKey, subKey, validator) {
  const channels = Global.get('p2pChannels', {});
  if (channels[name]) {
    channels[name].unsubscribe();
  }
  const ch = ioc.subscribe(getCharacter(pubKey), getCharacter(subKey), validator, name);
  channels[name] = ch;
  Global.set('p2pChannels', channels);
  return ch;
}

export function getGlobalSnapshot() {
  const items = [];
  for (const [k, v] of Global.iterator()) {
    let summary = typeof v;
    if (v instanceof Map) summary = `Map(${v.size})`;
    else if (Array.isArray(v)) summary = `Array(${v.length})`;
    else if (v && typeof v === 'object') summary = `Object(${Object.keys(v).length} keys)`;
    else summary = String(v);
    items.push({ key: k, summary });
  }
  return items;
}

export { ioc, Global };
