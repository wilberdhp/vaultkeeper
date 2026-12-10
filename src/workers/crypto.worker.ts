// Web Worker de criptografía — ARCHITECTURE.md ADR-10.
// Argon2id (46 MiB) y el descifrado por lotes se ejecutan fuera del hilo
// principal para no bloquear la interfaz durante el desbloqueo.
// TODO el material clave que cruza por postMessage permanece en memoria del
// navegador: jamás en almacenamiento persistente ni en la red (SEC-08/prohíb. 3).
// Las funciones provienen de src/modules/crypto (puras, probadas en Node).

import { deriveKek, type KdfParams } from "@/modules/crypto/kdf";
import { decryptFromEnvelope, unwrapDataKey, type WrappedKey } from "@/modules/crypto/keys";
import { parseEnvelope } from "@/modules/crypto/envelope";

export type WorkerRequest =
  | { type: "deriveKek"; id: number; password: string; params: KdfParams }
  | {
      type: "unwrap";
      id: number;
      wrappingPassword: string;
      vaultId: string;
      wrappedJson: string;
      keyId: string;
      keyType: "PASSWORD" | "RECOVERY";
    }
  | {
      type: "decryptBatch";
      id: number;
      dataKey: CryptoKey; // transferible vía structured clone
      envelopes: { json: string; aad: string }[];
    };

export type WorkerResponse =
  | { type: "deriveKek"; id: number; ok: true; kekRaw: Uint8Array }
  | { type: "unwrap"; id: number; ok: true; vdkRaw: Uint8Array }
  | { type: "decryptBatch"; id: number; ok: true; results: (string | null)[] }
  | { type: "error"; id: number; message: string };

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  try {
    switch (req.type) {
      case "deriveKek": {
        const kekRaw = await deriveKek(req.password, req.params);
        const response: WorkerResponse = { type: "deriveKek", id: req.id, ok: true, kekRaw };
        self.postMessage(response);
        break;
      }
      case "unwrap": {
        const wrapped: WrappedKey = {
          keyId: req.keyId,
          keyType: req.keyType,
          envelope: parseEnvelope(req.wrappedJson),
        };
        const vdkRaw = await unwrapDataKey(wrapped, req.wrappingPassword, req.vaultId);
        const response: WorkerResponse = { type: "unwrap", id: req.id, ok: true, vdkRaw };
        self.postMessage(response);
        break;
      }
      case "decryptBatch": {
        const results = await Promise.all(
          req.envelopes.map(async ({ json, aad }) => {
            try {
              return await decryptFromEnvelope(req.dataKey, parseEnvelope(json), aad);
            } catch {
              return null; // registro dañado o AAD incorrecto: se aísla, no aborta el lote
            }
          }),
        );
        const response: WorkerResponse = { type: "decryptBatch", id: req.id, ok: true, results };
        self.postMessage(response);
        break;
      }
    }
  } catch (error) {
    const response: WorkerResponse = {
      type: "error",
      id: req.id,
      message: error instanceof Error ? error.message : "error desconocido en el worker",
    };
    self.postMessage(response);
  }
};
