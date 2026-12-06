import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { StorageService } from '../../common/storage.service';
import type {
  CategoryRecord,
  InventoryRecord,
  ProductRecord,
  PublicUser,
  ReviewRecord,
} from '../../common/types';

export interface ProductQuery {
  q?: string;
  category?: string;
  minPrice?: string;
  maxPrice?: string;
  minRating?: string;
  inStock?: string;
  isDeal?: string;
  sort?: string;
  page?: string;
  pageSize?: string;
}

export interface ProductWithStock extends ProductRecord {
  stock: number;
  warehouse: string;
  lowStock: boolean;
  categoryName: string;
}

@Injectable()
export class ProductsService {
  constructor(private readonly storage: StorageService) {}

  getCategories() {
    const categories = this.storage.readJson<CategoryRecord[]>('categories.json', []);
    const products = this.storage.readJson<ProductRecord[]>('products.json', []);
    const counts = new Map<string, number>();
    for (const p of products) {
      counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
    }
    return categories.map((cat) => ({
      ...cat,
      productCount: counts.get(cat.id) ?? 0,
    }));
  }

  private enrichProducts(products: ProductRecord[]): ProductWithStock[] {
    const inventory = this.storage.readJson<Record<string, InventoryRecord>>('inventory.json', {});
    const categories = this.storage.readJson<CategoryRecord[]>('categories.json', []);
    const catMap = new Map(categories.map((c) => [c.id, c.name]));

    return products.map((p) => {
      const inv = inventory[p.id];
      const stock = inv ? Math.max(0, inv.stock) : 0;
      return {
        ...p,
        stock,
        warehouse: inv?.warehouse ?? '默认中心仓',
        lowStock: stock > 0 && stock <= (inv?.lowStockThreshold ?? 10),
        categoryName: catMap.get(p.categoryId) ?? p.categoryId,
      };
    });
  }

  listProducts(query: ProductQuery) {
    const rawProducts = this.storage.readJson<ProductRecord[]>('products.json', []);
    let items = this.enrichProducts(rawProducts);

    if (query.category && query.category !== 'all') {
      items = items.filter((p) => p.categoryId === query.category);
    }

    if (query.q && query.q.trim()) {
      const tokens = query.q.trim().toLowerCase().split(/\s+/);
      items = items.filter((p) => {
        const hay = `${p.title} ${p.shortTitle} ${p.brand} ${p.categoryName} ${p.summary} ${p.badge}`.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      });
    }

    if (query.minPrice !== undefined && query.minPrice !== '') {
      const min = Number(query.minPrice);
      if (Number.isFinite(min) && min >= 0) items = items.filter((p) => p.price >= min);
    }

    if (query.maxPrice !== undefined && query.maxPrice !== '') {
      const max = Number(query.maxPrice);
      if (Number.isFinite(max) && max >= 0) items = items.filter((p) => p.price <= max);
    }

    if (query.minRating !== undefined && query.minRating !== '') {
      const rating = Number(query.minRating);
      if (Number.isFinite(rating) && rating > 0) items = items.filter((p) => p.rating >= rating);
    }

    if (query.inStock === 'true' || query.inStock === '1') {
      items = items.filter((p) => p.stock > 0);
    }

    if (query.isDeal === 'true' || query.isDeal === '1') {
      items = items.filter((p) => p.isDeal);
    }

    switch (query.sort) {
      case 'price_asc':
        items.sort((a, b) => a.price - b.price);
        break;
      case 'price_desc':
        items.sort((a, b) => b.price - a.price);
        break;
      case 'sales_desc':
        items.sort((a, b) => b.salesVolume - a.salesVolume);
        break;
      case 'rating_desc':
        items.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
        break;
      case 'discount_desc':
        items.sort((a, b) => b.discountPercent - a.discountPercent);
        break;
      default:
        items.sort((a, b) => Number(b.isDeal) - Number(a.isDeal) || b.salesVolume - a.salesVolume);
        break;
    }

    const total = items.length;
    const rawPage = Number(query.page ?? 1);
    const rawPageSize = Number(query.pageSize ?? 12);
    const pageSize = Number.isFinite(rawPageSize) ? Math.min(48, Math.max(1, Math.floor(rawPageSize))) : 12;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Number.isFinite(rawPage) ? Math.min(totalPages, Math.max(1, Math.floor(rawPage))) : 1;
    const start = (page - 1) * pageSize;

    return {
      items: items.slice(start, start + pageSize),
      pagination: { page, pageSize, total, totalPages },
    };
  }

