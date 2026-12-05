import type { JSX, SVGProps } from 'react';
import { cn } from '../lib/utils';

// Linkoo: 7x7 pixel nav icons (same grid language as the brand robot). '#' = filled cell.
// The svg keeps a 7x7 viewBox so integer sizes (21/28px) land on whole pixels.
export const pixelIcons = {
  chat: ['.#####.', '#.....#', '#.....#', '#.....#', '.#####.', '..#....', '.#.....'],
  scheduled: ['.#...#.', '#######', '#.....#', '#.#.#.#', '#.....#', '#.#.#.#', '#######'],
  apps: ['###.###', '###.###', '###.###', '.......', '###.###', '###.###', '###.###'],
  channels: ['......#', '....###', '..#####', '#######', '..###..', '...#...', '....#..'],
  usage: ['.......', '......#', '....#.#', '....#.#', '..#.#.#', '#.#.#.#', '#######'],
  vault: ['..###..', '.#...#.', '.#...#.', '#######', '#..#..#', '#..#..#', '#######'],
  settings: ['#.###.#', '.#####.', '###.###', '##...##', '###.###', '.#####.', '#.###.#'],
  menu: ['##.#.##', '##.#.##', '.......', '###.###', '.......', '##.#.##', '##.#.##'],
  sun: ['...#...', '.#...#.', '..###..', '#.###.#', '..###..', '.#...#.', '...#...'],
  moon: ['..####.', '.##....', '##.....', '##.....', '##.....', '.##....', '..####.'],
} as const satisfies Record<string, readonly string[]>;

export type PixelIconName = keyof typeof pixelIcons;

type PixelIconProps = Omit<SVGProps<SVGSVGElement>, 'ref' | 'name'> & {
  size?: number;
  // Accepted for parity with the other icon components; pixel icons have one drawing.
  solid?: boolean;
  strokeWidth?: number | string;
};

export function PixelIcon({
  name,
  size = 20,
  solid,
  strokeWidth,
  className,
  ...props
}: PixelIconProps & { name: PixelIconName }): JSX.Element {
  void solid;
  void strokeWidth;
  const labelled = Boolean(props['aria-label'] || props['aria-labelledby'] || props.role);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 7 7"
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden={labelled ? undefined : true}
      className={cn('icon', className)}
      {...props}
    >
      {pixelIcons[name].flatMap((row, y) =>
        [...row].map((cell, x) =>
          cell === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null,
        ),
      )}
    </svg>
  );
}

function make(name: PixelIconName) {
  return function Icon(props: PixelIconProps): JSX.Element {
    return <PixelIcon name={name} {...props} />;
  };
}

export const PixelChat = make('chat');
export const PixelScheduled = make('scheduled');
export const PixelApps = make('apps');
export const PixelChannels = make('channels');
export const PixelUsage = make('usage');
export const PixelVault = make('vault');
export const PixelSettings = make('settings');
export const PixelMenu = make('menu');
export const PixelSun = make('sun');
export const PixelMoon = make('moon');
