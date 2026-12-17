import { useEffect, useId, useRef, useState } from 'react';
import { Building2, Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useOrg } from '../../context/OrgContext';
import { Badge } from '../ui/Badge';
import { CreateWorkspaceModal } from './CreateWorkspaceModal';
import { getProvisioningMeta, getRoleMeta } from './workspaceBadges';

/**
 * Accessible workspace switcher allowing users to inspect role/provisioning status,
 * switch among verified organizations, and create additional organizations.
 */
export function OrgSwitcher({ onAfterSelect, className = '' }) {
  const {
    organizations,
    activeOrganization,
    activeOrganizationId,
    activeOrganizationRole,
    switchOrganization,
  } = useOrg();

  const [open, setOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const itemRefs = useRef([]);
  const listboxId = useId();

  itemRefs.current.length = organizations.length + 1;

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function focusItem(index) {
    const items = itemRefs.current.filter(Boolean);
    if (items.length === 0) return;
    const bounded = ((index % items.length) + items.length) % items.length;
    items[bounded]?.focus();
  }

  function handleTriggerKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      if (!open) {
        event.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => focusItem(0));
      }
    } else if (event.key === 'ArrowUp' && !open) {
      event.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => focusItem(organizations.length));
    }
  }

  function handleItemKeyDown(event, index) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusItem(index + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusItem(index - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusItem(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusItem(itemRefs.current.filter(Boolean).length - 1);
    }
  }

  function handleSelectOrg(orgId) {
    if (orgId !== activeOrganizationId) {
      switchOrganization(orgId);
    }
    setOpen(false);
    triggerRef.current?.focus();
    onAfterSelect?.();
  }

  function handleOpenCreateModal() {
    setOpen(false);
    setModalOpen(true);
  }

  const activeRoleMeta = getRoleMeta(activeOrganizationRole);
  const activeProvMeta = getProvisioningMeta(activeOrganization?.provisioning_status);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Switch active organization, current: ${activeOrganization?.name || 'None'}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-white/[0.09] bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-[#7C5CFF]/40 hover:bg-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#7C5CFF]/30 bg-[#7C5CFF]/15 text-[#B6A7FF]">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {activeOrganization?.name || 'Select Workspace'}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
              <span className="truncate">{activeRoleMeta.label}</span>
              <span>•</span>
              <span className="truncate text-amber-300/90">{activeProvMeta.label}</span>
            </div>
          </div>
        </div>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Organizations"
          className="absolute left-0 right-0 z-50 mt-2 overflow-hidden rounded-2xl border border-white/15 bg-[#0C0F19]/95 p-1.5 shadow-glass backdrop-blur-xl"
        >
          <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Your Workspaces ({organizations.length})
          </div>

          <div className="max-h-60 space-y-1 overflow-y-auto">
            {organizations.map((org, idx) => {
              const isSelected = org.id === activeOrganizationId;
              const roleMeta = getRoleMeta(org.role);
              const provMeta = getProvisioningMeta(org.provisioning_status);

              return (
                <button
                  key={org.id}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelectOrg(org.id)}
                  onKeyDown={(e) => handleItemKeyDown(e, idx)}
                  className={`flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF] ${
                    isSelected
                      ? 'bg-[#7C5CFF]/15 text-white'
                      : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">{org.name}</p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                      {org.slug}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone={roleMeta.tone} className="px-2 py-0 text-[10px]">
                        {roleMeta.label}
                      </Badge>
                      <Badge tone={provMeta.tone} className="px-2 py-0 text-[10px]">
                        {provMeta.label}
                      </Badge>
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#8B75FF]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-1.5 border-t border-white/[0.08] pt-1.5">
            <button
              ref={(el) => {
                itemRefs.current[organizations.length] = el;
              }}
              type="button"
              onClick={handleOpenCreateModal}
              onKeyDown={(e) => handleItemKeyDown(e, organizations.length)}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#C4B8FF] transition-colors hover:bg-[#7C5CFF]/15 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Workspace</span>
            </button>
          </div>
        </div>
      )}

      <CreateWorkspaceModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          requestAnimationFrame(() => triggerRef.current?.focus());
          onAfterSelect?.();
        }}
      />
    </div>
  );
}
