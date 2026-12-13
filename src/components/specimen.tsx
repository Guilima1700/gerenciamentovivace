// Original faceted emerald study, drawn as nested octagonal cuts.
const outline = [
  [114, 4],
  [246, 4],
  [332, 86],
  [332, 290],
  [244, 373],
  [115, 373],
  [28, 291],
  [28, 87],
];
const center = [180, 188];
const colors = [
  "#a4eac0",
  "#72c89d",
  "#1a805f",
  "#094a3e",
  "#126748",
  "#4eae82",
  "#87d3a1",
  "#e0f5c9",
];
function ring(scale: number, dx = 0, dy = 0) {
  return outline.map(([x, y]) => [
    center[0] + (x - center[0]) * scale + dx,
    center[1] + (y - center[1]) * scale + dy,
  ]);
}
const rings = [
  ring(1),
  ring(0.925, -2, -2),
  ring(0.79, -1, 0),
  ring(0.67, 3, -3),
  ring(0.55, 4, -4),
];
const points = (p: number[][]) => p.map((v) => v.join(",")).join(" ");
export function Specimen() {
  return (
    <svg
      viewBox="0 0 500 480"
      role="img"
      aria-label="Estudo geométrico de uma esmeralda em lapidação octogonal"
      className="specimen"
    >
      <defs>
        <linearGradient
          id="table"
          x1="0"
          y1="0"
          x2="1"
          y2="1"
          gradientUnits="objectBoundingBox"
        >
          <stop stopColor="#124d3b" />
          <stop offset=".39" stopColor="#50936c" />
          <stop offset=".42" stopColor="#41835e" />
          <stop offset=".76" stopColor="#165642" />
          <stop offset="1" stopColor="#70b78c" />
        </linearGradient>
        <pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse">
          <path
            d="M25 0H0V25"
            fill="none"
            stroke="#b4caae"
            strokeOpacity=".12"
            strokeWidth=".7"
          />
        </pattern>
      </defs>
      <rect width="500" height="480" fill="url(#grid)" />
      <g fill="none" stroke="#a8c9ac" strokeOpacity=".46" strokeWidth=".8">
        <circle cx="250" cy="240" r="190" strokeDasharray="3 6" />
        <path d="M26 240H474M250 16V459" strokeDasharray="2 7" />
        <path d="M33 52v-8h8m418 0h8v8M33 428v8h8m418 0h8v-8" />
      </g>
      <g
        transform="translate(250 238) rotate(27) scale(.86) translate(-180 -188)"
        strokeLinejoin="round"
      >
        {rings.slice(0, -1).map((outer, k) =>
          outer.map((a, i) => {
            const j = (i + 1) % 8,
              b = outer[j],
              c = rings[k + 1][j],
              d = rings[k + 1][i];
            return (
              <g
                key={k + "-" + i}
                stroke="#c9edd0"
                strokeOpacity=".54"
                strokeWidth=".8"
              >
                <polygon
                  points={points([a, b, c])}
                  fill={colors[(i + 2 * k) % 8]}
                />
                <polygon
                  points={points([a, c, d])}
                  fill={colors[(i + 2 * k + 2) % 8]}
                />
              </g>
            );
          }),
        )}
        <polygon
          points={points(rings[4])}
          fill="url(#table)"
          stroke="#a3d7af"
          strokeWidth="1.2"
        />
      </g>
      <g fill="none" stroke="#d3dfca" strokeWidth="1">
        <path d="M85 301H45l-13 13m324-204h65l14-14" />
        <circle cx="85" cy="301" r="2" />
        <circle cx="356" cy="110" r="2" />
      </g>
    </svg>
  );
}
