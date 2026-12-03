import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const isDanger = variant === 'danger';

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onCancel}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="relative bg-white border border-redhill-line rounded-md w-full max-w-md p-7 shadow-xl text-redhill-charcoal"
          >
            {/* Close button */}
            <button
              onClick={onCancel}
              className="absolute top-4 right-4 p-1.5 text-redhill-muted hover:text-redhill-charcoal transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Icon */}
            <div className={`w-12 h-12 rounded-md flex items-center justify-center mb-5 ${isDanger ? 'bg-red-50 border border-red-200' : 'bg-rh-soft-ivory border border-redhill-line'}`}>
              {isDanger ? (
                <Trash2 className="w-5 h-5 text-red-700" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-redhill-charcoal" />
              )}
            </div>

            {/* Content */}
            <h2 className="text-xl font-medium text-redhill-charcoal mb-2 font-serif">{title}</h2>
            <p className="text-sm text-redhill-muted leading-relaxed mb-6">{message}</p>

            <div className="bg-rh-soft-ivory border border-redhill-line rounded-xs px-4 py-3 mb-6">
              <p className="text-xs text-redhill-muted font-medium">
                This action cannot be undone.
              </p>
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <button
                onClick={onCancel}
                className="btn-secondary flex-1 py-3"
              >
                {cancelLabel}
              </button>
              <button
                onClick={onConfirm}
                className={`flex-1 py-3 text-xs font-medium uppercase tracking-[0.14em] rounded-xs transition-colors cursor-pointer ${
                  isDanger
                    ? 'bg-red-700 hover:bg-red-800 text-white'
                    : 'bg-rh-black hover:bg-redhill-crimson text-rh-ivory'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
