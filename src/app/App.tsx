import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ensureInitialized, purgeDeleted } from '@/db/repo';
import { FeedbackProvider } from '@/components/feedback';
import { EmptyState, LinkButton } from '@/components/ui';
import { UpdateToast } from '@/pwa/pwa';
import { loadDemoData } from '@/db/seed/loadDemo';
import { isDemoMode } from '@/license/demo';
import { LicenseGate } from '@/license/LicenseGate';
import { Layout } from './Layout';
import { ThemeController } from './theme';
import { Today } from '@/features/today/Today';
import { Calendar } from '@/features/calendar/Calendar';
import { ClientsList } from '@/features/clients/ClientsList';
import { OwnerForm } from '@/features/clients/OwnerForm';
import { OwnerDetail } from '@/features/clients/OwnerDetail';
import { PetForm } from '@/features/pets/PetForm';
import { PetProfile } from '@/features/pets/PetProfile';
import { AppointmentForm } from '@/features/appointments/AppointmentForm';
import { AppointmentDetail } from '@/features/appointments/AppointmentDetail';
import { Rebook } from '@/features/rebook/Rebook';
import { Vaccines } from '@/features/vaccines/Vaccines';
import { Calculator } from '@/features/pricing/Calculator';
import { ServicesSettings } from '@/features/pricing/ServicesSettings';
import { Reports } from '@/features/reports/Reports';
import { Forms } from '@/features/forms/Forms';
import { BackupPage } from '@/features/backup/BackupPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { RecentlyDeleted } from '@/features/settings/RecentlyDeleted';
import { More } from '@/features/settings/More';

let startup: Promise<void> | null = null;
/** Runs once per page load (React may mount effects twice in development). */
function initStorage(): Promise<void> {
  startup ??= (async () => {
    await ensureInitialized();
    if (isDemoMode()) await loadDemoData(); // the demo starts fresh every time
    await purgeDeleted(30);
  })();
  return startup;
}

export function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    initStorage().then(
      () => setReady(true),
      (e) => setError(e instanceof Error ? e.message : 'The app could not open its storage.'),
    );
  }, []);

  if (error)
    return (
      <div className="p-6">
        <EmptyState title="Storage is not available">
          {error} Private browsing modes can block storage. Please open the app in a normal browser window.
        </EmptyState>
      </div>
    );
  if (!ready) return null;

  return (
    <BrowserRouter>
      <FeedbackProvider>
        <ThemeController />
        <UpdateToast />
        <LicenseGate>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Today />} />
            <Route path="calendar" element={<Calendar />} />
            <Route path="clients" element={<ClientsList />} />
            <Route path="clients/new" element={<OwnerForm />} />
            <Route path="clients/:ownerId" element={<OwnerDetail />} />
            <Route path="clients/:ownerId/edit" element={<OwnerForm />} />
            <Route path="pets/new" element={<PetForm />} />
            <Route path="pets/:petId" element={<PetProfile />} />
            <Route path="pets/:petId/edit" element={<PetForm />} />
            <Route path="appointments/new" element={<AppointmentForm />} />
            <Route path="appointments/:appointmentId" element={<AppointmentDetail />} />
            <Route path="appointments/:appointmentId/edit" element={<AppointmentForm />} />
            <Route path="rebook" element={<Rebook />} />
            <Route path="vaccines" element={<Vaccines />} />
            <Route path="pricing" element={<Calculator />} />
            <Route path="services" element={<ServicesSettings />} />
            <Route path="reports" element={<Reports />} />
            <Route path="forms" element={<Forms />} />
            <Route path="backup" element={<BackupPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="deleted" element={<RecentlyDeleted />} />
            <Route path="more" element={<More />} />
            <Route
              path="*"
              element={
                <EmptyState title="Page not found" actions={<LinkButton to="/">Go to Today</LinkButton>} />
              }
            />
          </Route>
        </Routes>
        </LicenseGate>
      </FeedbackProvider>
    </BrowserRouter>
  );
}
