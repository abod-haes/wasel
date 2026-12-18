import { env } from '@/env';
import { IMAGE_UPLOAD_CONFIG } from '@/features/products/api/image-upload-config';
import type { ProductCurrency, ProductPriceInfo, ProductVariant, ProductVariantInput, ProductWeightUnit } from '@/features/products/types/product-types';
import { apiClient } from '@/services/api/client';
import { delay } from '@/services/mock/mock-utils';
import { canDeleteExistingVariant, parseVariantUsdPrice } from '@/features/products/lib/variant-pricing';

interface ProductVariantApiResponse {
  Id?: string;
  id?: string;
  Name?: string;
  name?: string;
  code?: string | null;
  barcode?: string | null;
  price: number;
  basePrice: number;
  baseCurrency: 'USD';
  priceCurrency: ProductCurrency;
  prices: ProductPriceInfo;
  originalPrice: number;
  originalBasePrice: number;
  originalPrices?: ProductPriceInfo | null;
  hasActiveOffer: boolean;
  weight?: number | null;
  weightUnit?: ProductWeightUnit | null;
  ImagePath?: string | null;
  imagePath?: string | null;
  ThumbnailPath?: string | null;
  thumbnailPath?: string | null;
  SortOrder?: number;
  sortOrder?: number;
  IsDefault?: boolean;
  isDefault?: boolean;
}

export interface ProductVariantMutationPayload extends ProductVariantInput {
  productId: string;
  variantId?: string;
  price: number;
}

const mockVariantsDb = new Map<string, ProductVariant[]>();

const buildVariantId = (): string => {
  return `vrn-${Math.floor(Math.random() * 9000) + 1000}`;
};

const normalizeOptionalText = (value?: string | null): string | undefined => {
  const normalizedValue = value?.trim();
  return normalizedValue ? normalizedValue : undefined;
};

const mapProductVariantResponse = (variant: ProductVariantApiResponse, index = 0): ProductVariant => {
  if (typeof variant.originalBasePrice !== 'number' || typeof variant.price !== 'number') {
    throw new Error('استجابة تسعير النكهة غير متوافقة مع العقد الجديد.');
  }
  parseVariantUsdPrice(variant.originalBasePrice);
  parseVariantUsdPrice(variant.price);
  return {
    id: variant.Id ?? variant.id ?? '',
    name: variant.Name ?? variant.name ?? '',
    code: variant.code,
    barcode: variant.barcode,
    price: variant.price,
    basePrice: variant.basePrice,
    baseCurrency: variant.baseCurrency,
    priceCurrency: variant.priceCurrency,
    prices: variant.prices,
    originalPrice: variant.originalPrice,
    originalBasePrice: variant.originalBasePrice,
    originalPrices: variant.originalPrices,
    hasActiveOffer: variant.hasActiveOffer,
    weight: variant.weight,
    weightUnit: variant.weightUnit,
    imagePath: variant.ImagePath ?? variant.imagePath ?? null,
    thumbnailPath: variant.ThumbnailPath ?? variant.thumbnailPath ?? null,
    sortOrder: variant.SortOrder ?? variant.sortOrder ?? index,
    isDefault: variant.IsDefault ?? variant.isDefault ?? false,
  };
};

const normalizeVariantList = (variants: ProductVariant[]): ProductVariant[] => {
  const sortedVariants = [...variants].sort((firstVariant, secondVariant) => firstVariant.sortOrder - secondVariant.sortOrder);

  if (sortedVariants.length === 0) {
    return [];
  }

  if (sortedVariants.some((variant) => variant.isDefault)) {
    const firstDefaultIndex = sortedVariants.findIndex((variant) => variant.isDefault);
    return sortedVariants.map((variant, index) => ({
      ...variant,
      isDefault: index === firstDefaultIndex,
    }));
  }

  return sortedVariants.map((variant, index) => ({
    ...variant,
    isDefault: index === 0,
  }));
};

const buildVariantFormData = (payload: ProductVariantInput): FormData => {
  const formData = new FormData();
  formData.append('Name', payload.name.trim());
  formData.append('Price', String(parseVariantUsdPrice(payload.price)));
  if (payload.code != null) formData.append('Code', payload.code);
  if (payload.barcode != null) formData.append('Barcode', payload.barcode);
  if (payload.weight != null) formData.append('Weight', String(payload.weight));
  if (payload.weightUnit != null) formData.append('WeightUnit', payload.weightUnit);

  const imagePath = normalizeOptionalText(payload.imagePath);
  const imageId = normalizeOptionalText(payload.imageId);

  if (imagePath) {
    formData.append('ImagePath', imagePath);
  }

  if (imageId) {
    formData.append('ImageId', imageId);
  }

  if (payload.sortOrder != null) {
    formData.append('SortOrder', String(payload.sortOrder));
  }

  if (payload.isDefault) formData.append('IsDefault', 'true');

  if (payload.imageFile) {
    formData.append('Image', payload.imageFile);
  }

  return formData;
};

