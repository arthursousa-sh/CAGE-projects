// Belt.tsx — M12: the thing the whole career is about. Our own plate: the cage's
// eight sides, a star, and nobody's name on it.

export function Belt({ size = '120px' }: { size?: string }) {
  return (
    <svg viewBox="0 0 160 76" width={size} aria-hidden="true" data-belt>
      <path d="M3 27Q80 7 157 27V48Q80 70 3 48Z" fill="#3A1712" stroke="#1B0A07" stroke-width="3" />
      <path d="M21 25l17-3v32l-17-3zM139 25l-17-3v32l17-3z" fill="#C9962C" stroke="#7C5610" stroke-width="2" />
      <path d="M62 7h36l20 20v22L98 69H62L42 49V27z" fill="#E7BB4A" stroke="#7C5610" stroke-width="3" />
      <path d="M67 15h26l16 16v14L93 61H67L51 45V31z" fill="#F7E09A" />
      <path d="M80 21l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#8A5E12" />
    </svg>
  );
}
