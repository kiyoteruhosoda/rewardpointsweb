/**
 * The "Santa is coming" look of an event card (task #1153).
 *
 * Santa starts far away in the sky at the top left, small, and flies one step closer along a curve
 * every time a sticker is stuck. The steps are marked by little stars along the way (lit once
 * passed). When the last sticker is stuck Santa lands by the house and a present drops at the door.
 * Past the deadline Santa turns round and flies back home out of the picture; if a parent extends
 * the deadline he is simply back where he was.
 *
 * The movement is a CSS transition on the rider's `transform`, so it only animates when the count
 * changes on this screen; opening the page puts Santa straight where he belongs. The rider's
 * position lives on its own `<g>` without a `transform` attribute (a CSS transform would drop it).
 *
 * The picture is decoration (`aria-hidden`); the line under it says the same thing in words.
 */
import type { CSSProperties } from 'react'

import { useI18n } from '../i18n'

interface Props {
  count: number
  goal: number
  completed: boolean
  expired: boolean
  /** Just completed on this screen: the present drops with a bounce. */
  freshlyCompleted: boolean
}

interface Point {
  x: number
  y: number
}

// Flight path: a quadratic curve from the far sky down to the snow in front of the house
const START: Point = { x: 34, y: 46 }
const CONTROL: Point = { x: 130, y: 4 }
const END: Point = { x: 190, y: 132 }
// Santa grows as he comes closer
const FAR_SCALE = 0.42
const NEAR_SCALE = 1

/** Point on the flight path at *t* (0 = far away, 1 = at the house). */
export function flightPoint(t: number): Point {
  const u = 1 - t
  return {
    x: u * u * START.x + 2 * u * t * CONTROL.x + t * t * END.x,
    y: u * u * START.y + 2 * u * t * CONTROL.y + t * t * END.y,
  }
}

/** How far along the path Santa is: the share of stickers stuck, kept within 0..1. */
export function flightProgress(count: number, goal: number): number {
  if (goal <= 0) return 0
  return Math.min(1, Math.max(0, count / goal))
}

// Fixed so the snow and stars are the same on every render (no flicker on reload)
const SNOWFLAKES = [
  { x: 18, delay: 0, duration: 7 },
  { x: 62, delay: 2.4, duration: 9 },
  { x: 104, delay: 4.1, duration: 8 },
  { x: 146, delay: 1.2, duration: 10 },
  { x: 188, delay: 5.3, duration: 7.5 },
  { x: 226, delay: 3.1, duration: 9.5 },
  { x: 268, delay: 0.7, duration: 8.5 },
  { x: 312, delay: 4.7, duration: 7 },
  { x: 344, delay: 2.0, duration: 9 },
]
const SKY_STARS = [
  { x: 24, y: 16, r: 1.3 },
  { x: 92, y: 30, r: 1 },
  { x: 128, y: 14, r: 1.5 },
  { x: 204, y: 22, r: 1.1 },
  { x: 250, y: 10, r: 1.4 },
  { x: 286, y: 34, r: 1 },
  { x: 334, y: 18, r: 1.2 },
]

function trailStar(x: number, y: number, size: number): string {
  const points: string[] = []
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? size : size * 0.45
    const angle = (Math.PI * i) / 5 - Math.PI / 2
    points.push(
      `${(x + radius * Math.cos(angle)).toFixed(1)},${(y + radius * Math.sin(angle)).toFixed(1)}`,
    )
  }
  return points.join(' ')
}

/** Santa in his sleigh with one reindeer, facing right. Origin at the bottom of the sleigh. */
function SantaRider({ arrived }: { arrived: boolean }) {
  return (
    <g className="santa-bob">
      {/* Reindeer */}
      <g className="santa-reindeer">
        <path d="M18 -18 L40 -20" className="santa-rein" />
        <ellipse cx="50" cy="-22" rx="13" ry="7" className="santa-deer" />
        <path
          d="M41 -17 l-3 11 M46 -16 l-1 11 M55 -16 l2 11 M59 -17 l4 10"
          className="santa-deer-leg"
        />
        <path d="M60 -26 q4 -6 8 -10" className="santa-deer-neck" />
        <ellipse cx="70" cy="-38" rx="6" ry="4.5" className="santa-deer" />
        <path d="M66 -42 l-3 -8 m3 8 l-7 -4 M70 -42 l1 -9 m-1 9 l5 -5" className="santa-antler" />
        <circle cx="76" cy="-37" r="2.4" className="santa-nose" />
        <circle cx="70" cy="-39.5" r="1" className="santa-eye" />
      </g>
      {/* Present sack behind Santa */}
      <path d="M-30 -18 q-6 -20 6 -30 q5 -3 9 0 q10 12 2 30 z" className="santa-sack" />
      <path d="M-24 -46 q3 3 7 0" className="santa-sack-tie" />
      {/* Santa */}
      <circle cx="-2" cy="-30" r="11" className="santa-suit" />
      <circle cx="-1" cy="-46" r="7.5" className="santa-face" />
      <path d="M-8.5 -45 q7.5 16 15 0 q-1 4 -7.5 4 q-6.5 0 -7.5 -4 z" className="santa-beard" />
      <circle cx="1.5" cy="-48" r="1" className="santa-eye" />
      <path d="M-9 -50 q8 -16 17 -4 q-8 -5 -17 4 z" className="santa-hat" />
      <path d="M-9.5 -50.5 q8.5 -3 18 3" className="santa-hat-trim" />
      <circle cx="9.5" cy="-55" r="2.6" className="santa-hat-trim-fill" />
      {/* Waving arm once he has arrived */}
      {arrived ? (
        <path d="M6 -34 q8 -6 10 -16" className="santa-arm santa-arm-wave" />
      ) : (
        <path d="M6 -32 q8 2 14 -6" className="santa-arm" />
      )}
      {/* Sleigh */}
      <path
        d="M-34 -22 h44 q14 0 12 -10 l6 0 q2 22 -18 22 h-38 q-8 0 -6 -12 z"
        className="santa-sleigh"
      />
      <path d="M-38 0 h58 q8 0 10 -6" className="santa-runner" />
    </g>
  )
}

