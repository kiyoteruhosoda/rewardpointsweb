/**
 * Who comes, and what they bring, in each "someone is coming" look (task #1153, ADR-0066).
 *
 * One look per month of the year, January to December. Every rider faces right (or straight at
 * the viewer) with its origin at the bottom centre: the scene moves and scales that origin along
 * the path, so a sleigh sits on the ground at the end and a bird or a kite hovers above it. Every
 * gift is drawn around the door of the house (x ≈ 284–316, y 100–139).
 *
 * Elements that move with CSS (`journey-flap`, `journey-swim`, …) never carry a `transform`
 * attribute: a CSS transform would replace it.
 */
import type { ReactElement, ReactNode } from 'react'

import type { JourneyLook } from '../services/rewardEvents'

interface RiderProps {
  /** Has reached the house (the stickers are full). */
  arrived: boolean
}

export type JourneyWeather = 'snow' | 'petals' | 'rain' | 'leaves' | 'none'

export interface JourneyCast {
  Rider: (props: RiderProps) => ReactElement
  Gift: () => ReactElement
  /** Drawn on or beside the house (a wreath at Christmas, and so on). */
  decoration: ReactNode
  weather: JourneyWeather
  snowyRoof: boolean
}

/** Points of a five-pointed star of radius *size* centred at (x, y). */
export function trailStar(x: number, y: number, size: number): string {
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

/** Five round petals around a centre: plum, peach or cherry blossom depending on `kind`. */
function Blossom({ x, y, r, kind }: { x: number; y: number; r: number; kind: string }) {
  return (
    <g className={`journey-blossom journey-blossom-${kind}`}>
      {[0, 72, 144, 216, 288].map((angle) => {
        const rad = (angle * Math.PI) / 180
        return (
          <circle
            key={angle}
            cx={(x + r * Math.sin(rad)).toFixed(1)}
            cy={(y - r * Math.cos(rad)).toFixed(1)}
            r={r * 0.75}
          />
        )
      })}
      <circle cx={x} cy={y} r={r * 0.45} className="journey-blossom-heart" />
    </g>
  )
}

/** A branch at the door with blossoms of one kind (February, March and April). */
function BlossomBranch({ kind }: { kind: string }) {
  return (
    <g>
      <path
        d="M296 138 q2 -14 -4 -26 M294 124 q8 -4 12 -14 M293 118 q-6 -6 -6 -12"
        className="journey-branch"
      />
      <Blossom x={292} y={110} r={3.4} kind={kind} />
      <Blossom x={306} y={108} r={3.4} kind={kind} />
      <Blossom x={287} y={104} r={3} kind={kind} />
      <Blossom x={300} y={122} r={3} kind={kind} />
    </g>
  )
}

// --- January: a kite brings a spinning top ----------------------------------------------

function Kite() {
  return (
    <g className="journey-swim">
      <path d="M0 -16 q-8 10 -20 6 q-12 -4 -24 6" className="kite-tail" />
      <path d="M-14 -12 l-4 -5 l2 7 z M-30 -9 l-4 -5 l2 7 z" className="kite-bow" />
      <path d="M0 -72 L24 -44 L0 -16 L-24 -44 Z" className="kite-face" />
      <circle cx="0" cy="-44" r="10" className="kite-emblem" />
      <circle cx="0" cy="-44" r="4.5" className="kite-face" />
      <path d="M0 -72 V-16 M-24 -44 H24" className="kite-stick" />
    </g>
  )
}

function SpinningTop() {
  return (
    <g>
      <path d="M300 118 V110" className="top-stem" />
      <ellipse cx="300" cy="122" rx="13" ry="5" className="top-disc" />
      <path d="M287 122 Q300 146 313 122 Z" className="top-body" />
      <path d="M290 127 Q300 133 310 127" className="top-stripe" />
    </g>
  )
}

// --- February: the bush warbler brings a sprig of plum blossom ---------------------------

function Uguisu({ arrived }: RiderProps) {
  return (
    <g>
      <path d="M-14 -34 l-16 -3 l3 8 z" className="uguisu-body" />
      <ellipse cx="0" cy="-32" rx="16" ry="11" className="uguisu-body" />
      <ellipse cx="2" cy="-28" rx="10" ry="6" className="uguisu-belly" />
      <circle cx="14" cy="-41" r="8" className="uguisu-body" />
      <path d="M21 -43 l8 2 l-8 3 z" className="journey-beak" />
      <path d="M9 -45 q5 -3 10 0" className="uguisu-brow" />
      <circle cx="16" cy="-42" r="1.4" className="journey-eye" />
      <path d="M-10 -33 q10 -12 22 -4 q-12 6 -22 4 z" className="uguisu-wing journey-flap" />
      {!arrived && (
        <g>
          <path d="M27 -40 q8 4 14 14" className="journey-branch" />
          <Blossom x={36} y={-33} r={3} kind="plum" />
          <Blossom x={42} y={-25} r={2.6} kind="plum" />
        </g>
      )}
    </g>
  )
}

// --- March: a butterfly brings peach blossom for the dolls' festival -----------------

function Butterfly({ arrived }: RiderProps) {
  return (
    <g>
      <g className="journey-flutter">
        <ellipse cx="-11" cy="-46" rx="11" ry="9" className="butterfly-wing" />
        <ellipse cx="11" cy="-46" rx="11" ry="9" className="butterfly-wing" />
        <ellipse cx="-8" cy="-32" rx="7" ry="6" className="butterfly-wing" />
        <ellipse cx="8" cy="-32" rx="7" ry="6" className="butterfly-wing" />
        <circle cx="-12" cy="-47" r="3" className="butterfly-spot" />
        <circle cx="12" cy="-47" r="3" className="butterfly-spot" />
      </g>
      <path d="M0 -52 V-26" className="butterfly-body" />
      <path d="M0 -52 q-4 -8 -8 -10 M0 -52 q4 -8 8 -10" className="butterfly-feeler" />
      {!arrived && <Blossom x={0} y={-20} r={3} kind="peach" />}
    </g>
  )
}

// --- April: a swallow brings a sprig of cherry blossom ----------------------------------

function Swallow({ arrived }: RiderProps) {
  return (
    <g>
      <path d="M-14 -36 L-40 -46 L-26 -34 L-40 -24 Z" className="swallow-back" />
      <ellipse cx="-2" cy="-34" rx="16" ry="7" className="swallow-back" />
      <ellipse cx="2" cy="-31" rx="10" ry="3.5" className="swallow-belly" />
      <circle cx="14" cy="-37" r="6.5" className="swallow-back" />
      <circle cx="18" cy="-33.5" r="2.8" className="swallow-throat" />
      <path d="M20 -38 l6 1.5 l-6 1.5 z" className="journey-beak" />
      <circle cx="16" cy="-38.5" r="1.8" className="journey-eye-white" />
      <circle cx="16" cy="-38.5" r="1" className="journey-eye" />
      <path d="M-6 -36 q8 -20 30 -22 q-14 10 -30 22 z" className="swallow-back journey-flap" />
      {!arrived && (
        <g>
          <path d="M25 -37 q6 4 10 12" className="journey-branch" />
          <Blossom x={33} y={-30} r={3} kind="cherry" />
          <Blossom x={37} y={-22} r={2.6} kind="cherry" />
        </g>
      )}
    </g>
  )
}

// --- May: a carp streamer brings a samurai helmet ---------------------------------------

function Koinobori({ arrived }: RiderProps) {
  return (
    <g className={arrived ? 'journey-swim-fast' : 'journey-swim'}>
      <path
        d="M32 -40 Q20 -54 -16 -48 L-36 -58 L-30 -40 L-36 -22 L-16 -32 Q20 -26 32 -40 Z"
        className="koinobori-body"
      />
      <path
        d="M-14 -47 q4 7 0 14 M-4 -48 q6 8 0 16 M6 -49 q6 9 0 18 M16 -48 q5 8 0 14"
        className="koinobori-scale"
      />
      <circle cx="22" cy="-42" r="4.5" className="journey-eye-white" />
      <circle cx="23" cy="-42" r="2.2" className="journey-eye" />
      <circle cx="31" cy="-40" r="3" className="koinobori-mouth" />
    </g>
  )
}

function Kabuto() {
  return (
    <g>
      <path d="M300 116 L288 98 M300 116 L312 98" className="kabuto-horn" />
      <path d="M287 134 Q287 115 300 113 Q313 115 313 134 Z" className="kabuto-helmet" />
      <path d="M282 134 h36 l-5 5 h-26 z" className="kabuto-helmet" />
      <circle cx="300" cy="120" r="3" className="journey-gold" />
    </g>
  )
}

// --- June: a frog under an umbrella brings hydrangea --------------------------------

function Frog() {
  return (
    <g>
      <path
        d="M-28 -56 Q0 -86 28 -56 Q21 -61 14 -56 Q7 -61 0 -56 Q-7 -61 -14 -56 Q-21 -61 -28 -56 Z"
        className="frog-umbrella"
      />
      <path d="M0 -72 V-30" className="frog-handle" />
      <ellipse cx="0" cy="-22" rx="13" ry="10" className="frog-skin" />
      <circle cx="-6" cy="-31" r="4.5" className="frog-skin" />
      <circle cx="6" cy="-31" r="4.5" className="frog-skin" />
      <circle cx="-6" cy="-31.5" r="2.6" className="journey-eye-white" />
      <circle cx="6" cy="-31.5" r="2.6" className="journey-eye-white" />
      <circle cx="-5.5" cy="-31.5" r="1.3" className="journey-eye" />
      <circle cx="6.5" cy="-31.5" r="1.3" className="journey-eye" />
      <path d="M-5 -21 q5 4 10 0" className="frog-mouth" />
      <circle cx="-8" cy="-23" r="2" className="journey-cheek" />
      <circle cx="8" cy="-23" r="2" className="journey-cheek" />
      <path d="M7 -26 q4 -4 -6 -10" className="frog-arm" />
    </g>
  )
}

const HYDRANGEA_FLORETS = [
  [292, 116],
  [298, 112],
  [304, 115],
  [289, 122],
  [295, 120],
  [301, 121],
  [307, 121],
  [293, 127],
  [299, 126],
  [305, 127],
] as const

function Hydrangea() {
  return (
    <g>
      <ellipse cx="290" cy="133" rx="8" ry="4" className="journey-leaf" />
      <ellipse cx="310" cy="133" rx="8" ry="4" className="journey-leaf" />
      <path d="M300 138 V128" className="journey-stem" />
      {HYDRANGEA_FLORETS.map(([x, y], index) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="3.4"
          className={index % 3 === 0 ? 'hydrangea-floret-alt' : 'hydrangea-floret'}
        />
      ))}
    </g>
  )
}

