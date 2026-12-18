import { useEffect, useMemo, useState } from 'react';
import { LoaderCircle, Pencil, Plus, Trash2 } from 'lucide-react';

import { ConfirmDialog, ImageUploader } from '@/components/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Skeleton,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui';
import {
  useCreateProductVariantMutation,
  useDeleteProductVariantMutation,
  useProductVariantsQuery,
  useUpdateProductVariantMutation,
} from '@/features/products/hooks/use-products-query';
import type { ProductVariantInput, ProductWeightUnit } from '@/features/products/types/product-types';
import { resolveMediaPath } from '@/lib/utils';
import { ProductPreviewImage } from '@/features/products/components/product-preview-image';
import { canDeleteExistingVariant, getVariantEditPrice, parseVariantUsdPrice } from '@/features/products/lib/variant-pricing';

export interface PendingProductVariant extends ProductVariantInput {
  localId: string;
}

interface ProductVariantsManagerProps {
  productId?: string;
  variants?: PendingProductVariant[];
  onVariantsChange?: (variants: PendingProductVariant[]) => void;
}

interface VariantFormValues {
  localId?: string;
  id?: string;
  name: string;
  price: string;
  code: string;
  barcode: string;
  weight: string;
  weightUnit: ProductWeightUnit | '';
  imagePath: string;
  imageFile?: File;
  sortOrder: string;
  isDefault: boolean;
}

interface DisplayVariant {
  localId?: string;
  id?: string;
  name: string;
  originalBasePrice?: number;
  code?: string | null;
  barcode?: string | null;
  weight?: number | null;
  weightUnit?: ProductWeightUnit | null;
  imagePath?: string | null;
  thumbnailPath?: string | null;
  imageFile?: File;
  sortOrder: number;
  isDefault: boolean;
}

const defaultVariantValues: VariantFormValues = {
  localId: undefined,
  id: undefined,
  name: '',
  price: '',
  code: '', barcode: '', weight: '', weightUnit: '',
  imagePath: '',
  imageFile: undefined,
  sortOrder: '0',
  isDefault: false,
};

