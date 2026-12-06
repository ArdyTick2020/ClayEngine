import { DecorativeStruct, Global, ioc } from './clay.js';
import { getCharacter, pushAuditLog } from './bus.js';

/**
 * 基于 Clay Engine `DecorativeStruct` 构建的业务装饰器集合
 * 展示标记型 mark() 与功能型 func() 在前端服务层中的实际复用价值。
 */

/** 类级标记装饰器：记录服务元信息（供 IoC/Global 注册表与运行时检查器读取） */
export const ServiceMeta = new DecorativeStruct().class().mark();

/** 方法级功能装饰器：记录调用耗时、成功/失败状态、支持瞬时网络错误重试并写入 Global 审计日志 */
export const ApiAction = new DecorativeStruct()
  .method((fn, args) => {
    const opts = typeof args[0] === 'object' && args[0] !== null ? args[0] : { name: String(args[0] ?? '') };
    const meta = args[args.length - 1];
    const actionName = opts.name || String(meta?.memberName ?? 'unknown');
    const retries = Number.isInteger(opts.retries) ? Math.max(0, opts.retries) : 0;

    return async function (...rest) {
      const start = performance.now();
      let lastError;
      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          const result = await fn.apply(this, rest);
          const durationMs = Number((performance.now() - start).toFixed(1));
          pushAuditLog({
            action: actionName,
            member: String(meta?.memberName ?? ''),
            status: 'OK',
            attempt: attempt + 1,
            durationMs,
          });
          return result;
        } catch (err) {
          lastError = err;
          // 仅对网络错误/5xx 做重试，业务 4xx 错误立即抛出
          const retryable = !err?.statusCode || err.statusCode >= 500;
          if (!retryable || attempt >= retries) {
            const durationMs = Number((performance.now() - start).toFixed(1));
            pushAuditLog({
              action: actionName,
              member: String(meta?.memberName ?? ''),
              status: 'ERR',
              attempt: attempt + 1,
              durationMs,
              message: err?.message ?? String(err),
            });
            throw err;
          }
          await new Promise((r) => setTimeout(r, 120 * (attempt + 1)));
        }
      }
      throw lastError;
    };
  })
  .func();

/** 方法级功能装饰器：通过 Clay Engine ioc.lockRun 对关键写操作加互斥锁（防止连点并发竞态） */
export const WithLock = new DecorativeStruct()
  .method((fn, args) => {
    const charKey = args[0] || 'CART';
    return async function (...rest) {
      const character = getCharacter(charKey);
      if (!character) return fn.apply(this, rest);
      return ioc.lockRun(character, () => fn.apply(this, rest));
    };
  })
  .func();

/** 方法级功能装饰器：登录态守卫，未登录时直接阻断受保护 API 请求并给出清晰错误 */
export const RequireAuth = new DecorativeStruct()
  .method((fn) => {
    return async function (...rest) {
      const token = Global.get('authToken');
      if (!token) {
        const err = new Error('请先登录 ClayMart 账号后再执行此操作');
        err.statusCode = 401;
        err.code = 'AUTH_REQUIRED';
        throw err;
      }
      return fn.apply(this, rest);
    };
  })
  .func();

/**
 * 在纯 ESM JavaScript（不启用实验性 TS/Babel 装饰器插件）环境中
 * 统一将 DecorativeStruct 生成的装饰器应用到类构造器与原型方法上。
 */
export function registerDecoratedService(ServiceClass, classMeta, methodDecorators = {}) {
  // 应用类级标记
  if (classMeta) {
    ServiceMeta(classMeta)(ServiceClass);
  }
  // 应用方法级装饰器（按数组顺序从右到左洋葱包裹，与 @dec 语法一致）
  for (const [methodName, decorators] of Object.entries(methodDecorators)) {
    let desc = Object.getOwnPropertyDescriptor(ServiceClass.prototype, methodName);
    if (!desc) continue;
    for (let i = decorators.length - 1; i >= 0; i--) {
      const next = decorators[i](ServiceClass.prototype, methodName, desc);
      if (next) desc = next;
    }
    Object.defineProperty(ServiceClass.prototype, methodName, desc);
  }

  const instance = new ServiceClass();
  const registry = Global.get('services', {});
  const key = classMeta?.name || ServiceClass.name;
  registry[key] = {
    name: key,
    ctor: ServiceClass,
    instance,
    classMarks: DecorativeStruct.getClassMarks(ServiceClass),
    methodMarks: DecorativeStruct.getMemberMarks(ServiceClass, 'method'),
  };
  Global.set('services', registry);
  return instance;
}
