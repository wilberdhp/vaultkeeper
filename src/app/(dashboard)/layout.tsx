import { VaultGate } from "@/components/layout/vault-gate";

// Zona protegida: exige sesión (middleware) y bóveda desbloqueada (VaultGate),
// con autolock armado en el cliente (SEC-10).
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <VaultGate>{children}</VaultGate>;
}
