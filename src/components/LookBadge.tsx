import type { Look } from '../domain/types';

export const lookText = (look: Look) => (look === 'in' ? 'Looking into the room' : 'Looking out of the room');

/** Dips: where to stand and which way to look, with a picture of the room (the box), the eye and the view. */
export function LookBadge({ look }: { look: Look }) {
  const into = look === 'in';
  return (
    <div className={`mb-2 flex items-center gap-3 ${into ? 'text-accent' : 'text-amber-400'}`}>
      <svg width="60" height="30" viewBox="0 0 60 30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden="true">
        {/* The room, with its door open on the left. */}
        <path d="M26 9V2h32v26H26v-7" />
        {/* The eye: outside for looking in, inside for looking out. */}
        <g transform={`translate(${into ? 9 : 47} 15)`}>
          <path d="M-7 0Q0 -8 7 0Q0 8 -7 0Z" />
          <circle r="1.5" fill="currentColor" />
        </g>
        <path d={into ? 'M21 15h24m-5-5 5 5-5 5' : 'M35 15H11m5-5-5 5 5 5'} />
      </svg>
      <p className="min-w-0 leading-tight">
        <span className="block text-sm font-semibold">{lookText(look)}</span>
        <span className="block text-xs text-muted">{into ? 'You stand in the hallway' : 'You stand in the room'}</span>
      </p>
    </div>
  );
}
