import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(path, 'utf8');

test('mobile table pages keep document scroll while desktop keeps fixed table workspace', () => {
  const layout = read('src/app/layouts/app-layout.tsx');
  assert.match(layout, /min-h-dvh lg:fixed lg:inset-0/);
  assert.match(layout, /lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden/);
  assert.match(layout, /pb-8 lg:min-h-0 lg:flex-1 lg:overflow-hidden lg:pb-0/);
  assert.doesNotMatch(layout, /'fixed inset-0 flex min-h-0 flex-col overflow-hidden'/);

  const page = read('src/components/shared/PageContainer.tsx');
  assert.match(page, /fixedTableLayout && 'lg:flex lg:h-full/);
  assert.match(page, /lg:overflow-hidden lg:space-y-0/);
  assert.doesNotMatch(page, /fixedTableLayout && 'flex h-full min-h-0/);
});

test('mobile table can grow vertically with viewport scroll and scroll horizontally for columns', () => {
  const table = read('src/components/shared/DataTable.tsx');
  assert.match(table, /dashboard-data-table min-w-0 rounded-xl/);
  assert.match(table, /lg:flex lg:h-full lg:min-h-0 lg:flex-1/);
  assert.match(table, /containerClassName="w-full overflow-x-auto overscroll-x-contain/);
  assert.match(table, /lg:overscroll-contain lg:overflow-auto/);
  assert.doesNotMatch(table, /className="dashboard-data-table flex h-full min-h-0/);
});

test('opening selects on phones does not autofocus the search and launch keyboard', () => {
  const select = read('src/components/ui/select.tsx');
  assert.match(select, /matchMedia\('\(pointer: coarse\)'\)/);
  assert.match(select, /matchMedia\('\(max-width: 1023px\)'\)/);
  assert.match(select, /if \(!touchOrSmallScreen\)/);
  assert.match(select, /onPointerDown=\{\(event\) => event\.stopPropagation\(\)\}/);
  assert.match(select, /text-base sm:text-sm/);
  assert.match(select, /max-h-\[70dvh\]/);
});

test('product camera capture uses a separate rear-camera input with a safe reset', () => {
  const camera = read('src/components/shared/CameraImageButton.tsx');
  assert.match(camera, /type="file"\s+accept="image\/\*"\s+capture="environment"/);
  assert.match(camera, /if \(!disabled && input\.files\?\.length\)/);
  assert.match(camera, /onSelect\(input\.files\);/);
  assert.match(camera, /input\.value = '';/);
  assert.match(camera, /if \(!disabled\) inputRef\.current\?\.click\(\)/);
  assert.match(camera, /type="button"/);
});

test('product creation and variant forms offer camera without changing the gallery input', () => {
  const uploader = read('src/components/shared/ImageUploader.tsx');
  assert.match(uploader, /enableCamera = false/);
  assert.match(uploader, /<CameraImageButton disabled=\{disabled\} size="sm" onSelect=\{setSelectedFile\}>/);
  assert.match(uploader, /ref=\{inputRef\}\s+id=\{inputId\}\s+type="file"\s+accept=\{accept\}/);
  for (const name of ['product-details-form', 'product-form-dialog', 'product-variants-manager']) {
    const form = read(`src/features/products/components/${name}.tsx`);
    const uploaders = form.match(/<ImageUploader\b[\s\S]*?\/>/g) ?? [];
    assert.ok(uploaders.length > 0);
    assert.ok(uploaders.every((instance) => /\benableCamera\b/.test(instance)));
  }
});

test('existing product camera selections reuse add and replace upload handlers', () => {
  const manager = read('src/features/products/components/product-images-manager.tsx');
  assert.match(manager, /<CameraImageButton disabled=\{isMutating\} onSelect=\{handleAddFiles\}>/);
  assert.match(manager, /<CameraImageButton disabled=\{isMutating\} onSelect=\{handleReplaceMain\}>/);
  assert.match(manager, /validateImages\(Array\.from\(files \?\? \[\]\)\)/);
  assert.match(manager, /validateImages\(\[file\]\)/);
  assert.match(manager, /ref=\{addInputRef\} type="file" multiple/);
});

test('camera capture is translated in both dashboard languages', () => {
  for (const language of ['ar', 'en']) {
    const locale = JSON.parse(read(`src/i18n/locales/${language}/common.json`));
    assert.ok(locale.imageUploader.capture.trim());
  }
});

test('product image writes have bounded timeouts and never pause indefinitely offline', () => {
  const api = read('src/features/products/api/product-images-api.ts');
  assert.match(read('src/features/products/api/image-upload-config.ts'), /IMAGE_UPLOAD_CONFIG = \{\s+timeout: 300_000/);
  assert.match(api, /IMAGE_ACTION_CONFIG = \{\s+timeout: 30_000/);
  assert.equal((api.match(/formData, IMAGE_UPLOAD_CONFIG\);/g) ?? []).length, 3);
  assert.equal((api.match(/, IMAGE_ACTION_CONFIG\);/g) ?? []).length, 2);
  const hooks = read('src/features/products/hooks/use-products-query.ts');
  for (const name of ['AddProductImages', 'ReplaceMainProductImage', 'DeleteProductImage', 'SetMainProductImage']) {
    const start = hooks.indexOf(`export const use${name}Mutation`);
    const section = hooks.slice(start, hooks.indexOf('\n};', start));
    assert.match(section, /networkMode: 'always'/);
    assert.match(section, /retry: false/);
  }
});

test('image manager explains pending and failed requests and allows selecting the same file again', () => {
  const manager = read('src/features/products/components/product-images-manager.tsx');
  assert.match(manager, /role="status"/);
  assert.match(manager, /role="alert"/);
  assert.match(manager, /operationError\}/);
  assert.match(manager, /onError: \(error: unknown\) => setOperationError\(getErrorMessage\(error\)\)/);
  assert.match(manager, /addInputRef\.current\.value = '';\s+if \(isMutating \|\| selectedFiles\.length === 0\)/);
  assert.match(manager, /replaceInputRef\.current\.value = '';\s+if \(isMutating \|\| !file/);
  assert.match(manager, /setOperationError\(undefined\);\s+addImagesMutation\.mutate/);
});

test('variant and bundle image uploads use the same five-minute timeout', () => {
  const variants = read('src/features/products/api/product-variants-api.ts');
  assert.equal((variants.match(/buildVariantFormData\(payload\),\s+IMAGE_UPLOAD_CONFIG/g) ?? []).length, 2);
  const dashboard = read('src/features/products/api/products-dashboard-api.ts');
  assert.match(dashboard, /apiClient\.post\('\/api\/Products', formData, IMAGE_UPLOAD_CONFIG\)/);
  assert.match(dashboard, /\/with-image`, formData, IMAGE_UPLOAD_CONFIG\)/);
  const hooks = read('src/features/products/hooks/use-products-query.ts');
  for (const name of ['CreateProductVariant', 'UpdateProductVariant']) {
    const start = hooks.indexOf(`export const use${name}Mutation`);
    const section = hooks.slice(start, hooks.indexOf('\n};', start));
    assert.match(section, /networkMode: 'always'/);
    assert.match(section, /retry: false/);
  }
  const manager = read('src/features/products/components/product-variants-manager.tsx');
  assert.match(manager, /جاري رفع صورة النكهة/);
  assert.match(manager, /if \(isSaving\) return;/);
});
