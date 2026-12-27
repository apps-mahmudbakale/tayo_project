import {  Suspense  } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { AppShell } from '@/components/layout/AppShell';
import { SignIn } from '@/features/auth/SignIn';
import { ChooseBuilding } from '@/features/auth/ChooseBuilding';
import { HomeDashboard } from '@/features/dashboard/HomeDashboard';
import { ServiceUsersDirectory } from '@/features/service-users/ServiceUsersDirectory';
import { ServiceUserProfile } from '@/features/service-users/ServiceUserProfile';
import { ServiceUserEvents } from '@/features/service-users/ServiceUserEvents';
import { DailyNotesList } from '@/features/daily-notes/DailyNotesList';
import { DailyNoteDay } from '@/features/daily-notes/DailyNoteDay';
import { ShiftsPage } from '@/features/shifts/ShiftsPage';
import { HandoverPage } from '@/features/handover/HandoverPage';
import { MedicationTasksPage } from '@/features/medication/MedicationTasksPage';
import { LiveEmarPage } from '@/features/medication/LiveEmarPage';
import { PrnMedicationPage } from '@/features/medication/PrnMedicationPage';
import { MedicationStorePage } from '@/features/medication/MedicationStorePage';
import { MoneyAppPage } from '@/features/money/MoneyAppPage';
import { MoneyAccountsPage } from '@/features/money/MoneyAccountsPage';
import { IncidentsPage } from '@/features/governance/IncidentsPage';
import { ComplaintsPage } from '@/features/governance/ComplaintsPage';
import { TemperatureLogsPage } from '@/features/governance/TemperatureLogsPage';
import { AuditHistoryPage } from '@/features/governance/AuditHistoryPage';
import { MyDetailsPage } from '@/features/workforce/MyDetailsPage';
import { StaffDirectoryPage } from '@/features/workforce/StaffDirectoryPage';
import { RotasPage } from '@/features/workforce/RotasPage';
import { StaffEventsPage } from '@/features/workforce/StaffEventsPage';
import { LeaveRequestsPage } from '@/features/workforce/LeaveRequestsPage';
import { CashRequestsPage } from '@/features/workforce/CashRequestsPage';
import { TimesheetsPage } from '@/features/workforce/TimesheetsPage';
import { DailyBriefPage } from '@/features/intelligence/DailyBriefPage';
import { MessagesPage } from '@/features/messages/MessagesPage';
import { NotificationsPage } from '@/features/messages/NotificationsPage';
import { BuildingsAdmin } from '@/features/admin/BuildingsAdmin';

function Guard({ children }: { children: React.ReactNode }) {
  const { ready, profile, selectedBuilding } = useAuth();
  const location = useLocation();
  if (!ready) return <p className="p-6 text-slate-600">Loading CareHub Pro…</p>;
  if (!profile) return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  if (!selectedBuilding) return <Navigate to="/choose-building" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<p className="p-6 text-slate-600">Loading…</p>}>
        <Routes>
          <Route path="/signin" element={<SignIn />} />
          <Route path="/choose-building" element={<ChooseBuilding />} />
          <Route
            element={
              <Guard>
                <AppShell />
              </Guard>
            }
          >
            <Route path="/home" element={<HomeDashboard />} />
            <Route path="/service-users" element={<ServiceUsersDirectory />} />
            <Route path="/service-users/events" element={<ServiceUserEvents />} />
            <Route path="/service-users/:id" element={<ServiceUserProfile />} />
            <Route path="/daily-notes" element={<DailyNotesList />} />
            <Route path="/daily-notes/:sid/:date" element={<DailyNoteDay />} />
            <Route path="/shifts" element={<ShiftsPage />} />
            <Route path="/handover" element={<HandoverPage />} />
            <Route path="/medication/tasks" element={<MedicationTasksPage />} />
            <Route path="/medication/emar" element={<LiveEmarPage />} />
            <Route path="/medication/prn" element={<PrnMedicationPage />} />
            <Route path="/medication/store" element={<MedicationStorePage />} />
            <Route path="/money/app" element={<MoneyAppPage />} />
            <Route path="/money/accounts" element={<MoneyAccountsPage />} />
            <Route path="/logs/incidents" element={<IncidentsPage />} />
            <Route path="/logs/complaints" element={<ComplaintsPage />} />
            <Route path="/logs/temperatures" element={<TemperatureLogsPage />} />
            <Route path="/logs/audit" element={<AuditHistoryPage />} />
            <Route path="/me" element={<MyDetailsPage />} />
            <Route path="/staff/directory" element={<StaffDirectoryPage />} />
            <Route path="/rotas" element={<RotasPage />} />
            <Route path="/staff/events" element={<StaffEventsPage />} />
            <Route path="/staff/leave" element={<LeaveRequestsPage />} />
            <Route path="/staff/cash" element={<CashRequestsPage />} />
            <Route path="/staff/timesheets" element={<TimesheetsPage />} />
            <Route path="/intelligence" element={<DailyBriefPage />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/admin/buildings" element={<BuildingsAdmin />} />
          </Route>
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
