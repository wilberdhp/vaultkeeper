// Gate TOTP (F6-01): vectores RFC 6238 (HMAC-SHA-1), Base32 RFC 4648,
// ventana ±1 y comparación en tiempo constante. Los códigos de prueba son
// datos ficticios públicos del RFC.
import { describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  buildOtpauthUri,
  hotp,
  parseOtpauthUri,
  totpAt,
  verifyTotp,
} from "@/modules/crypto/totp";

/** Secreto ASCII "12345678901234567890" (RFC 4226/6238). */
const RFC_SECRET_BASE32 = base32Encode(new TextEncoder().encode("12345678901234567890"));

describe("base32 (RFC 4648)", () => {
  it("codifica y decodifica idempotentemente", () => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    expect(base32Decode(base32Encode(bytes))).toEqual(bytes);
  });

  it("decodifica ignorando espacios y guiones (formato legible)", () => {
    const bytes = new Uint8Array([0xde, 0xad, 0xbe, 0xef]);
    const encoded = base32Encode(bytes);
    expect(base32Decode(`${encoded.slice(0, 4)}-${encoded.slice(4)}`)).toEqual(bytes);
  });
});

describe("HOTP/TOTP (RFC 6238, SHA-1)", () => {
  // Vectores RFC 4226 (HOTP, T=counter) para el secreto ASCII del RFC.
  const HOTP_VECTORS: [number, string][] = [
    [0, "755224"],
    [1, "287082"],
    [2, "359152"],
    [3, "969429"],
    [9, "520489"],
  ];

  it("reproduce los vectores del RFC", async () => {
    const secret = base32Decode(RFC_SECRET_BASE32);
    for (const [counter, expected] of HOTP_VECTORS) {
      expect(await hotp(secret, counter)).toBe(expected);
    }
  });

  it("TOTP en T=59 s equivale al HOTP del contador 1 (vector RFC 6238)", async () => {
    expect(await totpAt(RFC_SECRET_BASE32, 59_000)).toBe("287082");
  });

  it("el código cambia con el paso de 30 s", async () => {
    const a = await totpAt(RFC_SECRET_BASE32, 59_000);
    const b = await totpAt(RFC_SECRET_BASE32, 89_000);
    expect(a).not.toBe(b);
  });
});

describe("verifyTotp (ventana ±1)", () => {
  it("acepta el código del instante actual y del paso adyacente", async () => {
    const now = 59_000;
    expect(await verifyTotp(RFC_SECRET_BASE32, await totpAt(RFC_SECRET_BASE32, now), now)).toBe(true);
    // drift de +1 paso (29 s por delante)
    expect(await verifyTotp(RFC_SECRET_BASE32, await totpAt(RFC_SECRET_BASE32, now + 29_000), now)).toBe(true);
    // drift de −1 paso
    expect(await verifyTotp(RFC_SECRET_BASE32, await totpAt(RFC_SECRET_BASE32, now - 29_000), now)).toBe(true);
  });

  it("rechaza código fuera de ventana, malformado y con espacios válidos", async () => {
    const now = 59_000;
    expect(await verifyTotp(RFC_SECRET_BASE32, await totpAt(RFC_SECRET_BASE32, now + 91_000), now)).toBe(false);
    expect(await verifyTotp(RFC_SECRET_BASE32, "12ab56", now)).toBe(false);
    expect(await verifyTotp(RFC_SECRET_BASE32, "287 082", now)).toBe(true); // normaliza espacios
  });
});

describe("otpauth URI", () => {
  it("construye y parsea la URI con issuer y account", () => {
    const uri = buildOtpauthUri(RFC_SECRET_BASE32, "ada@vaultkeeper.app", "VaultKeeper");
    expect(uri).toContain("otpauth://totp/VaultKeeper%3Aada%40vaultkeeper.app?");
    const parsed = parseOtpauthUri(uri);
    expect(parsed).not.toBeNull();
    expect(parsed!.secret).toBe(RFC_SECRET_BASE32);
    expect(parsed!.issuer).toBe("VaultKeeper");
  });

  it("rechaza URIs que no son otpauth/totp o carecen de secret", () => {
    expect(parseOtpauthUri("https://example.com?secret=ABC")).toBeNull();
    expect(parseOtpauthUri("otpauth://hotp/xyz?secret=ABC")).toBeNull();
    expect(parseOtpauthUri("otpauth://totp/x")).toBeNull();
  });
});