// --- July: a shooting star brings Tanabata bamboo -----------------------------------

function ShootingStar() {
  return (
    <g>
      <path d="M8 -46 L-40 -62" className="star-tail star-tail-1" />
      <path d="M6 -40 L-34 -50" className="star-tail star-tail-2" />
      <path d="M8 -34 L-26 -38" className="star-tail star-tail-3" />
      <polygon points={trailStar(18, -40, 17)} className="star-body" />
      <circle cx="13" cy="-41" r="1.5" className="journey-eye" />
      <circle cx="22" cy="-41" r="1.5" className="journey-eye" />
      <path d="M14 -36 q4 3 8 0" className="star-mouth" />
    </g>
  )
}

function TanabataBamboo() {
  return (
    <g>
      <path d="M304 139 Q300 120 294 98" className="bamboo-stem" />
      <path
        d="M299 118 q8 -4 14 -2 M297 108 q-8 -4 -14 0 M302 128 q-8 -2 -12 2"
        className="bamboo-twig"
      />
      <ellipse cx="312" cy="115" rx="5" ry="2" className="journey-leaf" />
      <ellipse cx="284" cy="107" rx="5" ry="2" className="journey-leaf" />
      <ellipse cx="290" cy="129" rx="5" ry="2" className="journey-leaf" />
      <rect x="308" y="117" width="4" height="10" className="tanzaku-pink" />
      <rect x="286" y="109" width="4" height="10" className="tanzaku-blue" />
      <rect x="292" y="130" width="4" height="8" className="tanzaku-yellow" />
      <rect x="296" y="100" width="4" height="9" className="tanzaku-purple" />
    </g>
  )
}

