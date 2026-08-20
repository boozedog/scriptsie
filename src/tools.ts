import { readdirSync, readFileSync, statSync } from "node:fs";
import { relative, resolve } from "node:path";
import { type Result, err, ok } from "./result.ts";
import { ToolDispatchError } from "./errors.ts";

const MAX_READ_BYTES = 64 * 1024;

function isArrayValue(value: { path?: string }): boolean {
  const bound = value;
  return Array.isArray(bound);
}

export type ToolSpec = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, { type: string; description?: string }>;
      required?: string[];
    };
  };
};

export const TOOL_SPECS: ToolSpec[] = [
  {
    type: "function",
    function: {
      name: "list",
      description: "List entries in a directory under the workspace (non-recursive).",
      parameters: {
        type: "object",
        properties: {
          path: {
            type: "string",
            description: "Directory path relative to workspace; defaults to .",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read",
      description: "Read a UTF-8 text file under the workspace.",
      parameters: {
        type: "object",
        properties: {
          path: {
            type: "string",
            description: "File path relative to workspace.",
          },
        },
        required: ["path"],
      },
    },
  },
];

function resolveUnderCwd(relativePath: string): Result<string, ToolDispatchError> {
  const cwd = process.cwd();
  if (relativePath.startsWith("/")) {
    return err(new ToolDispatchError("absolute paths are not allowed"));
  }
  if (relativePath.includes("..")) {
    return err(new ToolDispatchError("path must not contain .."));
  }

  const resolved = resolve(cwd, relativePath);
  const rel = relative(cwd, resolved);
  if (rel.startsWith("..") || rel.startsWith("/")) {
    return err(new ToolDispatchError("path escapes workspace"));
  }
  return ok(resolved);
}

function parseArgs(raw: string): Result<Record<string, string>, ToolDispatchError> {
  let parsed: { path?: string };
  try {
    parsed = JSON.parse(raw) as { path?: string };
  } catch {
    return err(new ToolDispatchError("tool arguments must be valid JSON"));
  }
  if (typeof parsed !== "object" || parsed === null) {
    return err(new ToolDispatchError("tool arguments must be a JSON object"));
  }
  const argsObject = parsed;
  if (isArrayValue(argsObject)) {
    return err(new ToolDispatchError("tool arguments must be a JSON object"));
  }
  const args: Record<string, string> = {};
  if (argsObject.path !== undefined) {
    if (typeof argsObject.path !== "string") {
      return err(new ToolDispatchError("list path must be a string"));
    }
    args.path = argsObject.path;
  }
  return ok(args);
}

function parseReadArgs(raw: string): Result<{ path: string }, ToolDispatchError> {
  let parsed: { path?: string };
  try {
    parsed = JSON.parse(raw) as { path?: string };
  } catch {
    return err(new ToolDispatchError("tool arguments must be valid JSON"));
  }
  if (typeof parsed !== "object" || parsed === null) {
    return err(new ToolDispatchError("tool arguments must be a JSON object"));
  }
  const argsObject = parsed;
  if (isArrayValue(argsObject)) {
    return err(new ToolDispatchError("tool arguments must be a JSON object"));
  }
  const path = argsObject.path;
  if (typeof path !== "string" || path === "") {
    return err(new ToolDispatchError("read requires a non-empty path string"));
  }
  return ok({ path });
}

function runList(args: Record<string, string>): Result<string, ToolDispatchError> {
  const pathArg = args.path ?? ".";

  const resolved = resolveUnderCwd(pathArg);
  switch (resolved._tag) {
    case "Err":
      return resolved;
    case "Ok": {
      try {
        const entries = readdirSync(resolved.value);
        return ok(entries.join("\n"));
      } catch {
        return err(new ToolDispatchError(`cannot list directory: ${pathArg}`));
      }
    }
  }
}

function runRead(args: { path: string }): Result<string, ToolDispatchError> {
  const pathValue = args.path;
  const resolved = resolveUnderCwd(pathValue);
  switch (resolved._tag) {
    case "Err":
      return resolved;
    case "Ok": {
      try {
        const stat = statSync(resolved.value);
        if (!stat.isFile()) {
          return err(new ToolDispatchError(`not a file: ${pathValue}`));
        }
        if (stat.size > MAX_READ_BYTES) {
          return err(new ToolDispatchError(`file too large (max ${MAX_READ_BYTES} bytes)`));
        }
        const text = readFileSync(resolved.value, "utf8");
        return ok(text);
      } catch {
        return err(new ToolDispatchError(`cannot read file: ${pathValue}`));
      }
    }
  }
}

export function dispatchTool(name: string, argsRaw: string): string {
  if (name === "list") {
    const argsResult = parseArgs(argsRaw === "" ? "{}" : argsRaw);
    switch (argsResult._tag) {
      case "Err":
        return `error: ${argsResult.error.message}`;
      case "Ok": {
        const listResult = runList(argsResult.value);
        switch (listResult._tag) {
          case "Ok":
            return listResult.value;
          case "Err":
            return `error: ${listResult.error.message}`;
        }
      }
    }
  }

  if (name === "read") {
    const argsResult = parseReadArgs(argsRaw === "" ? "{}" : argsRaw);
    switch (argsResult._tag) {
      case "Err":
        return `error: ${argsResult.error.message}`;
      case "Ok": {
        const readResult = runRead(argsResult.value);
        switch (readResult._tag) {
          case "Ok":
            return readResult.value;
          case "Err":
            return `error: ${readResult.error.message}`;
        }
      }
    }
  }

  return `error: unknown tool ${name}`;
}
