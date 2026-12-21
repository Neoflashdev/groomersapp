import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal, inputClass } from '@/components/ui';
import { useOwners, usePets } from '@/hooks/data';
import { searchClients } from '@/domain/search';
import { formatPhone, fullName } from '@/domain/format';

export function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const owners = useOwners();
  const pets = usePets();
  const navigate = useNavigate();
  const hits = useMemo(
    () => (q.trim() ? searchClients(owners ?? [], pets ?? [], q).slice(0, 20) : []),
    [owners, pets, q],
  );
  const go = (to: string) => {
    onClose();
    setQ('');
    navigate(to);
  };
  return (
    <Modal open={open} onClose={onClose} title="Search">
      <label htmlFor="global-search" className="sr-only">
        Search owner, pet or phone
      </label>
      <input
        id="global-search"
        autoFocus
        type="search"
        className={inputClass}
        placeholder="Owner, pet, phone or breed"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
        {hits.map((h) => (
          <li key={h.owner.id} className="py-1">
            <button
              type="button"
              className="w-full min-h-11 rounded-lg px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
              onClick={() => go(`/clients/${h.owner.id}`)}
            >
              <span className="block font-medium">{fullName(h.owner)}</span>
              <span className="block text-sm text-slate-600 dark:text-slate-400">
                {[formatPhone(h.owner.phone), h.pets.map((p) => p.name).join(', ')].filter(Boolean).join(' · ')}
              </span>
            </button>
            {h.matchedPetIds.map((pid) => {
              const p = h.pets.find((x) => x.id === pid)!;
              return (
                <button
                  key={pid}
                  type="button"
                  className="ml-4 w-[calc(100%-1rem)] min-h-11 rounded-lg px-2 py-1 text-left text-accent-800 hover:bg-slate-100 dark:text-accent-200 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
                  onClick={() => go(`/pets/${p.id}`)}
                >
                  Pet: {p.name} {p.breed && `(${p.breed})`}
                </button>
              );
            })}
          </li>
        ))}
        {q.trim() && hits.length === 0 && <li className="py-3 text-slate-600 dark:text-slate-400">No matches.</li>}
      </ul>
    </Modal>
  );
}
