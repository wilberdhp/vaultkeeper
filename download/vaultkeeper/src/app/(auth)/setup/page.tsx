import { SetupWizard } from "@/components/auth/setup-wizard";

export default function SetupPage() {
  return (
    <section className="vk-panel rounded-2xl p-8">
      <h1 className="text-2xl font-semibold">Inicialización de la bóveda</h1>
      <p className="vk-muted mt-1 text-sm">
        Solo disponible con la base de datos vacía. Creará al propietario, la bóveda y la clave de
        recuperación (se muestra una sola vez).
      </p>
      <div className="mt-6">
        <SetupWizard />
      </div>
    </section>
  );
}
