import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * 集中式 JSON 资源存储服务（统一读写 example/server/resource）
 * - 按文件排队串行更新，防止并发写入损坏数据
 * - 原子写入（.tmp -> rename）+ .bak 备份
 * - 文件缺失或 JSON 损坏时自动尝试从 .bak 恢复，仍失败则返回安全默认值并记录告警
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly resourceDir: string;
  private readonly queues = new Map<string, Promise<unknown>>();
  private globalTxQueue: Promise<unknown> = Promise.resolve();

  constructor() {
    this.resourceDir = process.env.CLAYMART_RESOURCE_DIR
      ? path.resolve(process.env.CLAYMART_RESOURCE_DIR)
      : path.resolve(__dirname, '..', '..', 'resource');
    fs.mkdirSync(this.resourceDir, { recursive: true });
  }

  public getResourceDir(): string {
    return this.resourceDir;
  }

  private resolveSafePath(fileName: string): string {
    if (!/^[a-z0-9._-]+\.json$/i.test(fileName)) {
      throw new Error(`Invalid resource file name: ${fileName}`);
    }
    return path.join(this.resourceDir, fileName);
  }

  public readJson<T>(fileName: string, fallback: T): T {
    const filePath = this.resolveSafePath(fileName);
    const backupPath = `${filePath}.bak`;

    if (!fs.existsSync(filePath)) {
      if (fs.existsSync(backupPath)) {
        try {
          const recovered = JSON.parse(fs.readFileSync(backupPath, 'utf8')) as T;
          this.writeAtomicSync(filePath, recovered);
          this.logger.warn(`Resource ${fileName} missing; recovered from .bak`);
          return recovered;
        } catch {
          this.logger.error(`Backup ${fileName}.bak is also unreadable; using fallback`);
        }
      }
      this.logger.warn(`Resource ${fileName} not found; initializing fallback`);
      return structuredClone(fallback);
    }

    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      if (!raw.trim()) throw new Error('Empty JSON file');
      return JSON.parse(raw) as T;
    } catch (err) {
      this.logger.error(
        `Corrupted JSON in ${fileName}: ${err instanceof Error ? err.message : String(err)}`,
      );
      if (fs.existsSync(backupPath)) {
        try {
          const recovered = JSON.parse(fs.readFileSync(backupPath, 'utf8')) as T;
          this.writeAtomicSync(filePath, recovered);
          this.logger.warn(`Recovered ${fileName} from backup`);
          return recovered;
        } catch {
          this.logger.error(`Backup recovery failed for ${fileName}; using fallback`);
        }
      }
      return structuredClone(fallback);
    }
  }

  private writeAtomicSync<T>(filePath: string, data: T): void {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const serialized = `${JSON.stringify(data, null, 2)}\n`;
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
    const backupPath = `${filePath}.bak`;

    if (fs.existsSync(filePath)) {
      try {
        const existing = fs.readFileSync(filePath, 'utf8');
        JSON.parse(existing);
        fs.writeFileSync(backupPath, existing, 'utf8');
      } catch {
        // 原文件已损坏时不覆盖有效备份
      }
    }

    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, filePath);
  }

  public async writeJson<T>(fileName: string, data: T): Promise<void> {
    const filePath = this.resolveSafePath(fileName);
    await this.enqueue(fileName, () => {
      this.writeAtomicSync(filePath, data);
    });
  }

  public async updateJson<T, R = T>(
    fileName: string,
    fallback: T,
    updater: (current: T) => { data: T; result: R } | Promise<{ data: T; result: R }>,
  ): Promise<R> {
    const filePath = this.resolveSafePath(fileName);
    return this.enqueue(fileName, async () => {
      const current = this.readJson<T>(fileName, fallback);
      const { data, result } = await updater(current);
      this.writeAtomicSync(filePath, data);
      return result;
    });
  }

  /** 跨多文件事务串行化（如创建/取消订单同时读写 inventory / carts / orders / idempotency） */
  public async runTransaction<R>(work: () => R | Promise<R>): Promise<R> {
    const prev = this.globalTxQueue;
    let release!: () => void;
    this.globalTxQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await work();
    } finally {
      release();
    }
  }

  private enqueue<R>(key: string, fn: () => R | Promise<R>): Promise<R> {
    const prev = this.queues.get(key) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    this.queues.set(
      key,
      next.then(
        () => undefined,
        () => undefined,
      ),
    );
    return next;
  }
}
