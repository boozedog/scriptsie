import { type Config } from "./config.ts";
import { StepLimitError, type OpenAIError } from "./errors.ts";
import { complete, prepareProvider } from "./openai.ts";
import {
  type ChatMessage,
  assistantMessage,
  systemMessage,
  toolMessage,
  userMessage,
} from "./messages.ts";
import { type Task, err, ok } from "./result.ts";
import { TOOL_SPECS, dispatchTool } from "./tools.ts";

const SYSTEM_PROMPT =
  "You are scriptsie, a coding assistant with list and read tools. " +
  "The workspace root is the current working directory. " +
  "Use tools when needed, then answer concisely.";

export type LoopError = OpenAIError | StepLimitError;

export async function runLoop(
  config: Config,
  prompt: string,
): Task<string, LoopError> {
  prepareProvider();

  const messages: ChatMessage[] = [
    systemMessage(SYSTEM_PROMPT),
    userMessage(prompt),
  ];

  for (let step = 0; step < config.max_steps; step++) {
    const completionResult = await complete(config, messages, TOOL_SPECS);
    switch (completionResult._tag) {
      case "Err":
        return completionResult;
      case "Ok": {
        const completion = completionResult.value;
        messages.push(
          assistantMessage(completion.content, completion.tool_calls),
        );

        if (completion.tool_calls.length === 0) {
          if (completion.content === null || completion.content === "") {
            return err(new StepLimitError("assistant returned empty content"));
          }
          return ok(completion.content);
        }

        for (const toolCall of completion.tool_calls) {
          const name = toolCall.function.name;
          const args = toolCall.function.arguments;
          console.error(`tool ${name} path=${extractPath(args)}`);
          const result = dispatchTool(name, args);
          console.error(`tool ${name} result=${summarizeResult(result)}`);
          messages.push(toolMessage(toolCall.id, result));
        }
      }
    }
  }

  return err(new StepLimitError(`step limit reached (${config.max_steps})`));
}

function extractPath(argsRaw: string): string {
  try {
    const parsed = JSON.parse(argsRaw) as { path?: string };
    if (typeof parsed.path === "string") {
      return parsed.path;
    }
  } catch {
    return ".";
  }
  return ".";
}

function summarizeResult(result: string): string {
  const lines = result.split("\n");
  if (lines.length <= 3) {
    return `${lines.length} line(s)`;
  }
  return `${lines.length} lines`;
}
