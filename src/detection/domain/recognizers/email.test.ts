import { describe, expect, test } from "bun:test";
import { scan, valid } from "../../../../test/support/scan.ts";

describe("email", () => {
  test("DET-42 email", () => {
    expect(scan("Escribe a Nombre.Apellido+renta@correo.example.com.")).toEqual([
      valid("EMAIL", "Nombre.Apellido+renta@correo.example.com"),
    ]);
  });
});
