import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { Plus, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { ConfirmDialog, ErrorState, PageContainer, SectionHeader } from '@/components/shared';
import { Button } from '@/components/ui';
import { useBrandByIdQuery, useBrandOptionsQuery } from '@/features/brands/hooks/use-brands-query';
import { ROUTES } from '@/constants/routes';
import { isAdminRole, isMarketRole } from '@/services/auth/auth-roles';
import { useAuthStore } from '@/store/use-auth-store';
import { useCategoryOptionsQuery } from '@/features/categories/hooks/use-categories-query';
import { useMarketByIdQuery, useMarketOptionsQuery } from '@/features/markets/hooks/use-markets-query';
import { ProductFilters } from '@/features/products/components/product-filters';
import { useDebouncedSelectSearch } from '@/features/products/hooks/use-debounced-select-search';
import type { Brand } from '@/features/brands/types/brand-types';
import type { MarketOption } from '@/features/markets/types/market-types';
import { CatalogWorkbookControls } from '@/features/products/components/catalog-workbook-controls';
import { ProductsTable } from '@/features/products/components/products-table';
import { useDeleteProductMutation, useImportProductsMutation, useProductsQuery } from '@/features/products/hooks/use-products-query';
import {
  appendProductListSearchParams,
  createProductListSearchParams,
  defaultProductFilters,
  defaultProductPagination,
  readProductListUrlState,
} from '@/features/products/lib/product-list-url';
import type { Product, ProductsFilter } from '@/features/products/types/product-types';
import type { PaginationParams } from '@/types/api';

const buildProductEditRoute = (productId: string): string => ROUTES.productEdit.replace(':productId', productId);

export default function ProductsPage(): React.JSX.Element {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const importInputRef = useRef<HTMLInputElement>(null);
  const { filters, pagination } = readProductListUrlState(searchParams);
  const [deleteProduct, setDeleteProduct] = useState<Product | null>(null);
  const [brandSearch, setBrandSearch] = useState('');
  const [marketSearch, setMarketSearch] = useState('');
  const [pickedBrand, setPickedBrand] = useState<Brand | null>(null);
  const [pickedMarket, setPickedMarket] = useState<MarketOption | null>(null);
  const debouncedBrandSearch = useDebouncedSelectSearch(brandSearch);
  const debouncedMarketSearch = useDebouncedSelectSearch(marketSearch);
  const currentUser = useAuthStore((state) => state.user);
  const isMarket = isMarketRole(currentUser?.roles ?? []) && !isAdminRole(currentUser?.roles ?? []);

  const categoriesQuery = useCategoryOptionsQuery();
  const brandsQuery = useBrandOptionsQuery(debouncedBrandSearch);
  const marketsQuery = useMarketOptionsQuery(!isMarket, debouncedMarketSearch);
  const selectedBrandId = filters.brandId && filters.brandId !== 'all' ? filters.brandId : undefined;
  const selectedMarketId = filters.marketUserId && filters.marketUserId !== 'all' ? filters.marketUserId : undefined;
  const brandDetailsQuery = useBrandByIdQuery(
    selectedBrandId,
    Boolean(selectedBrandId) && !brandsQuery.data?.some((brand) => brand.id === selectedBrandId) && pickedBrand?.id !== selectedBrandId
  );
  const marketDetailsQuery = useMarketByIdQuery(
    selectedMarketId,
    !isMarket && Boolean(selectedMarketId) && !marketsQuery.data?.some((market) => market.id === selectedMarketId) && pickedMarket?.id !== selectedMarketId
  );
  const brandOptions = Array.from(new Map(
    [...(brandsQuery.data ?? []), ...(brandDetailsQuery.data ? [brandDetailsQuery.data] : []), ...(pickedBrand ? [pickedBrand] : [])]
      .map((brand) => [brand.id, brand])
  ).values());
  const marketOptions = Array.from(new Map(
    [...(marketsQuery.data ?? []), ...(marketDetailsQuery.data ? [marketDetailsQuery.data] : []), ...(pickedMarket ? [pickedMarket] : [])]
      .map((market) => [market.id, market])
  ).values());
  const selectedCategory = filters.categoryId === 'all' ? undefined : categoriesQuery.data?.find((category) => category.id === filters.categoryId);
  const debouncedProductSearch = useDebouncedValue(filters.search);
  const effectiveFilters: ProductsFilter = {
    ...filters,
    search: debouncedProductSearch,
    marketUserId: isMarket && currentUser ? currentUser.id : filters.marketUserId,
    marketName: '',
    categoryIds: selectedCategory ? [selectedCategory.id, ...(selectedCategory.descendantIds ?? [])] : undefined,
  };

  const productsQuery = useProductsQuery(effectiveFilters, pagination);
  const deleteProductMutation = useDeleteProductMutation();
  const importProductsMutation = useImportProductsMutation();

  const updateListUrl = (nextFilters: ProductsFilter, nextPagination: PaginationParams): void => {
    const visibleFilters = isMarket
      ? { ...nextFilters, marketUserId: 'all' as const, marketName: '' }
      : nextFilters;

    setSearchParams(createProductListSearchParams({ ...visibleFilters, marketName: '' }, nextPagination), { replace: true });
  };

  if (productsQuery.isError || categoriesQuery.isError || brandsQuery.isError || marketsQuery.isError) {
    return (
      <ErrorState
        onRetry={() => {
          void productsQuery.refetch();
          void categoriesQuery.refetch();
          void brandsQuery.refetch();
          void marketsQuery.refetch();
        }}
      />
    );
  }

  const confirmDelete = (): void => {
    if (!deleteProduct) return;
    deleteProductMutation.mutate(deleteProduct.id, { onSuccess: () => setDeleteProduct(null) });
  };

  const handleImport = (files: FileList | null): void => {
    const file = files?.[0];
    if (!file) return;
    if (window.confirm('استيراد المورد قد يستبدل كتالوج الأسواق الموجودة في الملف. هل تريد المتابعة؟')) importProductsMutation.mutate(file);
    if (importInputRef.current) importInputRef.current.value = '';
  };

  return (
    <PageContainer
      fixedTableLayout
      className="lg:overflow-x-hidden lg:overflow-y-auto lg:[&>.dashboard-data-table]:min-h-[20rem]"
    >
      <SectionHeader
        titleKey="products.title"
        descriptionKey="products.description"
        actions={
          <div className="flex flex-wrap gap-2">
            {!isMarket ? <input ref={importInputRef} type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" className="sr-only" onChange={(event) => handleImport(event.target.files)} /> : null}
            {!isMarket ? (
              <Button type="button" variant="outline" disabled={importProductsMutation.isPending} onClick={() => importInputRef.current?.click()} className="gap-2">
                <Upload className="h-4 w-4" />{importProductsMutation.isPending ? 'جاري الاستيراد...' : 'استيراد Excel'}
              </Button>
            ) : null}
            <Button onClick={() => navigate(ROUTES.productCreate)} className="gap-2"><Plus className="h-4 w-4" />{t('products.createProduct')}</Button>
          </div>
        }
      />
      {!isMarket ? (
        <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
          استيراد Excel أصبح Market-scoped: الملف لازم يحتوي عمود <strong className="text-foreground">Market</strong> أو
          <strong className="text-foreground"> السوق / المتجر</strong>، ويتم استبدال كتالوج الأسواق المذكورة فقط.
        </div>
      ) : (
        <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          تعرض هذه الصفحة منتجات متجرك فقط، وأي منتج جديد يُربط بحسابك تلقائيًا.
        </div>
      )}

      {!isMarket && isAdminRole(currentUser?.roles ?? []) ? <CatalogWorkbookControls /> : null}

      <ProductFilters
        filters={filters}
        categories={categoriesQuery.data ?? []}
        brands={brandOptions}
        markets={marketOptions}
        brandSearch={brandSearch}
        marketSearch={marketSearch}
        onBrandSearchChange={setBrandSearch}
        onMarketSearchChange={setMarketSearch}
        brandsLoading={brandsQuery.isFetching}
        marketsLoading={marketsQuery.isFetching}
        brandsError={brandsQuery.isError}
        marketsError={marketsQuery.isError}
        onBrandSelected={setPickedBrand}
        onMarketSelected={setPickedMarket}
        showMarketFilters={!isMarket}
        onChange={(nextFilters) => updateListUrl(nextFilters, { ...pagination, page: defaultProductPagination.page })}
        onReset={() => updateListUrl(defaultProductFilters, defaultProductPagination)}
      />
      <ProductsTable
        products={productsQuery.data?.items ?? []}
        isLoading={productsQuery.isLoading || productsQuery.isFetching}
        isMutating={deleteProductMutation.isPending}
        onEditProduct={(product) => navigate(appendProductListSearchParams(buildProductEditRoute(product.id), searchParams))}
        onDeleteProduct={setDeleteProduct}
        pagination={productsQuery.data}
        onPageChange={(page) => updateListUrl(filters, { ...pagination, page })}
        onPageSizeChange={(pageSize) => updateListUrl(filters, { page: defaultProductPagination.page, pageSize })}
      />
      <ConfirmDialog
        open={Boolean(deleteProduct)}
        onOpenChange={(open) => { if (!open) setDeleteProduct(null); }}
        onConfirm={confirmDelete}
        titleKey="products.confirmDelete.title"
        descriptionKey="products.confirmDelete.description"
        confirmLabelKey="products.deleteProduct"
        isLoading={deleteProductMutation.isPending}
      />
    </PageContainer>
  );
}
