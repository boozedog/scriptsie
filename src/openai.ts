import { type Result, type Task, err, ok } from "./result.ts";
import { type Config, useFakeProvider } from "./config.ts";
import { OpenAIError } from "./errors.ts";
import {
  type ChatMessage,
  type CompletionResult,
  type ToolCall,
} from "./messages.ts";
import { type ToolSpec } from "./tools.ts";

const OPENAI_TIMEOUT_MS = 120_000;

type OpenAIToolCall = {
  id?: string;
  type?: string;
  function?: { name?: string; arguments?: string };
};

type OpenAIMessage = {
  content?: string | null;
  tool_calls?: OpenAIToolCall[];
};

type OpenAIResponse = {
  choices?: Array<{ message?: OpenAIMessage }>;
  error?: { message?: string };
};

function parseCompletion(body: OpenAIResponse): CompletionResult {
  const choices = body.choices;
  if (choices === undefined || choices.length === 0) {
    throw new OpenAIError("OpenAI response missing choices[0].message");
  }
  const firstChoice = choices[0];
  const message = firstChoice.message;
  if (message === undefined) {
    throw new OpenAIError("OpenAI response missing choices[0].message");
  }

  let content: string | null = null;
  if (message.content !== undefined && message.content !== null) {
    if (typeof message.content !== "string") {
      throw new OpenAIError("assistant content must be a string or null");
    }
    content = message.content;
  }

  const tool_calls: ToolCall[] = [];
  const rawToolCalls = message.tool_calls;
  if (rawToolCalls !== undefined) {
    for (const item of rawToolCalls) {
      const toolCall = parseToolCall(item);
      if (toolCall === null) {
        throw new OpenAIError("invalid tool_call in OpenAI response");
      }
      tool_calls.push(toolCall);
    }
  }

  return { content, tool_calls };
}

function parseToolCall(value: OpenAIToolCall): ToolCall | null {
  if (value.id === undefined || value.type === undefined || value.function === undefined) {
    return null;
  }
  if (
    typeof value.id !== "string" ||
    value.type !== "function" ||
    typeof value.function.name !== "string" ||
    typeof value.function.arguments !== "string"
  ) {
    return null;
  }
  return {
    id: value.id,
    type: "function",
    function: {
      name: value.function.name,
      arguments: value.function.arguments,
    },
  };
}

let fakeStep = 0;

function resetFakeProvider(): void {
  fakeStep = 0;
}

function fakeComplete(messages: ChatMessage[]): CompletionResult {
  void messages;
  if (fakeStep === 0) {
    fakeStep = 1;
    return {
      content: null,
      tool_calls: [
        {
          id: "call_fake_list",
          type: "function",
          function: {
            name: "list",
            arguments: JSON.stringify({ path: "." }),
          },
        },
      ],
    };
  }

  fakeStep = 0;
  return {
    content: "Listed workspace entries.",
    tool_calls: [],
  };
}

function readResponseBody(
  status: number,
  chunks: string,
): Result<OpenAIResponse, OpenAIError> {
  let json: OpenAIResponse;
  try {
    json = JSON.parse(chunks) as OpenAIResponse;
  } catch {
    return err(new OpenAIError("invalid JSON from OpenAI"));
  }

  if (status < 200 || status >= 300) {
    const message =
      typeof json.error?.message === "string"
        ? json.error.message
        : `OpenAI HTTP ${status}`;
    return err(new OpenAIError(message));
  }

  return ok(json);
}

async function liveComplete(
  config: Config,
  messages: ChatMessage[],
  toolSpecs: ToolSpec[],
): Task<CompletionResult, OpenAIError> {
  const payload = JSON.stringify({
    model: config.model,
    messages,
    tools: toolSpecs,
    stream: false,
  });

  try {
    const response = await fetch(`${config.openai_base_url}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.openai_api_key}`,
        "Content-Type": "application/json",
      },
      body: payload,
      signal: AbortSignal.timeout(OPENAI_TIMEOUT_MS),
    });
    const text = await response.text();
    const bodyResult = readResponseBody(response.status, text);
    switch (bodyResult._tag) {
      case "Err":
        return bodyResult;
      case "Ok": {
        try {
          return ok(parseCompletion(bodyResult.value));
        } catch (error) {
          if (error instanceof OpenAIError) {
            return err(error);
          }
          return err(new OpenAIError("failed to parse OpenAI response"));
        }
      }
    }
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return err(
        new OpenAIError(`OpenAI request timed out after ${OPENAI_TIMEOUT_MS}ms`),
      );
    }
    return err(new OpenAIError("network error calling OpenAI"));
  }
}

export async function complete(
  config: Config,
  messages: ChatMessage[],
  toolSpecs: ToolSpec[],
): Task<CompletionResult, OpenAIError> {
  if (useFakeProvider()) {
    return ok(fakeComplete(messages));
  }
  return await liveComplete(config, messages, toolSpecs);
}

export function prepareProvider(): void {
  if (useFakeProvider()) {
    resetFakeProvider();
  }
}
