/**
 * The model in the browser (T22): multilingual-e5-small through Transformers.js.
 *
 * - The model comes from Hugging Face the first time (about 120 MB) and the browser keeps it
 *   (Cache Storage). The text never goes there: only the model files are downloaded.
 * - The phrases of the rules become vectors once per rules version.
 * - The WebAssembly runtime comes with the extension (ort/), because an extension may run only
 *   its own code.
 */
import { env, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";
import type { Rule } from "@besafe/shared";
import type { JudgeAnswer, JudgeMessage } from "../ai/localModel";
import { judge, type Anchor } from "../ai/semanticMatcher";

export const MODEL_ID = "Xenova/multilingual-e5-small";

env.allowLocalModels = false;
const wasm = env.backends.onnx.wasm!;
wasm.wasmPaths = chrome.runtime.getURL("ort/");
// No cross-origin isolation in an extension page, so no threads.
wasm.numThreads = 1;

let model: Promise<FeatureExtractionPipeline> | null = null;
let anchors: { version: number; items: Promise<Anchor[]> } | null = null;

function loadModel(): Promise<FeatureExtractionPipeline> {
  model ??= pipeline("feature-extraction", MODEL_ID, { dtype: "q8", device: "wasm" }).catch((error: unknown) => {
    model = null; // Try again with the next text.
    throw error;
  }) as Promise<FeatureExtractionPipeline>;
  return model;
}

/** e5 expects "query: " before every text. */
async function embed(text: string): Promise<Float32Array> {
  const output = await (await loadModel())(`query: ${text}`, { pooling: "mean", normalize: true });
  return output.data as Float32Array;
}

async function buildAnchors(rules: readonly Rule[]): Promise<Anchor[]> {
  const items: Anchor[] = [];
  for (const rule of rules) {
    for (const phrase of [...(rule.patternsByLanguage.he ?? []), ...(rule.patternsByLanguage.en ?? [])]) {
      // "*" stands for any letter in a pattern. For the meaning it is noise.
      items.push({ ...rule, vector: await embed(phrase.replace(/\*/g, "")) });
    }
  }
  return items;
}

async function answer({ text, rules, rulesVersion }: JudgeMessage): Promise<JudgeAnswer> {
  try {
    if (anchors?.version !== rulesVersion) anchors = { version: rulesVersion, items: buildAnchors(rules) };
    const items = await anchors.items.catch((error: unknown) => {
      anchors = null;
      throw error;
    });
    return { ok: true, verdict: judge(await embed(text), items) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

chrome.runtime.onMessage.addListener((message: Partial<JudgeMessage>, _sender, sendResponse) => {
  // Messages to the service worker reach this page too: leave them alone.
  if (message?.target !== "offscreen" || message.type !== "LOCAL_JUDGE") return false;
  answer(message as JudgeMessage).then(sendResponse);
  return true;
});
