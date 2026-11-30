import { haversineMeters } from '@/lib/geo'

export type LatLng = [number, number]

const toMeters = (lat: number, lng: number, originLat: number, originLng: number) => ({
  x: (lng - originLng) * 111320 * Math.cos((originLat * Math.PI) / 180),
  y: (lat - originLat) * 110540,
})

/** Returns the closest point on the route and the index of its next vertex. */
export function projectOntoRoute(point: { lat: number; lng: number }, route: LatLng[]) {
  if (route.length < 2) return null
  let bestDistance = Infinity
  let bestIndex = 1
  let bestPoint: LatLng = route[0]
  for (let i = 1; i < route.length; i++) {
    const a = toMeters(route[i - 1][0], route[i - 1][1], point.lat, point.lng)
    const b = toMeters(route[i][0], route[i][1], point.lat, point.lng)
    const dx = b.x - a.x
    const dy = b.y - a.y
    const t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1)))
    const x = a.x + t * dx
    const y = a.y + t * dy
    const distance = Math.hypot(x, y)
    if (distance < bestDistance) {
      bestDistance = distance
      bestIndex = i
      bestPoint = [
        point.lat + y / 110540,
        point.lng + x / (111320 * Math.cos((point.lat * Math.PI) / 180)),
      ]
    }
  }
  return { distance: bestDistance, nextIndex: bestIndex, point: bestPoint }
}

/** Removes the travelled route while retaining a connected line from the current GPS fix. */
export function remainingRoute(point: { lat: number; lng: number }, route: LatLng[]) {
  const projection = projectOntoRoute(point, route)
  if (!projection) return route
  return [ [point.lat, point.lng] as LatLng, ...route.slice(projection.nextIndex) ]
}

export function bearingDegrees(from: { lat: number; lng: number }, to: { lat: number; lng: number }) {
  const rad = Math.PI / 180
  const y = Math.sin((to.lng - from.lng) * rad) * Math.cos(to.lat * rad)
  const x = Math.cos(from.lat * rad) * Math.sin(to.lat * rad) -
    Math.sin(from.lat * rad) * Math.cos(to.lat * rad) * Math.cos((to.lng - from.lng) * rad)
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360
}

export function turnDelta(fromBearing: number, toBearing: number) {
  return ((toBearing - fromBearing + 540) % 360) - 180
}

export function cardinalDirection(bearing: number) {
  return ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'][
    Math.round(bearing / 45) % 8
  ]
}

export function distanceAlongRoute(route: LatLng[]) {
  let total = 0
  for (let i = 1; i < route.length; i++) {
    total += haversineMeters(route[i - 1][0], route[i - 1][1], route[i][0], route[i][1])
  }
  return total
}
