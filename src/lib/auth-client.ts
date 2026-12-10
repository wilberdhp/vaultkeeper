"use client";

// Cliente de autenticación para el navegador (better-auth/react).
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

export const { signIn, signUp, signOut, useSession } = authClient;
