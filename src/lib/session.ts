// Utilidades de sesión para Route Handlers / Server Actions (A5: la UI nunca
// es la barrera de seguridad).
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export interface AuthenticatedContext {
  userId: string;
  sessionId: string;
}

/** Devuelve el contexto autenticado o null. Verificación real contra la DB. */
export async function getAuthenticatedContext(): Promise<AuthenticatedContext | null> {
  const headerList = await headers();
  const session = await auth.api.getSession({ headers: headerList });
  if (!session) return null;
  return { userId: session.user.id, sessionId: session.session.id };
}
