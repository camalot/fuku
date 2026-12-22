/**
 * Chat protocol (STUB - the live server is not implemented).
 * See docs/deferred/chat.md. These types define the intended wire format so the
 * app and API can be built against a stable contract.
 */

export interface ChatRoomInfo {
  id: string;
  name: string;
  topic: string;
  users: number;
}

export interface ChatRoomsResponse {
  rooms: ChatRoomInfo[];
}

export interface ChatMessage {
  id: string;
  room: string;
  nick: string;
  text: string;
  /** Unix epoch milliseconds, set by the server. */
  ts: number;
}

/** Messages the client sends over the chat WebSocket. */
export type ChatClientEvent =
  | { type: 'join'; room: string; nick: string }
  | { type: 'say'; room: string; text: string }
  | { type: 'leave'; room: string };

/** Messages the server sends over the chat WebSocket. */
export type ChatServerEvent =
  | { type: 'joined'; room: string; users: string[] }
  | { type: 'message'; message: ChatMessage }
  | { type: 'presence'; room: string; nick: string; state: 'join' | 'leave' }
  | { type: 'error'; message: string };
