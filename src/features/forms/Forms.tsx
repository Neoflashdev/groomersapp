import { useState } from 'react';
import { FileText, Printer } from 'lucide-react';
import { useOwners, usePets, useSettings } from '@/hooks/data';
import { consentFormPdf, intakeFormPdf, savePdf } from '@/lib/pdf';
import { fullName } from '@/domain/format';
import { Button, Card, PageHeader, Select } from '@/components/ui';
import { useFeedback } from '@/components/feedback';

export function Forms() {
  const settings = useSettings();
  const owners = useOwners();
  const pets = usePets();
  const { toast } = useFeedback();
  const [petId, setPetId] = useState('');
  if (!owners || !pets) return null;
  const pet = pets.find((p) => p.id === petId);
  const owner = pet ? owners.find((o) => o.id === pet.ownerId) : undefined;
  const sortedPets = [...pets].sort((a, b) => a.name.localeCompare(b.name));
  const run = async (kind: 'intake' | 'consent') => {
    const f = await savePdf(kind === 'intake' ? intakeFormPdf(settings, owner, pet) : consentFormPdf(settings, owner, pet));
    toast(`Saved ${f}`);
  };
  return (
    <div>
      <PageHeader title="Forms" subtitle="Printable PDFs for new clients." />
      <Card className="mb-4">
        <Select label="Fill in for a pet (optional)" id="forms-pet" value={petId} onChange={(e) => setPetId(e.target.value)}>
          <option value="">Blank form</option>
          {sortedPets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({fullName(owners.find((o) => o.id === p.ownerId))})
            </option>
          ))}
        </Select>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <FileText aria-hidden="true" /> New client intake
          </h2>
          <p className="text-slate-600 dark:text-slate-400">Owner contact, pet details, vet, health and behavior.</p>
          <Button variant="primary" onClick={() => run('intake')}>
            <Printer size={18} aria-hidden="true" /> Intake form PDF
          </Button>
        </Card>
        <Card className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <FileText aria-hidden="true" /> Grooming release & consent
          </h2>
          <p className="text-slate-600 dark:text-slate-400">Uses the policies text from Settings.</p>
          <Button variant="primary" onClick={() => run('consent')}>
            <Printer size={18} aria-hidden="true" /> Consent form PDF
          </Button>
        </Card>
      </div>
      <p className="mt-4 text-slate-600 dark:text-slate-400">Receipts are on each completed appointment.</p>
    </div>
  );
}
