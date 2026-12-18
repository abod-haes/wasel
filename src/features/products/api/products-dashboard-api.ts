import { env } from '@/env';
import { IMAGE_UPLOAD_CONFIG } from '@/features/products/api/image-upload-config';
import { productDetailApi as legacyProductDetailApi } from '@/features/products/api/product-detail-api';
import { productsApi as legacyProductsApi } from '@/features/products/api/products-api';
import { dashboardCreateProductSchema, dashboardUpdateProductSchema } from '@/features/products/schemas/product-form-schema';
import type {
  DashboardProductInput,
  DashboardProductUpdate,
  ProductPricingInput,
  ProductPriceRange,
  ProductVariant,
  Product,
  ProductBrief,
  ProductVariantInput,
  ProductWeightUnit,
  ProductsFilter,
} from '@/features/products/types/product-types';
import { apiClient } from '@/services/api/client';
import { toPaginatedData } from '@/services/api/pagination';
import type { ApiPaginatedResult, PaginatedData, PaginationParams } from '@/types/api';

interface ProductImageApiResponse { id?: string; Id?: string; imagePath?: string; ImagePath?: string; thumbnailPath?: string | null; ThumbnailPath?: string | null; isMain?: boolean; IsMain?: boolean; }
type ProductVariantApiResponse = ProductVariant;
interface ProductCategoryApiResponse { id?: string; Id?: string; name?: string; Name?: string; }
interface ProductApiResponse {
  id?: string; Id?: string; name?: string; Name?: string; code?: string; Code?: string;
  brandId?: string; BrandId?: string; brand?: string; Brand?: string;
  marketUserId?: string; MarketUserId?: string; marketName?: string; MarketName?: string;
  type?: string; Type?: string; weight?: number; Weight?: number; weightUnit?: ProductWeightUnit; WeightUnit?: ProductWeightUnit;
  description?: string; Description?: string;
  priceRange: ProductPriceRange; defaultVariantId: string;
  hasActiveOffer?: boolean; HasActiveOffer?: boolean;
  thumbnailPath?: string | null; ThumbnailPath?: string | null;
  images?: ProductImageApiResponse[]; Images?: ProductImageApiResponse[];
  variants?: ProductVariantApiResponse[]; Variants?: ProductVariantApiResponse[]; categories?: ProductCategoryApiResponse[]; Categories?: ProductCategoryApiResponse[];
  isFavourite?: boolean; IsFavourite?: boolean; isInCart?: boolean; IsInCart?: boolean; cartQuantity?: number; CartQuantity?: number;
}
interface ProductBriefApiResponse { id?: string; Id?: string; name?: string; Name?: string; parCode?: string; ParCode?: string; brandId?: string; BrandId?: string; brand?: string; Brand?: string; marketUserId?: string; MarketUserId?: string; marketName?: string; MarketName?: string; type?: string; Type?: string; weight?: number; Weight?: number; weightUnit?: ProductWeightUnit; WeightUnit?: ProductWeightUnit; }
type ProductPaginatedResponse = Partial<ApiPaginatedResult<ProductApiResponse>> & { items?: ProductApiResponse[] };

const normalizeOptionalText = (value?: unknown): string | undefined => {
  if (value == null) return undefined;
  const normalized = String(value).trim();
  return normalized ? normalized : undefined;
};

