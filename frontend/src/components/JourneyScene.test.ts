import { describe, expect, it } from 'vitest'

import { flightPoint, flightProgress } from './JourneyScene'

describe('flightProgress', () => {
  it('is the share of stickers stuck', () => {
    expect(flightProgress(0, 10)).toBe(0)
    expect(flightProgress(3, 10)).toBeCloseTo(0.3)
    expect(flightProgress(10, 10)).toBe(1)
  })

  it('stays within the path', () => {
    expect(flightProgress(12, 10)).toBe(1)
    expect(flightProgress(-1, 10)).toBe(0)
    expect(flightProgress(1, 0)).toBe(0)
  })
})

describe('flightPoint', () => {
  it('starts far away at the top left and ends in front of the house', () => {
    const start = flightPoint(0)
    const end = flightPoint(1)

    expect(start.x).toBeLessThan(end.x)
    expect(start.y).toBeLessThan(end.y)
  })

  it('moves Santa to the right with every step', () => {
    const xs = [0, 0.25, 0.5, 0.75, 1].map((t) => flightPoint(t).x)

    expect([...xs].sort((a, b) => a - b)).toEqual(xs)
  })
})
