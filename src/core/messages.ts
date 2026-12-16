import type { AppData, Message, MessageInput } from "../shared/contracts";
import { NotFoundError } from "./errors";

/**
 * Returns a new `AppData` with the new message template appended.
 */
export function addMessage(
  data: AppData,
  input: MessageInput,
  id: string,
): AppData {
  const newMessage: Message = {
    id,
    title: input.title,
    body: input.body,
  };

  return {
    ...data,
    messages: [...data.messages, newMessage],
  };
}

/**
 * Returns a new `AppData` with the specified message template updated.
 * Throws `NotFoundError` if `id` does not exist.
 */
export function updateMessage(
  data: AppData,
  id: string,
  input: MessageInput,
): AppData {
  if (!data.messages.some((message) => message.id === id)) {
    throw new NotFoundError("message", id);
  }

  const updated: Message = {
    id,
    title: input.title,
    body: input.body,
  };

  return {
    ...data,
    messages: data.messages.map((message) =>
      message.id === id ? updated : message,
    ),
  };
}

/**
 * Returns a new `AppData` without the specified message template and removes references to it in `lastMessageIdByContact`.
 * Throws `NotFoundError` if `id` does not exist.
 */
export function removeMessage(data: AppData, id: string): AppData {
  if (!data.messages.some((message) => message.id === id)) {
    throw new NotFoundError("message", id);
  }

  const nextLastMessage: Record<string, string> = {};
  for (const [contactId, messageId] of Object.entries(
    data.sendState.lastMessageIdByContact,
  )) {
    if (messageId !== id) {
      nextLastMessage[contactId] = messageId;
    }
  }

  return {
    ...data,
    messages: data.messages.filter((message) => message.id !== id),
    sendState: {
      ...data.sendState,
      lastMessageIdByContact: nextLastMessage,
    },
  };
}
