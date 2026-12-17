import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, RefreshCw, Save } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { FormField, ImageUploader } from '@/components/shared';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import type { Brand } from '@/features/brands/types/brand-types';
import type { CategoryOption } from '@/features/categories/types/category-types';
import type { MarketOption } from '@/features/markets/types/market-types';
import {
  dashboardCreateProductSchema,
  dashboardEditProductSchema,
} from '@/features/products/schemas/product-form-schema';
import type {
  DashboardProductInput,
  Product,
  ProductVariantInput,
  ProductWeightUnit,
} from '@/features/products/types/product-types';

interface ProductDetailsFormProps {
  mode: 'create' | 'edit';
  product?: Product;
  categories: CategoryOption[];
  brands: Brand[];
  markets: MarketOption[];
  currentMarket?: MarketOption;
  brandSearch?: string;
  marketSearch?: string;
  onBrandSearchChange?: (search: string) => void;
  onMarketSearchChange?: (search: string) => void;
  brandsLoading?: boolean;
  marketsLoading?: boolean;
  brandsError?: boolean;
  marketsError?: boolean;
  fixedMarketUserId?: string;
  fixedMarketName?: string;
  variants?: ProductVariantInput[];
  isSubmitting?: boolean;
  onSubmit: (payload: DashboardProductInput) => void;
  onBack?: () => void;
}

interface ProductDetailsValues {
  name: string;
  code: string;
  brandId: string;
  marketUserId: string;
  type: string;
  weight: string;
  weightUnit: ProductWeightUnit | 'none';
  description: string;
  price: string;
  pricingMode: 'none' | 'uniform' | 'perVariant';
  imageFile?: File;
  categoryIds: string[];
}

const NONE_VALUE = 'none';

// Keep the API enum values unchanged; use readable labels in the dashboard.
const WEIGHT_UNIT_OPTIONS: ReadonlyArray<{
  value: ProductDetailsValues['weightUnit'];
  label: string;
}> = [
  { value: 'none', label: 'بدون وحدة' },
  { value: 'g', label: 'غرام (g)' },
  { value: 'Kg', label: 'كيلوغرام (Kg)' },
  { value: 'L', label: 'لتر (L)' },
];

const defaultValues: ProductDetailsValues = {
  name: '',
  code: '',
  brandId: NONE_VALUE,
  marketUserId: NONE_VALUE,
  type: '',
  weight: '',
  weightUnit: 'none',
  description: '',
  price: '',
  pricingMode: 'uniform',
  imageFile: undefined,
  categoryIds: [],
};

const normalizeSelectId = (value: unknown): string => {
  if (value == null) return '';
  return String(value).trim();
};

const parseOptionalNumber = (value: string): number | undefined => {
  const normalizedValue = value.trim();
  if (!normalizedValue) return undefined;
  const parsedValue = Number(normalizedValue);
  return Number.isFinite(parsedValue) ? parsedValue : undefined;
};

const generateSixDigitCode = (): string => String(Math.floor(100000 + Math.random() * 900000));

const formatPricePreview = (value: number): string =>
  new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

