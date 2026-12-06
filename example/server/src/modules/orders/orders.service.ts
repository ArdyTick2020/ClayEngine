import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import { StorageService } from '../../common/storage.service';
import type {
  AddressRecord,
  CartRecord,
  CategoryRecord,
  IdempotencyEntry,
  InventoryRecord,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  ProductRecord,
} from '../../common/types';

export interface CreateOrderInput {
  addressId: string;
  paymentMethod?: string;
  deliveryMethod?: 'STANDARD' | 'EXPRESS';
  note?: string;
  payNow?: boolean;
  /** 可选直接指定立即购买项；不传则从购物车已勾选商品结算 */
  directItems?: Array<{ productId: string; quantity: number }>;
  idempotencyKey?: string;
}

@Injectable()
export class OrdersService {
  constructor(private readonly storage: StorageService) {}

  listByUser(userId: string, status?: string): OrderRecord[] {
    const orders = this.storage.readJson<OrderRecord[]>('orders.json', []);
    return orders
      .filter((o) => o.userId === userId && (!status || status === 'ALL' || o.status === status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getDetail(userId: string, orderId: string): OrderRecord {
    const orders = this.storage.readJson<OrderRecord[]>('orders.json', []);
    const found = orders.find((o) => o.id === orderId && o.userId === userId);
    if (!found) throw new NotFoundException(`未找到订单 (${orderId})`);
    return found;
  }

  async createOrder(
    userId: string,
    input: CreateOrderInput,
  ): Promise<{ order: OrderRecord; duplicate: boolean }> {
    return this.storage.runTransaction(async () => {
      const idemKey = input.idempotencyKey?.trim();
      if (idemKey) {
        const idemMap = this.storage.readJson<Record<string, IdempotencyEntry>>(
          'idempotency.json',
          {},
        );
        const existingIdem = idemMap[`${userId}:${idemKey}`];
        if (existingIdem) {
          const allOrders = this.storage.readJson<OrderRecord[]>('orders.json', []);
          const existingOrder = allOrders.find((o) => o.id === existingIdem.orderId);
          if (existingOrder) {
            return { order: existingOrder, duplicate: true };
          }
        }
      }

      const addresses = this.storage.readJson<AddressRecord[]>('addresses.json', []);
      const address = addresses.find((a) => a.id === input.addressId && a.userId === userId);
      if (!address) {
        throw new BadRequestException('请选择有效的收货地址');
      }

      const products = this.storage.readJson<ProductRecord[]>('products.json', []);
      const productMap = new Map(products.map((p) => [p.id, p]));
      const inventory = this.storage.readJson<Record<string, InventoryRecord>>(
        'inventory.json',
        {},
      );
      const carts = this.storage.readJson<Record<string, CartRecord>>('carts.json', {});

      const useDirect = Array.isArray(input.directItems) && input.directItems.length > 0;
      const requestedLines = useDirect
        ? input.directItems!
        : (carts[userId]?.items ?? [])
            .filter((it) => it.selected)
            .map((it) => ({ productId: it.productId, quantity: it.quantity }));

      if (requestedLines.length === 0) {
        throw new BadRequestException('请至少选择一件商品进行结算');
      }

      // 合并相同商品 ID 的数量，防止拆分绕过库存校验
      const mergedQty = new Map<string, number>();
      for (const line of requestedLines) {
        if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) {
          throw new BadRequestException(`商品 ${line.productId} 购买数量无效`);
        }
        mergedQty.set(line.productId, (mergedQty.get(line.productId) ?? 0) + line.quantity);
      }

      const orderItems: OrderItemRecord[] = [];
      for (const [productId, quantity] of mergedQty.entries()) {
        const product = productMap.get(productId);
        if (!product) {
          throw new NotFoundException(`商品不存在 (${productId})`);
        }
        const inv = inventory[productId];
        const available = inv ? Math.max(0, inv.stock) : 0;
        if (quantity > available) {
          throw new ConflictException(
            `「${product.shortTitle}」库存不足：当前仅剩 ${available} 件，请求购买 ${quantity} 件`,
          );
        }
        orderItems.push({
          productId,
          title: product.shortTitle,
          categoryId: product.categoryId,
          unitPrice: product.price,
          quantity,
          subtotal: Number((product.price * quantity).toFixed(2)),
          motif: product.motif,
          theme: product.theme,
        });
      }

      const subtotal = Number(orderItems.reduce((s, it) => s + it.subtotal, 0).toFixed(2));
      const deliveryMethod: 'STANDARD' | 'EXPRESS' =
        input.deliveryMethod === 'EXPRESS' ? 'EXPRESS' : 'STANDARD';
      const shippingFee = deliveryMethod === 'EXPRESS' ? 18 : subtotal >= 199 ? 0 : 12;
      const discount = subtotal >= 2000 ? 100 : subtotal >= 1000 ? 40 : 0;
      const totalAmount = Number(Math.max(0, subtotal + shippingFee - discount).toFixed(2));

      const now = new Date();
      const iso = now.toISOString();
      const dateCode = iso.slice(0, 10).replace(/-/g, '');
      const suffix = crypto.randomInt(1000, 9999);
      const orderId = `ORD-${dateCode}-${suffix}`;

      const payNow = input.payNow !== false;
      const status: OrderStatus = payNow ? 'PAID' : 'PENDING_PAYMENT';
      const timeline: OrderRecord['timeline'] = [
        { status: 'PENDING_PAYMENT', time: iso, label: '订单已提交（已锁定库存）' },
      ];
      if (payNow) {
        timeline.push({
          status: 'PAID',
          time: iso,
          label: '模拟支付成功，仓库配货中',
        });
      }

      const order: OrderRecord = {
        id: orderId,
        userId,
        status,
        paymentMethod: input.paymentMethod ?? 'SIMULATED_CARD',
        deliveryMethod,
        shippingFee,
        subtotal,
        discount,
        totalAmount,
        note: (input.note ?? '').trim().slice(0, 200),
        addressSnapshot: { ...address },
        items: orderItems,
        timeline,
        createdAt: iso,
        updatedAt: iso,
      };

      // 扣减库存 + 累加销量 + 清理已下单购物车项 + 持久化订单与幂等记录
      const nextInventory = { ...inventory };
      for (const item of orderItems) {
        const inv = nextInventory[item.productId];
        nextInventory[item.productId] = {
          ...inv,
          stock: inv.stock - item.quantity,
          updatedAt: iso,
        };
      }
      await this.storage.writeJson('inventory.json', nextInventory);

      const nextProducts = products.map((p) => {
        const bought = mergedQty.get(p.id);
        return bought ? { ...p, salesVolume: p.salesVolume + bought } : p;
      });
      await this.storage.writeJson('products.json', nextProducts);

      if (!useDirect && carts[userId]) {
        const boughtIds = new Set(orderItems.map((it) => it.productId));
        const nextCart: CartRecord = {
          userId,
          updatedAt: iso,
          items: carts[userId].items.filter((it) => !(it.selected && boughtIds.has(it.productId))),
        };
        await this.storage.writeJson('carts.json', { ...carts, [userId]: nextCart });
      }

      const allOrders = this.storage.readJson<OrderRecord[]>('orders.json', []);
      await this.storage.writeJson('orders.json', [order, ...allOrders]);

      if (idemKey) {
        const idemMap = this.storage.readJson<Record<string, IdempotencyEntry>>(
          'idempotency.json',
          {},
        );
        idemMap[`${userId}:${idemKey}`] = { orderId, userId, createdAt: iso };
        await this.storage.writeJson('idempotency.json', idemMap);
      }

      return { order, duplicate: false };
    });
  }

  async payOrder(userId: string, orderId: string): Promise<OrderRecord> {
    return this.transitionStatus(userId, orderId, ['PENDING_PAYMENT'], 'PAID', '模拟支付成功，等待仓库发货');
  }

  async shipOrder(userId: string, orderId: string): Promise<OrderRecord> {
    const tracking = `CM${crypto.randomInt(1000000, 9999999)}`;
    return this.transitionStatus(
      userId,
      orderId,
      ['PAID'],
      'SHIPPED',
      `仓库已发出（模拟物流单号 ${tracking}）`,
      { trackingNumber: tracking },
    );
  }

  async deliverOrder(userId: string, orderId: string): Promise<OrderRecord> {
    return this.transitionStatus(userId, orderId, ['SHIPPED'], 'DELIVERED', '确认收货，交易完成');
  }

  async cancelOrder(userId: string, orderId: string, reason?: string): Promise<OrderRecord> {
    return this.storage.runTransaction(async () => {
      const orders = this.storage.readJson<OrderRecord[]>('orders.json', []);
      const idx = orders.findIndex((o) => o.id === orderId && o.userId === userId);
      if (idx === -1) throw new NotFoundException(`未找到订单 (${orderId})`);
      const current = orders[idx];
      if (current.status === 'CANCELLED') {
        throw new ConflictException('该订单已取消，请勿重复操作');
      }
      if (current.status === 'SHIPPED' || current.status === 'DELIVERED') {
        throw new BadRequestException('已发货或已签收的订单不支持直接取消');
      }

      const iso = new Date().toISOString();
      const note = reason?.trim() ? `（原因：${reason.trim().slice(0, 80)}）` : '';
      const updated: OrderRecord = {
        ...current,
        status: 'CANCELLED',
        updatedAt: iso,
        timeline: [
          ...current.timeline,
          { status: 'CANCELLED', time: iso, label: `订单已取消，库存已回滚${note}` },
        ],
      };

      // 回滚库存与销量
      const inventory = this.storage.readJson<Record<string, InventoryRecord>>(
        'inventory.json',
        {},
      );
      for (const item of current.items) {
        if (inventory[item.productId]) {
          inventory[item.productId] = {
            ...inventory[item.productId],
            stock: inventory[item.productId].stock + item.quantity,
            updatedAt: iso,
          };
        }
      }
      await this.storage.writeJson('inventory.json', inventory);

      const qtyMap = new Map(current.items.map((it) => [it.productId, it.quantity]));
      const products = this.storage.readJson<ProductRecord[]>('products.json', []);
      await this.storage.writeJson(
        'products.json',
        products.map((p) => {
          const restored = qtyMap.get(p.id);
          return restored ? { ...p, salesVolume: Math.max(0, p.salesVolume - restored) } : p;
        }),
      );

      const nextOrders = [...orders];
      nextOrders[idx] = updated;
      await this.storage.writeJson('orders.json', nextOrders);
      return updated;
    });
  }

  private async transitionStatus(
    userId: string,
    orderId: string,
    allowedFrom: OrderStatus[],
    target: OrderStatus,
    label: string,
    extraPatch?: Partial<OrderRecord>,
  ): Promise<OrderRecord> {
    return this.storage.updateJson<OrderRecord[], OrderRecord>('orders.json', [], (orders) => {
      const idx = orders.findIndex((o) => o.id === orderId && o.userId === userId);
      if (idx === -1) throw new NotFoundException(`未找到订单 (${orderId})`);
      const current = orders[idx];
      if (!allowedFrom.includes(current.status)) {
        throw new BadRequestException(`当前订单状态 (${current.status}) 不允许流转为 ${target}`);
      }
      const iso = new Date().toISOString();
      const updated: OrderRecord = {
        ...current,
        ...extraPatch,
        status: target,
        updatedAt: iso,
        timeline: [...current.timeline, { status: target, time: iso, label }],
      };
      const copy = [...orders];
      copy[idx] = updated;
      return { data: copy, result: updated };
    });
  }

  getSpendingAnalytics(userId: string) {
    const orders = this.storage
      .readJson<OrderRecord[]>('orders.json', [])
      .filter((o) => o.userId === userId);
    const categories = this.storage.readJson<CategoryRecord[]>('categories.json', []);
    const catMap = new Map(categories.map((c) => [c.id, c]));

    const validOrders = orders.filter((o) => o.status !== 'CANCELLED');
    const byCat = new Map<string, number>();
    const byMonth = new Map<string, number>();

    for (const order of validOrders) {
      const month = order.createdAt.slice(0, 7);
      byMonth.set(month, Number(((byMonth.get(month) ?? 0) + order.totalAmount).toFixed(2)));
      for (const item of order.items) {
        byCat.set(item.categoryId, Number(((byCat.get(item.categoryId) ?? 0) + item.subtotal).toFixed(2)));
      }
    }

    const totalSpent = Number(validOrders.reduce((s, o) => s + o.totalAmount, 0).toFixed(2));
    const statusCounts: Record<string, number> = {
      ALL: orders.length,
      PENDING_PAYMENT: 0,
      PAID: 0,
      SHIPPED: 0,
      DELIVERED: 0,
      CANCELLED: 0,
    };
    for (const o of orders) {
      statusCounts[o.status] = (statusCounts[o.status] ?? 0) + 1;
    }

    return {
      totalSpent,
      validOrderCount: validOrders.length,
      statusCounts,
      byCategory: Array.from(byCat.entries())
        .map(([categoryId, amount]) => ({
          categoryId,
          name: catMap.get(categoryId)?.name ?? categoryId,
          color: catMap.get(categoryId)?.color ?? '#232f3e',
          amount,
        }))
        .sort((a, b) => b.amount - a.amount),
      byMonth: Array.from(byMonth.entries())
        .map(([month, amount]) => ({ month, amount }))
        .sort((a, b) => a.month.localeCompare(b.month)),
    };
  }
}
