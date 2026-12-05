/**
 * The "someone is coming" looks of an event card (task #1153, ADR-0066).
 *
 * A visitor starts far away in the sky at the top left, small, and comes one step closer along a
 * curve every time a sticker is stuck. The steps are marked by little stars along the way (lit
 * once passed). When the last sticker is stuck the visitor reaches the house and leaves a gift at
 * the door. Past the deadline the visitor turns round and goes back home out of the picture; if a
 * parent extends the deadline it is simply back where it was.
 *
 * The scene is the same for every look; only the cast changes (who comes, what they bring, the
 * weather and the sky colours, see `journeyCasts.tsx` and the `data-look` rules in the CSS).
 *
 * The movement is a CSS transition on the rider's `transform`, so it only animates when the count
 * changes on this screen; opening the page puts the visitor straight where it belongs. The
 * position lives on its own `<g>` without a `transform` attribute (a CSS transform would drop it).
 *
 * The picture is decoration (`aria-hidden`); the line under it says the same thing in words.
 */
import type { ReactNode } from 'react'

import { useI18n } from '../i18n'
import type { JourneyLook } from '../services/rewardEvents'
import { JOURNEY_CASTS, trailStar, type JourneyWeather } from './journeyCasts'

interface Props {
  look: JourneyLook
  count: number
  goal: number
  completed: boolean
  expired: boolean
  /** Just completed on this screen: the gift drops with a bounce. */
  freshlyCompleted: boolean
}

interface Point {
  x: number
  y: number
}

// Path: a quadratic curve from the far sky down to the ground in front of the house
const START: Point = { x: 34, y: 58 }
const CONTROL: Point = { x: 130, y: 26 }
const END: Point = { x: 190, y: 132 }
// The visitor grows as it comes closer
const FAR_SCALE = 0.42
const NEAR_SCALE = 1

/** Point on the path at *t* (0 = far away, 1 = at the house). */
export function flightPoint(t: number): Point {
  const u = 1 - t
  return {
    x: u * u * START.x + 2 * u * t * CONTROL.x + t * t * END.x,
    y: u * u * START.y + 2 * u * t * CONTROL.y + t * t * END.y,
  }
}

/** How far along the path the visitor is: the share of stickers stuck, kept within 0..1. */
export function flightProgress(count: number, goal: number): number {
  if (goal <= 0) return 0
  return Math.min(1, Math.max(0, count / goal))
}

// Fixed so the weather and stars are the same on every render (no flicker on reload)
const FALLING = [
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

function House({ snowyRoof, decoration }: { snowyRoof: boolean; decoration: ReactNode }) {
  return (
    <g className="journey-house">
      <rect x="296" y="66" width="10" height="20" className="journey-chimney" />
      <rect x="270" y="88" width="78" height="46" className="journey-wall" />
      <path d="M262 92 L309 58 L356 92 Z" className="journey-roof" />
      {snowyRoof && (
        <path d="M262 92 L309 58 L356 92 L352 95 L309 64 L266 95 Z" className="journey-roof-snow" />
      )}
      <rect x="280" y="100" width="18" height="16" rx="2" className="journey-window" />
      <path d="M289 100 v16 M280 108 h18" className="journey-window-frame" />
      <rect x="314" y="104" width="20" height="30" rx="3" className="journey-door" />
      <circle cx="330" cy="121" r="1.4" className="journey-door-knob" />
      {decoration}
    </g>
  )
}

/** Snow, petals, leaves or rain falling over the whole picture. */
function Weather({ kind }: { kind: JourneyWeather }) {
  if (kind === 'none') return null
  return (
    <g className={`journey-weather journey-weather-${kind}`}>
      {FALLING.map((item) => {
        const timing = {
          animationDelay: `${item.delay}s`,
          animationDuration: `${kind === 'rain' ? item.duration / 5 : item.duration}s`,
        }
        return kind === 'rain' ? (
          <path key={item.x} d={`M${item.x} -14 l-3 9`} style={timing} />
        ) : (
          <circle key={item.x} cx={item.x} cy="-6" r={kind === 'snow' ? 1.8 : 2.2} style={timing} />
        )
      })}
    </g>
  )
}

/** The message under the picture, in the cast's own words. */
function useJourneyMessage(look: JourneyLook, props: Omit<Props, 'look' | 'freshlyCompleted'>) {
  const { t } = useI18n()
  const left = Math.max(0, props.goal - props.count)
  if (props.completed) return t(`events.journey.${look}.arrived`)
  if (props.expired) return t(`events.journey.${look}.gone`)
  if (props.count === 0) return t(`events.journey.${look}.far`, { left })
  return t(`events.journey.${look}.coming`, { left })
}

export function JourneyScene({ look, count, goal, completed, expired, freshlyCompleted }: Props) {
  const cast = JOURNEY_CASTS[look]
  const { Rider, Gift } = cast
  const message = useJourneyMessage(look, { count, goal, completed, expired })
  const progress = flightProgress(count, goal)
  const rider = flightPoint(progress)
  const scale = FAR_SCALE + (NEAR_SCALE - FAR_SCALE) * progress
  const riderStyle = {
    transform: `translate(${rider.x.toFixed(1)}px, ${rider.y.toFixed(1)}px) scale(${scale.toFixed(3)})`,
  }
  // Step stars sit where the visitor will be after each sticker; the last one is the house itself
  const steps = Array.from({ length: Math.max(0, goal - 1) }, (_, index) => index + 1)
  const stepSize = goal > 20 ? 2.2 : goal > 10 ? 3 : 4
  const className = [
    'journey-scene',
    completed ? 'journey-scene-arrived' : '',
    expired && !completed ? 'journey-scene-gone' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <figure className={className} data-look={look}>
      <svg viewBox="0 0 360 150" aria-hidden="true" focusable="false">
        <circle cx="322" cy="26" r="11" className="journey-orb" />
        {SKY_STARS.map((star) => (
          <circle
            key={`${star.x}-${star.y}`}
            cx={star.x}
            cy={star.y}
            r={star.r}
            className="journey-sky-star"
          />
        ))}
        <path d="M0 128 Q90 112 180 126 T360 122 V150 H0 Z" className="journey-ground" />
        <House snowyRoof={cast.snowyRoof} decoration={cast.decoration} />
        <g className="journey-trail">
          {steps.map((step) => {
            const point = flightPoint(step / goal)
            return (
              <polygon
                key={step}
                points={trailStar(point.x, point.y + 6, stepSize)}
                className={step <= count ? 'journey-step journey-step-lit' : 'journey-step'}
              />
            )
          })}
        </g>
        {completed && (
          <g className={freshlyCompleted ? 'journey-gift journey-gift-fresh' : 'journey-gift'}>
            <Gift />
            <g className="journey-sparkles">
              <polygon points={trailStar(282, 108, 4)} />
              <polygon points={trailStar(318, 104, 5)} />
              <polygon points={trailStar(300, 96, 3.5)} />
            </g>
          </g>
        )}
        <g className="journey-rider" style={riderStyle}>
          {/* Turning round and going home happens here, on top of the place on the path */}
          <g className="journey-leaving">
            <g className="journey-bob">
              <Rider arrived={completed} />
            </g>
          </g>
        </g>
        <Weather kind={cast.weather} />
      </svg>
      <figcaption className="journey-message">{message}</figcaption>
    </figure>
  )
}
