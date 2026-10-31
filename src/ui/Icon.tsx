import { SPRITE } from './sprite';

export function Icon({ name, className }: { name: string; className?: string }) {
  return (
    <svg aria-hidden="true" className={className}>
      <use href={`#${name}`} />
    </svg>
  );
}

export function SpriteSheet() {
  return <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: SPRITE }} />;
}
