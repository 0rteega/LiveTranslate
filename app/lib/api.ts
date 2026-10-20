import { websocketFetch } from "./websocket/transport";

async function request(url: string, method: string) {
  const response = await websocketFetch(url, { method });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return { data: await response.json() };
}

export const api = {
  get: (url: string) => request(url, "GET"),
  delete: (url: string) => request(url, "DELETE"),
};
