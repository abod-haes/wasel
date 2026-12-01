/** Admin prices are original, nonnegative USD amounts, never offer prices. */
export function parseVariantUsdPrice(value: string | number | undefined): number {
  if (value === undefined || (typeof value === 'string' && !value.trim())) {
    throw new Error('السعر الأساسي للنكهة بالدولار مطلوب.');
  }
  const price = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(price) || price < 0) {
    throw new Error('أدخل سعراً صالحاً غير سالب بالدولار.');
  }
  return price;
}

export function canDeleteExistingVariant(variantCount: number): boolean {
  return Number.isInteger(variantCount) && variantCount > 1;
}

/** Never persist a discounted final price in the editor. */
export function getVariantEditPrice(originalBasePrice?: number | null): string {
  return typeof originalBasePrice === 'number' && Number.isFinite(originalBasePrice) && originalBasePrice >= 0
    ? String(originalBasePrice)
    : '';
}
