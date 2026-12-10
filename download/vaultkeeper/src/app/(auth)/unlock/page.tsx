import { UnlockForm } from "@/components/auth/unlock-form";

export default function UnlockPage() {
  return (
    <section className="vk-panel rounded-2xl p-8">
      <h1 className="text-2xl font-semibold">Desbloquear bóveda</h1>
      <p className="vk-muted mt-1 text-sm">
        La contraseña maestra nunca sale de este dispositivo: se usa localmente para desenvolver la
        clave de datos (CRYPTOGRAPHY.md §7).
      </p>
      <div className="mt-6">
        <UnlockForm />
      </div>
    </section>
  );
}
