// Throwaway measurement for spec CLS (spike 0004): fingerprints and zero-shot scores on the
// synthetic fixtures. Runs in the `offline` service, from the root of the repository:
//   bun spikes/phase-6/classify.ts [model_int8 | model | model_fp16] [model id]
import { AutoConfig, AutoTokenizer, env } from "@huggingface/transformers";
import * as ort from "onnxruntime-node";
import { tesseractRecognizer } from "../../src/extraction/infrastructure/ocr/tesseract-recognizer.ts";
import { pdfExtractor } from "../../src/extraction/infrastructure/pdf/pdfium-extractor.ts";

/** The model: the first choice of ADR 0019 by default, or plan B (`MoritzLaurer/bge-m3-zeroshot-v2.0`). */
const MODEL = process.argv[3] ?? "Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7";
const MODELS = `${process.cwd()}/out/models`;
/** The ONNX file to measure: `model_int8` (first ADR 0019) or `model` (fp32). */
const VARIANT = process.argv[2] ?? "model_int8";

type Class = "tax_return" | "payslip" | "contract" | "deed" | "bank_statement" | "utility_bill";
const CLASSES: readonly Class[] = [
  "tax_return",
  "payslip",
  "contract",
  "deed",
  "bank_statement",
  "utility_bill",
];

// ---- inputs: first page of each fixture, the same without its title, and some `other` texts

const FIXTURES: Record<string, Class> = {
  "tax-return.pdf": "tax_return",
  "payslip.pdf": "payslip",
  "contract.pdf": "contract",
  "deed.pdf": "deed",
  "bank-statement.pdf": "bank_statement",
  "utility-bill.pdf": "utility_bill",
  "tax-return-scanned.pdf": "tax_return",
  "payslip-scanned.pdf": "payslip",
};

const OTHERS: Record<string, string> = {
  "letter (neighbours)": `Comunidad de Propietarios Calle Ficticia 12
Estimado vecino:
Le convocamos a la junta ordinaria que se celebrará el próximo jueves 15 de enero a las 19:00
en el portal. Orden del día: aprobación de cuentas, derrama para la reparación del ascensor y
ruegos y preguntas. Rogamos puntual asistencia.
El presidente de la comunidad`,
  recipe: `Tortilla de patatas
Ingredientes: 6 huevos, 4 patatas medianas, una cebolla, aceite de oliva y sal.
Pelar y cortar las patatas en láminas finas. Freír a fuego lento con la cebolla durante
veinte minutos. Batir los huevos, mezclar con las patatas escurridas y cuajar por ambos lados.`,
  "medical report": `INFORME DE ALTA
Servicio de Traumatología
Paciente ingresado por fractura de radio distal izquierdo tras caída casual.
Se realiza reducción cerrada e inmovilización con férula. Evolución favorable.
Tratamiento: paracetamol 1 g cada 8 horas. Revisión en consultas externas en tres semanas.`,
  "school certificate": `CERTIFICADO DE NOTAS
El secretario del Instituto de Educación Secundaria certifica que el alumno ha cursado
primero de Bachillerato con las siguientes calificaciones: Matemáticas 8, Lengua 7,
Inglés 9, Historia 6. Y para que conste, firma el presente certificado.`,
  "rental receipt": `RECIBO DE ALQUILER
He recibido de la inquilina la cantidad de 850,00 euros en concepto de renta del mes de
noviembre de 2026 de la vivienda situada en Madrid.
Firmado: el arrendador`,
  "insurance policy": `PÓLIZA DE SEGURO DE HOGAR
Condiciones particulares. Tomador del seguro y asegurado: el titular de la vivienda.
Coberturas: incendio, daños por agua, robo y responsabilidad civil hasta 300.000 euros.
Prima anual: 214,30 euros. Duración: un año prorrogable.`,
};

/** Drops the first lines after the synthetic mark: the title and what names the class most. */
function withoutTitle(text: string, lines: number): string {
  const all = text.split("\n");
  return [all[0] ?? "", ...all.slice(1 + lines)].join("\n");
}

// ---- fingerprints: candidate phrases, normalized

