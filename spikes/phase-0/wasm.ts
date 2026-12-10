// Spike: plan B of ADR 0001. Run the same model with onnxruntime-web (WebAssembly) directly,
// using transformers.js only for the tokenizer, and print the label of each token.
import { AutoConfig, AutoTokenizer, env } from "@huggingface/transformers";
import * as ort from "onnxruntime-web";

const MODEL = "Xenova/bert-base-multilingual-cased-ner-hrl";
env.allowRemoteModels = false;
env.localModelPath = "/spike/models/";
ort.env.wasm.numThreads = 1;

const SENTENCES = [
  "Don Ficticio Pruebas Ejemplar vive en la calle Inventada 12 de Villaficción.",
  "La empresa Ejemplos Sintéticos SL paga la nómina de Doña Muestra Falsa García.",
];

const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
const config = (await AutoConfig.from_pretrained(MODEL)) as unknown as {
  id2label: Record<string, string>;
};
const bytes = await Bun.file(`/spike/models/${MODEL}/onnx/model_quantized.onnx`).bytes();
const session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });

const result = [];
for (const text of SENTENCES) {
  const ids: number[] = tokenizer.encode(text);
  const shape = [1, ids.length];
  const feeds: Record<string, ort.Tensor> = {
    input_ids: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), shape),
    attention_mask: new ort.Tensor("int64", BigInt64Array.from(ids.map(() => 1n)), shape),
  };
  if (session.inputNames.includes("token_type_ids")) {
    feeds.token_type_ids = new ort.Tensor("int64", new BigInt64Array(ids.length), shape);
  }
  const output = await session.run(feeds);
  const logits = output.logits as ort.Tensor;
  const labels = logits.dims[2] ?? 0;
  const data = logits.data as Float32Array;
  const tokens = [];
  for (let i = 0; i < ids.length; i++) {
    const row = Array.from(data.subarray(i * labels, (i + 1) * labels));
    const best = row.indexOf(Math.max(...row));
    const entity = config.id2label[String(best)] ?? "?";
    if (entity !== "O") tokens.push({ index: i, word: tokenizer.decode([ids[i] ?? 0]), entity });
  }
  result.push({ text, tokens });
}

console.log(JSON.stringify({ backend: "onnxruntime-web (wasm)", bun: Bun.version, result }));
