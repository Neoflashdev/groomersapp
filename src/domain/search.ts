import { normalizePhone } from './format';
import type { Owner, Pet } from '@/db/schema';

export interface SearchHit {
  owner: Owner;
  pets: Pet[];
  matchedPetIds: string[];
}

/** Search owners by owner name, pet name, phone digits or breed. Case-insensitive. */
export function searchClients(owners: Owner[], pets: Pet[], query: string): SearchHit[] {
  const q = query.trim().toLowerCase();
  const qDigits = normalizePhone(q);
  const petsByOwner = new Map<string, Pet[]>();
  for (const p of pets) {
    if (p.deletedAt) continue;
    const arr = petsByOwner.get(p.ownerId) ?? [];
    arr.push(p);
    petsByOwner.set(p.ownerId, arr);
  }
  const hits: SearchHit[] = [];
  for (const o of owners) {
    if (o.deletedAt) continue;
    const ps = petsByOwner.get(o.id) ?? [];
    if (!q) {
      hits.push({ owner: o, pets: ps, matchedPetIds: [] });
      continue;
    }
    const name = `${o.firstName} ${o.lastName}`.toLowerCase();
    const ownerMatch =
      name.includes(q) ||
      o.email.toLowerCase().includes(q) ||
      (qDigits.length >= 3 && o.phone.includes(qDigits));
    const matchedPets = ps.filter(
      (p) => p.name.toLowerCase().includes(q) || p.breed.toLowerCase().includes(q),
    );
    if (ownerMatch || matchedPets.length) {
      hits.push({ owner: o, pets: ps, matchedPetIds: matchedPets.map((p) => p.id) });
    }
  }
  return hits.sort((a, b) =>
    `${a.owner.lastName} ${a.owner.firstName}`.localeCompare(
      `${b.owner.lastName} ${b.owner.firstName}`,
    ),
  );
}
