// F2-07 — Diff de payloads y títulos.
import { describe, expect, it } from "vitest";
import { diffPayloads, diffTitles } from "@/modules/vault/diff";

describe("diff de versiones (F2-07)", () => {
  it("detecta campos añadidos, modificados y elimina los iguales", () => {
    const a = { username: "ana", password: "vieja", notes: "" };
    const b = { username: "ana", password: "nueva" };
    const changes = diffPayloads(a, b);
    expect(changes).toContainEqual({ field: "password", from: "vieja", to: "nueva" });
    // notas idénticas ("") NO son un cambio; username tampoco
    expect(changes.find((c) => c.field === "notes")).toBeUndefined();
    expect(changes.find((c) => c.field === "username")).toBeUndefined();
  });

  it("convierte números y null a cadena de forma estable", () => {
    const changes = diffPayloads({ port: 22 }, { port: 2222 });
    expect(changes).toEqual([{ field: "port", from: "22", to: "2222" }]);
    expect(diffPayloads({ x: null }, { x: "valor" })).toEqual([{ field: "x", from: "", to: "valor" }]);
  });

  it("sin diferencias → lista vacía", () => {
    expect(diffPayloads({ a: "1", b: "2" }, { a: "1", b: "2" })).toEqual([]);
  });

  it("diff de títulos solo cuando cambian", () => {
    expect(diffTitles("Banco", "Banco")).toBeNull();
    expect(diffTitles("Banco", "Banco Nuevo")).toEqual({ field: "title", from: "Banco", to: "Banco Nuevo" });
  });
});
