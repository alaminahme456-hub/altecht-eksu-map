import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { isAdminRequest } from '@/lib/auth'
import { EKSU_CAMPUS_CENTER, haversineMeters } from '@/lib/geo'

type Point = [number, number] // [latitude, longitude]

function lengthMeters(points: Point[]) {
  let total = 0
  for (let i = 1; i < points.length; i++) {
    total += haversineMeters(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1])
  }
  return total
}

function close(a: Point, b: Point) {
  return haversineMeters(a[0], a[1], b[0], b[1]) <= 30
}

export async function GET() {
  if (!(await isAdminRequest())) return NextResponse.json({ error: 'Administrator access required' }, { status: 401 })
  const suggestions = await db.pathSuggestion.findMany({ where: { status: 'pending' }, orderBy: [{ submissionCount: 'desc' }, { createdAt: 'asc' }] })
  return NextResponse.json({ suggestions: suggestions.map((s) => ({ ...s, coordinates: JSON.parse(s.coordinates) as Point[] })) })
}

// Anonymous geometry only. The client submits accurate off-route GPS segments only while active navigation is running; every suggestion remains pending until an administrator approves it.
export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }) }
  const points = (body as { coordinates?: unknown })?.coordinates
  if (!Array.isArray(points) || points.length < 4 || points.length > 500 ||
    !points.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
      p[0] >= -90 && p[0] <= 90 && p[1] >= -180 && p[1] <= 180)) {
    return NextResponse.json({ error: 'A valid path with at least four GPS points is required.' }, { status: 422 })
  }
  const coords = points as Point[]
  const length = lengthMeters(coords)
  if (length < 35 || length > 2500 || coords.some(([lat, lng]) => haversineMeters(lat, lng, EKSU_CAMPUS_CENTER.lat, EKSU_CAMPUS_CENTER.lng) > 1600)) {
    return NextResponse.json({ error: 'This path is outside the campus collection area or has an invalid length.' }, { status: 422 })
  }

  const candidates = await db.pathSuggestion.findMany({ where: { status: 'pending' } })
  const match = candidates.find((candidate) => {
    const saved = JSON.parse(candidate.coordinates) as Point[]
    if (saved.length < 2) return false
    return (close(saved[0], coords[0]) && close(saved[saved.length - 1], coords[coords.length - 1])) ||
      (close(saved[0], coords[coords.length - 1]) && close(saved[saved.length - 1], coords[0]))
  })
  if (match) {
    await db.pathSuggestion.update({ where: { id: match.id }, data: { submissionCount: { increment: 1 } } })
  } else {
    await db.pathSuggestion.create({ data: { coordinates: JSON.stringify(coords), status: 'pending' } })
  }
  return NextResponse.json({ accepted: true, message: 'Thanks. This path has been submitted for administrator review.' }, { status: 202 })
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: 'Administrator access required' }, { status: 401 })
  let body: { id?: string; decision?: string }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }) }
  if (!body.id || !['approve', 'reject'].includes(body.decision ?? '')) return NextResponse.json({ error: 'A suggestion ID and approve/reject decision are required.' }, { status: 422 })
  try {
    await db.$transaction(async (tx) => {
      const suggestion = await tx.pathSuggestion.findUnique({ where: { id: body.id } })
      if (!suggestion || suggestion.status !== 'pending') throw new Error('ALREADY_REVIEWED')

      // Claim the pending item inside the transaction so two admins cannot
      // approve it concurrently and create duplicate official pathways.
      const claimed = await tx.pathSuggestion.updateMany({
        where: { id: suggestion.id, status: 'pending' },
        data: { status: body.decision === 'reject' ? 'rejected' : 'approved' },
      })
      if (claimed.count !== 1) throw new Error('ALREADY_REVIEWED')

      if (body.decision === 'approve') {
        const points = JSON.parse(suggestion.coordinates) as Point[]
        const coordinates: [number, number][] = points.map(([lat, lng]) => [lng, lat])
        const middle = points[Math.floor(points.length / 2)]
        await tx.location.create({
          data: {
            name: `Community footpath (${suggestion.submissionCount} submission${suggestion.submissionCount === 1 ? '' : 's'})`,
            category: 'Roads and pathways',
            description: 'Community-observed path, reviewed and approved by an EKSU Map administrator.',
            lat: middle[0], lng: middle[1], geometryType: 'polyline',
            coordinates: JSON.stringify(coordinates), status: 'verified', source: 'admin',
          },
        })
      }
    })
    return NextResponse.json({ ok: true, decision: body.decision === 'approve' ? 'approved' : 'rejected' })
  } catch (error) {
    if (error instanceof Error && error.message === 'ALREADY_REVIEWED') {
      return NextResponse.json({ error: 'This path suggestion has already been reviewed.' }, { status: 409 })
    }
    console.error('[PATCH /api/path-suggestions] Review failed:', error)
    return NextResponse.json({ error: 'Could not save the path review.' }, { status: 500 })
  }
}
