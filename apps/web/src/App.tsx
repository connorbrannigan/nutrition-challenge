import { StatusPage } from './StatusPage.tsx';
import { SuperAdminApp } from './super-admin/SuperAdminApp.tsx';

/** Two areas, chosen by address; no router is needed yet (research.md R12). */
export function App({ path = window.location.pathname }: { path?: string }) {
  return path.startsWith('/super-admin') ? <SuperAdminApp /> : <StatusPage />;
}
