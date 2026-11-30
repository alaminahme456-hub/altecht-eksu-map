import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { db } from '@/lib/db'
import { CAMPUS_BBOX, haversineMeters, isValidLatLng } from '@/lib/geo'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'Invalid route submission.' }, { status: 400 })
  }

  const payload = body as { points?: unknown; sessionToken?: unknown; consent?: unknown }
  if (payload.consent !== true || typeof payload.sessionToken !== 'string' || payload.sessionToken.length < 20 || payload.sessionToken.length > 160) {
    return NextResponse.json({ error: 'Explicit route-sharing consent is required.' }, { status: 400 })
  }
  if (!Array.isArray(payload.points) || payload.points.length < 4 || payload.points.length > 100) {
    return NextResponse.json({ error: 'A route needs between 4 and 100 GPS points.' }, { status: 422 })
  }

  const points: [number, number][] = []
  for (const value of payload.points) {
    if (!Array.isArray(value) || value.length !== 2) return NextResponse.json({ error: 'Invalid GPS point.' }, { status: 422 })
    const lat = Number(value[0])
    const lng = Number(value[1])
    if (!isValidLatLng(lat, lng) || lat < CAMPUS_BBOX.minLat || lat > CAMPUS_BBOX.maxLat || lng < CAMPUS_BBOX.minLng || lng > CAMPUS_BBOX.maxLng) {
      return NextResponse.json({ error: 'Only routes within the EKSU campus survey area can be submitted.' }, { status: 422 })
    }
    const previous = points[points.length - 1]
    if (!previous || haversineMeters(previous[0], previous[1], lat, lng) >= 3) points.push([lat, lng])
  }
  if (points.length < 4) return NextResponse.json({ error: 'The submitted movement was too short to review.' }, { status: 422 })

  let distance = 0
  for (let i = 1; i < points.length; i++) distance += haversineMeters(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1])
  if (distance < 20 || distance > 1800) return NextResponse.json({ error: 'The route length is outside the review limits.' }, { status: 422 })

  const cell = (point: [number, number]) => `${point[0].toFixed(4)},${point[1].toFixed(4)}`
  const ends = [cell(points[0]), cell(points[points.length - 1])].sort()
  const routeKey = createHash('sha256').update(ends.join('|')).digest('hex').slice(0, 32)
  const contributorHash = createHash('sha256').update(payload.sessionToken).digest('hex')

  try {
    await db.communityRouteObservation.create({
      routeKey,
      contributorHash,
      points,
      distance,
      status: 'pending',
      submittedAt: new Date().toISOString(),
    })
    return NextResponse.json({ ok: true, message: 'Thanks. Your anonymous route suggestion was sent for review.' }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message.includes('duplicate') || message.includes('23505') || message.includes('409')) {
      return NextResponse.json({ ok: true, duplicate: true, message: 'This browser has already contributed this route.' })
    }
    console.error('[POST /api/community/routes]', error)
    return NextResponse.json({ error: 'The route suggestion could not be saved.' }, { status: 500 })
  }
}
