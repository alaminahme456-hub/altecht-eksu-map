import { haversineMeters } from '@/lib/geo'

export function normalizeBearing(value: number): number {
  return ((value % 360) + 360) % 360
}

export function signedBearingDifference(target: number, heading: number): number {
  const value = normalizeBearing(target - heading)
  return value > 180 ? value - 360 : value
}

export function bearingBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (value: number) => value * Math.PI / 180
  const toDeg = (value: number) => value * 180 / Math.PI
  const dLng = toRad(b.lng - a.lng)
  const y = Math.sin(dLng) * Math.cos(toRad(b.lat))
  const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(dLng)
  return normalizeBearing(toDeg(Math.atan2(y, x)))
}

export function cardinalDirection(heading: number): string {
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(normalizeBearing(heading) / 45) % 8]
}

/** Find the closest route vertex without allowing GPS jitter to move progress backwards. */
export function nearestRouteIndex(
  point: { lat: number; lng: number },
  route: [number, number][],
  previousIndex = 0
): number {
  if (!route.length) return 0
  let bestIndex = Math.max(0, Math.min(previousIndex, route.length - 1))
  let bestDistance = Infinity
  const start = Math.max(0, bestIndex - 2)
  for (let i = start; i < route.length; i++) {
    const distance = haversineMeters(point.lat, point.lng, route[i][0], route[i][1])
    if (distance < bestDistance) {
      bestDistance = distance
      bestIndex = i
    }
  }
  if (bestDistance > 35) return previousIndex
  return Math.max(previousIndex, bestIndex)
}

/** Return a route tail whose first point is the user's latest GPS position. */
export function remainingRoute(
  route: [number, number][],
  index: number,
  current: { lat: number; lng: number }
): [number, number][] {
  if (route.length < 2) return route
  const tail = route.slice(Math.min(index + 1, route.length - 1))
  return [[current.lat, current.lng], ...tail]
}
