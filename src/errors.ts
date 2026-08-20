export class ConfigError extends Error {
  readonly _tag = "ConfigError" as const;
}

export class StepLimitError extends Error {
  readonly _tag = "StepLimitError" as const;
}

export class OpenAIError extends Error {
  readonly _tag = "OpenAIError" as const;
}

export class ToolDispatchError extends Error {
  readonly _tag = "ToolDispatchError" as const;
}
