import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const SEMANTIC_MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
export const SEMANTIC_REVISION = '2c4055b12046f11709e9df2c122e59ffbdc2f900';
type Extractor = (
  texts: string[],
  options: { pooling: 'mean'; normalize: true },
) => Promise<{ tolist(): number[][] }>;

export function cosineSimilarity(a: number[], b: number[]): number {
  if (
    !a.length ||
    a.length !== b.length ||
    [...a, ...b].some((value) => !Number.isFinite(value))
  )
    throw new Error('Invalid embedding');
  const normA = Math.hypot(...a),
    normB = Math.hypot(...b);
  if (!normA || !normB) throw new Error('Empty embedding');
  return Math.max(
    -1,
    Math.min(
      1,
      a.reduce((sum, value, i) => sum + value * b[i], 0) / normA / normB,
    ),
  );
}

@Injectable()
export class SemanticEmbeddingService {
  private extractor?: Promise<Extractor>;
  private readonly vectors = new Map<string, number[]>();
  private queue: Promise<unknown> = Promise.resolve();
  private queued = 0;
  constructor(private readonly config: ConfigService) {}

  async warmLocalModel() {
    if (this.config.get('SEMANTIC_ALLOW_DOWNLOAD') === 'true') return false;
    await this.load();
    return true;
  }

  private load(): Promise<Extractor> {
    if (!this.extractor)
      this.extractor = (async () => {
        const { AutoTokenizer, env } = await import('@huggingface/transformers');
        env.cacheDir = path.resolve(
          this.config.get<string>('SEMANTIC_MODEL_CACHE_DIR') ||
            '../.dev-runtime/semantic-models',
        );
        env.useFSCache = true;
        const offline = this.config.get<string>('SEMANTIC_ALLOW_DOWNLOAD') !== 'true';
        const tokenizer = await AutoTokenizer.from_pretrained(SEMANTIC_MODEL, {
          revision: SEMANTIC_REVISION,
          local_files_only: offline,
        });
        // Native Q8 kernels differ between CPU instruction sets. Use the
        // same pinned single-threaded WASM runtime on every host.
        const ort = await import('onnxruntime-web/wasm');
        ort.env.wasm.numThreads = 1;
        const file = 'onnx/model_quantized.onnx';
        const model = path.join(env.cacheDir!, SEMANTIC_MODEL, SEMANTIC_REVISION, file);
        const bytes = await readFile(model).catch(async (error) => {
          if (offline || error.code !== 'ENOENT') throw error;
          const response = await fetch(
            `https://huggingface.co/${SEMANTIC_MODEL}/resolve/${SEMANTIC_REVISION}/${file}`,
          );
          if (!response.ok) throw new Error('Semantic model unavailable');
          return new Uint8Array(await response.arrayBuffer());
        });
        const session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
        const encode: Extractor = async ([text]) => {
          const tokens = tokenizer(text, { truncation: true, padding: true });
          const feeds = Object.fromEntries(session.inputNames.map((name) => {
            const { data, dims } = tokens[name];
            return [name, new ort.Tensor('int64', data as BigInt64Array, dims)];
          }));
          const { last_hidden_state: hidden } = await session.run(feeds);
          // Single unpadded sequence. Cosine similarity normalizes the mean.
          const [, count, width] = hidden.dims;
          const values = hidden.data as Float32Array;
          const mean = new Array<number>(width).fill(0);
          for (let i = 0; i < count; i++)
            for (let j = 0; j < width; j++) mean[j] += values[i * width + j] / count;
          return { tolist: () => [mean] };
        };
        return encode;
      })().catch((error) => {
        this.extractor = undefined;
        throw error;
      });
    return this.extractor;
  }

  async rank<T extends { title: string }>(title: string, candidates: T[]) {
    if (this.queued >= 8)
      throw new ServiceUnavailableException(
        'Bộ đối chiếu ngữ nghĩa đang bận. Vui lòng thử lại.',
      );
    this.queued += 1;
    const run = this.queue
      .catch(() => undefined)
      .then(async () => {
        const encode = await this.load();
        const texts = [
          ...new Set(
            [title, ...candidates.map((candidate) => candidate.title)].map(
              (text) => text.trim().normalize('NFC'),
            ),
          ),
        ];
        const missing = texts.filter((text) => !this.vectors.has(text));
        // Dynamic Q8 scales depend on the entire input tensor. Encode each
        // cache key independently so cache hits cannot change another vector.
        for (const text of missing) {
          const vectors = (
            await encode([text], { pooling: 'mean', normalize: true })
          ).tolist();
          if (vectors.length !== 1) throw new Error('Incomplete embedding batch');
          cosineSimilarity(vectors[0], vectors[0]);
          this.vectors.set(text, vectors[0]);
        }
        const query = this.vectors.get(title.trim().normalize('NFC'))!;
        const ranked = candidates.map((candidate) => ({
          ...candidate,
          similarity:
            Math.round(
              Math.max(
                0,
                cosineSimilarity(
                  query,
                  this.vectors.get(candidate.title.trim().normalize('NFC'))!,
                ),
              ) * 10000,
            ) / 100,
        }));
        while (this.vectors.size > 2000)
          this.vectors.delete(this.vectors.keys().next().value);
        return {
          method: 'MULTILINGUAL_SENTENCE_EMBEDDING',
          model: SEMANTIC_MODEL,
          revision: SEMANTIC_REVISION,
          items: ranked.sort((a, b) => b.similarity - a.similarity),
        };
      });
    this.queue = run;
    try {
      return await run;
    } catch {
      throw new ServiceUnavailableException(
        'Chưa sẵn sàng đối sánh ngữ nghĩa. Kiểm tra mô hình local rồi thử lại.',
      );
    } finally {
      this.queued -= 1;
    }
  }

  /** Product identity keeps its strict warning threshold; other domains use all scores. */
  async compare<T extends { title: string }>(title: string, candidates: T[]) {
    const result = await this.rank(title, candidates);
    return {
      ...result,
      items: result.items.filter((item) => item.similarity > 80).slice(0, 5),
    };
  }
}
