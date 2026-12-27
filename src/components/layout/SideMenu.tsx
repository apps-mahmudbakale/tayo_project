import {  useEffect, useRef  } from 'react';
import { NavLink } from 'react-router-dom';
import { X } from 'lucide-react';
import { navForRole } from '@/lib/permissions';
import type { RoleId } from '@/types/domain';

export function SideMenu({
  open,
  onClose,
  role,
}: {
  open: boolean;
  onClose: () => void;
  role: RoleId;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const groups = navForRole(role);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    panelRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 bg-slate-900/40" onMouseDown={onClose}>
      <nav
        ref={panelRef}
        aria-label="Main menu"
        onMouseDown={(e) => e.stopPropagation()}
        className="h-full w-80 max-w-[85vw] overflow-y-auto bg-white p-5 shadow-xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">Menu</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {groups.map((group) => (
          <section key={group.id} className="mb-6">
            <h3 className="mb-2 border-b border-slate-200 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
              {group.label}
            </h3>
            <ul className="space-y-1">
              {group.items.map((item) => (
                <li key={item.id}>
                  <NavLink
                    to={item.path}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `flex min-h-[48px] items-center rounded-xl px-3 text-base transition-colors ${
                        isActive
                          ? 'bg-teal-700 font-semibold text-white'
                          : 'text-slate-800 hover:bg-slate-100'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </div>
  );
}
