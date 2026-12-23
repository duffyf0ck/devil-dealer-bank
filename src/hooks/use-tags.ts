'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { Tag } from '@/types'

async function request<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error((data as { error?: string } | null)?.error ?? `Sunucu ${res.status} döndürdü`)
  return data as T
}

const byName = (a: Tag, b: Tag) => a.tag_name.localeCompare(b.tag_name, 'tr')
const reason = (err: unknown) => (err instanceof Error ? err.message : 'Bağlantı kurulamadı')

export function useTags() {
  const [tags, setTags] = useState<Tag[]>([])

  useEffect(() => {
    let alive = true
    request<Tag[]>('/api/tags', 'GET')
      .then(data => { if (alive && Array.isArray(data)) setTags([...data].sort(byName)) })
      .catch(err => toast.error('Etiketler yüklenemedi', { description: reason(err) }))
    return () => { alive = false }
  }, [])

  const createTag = useCallback(async (name: string): Promise<Tag | null> => {
    try {
      const tag = await request<Tag>('/api/tags', 'POST', { tag_name: name.trim() })
      setTags(prev => [...prev, tag].sort(byName))
      return tag
    } catch (err) {
      toast.error('Etiket eklenemedi', { description: reason(err) })
      return null
    }
  }, [])

  const renameTag = useCallback(async (id: string, name: string): Promise<boolean> => {
    try {
      const tag = await request<Tag>(`/api/tags/${id}`, 'PATCH', { tag_name: name.trim() })
      setTags(prev => prev.map(t => (t.id === id ? tag : t)).sort(byName))
      return true
    } catch (err) {
      toast.error('Etiket değiştirilemedi', { description: reason(err) })
      return false
    }
  }, [])

  const deleteTag = useCallback(async (id: string): Promise<boolean> => {
    try {
      await request(`/api/tags/${id}`, 'DELETE')
      setTags(prev => prev.filter(t => t.id !== id))
      return true
    } catch (err) {
      toast.error('Etiket silinemedi', { description: reason(err) })
      return false
    }
  }, [])

  return { tags, createTag, renameTag, deleteTag }
}
