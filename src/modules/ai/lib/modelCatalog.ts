import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { usePreferencesStore } from "@/modules/settings/preferences";
import { setProviderModels } from "@/modules/settings/store";
import type { ProviderId } from "../config";

/**
 * Providers whose `/models` endpoint can be listed live. `baseURL` has
 * `/models` appended by the backend command; `style` picks the auth header and
 * response shape.
 */
export type ProviderModelSource = {
  baseURL: string;
  style: "openai" | "anthropic";
};

export const PROVIDER_MODEL_SOURCES: Partial<
  Record<ProviderId, ProviderModelSource>
> = {
  openai: { baseURL: "https://api.openai.com/v1", style: "openai" },
  groq: { baseURL: "https://api.groq.com/openai/v1", style: "openai" },
  cerebras: { baseURL: "https://api.cerebras.ai/v1", style: "openai" },
  deepseek: { baseURL: "https://api.deepseek.com", style: "openai" },
  mistral: { baseURL: "https://api.mistral.ai/v1", style: "openai" },
  xai: { baseURL: "https://api.x.ai/v1", style: "openai" },
  openrouter: { baseURL: "https://openrouter.ai/api/v1", style: "openai" },
  anthropic: { baseURL: "https://api.anthropic.com/v1", style: "anthropic" },
};

/** Strip the `models/` prefix Google/echo servers prepend to ids/names. */
function normalizeModelId(raw: string): string {
  return raw.trim().replace(/^models\//, "");
}

/**
 * Pulls model ids out of the shapes the known providers return:
 * OpenAI/Mistral/xAI/Cerebras/Groq/OpenRouter/DeepSeek `{ data: [{ id }] }`,
 * Anthropic `{ data: [{ id, display_name }] }`, Ollama `{ models: [{ name }] }`,
 * and bare string arrays. Pure and order-stable (sorted).
 */
export function parseModelIds(body: unknown): string[] {
  const out = new Set<string>();
  const push = (value: unknown) => {
    if (typeof value === "string") {
      const id = normalizeModelId(value);
      if (id) out.add(id);
    }
  };
  const collect = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const entry of list) {
      if (typeof entry === "string") {
        push(entry);
      } else if (entry && typeof entry === "object") {
        const record = entry as Record<string, unknown>;
        push(record.id);
        push(record.name);
      }
    }
  };
  if (Array.isArray(body)) {
    collect(body);
  } else if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    collect(record.data);
    collect(record.models);
  }
  return [...out].sort((a, b) => a.localeCompare(b));
}

/** List model ids for a known provider. Requires an API key. */
export async function fetchProviderModelIds(
  provider: ProviderId,
  apiKey: string,
): Promise<string[]> {
  const source = PROVIDER_MODEL_SOURCES[provider];
  if (!source || !apiKey.trim()) return [];
  const headers =
    source.style === "anthropic"
      ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01" }
      : null;
  const raw = await invoke<string>("lm_list_models", {
    baseUrl: source.baseURL,
    apiKey: source.style === "anthropic" ? null : apiKey,
    headers,
  });
  return parseModelIds(JSON.parse(raw));
}

/** List model ids for an arbitrary OpenAI-compatible endpoint. */
export async function fetchEndpointModelIds(
  baseURL: string,
  apiKey: string | null,
): Promise<string[]> {
  const url = baseURL.trim();
  if (!url) return [];
  const raw = await invoke<string>("lm_list_models", {
    baseUrl: url,
    apiKey: apiKey?.trim() || null,
    headers: null,
  });
  return parseModelIds(JSON.parse(raw));
}

/** In-flight de-dupe so two components in one window never double-fetch. */
const inFlight = new Map<string, Promise<string[]>>();

export function loadProviderModels(
  provider: ProviderId,
  apiKey: string | null,
): Promise<string[]> {
  if (!PROVIDER_MODEL_SOURCES[provider] || !apiKey) {
    return Promise.resolve([]);
  }
  const key = `${provider}:${apiKey}`;
  const pending = inFlight.get(key);
  if (pending) return pending;
  const run = fetchProviderModelIds(provider, apiKey).finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, run);
  return run;
}

export type ProviderKeyRef = { id: ProviderId; apiKey: string | null };

/**
 * Loads and caches live model lists for the given providers into preferences.
 * Returns the cached lists (immediately) plus a loading flag; the network runs
 * in the background and updates preferences when it lands.
 */
export function useProviderModels(
  providers: readonly ProviderKeyRef[],
  enabled: boolean,
): { listed: Record<string, string[]>; loading: boolean } {
  const listed = usePreferencesStore((s) => s.providerModels);
  const [loading, setLoading] = useState(false);

  const signature = providers
    .filter((p) => PROVIDER_MODEL_SOURCES[p.id] && p.apiKey)
    .map((p) => `${p.id}\u0000${p.apiKey}`)
    .sort()
    .join("\u0001");

  useEffect(() => {
    if (!enabled || !signature) return;
    const targets: ProviderKeyRef[] = signature.split("\u0001").map((part) => {
      const [id, apiKey] = part.split("\u0000");
      return { id: id as ProviderId, apiKey };
    });
    let alive = true;
    setLoading(true);
    void Promise.allSettled(
      targets.map(
        async (t) => [t.id, await loadProviderModels(t.id, t.apiKey)] as const,
      ),
    ).then(async (results) => {
      const next: Record<string, string[]> = {};
      for (const r of results) {
        if (r.status === "fulfilled" && r.value[1].length > 0) {
          next[r.value[0]] = r.value[1];
        }
      }
      if (Object.keys(next).length > 0) {
        const current = usePreferencesStore.getState().providerModels;
        await setProviderModels({ ...current, ...next });
      }
      if (alive) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [enabled, signature]);

  return { listed, loading };
}