const buildLocalVariantId = (): string => {
  return `local-variant-${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const normalizeLocalVariants = (variants: PendingProductVariant[]): PendingProductVariant[] => {
  const sortedVariants = [...variants].sort(
    (firstVariant, secondVariant) => (firstVariant.sortOrder ?? 0) - (secondVariant.sortOrder ?? 0)
  );

  if (sortedVariants.length === 0) {
    return [];
  }

  const defaultIndex = sortedVariants.findIndex((variant) => variant.isDefault);

  return sortedVariants.map((variant, index) => ({
    ...variant,
    sortOrder: variant.sortOrder ?? index,
    isDefault: defaultIndex >= 0 ? index === defaultIndex : index === 0,
  }));
};

const buildInitialValues = (variant?: DisplayVariant, nextSortOrder = 0): VariantFormValues => {
  if (!variant) {
    return {
      ...defaultVariantValues,
      sortOrder: String(nextSortOrder),
    };
  }

  return {
    localId: variant.localId,
    id: variant.id,
    name: variant.name,
    price: getVariantEditPrice(variant.originalBasePrice),
    code: variant.code ?? '', barcode: variant.barcode ?? '',
    weight: variant.weight == null ? '' : String(variant.weight), weightUnit: variant.weightUnit ?? '',
    imagePath: variant.imagePath ?? '',
    imageFile: variant.imageFile,
    sortOrder: String(variant.sortOrder),
    isDefault: variant.isDefault,
  };
};

const parseSortOrder = (value: string, fallback: number): number => {
  const parsedValue = Number(value);
  return Number.isFinite(parsedValue) ? parsedValue : fallback;
};

const getVariantKey = (variant: DisplayVariant, index: number): string => {
  return variant.id ?? variant.localId ?? `${variant.name}-${index}`;
};

const getVariantImagePreview = (variant: DisplayVariant): string | undefined => {
  if (variant.imageFile) {
    return URL.createObjectURL(variant.imageFile);
  }

  return variant.thumbnailPath
    ? resolveMediaPath(variant.thumbnailPath)
    : variant.imagePath ? resolveMediaPath(variant.imagePath) : undefined;
};

export function ProductVariantsManager({
  productId,
  variants: localVariants,
  onVariantsChange,
}: ProductVariantsManagerProps): React.JSX.Element {
  const isLocalMode = !productId;
  const variantsQuery = useProductVariantsQuery(productId);
  const createVariantMutation = useCreateProductVariantMutation();
  const updateVariantMutation = useUpdateProductVariantMutation();
  const deleteVariantMutation = useDeleteProductVariantMutation();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formValues, setFormValues] = useState<VariantFormValues>(defaultVariantValues);
  const [nameError, setNameError] = useState('');
  const [priceError, setPriceError] = useState('');
  const [variantToDelete, setVariantToDelete] = useState<DisplayVariant | null>(null);

  const apiVariants = variantsQuery.data ?? [];
  const displayedVariants = useMemo<DisplayVariant[]>(() => {
    if (isLocalMode) {
      return normalizeLocalVariants(localVariants ?? []).map((variant) => ({
        localId: variant.localId,
        id: variant.id,
        name: variant.name,
        originalBasePrice: variant.price,
        code: variant.code, barcode: variant.barcode, weight: variant.weight, weightUnit: variant.weightUnit,
        imagePath: variant.imagePath,
        imageFile: variant.imageFile,
        sortOrder: variant.sortOrder ?? 0,
        isDefault: Boolean(variant.isDefault),
      }));
    }

    return apiVariants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      originalBasePrice: variant.originalBasePrice,
      code: variant.code, barcode: variant.barcode, weight: variant.weight, weightUnit: variant.weightUnit,
      imagePath: variant.imagePath,
      thumbnailPath: variant.thumbnailPath,
      sortOrder: variant.sortOrder,
      isDefault: variant.isDefault,
    }));
  }, [apiVariants, isLocalMode, localVariants]);

  const isEditing = Boolean(formValues.id || formValues.localId);
  const isSaving = createVariantMutation.isPending || updateVariantMutation.isPending;
  const isDeleting = deleteVariantMutation.isPending;

  useEffect(() => {
    if (!isDialogOpen) {
      setNameError('');
      setPriceError('');
    }
  }, [isDialogOpen]);

  const openCreateDialog = (): void => {
    setFormValues(buildInitialValues(undefined, displayedVariants.length));
    setIsDialogOpen(true);
  };

  const openEditDialog = (variant: DisplayVariant): void => {
    setFormValues(buildInitialValues(variant));
    setIsDialogOpen(true);
  };

  const closeDialog = (): void => {
    setFormValues(defaultVariantValues);
    setIsDialogOpen(false);
    setNameError('');
  };

  const upsertLocalVariant = (variantValues: VariantFormValues): void => {
    const currentVariants = localVariants ?? [];
    const normalizedName = variantValues.name.trim();
    const nextVariant: PendingProductVariant = {
      localId: variantValues.localId ?? buildLocalVariantId(),
      id: variantValues.id,
      name: normalizedName,
      price: variantValues.price.trim() ? parseVariantUsdPrice(variantValues.price) : undefined,
      code: variantValues.code.trim() || undefined, barcode: variantValues.barcode.trim() || undefined,
      weight: variantValues.weight.trim() ? Number(variantValues.weight) : undefined, weightUnit: variantValues.weightUnit || undefined,
      imagePath: variantValues.imagePath.trim() || undefined,
      imageFile: variantValues.imageFile,
      sortOrder: parseSortOrder(variantValues.sortOrder, currentVariants.length),
      isDefault: variantValues.isDefault,
    };

    const nextVariants = variantValues.localId
      ? currentVariants.map((variant) => (variant.localId === variantValues.localId ? nextVariant : variant))
      : [...currentVariants, nextVariant];

    onVariantsChange?.(normalizeLocalVariants(nextVariants.map(v => nextVariant.isDefault ? { ...v, isDefault: v.localId === nextVariant.localId } : v)));
    closeDialog();
  };

  const submitVariant = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (isSaving) return;

    const normalizedName = formValues.name.trim();

    if (!normalizedName || normalizedName.length > 128) {
      setNameError('اسم النكهة مطلوب، بحد أقصى 128 حرفاً.');
      return;
    }
    if (displayedVariants.some((variant) =>
      (isLocalMode ? variant.localId !== formValues.localId : variant.id !== formValues.id) &&
      variant.name.trim().toLowerCase() === normalizedName.toLowerCase()
    )) {
      setNameError('اسم النكهة مستخدم مسبقاً.');
      return;
    }

    if (isLocalMode) {
      try { upsertLocalVariant(formValues); } catch (error) { setPriceError(error instanceof Error ? error.message : 'السعر غير صالح.'); }
      return;
    }

    if (!productId) {
      return;
    }

    let price: number;
    try {
      price = parseVariantUsdPrice(formValues.price);
      setPriceError('');
    } catch (error) {
      setPriceError(error instanceof Error ? error.message : 'السعر غير صالح.');
      return;
    }

    const payload = {
      productId,
      price,
      variantId: formValues.id,
      name: normalizedName,
      code: formValues.code.trim() || undefined, barcode: formValues.barcode.trim() || undefined,
      weight: formValues.weight.trim() ? Number(formValues.weight) : undefined, weightUnit: formValues.weightUnit || undefined,
      imagePath: formValues.imagePath.trim() || undefined,
      imageFile: formValues.imageFile,
      sortOrder: parseSortOrder(formValues.sortOrder, displayedVariants.length),
      isDefault: formValues.isDefault,
    };

    if (formValues.id) {
      updateVariantMutation.mutate(payload, {
        onSuccess: closeDialog,
      });
      return;
    }

    createVariantMutation.mutate(payload, {
      onSuccess: closeDialog,
    });
  };

  const confirmDelete = (): void => {
    if (!variantToDelete) {
      return;
    }

    if (isLocalMode) {
      const nextVariants = (localVariants ?? []).filter(
        (variant) => variant.localId !== variantToDelete.localId
      );
      onVariantsChange?.(normalizeLocalVariants(nextVariants));
      setVariantToDelete(null);
      return;
    }

    if (!productId || !variantToDelete.id || !canDeleteExistingVariant(displayedVariants.length)) {
      return;
    }

    deleteVariantMutation.mutate(
      {
        productId,
        variantId: variantToDelete.id,
      },
      {
        onSuccess: () => setVariantToDelete(null),
      }
    );
  };

  return (
    <Card>
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>نكهات المنتج</CardTitle>
          <CardDescription>
            {isLocalMode
              ? 'أضف النكهات قبل حفظ المنتج. سيتم إرسالها مع المنتج الجديد.'
              : 'عرض النكهات الموجودة وإضافة أو تعديل كل نكهة من ديالوغ واضح.'}
          </CardDescription>
        </div>
        <Button type="button" onClick={openCreateDialog} disabled={isSaving}>
          <Plus className="h-4 w-4" />
          إضافة نكهة
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {!isLocalMode && variantsQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : displayedVariants.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/70 bg-muted/20 p-6 text-center">
            <p className="font-medium text-foreground">لا توجد نكهات لهذا المنتج بعد</p>
            <p className="mt-1 text-sm text-muted-foreground">اضغط إضافة نكهة وابدأ بإضافة الاسم والصورة والترتيب.</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {displayedVariants.map((variant, index) => {
              const imagePreview = getVariantImagePreview(variant);

              return (
                <div
                  key={getVariantKey(variant, index)}
                  className="flex flex-col gap-3 rounded-xl border bg-background p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3">
                    {imagePreview ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" className="h-14 w-14 overflow-hidden rounded-lg border bg-muted">
                            <ProductPreviewImage
                              thumbnailPath={variant.imageFile ? undefined : variant.thumbnailPath}
                              originalPath={variant.imageFile ? imagePreview : variant.imagePath}
                              alt={variant.name}
                              className="h-full w-full object-contain"
                            />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="w-56 rounded-xl border-border/70 bg-card p-2 shadow-lg">
                          <ProductPreviewImage
                            thumbnailPath={variant.imageFile ? undefined : variant.thumbnailPath}
                            originalPath={variant.imageFile ? imagePreview : variant.imagePath}
                            alt={variant.name}
                            className="h-44 w-full rounded-lg object-contain"
                          />
                        </TooltipContent>
                      </Tooltip>
                    ) : (
                      <div className="h-14 w-14 rounded-lg border border-dashed bg-muted" />
                    )}

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-foreground">{variant.name}</p>
                        {variant.isDefault ? <Badge variant="default">افتراضية</Badge> : null}
                      </div>
                      <p className="text-sm text-muted-foreground">الترتيب: {variant.sortOrder}</p>
                      {variant.originalBasePrice != null ? (
                        <p className="text-sm font-medium" dir="ltr">{variant.originalBasePrice} USD</p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => openEditDialog(variant)} disabled={isSaving}>
                      <Pencil className="h-4 w-4" />
                      تعديل
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setVariantToDelete(variant)} disabled={isSaving || isDeleting || (!isLocalMode && !canDeleteExistingVariant(displayedVariants.length))}>
                      <Trash2 className="h-4 w-4" />
                      حذف
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!isSaving) setIsDialogOpen(open); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{isEditing ? 'تعديل نكهة' : 'إضافة نكهة جديدة'}</DialogTitle>
          </DialogHeader>

          <form onSubmit={submitVariant} className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-[1fr_160px_180px]">
              <label className="space-y-1 text-sm">
                <span className="font-medium text-foreground">اسم النكهة *</span>
                <Input
                  value={formValues.name}
                  placeholder="مثال: حار، جبنة، كتشب"
                  disabled={isSaving}
                  onChange={(event) => {
                    setFormValues((previous) => ({ ...previous, name: event.target.value }));
                    setNameError('');
                  }}
                />
                {nameError ? <span className="text-xs text-destructive">{nameError}</span> : null}
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium text-foreground">الترتيب</span>
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={formValues.sortOrder}
                  disabled={isSaving}
                  onChange={(event) => setFormValues((previous) => ({ ...previous, sortOrder: event.target.value }))}
                />
              </label>

              <label className="flex items-center gap-2 rounded-lg border border-border/70 bg-background px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  checked={formValues.isDefault}
                  disabled={isSaving}
                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                  onChange={(event) => setFormValues((previous) => ({ ...previous, isDefault: event.target.checked }))}
                />
                <span className="font-medium text-foreground">النكهة الافتراضية</span>
              </label>
            </div>

            {(
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-foreground">السعر الأساسي للنكهة بالدولار (USD) {isLocalMode ? '(مطلوب للتسعير المستقل)' : '*'}</span>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  dir="ltr"
                  value={formValues.price}
                  disabled={isSaving}
                  aria-invalid={Boolean(priceError)}
                  onChange={(event) => {
                    setFormValues((previous) => ({ ...previous, price: event.target.value }));
                    setPriceError('');
                  }}
                />
                <span className="text-xs text-muted-foreground">السعر قبل الخصم؛ تعديله لا يغيّر أسعار النكهات الأخرى.</span>
                {priceError ? <span className="block text-xs text-destructive" role="alert">{priceError}</span> : null}
              </label>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm">الكود<Input maxLength={64} value={formValues.code} onChange={e => setFormValues(v => ({ ...v, code: e.target.value }))} /></label>
              <label className="space-y-1 text-sm">الباركود<Input maxLength={64} value={formValues.barcode} onChange={e => setFormValues(v => ({ ...v, barcode: e.target.value }))} /></label>
              <label className="space-y-1 text-sm">الوزن<Input type="number" min="0" step="any" value={formValues.weight} onChange={e => setFormValues(v => ({ ...v, weight: e.target.value }))} /></label>
              <label className="space-y-1 text-sm">الوحدة<select className="h-10 w-full rounded-md border bg-background px-3" value={formValues.weightUnit} onChange={e => setFormValues(v => ({ ...v, weightUnit: e.target.value as ProductWeightUnit | '' }))}><option value="">—</option><option value="g">g</option><option value="Kg">Kg</option><option value="L">L</option></select></label>
            </div>
            <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
              <label className="space-y-1 text-sm">
                <span className="font-medium text-foreground">مسار / رابط صورة النكهة</span>
                <Input
                  value={formValues.imagePath}
                  placeholder="/storage/products/hot.png"
                  disabled={isSaving}
                  onChange={(event) => setFormValues((previous) => ({ ...previous, imagePath: event.target.value }))}
                />
              </label>

              <div className="space-y-1 text-sm">
                <span className="font-medium text-foreground">رفع صورة النكهة</span>
                <ImageUploader
                  enableCamera
                  id="product-variant-image"
                  value={formValues.imageFile}
                  currentImagePath={formValues.imagePath || undefined}
                  disabled={isSaving}
                  onChange={(imageFile) => setFormValues((previous) => ({ ...previous, imageFile }))}
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={closeDialog} disabled={isSaving}>
                إلغاء
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? (
                  <><LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> {formValues.imageFile ? 'جاري رفع صورة النكهة...' : 'جاري حفظ النكهة...'}</>
                ) : isEditing ? 'حفظ تعديل النكهة' : 'حفظ النكهة'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(variantToDelete)}
        onOpenChange={(open) => {
          if (!open) {
            setVariantToDelete(null);
          }
        }}
        onConfirm={confirmDelete}
        titleKey="حذف النكهة؟"
        descriptionKey="سيتم حذف هذه النكهة من المنتج."
        confirmLabelKey="حذف"
        isLoading={isDeleting}
      />
    </Card>
  );
}
