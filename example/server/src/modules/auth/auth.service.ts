import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import { StorageService } from '../../common/storage.service';
import type { PublicUser, SessionRecord, UserRecord } from '../../common/types';

function hashPassword(password: string, salt?: string): string {
  const realSalt = salt ?? crypto.randomBytes(12).toString('hex');
  const derived = crypto.scryptSync(password, realSalt, 32).toString('hex');
  return `${realSalt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 32).toString('hex');
  const bufA = Buffer.from(hash, 'hex');
  const bufB = Buffer.from(candidate, 'hex');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function toPublicUser(user: UserRecord): PublicUser {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}

@Injectable()
export class AuthService {
  constructor(private readonly storage: StorageService) {}

  async login(email: string, password: string): Promise<{ token: string; user: PublicUser }> {
    const normalizedEmail = email.trim().toLowerCase();
    const users = this.storage.readJson<UserRecord[]>('users.json', []);
    const user = users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('邮箱或密码错误');
    }

    const token = await this.createSession(user.id);
    return { token, user: toPublicUser(user) };
  }

  async register(input: {
    email: string;
    password: string;
    name: string;
    phone?: string;
  }): Promise<{ token: string; user: PublicUser }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const name = input.name.trim();
    if (!name || name.length < 2) {
      throw new BadRequestException('昵称至少需要 2 个字符');
    }

    const created = await this.storage.updateJson<UserRecord[], UserRecord>(
      'users.json',
      [],
      (users) => {
        if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
          throw new ConflictException('该邮箱已被注册');
        }
        const palette = ['#ff9900', '#007185', '#067d62', '#c7511f', '#1a73e8'];
        const user: UserRecord = {
          id: `user-${crypto.randomBytes(4).toString('hex')}`,
          email: normalizedEmail,
          passwordHash: hashPassword(input.password),
          name,
          phone: (input.phone ?? '').trim(),
          tier: '普通会员',
          avatarColor: palette[users.length % palette.length],
          bio: '欢迎来到 ClayMart 购物平台',
          createdAt: new Date().toISOString(),
        };
        return { data: [...users, user], result: user };
      },
    );

    const token = await this.createSession(created.id);
    return { token, user: toPublicUser(created) };
  }

  async logout(token: string): Promise<{ ok: true }> {
    await this.storage.updateJson<SessionRecord[], void>('sessions.json', [], (sessions) => ({
      data: sessions.filter((s) => s.token !== token),
      result: undefined,
    }));
    return { ok: true };
  }

  async updateProfile(
    userId: string,
    patch: { name?: string; phone?: string; bio?: string },
  ): Promise<PublicUser> {
    return this.storage.updateJson<UserRecord[], PublicUser>('users.json', [], (users) => {
      const idx = users.findIndex((u) => u.id === userId);
      if (idx === -1) throw new UnauthorizedException('用户不存在');
      const current = users[idx];
      const nextName = patch.name !== undefined ? patch.name.trim() : current.name;
      if (!nextName || nextName.length < 2 || nextName.length > 40) {
        throw new BadRequestException('昵称长度需在 2-40 个字符之间');
      }
      const updated: UserRecord = {
        ...current,
        name: nextName,
        phone: patch.phone !== undefined ? patch.phone.trim().slice(0, 24) : current.phone,
        bio: patch.bio !== undefined ? patch.bio.trim().slice(0, 160) : current.bio,
      };
      const copy = [...users];
      copy[idx] = updated;
      return { data: copy, result: toPublicUser(updated) };
    });
  }

  private async createSession(userId: string): Promise<string> {
    const token = `cm_${crypto.randomBytes(24).toString('hex')}`;
    const now = Date.now();
    const session: SessionRecord = {
      token,
      userId,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 7 * 24 * 3600 * 1000).toISOString(),
    };
    await this.storage.updateJson<SessionRecord[], void>('sessions.json', [], (sessions) => {
      const active = sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
      return { data: [...active, session], result: undefined };
    });
    return token;
  }
}
