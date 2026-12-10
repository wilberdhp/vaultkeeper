// better-auth (ADR-04) — sesión en base de datos, rate limiting y hashing
// Argon2id personalizado (F1-04: opción verificada contra better-auth 1.7.30,
// `emailAndPassword.password.hash/verify`).
// La contraseña de cuenta se hashea en el SERVIDOR con Argon2id
// (m=46 MiB, t=1, p=1) — la misma referencia OWASP que la maestra (SEC-01/02).
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@/lib/prisma";
import { hashAccountPassword, verifyAccountPassword } from "@/modules/crypto/kdf";
import { appendAudit } from "@/lib/audit/service";

export const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 h por defecto (SEC-07)

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    password: {
      hash: (password: string) => hashAccountPassword(password),
      verify: (data: { hash: string; password: string }) =>
        verifyAccountPassword(data.password, data.hash),
    },
  },
  session: {
    expiresIn: SESSION_TTL_SECONDS,
    updateAge: 60 * 60, // refresco horario de la ventana
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 20,
    specialRules: {
      "/sign-in/email": { window: 300, max: 5 }, // 5 intentos / 5 min (SEC-06)
      "/sign-up/email": { window: 3600, max: 3 },
    },
  },
  databaseHooks: {
    session: {
      create: {
        after: async (session) => {
          // LOGIN_SUCCESS — SEC-08: se registra el hecho, jamás credenciales.
          await appendAudit({
            userId: session.userId,
            action: "LOGIN_SUCCESS",
            targetType: "session",
            targetId: session.id,
            result: "SUCCESS",
          });
        },
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
