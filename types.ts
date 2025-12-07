export enum AppMode {
  CHAT = 'CHAT',
  LIVE = 'LIVE',
  MEDIA = 'MEDIA'
}

export enum MessageRole {
  USER = 'user',
  MODEL = 'model'
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
  timestamp: number;
  image?: string; // base64
  isError?: boolean;
}

export interface LiveConfig {
  voiceName: string;
  systemInstruction: string;
}

export const VOICES = ['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir'];