// --- August: a rhinoceros beetle brings a watermelon --------------------------------

function Beetle() {
  return (
    <g>
      <path d="M-4 -38 q-10 -20 -30 -18 q14 10 30 18 z" className="beetle-wing journey-flap" />
      <path d="M-8 -22 l-6 8 M0 -21 l0 9 M8 -22 l6 8" className="beetle-leg" />
      <ellipse cx="0" cy="-30" rx="18" ry="11" className="beetle-shell" />
      <ellipse cx="-4" cy="-35" rx="8" ry="3" className="beetle-shine" />
      <ellipse cx="18" cy="-30" rx="7" ry="6" className="beetle-head" />
      <path d="M22 -32 Q32 -36 34 -50 M34 -50 l4 -3 M34 -50 l-3 -4" className="beetle-horn" />
    </g>
  )
}

function Watermelon() {
  return (
    <g>
      <path d="M287 136 A13 13 0 0 1 313 136 Z" className="melon-flesh" />
      <path d="M287 136 A13 13 0 0 1 313 136" className="melon-rind" />
      <ellipse cx="295" cy="131" rx="1" ry="1.6" className="journey-eye" />
      <ellipse cx="300" cy="128" rx="1" ry="1.6" className="journey-eye" />
      <ellipse cx="305" cy="131" rx="1" ry="1.6" className="journey-eye" />
    </g>
  )
}