function House() {
  return (
    <g className="santa-house">
      <rect x="296" y="66" width="10" height="20" className="santa-chimney" />
      <rect x="270" y="88" width="78" height="46" className="santa-wall" />
      <path d="M262 92 L309 58 L356 92 Z" className="santa-roof" />
      <path d="M262 92 L309 58 L356 92 L352 95 L309 64 L266 95 Z" className="santa-roof-snow" />
      <rect x="280" y="100" width="18" height="16" rx="2" className="santa-window" />
      <path d="M289 100 v16 M280 108 h18" className="santa-window-frame" />
      <rect x="314" y="104" width="20" height="30" rx="3" className="santa-door" />
      <circle cx="324" cy="100" r="6" className="santa-wreath" />
      <circle cx="330" cy="121" r="1.4" className="santa-door-knob" />
    </g>
  )
}

function Present({ fresh }: { fresh: boolean }) {
  return (
    <g className={fresh ? 'santa-present santa-present-fresh' : 'santa-present'}>
      <rect x="290" y="122" width="20" height="16" rx="2" className="santa-present-box" />
      <rect x="287" y="117" width="26" height="6" rx="1.5" className="santa-present-box" />
      <path d="M300 117 v21" className="santa-present-ribbon" />
      <path
        d="M300 117 q-9 -9 -10 -1 q2 3 10 1 q8 2 10 -1 q-1 -8 -10 1"
        className="santa-present-bow"
      />
      <g className="santa-sparkles">
        <polygon points={trailStar(282, 108, 4)} />
        <polygon points={trailStar(318, 104, 5)} />
        <polygon points={trailStar(300, 96, 3.5)} />
      </g>
    </g>
  )
}

export function SantaScene({ count, goal, completed, expired, freshlyCompleted }: Props) {
  const { t } = useI18n()
  const progress = flightProgress(count, goal)
  const rider = flightPoint(progress)
  const scale = FAR_SCALE + (NEAR_SCALE - FAR_SCALE) * progress
  const riderStyle = {
    transform: `translate(${rider.x.toFixed(1)}px, ${rider.y.toFixed(1)}px) scale(${scale.toFixed(3)})`,
  } as CSSProperties
  const left = Math.max(0, goal - count)
  // Step stars sit where Santa will be after each sticker; the last one is the house itself
  const steps = Array.from({ length: Math.max(0, goal - 1) }, (_, index) => index + 1)
  const stepSize = goal > 20 ? 2.2 : goal > 10 ? 3 : 4

  const message = completed
    ? t('events.santaArrived')
    : expired
      ? t('events.santaWentHome')
      : count === 0
        ? t('events.santaFarAway', { left })
        : t('events.santaComing', { left })

  const className = [
    'santa-scene',
    completed ? 'santa-scene-arrived' : '',
    expired && !completed ? 'santa-scene-gone' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <figure className={className}>
      <svg viewBox="0 0 360 150" aria-hidden="true" focusable="false">
        <rect x="0" y="0" width="360" height="150" className="santa-sky" />
        <circle cx="322" cy="26" r="11" className="santa-moon" />
        {SKY_STARS.map((star) => (
          <circle
            key={`${star.x}-${star.y}`}
            cx={star.x}
            cy={star.y}
            r={star.r}
            className="santa-sky-star"
          />
        ))}
        <path d="M0 128 Q90 112 180 126 T360 122 V150 H0 Z" className="santa-snow" />
        <House />
        <g className="santa-trail">
          {steps.map((step) => {
            const point = flightPoint(step / goal)
            return (
              <polygon
                key={step}
                points={trailStar(point.x, point.y + 6, stepSize)}
                className={step <= count ? 'santa-step santa-step-lit' : 'santa-step'}
              />
            )
          })}
        </g>
        {completed && <Present fresh={freshlyCompleted} />}
        <g className="santa-rider" style={riderStyle}>
          {/* Turning round and flying home happens here, on top of the place on the path */}
          <g className="santa-journey">
            <SantaRider arrived={completed} />
          </g>
        </g>
        <g className="santa-snowfall">
          {SNOWFLAKES.map((flake) => (
            <circle
              key={flake.x}
              cx={flake.x}
              cy="-6"
              r="1.8"
              style={{
                animationDelay: `${flake.delay}s`,
                animationDuration: `${flake.duration}s`,
              }}
            />
          ))}
        </g>
      </svg>
      <figcaption className="santa-message">{message}</figcaption>
    </figure>
  )
}
