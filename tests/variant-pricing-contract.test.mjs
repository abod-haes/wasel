import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVariantUsdPrice, canDeleteExistingVariant, getVariantEditPrice } from '../src/features/products/lib/variant-pricing.ts';
test('accepts zero and nonnegative USD price', () => {
  assert.equal(parseVariantUsdPrice('0'), 0);
  assert.equal(parseVariantUsdPrice('12.50'), 12.5);
});
test('rejects empty, invalid and negative amounts', () => {
  for (const value of [undefined, '', ' ', 'abc', -1, NaN, Infinity]) {
    assert.throws(() => parseVariantUsdPrice(value));
  }
});
test('editor uses original USD value, never a discounted or invented fallback', () => {
  assert.equal(getVariantEditPrice(12), '12');
  assert.equal(getVariantEditPrice(0), '0');
  assert.equal(getVariantEditPrice(undefined), '');
  assert.equal(getVariantEditPrice(null), '');
});
test('protects last existing flavor', () => {
  assert.equal(canDeleteExistingVariant(0), false);
  assert.equal(canDeleteExistingVariant(1), false);
  assert.equal(canDeleteExistingVariant(2), true);
});
