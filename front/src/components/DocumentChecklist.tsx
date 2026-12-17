import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button, Card, Table, type TableColumn } from '../design-system/index.js';
import { formatTimestamp } from '../lib/applications.js';
import {
  DOC_TYPE_LABELS,
  MAX_DOCUMENT_BYTES,
  deleteDocument,
  downloadDocument,
  formatFileSize,
  listDocuments,
  preflightFile,
  uploadDocument,
  type DocType,
  type DocumentRecord,
} from '../lib/documents.js';

const DOC_TYPE_OPTIONS: DocType[] = ['transcript', 'id_card', 'other'];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load the documents.';
}

export interface DocumentChecklistProps {
  applicationId: string;
  /** Students may upload/delete while the application is editable. */
  canEdit?: boolean;
}

/**
 * The application form's document checklist: upload a PDF/JPG/PNG (≤ 5 MB),
 * list the attached files, download them through the authenticated API, and
 * delete a mistake. Registrar views pass `canEdit={false}` for download only
 * (Requirements 3.1–3.5).
 */
export function DocumentChecklist({ applicationId, canEdit = false }: DocumentChecklistProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [docType, setDocType] = useState<DocType>('transcript');
  const [file, setFile] = useState<File | null>(null);
  const [validation, setValidation] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    listDocuments(applicationId)
      .then((rows) => {
        if (!cancelled) setDocuments(rows);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [applicationId]);

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    setNotice(null);
    setError(null);
    setFile(selected);
    setValidation(selected ? preflightFile(selected) : null);
  };

  const onUpload = async () => {
    setError(null);
    setNotice(null);

    if (!file) {
      setValidation('Choose a file to upload.');
      return;
    }
    const preflight = preflightFile(file);
    if (preflight) {
      setValidation(preflight);
      return;
    }

    setValidation(null);
    setUploading(true);
    try {
      const created = await uploadDocument(applicationId, docType, file);
      setDocuments((current) => [created, ...current]);
      setNotice(`${DOC_TYPE_LABELS[created.doc_type]} uploaded.`);
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setUploading(false);
    }
  };

  const onDownload = async (document: DocumentRecord) => {
    setError(null);
    setBusyId(document.id);
    try {
      await downloadDocument(document);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  };

  const onDelete = async (document: DocumentRecord) => {
    setError(null);
    setNotice(null);
    setBusyId(document.id);
    try {
      await deleteDocument(document.id);
      setDocuments((current) => current.filter((row) => row.id !== document.id));
      setNotice(`${DOC_TYPE_LABELS[document.doc_type]} removed.`);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  };

  const columns: TableColumn<DocumentRecord>[] = [
    {
      key: 'doc_type',
      header: 'Document',
      render: (row) => DOC_TYPE_LABELS[row.doc_type],
      sortValue: (row) => DOC_TYPE_LABELS[row.doc_type],
      sortable: true,
    },
    {
      key: 'type',
      header: 'Type',
      render: (row) => row.type.toUpperCase(),
      sortable: true,
    },
    {
      key: 'size_bytes',
      header: 'Size',
      render: (row) => formatFileSize(row.size_bytes),
      sortValue: (row) => row.size_bytes,
      sortable: true,
    },
    {
      key: 'uploaded_at',
      header: 'Uploaded',
      render: (row) => formatTimestamp(row.uploaded_at),
      sortValue: (row) => row.uploaded_at,
      sortable: true,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            loading={busyId === row.id}
            onClick={() => void onDownload(row)}
            aria-label={`Download ${DOC_TYPE_LABELS[row.doc_type]}`}
          >
            Download
          </Button>
          {canEdit && (
            <Button
              variant="danger"
              loading={busyId === row.id}
              onClick={() => void onDelete(row)}
              aria-label={`Delete ${DOC_TYPE_LABELS[row.doc_type]}`}
            >
              Delete
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <Card
      title="Supporting documents"
      subtitle="PDF, JPG or PNG, up to 5 MB each. Only you and the registrar can open these files."
    >
      {canEdit && (
        <div className="mb-5 flex flex-col gap-3 rounded-lg border border-teal-100/80 bg-[#F0FDFA] p-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,10rem)_1fr_auto] sm:items-end">
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
              Document type
              <select
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#1F2937] shadow-sm focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                value={docType}
                onChange={(event) => setDocType(event.target.value as DocType)}
              >
                {DOC_TYPE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {DOC_TYPE_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-slate-700">
              Choose file
              <input
                ref={fileInput}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-[#1F2937] shadow-sm file:mr-3 file:rounded-md file:border-0 file:bg-[#134E4A] file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-[#0f3f3c] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={onFileChange}
              />
            </label>
            <Button loading={uploading} onClick={() => void onUpload()}>
              Upload
            </Button>
          </div>
          <p className="m-0 text-xs text-slate-500">
            The server also checks the file's magic bytes, so renaming a file does not
            bypass the {formatFileSize(MAX_DOCUMENT_BYTES)} limit or the type rules.
          </p>
          {validation && (
            <p className="m-0 text-sm font-medium text-red-700" role="alert">
              {validation}
            </p>
          )}
        </div>
      )}

      {notice && (
        <div
          className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
          role="status"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {error}
        </div>
      )}

      {loading ? (
        <p className="m-0 text-slate-500" role="status">
          Loading documents…
        </p>
      ) : (
        <Table
          columns={columns}
          rows={documents}
          rowKey={(row) => row.id}
          emptyMessage="No documents attached yet."
        />
      )}
    </Card>
  );
}



