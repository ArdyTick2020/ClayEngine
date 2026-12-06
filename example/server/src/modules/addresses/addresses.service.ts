import { Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { StorageService } from '../../common/storage.service';
import type { AddressRecord } from '../../common/types';

export interface AddressInput {
  recipient: string;
  phone: string;
  province: string;
  city: string;
  detail: string;
  postalCode?: string;
  tag?: string;
  isDefault?: boolean;
}

@Injectable()
export class AddressesService {
  constructor(private readonly storage: StorageService) {}

  listByUser(userId: string): AddressRecord[] {
    const all = this.storage.readJson<AddressRecord[]>('addresses.json', []);
    return all
      .filter((a) => a.userId === userId)
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  }

  async create(userId: string, input: AddressInput): Promise<AddressRecord> {
    return this.storage.updateJson<AddressRecord[], AddressRecord>('addresses.json', [], (all) => {
      const userAddresses = all.filter((a) => a.userId === userId);
      const shouldBeDefault = input.isDefault === true || userAddresses.length === 0;
      const nextAll = shouldBeDefault
        ? all.map((a) => (a.userId === userId ? { ...a, isDefault: false } : a))
        : [...all];

      const record: AddressRecord = {
        id: `addr-${crypto.randomBytes(4).toString('hex')}`,
        userId,
        recipient: input.recipient.trim(),
        phone: input.phone.trim(),
        province: input.province.trim(),
        city: input.city.trim(),
        detail: input.detail.trim(),
        postalCode: (input.postalCode ?? '').trim(),
        tag: (input.tag ?? '家').trim() || '家',
        isDefault: shouldBeDefault,
      };

      return { data: [...nextAll, record], result: record };
    });
  }

  async update(userId: string, id: string, patch: Partial<AddressInput>): Promise<AddressRecord> {
    return this.storage.updateJson<AddressRecord[], AddressRecord>('addresses.json', [], (all) => {
      const existing = all.find((a) => a.id === id && a.userId === userId);
      if (!existing) throw new NotFoundException('未找到该收货地址');

      const setDefault = patch.isDefault === true;
      let updatedRecord!: AddressRecord;
      const nextAll = all.map((a) => {
        if (a.userId !== userId) return a;
        if (a.id === id) {
          updatedRecord = {
            ...a,
            ...(patch.recipient !== undefined ? { recipient: patch.recipient.trim() } : {}),
            ...(patch.phone !== undefined ? { phone: patch.phone.trim() } : {}),
            ...(patch.province !== undefined ? { province: patch.province.trim() } : {}),
            ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
            ...(patch.detail !== undefined ? { detail: patch.detail.trim() } : {}),
            ...(patch.postalCode !== undefined ? { postalCode: patch.postalCode.trim() } : {}),
            ...(patch.tag !== undefined ? { tag: patch.tag.trim() || '家' } : {}),
            ...(patch.isDefault !== undefined ? { isDefault: patch.isDefault } : {}),
          };
          return updatedRecord;
        }
        return setDefault ? { ...a, isDefault: false } : a;
      });
      return { data: nextAll, result: updatedRecord };
    });
  }

  async setDefault(userId: string, id: string): Promise<AddressRecord[]> {
    await this.update(userId, id, { isDefault: true });
    return this.listByUser(userId);
  }

  async remove(userId: string, id: string): Promise<AddressRecord[]> {
    await this.storage.updateJson<AddressRecord[], void>('addresses.json', [], (all) => {
      const target = all.find((a) => a.id === id && a.userId === userId);
      if (!target) throw new NotFoundException('未找到该收货地址');
      const remaining = all.filter((a) => !(a.id === id && a.userId === userId));
      if (target.isDefault) {
        const firstUserAddr = remaining.find((a) => a.userId === userId);
        if (firstUserAddr) firstUserAddr.isDefault = true;
      }
      return { data: remaining, result: undefined };
    });
    return this.listByUser(userId);
  }
}
