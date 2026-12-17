/** Split-flap departure board text: one cell per character. */
export function Flaps({ text, width, big = false }: { text: string; width?: number; big?: boolean }) {
  const chars = (width ? text.slice(0, width).padEnd(width, ' ') : text).split('');
  return (
    <span class={big ? 'flaps big' : 'flaps'} aria-label={text.trim()} role="img">
      {chars.map((ch, i) => (
        <span key={i} class={big ? 'flap big' : 'flap'} aria-hidden="true">
          {ch === ' ' ? '\u00a0' : ch}
        </span>
      ))}
    </span>
  );
}
