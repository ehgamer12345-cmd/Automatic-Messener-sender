export const NAME_PLACEHOLDER = "{nome}";

/**
 * Replaces every case-sensitive `{nome}` occurrence with `contactName` literally.
 */
export function renderMessage(body: string, contactName: string): string {
  return body.split(NAME_PLACEHOLDER).join(contactName);
}
