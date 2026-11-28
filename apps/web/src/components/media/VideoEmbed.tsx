/**
 * A video on a public page (blueprint section 13: video management). YouTube and Vimeo play in an iframe from the
 * privacy-enhanced domains. Uploaded files play in a video element. The transcript is always shown when there is one.
 */
export type VideoView = {
  title: string;
  provider: string;
  embedUrl: string | null;
  posterUrl: string | null;
  caption: string | null;
  transcript: string | null;
  durationSeconds: number | null;
};

export function VideoEmbed({ video }: { video: VideoView }) {
  if (!video.embedUrl) return null;
  return (
    <figure className="space-y-3">
      <div className="aspect-video w-full overflow-hidden rounded-2xl border border-subtle bg-sunken">
        {video.provider === 'file' ? (
          <video className="h-full w-full" controls preload="metadata" poster={video.posterUrl ?? undefined} aria-label={video.title}>
            <source src={video.embedUrl} />
          </video>
        ) : (
          <iframe
            src={video.embedUrl}
            title={video.title}
            className="h-full w-full"
            loading="lazy"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        )}
      </div>
      {video.caption && <figcaption className="text-sm text-muted">{video.caption}</figcaption>}
      {video.transcript && (
        <details className="rounded-2xl border border-subtle p-4">
          <summary className="cursor-pointer font-semibold text-primary">Transcript</summary>
          <p className="mt-3 whitespace-pre-line text-secondary">{video.transcript}</p>
        </details>
      )}
    </figure>
  );
}
