import { describe, expect, test } from 'bun:test'
import { bearingBetween, cardinalDirection, nearestRouteIndex, remainingRoute, signedBearingDifference } from '@/lib/smart-navigation'

describe('EKSU Smart Navigation geometry', () => {
  test('maps the four cardinal points correctly', () => {
    expect(cardinalDirection(0)).toBe('N')
    expect(cardinalDirection(90)).toBe('E')
    expect(cardinalDirection(180)).toBe('S')
    expect(cardinalDirection(270)).toBe('W')
  })

  test('calculates compass bearings and signed turn direction', () => {
    expect(Math.round(bearingBetween({ lat: 7, lng: 5 }, { lat: 8, lng: 5 }))).toBe(0)
    expect(Math.round(bearingBetween({ lat: 7, lng: 5 }, { lat: 7, lng: 6 }))).toBe(90)
    expect(signedBearingDifference(90, 0)).toBe(90)
    expect(signedBearingDifference(270, 0)).toBe(-90)
  })

  test('keeps route progress from moving backwards after GPS jitter', () => {
    const route: [number, number][] = [[7, 5], [7, 5.001], [7, 5.002]]
    expect(nearestRouteIndex({ lat: 7, lng: 5.0019 }, route, 0)).toBe(2)
    expect(nearestRouteIndex({ lat: 7, lng: 5.0001 }, route, 2)).toBe(2)
  })

  test('draws only the remaining route from the live GPS position', () => {
    const route: [number, number][] = [[7, 5], [7, 5.001], [7, 5.002]]
    expect(remainingRoute(route, 1, { lat: 7.00001, lng: 5.0011 })).toEqual([
      [7.00001, 5.0011],
      [7, 5.002],
    ])
  })
})