// --- September: the moon rabbit brings moon-viewing dumplings -----------------------

function MoonRabbit() {
  return (
    <g className="journey-hop">
      <path d="M8 -42 q-5 -18 1 -21 q5 6 2 21 z" className="rabbit-fur" />
      <path d="M14 -42 q2 -18 8 -19 q3 8 -4 19 z" className="rabbit-fur" />
      <path d="M9 -45 q-2 -10 0 -13 M16 -45 q2 -10 4 -12" className="rabbit-ear-inner" />
      <circle cx="-15" cy="-25" r="4" className="rabbit-fur" />
      <ellipse cx="-2" cy="-24" rx="13" ry="11" className="rabbit-fur" />
      <circle cx="12" cy="-35" r="8" className="rabbit-fur" />
      <circle cx="15" cy="-36" r="1.4" className="journey-eye" />
      <circle cx="19.5" cy="-33" r="1.3" className="rabbit-nose" />
      <circle cx="12" cy="-31.5" r="1.8" className="journey-cheek" />
      <ellipse cx="4" cy="-14" rx="6" ry="2.5" className="rabbit-fur" />
    </g>
  )
}

function Dango() {
  return (
    <g>
      <path d="M286 139 h28 l-3 -6 h-22 z" className="dango-stand" />
      <circle cx="292" cy="128" r="4.5" className="dango" />
      <circle cx="300" cy="128" r="4.5" className="dango" />
      <circle cx="308" cy="128" r="4.5" className="dango" />
      <circle cx="296" cy="121" r="4.5" className="dango" />
      <circle cx="304" cy="121" r="4.5" className="dango" />
      <circle cx="300" cy="114" r="4.5" className="dango" />
    </g>
  )
}

// --- October: a friendly ghost brings sweets -------------------------------------------

function Ghost() {
  return (
    <g className="journey-float">
      <path
        d="M-14 -14 Q-16 -50 0 -54 Q16 -50 14 -22 L14 -14 Q10 -18 7 -14 Q3 -18 0 -14 Q-4 -18 -7 -14 Q-11 -18 -14 -14 Z"
        className="ghost-body"
      />
      <path d="M13 -30 q8 -2 9 -8 M-13 -30 q-7 2 -8 -4" className="ghost-arm" />
      <circle cx="3" cy="-38" r="1.8" className="journey-eye" />
      <circle cx="10" cy="-38" r="1.8" className="journey-eye" />
      <ellipse cx="6.5" cy="-31" rx="2" ry="2.4" className="ghost-mouth" />
      <circle cx="0" cy="-33" r="2" className="journey-cheek" />
      <circle cx="13" cy="-33" r="2" className="journey-cheek" />
    </g>
  )
}

