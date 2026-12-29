import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { PermanentError, UserError } from "../errors";
import type { AIProvider, CallMeta, Source } from "./provider";
import { assertBudget, recordUsage } from "./usage";

type Params = Omit<Anthropic.Beta.Messages.MessageCreateParamsNonStreaming, "model" | "max_tokens" | "betas" | "fallbacks" | "stream">;

export class AnthropicProvider implements AIProvider {
  private client: Anthropic;
  constructor(apiKey: string, private model: string) {
    this.client = new Anthropic({ apiKey, maxRetries: 3 });
  }

  private async send(meta: CallMeta, params: Params) {
    await assertBudget(meta.workspaceId);
    let msg: Anthropic.Beta.Messages.BetaMessage;
    try {
      msg = await this.client.beta.messages
        .stream({
          ...params,
          model: this.model,
          max_tokens: 64_000,
          // Si un filtro de seguridad rechaza la petición por error, otro modelo la atiende en la misma llamada.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        })
        .finalMessage();
    } catch (e) {
      throw translate(e);
    }
    const u = msg.usage;
    await recordUsage(meta, msg.model, {
      input: u.input_tokens,
      output: u.output_tokens,
      cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0,
      webSearches: u.server_tool_use?.web_search_requests ?? 0,
    });
    if (msg.stop_reason === "refusal") throw new PermanentError("El modelo ha rechazado esta petición por sus políticas de uso. Revisa el tema o el encargo.");
    if (msg.stop_reason === "max_tokens") throw new UserError("La respuesta de la IA quedó cortada por longitud.");
    return msg;
  }

  async object<S extends z.ZodType>({ system, prompt, schema, effort = "medium", meta }: Parameters<AIProvider["object"]>[0] & { schema: S }): Promise<z.output<S>> {
    // Sin `parse`: el SDK lanzaría un error antes de poder registrar el consumo y repetir.
    const { type, schema: json_schema } = betaZodOutputFormat(schema);
    for (let attempt = 0; attempt < 2; attempt++) {
      const msg = await this.send(meta, {
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: prompt }],
        output_config: { effort, format: { type, schema: json_schema } },
      });
      if (msg.stop_reason !== "end_turn") continue; // schema_enforcement_failed: repetir puede resolverlo
      const text = msg.content.findLast((b) => b.type === "text")?.text ?? "";
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        continue;
      }
      const r = schema.safeParse(json);
      if (r.success) return r.data;
    }
    throw new UserError("La IA no devolvió un resultado con el formato esperado.");
  }

  async research({ system, prompt, country, maxSearches, meta }: Parameters<AIProvider["research"]>[0]) {
    const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: "user", content: prompt }];
    const sources = new Map<string, Source>();
    const notes: string[] = [];
    let container: string | undefined;
    for (let turn = 0; turn < 5; turn++) {
      const msg = await this.send(meta, {
        system,
        messages,
        ...(container ? { container } : {}),
        output_config: { effort: "medium" },
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: maxSearches, user_location: { type: "approximate", country } }],
      });
      container = msg.container?.id ?? container;
      for (const b of msg.content) {
        if (b.type === "text") {
          notes.push(b.text);
          for (const c of b.citations ?? []) {
            if (c.type === "web_search_result_location") add(sources, c.url, c.title);
          }
        } else if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
          for (const r of b.content) add(sources, r.url, r.title);
        }
      }
      if (msg.stop_reason !== "pause_turn") return { notes: notes.join("").trim(), sources: [...sources.values()] };
      messages.push({ role: "assistant", content: msg.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });
    }
    throw new UserError("La investigación web no terminó a tiempo.");
  }
}

function add(map: Map<string, Source>, url: string, title: string | null | undefined) {
  if (/^https?:\/\//.test(url) && !map.has(url)) map.set(url, { url, title: (title || new URL(url).hostname).slice(0, 300) });
}

function translate(e: unknown): Error {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new PermanentError("Anthropic no acepta la clave API. Revísala en Integraciones.");
  if (e instanceof Anthropic.RateLimitError) return new UserError("Límite de peticiones de Anthropic alcanzado. Se reintentará.");
  if (e instanceof Anthropic.BadRequestError) return new PermanentError(`Anthropic rechazó la petición: ${e.message}`);
  if (e instanceof Anthropic.APIConnectionError) return new UserError("No se pudo conectar con Anthropic. Se reintentará.");
  if (e instanceof Anthropic.APIError) return new UserError(`Error de Anthropic (${e.status ?? "sin código"}). Se reintentará.`);
  return e instanceof Error ? e : new Error(String(e));
}

/** Comprueba la clave sin gastar tokens. */
export async function verifyAnthropicKey(apiKey: string) {
  try {
    await new Anthropic({ apiKey, maxRetries: 1, timeout: 15_000 }).models.list({ limit: 1 });
  } catch (e) {
    throw translate(e);
  }
}
