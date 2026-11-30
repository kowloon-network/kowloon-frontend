// AdminLogsPage — live tail of the server log file for tester bug reporting.

import { useState, useEffect, useRef, useCallback } from 'react'
import { Copy, Check, RefreshCw, Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useClient } from '../../hooks/useClient'
import Spinner from '../../components/ui/Spinner'

const TAIL_OPTIONS  = [50, 100, 200, 500, 1000]
// Labels: admin.logs.levels.<value>
const LEVEL_OPTIONS = ['all', 'error', 'warn', 'info']
const REFRESH_OPTIONS = [0, 5000, 10000, 30000]

function lineColor(line) {
  const u = line.toUpperCase()
  if (u.includes(' ERROR:')) return 'text-error'
  if (u.includes(' WARN:'))  return 'text-warning'
  if (u.includes(' DEBUG:')) return 'text-neutral-content/30'
  return 'text-neutral-content/80'
}

export default function AdminLogsPage() {
  const { t } = useTranslation()
  const client = useClient()
  const [lines,   setLines]   = useState([])
  const [loading, setLoading] = useState(true)
  const [warning, setWarning] = useState(null)
  const [error,   setError]   = useState(null)
  const [tail,    setTail]    = useState(200)
  const [level,   setLevel]   = useState('all')
  const [refresh, setRefresh] = useState(5000)
  const [copied,  setCopied]  = useState(false)
  const [denied,  setDenied]  = useState(false)
  const scrollRef = useRef(null)
  const pollRef   = useRef(null)

  const load = useCallback(async (isManual = false) => {
    if (!client) return
    if (isManual) setLoading(true)
    setError(null)
    try {
      const res = await client.admin.getLogs({ tail, level })
      setLines(res?.lines ?? [])
      setWarning(res?.warning ?? null)
    } catch (err) {
      if (err?.statusCode === 403) { setDenied(true); return }
      setError(err?.message || t('admin.logs.failedLoad'))
    } finally {
      if (isManual) setLoading(false)
      else setLoading(false)
    }
  }, [client, tail, level, t])

  // Initial load and when params change
  useEffect(() => { load(true) }, [load])

  // Auto-scroll to bottom on new lines
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [lines])

  // Auto-refresh
  useEffect(() => {
    clearInterval(pollRef.current)
    if (refresh > 0) {
      pollRef.current = setInterval(() => load(false), refresh)
    }
    return () => clearInterval(pollRef.current)
  }, [refresh, load])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { /* ignore */ }
  }

  const handleDownload = () => {
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `kowloon-logs-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  if (denied) return (
    <div className="py-16 text-center">
      <p className="font-display text-3xl tracking-wide">{t('admin.accessDenied')}</p>
    </div>
  )

  return (
    <div className="flex flex-col gap-4 h-full">

      <div className="flex items-baseline justify-between border-b-2 border-base-300 pb-4">
        <h1 className="font-display text-5xl tracking-wide">{t('admin.logs.title')}</h1>
        <p className="font-ui text-xs uppercase tracking-widest text-base-content/40">
          {t('admin.logs.lines', { count: lines.length })}
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">

        {/* Tail size */}
        <div className="flex items-center gap-2">
          <label htmlFor="logs-tail" className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('admin.logs.last')}</label>
          <select id="logs-tail" value={tail} onChange={(e) => setTail(Number(e.target.value))}
            className="border border-base-300 bg-base-100 px-2 py-1 font-ui text-xs outline-none focus:border-primary">
            {TAIL_OPTIONS.map((n) => (
              <option key={n} value={n}>{t('admin.logs.lines', { count: n })}</option>
            ))}
          </select>
        </div>

        {/* Level filter */}
        <div className="flex items-center gap-2">
          <label htmlFor="logs-level" className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('admin.logs.level')}</label>
          <select id="logs-level" value={level} onChange={(e) => setLevel(e.target.value)}
            className="border border-base-300 bg-base-100 px-2 py-1 font-ui text-xs outline-none focus:border-primary">
            {LEVEL_OPTIONS.map((v) => (
              <option key={v} value={v}>{t(`admin.logs.levels.${v}`)}</option>
            ))}
          </select>
        </div>

        {/* Auto-refresh */}
        <div className="flex items-center gap-2">
          <label htmlFor="logs-refresh" className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('admin.refresh')}</label>
          <select id="logs-refresh" value={refresh} onChange={(e) => setRefresh(Number(e.target.value))}
            className="border border-base-300 bg-base-100 px-2 py-1 font-ui text-xs outline-none focus:border-primary">
            {REFRESH_OPTIONS.map((v) => (
              <option key={v} value={v}>{v ? t('admin.logs.seconds', { n: v / 1000 }) : t('admin.logs.off')}</option>
            ))}
          </select>
        </div>

        <div className="ms-auto flex items-center gap-2">
          <button type="button" onClick={() => load(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 font-ui text-xs uppercase tracking-widest border border-base-300 hover:border-primary text-base-content/60 hover:text-base-content transition-colors">
            <RefreshCw size={12} aria-hidden="true" />
            {t('admin.refresh')}
          </button>
          <button type="button" onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 font-ui text-xs uppercase tracking-widest border border-base-300 hover:border-primary text-base-content/60 hover:text-base-content transition-colors">
            {copied ? <Check size={12} aria-hidden="true" className="text-success" /> : <Copy size={12} aria-hidden="true" />}
            {copied ? t('admin.copied') : t('common.copy')}
          </button>
          <button type="button" onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 font-ui text-xs uppercase tracking-widest border border-base-300 hover:border-primary text-base-content/60 hover:text-base-content transition-colors">
            <Download size={12} aria-hidden="true" />
            {t('admin.download')}
          </button>
        </div>
      </div>

      {warning && (
        <p className="font-ui text-xs text-warning uppercase tracking-widest">{warning}</p>
      )}
      {error && (
        <p role="alert" className="font-ui text-xs text-error">{error}</p>
      )}

      {/* Log output */}
      <div
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label={t('admin.logs.output')}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
            e.preventDefault()
            const sel = window.getSelection()
            const range = document.createRange()
            range.selectNodeContents(e.currentTarget)
            sel.removeAllRanges()
            sel.addRange(range)
          }
        }}
        className="flex-1 bg-neutral text-neutral-content min-h-[60vh] max-h-[72vh] overflow-y-auto border-2 border-base-300 p-4 font-mono text-xs leading-relaxed outline-none"
        style={{ colorScheme: 'dark' }}
      >
        {loading ? (
          <Spinner />
        ) : lines.length === 0 ? (
          <p className="text-base-content/30 italic">{t('admin.logs.noEntries')}</p>
        ) : (
          lines.map((line, i) => (
            <div key={i} className={`whitespace-pre-wrap break-all ${lineColor(line)}`}>
              {line}
            </div>
          ))
        )}
      </div>

      <p className="font-ui text-xs text-base-content/30 uppercase tracking-widest">
        {refresh > 0
          ? t('admin.logs.footerEvery', { tail, n: refresh / 1000 })
          : t('admin.logs.footerOff', { tail })}
      </p>
    </div>
  )
}
