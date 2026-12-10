import { ChangeMasterPasswordForm } from "@/components/vault/change-master-form";
import { RegenerateRecoveryKeyForm } from "@/components/vault/regenerate-recovery-form";

// Fase 1: estado de la bóveda + flujos de seguridad de claves (F1-08).
// Los módulos funcionales (Dashboard completo, Mi Bóveda, etc.) llegan en la
// Fase 2 según el backlog — nada de datos ficticios.
export default function DashboardPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold">Bóveda desbloqueada</h1>
        <p className="vk-muted mt-1 text-sm">
          Fase 1 completada: autenticación, desbloqueo criptográfico y auditoría operativos. Los
          módulos del encargo (Mi Bóveda, Generador, Analizador, Secrets Manager, Centro de
          Seguridad, Actividad, Configuración) se entregan por fases según docs/DEVELOPMENT.md.
        </p>
      </header>

      <section className="vk-panel rounded-2xl p-6">
        <h2 className="text-lg font-semibold">Seguridad de las claves</h2>
        <p className="vk-muted mb-4 mt-1 text-sm">
          Ambas operaciones re-envuelven la misma clave de datos (VDK): tus registros no se
          re-cifran y la clave activa en memoria sigue siendo válida.
        </p>
        <div className="grid gap-8 md:grid-cols-2">
          <ChangeMasterPasswordForm />
          <RegenerateRecoveryKeyForm />
        </div>
      </section>

      <section className="vk-panel rounded-2xl p-6">
        <h2 className="text-lg font-semibold">Estado del proyecto</h2>
        <ul className="mt-3 flex flex-col gap-2 text-sm">
          <li>✔ Autenticación con Argon2id en servidor (better-auth, sesiones en DB)</li>
          <li>✔ Desbloqueo Zero-Knowledge: la maestra nunca sale del navegador</li>
          <li>✔ Clave de recuperación con re-envoltura y aviso de pérdida irrecuperable</li>
          <li>✔ Auditoría append-only con cadena de hashes verificable</li>
          <li>✔ CSP con nonce, cookies endurecidas y rate limiting</li>
          <li className="vk-muted">— CRUD de credenciales, generador y analizadores: Fase 2–3</li>
        </ul>
      </section>
    </div>
  );
}
