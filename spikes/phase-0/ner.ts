// Spike: run a token-classification model under Bun, offline, and print a stable result.
// Usage: bun ner.ts <cpu|wasm>
import { env, pipeline } from "@huggingface/transformers";

const device = process.argv[2] === "wasm" ? "wasm" : "cpu";

env.allowRemoteModels = false;
env.localModelPath = "/spike/models/";
const wasm = env.backends.onnx?.wasm;
if (wasm) wasm.numThreads = 1;

// Synthetic text only (ADR 0008): invented names and places.
const SENTENCES = [
  "Don Ficticio Pruebas Ejemplar vive en la calle Inventada 12 de Villaficción.",
  "La empresa Ejemplos Sintéticos SL paga la nómina de Doña Muestra Falsa García.",
];

const ner = await pipeline("token-classification", "Xenova/bert-base-multilingual-cased-ner-hrl", {
  device,
  dtype: "q8",
  session_options: { intraOpNumThreads: 1, interOpNumThreads: 1 },
});

const result = [];
for (const text of SENTENCES) {
  const tokens = await ner(text, { ignore_labels: ["O"] });
  result.push({
    text,
    tokens: (tokens as Array<{ word: string; entity: string; score: number; index: number }>).map(
      (t) => ({ index: t.index, word: t.word, entity: t.entity, score: t.score }),
    ),
  });
}

console.log(JSON.stringify({ device, bun: Bun.version, result }));
