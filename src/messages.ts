export type ToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

export type ChatMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | {
      role: "assistant";
      content: string | null;
      tool_calls?: ToolCall[];
    }
  | { role: "tool"; tool_call_id: string; content: string };

export type CompletionResult = {
  content: string | null;
  tool_calls: ToolCall[];
};

export function systemMessage(content: string): ChatMessage {
  return { role: "system", content };
}

export function userMessage(content: string): ChatMessage {
  return { role: "user", content };
}

export function assistantMessage(
  content: string | null,
  tool_calls?: ToolCall[],
): ChatMessage {
  if (tool_calls !== undefined && tool_calls.length > 0) {
    return { role: "assistant", content, tool_calls };
  }
  return { role: "assistant", content };
}

export function toolMessage(tool_call_id: string, content: string): ChatMessage {
  return { role: "tool", tool_call_id, content };
}
