import "server-only";
import { AI_MODELS } from "@/lib/options";
import { db } from "../db";
import { PermanentError } from "../errors";
import { getCredentials } from "../integrations/credentials";
import { AnthropicProvider } from "./anthropic";
import type { AIProvider } from "./provider";

export async function getAI(workspaceId: string): Promise<AIProvider> {
  const [cred, ws] = await Promise.all([getCredentials(workspaceId, "ANTHROPIC"), db.workspace.findUniqueOrThrow({ where: { id: workspaceId } })]);
  if (!cred) throw new PermanentError("Conecta tu clave de Anthropic en Integraciones para usar la IA.");
  return new AnthropicProvider(cred.apiKey, AI_MODELS[ws.aiModel] ? ws.aiModel : "claude-opus-5-6");
}
