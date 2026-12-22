/**
 * Illustrated plan of BK-88 Arena's eight courts. Units are roughly metres, so
 * the three formats keep their relative size. Natural grass is mown in stripes,
 * artificial turf is plain. The green is a picture of turf here, not availability.
 */
const FORMATS = {
  '11-a-side': { x: 8, length: 105, width: 66, circle: 11, upright: false },
  '7-a-side': { x: 119, length: 60, width: 42, circle: 8, upright: false },
  '5-a-side': { x: 185, length: 42, width: 24, circle: 6, upright: true },
} as const

const GAP = 6

const COURTS: { court: number; format: keyof typeof FORMATS; row: number; grass?: boolean }[] = [
  { court: 3, format: '11-a-side', row: 0, grass: true },
  { court: 6, format: '11-a-side', row: 1, grass: true },
  { court: 2, format: '7-a-side', row: 0 },
  { court: 4, format: '7-a-side', row: 1 },
  { court: 8, format: '7-a-side', row: 2, grass: true },
  { court: 1, format: '5-a-side', row: 0 },
  { court: 5, format: '5-a-side', row: 1 },
  { court: 7, format: '5-a-side', row: 2 },
]

function Court({ court, format, row, grass }: (typeof COURTS)[number]) {
  const { x, length, width, circle, upright } = FORMATS[format]
  const height = upright ? length : width
  const y = 8 + row * (height + GAP)
  const inset = 2.5
  const boxDepth = length * 0.15
  const boxWidth = width * 0.56
  const boxTop = (width - boxWidth) / 2
  const stripe = length / 10

  return (
    <g transform={`translate(${x} ${y})`}>
      <g transform={upright ? `translate(${width} 0) rotate(90)` : undefined}>
        <rect width={length} height={width} className="fill-brand-strong" />
        {grass &&
          [0, 2, 4, 6, 8].map((index) => (
            <rect
              key={index}
              x={index * stripe}
              width={stripe}
              height={width}
              className="fill-brand"
            />
          ))}
        <g className="fill-none stroke-surface" strokeWidth="0.55">
          <rect x={inset} y={inset} width={length - inset * 2} height={width - inset * 2} />
          <path d={`M${length / 2} ${inset}V${width - inset}`} />
          <rect x={inset} y={boxTop} width={boxDepth} height={boxWidth} />
          <rect x={length - inset - boxDepth} y={boxTop} width={boxDepth} height={boxWidth} />
          <circle cx={length / 2} cy={width / 2} r={circle} className="fill-brand-strong" />
        </g>
      </g>
      <text
        x={(upright ? width : length) / 2}
        y={height / 2}
        dy="0.35em"
        textAnchor="middle"
        fontSize={circle * 1.15}
        className="fill-surface font-display"
      >
        {court}
      </text>
    </g>
  )
}

export function GroundPlan() {
  return (
    <figure>
      <div className="plate-frame rounded-[2px] bg-surface p-[4px]">
        <svg
          viewBox="0 0 217 154"
          role="img"
          aria-label="Plan of the eight courts at BK-88 Arena: two 11-a-side, three 7-a-side and three 5-a-side"
          className="block w-full bg-plate-tint"
        >
          {COURTS.map((item) => (
            <Court key={item.court} {...item} />
          ))}
        </svg>
      </div>
      {/* Columns follow the plan's x positions, so each format sits under its courts. */}
      <figcaption className="mt-2.5 grid grid-cols-[minmax(0,8fr)_minmax(0,111fr)_minmax(0,66fr)_minmax(0,32fr)] px-[5px] text-xs lg:text-sm text-ink-muted">
        {Object.keys(FORMATS).map((format) => (
          <span key={format} className="whitespace-nowrap first:col-start-2">
            {format}
          </span>
        ))}
      </figcaption>
    </figure>
  )
}
