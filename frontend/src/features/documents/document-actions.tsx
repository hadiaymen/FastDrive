
"use client";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, Eye, RefreshCw, Trash2, XCircle } from "lucide-react";
import { documentService } from "@/services";
import { getApiError } from "@/utils/format";
import type { LearnerDocument } from "@/types";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/primitives";
import { ConfirmDialog, Dialog } from "@/components/dialogs/dialog";
import { validateDocumentFile } from "./document-upload";

export function DocumentActions({ doc, canManage, invalidateKeys }: {
  doc: LearnerDocument; canManage: boolean; invalidateKeys: string[][];
}) {
  const queryClient = useQueryClient();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewKind, setPreviewKind] = useState<"image" | "pdf" | "other">("other");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const invalidate = () => invalidateKeys.forEach((key) => queryClient.invalidateQueries({ queryKey: key }));
  const updateMutation = useMutation({
    mutationFn: (verification_status: string) => documentService.update(doc.id, { verification_status }),
    onSuccess: () => { toast.success("Document status updated."); invalidate(); },
    onError: (e) => toast.error(getApiError(e).detail),
  });
  const deleteMutation = useMutation({
    mutationFn: () => documentService.remove(doc.id),
    onSuccess: () => { toast.success("Document deleted."); setConfirmDelete(false); invalidate(); },
    onError: (e) => toast.error(getApiError(e).detail),
  });

  const preview = async () => {
    setBusy("preview");
    try {
      const blob = await documentService.fetchBlob(doc.id, "inline");
      setPreviewKind(blob.type.startsWith("image/") ? "image" : blob.type === "application/pdf" ? "pdf" : "other");
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (e) { toast.error(getApiError(e).detail); }
    finally { setBusy(null); }
  };
  const download = async () => {
    setBusy("download");
    try {
      const blob = await documentService.fetchBlob(doc.id, "attachment");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = doc.original_filename; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { toast.error(getApiError(e).detail); }
    finally { setBusy(null); }
  };
  const replace = async (file: File | undefined) => {
    if (!file) return;
    const invalid = validateDocumentFile(file);
    if (invalid) { toast.error(invalid); return; }
    setBusy("replace");
    try { await documentService.replace(doc.id, file); toast.success("Document replaced; verification reset to Uploaded."); invalidate(); }
    catch (e) { toast.error(getApiError(e).detail); }
    finally { setBusy(null); }
  };
  const closePreview = () => { if (previewUrl) URL.revokeObjectURL(previewUrl); setPreviewUrl(null); };

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Button variant="ghost" className="px-2 py-1" loading={busy === "preview"} onClick={preview} aria-label={`Preview ${doc.original_filename}`}><Eye className="h-4 w-4" /> Preview</Button>
      <Button variant="ghost" className="px-2 py-1" loading={busy === "download"} onClick={download} aria-label={`Download ${doc.original_filename}`}><Download className="h-4 w-4" /> Download</Button>
      {canManage ? (
        <>
          {doc.verification_status !== "verified" ? (
            <Button variant="ghost" className="px-2 py-1 text-emerald-700" loading={updateMutation.isPending}
              onClick={() => updateMutation.mutate("verified")} aria-label="Verify document"><CheckCircle2 className="h-4 w-4" /> Verify</Button>
          ) : null}
          {doc.verification_status !== "rejected" ? (
            <Button variant="ghost" className="px-2 py-1 text-red-700" loading={updateMutation.isPending}
              onClick={() => updateMutation.mutate("rejected")} aria-label="Reject document"><XCircle className="h-4 w-4" /> Reject</Button>
          ) : null}
          {doc.verification_status !== "reupload_required" ? (
            <Button variant="ghost" className="px-2 py-1 text-orange-700" loading={updateMutation.isPending}
              onClick={() => updateMutation.mutate("reupload_required")} aria-label="Request re-upload"><RefreshCw className="h-4 w-4" /> Re-upload</Button>
          ) : null}
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-sm text-slate-600 hover:bg-slate-100">
            <RefreshCw className="h-4 w-4" /> Replace
            <input type="file" className="sr-only" aria-label={`Replace ${doc.original_filename}`}
              accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => replace(e.target.files?.[0])} />
          </label>
          <Button variant="ghost" className="px-2 py-1 text-red-700" onClick={() => setConfirmDelete(true)} aria-label="Delete document"><Trash2 className="h-4 w-4" /> Delete</Button>
        </>
      ) : null}
      <Dialog open={Boolean(previewUrl)} title={doc.original_filename} onClose={closePreview} wide>
        {previewUrl && previewKind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt={`Preview of ${doc.original_filename}`} className="mx-auto max-h-[70vh] rounded-lg" />
        ) : previewUrl && previewKind === "pdf" ? (
          <iframe src={previewUrl} title={`Preview of ${doc.original_filename}`} className="h-[70vh] w-full rounded-lg border border-slate-200" />
        ) : <p className="text-sm text-slate-500">Preview is not available for this file type. Use Download instead.</p>}
      </Dialog>
      <ConfirmDialog open={confirmDelete} title="Delete document" danger loading={deleteMutation.isPending}
        message={`Delete "${doc.original_filename}"? This permanently removes the stored file.`}
        confirmLabel="Delete" onConfirm={() => deleteMutation.mutate()} onClose={() => setConfirmDelete(false)} />
    </div>
  );
}