  getProductDetail(id: string) {
    const products = this.storage.readJson<ProductRecord[]>('products.json', []);
    const found = products.find((p) => p.id === id);
    if (!found) {
      throw new NotFoundException(`未找到商品 (${id})`);
    }
    const [enriched] = this.enrichProducts([found]);
    const allReviews = this.storage.readJson<ReviewRecord[]>('reviews.json', []);
    const reviews = allReviews
      .filter((r) => r.productId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const related = this.enrichProducts(
      products.filter((p) => p.id !== id && p.categoryId === found.categoryId).slice(0, 4),
    );

    return {
      ...enriched,
      reviews,
      related,
    };
  }

  getAnalyticsOverview() {
    const categories = this.storage.readJson<CategoryRecord[]>('categories.json', []);
    const products = this.enrichProducts(
      this.storage.readJson<ProductRecord[]>('products.json', []),
    );

    const byCategory = categories.map((cat) => {
      const list = products.filter((p) => p.categoryId === cat.id);
      const totalSales = list.reduce((s, p) => s + p.salesVolume, 0);
      const totalStock = list.reduce((s, p) => s + p.stock, 0);
      const avgPrice = list.length
        ? Number((list.reduce((s, p) => s + p.price, 0) / list.length).toFixed(0))
        : 0;
      const avgRating = list.length
        ? Number((list.reduce((s, p) => s + p.rating, 0) / list.length).toFixed(2))
        : 0;
      return {
        categoryId: cat.id,
        name: cat.name,
        color: cat.color,
        productCount: list.length,
        totalSales,
        totalStock,
        avgPrice,
        avgRating,
      };
    });

    return {
      totalProducts: products.length,
      inStockProducts: products.filter((p) => p.stock > 0).length,
      dealProducts: products.filter((p) => p.isDeal).length,
      totalSalesVolume: products.reduce((s, p) => s + p.salesVolume, 0),
      byCategory,
    };
  }

  async addReview(
    productId: string,
    user: PublicUser,
    input: { rating: number; title: string; content: string },
  ): Promise<ReviewRecord> {
    if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
      throw new BadRequestException('评分必须为 1-5 的整数');
    }
    const products = this.storage.readJson<ProductRecord[]>('products.json', []);
    if (!products.some((p) => p.id === productId)) {
      throw new NotFoundException(`未找到商品 (${productId})`);
    }

    const review: ReviewRecord = {
      id: `rev-${crypto.randomBytes(4).toString('hex')}`,
      productId,
      userId: user.id,
      userName: user.name.split(' ')[0],
      rating: input.rating,
      title: input.title.trim(),
      content: input.content.trim(),
      verified: true,
      helpful: 0,
      createdAt: new Date().toISOString(),
    };

    await this.storage.runTransaction(async () => {
      await this.storage.updateJson<ReviewRecord[], void>('reviews.json', [], (list) => ({
        data: [review, ...list],
        result: undefined,
      }));
      await this.storage.updateJson<ProductRecord[], void>('products.json', [], (list) => ({
        data: list.map((p) => {
          if (p.id !== productId) return p;
          const nextCount = p.reviewCount + 1;
          const nextRating = Number(((p.rating * p.reviewCount + review.rating) / nextCount).toFixed(2));
          return { ...p, reviewCount: nextCount, rating: nextRating };
        }),
        result: undefined,
      }));
    });

    return review;
  }
}
