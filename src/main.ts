import { type Result, err, ok } from "./result.ts";

class UsageError extends Error {
  readonly _tag = "UsageError" as const;
}

class JsonParseError extends Error {
  readonly _tag = "JsonParseError" as const;
}

type AppError = UsageError | JsonParseError;

type JsonMessage = { message: string };

function usageText(): string {
  return "usage: scriptsie [message...]\n       scriptsie --json '{\"message\":\"hi\"}'";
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

function runFromArgv(argv: string[]): Result<string, AppError> {
  const argc = argv.length;
  if (argc < 3) {
    return err(new UsageError(usageText()));
  }

  const flag = argv[2];
  if (flag === "--json") {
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

  const parts: string[] = [];
  for (let i = 2; i < argc; i++) {
    parts.push(argv[i]);
  }
  return ok(parts.join(" "));
}

function main(): void {
  const outcome = runFromArgv(process.argv);
  switch (outcome._tag) {
    case "Ok":
      console.log(outcome.value);
      return;
    case "Err":
      console.error(outcome.error.message);
      process.exit(1);
  }
}

main();
