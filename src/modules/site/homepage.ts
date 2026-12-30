// 首页卡片展示辅助：日期格式化、状态徽章与首页可见性。

export function formatDutyDate(isoDate?: string): string {
  if (!isoDate) return ''
  const ms = Date.parse(isoDate)
  if (Number.isNaN(ms)) return ''
  const d = new Date(ms + 8 * 3600_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getUTCFullYear() % 100)}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

export function dutyStatusBadge(status?: string): { label: string; tone: 'updating' } | null {
  if (status === 'updating' || status === 'draft') {
    return { label: '更新中', tone: 'updating' }
  }
  return null
}

export function isHomepageVisible(duty: { homepage?: boolean }): boolean {
  return duty.homepage !== false
}
