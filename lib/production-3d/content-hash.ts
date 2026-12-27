/** A short fingerprint of a text, to notice that it changed. Not for security. */
export function contentHash(text: string) {
  let hash = 2166136261;
  for (let at = 0; at < text.length; at++) hash = Math.imul(hash ^ text.charCodeAt(at), 16777619);
  return `${text.length}-${hash >>> 0}`;
}
