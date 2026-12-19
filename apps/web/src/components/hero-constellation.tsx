type Point = { x: number; y: number };

const layers: Point[][] = [
  [
    { x: 64, y: 88 },
    { x: 64, y: 160 },
    { x: 64, y: 232 },
    { x: 64, y: 304 },
    { x: 64, y: 376 },
    { x: 64, y: 448 },
  ],
  [
    { x: 210, y: 132 },
    { x: 210, y: 218 },
    { x: 210, y: 304 },
    { x: 210, y: 390 },
  ],
  [
    { x: 366, y: 104 },
    { x: 366, y: 196 },
    { x: 366, y: 288 },
    { x: 366, y: 382 },
  ],
  [
    { x: 522, y: 150 },
    { x: 522, y: 246 },
    { x: 522, y: 342 },
  ],
];

const edges: { from: Point; to: Point; hot?: boolean }[] = [];

for (let layer = 0; layer < layers.length - 1; layer += 1) {
  const fromPoints = layers[layer]!;
  const toPoints = layers[layer + 1]!;
  fromPoints.forEach((from, fromIndex) => {
    toPoints.forEach((to, toIndex) => {
      const seed = layer * 17 + fromIndex * 7 + toIndex * 3;
      if (seed % 5 !== 0 && seed % 7 !== 0) return;
      edges.push({ from, to });
    });
  });
}

const hotPath: Point[] = [layers[0]![2]!, layers[1]![1]!, layers[2]![2]!, layers[3]![1]!];
const hotPathData = hotPath
  .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
  .join(" ");

export function HeroConstellation() {
  return (
    <div className="hero-constellation" aria-hidden="true">
      <svg viewBox="0 0 600 540" className="h-full w-full overflow-visible" fill="none">
        <g className="constellation-links">
          {edges.map((edge, index) => (
            <line
              key={`${edge.from.x}-${edge.from.y}-${edge.to.x}-${edge.to.y}-${index}`}
              x1={edge.from.x}
              y1={edge.from.y}
              x2={edge.to.x}
              y2={edge.to.y}
              className="constellation-edge"
            />
          ))}
        </g>

        <path d={hotPathData} className="constellation-edge-hot" />
        <path d={hotPathData} className="constellation-edge-hot constellation-edge-hot-alt" />

        {layers.flat().map((node, index) => {
          const hot = hotPath.some((point) => point.x === node.x && point.y === node.y);
          return (
            <g
              key={`${node.x}-${node.y}`}
              className={hot ? "constellation-node-hot" : "constellation-node"}
            >
              {hot ? (
                <circle cx={node.x} cy={node.y} r="14" className="constellation-halo" />
              ) : null}
              <circle
                cx={node.x}
                cy={node.y}
                r={hot ? 5 : 3.6}
                style={{ animationDelay: `${(index % 7) * -0.42}s` }}
              />
            </g>
          );
        })}

        <g className="constellation-labels">
          <text x="64" y="492" textAnchor="middle">
            PDF
          </text>
          <text x="210" y="492" textAnchor="middle">
            PARSE
          </text>
          <text x="366" y="492" textAnchor="middle">
            REVIEW
          </text>
          <text x="522" y="492" textAnchor="middle">
            EXAMS
          </text>
        </g>
      </svg>

      <span className="hero-float-chip hero-float-chip-1">score = Σ marks</span>
      <span className="hero-float-chip hero-float-chip-2">timer → 00:24:18</span>
      <span className="hero-float-chip hero-float-chip-3">confidence ≥ 0.65</span>
    </div>
  );
}