const FINGERPRINTS: Record<Class, readonly string[]> = {
  tax_return: [
    "declaracion de la renta",
    "impuesto sobre la renta de las personas fisicas",
    "modelo 100",
    "rendimientos del trabajo",
    "resultado a devolver",
    "resultado a ingresar",
    "cuota diferencial",
  ],
  payslip: [
    "recibo de salario",
    "recibo individual justificativo del pago de salarios",
    "liquido a percibir",
    "total devengado",
    "salario base",
    "contingencias comunes",
    "periodo de liquidacion",
  ],
  contract: [
    "contrato de trabajo",
    "contrato de arrendamiento",
    "reunidos",
    "clausulas",
    "periodo de prueba",
    "en prueba de conformidad",
  ],
  deed: ["escritura de", "ante mi", "notario", "comparecen", "otorgan", "doy fe"],
  bank_statement: [
    "extracto de cuenta",
    "extracto bancario",
    "saldo anterior",
    "saldo final",
    "fecha valor",
  ],
  utility_bill: [
    "factura de electricidad",
    "factura de gas",
    "factura de agua",
    "cups",
    "potencia contratada",
    "termino de energia",
    "termino de potencia",
    "periodo de facturacion",
  ],
};

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ");

function fingerprintHits(text: string): Record<Class, string[]> {
  const normalized = ` ${normalize(text).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  return Object.fromEntries(
    CLASSES.map((c) => [c, FINGERPRINTS[c].filter((phrase) => normalized.includes(` ${phrase} `))]),
  ) as Record<Class, string[]>;
}

/** At least 2 distinct phrases of one class, and more than any other class. */
function byRule(hits: Record<Class, string[]>): Class | undefined {
  const ranked = CLASSES.map((c) => [c, hits[c].length] as const).sort((a, b) => b[1] - a[1]);
  const [first, second] = ranked;
  if (first === undefined || first[1] < 2) return undefined;
  if (second !== undefined && second[1] === first[1]) return undefined;
  return first[0];
}

// ---- zero-shot

const TEMPLATES = ["Este documento es {}.", "El tipo de documento es {}."];

const DESCRIPTIONS: Record<string, Record<Class, string>> = {
  short: {
    tax_return: "una declaración de la renta",
    payslip: "una nómina",
    contract: "un contrato",
    deed: "una escritura notarial",
    bank_statement: "un extracto bancario",
    utility_bill: "una factura de luz, agua o gas",
  },
  precise: {
    tax_return: "una declaración de la renta",
    payslip: "una nómina",
    contract: "un contrato",
    deed: "una escritura ante notario",
    bank_statement: "un extracto bancario",
    utility_bill: "una factura de electricidad, gas o agua",
  },
  long: {
    tax_return: "una declaración del impuesto sobre la renta (IRPF) a Hacienda",
    payslip: "una nómina o recibo de salario de un trabajador",
    contract: "un contrato firmado entre dos partes",
    deed: "una escritura firmada ante notario",
    bank_statement: "un extracto con los movimientos de una cuenta bancaria",
    utility_bill: "una factura de un suministro de luz, agua o gas",
  },
};

env.allowRemoteModels = false;
env.localModelPath = `${MODELS}/`;
const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
const { label2id } = (await AutoConfig.from_pretrained(MODEL)) as unknown as {
  label2id: Record<string, number>;
};
// Three labels (entailment, neutral, contradiction) or two (entailment, not_entailment).
const ENTAILMENT = label2id["entailment"] ?? 0;
const AGAINST = label2id["contradiction"] ?? label2id["not_entailment"] ?? 1;
const session = await ort.InferenceSession.create(`${MODELS}/${MODEL}/onnx/${VARIANT}.onnx`, {
  intraOpNumThreads: 1,
  interOpNumThreads: 1,
  executionProviders: ["cpu"],
});

/** Logits [entailment, neutral, contradiction] of one premise and one hypothesis. */
async function nli(premise: string, hypothesis: string): Promise<number[]> {
  const encoded = tokenizer(premise, {
    text_pair: hypothesis,
    truncation: true,
    max_length: 512,
  }) as Record<string, { data: BigInt64Array; dims: number[] }>;
  const feeds: Record<string, ort.Tensor> = {};
  for (const name of session.inputNames) {
    const tensor = encoded[name];
    if (tensor) feeds[name] = new ort.Tensor("int64", tensor.data, tensor.dims);
  }
  const logits = (await session.run(feeds))["logits"] as ort.Tensor;
  return Array.from(logits.data as Float32Array);
}

const softmax = (values: readonly number[]) => {
  const max = Math.max(...values);
  const exps = values.map((v) => Math.exp(v - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
};

async function zeroShot(text: string, template: string, descriptions: Record<Class, string>) {
  const entailments: number[] = [];
  // Each class on its own: entailment against contradiction, as multi-label pipelines do.
  const independent: number[] = [];
  for (const c of CLASSES) {
    const logits = await nli(text, template.replace("{}", descriptions[c]));
    const entail = logits[ENTAILMENT] ?? 0;
    const contradiction = logits[AGAINST] ?? 0;
    entailments.push(entail);
    independent.push(softmax([entail, contradiction])[0] ?? 0);
  }
  const scores = softmax(entailments);
  const best = scores.indexOf(Math.max(...scores));
  const alone = independent.indexOf(Math.max(...independent));
  return {
    best: CLASSES[best] as Class,
    score: scores[best] ?? 0,
    scores,
    alone: CLASSES[alone] as Class,
    aloneScore: independent[alone] ?? 0,
  };
}

// ---- run

const ocr = pdfExtractor(tesseractRecognizer());
const inputs: { name: string; expected: Class | "other"; text: string }[] = [];
for (const [file, expected] of Object.entries(FIXTURES)) {
  const bytes = await Bun.file(`test/fixtures/pdf/${file}`).bytes();
  const extraction = await ocr.extract({ name: file, bytes });
  if (!extraction.ok) throw new Error(`${file}: ${extraction.error}`);
  const first = extraction.value.document.pages[0]?.text ?? "";
  inputs.push({ name: file, expected, text: first });
  if (!file.includes("scanned")) {
    inputs.push({ name: `${file} (no title)`, expected, text: withoutTitle(first, 1) });
  }
}
for (const [name, text] of Object.entries(OTHERS)) inputs.push({ name, expected: "other", text });

console.log(`# ${MODEL} · ${VARIANT}\n`);
console.log("## Fingerprints (rule: >= 2 distinct phrases of one class, more than any other)\n");
for (const { name, expected, text } of inputs) {
  const hits = fingerprintHits(text);
  const summary = CLASSES.filter((c) => hits[c].length > 0)
    .map((c) => `${c}:${hits[c].length}`)
    .join(" ");
  console.log(
    `${name.padEnd(34)} expected ${expected.padEnd(15)} rule ${String(byRule(hits) ?? "-").padEnd(15)} ${summary}`,
  );
}

for (const [set, descriptions] of Object.entries(DESCRIPTIONS)) {
  for (const template of TEMPLATES) {
    console.log(`\n## Zero-shot · descriptions ${set} · «${template}»\n`);
    for (const { name, expected, text } of inputs) {
      const tokens = tokenizer.encode(text).length;
      const started = performance.now();
      const { best, score, alone, aloneScore } = await zeroShot(text, template, descriptions);
      const ms = Math.round(performance.now() - started);
      const mark = (got: Class) =>
        got === expected ? "ok " : expected === "other" ? "-- " : "ERR";
      console.log(
        `${name.padEnd(30)} ${expected.padEnd(14)} | ${mark(best)} ${best.padEnd(14)} ${score.toFixed(3)} | ${mark(alone)} ${alone.padEnd(14)} ${aloneScore.toFixed(3)} | ${tokens} tok ${ms} ms`,
      );
    }
  }
}

// Same input twice: the same scores?
const again = inputs[0];
if (again) {
  const a = await zeroShot(
    again.text,
    TEMPLATES[0] ?? "",
    DESCRIPTIONS["short"] as Record<Class, string>,
  );
  const b = await zeroShot(
    again.text,
    TEMPLATES[0] ?? "",
    DESCRIPTIONS["short"] as Record<Class, string>,
  );
  console.log(`\nrepeatable: ${JSON.stringify(a.scores) === JSON.stringify(b.scores)}`);
}
