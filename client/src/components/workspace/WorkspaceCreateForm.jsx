import { useState } from 'react';
import { AlertCircle, ArrowRight, Building2, Globe, RotateCcw } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useOrg } from '../../context/OrgContext';
import { slugifyOrganizationName, validateWorkspaceInput } from '../../context/orgWorkspaceUtils';

/**
 * Reusable organization creation form backed by OrgContext.createOrganization().
 * Shared between first-time WorkspaceOnboarding and in-app CreateWorkspaceModal.
 */
export function WorkspaceCreateForm({
  onSuccess,
  onCancel,
  submitLabel = 'Create Workspace',
  autoFocus = false,
}) {
  const { createOrganization, refreshWorkspace } = useOrg();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function handleNameChange(event) {
    const nextName = event.target.value;
    setName(nextName);
    if (!slugManuallyEdited) {
      setSlug(slugifyOrganizationName(nextName));
    }
    if (errors.name) {
      setErrors((prev) => ({ ...prev, name: undefined }));
    }
  }

  function handleSlugChange(event) {
    const nextSlug = event.target.value.toLowerCase();
    setSlugManuallyEdited(true);
    setSlug(nextSlug);
    if (errors.slug) {
      setErrors((prev) => ({ ...prev, slug: undefined }));
    }
  }

  function handleResetAutoSlug() {
    setSlugManuallyEdited(false);
    setSlug(slugifyOrganizationName(name));
    setErrors((prev) => ({ ...prev, slug: undefined }));
  }

  async function submitWorkspace() {
    setServerError(null);
    const nextErrors = validateWorkspaceInput({ name, slug });
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const created = await createOrganization({
        name: name.trim(),
        slug: slug.trim(),
      });
      onSuccess?.(created);
    } catch (err) {
      if (err?.code === 'ORG_SLUG_TAKEN') {
        setErrors((prev) => ({
          ...prev,
          slug: 'This slug is already in use. Choose another identifier.',
        }));
      }
      setServerError(err);
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    submitWorkspace();
  }

  return (
    <>
      {serverError && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div className="flex-1 space-y-2">
              <p>{serverError.message || 'Unable to create organization workspace.'}</p>
              {serverError.code === 'PROFILE_NOT_INITIALIZED' && (
                <p className="text-rose-200/80">
                  Your user profile record is not initialized yet. Refresh workspace status or
                  contact your administrator if this account pre-dates database triggers.
                </p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={submitWorkspace}
                  disabled={submitting}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 text-[11px] font-medium text-rose-100 hover:bg-rose-500/25 disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry Create
                </button>
                {serverError.code === 'PROFILE_NOT_INITIALIZED' && (
                  <button
                    type="button"
                    onClick={() => refreshWorkspace()}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.1]"
                  >
                    Refresh Workspace
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          id="org-name"
          label="Organization Name"
          type="text"
          placeholder="e.g. Acme Platform Engineering"
          hint="2 to 80 characters"
          icon={Building2}
          value={name}
          onChange={handleNameChange}
          error={errors.name}
          disabled={submitting}
          autoFocus={autoFocus}
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="org-slug" className="block text-sm font-medium text-slate-200">
              Workspace Slug
            </label>
            {slugManuallyEdited && (
              <button
                type="button"
                onClick={handleResetAutoSlug}
                className="text-xs font-medium text-[#8B75FF] hover:text-white"
              >
                Auto-generate from name
              </button>
            )}
          </div>
          <Input
            id="org-slug"
            type="text"
            placeholder="acme-platform-engineering"
            hint="Lowercase letters, numbers, and hyphens only"
            icon={Globe}
            value={slug}
            onChange={handleSlugChange}
            error={errors.slug}
            disabled={submitting}
            className="font-mono"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-1">
          {onCancel && (
            <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>
              Cancel
            </Button>
          )}
          <Button
            type="submit"
            loading={submitting}
            className={onCancel ? '' : 'w-full'}
            size="lg"
          >
            {submitLabel}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </form>
    </>
  );
}
