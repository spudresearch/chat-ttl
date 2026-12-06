export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
}

const CHAT_ENDPOINT = 'https://headstand-chemist-parachute.ngrok-free.dev/generate';

const DEFAULT_SYSTEM_PROMPT =
  'Your name is Molly. You are personal tutor for users, Generate very very short responses as they will be used for conversation avatar. Do not use any reasoning just reply as fast as you can.';

interface GenerateApiResponse {
  model?: string;
  prompt?: string;
  response?: string;
}

/**
 * Sends a prompt to the chat API endpoint and returns the assistant's reply text.
 */
export async function askAssistant(question: string): Promise<string> {
  const res = await fetch(CHAT_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
    },
    body: JSON.stringify({
      prompt: question.trim(),
      system_prompt: DEFAULT_SYSTEM_PROMPT,
    }),
  });

  if (!res.ok) {
    throw new Error(`Chat API error (${res.status})`);
  }

  const data = (await res.json()) as GenerateApiResponse;
  if (!data.response) {
    throw new Error('Chat API returned an empty response.');
  }

  return data.response;
}
