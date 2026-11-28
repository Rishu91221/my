/**
 * Video records (blueprint section 13: video management). Pure rules: no I/O, no framework imports.
 * A video is hosted on YouTube or Vimeo (embedded from the privacy-enhanced domains the CSP allows), or is an
 * uploaded file. Files need a written transcript, so people who cannot watch or hear the video still get its content.
 */
import { isSafeImage } from '../cms/document.rules';

export const VIDEO_PROVIDERS = ['youtube', 'vimeo', 'file'] as const;
export type VideoProvider = (typeof VIDEO_PROVIDERS)[number];
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;
const FILE_URL = /^https:\/\/[^\s]+\.(mp4|webm|mov)(\?[^\s]*)?$/i;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
export const MAX_TRANSCRIPT = 20_000;
export const MAX_DURATION = 86_400;

export type Result<T> = { ok: true; value: T } | { ok: false; problems: string[] };
export type VideoInput = {
  title: string;
  provider: VideoProvider;
  providerId: string | null;
  fileUrl: string | null;
  posterUrl: string | null;
  caption: string | null;
  transcript: string | null;
  durationSeconds: number | null;
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function readText(value: unknown, field: string, max: number, problems: string[]): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    problems.push(`${field} must be text`);
    return null;
  }
  const s = value.trim();
  if (s === '') return null;
  if (s.length > max) {
    problems.push(`${field} must be at most ${max} characters`);
    return null;
  }
  if (CONTROL.test(s)) {
    problems.push(`${field} contains a control character`);
    return null;
  }
  return s;
}

export function validateVideo(input: unknown): Result<VideoInput> {
  if (!isObj(input)) return { ok: false, problems: ['The video must be an object'] };
  const problems: string[] = [];
  const title = readText(input.title, 'Title', 160, problems);
  if (!title) problems.push('Title is required');
  const provider = input.provider;
  if (typeof provider !== 'string' || !(VIDEO_PROVIDERS as readonly string[]).includes(provider)) {
    problems.push(`Provider must be one of: ${VIDEO_PROVIDERS.join(', ')}`);
  }
  const providerId = readText(input.providerId, 'Video ID', 20, problems);
  const fileUrl = readText(input.fileUrl, 'Video file address', 500, problems);
  const posterUrl = readText(input.posterUrl, 'Poster image', 500, problems);
  if (posterUrl && !isSafeImage(posterUrl)) problems.push('Poster image must be a path on this site or an https address');
  const caption = readText(input.caption, 'Caption', 300, problems);
  const transcript = readText(input.transcript, 'Transcript', MAX_TRANSCRIPT, problems);
  const durationRaw = input.durationSeconds;
  let durationSeconds: number | null = null;
  if (durationRaw !== undefined && durationRaw !== null && durationRaw !== '') {
    const n = Number(durationRaw);
    if (!Number.isInteger(n) || n < 0 || n > MAX_DURATION) problems.push(`Duration must be a whole number of seconds up to ${MAX_DURATION}`);
    else durationSeconds = n;
  }

  if (provider === 'youtube' && (!providerId || !YOUTUBE_ID.test(providerId))) {
    problems.push('A YouTube video ID is 11 letters, numbers, - or _ (the part after v= in the address)');
  }
  if (provider === 'vimeo' && (!providerId || !VIMEO_ID.test(providerId))) {
    problems.push('A Vimeo video ID is the number in the address, such as 76979871');
  }
  if (provider === 'file') {
    if (!fileUrl || !FILE_URL.test(fileUrl)) problems.push('A video file must be an https address ending in .mp4, .webm or .mov');
    if (!transcript) problems.push('Add a transcript for an uploaded video, so people who cannot watch it still get its content');
  }
  if (problems.length > 0 || !title || !provider) return { ok: false, problems };
  return {
    ok: true,
    value: {
      title,
      provider: provider as VideoProvider,
      providerId: provider === 'file' ? null : providerId,
      fileUrl: provider === 'file' ? fileUrl : null,
      posterUrl,
      caption,
      transcript,
      durationSeconds,
    },
  };
}

/** The address a page puts in an iframe (YouTube and Vimeo) or a video element (files). Null when there is no source. */
export function embedUrl(v: { provider: string; providerId: string | null; fileUrl: string | null }): string | null {
  if (v.provider === 'youtube' && v.providerId) return `https://www.youtube-nocookie.com/embed/${v.providerId}`;
  if (v.provider === 'vimeo' && v.providerId) return `https://player.vimeo.com/video/${v.providerId}`;
  if (v.provider === 'file' && v.fileUrl) return v.fileUrl;
  return null;
}
