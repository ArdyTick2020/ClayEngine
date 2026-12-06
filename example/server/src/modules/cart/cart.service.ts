import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { StorageService } from '../../common/storage.service';
import type { CartRecord, InventoryRecord, ProductRecord } from '../../common/types';

@Injectable()
export class CartService {
  constructor(private readonly storage: StorageService) {}

  private hydrateCart(userId: string, cart: CartRecord | undefined) {
    const products = this.storage.readJson<ProductRecord[]>('products.json', []);
    const inventory = this.storage.readJson<Record<string, InventoryRecord>>('inventory.json', {});
    const productMap = new Map(products.map((p) => [p.id, p]));
    const rawItems = cart?.items ?? [];

    const items = rawItems
      .map((entry) => {
        const product = productMap.get(entry.productId);
        if (!product) return null;
        const inv = inventory[entry.productId];
        const stock = inv ? Math.max(0, inv.stock) : 0;
        const unitPrice = product.price;
        const stockInsufficient = entry.quantity > stock;
        const subtotal = Number((unitPrice * entry.quantity).toFixed(2));
        return {
          productId: entry.productId,
          title: product.title,
          shortTitle: product.shortTitle,
          brand: product.brand,
          categoryId: product.categoryId,
          motif: product.motif,
          theme: product.theme,
          isPrime: product.isPrime,
          unitPrice,
          originalPrice: product.originalPrice,
          stock,
          warehouse: inv?.warehouse ?? '默认中心仓',
          quantity: entry.quantity,
          selected: entry.selected && stock > 0,
          stockInsufficient,
          subtotal,
          addedAt: entry.addedAt,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const totalCount = items.reduce((s, it) => s + it.quantity, 0);
    const selectedItems = items.filter((it) => it.selected && !it.stockInsufficient);
    const selectedCount = selectedItems.reduce((s, it) => s + it.quantity, 0);
    const selectedSubtotal = Number(
      selectedItems.reduce((s, it) => s + it.subtotal, 0).toFixed(2),
    );
    const savedAmount = Number(
      selectedItems
        .reduce((s, it) => s + Math.max(0, it.originalPrice - it.unitPrice) * it.quantity, 0)
        .toFixed(2),
    );
    const freeShippingThreshold = 199;
    const standardShippingFee =
      selectedSubtotal === 0 || selectedSubtotal >= freeShippingThreshold ? 0 : 12;

    return {
      userId,
      items,
      summary: {
        totalCount,
        selectedCount,
        selectedSubtotal,
        savedAmount,
        freeShippingThreshold,
        standardShippingFee,
        estimatedTotal: Number((selectedSubtotal + standardShippingFee).toFixed(2)),
        hasStockIssue: items.some((it) => it.selected && it.stockInsufficient),
      },
      updatedAt: cart?.updatedAt ?? new Date().toISOString(),
    };
  }

  getCart(userId: string) {
    const carts = this.storage.readJson<Record<string, CartRecord>>('carts.json', {});
    return this.hydrateCart(userId, carts[userId]);
  }

  async addItem(userId: string, productId: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new BadRequestException('加购数量必须为 1-99 之间的整数');
    }
    const products = this.storage.readJson<ProductRecord[]>('products.json', []);
    const product = products.find((p) => p.id === productId);
    if (!product) {
      throw new NotFoundException(`商品不存在 (${productId})`);
    }
    const inventory = this.storage.readJson<Record<string, InventoryRecord>>('inventory.json', {});
    const stock = inventory[productId]?.stock ?? 0;
    if (stock <= 0) {
      throw new BadRequestException(`「${product.shortTitle}」当前已售罄，暂时无法加入购物车`);
    }

    const updatedCart = await this.storage.updateJson<Record<string, CartRecord>, CartRecord>(
      'carts.json',
      {},
      (carts) => {
        const current: CartRecord = carts[userId] ?? {
          userId,
          updatedAt: new Date().toISOString(),
          items: [],
        };
        const existing = current.items.find((it) => it.productId === productId);
        const nextQty = (existing?.quantity ?? 0) + quantity;
        if (nextQty > stock) {
          throw new BadRequestException(
            `「${product.shortTitle}」库存不足：当前库存 ${stock} 件，购物车已有 ${existing?.quantity ?? 0} 件`,
          );
        }
        const now = new Date().toISOString();
        const items = existing
          ? current.items.map((it) =>
              it.productId === productId ? { ...it, quantity: nextQty, selected: true } : it,
            )
          : [{ productId, quantity, selected: true, addedAt: now }, ...current.items];
        const nextCart: CartRecord = { userId, updatedAt: now, items };
        return { data: { ...carts, [userId]: nextCart }, result: nextCart };
      },
    );

    return this.hydrateCart(userId, updatedCart);
  }

  async updateItem(
    userId: string,
    productId: string,
    patch: { quantity?: number; selected?: boolean },
  ) {
    if (patch.quantity !== undefined) {
      if (!Number.isInteger(patch.quantity) || patch.quantity < 1 || patch.quantity > 99) {
        throw new BadRequestException('商品数量必须为 1-99 之间的整数');
      }
      const inventory = this.storage.readJson<Record<string, InventoryRecord>>('inventory.json', {});
      const stock = inventory[productId]?.stock ?? 0;
      if (patch.quantity > stock) {
        throw new BadRequestException(`库存不足，最多可购买 ${stock} 件`);
      }
    }

    const updatedCart = await this.storage.updateJson<Record<string, CartRecord>, CartRecord>(
      'carts.json',
      {},
      (carts) => {
        const current = carts[userId];
        if (!current || !current.items.some((it) => it.productId === productId)) {
          throw new NotFoundException('购物车中未找到该商品');
        }
        const items = current.items.map((it) =>
          it.productId === productId
            ? {
                ...it,
                ...(patch.quantity !== undefined ? { quantity: patch.quantity } : {}),
                ...(patch.selected !== undefined ? { selected: patch.selected } : {}),
              }
            : it,
        );
        const nextCart: CartRecord = { userId, updatedAt: new Date().toISOString(), items };
        return { data: { ...carts, [userId]: nextCart }, result: nextCart };
      },
    );

    return this.hydrateCart(userId, updatedCart);
  }

  async selectAll(userId: string, selected: boolean) {
    const updatedCart = await this.storage.updateJson<Record<string, CartRecord>, CartRecord>(
      'carts.json',
      {},
      (carts) => {
        const current: CartRecord = carts[userId] ?? {
          userId,
          updatedAt: new Date().toISOString(),
          items: [],
        };
        const items = current.items.map((it) => ({ ...it, selected }));
        const nextCart: CartRecord = { userId, updatedAt: new Date().toISOString(), items };
        return { data: { ...carts, [userId]: nextCart }, result: nextCart };
      },
    );
    return this.hydrateCart(userId, updatedCart);
  }

  async removeItem(userId: string, productId: string) {
    const updatedCart = await this.storage.updateJson<Record<string, CartRecord>, CartRecord>(
      'carts.json',
      {},
      (carts) => {
        const current: CartRecord = carts[userId] ?? {
          userId,
          updatedAt: new Date().toISOString(),
          items: [],
        };
        const nextCart: CartRecord = {
          userId,
          updatedAt: new Date().toISOString(),
          items: current.items.filter((it) => it.productId !== productId),
        };
        return { data: { ...carts, [userId]: nextCart }, result: nextCart };
      },
    );
    return this.hydrateCart(userId, updatedCart);
  }

  async clearCart(userId: string) {
    const empty: CartRecord = { userId, updatedAt: new Date().toISOString(), items: [] };
    await this.storage.updateJson<Record<string, CartRecord>, void>('carts.json', {}, (carts) => ({
      data: { ...carts, [userId]: empty },
      result: undefined,
    }));
    return this.hydrateCart(userId, empty);
  }
}
