
"use client";
import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { documentService } from "@/services";
import { getApiError } from "@/utils/format";
import type { LearnerDocument } from "@/types";
import { Button, Select } from "@/components/ui/primitives";
import { FormError, FormField } from "@/components/forms/fields";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export function validateDocumentFile(file: File): string | null {
  if (!ALLOWED.includes(file.type)) return "Only PDF, JPEG, PNG or WebP files are allowed.";
  if (file.size > MAX_BYTES) return "File is larger than 10 MB.";
  if (file.size === 0) return "File is empty.";
  return null;
}

export function DocumentUpload({ learnerId, onUploaded }: { learnerId: string; onUploaded: (d: LearnerDocument) => void }) {
  const [documentType, setDocumentType] = useState("government_id");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    if (!file) { setError("Choose a file to upload."); return; }
    const invalid = validateDocumentFile(file);
    if (invalid) { setError(invalid); return; }
    setUploading(true);
    try {
      const doc = await documentService.upload(learnerId, file, documentType);
      setFile(null); if (inputRef.current) inputRef.current.value = "";
      onUploaded(doc);
    } catch (err) { setError(getApiError(err).detail); }
    finally { setUploading(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3" aria-label="Upload document">
      {error ? <FormError message={error} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Document type" htmlFor="document_type">
          <Select id="document_type" value={documentType} onChange={(e) => setDocumentType(e.target.value)}>
            <option value="government_id">Government ID proof</option>
            <option value="address_proof">Address proof</option>
            <option value="photograph">Passport-size photograph</option>
            <option value="other">Other supporting document</option>
          </Select>
        </FormField>
        <FormField label="File (PDF/JPEG/PNG/WebP, max 10 MB)" htmlFor="document_file">
          <input id="document_file" ref={inputRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-amber-100 file:px-3 file:py-1 file:text-sm file:font-medium" />
        </FormField>
      </div>
      <Button type="submit" loading={uploading}><Upload className="h-4 w-4" /> Upload document</Button>
    </form>
  );
}
