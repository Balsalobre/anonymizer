import { describe, expect, test } from "bun:test";
import type { EntityType } from "../../../shared/entity-type.ts";
import type { Entity } from "../entity.ts";
import { resolveOverlaps } from "../overlap.ts";
import {
  chunkText,
  decodeEntities,
  type LabeledToken,
  readableCase,
  screenModelEntities,
  windows,
} from "./ner.ts";

const t = (token: string, label: string, score = 0.99): LabeledToken => ({ token, label, score });

describe("NER decoding", () => {
  test("NER-01 joins B and I tokens and word pieces into one entity", () => {
    const text = "Hola Don Ficticio Pérez";
    const tokens = [
      t("Hola", "O"),
      t("Don", "B-PER"),
      t("Fic", "I-PER"),
      t("##ticio", "I-PER"),
      t("Pérez", "I-PER"),
    ];
    const [entity] = decodeEntities(text, tokens, 1);
    expect(entity?.text).toBe("Don Ficticio Pérez");
    expect(entity).toMatchObject({ type: "PERSON", source: "ner", validated: false });
  });

  test("NER-02 splits two entities and ignores places and weak labels", () => {
    const text = "Ana trabaja en Acme en Madrid";
    const tokens = [
      t("Ana", "B-PER"),
      t("trabaja", "O"),
      t("en", "O"),
      t("Acme", "B-ORG"),
      t("en", "O"),
      t("Madrid", "B-LOC"),
    ];
    expect(decodeEntities(text, tokens, 1).map((e) => [e.type, e.text])).toEqual([
      ["PERSON", "Ana"],
      ["ORGANIZATION", "Acme"],
    ]);
    expect(decodeEntities("Ana", [t("Ana", "B-PER", 0.2)], 1)).toEqual([]);
  });

  test("NER-03 chunks keep every character", () => {
    const text = "línea uno\n".repeat(300);
    const chunks = chunkText(text, 100);
    expect(chunks.map((c) => c.text).join("")).toBe(text);
    expect(chunks.every((c) => c.text.length <= 100)).toBe(true);
  });

  test("NER-04 a rule beats a model even when the model span is longer, and the rest is a remnant", () => {
    const text = "Ana Ruiz 12345678Z López";
    const span = (start: number, end: number) => ({ page: 1, start, end });
    const ner: Entity = {
      type: "PERSON",
      span: span(0, 24),
      text,
      normalized: text,
      source: "ner",
      validated: false,
    };
    const rule: Entity = {
      type: "NIF",
      span: span(9, 18),
      text: "12345678Z",
      normalized: "12345678Z",
      source: "rule",
      validated: true,
    };
    const resolved = resolveOverlaps([ner, rule]);
    expect(resolved.map(({ type, text, span, source }) => ({ type, text, span, source }))).toEqual([
      { type: "PERSON", text: "Ana Ruiz", span: span(0, 8), source: "ner" },
      { type: "NIF", text: "12345678Z", span: span(9, 18), source: "rule" },
      { type: "PERSON", text: "López", span: span(19, 24), source: "ner" },
    ]);
  });

  test("NER-06 a text longer than the model's window is read in overlapping windows", () => {
    expect(windows(600)).toEqual([
      { start: 0, end: 510, keepFrom: 0, keepTo: 478 },
      { start: 446, end: 600, keepFrom: 478, keepTo: 600 },
    ]);
    expect(windows(510)).toEqual([{ start: 0, end: 510, keepFrom: 0, keepTo: 510 }]);
    expect(windows(0)).toEqual([]);
    for (const count of [1, 509, 511, 1020, 2000]) {
      const kept = windows(count).flatMap(({ keepFrom, keepTo }) =>
        Array.from({ length: keepTo - keepFrom }, (_, i) => keepFrom + i),
      );
      expect(kept).toEqual(Array.from({ length: count }, (_, i) => i));
      expect(windows(count).every(({ start, end }) => end - start <= 510)).toBe(true);
    }
  });

  test("NER-07 words in capitals are shown as names, with the same length", () => {
    const text = "TRABAJADOR: GARCIA PEREZ, ANTONIO JOSE";
    expect(readableCase(text)).toBe("Trabajador: Garcia Perez, Antonio Jose");
    expect(readableCase("Ana y A. GÓMEZ, NIF 12345678Z")).toBe("Ana y A. Gómez, Nif 12345678Z");
    expect(readableCase("İSTANBUL")).toBe("İstanbul");
    expect(readableCase("CİHAN")).toBe("Cİhan");
  });

  test("NER-10 a heading is not a name", () => {
    const phrases = [
      "Centro de trabajo",
      "Aportación de la empresa",
      "Banco de España",
      "GARCIA PEREZ",
      "Gestoría Ficticia Asesores, S.L.",
    ];
    const text = phrases.join("\n");
    const entities = phrases.map((phrase): Entity => {
      const start = text.indexOf(phrase);
      return {
        type: "ORGANIZATION",
        span: { page: 1, start, end: start + phrase.length },
        text: phrase,
        normalized: phrase,
        source: "ner",
        validated: false,
      };
    });
    expect(screenModelEntities({ number: 1, text }, entities).map((entity) => entity.text)).toEqual(
      ["Banco de España", "GARCIA PEREZ", "Gestoría Ficticia Asesores, S.L."],
    );
  });

  test("NER-13 a legal form alone is not an organization", () => {
    const phrases = ["S.L.", "S.A", ".L.", "s.l.u.", "SCOOP", "Ficticia Energía, S.L."];
    const text = phrases.join("\n");
    let cursor = 0;
    const entities = phrases.map((phrase): Entity => {
      const start = text.indexOf(phrase, cursor);
      cursor = start + phrase.length;
      return {
        type: "ORGANIZATION",
        span: { page: 1, start, end: cursor },
        text: phrase,
        normalized: phrase,
        source: "ner",
        validated: false,
      };
    });
    expect(screenModelEntities({ number: 1, text }, entities).map((entity) => entity.text)).toEqual(
      ["Ficticia Energía, S.L."],
    );
  });

  const screen = (text: string, found: readonly [EntityType, string][]) => {
    let cursor = 0;
    const entities = found.map(([type, phrase]): Entity => {
      const start = text.indexOf(phrase, cursor);
      cursor = start + phrase.length;
      return {
        type,
        span: { page: 1, start, end: cursor },
        text: phrase,
        normalized: phrase,
        source: "ner",
        validated: false,
      };
    });
    return screenModelEntities({ number: 1, text }, entities).map((e) => `${e.type} ${e.text}`);
  };

  test("NER-14 a hospital unit is not an organization, the hospital after it is", () => {
    const text =
      "Acudió al Servicio de Urgencias del Hospital Ficticio Ejemplo. Ingresa en UCI.\n" +
      "Medicina Interna\nUnidad de Nefrología\nClínica Ficticia de Ejemplo\nBanco Ficticio, S.A.";
    expect(
      screen(text, [
        ["ORGANIZATION", "Servicio de Urgencias del Hospital Ficticio Ejemplo"],
        ["ORGANIZATION", "UCI"],
        ["ORGANIZATION", "Medicina Interna"],
        ["ORGANIZATION", "Unidad de Nefrología"],
        ["ORGANIZATION", "Clínica Ficticia de Ejemplo"],
        ["ORGANIZATION", "Banco Ficticio, S.A."],
      ]),
    ).toEqual([
      "ORGANIZATION Hospital Ficticio Ejemplo",
      "ORGANIZATION Clínica Ficticia de Ejemplo",
      "ORGANIZATION Banco Ficticio, S.A.",
    ]);
  });

  test("NER-15 an eponym or a test acronym is not a person", () => {
    const text =
      "Tinción de Ziehl Neelsen negativa, sonda de Foley y TAC. Grado IV de Ficticio. " +
      "Enfermedad de Crohn. La paciente Lucía Ficticia Ejemplo, hija de Ramos.";
    expect(
      screen(text, [
        ["PERSON", "Ziehl Neelsen"],
        ["PERSON", "Foley"],
        ["PERSON", "TAC"],
        ["PERSON", "Ficticio"],
        ["PERSON", "Crohn"],
        ["PERSON", "Lucía Ficticia Ejemplo"],
        ["PERSON", "Ramos"],
      ]),
    ).toEqual(["PERSON Lucía Ficticia Ejemplo", "PERSON Ramos"]);
  });

  test("NER-16 a title, a label or a letter alone is not a name", () => {
    const text = "Dra. H Correo Electrónico Email Dra. Ana Ficticia";
    expect(
      screen(text, [
        ["PERSON", "Dra."],
        ["PERSON", "H"],
        ["ORGANIZATION", "Correo Electrónico"],
        ["ORGANIZATION", "Email"],
        ["PERSON", "Dra. Ana Ficticia"],
      ]),
    ).toEqual(["PERSON Dra. Ana Ficticia"]);
  });

  test("NER-17 an organization grows over a hyphen and its legal form, a person not", () => {
    const text = "(Ficti-Ejemplar 7660), Ejemplo S.A., Ficticia, SA. Tinción de Ziehl-Ejemplo.";
    expect(
      screen(text, [
        ["ORGANIZATION", "Ficti"],
        ["ORGANIZATION", "Ejemplo"],
        ["ORGANIZATION", "Ficticia"],
        ["PERSON", "Ejemplo"],
      ]),
    ).toEqual([
      "ORGANIZATION Ficti-Ejemplar",
      "ORGANIZATION Ejemplo S.A.",
      "ORGANIZATION Ficticia, SA.",
      "PERSON Ejemplo",
    ]);
  });
});
