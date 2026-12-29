// Contract every talking-avatar backend implements. The pipeline only talks to this interface, so adding a
// provider means adding one object to providers.ts; nothing else changes.

export type ProviderId = "kling" | "omnihuman" | "still";

export type AvatarRequest = {
  /** Persona portrait, 9:16 recommended (content/persona/masterji.png). */
  image: string;
  /** Voice for this clip (WAV). The clip must lip-sync to it and match its length. */
  audio: string;
  /** Where to write the MP4. */
  out: string;
};

export interface AvatarProvider {
  id: ProviderId;
  /** Human-readable model name, recorded in the clip manifest and the admin's production table. */
  model: string;
  /** List price in USD per second of output; 0 for local providers. */
  usdPerSecond: number;
  /** Shortest audio the model accepts, in seconds; shorter clips are padded with silence. */
  minAudioSeconds?: number;
  /** Generate the clip. Throws on failure; the caller decides whether to retry or fall back. */
  generate(req: AvatarRequest): Promise<void>;
}

/** A failure that retrying the same provider will not fix (bad input, auth, quota). Skip straight to fallback. */
export class PermanentAvatarError extends Error {
  name = "PermanentAvatarError";
}