const mapProduct = (product: ProductApiResponse): Product => {
  const images = product.images ?? product.Images ?? [];
  const variants = product.variants ?? product.Variants ?? [];
  const categories = product.categories ?? product.Categories ?? [];
  const range = product.priceRange;
  if (!range || !Number.isFinite(range.min) || !Number.isFinite(range.max) || range.min < 0 || range.max < range.min || !['USD', 'SYP', 'TRY'].includes(range.currency) ||
      !product.defaultVariantId || !variants.some(v => v.id === product.defaultVariantId) ||
      variants.some(v => !v.id || v.id === product.id || typeof v.originalBasePrice !== 'number' || !Number.isFinite(v.originalBasePrice) || typeof v.price !== 'number' || !Number.isFinite(v.price) || v.price < 0 || v.originalBasePrice < 0)) {
    throw new Error('بيانات المنتج لا تطابق عقد تسعير النكهات الجديد.');
  }

  return {
    id: product.id ?? product.Id ?? '', name: product.name ?? product.Name ?? '', code: product.code ?? product.Code ?? '',
    brandId: normalizeOptionalText(product.brandId ?? product.BrandId),
    brand: normalizeOptionalText(product.brand ?? product.Brand),
    marketUserId: normalizeOptionalText(product.marketUserId ?? product.MarketUserId),
    marketName: normalizeOptionalText(product.marketName ?? product.MarketName),
    type: normalizeOptionalText(product.type ?? product.Type),
    weight: product.weight ?? product.Weight, weightUnit: product.weightUnit ?? product.WeightUnit,
    description: normalizeOptionalText(product.description ?? product.Description),
    price: range.min, // legacy view-only projection; not a purchase/write amount
    priceRange: range,
    defaultVariantId: product.defaultVariantId,
    hasActiveOffer: product.hasActiveOffer ?? product.HasActiveOffer ?? false,
    thumbnailPath: product.thumbnailPath ?? product.ThumbnailPath ?? null,
    images: images.map((image) => ({ id: image.id ?? image.Id ?? '', imagePath: image.imagePath ?? image.ImagePath ?? '', thumbnailPath: image.thumbnailPath ?? image.ThumbnailPath ?? null, isMain: image.isMain ?? image.IsMain ?? false })),
    variants: [...variants].sort((first, second) => first.sortOrder - second.sortOrder),
    categories: categories.map((category) => ({ id: category.id ?? category.Id ?? '', name: category.name ?? category.Name ?? '' })),
    isFavourite: product.isFavourite ?? product.IsFavourite ?? false,
    isInCart: product.isInCart ?? product.IsInCart ?? false,
    cartQuantity: product.cartQuantity ?? product.CartQuantity ?? 0,
  };
};

const normalizeCategoryIds = (payload: { categoryId?: string; categoryIds?: string[] }): string[] => {
  const values = [...(payload.categoryIds ?? []), ...(payload.categoryId ? [payload.categoryId] : [])];
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
};

const appendVariantsToFormData = (formData: FormData, variants?: ProductVariantInput[], pricing?: ProductPricingInput): void => {
  if (variants == null) return;
  const variantImages: File[] = [];
  const variantsJson = variants.map((variant, index) => {
    const item: Record<string, unknown> = { name: variant.name.trim(), sortOrder: variant.sortOrder ?? index, ...(variant.isDefault ? { isDefault: true } : {}) };
    if (pricing?.mode === 'perVariant') item.price = variant.price;
    for (const key of ['code', 'barcode', 'weight', 'weightUnit'] as const) if (variant[key] != null) item[key] = variant[key];
    if (variant.id) item.id = variant.id;
    if (variant.imageFile) { item.imageIndex = variantImages.length; variantImages.push(variant.imageFile); }
    else if (variant.imageId) item.imageId = variant.imageId;
    else if (variant.imagePath) item.imagePath = variant.imagePath;
    return item;
  });
  formData.append('VariantsJson', JSON.stringify(variantsJson));
  variantImages.forEach((file) => formData.append('VariantImages', file));
};

const appendPricing = (formData: FormData, pricing?: ProductPricingInput) => {
  if (!pricing) return;
  formData.append('PricingMode', pricing.mode);
  if (pricing.mode === 'uniform') formData.append('UniformPrice', String(pricing.price));
};

const appendCreateFields = (formData: FormData, payload: DashboardProductInput & { marketUserId: string }): void => {
  formData.append('Name', payload.name.trim());
  formData.append('Code', payload.code.trim());
  appendPricing(formData, payload.pricing);
  if (payload.brandId?.trim()) formData.append('BrandId', payload.brandId.trim());
  else if (payload.brand?.trim()) formData.append('Brand', payload.brand.trim());
  formData.append('MarketUserId', payload.marketUserId.trim());
  if (payload.type?.trim()) formData.append('Type', payload.type.trim());
  if (payload.weight != null) formData.append('Weight', String(payload.weight));
  if (payload.weightUnit) formData.append('WeightUnit', payload.weightUnit);
  if (payload.description != null) formData.append('Description', payload.description.trim());
  normalizeCategoryIds(payload).forEach((categoryId) => formData.append('CategoryIds', categoryId));
  if (payload.imageFile) formData.append('Image', payload.imageFile);
  appendVariantsToFormData(formData, payload.variants, payload.pricing);
};