function Sweets() {
  return (
    <g>
      <path d="M309 139 V116" className="lolly-stick" />
      <circle cx="309" cy="113" r="7" className="lolly" />
      <path d="M309 113 m-4 0 a4 4 0 1 1 4 4 a2 2 0 1 1 -2 -2" className="lolly-swirl" />
      <path d="M283 134 l4 -4 l0 8 z M299 134 l-4 -4 l0 8 z" className="candy-pink" />
      <ellipse cx="291" cy="134" rx="5" ry="4" className="candy-pink" />
      <path d="M290 125 l4 -4 l0 8 z M306 125 l-4 -4 l0 8 z" className="candy-green" />
      <ellipse cx="298" cy="125" rx="5" ry="4" className="candy-green" />
    </g>
  )
}

// --- November: a squirrel rides a falling leaf and brings acorns ---------------------

function Squirrel({ arrived }: RiderProps) {
  return (
    <g>
      <path d="M-34 -10 Q0 -26 34 -10 Q0 4 -34 -10 Z" className="squirrel-leaf" />
      <path d="M-30 -10 Q0 -14 30 -10" className="squirrel-leaf-vein" />
      <path
        d="M-12 -16 q-22 -6 -16 -30 q4 -12 16 -8 q-10 6 -4 18 q4 8 4 20 z"
        className="squirrel-fur"
      />
      <ellipse cx="2" cy="-22" rx="9" ry="10" className="squirrel-fur" />
      <ellipse cx="5" cy="-20" rx="5" ry="6" className="squirrel-belly" />
      <circle cx="10" cy="-35" r="7" className="squirrel-fur" />
      <path d="M6 -40 l1 -7 l4 5 z" className="squirrel-fur" />
      <circle cx="13" cy="-36" r="1.4" className="journey-eye" />
      <circle cx="17" cy="-33" r="1.1" className="journey-eye" />
      {!arrived && (
        <g>
          <ellipse cx="14" cy="-24" rx="3" ry="3.6" className="acorn-nut" />
          <path d="M11 -26 q3 -3 6 0 z" className="acorn-cap" />
        </g>
      )}
    </g>
  )
}

const ACORNS = [
  [290, 132],
  [300, 134],
  [310, 132],
  [295, 125],
  [305, 125],
] as const

function Acorns() {
  return (
    <g>
      {ACORNS.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <ellipse cx={x} cy={y} rx="4" ry="5" className="acorn-nut" />
          <path d={`M${x - 4.5} ${y - 3} q4.5 -5 9 0 z`} className="acorn-cap" />
          <path d={`M${x} ${y - 5} v-2.5`} className="journey-stem" />
        </g>
      ))}
    </g>
  )
}

// --- December: Santa in his sleigh brings a present -------------------------------------

function SantaRider({ arrived }: RiderProps) {
  return (
    <g>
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
      <circle cx="70" cy="-39.5" r="1" className="journey-eye" />
      <path d="M-30 -18 q-6 -20 6 -30 q5 -3 9 0 q10 12 2 30 z" className="santa-sack" />
      <path d="M-24 -46 q3 3 7 0" className="santa-sack-tie" />
      <circle cx="-2" cy="-30" r="11" className="santa-suit" />
      <circle cx="-1" cy="-46" r="7.5" className="journey-face" />
      <path d="M-8.5 -45 q7.5 16 15 0 q-1 4 -7.5 4 q-6.5 0 -7.5 -4 z" className="santa-beard" />
      <circle cx="1.5" cy="-48" r="1" className="journey-eye" />
      <path d="M-9 -50 q8 -16 17 -4 q-8 -5 -17 4 z" className="santa-hat" />
      <path d="M-9.5 -50.5 q8.5 -3 18 3" className="santa-hat-trim" />
      <circle cx="9.5" cy="-55" r="2.6" className="santa-hat-trim-fill" />
      {arrived ? (
        <path d="M6 -34 q8 -6 10 -16" className="santa-arm journey-wave" />
      ) : (
        <path d="M6 -32 q8 2 14 -6" className="santa-arm" />
      )}
      <path
        d="M-34 -22 h44 q14 0 12 -10 l6 0 q2 22 -18 22 h-38 q-8 0 -6 -12 z"
        className="santa-sleigh"
      />
      <path d="M-38 0 h58 q8 0 10 -6" className="santa-runner" />
    </g>
  )
}

