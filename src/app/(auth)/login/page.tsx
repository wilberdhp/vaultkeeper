import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  return (
    <section className="vk-panel rounded-2xl p-8">
      <h1 className="text-2xl font-semibold">VaultKeeper</h1>
      <p className="vk-muted mt-1 text-sm">
        Acceso del propietario. La bóveda se desbloquea después, con la contraseña maestra.
      </p>
      <div className="mt-6">
        <LoginForm />
      </div>
      <p className="vk-muted mt-6 text-xs">
        Primer arranque sin propietario configurado:{" "}
        <a className="text-[var(--vk-primary-hover)] underline" href="/setup">
          inicializar bóveda
        </a>
      </p>
    </section>
  );
}
