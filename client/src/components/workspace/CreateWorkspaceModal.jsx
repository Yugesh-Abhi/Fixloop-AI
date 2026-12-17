import { useEffect, useRef } from 'react';
import { Sparkles, X } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Card, CardContent } from '../ui/Card';
import { WorkspaceCreateForm } from './WorkspaceCreateForm';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal dialog allowing authenticated users to create an additional organization workspace.
 * Manages focus trapping, Escape dismissal, background scroll lock, and focus restoration.
 */
export function CreateWorkspaceModal({ open, onClose }) {
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose?.();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-workspace-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div ref={dialogRef} className="relative z-10 w-full max-w-lg">
        <Card glass className="border-white/15">
          <CardContent className="pt-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <Badge tone="violet" className="mb-2.5">
                  <Sparkles className="h-3 w-3" />
                  New Workspace
                </Badge>
                <h2
                  id="create-workspace-modal-title"
                  className="text-xl font-semibold tracking-tight text-white"
                >
                  Create an organization
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Separate software incidents, roles, and future Hindsight memory per team.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close create workspace dialog"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <WorkspaceCreateForm
              autoFocus
              onCancel={onClose}
              onSuccess={() => onClose?.()}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
