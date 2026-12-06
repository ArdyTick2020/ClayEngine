import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { StorageService } from './storage.service';
import type { AuthenticatedRequest, PublicUser, SessionRecord, UserRecord } from './types';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly storage: StorageService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const rawHeader = req.headers.authorization;
    const header = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('请先登录 ClayMart 账号');
    }

    const token = header.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException('无效的认证令牌');
    }

    const sessions = this.storage.readJson<SessionRecord[]>('sessions.json', []);
    const session = sessions.find((s) => s.token === token);
    if (!session || new Date(session.expiresAt).getTime() <= Date.now()) {
      throw new UnauthorizedException('登录状态已过期，请重新登录');
    }

    const users = this.storage.readJson<UserRecord[]>('users.json', []);
    const user = users.find((u) => u.id === session.userId);
    if (!user) {
      throw new UnauthorizedException('用户不存在或已被移除');
    }

    const { passwordHash: _ignored, ...publicUser } = user;
    req.user = publicUser as PublicUser;
    req.token = token;
    return true;
  }
}
