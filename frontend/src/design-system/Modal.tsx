import { useEffect, type ReactNode } from 'react';

export type ModalProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
};

export function Modal({ open, title, onClose, children, footer }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      data-testid="modal-backdrop"
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl border border-teal-100 bg-white shadow-[0_20px_60px_rgba(19,78,74,0.18)]"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-4 border-b border-teal-100 px-6 py-4">
          <h2 className="text-lg font-semibold text-[#1F2937]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg border border-teal-100 bg-white px-2.5 py-1.5 text-sm text-slate-500 hover:bg-teal-50 hover:text-[#134E4A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
          >
            ✕
          </button>
        </header>
        <div className="px-6 py-5">{children}</div>
        {footer && (
          <footer className="flex justify-end gap-2 border-t border-teal-100 px-6 py-4">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
