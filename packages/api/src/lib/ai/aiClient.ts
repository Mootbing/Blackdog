import Anthropic from "@anthropic-ai/sdk";
import type { MessageParam, Tool, ContentBlock } from "@anthropic-ai/sdk/resources/messages";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY ?? "",
});

const MODEL = process.env.AI_MODEL ?? "claude-sonnet-4-20250514";

export interface SendMessageOptions {
  messages: MessageParam[];
  tools?: Tool[];
  system?: string;
  maxTokens?: number;
}

export interface AIResponse {
  content: ContentBlock[];
  stopReason: string | null;
  usage: { inputTokens: number; outputTokens: number };
}

/**
 * Send a message to Claude and return the full response.
 * Supports tool use for the AI assistant.
 */
export async function sendMessage(
  options: SendMessageOptions,
): Promise<AIResponse> {
  const { messages, tools, system, maxTokens = 4096 } = options;

  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    system: system ?? undefined,
    messages,
    tools: tools ?? undefined,
  });

  return {
    content: response.content,
    stopReason: response.stop_reason,
    usage: {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    },
  };
}

export { anthropic };
