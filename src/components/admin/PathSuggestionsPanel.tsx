'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Loader2, Check, X, Route, RefreshCw } from 'lucide-react'

type Suggestion = {
  id: string
  coordinates: [number, number][]
  submissionCount: number
  createdAt: string
}

export default function PathSuggestionsPanel() {
  const [items, setItems] = useState<Suggestion[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/path-suggestions', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not load path suggestions.')
      setItems(data.suggestions ?? [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load path suggestions.')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  const decide = async (id: string, decision: 'approve' | 'reject') => {
    setBusy(id)
    setError(null)
    setNotice(null)
    try {
      const response = await fetch('/api/path-suggestions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, decision }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not update suggestion.')
      setNotice(decision === 'approve' ? 'Path approved and added to the official campus map.' : 'Path suggestion rejected.')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update suggestion.')
    } finally { setBusy(null) }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Community path suggestions</h2>
          <p className="text-xs text-muted-foreground">Anonymous GPS deviations collected during active navigation appear here for review. Nothing becomes an official route until you approve it.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh</Button>
      </div>
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
      {loading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /></div> :
        items.length === 0 ? <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">No pending path suggestions yet.</div> :
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <article key={item.id} className="rounded-xl border bg-card p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold"><Route className="h-4 w-4" /> Candidate footpath</p>
                <Badge variant="secondary">{item.submissionCount} submission{item.submissionCount === 1 ? '' : 's'}</Badge>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{item.coordinates.length} GPS points · Submitted {new Date(item.createdAt).toLocaleDateString()}</p>
              <p className="mt-1 break-all font-mono text-[10px] text-muted-foreground">Start {item.coordinates[0]?.[0]?.toFixed(5)}, {item.coordinates[0]?.[1]?.toFixed(5)} · End {item.coordinates[item.coordinates.length - 1]?.[0]?.toFixed(5)}, {item.coordinates[item.coordinates.length - 1]?.[1]?.toFixed(5)}</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" onClick={() => void decide(item.id, 'approve')} disabled={busy !== null}><Check className="mr-1 h-3.5 w-3.5" /> Approve route</Button>
                <Button size="sm" variant="outline" onClick={() => void decide(item.id, 'reject')} disabled={busy !== null}><X className="mr-1 h-3.5 w-3.5" /> Reject</Button>
              </div>
              {busy === item.id && <p className="mt-2 text-xs text-muted-foreground">Saving review…</p>}
            </article>
          ))}
        </div>
      }
    </section>
  )
}
