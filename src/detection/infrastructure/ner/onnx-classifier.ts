import { AutoConfig, AutoTokenizer, env } from "@huggingface/transformers";
import * as ort from "onnxruntime-node";
import type { LabeledToken, TokenClassifier } from "../../index.ts";

export const NER_MODEL = "Xenova/bert-base-multilingual-cased-ner-hrl";
export const NER_REVISION = "263e82c06569c8c2ac46238a7ae5107598934234";
const MODELS_FOLDER = process.env["ANONYMIZER_MODELS"] ?? "/models";

/** Token classification with ONNX Runtime on the CPU, one thread, no network (ADR 0005, 0012). */
export function onnxClassifier(): TokenClassifier {
  env.allowRemoteModels = false;
  env.localModelPath = `${MODELS_FOLDER}/`;
  // Loaded on first use, so a run with no text never pays for the model.
  let loaded:
    | Promise<{
        tokenizer: Awaited<ReturnType<typeof AutoTokenizer.from_pretrained>>;
        labels: Record<string, string>;
        session: ort.InferenceSession;
      }>
    | undefined;
  const load = () =>
    (loaded ??= (async () => {
      const tokenizer = await AutoTokenizer.from_pretrained(NER_MODEL);
      const config = (await AutoConfig.from_pretrained(NER_MODEL)) as unknown as {
        id2label: Record<string, string>;
      };
      const session = await ort.InferenceSession.create(
        `${MODELS_FOLDER}/${NER_MODEL}/onnx/model_quantized.onnx`,
        { intraOpNumThreads: 1, interOpNumThreads: 1, executionProviders: ["cpu"] },
      );
      return { tokenizer, labels: config.id2label, session };
    })());

  return {
    model: `${NER_MODEL}@${NER_REVISION.slice(0, 8)}`,
    classify: async (text) => {
      const { tokenizer, labels, session } = await load();
      const ids: number[] = tokenizer.encode(text).slice(0, 512);
      const shape = [1, ids.length];
      const feeds: Record<string, ort.Tensor> = {
        input_ids: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), shape),
        attention_mask: new ort.Tensor("int64", BigInt64Array.from(ids.map(() => 1n)), shape),
      };
      if (session.inputNames.includes("token_type_ids")) {
        feeds["token_type_ids"] = new ort.Tensor("int64", new BigInt64Array(ids.length), shape);
      }
      const logits = (await session.run(feeds))["logits"] as ort.Tensor;
      const width = logits.dims[2] ?? 0;
      const data = logits.data as Float32Array;
      const tokens: LabeledToken[] = [];
      for (let i = 0; i < ids.length; i++) {
        const row = Array.from(data.subarray(i * width, (i + 1) * width));
        const max = Math.max(...row);
        const best = row.indexOf(max);
        const sum = row.reduce((total, value) => total + Math.exp(value - max), 0);
        tokens.push({
          token: tokenizer.decode([ids[i] ?? 0]),
          label: labels[String(best)] ?? "O",
          score: 1 / sum,
        });
      }
      return tokens;
    },
  };
}
