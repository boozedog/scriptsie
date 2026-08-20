import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Result, err, ok } from "./result.ts";
import { ConfigError } from "./errors.ts";

export type Config = {
  openai_api_key: string;
  openai_base_url: string;
  model: string;
  max_steps: number;
};

const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-4o-mini";
const DEFAULT_MAX_STEPS = 8;

function stripTrailingSlash(url: string): string {
  if (url.endsWith("/")) {
    return url.slice(0, -1);
  }
  return url;
}

function isArrayValue(value: ConfigJson): boolean {
  const bound = value;
  return Array.isArray(bound);
}

type ConfigJson = {
  openai_api_key?: string;
  openai_base_url?: string;
  model?: string;
  max_steps?: number;
};

function configPath(): Result<string, ConfigError> {
  const home = process.env.HOME;
  if (home === undefined || home === "") {
    return err(new ConfigError("HOME is not set; cannot load ~/.scriptsie/config.json"));
  }
  return ok(join(home, ".scriptsie", "config.json"));
}

function parseConfigJson(raw: string): Result<Config, ConfigError> {
  let parsed: ConfigJson;
  try {
    parsed = JSON.parse(raw) as ConfigJson;
  } catch {
    return err(new ConfigError("invalid JSON in ~/.scriptsie/config.json"));
  }

  if (typeof parsed !== "object" || parsed === null) {
    return err(new ConfigError("config must be a JSON object"));
  }
  const configObject = parsed;
  if (isArrayValue(configObject)) {
    return err(new ConfigError("config must be a JSON object"));
  }

  if (typeof parsed.openai_api_key !== "string" || parsed.openai_api_key === "") {
    return err(new ConfigError("openai_api_key must be a non-empty string"));
  }

  let openai_base_url = DEFAULT_OPENAI_BASE_URL;
  if (parsed.openai_base_url !== undefined) {
    if (typeof parsed.openai_base_url !== "string" || parsed.openai_base_url === "") {
      return err(new ConfigError("openai_base_url must be a non-empty string"));
    }
    if (
      !parsed.openai_base_url.startsWith("http://") &&
      !parsed.openai_base_url.startsWith("https://")
    ) {
      return err(new ConfigError("openai_base_url must start with http:// or https://"));
    }
    openai_base_url = stripTrailingSlash(parsed.openai_base_url);
  }

  let model = DEFAULT_MODEL;
  if (parsed.model !== undefined) {
    if (typeof parsed.model !== "string" || parsed.model === "") {
      return err(new ConfigError("model must be a non-empty string"));
    }
    model = parsed.model;
  }

  let max_steps = DEFAULT_MAX_STEPS;
  if (parsed.max_steps !== undefined) {
    if (
      typeof parsed.max_steps !== "number" ||
      !Number.isFinite(parsed.max_steps) ||
      !Number.isInteger(parsed.max_steps) ||
      parsed.max_steps < 1
    ) {
      return err(new ConfigError("max_steps must be a finite integer >= 1"));
    }
    max_steps = parsed.max_steps;
  }

  return ok({
    openai_api_key: parsed.openai_api_key,
    openai_base_url,
    model,
    max_steps,
  });
}

export function loadConfig(): Result<Config, ConfigError> {
  const pathResult = configPath();
  switch (pathResult._tag) {
    case "Err":
      return pathResult;
    case "Ok": {
      const path = pathResult.value;
      let raw: string;
      try {
        raw = readFileSync(path, "utf8");
      } catch {
        return err(new ConfigError("missing or unreadable ~/.scriptsie/config.json"));
      }
      return parseConfigJson(raw);
    }
  }
}

export function fakeConfig(): Config {
  return {
    openai_api_key: "fake-key",
    openai_base_url: DEFAULT_OPENAI_BASE_URL,
    model: DEFAULT_MODEL,
    max_steps: DEFAULT_MAX_STEPS,
  };
}

export function useFakeProvider(): boolean {
  return process.env.SCRIPTSIE_FAKE === "1";
}
