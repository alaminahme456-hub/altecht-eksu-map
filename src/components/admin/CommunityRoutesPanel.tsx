'use client'

import { useCallback, useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Loader2, RefreshCw, Route, ShieldCheck, Trash2 } from 'lucide-react'
import { formatDistance } from '@/lib/geo'

type Proposal = {
  routeKey: string
  contributors: number
  observations: number
  points: [number, number][]
  distance: number
  submittedAt: string
}

export default function CommunityRoutesPanel() {
  const [routes, setRoutes] = useState<Proposal[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/community-routes', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not load route suggestions.')
      setRoutes(data.routes ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load route suggestions.')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  const review = async (routeKey: string, action: 'approve' | 'reject') => {
    setBusy(routeKey)
    setError(null)
    setNotice(null)
    try {
      const response = await fetch('/api/admin/community-routes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routeKey, action }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not review this route.')
      setNotice(data.message)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not review this route.')
    } finally { setBusy(null) }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Community-discovered pathways</h2>
          <p className="text-xs text-muted-foreground">Anonymous off-route traces submitted with consent. Approve a path only after at least two different student sessions report it and you have verified that it is a public walkway.</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-1.5 h-3.5 w-3.5" />Refresh</Button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {loading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /></div> :
        routes.length === 0 ? <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">No pending route suggestions yet. When students opt in and walk an unmapped path, suggestions will appear here.</div> :
        <div className="grid gap-3 md:grid-cols-2">
          {routes.map((route) => (
            <article key={route.routeKey} className="rounded-xl border bg-card p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2"><span className="rounded-lg bg-muted p-2"><Route className="h-4 w-4" /></span><div><p className="text-sm font-semibold">Suggested campus path</p><p className="text-[10px] text-muted-foreground">ID {route.routeKey.slice(0, 8)}</p></div></div>
                <Badge variant={route.contributors >= 2 ? 'default' : 'outline'}>{route.contributors} student sessions</Badge>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-muted/60 p-2"><p className="text-muted-foreground">Approx. length</p><p className="font-semibold">{formatDistance(route.distance)}</p></div>
                <div className="rounded-lg bg-muted/60 p-2"><p className="text-muted-foreground">GPS points</p><p className="font-semibold">{route.points?.length ?? 0}</p></div>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-1 text-[10px] text-muted-foreground"><p>Start: {route.points[0]?.[0]?.toFixed(6)}, {route.points[0]?.[1]?.toFixed(6)}</p><p>End: {route.points[route.points.length - 1]?.[0]?.toFixed(6)}, {route.points[route.points.length - 1]?.[1]?.toFixed(6)}</p></div>
              <p className="mt-2 text-[10px] text-muted-foreground">Last submitted {new Date(route.submittedAt).toLocaleString()}</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" className="flex-1" disabled={busy !== null || route.contributors < 2} onClick={() => void review(route.routeKey, 'approve')}><ShieldCheck className="mr-1.5 h-3.5 w-3.5" />Approve path</Button>
                <Button size="sm" variant="outline" className="text-red-700" disabled={busy !== null} onClick={() => void review(route.routeKey, 'reject')}><Trash2 className="mr-1.5 h-3.5 w-3.5" />Reject</Button>
              </div>
            </article>
          ))}
        </div>}
    </section>
  )
}