export const productVariantsApi = {
  async getProductVariants(productId: string): Promise<ProductVariant[]> {
    if (env.enableMockApi) {
      await delay(280);
      return normalizeVariantList(mockVariantsDb.get(productId) ?? []);
    }

    const { data } = await apiClient.get<ProductVariantApiResponse[]>(`/api/Products/${productId}/variants`);
    return (data ?? [])
      .map(mapProductVariantResponse)
      .sort((firstVariant, secondVariant) => firstVariant.sortOrder - secondVariant.sortOrder);
  },

  async createProductVariant(payload: ProductVariantMutationPayload): Promise<ProductVariant> {
    const price = parseVariantUsdPrice(payload.price);
    const normalizedName = payload.name.trim();

    if (!normalizedName) {
      throw new Error('Variant name is required.');
    }

    if (env.enableMockApi) {
      await delay(320);
      const currentVariants = mockVariantsDb.get(payload.productId) ?? [];
      const createdVariant: ProductVariant = {
        id: buildVariantId(),
        name: normalizedName,
        price,
        originalBasePrice: price,
        basePrice: price,
        baseCurrency: 'USD',
        priceCurrency: 'USD',
        originalPrice: price,
        imagePath: payload.imageFile ? URL.createObjectURL(payload.imageFile) : normalizeOptionalText(payload.imagePath) ?? null,
        sortOrder: payload.sortOrder ?? currentVariants.length,
        isDefault: Boolean(payload.isDefault) || currentVariants.length === 0,
      };
      const nextVariants = normalizeVariantList([...currentVariants, createdVariant]);
      mockVariantsDb.set(payload.productId, nextVariants);
      return nextVariants.find((variant) => variant.id === createdVariant.id) ?? createdVariant;
    }

    const { data } = await apiClient.post<ProductVariantApiResponse>(
      `/api/Products/${payload.productId}/variants`,
      buildVariantFormData(payload),
      IMAGE_UPLOAD_CONFIG
    );

    return mapProductVariantResponse(data);
  },

  async updateProductVariant(payload: ProductVariantMutationPayload): Promise<ProductVariant> {
    const price = parseVariantUsdPrice(payload.price);
    if (!payload.variantId) {
      throw new Error('Variant id is required.');
    }

    const normalizedName = payload.name.trim();

    if (!normalizedName) {
      throw new Error('Variant name is required.');
    }

    if (env.enableMockApi) {
      await delay(320);
      const currentVariants = mockVariantsDb.get(payload.productId) ?? [];
      const updatedVariants = currentVariants.map((variant) =>
        variant.id === payload.variantId
          ? {
              ...variant,
              name: normalizedName,
              price,
              originalBasePrice: price,
              basePrice: price,
              baseCurrency: 'USD' as const,
              priceCurrency: 'USD' as const,
              originalPrice: price,
              imagePath: payload.imageFile
                ? URL.createObjectURL(payload.imageFile)
                : normalizeOptionalText(payload.imagePath) ?? variant.imagePath ?? null,
              sortOrder: payload.sortOrder ?? variant.sortOrder,
              isDefault: payload.isDefault || variant.isDefault,
            }
          : variant
      );
      const nextVariants = normalizeVariantList(updatedVariants);
      const updatedVariant = nextVariants.find((variant) => variant.id === payload.variantId);

      if (!updatedVariant) {
        throw new Error('Variant not found.');
      }

      mockVariantsDb.set(payload.productId, nextVariants);
      return updatedVariant;
    }

    const { data } = await apiClient.put<ProductVariantApiResponse>(
      `/api/Products/${payload.productId}/variants/${payload.variantId}`,
      buildVariantFormData(payload),
      IMAGE_UPLOAD_CONFIG
    );

    return mapProductVariantResponse(data);
  },

  async deleteProductVariant(productId: string, variantId: string): Promise<void> {
    if (env.enableMockApi) {
      await delay(250);
      const currentVariants = mockVariantsDb.get(productId) ?? [];
      if (!canDeleteExistingVariant(currentVariants.length)) {
        throw new Error('لا يمكن حذف آخر نكهة للمنتج.');
      }
      mockVariantsDb.set(
        productId,
        normalizeVariantList(currentVariants.filter((variant) => variant.id !== variantId))
      );
      return;
    }

    const variants = await this.getProductVariants(productId);
    if (!canDeleteExistingVariant(variants.length)) {
      throw new Error('لا يمكن حذف آخر نكهة للمنتج.');
    }
    await apiClient.delete(`/api/Products/${productId}/variants/${variantId}`);
  },
};
