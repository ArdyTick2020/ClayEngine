import { ref } from 'vue';
import {
  asyncRef,
  historyRef,
  limitRef,
  localRef,
  lockRef,
  paceRef,
  sessionRef,
  waitRef,
} from './clay.js';

/**
 * Vue 3 <-> Clay Engine AutoData 桥接工具
 *
 * 说明：AutoData 拥有独立的 ResponsiveProxy（与 Vue 3 内部 Dep 系统相互独立）。
 * 通过轻量级版本号 tick 通知 Vue 重新求值，同时完整保留 AutoData 各 Ref 的核心语义
 * （防抖、节流、竞态丢弃、持久化、历史撤销重做、只读保护、写入清洗）。
 */

export function useClayAsync(initialValue) {
  const core = asyncRef(initialValue);
  const data = ref(core.value);
  const loading = ref(false);
  const error = ref(null);

  const sync = () => {
    data.value = core.value;
    loading.value = core.loading.value;
    error.value = core.error.value;
  };

  async function execute(promiseFactory) {
    loading.value = true;
    error.value = null;
    const res = await core.execute(promiseFactory);
    sync();
    return res;
  }

  function set(val) {
    core.value = val;
    sync();
  }

  return { core, data, loading, error, execute, set };
}

export function useClayStorage(key, defaultValue, mode = 'local') {
  const core = mode === 'session' ? sessionRef(key, defaultValue) : localRef(key, defaultValue);
  const state = ref(core.value);

  function set(val) {
    core.value = val;
    state.value = core.value;
  }

  function clear() {
    core.clear();
    state.value = core.value;
  }

  return { core, state, set, clear };
}

export function useClayDebounce(initialValue, delay = 260, onCommit) {
  const core = waitRef(initialValue, delay);
  const immediate = ref(initialValue);
  const committed = ref(initialValue);
  let pollTimer = null;

  function update(val) {
    immediate.value = val;
    core.value = val;
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = setTimeout(() => {
      committed.value = core.value;
      onCommit?.(core.value);
    }, delay + 15);
  }

  function flush(val) {
    if (pollTimer) clearTimeout(pollTimer);
    immediate.value = val;
    committed.value = val;
    onCommit?.(val);
  }

  return { core, immediate, committed, update, flush };
}

export function useClayThrottle(initialValue, delay = 180, onCommit) {
  const core = paceRef(initialValue, delay);
  const value = ref(initialValue);
  let trailingTimer = null;

  function update(val) {
    core.value = val;
    if (!Object.is(value.value, core.value)) {
      value.value = core.value;
      onCommit?.(core.value);
    }
    if (trailingTimer) clearTimeout(trailingTimer);
    trailingTimer = setTimeout(() => {
      if (!Object.is(value.value, core.value)) {
        value.value = core.value;
        onCommit?.(core.value);
      }
    }, delay + 20);
  }

  return { core, value, update };
}

export function useClayHistory(initialValue, capacity = 25) {
  const core = historyRef(initialValue, capacity);
  const current = ref(initialValue);
  const canUndo = ref(false);
  const canRedo = ref(false);

  const sync = () => {
    current.value = core.value;
    canUndo.value = core.canUndo();
    canRedo.value = core.canRedo();
  };

  return {
    core,
    current,
    canUndo,
    canRedo,
    push(val) {
      core.value = val;
      sync();
    },
    undo() {
      const ok = core.undo();
      sync();
      return ok;
    },
    redo() {
      const ok = core.redo();
      sync();
      return ok;
    },
    clear() {
      core.clearHistory();
      sync();
    },
  };
}

export function useClayLocked(initialValue) {
  const [ro, rawSet] = lockRef(initialValue);
  const state = ref(ro.value);
  return {
    readonlyRef: ro,
    state,
    set(val) {
      rawSet(val);
      state.value = ro.value;
    },
  };
}

export function createQuantityClamp(initial, maxGetter) {
  return limitRef(initial, (next, prev) => {
    const num = Math.floor(Number(next));
    const max = Math.max(1, Number(maxGetter?.() ?? 99));
    if (!Number.isFinite(num)) return Math.min(prev, max);
    return Math.max(1, Math.min(max, num));
  });
}
