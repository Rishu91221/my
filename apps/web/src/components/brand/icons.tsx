import type { ReactNode, SVGProps } from 'react';

/**
 * The Nova Horizon icon set (blueprint section 1: custom iconography). Six marks drawn on a 24-unit grid with a 1.75 stroke,
 * so they match each other and sit well beside the lucide icons used across the site. They inherit colour from the
 * surrounding text (currentColor). Decorative by default; pass a title to make one meaningful to screen readers.
 */
type IconProps = SVGProps<SVGSVGElement> & { title?: string };

function Base({ title, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      {...rest}
    >
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

/** The horizon: a rising sun over a line. Used for launches and go-lives. */
export function HorizonIcon(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M3 17h18" />
      <path d="M6.5 17a5.5 5.5 0 0 1 11 0" />
      <path d="M12 6v2.5M5.2 9.2l1.8 1.8M18.8 9.2l-1.8 1.8" />
    </Base>
  );
}

/** Three rising bars: growth and analytics. */
export function SignalIcon(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M5 19v-4M11 19V9M17 19V5" />
    </Base>
  );
}

/** A shield with the Nova point at its centre: security and compliance. */
export function ShieldIcon(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" />
      <circle cx="12" cy="11" r="1.6" />
    </Base>
  );
}

/** Stacked planes: layers of a product or a system. */
export function LayersIcon(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M12 4l8 4-8 4-8-4 8-4z" />
      <path d="M4 12l8 4 8-4" />
      <path d="M4 16l8 4 8-4" />
    </Base>
  );
}

/** A pulse line: uptime, monitoring and live data. */
export function PulseIcon(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M3 12h4l2-5 4 10 2-5h6" />
    </Base>
  );
}

/** An orbit with a body: scale, integration and connected systems. */
export function OrbitIcon(props: IconProps) {
  return (
    <Base {...props}>
      <ellipse cx="12" cy="12" rx="9" ry="4" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="9" r="1.2" />
    </Base>
  );
}

export const BRAND_ICONS = [
  { name: 'Horizon', use: 'Launches and go-lives', Icon: HorizonIcon },
  { name: 'Signal', use: 'Growth and analytics', Icon: SignalIcon },
  { name: 'Shield', use: 'Security and compliance', Icon: ShieldIcon },
  { name: 'Layers', use: 'Products and systems', Icon: LayersIcon },
  { name: 'Pulse', use: 'Uptime and monitoring', Icon: PulseIcon },
  { name: 'Orbit', use: 'Integrations and scale', Icon: OrbitIcon },
] as const;