export interface CatalogWorkbookResult {
  dryRun: boolean;
  productRows: number;
  flavorRows: number;
  updatedProducts: number;
  updatedFlavors: number;
  changes: Array<{ entityType?: string | null; entityId: string; field?: string | null; before?: string | null; after?: string | null }>;
}
export const productsDashboardApi = {
  async getProducts(filters: ProductsFilter, pagination: PaginationParams, signal?: AbortSignal): Promise<PaginatedData<Product>> {
    if (env.enableMockApi) {
      return legacyProductsApi.getProducts({ ...filters, categoryId: filters.categoryId !== 'all' ? filters.categoryId : filters.categoryIds?.[0] ?? 'all' }, pagination);
    }
    const categoryIds = filters.categoryIds?.length ? filters.categoryIds : filters.categoryId === 'all' ? undefined : [filters.categoryId];
    const { data } = await apiClient.get<ProductPaginatedResponse>('/api/Products', { params: {
      page: pagination.page, pageSize: pagination.pageSize, includeCategories: true, search: filters.search.trim() || undefined,
      code: filters.code?.trim() || undefined,
      categoryIds,
      brandId: filters.brandId && filters.brandId !== 'all' ? filters.brandId : undefined,
      marketUserId: filters.marketUserId && filters.marketUserId !== 'all' ? filters.marketUserId : undefined,
      marketName: filters.marketName?.trim() || undefined,
    }, signal });
    const paginated = toPaginatedData(data, pagination);
    return { ...paginated, items: paginated.items.map(mapProduct) };
  },

  async getProduct(productId: string): Promise<Product> {
    if (env.enableMockApi) return legacyProductDetailApi.getProduct(productId);
    const { data } = await apiClient.get<ProductApiResponse>(`/api/Products/${productId}`);
    return mapProduct(data);
  },

  async getProductsBrief(): Promise<ProductBrief[]> {
    if (env.enableMockApi) {
      const page = await legacyProductsApi.getProducts({ search: '', categoryId: 'all' }, { page: 1, pageSize: 100 });
      return page.items.map((product) => ({ id: product.id, name: product.name, parCode: product.code, brand: product.brand, type: product.type, weight: product.weight, weightUnit: product.weightUnit }));
    }
    const { data } = await apiClient.get<ProductBriefApiResponse[]>('/api/Products/brief');
    return (data ?? []).map((product) => ({
      id: product.id ?? product.Id ?? '', name: product.name ?? product.Name ?? '', parCode: normalizeOptionalText(product.parCode ?? product.ParCode),
      brandId: normalizeOptionalText(product.brandId ?? product.BrandId),
      brand: normalizeOptionalText(product.brand ?? product.Brand),
      marketUserId: normalizeOptionalText(product.marketUserId ?? product.MarketUserId),
      marketName: normalizeOptionalText(product.marketName ?? product.MarketName),
      type: normalizeOptionalText(product.type ?? product.Type),
      weight: product.weight ?? product.Weight, weightUnit: product.weightUnit ?? product.WeightUnit,
    }));
  },

  async createProduct(payload: DashboardProductInput): Promise<void> {
    const parsed = dashboardCreateProductSchema.parse(payload);
    if (env.enableMockApi) throw new Error('اختبر عقد النكهات الجديد على API حقيقي؛ وضع المحاكاة القديم لا يدعم التسعير الجديد.');
    const formData = new FormData();
    appendCreateFields(formData, parsed);
    await apiClient.post('/api/Products', formData, IMAGE_UPLOAD_CONFIG);
  },

  async updateProduct(payload: DashboardProductUpdate): Promise<void> {
    const parsed = dashboardUpdateProductSchema.parse(payload);
    if (env.enableMockApi) throw new Error('اختبر عقد النكهات الجديد على API حقيقي؛ وضع المحاكاة القديم لا يدعم التسعير الجديد.');
    const categoryIdsProvided = Object.prototype.hasOwnProperty.call(parsed, 'categoryIds');
    const normalizedCategoryIds = normalizeCategoryIds(parsed);
    const shouldUseMultipart = Boolean(parsed.imageFile || parsed.variants?.some(v => v.imageFile));

    if (shouldUseMultipart) {
      const formData = new FormData();
      if (parsed.name != null) formData.append('Name', parsed.name.trim());
      if (parsed.code != null) formData.append('Code', parsed.code.trim());
      appendPricing(formData, parsed.pricing);
      if (parsed.clearBrand) formData.append('ClearBrand', 'true');
      else if (parsed.brandId != null) formData.append('BrandId', parsed.brandId.trim());
      else if (parsed.brand != null) formData.append('Brand', parsed.brand.trim());
      if (parsed.marketUserId != null) formData.append('MarketUserId', parsed.marketUserId.trim());
      if (parsed.type != null) formData.append('Type', parsed.type.trim());
      if (parsed.weight != null) formData.append('Weight', String(parsed.weight));
      if (parsed.weightUnit) formData.append('WeightUnit', parsed.weightUnit);
      if (parsed.description != null) formData.append('Description', parsed.description.trim());
      if (parsed.clearCategories) formData.append('ClearCategories', 'true');
      else if (categoryIdsProvided) {
        if (normalizedCategoryIds.length > 0) normalizedCategoryIds.forEach((categoryId) => formData.append('CategoryIds', categoryId));
        else formData.append('ClearCategories', 'true');
      }
      if (parsed.clearVariants) formData.append('ClearVariants', 'true');
      if (parsed.imageFile) formData.append('Image', parsed.imageFile);
      appendVariantsToFormData(formData, parsed.variants, parsed.pricing);
      await apiClient.put(`/api/Products/${parsed.id}/with-image`, formData, IMAGE_UPLOAD_CONFIG);
      return;
    }

    const body: Record<string, unknown> = {};
    if (parsed.name != null) body.name = parsed.name.trim();
    if (parsed.code != null) body.code = parsed.code.trim();
    if (parsed.pricing) body.pricing = parsed.pricing;
    if (parsed.variants) body.variants = parsed.variants.map(({ imageFile: _imageFile, price, ...v }) => ({ ...v, ...(parsed.pricing?.mode === 'perVariant' ? { price } : {}) }));
    if (parsed.clearBrand) body.clearBrand = true;
    else if (parsed.brandId != null) body.brandId = parsed.brandId.trim();
    else if (parsed.brand != null) body.brand = parsed.brand.trim();
    if (parsed.marketUserId != null) body.marketUserId = parsed.marketUserId.trim();
    if (parsed.type != null) body.type = parsed.type.trim();
    if (Object.prototype.hasOwnProperty.call(parsed, 'weight')) body.weight = parsed.weight;
    if (Object.prototype.hasOwnProperty.call(parsed, 'weightUnit')) body.weightUnit = parsed.weightUnit;
    if (parsed.description != null) body.description = parsed.description.trim();
    if (parsed.clearCategories) body.clearCategories = true;
    else if (categoryIdsProvided) {
      if (normalizedCategoryIds.length > 0) body.categoryIds = normalizedCategoryIds;
      else body.clearCategories = true;
    }
    if (parsed.clearVariants) body.clearVariants = true;
    await apiClient.put(`/api/Products/${parsed.id}`, body);
  },

  async deleteProduct(productId: string): Promise<void> {
    if (env.enableMockApi) { await legacyProductsApi.deleteProduct(productId); return; }
    await apiClient.delete(`/api/Products/${productId}`);
  },

  async exportWorkbook(): Promise<Blob> {
    const { data } = await apiClient.get<Blob>('/api/Products/catalog-workbook/export', { responseType: 'blob' });
    return data;
  },
  async importWorkbook(file: File, dryRun: boolean): Promise<CatalogWorkbookResult> {
    const formData = new FormData();
    formData.append('File', file);
    const { data } = await apiClient.post<CatalogWorkbookResult>('/api/Products/catalog-workbook/import', formData, { params: { dryRun } });
    if (data?.dryRun !== dryRun || !Array.isArray(data.changes)) throw new Error('استجابة Excel غير متوافقة مع العقد.');
    return data;
  },
  async importProducts(file: File): Promise<unknown> {
    if (env.enableMockApi) return { imported: 0, mock: true };
    const formData = new FormData();
    formData.append('File', file);
    const { data } = await apiClient.post('/api/Products/import', formData);
    return data;
  },
};
