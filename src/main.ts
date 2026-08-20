import * as readline from "node:readline";
import { type Config, fakeConfig, loadConfig, useFakeProvider } from "./config.ts";
import { ConfigError } from "./errors.ts";
import { runLoop } from "./loop.ts";
import { type Result, err, ok } from "./result.ts";

class UsageError extends Error {
  readonly _tag = "UsageError" as const;
}

class JsonParseError extends Error {
  readonly _tag = "JsonParseError" as const;
}

type AppError = UsageError | JsonParseError | ConfigError;

type JsonMessage = { message: string };

function usageText(): string {
  return "usage: scriptsie                    # interactive: echo stdin lines\n       scriptsie [prompt...]\n       scriptsie --json '{\"message\":\"hi\"}'\n       scriptsie --interactive";
}

function parseJsonMessage(raw: string): Result<JsonMessage, JsonParseError> {
  try {
    const parsed = JSON.parse(raw) as JsonMessage;
    if (typeof parsed.message !== "string") {
      return err(new JsonParseError("expected JSON object with string message field"));
    }
    return ok(parsed);
  } catch {
    return err(new JsonParseError("invalid JSON"));
  }
}

function runInteractive(): void {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false,
  });

  const prompt = (): void => {
    rl.question("", (line: string) => {
      console.log(line);
      prompt();
    });
  };

  rl.on("close", () => {
    process.exit(0);
  });

  prompt();
}

function joinPrompt(argv: string[]): Result<string, UsageError> {
  const argc = argv.length;
  if (argc < 3) {
    return err(new UsageError(usageText()));
  }

  const parts: string[] = [];
  for (let i = 2; i < argc; i++) {
    parts.push(argv[i]);
  }
  return ok(parts.join(" "));
}

function runJsonPath(argv: string[]): Result<string, AppError> {
  const argc = argv.length;
  if (argc < 4) {
    return err(new UsageError("usage: scriptsie --json '<json>'"));
  }
  const jsonRaw = argv[3];
  const parsed = parseJsonMessage(jsonRaw);
  switch (parsed._tag) {
    case "Ok":
      return ok(parsed.value.message);
    case "Err":
      return err(parsed.error);
  }
}

function resolveConfig(): Result<Config, ConfigError> {
  if (useFakeProvider()) {
    return ok(fakeConfig());
  }
  return loadConfig();
}

async function runAgentPrompt(prompt: string): Promise<void> {
  const configResult = resolveConfig();
  switch (configResult._tag) {
    case "Err":
      console.error(configResult.error.message);
      process.exit(1);
      return;
    case "Ok": {
      const loopResult = await runLoop(configResult.value, prompt);
      switch (loopResult._tag) {
        case "Ok":
          console.log(loopResult.value);
          return;
        case "Err":
          console.error(loopResult.error.message);
          process.exit(1);
      }
    }
  }
}

async function runPromptPath(argv: string[]): Promise<void> {
  const promptResult = joinPrompt(argv);
  switch (promptResult._tag) {
    case "Err":
      console.error(promptResult.error.message);
      process.exit(1);
      return;
    case "Ok":
      await runAgentPrompt(promptResult.value);
  }
}

async function mainAsync(): Promise<void> {
  const argc = process.argv.length;
  if (argc < 3) {
    runInteractive();
    return;
  }

  const flag = process.argv[2];
  if (flag === "--interactive" || flag === "-i") {
    runInteractive();
    return;
  }

  if (flag === "--json") {
    const outcome = runJsonPath(process.argv);
    switch (outcome._tag) {
      case "Ok":
        console.log(outcome.value);
        return;
      case "Err":
        console.error(outcome.error.message);
        process.exit(1);
    }
    return;
  }

  await runPromptPath(process.argv);
}

void mainAsync();