export function ProductDetailsForm({
  mode,
  product,
  categories,
  brands,
  markets,
  currentMarket,
  brandSearch = '',
  marketSearch = '',
  onBrandSearchChange,
  onMarketSearchChange,
  brandsLoading = false,
  marketsLoading = false,
  brandsError = false,
  marketsError = false,
  fixedMarketUserId,
  fixedMarketName,
  variants,
  isSubmitting = false,
  onSubmit,
  onBack,
}: ProductDetailsFormProps): React.JSX.Element {
  const navigate = useNavigate();
  const [values, setValues] = useState<ProductDetailsValues>(() =>
    mode === 'edit' && product
      ? {
          name: product.name,
          code: product.code,
          brandId: normalizeSelectId(product.brandId) || NONE_VALUE,
          marketUserId: normalizeSelectId(fixedMarketUserId ?? product.marketUserId) || NONE_VALUE,
          type: product.type ?? '',
          weight: product.weight != null ? String(product.weight) : '',
          weightUnit: product.weightUnit ?? 'none',
          description: product.description ?? '',
          price: '',
          pricingMode: 'none',
          imageFile: undefined,
          categoryIds: product.categories.map((category) => category.id),
        }
      : { ...defaultValues, marketUserId: fixedMarketUserId ?? NONE_VALUE }
  );
  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);
  const [selectedMarketOption, setSelectedMarketOption] = useState<MarketOption | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof ProductDetailsValues, string>>>({});
  const [categorySearch, setCategorySearch] = useState('');

  useEffect(() => {
    if (mode === 'edit' && product) {
      setValues({
        name: product.name,
        code: product.code,
        brandId: normalizeSelectId(product.brandId) || NONE_VALUE,
        marketUserId:
          normalizeSelectId(fixedMarketUserId ?? product.marketUserId) || NONE_VALUE,
        type: product.type ?? '',
        weight: product.weight != null ? String(product.weight) : '',
        weightUnit: product.weightUnit ?? 'none',
        description: product.description ?? '',
        price: '',
          pricingMode: 'none',
        imageFile: undefined,
        categoryIds: product.categories.map((category) => category.id),
      });
      setSelectedBrand(null);
      setSelectedMarketOption(null);
      setErrors({});
      setCategorySearch('');
      return;
    }

    if (mode === 'create') {
      setValues({
        ...defaultValues,
        marketUserId: fixedMarketUserId ?? NONE_VALUE,
      });
      setSelectedBrand(null);
      setSelectedMarketOption(null);
      setErrors({});
      setCategorySearch('');
    }
  }, [fixedMarketUserId, mode, product]);

  const brandOptions = useMemo(() => {
    const options = new Map(brands.map((brand) => [brand.id, brand]));
    if (product?.brandId && !options.has(product.brandId)) {
      options.set(product.brandId, { id: product.brandId, name: product.brand || 'العلامة التجارية الحالية' });
    }
    if (selectedBrand && !options.has(selectedBrand.id)) {
      options.set(selectedBrand.id, selectedBrand);
    }
    return [...options.values()];
  }, [brands, product?.brand, product?.brandId, selectedBrand]);

  const marketOptions = useMemo(() => {
    const options = new Map(markets.map((market) => [market.id, market]));
    if (product?.marketUserId && !options.has(product.marketUserId)) {
      const backendName = product.marketName?.trim();
      options.set(product.marketUserId, {
        id: product.marketUserId,
        name: backendName && !/^(current market|market)$/i.test(backendName)
          ? backendName
          : 'السوق الحالي',
        location: '',
      });
    }
    // The detail endpoint is authoritative when the Market is missing from
    // the paginated dropdown. Preserve any new selection during searching.
    if (currentMarket) options.set(currentMarket.id, currentMarket);
    if (selectedMarketOption) options.set(selectedMarketOption.id, selectedMarketOption);
    return [...options.values()];
  }, [markets, product?.marketName, product?.marketUserId, currentMarket, selectedMarketOption]);

  const categoryOptions = useMemo(() => {
    const knownIds = new Set(categories.map((category) => category.id));
    const missingCurrentCategories =
      product?.categories
        .filter((category) => category.id && !knownIds.has(category.id))
        .map((category) => ({
          id: category.id,
          name: category.name || 'التصنيف الحالي',
          level: 0,
        })) ?? [];

    return [...missingCurrentCategories, ...categories];
  }, [categories, product?.categories]);

  const filteredCategories = useMemo(() => {
    const search = categorySearch.trim().toLowerCase();
    if (!search) return categoryOptions;
    return categoryOptions.filter((category) => category.name.toLowerCase().includes(search));
  }, [categoryOptions, categorySearch]);

  const selectedMarket = marketOptions.find((market) => market.id === values.marketUserId);
  const selectedCategories = categoryOptions.filter((category) =>
    values.categoryIds.includes(category.id)
  );

  const submitHandler = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();

    const brandId =
      values.brandId === NONE_VALUE ? undefined : normalizeSelectId(values.brandId) || undefined;
    const marketUserId =
      normalizeSelectId(fixedMarketUserId) ||
      (values.marketUserId === NONE_VALUE
        ? undefined
        : normalizeSelectId(values.marketUserId) || undefined);
    const schema = mode === 'edit' ? dashboardEditProductSchema : dashboardCreateProductSchema;

    const parsed = schema.safeParse({
      name: values.name,
      code: values.code,
      brandId,
      ...(marketUserId ? { marketUserId } : {}),
      type: values.type,
      weight: parseOptionalNumber(values.weight),
      weightUnit: values.weightUnit === 'none' ? undefined : values.weightUnit,
      description: values.description,
      ...(values.pricingMode === 'uniform' ? { pricing: { mode: 'uniform', price: values.price.trim() === '' ? Number.NaN : Number(values.price) } } : values.pricingMode === 'perVariant' ? { pricing: { mode: 'perVariant' } } : {}),
      imageFile: values.imageFile,
      categoryIds: values.categoryIds,
      ...(variants != null ? { variants } : {}),
    });

    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors({
        name: fieldErrors.name?.[0],
        code: fieldErrors.code?.[0],
        brandId: fieldErrors.brandId?.[0],
        marketUserId: fieldErrors.marketUserId?.[0],
        type: fieldErrors.type?.[0],
        weight: fieldErrors.weight?.[0],
        weightUnit: fieldErrors.weightUnit?.[0],
        description: fieldErrors.description?.[0],
        price: fieldErrors.pricing?.[0] ?? fieldErrors.variants?.[0],
        imageFile: fieldErrors.imageFile?.[0],
        categoryIds: fieldErrors.categoryIds?.[0],
      });
      return;
    }

    setErrors({});
    onSubmit(parsed.data);
  };

  const toggleCategory = (categoryId: string): void => {
    setValues((previous) => ({
      ...previous,
      categoryIds: previous.categoryIds.includes(categoryId)
        ? previous.categoryIds.filter((id) => id !== categoryId)
        : [...previous.categoryIds, categoryId],
    }));
  };

  return (
    <form id="product-details-form" onSubmit={submitHandler}>
      <Card>
        <CardHeader>
          <CardTitle>{mode === 'create' ? 'بيانات المنتج الجديد' : 'بيانات المنتج'}</CardTitle>
          <CardDescription>
            {mode === 'create'
              ? 'المنتج الجديد لازم يرتبط بسوق واحد، والبراند اختياري.'
              : 'يمكن تعديل بيانات المنتج وربطه بسوق أو براند بدون إجبار المنتجات القديمة على قيم غير موجودة.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <FormField labelKey="common.name" htmlFor="product-name" required error={errors.name}>
              <Input
                id="product-name"
                value={values.name}
                placeholder="أدخل اسم المنتج"
                onChange={(event) => setValues((previous) => ({ ...previous, name: event.target.value }))}
              />
            </FormField>

            <FormField labelKey="products.form.code" htmlFor="product-code" required error={errors.code}>
              <div className="flex gap-2">
                <Input
                  id="product-code"
                  value={values.code}
                  placeholder="أدخل كود المنتج"
                  onChange={(event) => setValues((previous) => ({ ...previous, code: event.target.value }))}
                />
                {mode === 'create' ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0 gap-2"
                    disabled={isSubmitting}
                    onClick={() => {
                      setValues((previous) => ({ ...previous, code: generateSixDigitCode() }));
                      setErrors((previous) => ({ ...previous, code: undefined }));
                    }}
                  >
                    <RefreshCw className="h-4 w-4" />
                    توليد كود
                  </Button>
                ) : null}
              </div>
            </FormField>

            <FormField labelKey="العلامة التجارية" error={errors.brandId}>
              <div className="space-y-2">
                <Select
                  value={values.brandId}
                  onOpenChange={(open) => { if (!open) onBrandSearchChange?.(''); }}
                  onValueChange={(brandId) => {
                    setSelectedBrand(brandOptions.find((brand) => brand.id === brandId) ?? null);
                    setValues((previous) => ({ ...previous, brandId }));
                  }}
                >
                <SelectTrigger>
                  <SelectValue placeholder="اختر البراند">
                    {values.brandId === NONE_VALUE
                      ? 'بدون براند'
                      : brandOptions.find((brand) => brand.id === values.brandId)?.name ?? 'العلامة التجارية المختارة'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  searchMode={onBrandSearchChange ? 'remote' : 'local'}
                  searchValue={onBrandSearchChange ? brandSearch : undefined}
                  onSearchChange={onBrandSearchChange}
                  searchPlaceholder="ابحث عن العلامة التجارية..."
                  isLoading={brandsLoading}
                  isError={brandsError}
                >
                  <SelectItem value={NONE_VALUE}>بدون براند</SelectItem>
                  {brandOptions.map((brand) => (
                    <SelectItem key={brand.id} value={brand.id}>
                      {brand.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              </div>
            </FormField>

            <FormField labelKey="السوق" required={mode === 'create'} error={errors.marketUserId}>
              {fixedMarketUserId ? (
                <div className="flex h-11 items-center rounded-2xl border border-primary/20 bg-primary/5 px-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {fixedMarketName || product?.marketName || 'متجري'}
                    </p>
                    <p className="text-xs text-muted-foreground">يتم ربط المنتج بحساب المتجر الحالي تلقائيًا</p>
                  </div>
                </div>
              ) : (
                <>
                  <Select
                    value={values.marketUserId}
                    onOpenChange={(open) => { if (!open) onMarketSearchChange?.(''); }}
                    onValueChange={(marketUserId) => {
                      setSelectedMarketOption(marketOptions.find((market) => market.id === marketUserId) ?? null);
                      setValues((previous) => ({ ...previous, marketUserId }));
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="اختر السوق المسؤول عن المنتج">
                        {values.marketUserId === NONE_VALUE
                          ? 'اختر السوق المسؤول عن المنتج'
                          : marketOptions.find((market) => market.id === values.marketUserId)?.name ?? 'السوق المختار'}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent
                      searchMode={onMarketSearchChange ? 'remote' : 'local'}
                      searchValue={onMarketSearchChange ? marketSearch : undefined}
                      onSearchChange={onMarketSearchChange}
                      searchPlaceholder="ابحث عن السوق..."
                      isLoading={marketsLoading}
                      isError={marketsError}
                    >
                      <SelectItem value={NONE_VALUE}>اختر السوق</SelectItem>
                      {marketOptions.map((market) => (
                        <SelectItem key={market.id} value={market.id}>
                          {market.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </>
              )}
            </FormField>

            <FormField labelKey="نوع المنتج" htmlFor="product-type" error={errors.type}>
              <Input
                id="product-type"
                value={values.type}
                placeholder="مثال: Chips"
                onChange={(event) => setValues((previous) => ({ ...previous, type: event.target.value }))}
              />
            </FormField>

            <div className="grid grid-cols-[minmax(0,1fr)_156px] gap-3">
              <FormField labelKey="الوزن" htmlFor="product-weight" error={errors.weight}>
                <Input
                  id="product-weight"
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.weight}
                  onChange={(event) => setValues((previous) => ({ ...previous, weight: event.target.value }))}
                />
              </FormField>
              <FormField labelKey="الوحدة" error={errors.weightUnit}>
                <Select
                  value={values.weightUnit}
                  onValueChange={(weightUnit) =>
                    setValues((previous) => ({
                      ...previous,
                      weightUnit: weightUnit as ProductDetailsValues['weightUnit'],
                    }))
                  }
                >
                  <SelectTrigger aria-label="وحدة الوزن">
                    <SelectValue placeholder="اختر الوحدة">
                      {WEIGHT_UNIT_OPTIONS.find((option) => option.value === values.weightUnit)?.label ?? 'اختر الوحدة'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent searchable={false}>
                    {WEIGHT_UNIT_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <div className="space-y-3">
              <FormField labelKey="نمط التسعير" htmlFor="product-pricing-mode" error={errors.price}>
                <select id="product-pricing-mode" className="h-10 w-full rounded-md border border-input bg-background px-3"
                  value={values.pricingMode}
                  onChange={event => setValues(previous => ({ ...previous, pricingMode: event.target.value as ProductDetailsValues['pricingMode'] }))}>
                  {mode === 'edit' ? <option value="none">تعديل البيانات دون تغيير الأسعار</option> : null}
                  <option value="uniform">سعر موحد لكل النكهات</option>
                  {mode === 'create' ? <option value="perVariant">سعر مستقل لكل نكهة</option> : null}
                </select>
              </FormField>
              {values.pricingMode === 'uniform' ? (
                <FormField labelKey="السعر الموحد قبل الخصم (USD)" htmlFor="product-price" required error={errors.price}>
                  <Input id="product-price" type="number" min="0" step="0.01" value={values.price}
                    onChange={event => setValues(previous => ({ ...previous, price: event.target.value }))} />
                  {mode === 'edit' ? <p className="text-sm text-muted-foreground">سيتم تغيير أسعار جميع النكهات عند الحفظ.</p> : null}
                </FormField>
              ) : values.pricingMode === 'perVariant' ? <p className="text-sm text-muted-foreground">أدخل سعر كل نكهة في قسم النكهات.</p> : null}
            </div>
          </div>

          {mode === 'edit' && product?.priceRange ? (
            <p className="text-sm text-muted-foreground">نطاق أسعار العرض الحالي: {formatPricePreview(product.priceRange.min)} – {formatPricePreview(product.priceRange.max)} {product.priceRange.currency}</p>
          ) : null}

          <div className="space-y-3 rounded-xl border p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold">تصنيفات المنتج</p>
                <p className="text-xs text-muted-foreground">يمكن ربط المنتج بأكثر من تصنيف.</p>
              </div>
              <span className="text-xs text-muted-foreground">محدد: {values.categoryIds.length}</span>
            </div>

            {selectedCategories.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {selectedCategories.map((category) => (
                  <span
                    key={category.id}
                    className="rounded-full border border-primary/15 bg-primary/5 px-3 py-1 text-xs font-medium text-primary"
                  >
                    {category.name}
                  </span>
                ))}
              </div>
            ) : null}

            <Input value={categorySearch} placeholder="ابحث عن تصنيف" onChange={(event) => setCategorySearch(event.target.value)} />
            <div className="max-h-52 space-y-1 overflow-y-auto rounded-lg border p-2">
              {filteredCategories.length === 0 ? (
                <p className="p-3 text-center text-sm text-muted-foreground">لا توجد تصنيفات</p>
              ) : (
                filteredCategories.map((category) => (
                  <label key={category.id} className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-muted/60">
                    <input
                      type="checkbox"
                      checked={values.categoryIds.includes(category.id)}
                      disabled={isSubmitting}
                      onChange={() => toggleCategory(category.id)}
                    />
                    <span className="text-sm">{'— '.repeat(category.level ?? 0)}{category.name}</span>
                  </label>
                ))
              )}
            </div>
            {errors.categoryIds ? <p className="text-xs text-destructive">{errors.categoryIds}</p> : null}
          </div>

          <FormField labelKey="products.form.description" htmlFor="product-description" error={errors.description}>
            <Textarea
              id="product-description"
              rows={4}
              value={values.description}
              onChange={(event) => setValues((previous) => ({ ...previous, description: event.target.value }))}
            />
          </FormField>

          {mode === 'create' ? (
            <FormField labelKey="products.form.imagePath" htmlFor="product-image" error={errors.imageFile}>
              <ImageUploader
                enableCamera
                id="product-image"
                value={values.imageFile}
                disabled={isSubmitting}
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                onChange={(imageFile) =>
                  setValues((previous) => ({ ...previous, imageFile }))
                }
              />
            </FormField>
          ) : null}
        </CardContent>

        <CardFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => (onBack ? onBack() : navigate(ROUTES.products))}
            disabled={isSubmitting}
          >
            <ArrowRight className="h-4 w-4" />
            رجوع للمنتجات
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            <Save className="h-4 w-4" />
            {mode === 'create' ? 'حفظ المنتج' : 'حفظ التعديلات'}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
