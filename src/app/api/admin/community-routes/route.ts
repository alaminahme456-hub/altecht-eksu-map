import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { isAdminRequest } from '@/lib/auth'

export const runtime = 'nodejs'

export async function GET() {
  if (!(await isAdminRequest())) return NextResponse.json({ error: 'Administrator access required' }, { status: 401 })
  try {
    const observations = await db.communityRouteObservation.findMany({ where: { status: 'pending' } })
    const groups = new Map<string, any[]>()
    for (const item of observations) {
      const list = groups.get(item.routeKey) ?? []
      list.push(item)
      groups.set(item.routeKey, list)
    }
    const routes = Array.from(groups.entries()).map(([routeKey, items]) => {
      const latest = items.sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)))[0]
      return {
        routeKey,
        contributors: new Set(items.map((item) => item.contributorHash)).size,
        observations: items.length,
        points: latest.points,
        distance: Number(latest.distance) || 0,
        submittedAt: latest.submittedAt,
      }
    }).sort((a, b) => b.contributors - a.contributors || b.submittedAt.localeCompare(a.submittedAt))
    return NextResponse.json({ routes })
  } catch (error) {
    console.error('[GET /api/admin/community-routes]', error)
    return NextResponse.json({ error: 'Could not load community route suggestions. Apply the latest Supabase migration first.' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: 'Administrator access required' }, { status: 401 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const { routeKey, action } = body as { routeKey?: unknown; action?: unknown }
  if (typeof routeKey !== 'string' || !/^[a-f0-9]{32}$/.test(routeKey) || !['approve', 'reject'].includes(String(action))) {
    return NextResponse.json({ error: 'Choose a valid route and action.' }, { status: 422 })
  }
  try {
    const observations = await db.communityRouteObservation.findMany({ where: { routeKey, status: 'pending' } })
    const contributors = new Set(observations.map((item) => item.contributorHash)).size
    if (!observations.length) return NextResponse.json({ error: 'This suggestion is no longer pending.' }, { status: 404 })

    if (action === 'approve') {
      if (contributors < 2) return NextResponse.json({ error: 'At least two different student sessions must report this path before approval.' }, { status: 409 })
      const points = observations[0].points as [number, number][]
      if (!Array.isArray(points) || points.length < 4) return NextResponse.json({ error: 'The route geometry is invalid.' }, { status: 422 })
      const lat = points.reduce((sum, point) => sum + point[0], 0) / points.length
      const lng = points.reduce((sum, point) => sum + point[1], 0) / points.length
      await db.location.create({ data: {
        name: `Community pathway ${routeKey.slice(0, 6).toUpperCase()}`,
        category: 'Roads and pathways',
        description: `Suggested by ${contributors} anonymous campus sessions and approved by an administrator.`,
        lat, lng, geometryType: 'polyline',
        coordinates: JSON.stringify(points.map(([pointLat, pointLng]) => [pointLng, pointLat])),
        status: 'verified', source: 'admin', externalId: null,
      } })
      await db.communityRouteObservation.updateMany({ where: { routeKey, status: 'pending' }, data: { status: 'approved' } })
      return NextResponse.json({ ok: true, message: 'Path approved and added to EKSU Map.' })
    }

    await db.communityRouteObservation.updateMany({ where: { routeKey, status: 'pending' }, data: { status: 'rejected' } })
    return NextResponse.json({ ok: true, message: 'Route suggestion rejected.' })
  } catch (error) {
    console.error('[PATCH /api/admin/community-routes]', error)
    return NextResponse.json({ error: 'Could not update this route suggestion.' }, { status: 500 })
  }
}
