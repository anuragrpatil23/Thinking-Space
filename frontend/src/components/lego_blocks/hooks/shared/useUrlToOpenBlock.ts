// The address a web page document opens: the one given, or the one in a `.url` file.
import { useEffect, useState } from 'react'
import { readUrlShortcutOrch } from '@/services/orchestrators/urlShortcutOrch'

export function useUrlToOpenBlock(path: string | undefined, directUrl: string | undefined) {
  const [url, setUrl] = useState<string | null>(directUrl ?? null)
  const [loading, setLoading] = useState(!directUrl)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (directUrl) {
      setUrl(directUrl)
      setLoading(false)
      setError(null)
      return
    }
    if (!path) {
      setError('No file path or URL provided')
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    readUrlShortcutOrch(path)
      .then(result => {
        if (!cancelled) {
          setUrl(result.url)
          setLoading(false)
        }
      })
      .catch(err => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to read .url file')
          setLoading(false)
        }
      })
    return () => { cancelled = true }
  }, [path, directUrl])

  return { url, loading, error }
}
