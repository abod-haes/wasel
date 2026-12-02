import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { queryKeys } from '@/constants/query-keys';
import { productsDashboardApi, type CatalogWorkbookResult } from '@/features/products/api/products-dashboard-api';

export function CatalogWorkbookControls() {
  const client = useQueryClient();
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<CatalogWorkbookResult>();
  const download = useMutation({ mutationFn: productsDashboardApi.exportWorkbook, onSuccess: blob => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = 'rodo-catalog.xlsx'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }});
  const validate = useMutation({ mutationFn: (source: File) => productsDashboardApi.importWorkbook(source, true), onSuccess: result => setPreview(result), onError: () => setPreview(undefined) });
  const apply = useMutation({ mutationFn: (source: File) => productsDashboardApi.importWorkbook(source, false), onSuccess: () => {
    setPreview(undefined); setFile(undefined);
    void client.invalidateQueries({ queryKey: queryKeys.products.root });
    void client.invalidateQueries({ queryKey: queryKeys.categories.root });
    toast.success('تم تطبيق تعديلات الكتالوج.');
  }, onError: () => setPreview(undefined) });
  const busy = validate.isPending || apply.isPending;
  return <section className="space-y-3 rounded-xl border p-4">
    <h2 className="font-semibold">تعديل الكتالوج عبر Excel</h2>
    <p className="text-sm text-muted-foreground">صدّر ملفاً جديداً. عدّل Flavors.Price بالدولار فقط لتغيير الأسعار؛ Products.StartingPrice للقراءة. لا تعدّل المعرفات أو حقول الملكية والصور.</p>
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" disabled={download.isPending || busy} onClick={() => download.mutate()}>تصدير الكتالوج</Button>
      <input type="file" accept=".xlsx" disabled={busy} onChange={e => { setFile(e.target.files?.[0]); setPreview(undefined); }} />
      <Button variant="outline" disabled={!file || busy} onClick={() => { setPreview(undefined); if (file) validate.mutate(file); }}>فحص الملف</Button>
      <Button disabled={!file || !preview || !preview.dryRun || busy || preview.changes.length === 0} onClick={() => { if (file && preview?.dryRun && window.confirm('تطبيق التعديلات التي تمت مراجعتها؟')) apply.mutate(file); }}>تطبيق التعديلات</Button>
    </div>
    {(download.isError || validate.isError || apply.isError) && <p role="alert" className="text-sm text-destructive">تعذر تنفيذ العملية. راجع الملف وحاول مجدداً.</p>}
    {preview && <div className="space-y-2">
      <p className="text-sm">المنتجات المتأثرة: {preview.updatedProducts} — النكهات المتأثرة: {preview.updatedFlavors} — التغييرات: {preview.changes.length}</p>
      <div className="max-h-72 overflow-auto"><table className="w-full text-sm"><thead><tr><th>العنصر</th><th>الحقل</th><th>قبل</th><th>بعد</th></tr></thead><tbody>{preview.changes.map((change, i) => <tr key={i} className="border-t"><td>{change.entityType} {change.entityId}</td><td>{change.field}</td><td>{change.before ?? '—'}</td><td>{change.after ?? '—'}</td></tr>)}</tbody></table></div>
    </div>}
  </section>;
}
