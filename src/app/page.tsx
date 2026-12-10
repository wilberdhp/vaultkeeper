import { redirect } from "next/navigation";

// Punto de entrada: hacia la zona protegida; el middleware redirige a /login
// si no hay cookie de sesión.
export default function Home(): never {
  redirect("/dashboard");
}