function SantaPresent() {
  return (
    <g>
      <rect x="290" y="122" width="20" height="16" rx="2" className="santa-present-box" />
      <rect x="287" y="117" width="26" height="6" rx="1.5" className="santa-present-box" />
      <path d="M300 117 v21" className="santa-present-ribbon" />
      <path
        d="M300 117 q-9 -9 -10 -1 q2 3 10 1 q8 2 10 -1 q-1 -8 -10 1"
        className="santa-present-ribbon"
      />
    </g>
  )
}

// --- Decorations by the house ------------------------------------------------------------

const KADOMATSU = (
  <g>
    <path d="M340 134 V112 M344 134 V108 M348 134 V114" className="kadomatsu-bamboo" />
    <circle cx="344" cy="124" r="6" className="kadomatsu-pine" />
  </g>
)

const CARP_POLE = (
  <g>
    <path d="M352 134 V60" className="carp-pole" />
    <circle cx="352" cy="58" r="3" className="journey-gold" />
  </g>
)

const SUNFLOWER = (
  <g>
    <path d="M346 134 V104" className="journey-stem" />
    <circle cx="346" cy="100" r="7" className="sunflower-petals" />
    <circle cx="346" cy="100" r="3.5" className="sunflower-heart" />
  </g>
)

const PAMPAS = (
  <path
    d="M342 134 q-2 -14 -8 -24 M346 134 q0 -16 2 -28 M350 134 q2 -12 8 -20"
    className="pampas"
  />
)

const BAT = (
  <path
    d="M330 72 q4 -6 8 0 q2 -3 4 0 q2 -3 4 0 q4 -6 8 0 q-6 2 -12 6 q-6 -4 -12 -6 z"
    className="bat"
  />
)

const WREATH = <circle cx="324" cy="100" r="6" className="santa-wreath" />

function PlumBranch() {
  return <BlossomBranch kind="plum" />
}

function PeachBranch() {
  return <BlossomBranch kind="peach" />
}

function CherryBranch() {
  return <BlossomBranch kind="cherry" />
}

/** In month order, January first. */
export const JOURNEY_CASTS: Record<JourneyLook, JourneyCast> = {
  tako: { Rider: Kite, Gift: SpinningTop, decoration: KADOMATSU, weather: 'none', snowyRoof: true },
  uguisu: {
    Rider: Uguisu,
    Gift: PlumBranch,
    decoration: null,
    weather: 'petals',
    snowyRoof: false,
  },
  chouchou: {
    Rider: Butterfly,
    Gift: PeachBranch,
    decoration: null,
    weather: 'petals',
    snowyRoof: false,
  },
  tsubame: {
    Rider: Swallow,
    Gift: CherryBranch,
    decoration: null,
    weather: 'petals',
    snowyRoof: false,
  },
  koinobori: {
    Rider: Koinobori,
    Gift: Kabuto,
    decoration: CARP_POLE,
    weather: 'none',
    snowyRoof: false,
  },
  kaeru: { Rider: Frog, Gift: Hydrangea, decoration: null, weather: 'rain', snowyRoof: false },
  nagareboshi: {
    Rider: ShootingStar,
    Gift: TanabataBamboo,
    decoration: null,
    weather: 'none',
    snowyRoof: false,
  },
  kabutomushi: {
    Rider: Beetle,
    Gift: Watermelon,
    decoration: SUNFLOWER,
    weather: 'none',
    snowyRoof: false,
  },
  tsukiusagi: {
    Rider: MoonRabbit,
    Gift: Dango,
    decoration: PAMPAS,
    weather: 'none',
    snowyRoof: false,
  },
  obake: { Rider: Ghost, Gift: Sweets, decoration: BAT, weather: 'none', snowyRoof: false },
  risu: { Rider: Squirrel, Gift: Acorns, decoration: null, weather: 'leaves', snowyRoof: false },
  santa: {
    Rider: SantaRider,
    Gift: SantaPresent,
    decoration: WREATH,
    weather: 'snow',
    snowyRoof: true,
  },
}
