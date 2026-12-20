import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { detect, type Entity } from "../../src/detection/index.ts";
import { MEDDOCAN_LABELS, parseBrat, parseMarked } from "./corpus.ts";
import { renderReport } from "./report.ts";
import { belowFloor, score } from "./score.ts";
import { CORPUS_FOLDER, syntheticCorpus } from "./synthetic.ts";

const entity = (type: Entity["type"], start: number, end: number, text = ""): Entity => ({
  type,
  span: { page: 1, start, end },
  text,
  normalized: text,
  source: "rule",
  validated: true,
});

describe("EVAL corpus formats", () => {
  test("marked text: the marks come out and the offsets are those of what is left", () => {
    const doc = parseMarked("a", "Titular [[PERSON|Ana Ficticia]], NIF [[NIF|99990000X]].");
    expect(doc.text).toBe("Titular Ana Ficticia, NIF 99990000X.");
    expect(doc.gold.map((g) => doc.text.slice(g.start, g.end))).toEqual([
      "Ana Ficticia",
      "99990000X",
    ]);
  });

  test("marked text: an unknown type is an error, SKIP is not looked for", () => {
    expect(() => parseMarked("a", "[[COLOR|rojo]]")).toThrow("unknown type");
    expect(parseMarked("a", "[[SKIP|x]]").gold[0]?.type).toBeNull();
  });

  test("BRAT: labels are mapped, unknown ones are kept but not looked for", () => {
    const text = "Paciente Ana, calle Sol 4, el 3 de mayo";
    const ann =
      "T1\tNOMBRE_SUJETO_ASISTENCIA 9 12\tAna\nT2\tFECHAS 30 39\t3 de mayo\n#1\tAnnotatorNotes T1\tx";
    const doc = parseBrat("a", text, ann, MEDDOCAN_LABELS);
    expect(doc.gold.map((g) => g.type)).toEqual(["PERSON", null]);
  });

  test("EVAL-07 kinship words are kept but not looked for", () => {
    const doc = parseBrat(
      "a",
      "su madre",
      "T1\tFAMILIARES_SUJETO_ASISTENCIA 3 8\tmadre\n",
      MEDDOCAN_LABELS,
    );
    expect(doc.gold.map((g) => g.type)).toEqual([null]);
  });

  test("EVAL-09 BRAT spans of one type that overlap are one piece of gold", () => {
    const doc = parseBrat(
      "a",
      "Ficticio Ejemplar",
      "T1\tNOMBRE_SUJETO_ASISTENCIA 0 8\tFicticio\nT2\tNOMBRE_SUJETO_ASISTENCIA 0 17\tFicticio Ejemplar\n",
      MEDDOCAN_LABELS,
    );
    expect(doc.gold.map(({ start, end }) => [start, end])).toEqual([[0, 17]]);
  });

  test("EVAL-08 a rate under the floor is listed, one at the floor is not", () => {
    const doc = {
      name: "a",
      text: "Ficticio Ejemplar",
      gold: [{ start: 0, end: 8, type: "PERSON" as const, label: "NOMBRE" }],
    };
    const hit = {
      type: "PERSON" as const,
      span: { page: 1, start: 0, end: 8 },
      text: "Ficticio",
      normalized: "FICTICIO",
      source: "ner" as const,
      validated: false,
    };
    const floor = { recall: 1, hidden: 1, precision: 1 };
    expect(belowFloor(score([doc], new Map([["a", [hit]]])), floor)).toEqual([]);
    const lines = belowFloor(score([doc], new Map([["a", []]])), floor);
    expect(lines).toContain("PERSON recall 0.0 % < 100.0 %");
  });

  test("BRAT: offsets that do not match the written text are an error", () => {
    expect(() => parseBrat("a", "hola", "T1\tCALLE 0 2\tadios", MEDDOCAN_LABELS)).toThrow(
      "does not match",
    );
  });
});

describe("EVAL scoring", () => {
  const doc = parseMarked(
    "d",
    "[[PERSON|Ana Ficticia]] y [[NIF|99990000X]] y [[ADDRESS|Calle Sol 4]]",
  );
  const names = new Map([
    ["d", [entity("PERSON", 0, 3), entity("ORGANIZATION", 15, 24), entity("EMAIL", 12, 14)]],
  ]);
  const result = score([doc], names);
  const outcomes = result.results.map((r) => r.outcome);

  test("partial, wrong type and missed are told apart", () => {
    expect(outcomes).toEqual(["partial", "wrong-type", "missed"]);
  });

  test("spaces and punctuation between two covers are not a leak; a postcode is part of an address", () => {
    const text = "[[ADDRESS|Calle Sol 4, 28013 Villa]] y [[PERSON|Ana Ficticia]]";
    const marked = parseMarked("d", text);
    const at = (piece: string) => marked.text.indexOf(piece);
    const split = score(
      [marked],
      new Map([
        [
          "d",
          [
            entity("ADDRESS", at("Calle"), at(",")),
            entity("POSTCODE", at("28013"), at("28013") + 5),
            entity("ADDRESS", at("Villa"), at("Villa") + 5),
            entity("PERSON", at("Ana"), at("Ana") + 3),
            entity("PERSON", at("Ficticia"), at("Ficticia") + 8),
          ],
        ],
      ]),
    );
    expect(split.results.map((r) => r.outcome)).toEqual(["found", "found"]);
  });

  test("a prediction over nothing marked is unexpected", () => {
    expect(result.unexpected.map((u) => u.type)).toEqual(["EMAIL"]);
    const loose = score(
      [parseMarked("d", "hola")],
      new Map([["d", [entity("EMAIL", 0, 4, "hola")]]]),
    );
    expect(loose.unexpected).toHaveLength(1);
    expect(loose.total.precision).toBe(0);
  });

  test("the report shows no value unless asked", () => {
    const loose = score(
      [parseMarked("d", "hola")],
      new Map([["d", [entity("EMAIL", 0, 4, "hola")]]]),
    );
    expect(renderReport(loose, false)).not.toContain("hola");
    expect(renderReport(loose, true)).toContain("hola");
  });
});

describe("EVAL synthetic corpus", () => {
  test("test/corpus is what the generator writes", async () => {
    for (const { name, content } of syntheticCorpus()) {
      expect(await readFile(join(import.meta.dir, "..", "..", CORPUS_FOLDER, name), "utf8")).toBe(
        content,
      );
    }
  });

  test("the rules alone find every structured value, with no false alarm", () => {
    const documents = syntheticCorpus().map(({ name, content }) => parseMarked(name, content));
    const detected = new Map(
      documents.map(({ name, text }) => [name, detect({ pages: [{ number: 1, text }] })]),
    );
    const { byType, unexpected } = score(documents, detected);
    const structured = byType.filter(
      ({ type }) => !["PERSON", "ADDRESS", "ORGANIZATION"].includes(type),
    );
    expect(
      structured.every(({ missed, partial, wrongType }) => missed + partial + wrongType === 0),
    ).toBe(true);
    expect(unexpected).toEqual([]);
  });
});
