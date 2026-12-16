export interface Contact {
  id: string;
  name: string;
  phoneE164: string;
  tags: string[];
}

export interface ContactInput {
  name: string;
  phone: string;
  tags: string[];
}

export interface Message {
  id: string;
  title: string;
  body: string;
}

export interface MessageInput {
  title: string;
  body: string;
}

export interface Settings {
  delayMinS: number;
  delayMaxS: number;
  dailyLimit: number;
}

export interface SendState {
  lastMessageIdByContact: Record<string, string>;
  dailyCount: {
    date: string;
    count: number;
  };
}

export interface AppData {
  schemaVersion: 1;
  contacts: Contact[];
  messages: Message[];
  settings: Settings;
  sendState: SendState;
}

export interface AppSnapshot {
  contacts: Contact[];
  messages: Message[];
  settings: Settings;
}
