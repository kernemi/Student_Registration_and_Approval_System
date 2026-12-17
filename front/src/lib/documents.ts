// Document API types and calls. Uploads are multipart/form-data; downloads are
// streamed by the documents service and fetched as a Blob so the Bearer token
// is never placed in a URL.
import { api, apiDownload } from './api.js';

export type DocType = 'transcript' | 'id_card' | 'other';
export type FileType = 'pdf' | 'jpg' | 'png';

export interface DocumentRecord {
  id: string;
  application_id: string;
  doc_type: DocType;
  type: FileType;
  size_bytes: number;
  uploaded_at: string;
}

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  transcript: 'Transcript',
  id_card: 'ID card',
  other: 'Other',
};

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

const ACCEPTED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'];

/** Client-side mirror of the server rule, for immediate inline feedback. */
export function preflightFile(file: File): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ACCEPTED_EXTENSIONS.includes(extension)) {
    return 'Only PDF, JPG or PNG files are accepted.';
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return 'The file exceeds the 5 MB limit.';
  }
  if (file.size === 0) {
    return 'The file is empty.';
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function listDocuments(applicationId: string): Promise<DocumentRecord[]> {
  const query = new URLSearchParams({ applicationId });
  return api.get<DocumentRecord[]>(`/api/documents?${query.toString()}`);
}

/**
 * Load the current user's visible documents across their applications. Each
 * request is tenant-scoped by the owner/registrar checks in Document service;
 * a failed application lookup is treated as no documents rather than crashing
 * the dashboard.
 */
export async function listOwnDocuments(applications: string[]): Promise<DocumentRecord[]> {
  const results = await Promise.all(
    applications.map((applicationId) =>
      listDocuments(applicationId).catch(() => [] as DocumentRecord[]),
    ),
  );
  return results.flat();
}

export function uploadDocument(
  applicationId: string,
  docType: DocType,
  file: File,
): Promise<DocumentRecord> {
  const body = new FormData();
  body.append('applicationId', applicationId);
  body.append('docType', docType);
  body.append('file', file);
  return api.post<DocumentRecord>('/api/documents', body);
}

export function deleteDocument(id: string): Promise<void> {
  return api.delete<void>(`/api/documents/${encodeURIComponent(id)}`);
}

/** Download through the authenticated API, then hand the bytes to the browser. */
export async function downloadDocument(document: DocumentRecord): Promise<void> {
  const { blob, filename } = await apiDownload(
    `/api/documents/${encodeURIComponent(document.id)}`,
  );
  const name =
    filename ?? `${document.doc_type}-${document.id.slice(0, 8)}.${document.type}`;
  const url = URL.createObjectURL(blob);
  try {
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.rel = 'noopener';
    window.document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    // Give the browser a tick to start the download before revoking.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
