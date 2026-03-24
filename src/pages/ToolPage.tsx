import { Check, Copy, Lock, RefreshCw, Shuffle, Unlock, Upload } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ShareModal, isShareDismissed } from '@/components/ShareModal'
import { PageHeader } from '@/pages/PageHeader'

type HarmonyMode =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'splitComplementary'
  | 'monochromatic'
  | 'random'

type ColorFormat = 'hex' | 'rgb' | 'hsl'

interface PaletteColor {
  hex: string
  locked: boolean
}

function hexToHsl(hex: string): [number, number, number] {
  const r = Number.parseInt(hex.slice(1, 3), 16) / 255
  const g = Number.parseInt(hex.slice(3, 5), 16) / 255
  const b = Number.parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6
    else if (max === g) h = ((b - r) / d + 2) / 6
    else h = ((r - g) / d + 4) / 6
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)]
}

function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100
  const ln = l / 100
  const a = sn * Math.min(ln, 1 - ln)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const color = ln - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

function hexToRgb(hex: string): string {
  const r = Number.parseInt(hex.slice(1, 3), 16)
  const g = Number.parseInt(hex.slice(3, 5), 16)
  const b = Number.parseInt(hex.slice(5, 7), 16)
  return `rgb(${r}, ${g}, ${b})`
}

function hexToHslStr(hex: string): string {
  const [h, s, l] = hexToHsl(hex)
  return `hsl(${h}, ${s}%, ${l}%)`
}

function randomHex(): string {
  return `#${Math.floor(Math.random() * 16777215)
    .toString(16)
    .padStart(6, '0')}`
}

function getContrastColor(hex: string): string {
  const r = Number.parseInt(hex.slice(1, 3), 16)
  const g = Number.parseInt(hex.slice(3, 5), 16)
  const b = Number.parseInt(hex.slice(5, 7), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.5 ? '#000000' : '#ffffff'
}

function generateHarmony(baseHex: string, mode: HarmonyMode): string[] {
  const [h, s, l] = hexToHsl(baseHex)
  switch (mode) {
    case 'complementary':
      return [
        baseHex,
        hslToHex((h + 30) % 360, s, Math.min(l + 10, 95)),
        hslToHex((h + 180) % 360, s, l),
        hslToHex((h + 210) % 360, s, Math.max(l - 10, 5)),
        hslToHex((h + 180) % 360, Math.max(s - 20, 10), Math.min(l + 20, 95)),
      ]
    case 'analogous':
      return [
        hslToHex((h - 30 + 360) % 360, s, l),
        hslToHex((h - 15 + 360) % 360, s, l),
        baseHex,
        hslToHex((h + 15) % 360, s, l),
        hslToHex((h + 30) % 360, s, l),
      ]
    case 'triadic':
      return [
        baseHex,
        hslToHex((h + 120) % 360, s, l),
        hslToHex((h + 240) % 360, s, l),
        hslToHex((h + 120) % 360, Math.max(s - 20, 10), Math.min(l + 15, 95)),
        hslToHex((h + 240) % 360, Math.max(s - 20, 10), Math.max(l - 15, 5)),
      ]
    case 'splitComplementary':
      return [
        baseHex,
        hslToHex((h + 150) % 360, s, l),
        hslToHex((h + 210) % 360, s, l),
        hslToHex((h + 150) % 360, s, Math.min(l + 15, 95)),
        hslToHex((h + 210) % 360, s, Math.max(l - 15, 5)),
      ]
    case 'monochromatic':
      return [
        hslToHex(h, s, Math.max(l - 30, 5)),
        hslToHex(h, s, Math.max(l - 15, 10)),
        baseHex,
        hslToHex(h, s, Math.min(l + 15, 90)),
        hslToHex(h, s, Math.min(l + 30, 95)),
      ]
    case 'random':
      return [baseHex, randomHex(), randomHex(), randomHex(), randomHex()]
  }
}

function extractColorsFromImage(imageData: ImageData, count: number): string[] {
  const pixels: number[][] = []
  for (let i = 0; i < imageData.data.length; i += 4) {
    pixels.push([imageData.data[i], imageData.data[i + 1], imageData.data[i + 2]])
  }
  const sampled = pixels.filter((_, i) => i % Math.max(1, Math.floor(pixels.length / 1000)) === 0)
  const buckets = new Map<string, { sum: number[]; count: number }>()
  for (const [r, g, b] of sampled) {
    const key = `${Math.floor(r / 32)}-${Math.floor(g / 32)}-${Math.floor(b / 32)}`
    const existing = buckets.get(key)
    if (existing) {
      existing.sum[0] += r
      existing.sum[1] += g
      existing.sum[2] += b
      existing.count++
    } else {
      buckets.set(key, { sum: [r, g, b], count: 1 })
    }
  }
  const sorted = [...buckets.values()].sort((a, b) => b.count - a.count)
  const result: string[] = []
  for (const bucket of sorted) {
    if (result.length >= count) break
    const r = Math.round(bucket.sum[0] / bucket.count)
    const g = Math.round(bucket.sum[1] / bucket.count)
    const b = Math.round(bucket.sum[2] / bucket.count)
    const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
    const isDuplicate = result.some(existing => {
      const er = Number.parseInt(existing.slice(1, 3), 16)
      const eg = Number.parseInt(existing.slice(3, 5), 16)
      const eb = Number.parseInt(existing.slice(5, 7), 16)
      return Math.abs(er - r) + Math.abs(eg - g) + Math.abs(eb - b) < 60
    })
    if (!isDuplicate) result.push(hex)
  }
  while (result.length < count) result.push(randomHex())
  return result
}

function formatColor(hex: string, format: ColorFormat): string {
  switch (format) {
    case 'hex':
      return hex.toUpperCase()
    case 'rgb':
      return hexToRgb(hex)
    case 'hsl':
      return hexToHslStr(hex)
  }
}

export function ToolPage() {
  const { t } = useTranslation()
  const [baseColor, setBaseColor] = useState('#e96d2d')
  const [harmony, setHarmony] = useState<HarmonyMode>('analogous')
  const [colors, setColors] = useState<PaletteColor[]>([])
  const [format, setFormat] = useState<ColorFormat>('hex')
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const [tab, setTab] = useState<'palette' | 'image'>('palette')
  const [shareOpen, setShareOpen] = useState(false)
  const [hasGenerated, setHasGenerated] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const generate = useCallback(() => {
    const newHexes = generateHarmony(baseColor, harmony)
    setColors(prev => {
      if (prev.length === 5) {
        return prev.map((c, i) => (c.locked ? c : { hex: newHexes[i], locked: false }))
      }
      return newHexes.map(hex => ({ hex, locked: false }))
    })
    if (!hasGenerated) {
      setHasGenerated(true)
      if (!isShareDismissed()) {
        setTimeout(() => setShareOpen(true), 1500)
      }
    }
  }, [baseColor, harmony, hasGenerated])

  useEffect(() => {
    generate()
  }, [])

  const shuffleColors = useCallback(() => {
    const newBase = randomHex()
    setBaseColor(newBase)
    const newHexes = generateHarmony(newBase, harmony)
    setColors(prev =>
      prev.map((c, i) => (c.locked ? c : { hex: newHexes[i], locked: false }))
    )
  }, [harmony])

  const toggleLock = useCallback((index: number) => {
    setColors(prev => prev.map((c, i) => (i === index ? { ...c, locked: !c.locked } : c)))
  }, [])

  const copyColor = useCallback(
    async (hex: string, index: number) => {
      try {
        await navigator.clipboard.writeText(formatColor(hex, format))
        setCopiedIndex(index)
        toast.success(t('tool.copiedToClipboard'))
        setTimeout(() => setCopiedIndex(null), 1500)
      } catch {
        toast.error(t('tool.copyFailed'))
      }
    },
    [format, t]
  )

  const copyAll = useCallback(async () => {
    try {
      const text = colors.map(c => formatColor(c.hex, format)).join('\n')
      await navigator.clipboard.writeText(text)
      toast.success(t('tool.allColorsCopied'))
    } catch {
      toast.error(t('tool.copyFailed'))
    }
  }, [colors, format, t])

  const exportCss = useCallback(async () => {
    const css = colors
      .map((c, i) => `  --color-${i + 1}: ${c.hex};`)
      .join('\n')
    const text = `:root {\n${css}\n}`
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('tool.copiedToClipboard'))
    } catch {
      toast.error(t('tool.copyFailed'))
    }
  }, [colors, t])

  const exportTailwind = useCallback(async () => {
    const obj = colors.reduce(
      (acc, c, i) => {
        acc[`color-${i + 1}`] = c.hex
        return acc
      },
      {} as Record<string, string>
    )
    const text = JSON.stringify({ theme: { extend: { colors: obj } } }, null, 2)
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('tool.copiedToClipboard'))
    } catch {
      toast.error(t('tool.copyFailed'))
    }
  }, [colors, t])

  const handleImageUpload = useCallback(
    (file: File) => {
      const img = new Image()
      const url = URL.createObjectURL(file)
      img.onload = () => {
        const canvas = canvasRef.current
        if (!canvas) return
        const size = 100
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0, size, size)
        const imageData = ctx.getImageData(0, 0, size, size)
        const extracted = extractColorsFromImage(imageData, 5)
        setColors(extracted.map(hex => ({ hex, locked: false })))
        setBaseColor(extracted[0])
        URL.revokeObjectURL(url)
        if (!hasGenerated) {
          setHasGenerated(true)
          if (!isShareDismissed()) {
            setTimeout(() => setShareOpen(true), 1500)
          }
        }
      }
      img.src = url
    },
    [hasGenerated]
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      const file = e.dataTransfer.files[0]
      if (file?.type.startsWith('image/')) handleImageUpload(file)
    },
    [handleImageUpload]
  )

  const harmonies: HarmonyMode[] = [
    'complementary',
    'analogous',
    'triadic',
    'splitComplementary',
    'monochromatic',
    'random',
  ]

  return (
    <div className="space-y-6">
      <PageHeader />

      <div className="mx-auto max-w-4xl px-4">
        {/* Tab selector */}
        <div className="mb-6 flex justify-center gap-2">
          <Button
            variant={tab === 'palette' ? 'default' : 'outline'}
            onClick={() => setTab('palette')}
            size="sm"
          >
            {t('tool.paletteTab')}
          </Button>
          <Button
            variant={tab === 'image' ? 'default' : 'outline'}
            onClick={() => setTab('image')}
            size="sm"
          >
            <Upload className="mr-1.5 size-4" />
            {t('tool.imageTab')}
          </Button>
        </div>

        {tab === 'palette' ? (
          <>
            {/* Controls */}
            <div className="mb-6 flex flex-wrap items-center justify-center gap-4">
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-foreground">{t('tool.baseColor')}</label>
                <div className="relative">
                  <input
                    type="color"
                    value={baseColor}
                    onChange={e => setBaseColor(e.target.value)}
                    className="h-10 w-14 cursor-pointer rounded-lg border border-border bg-transparent p-1"
                  />
                </div>
                <input
                  type="text"
                  value={baseColor.toUpperCase()}
                  onChange={e => {
                    const v = e.target.value
                    if (/^#[0-9a-fA-F]{6}$/.test(v)) setBaseColor(v)
                  }}
                  className="w-24 rounded-lg border border-border bg-card px-3 py-2 text-sm font-mono"
                  dir="ltr"
                />
              </div>

              <select
                value={harmony}
                onChange={e => setHarmony(e.target.value as HarmonyMode)}
                className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
              >
                {harmonies.map(h => (
                  <option key={h} value={h}>
                    {t(`tool.${h}`)}
                  </option>
                ))}
              </select>

              <Button onClick={generate} size="sm">
                <RefreshCw className="mr-1.5 size-4" />
                {t('tool.generate')}
              </Button>
              <Button onClick={shuffleColors} variant="outline" size="sm">
                <Shuffle className="mr-1.5 size-4" />
                {t('tool.shuffle')}
              </Button>
            </div>
          </>
        ) : (
          /* Image upload zone */
          <div
            onDrop={handleDrop}
            onDragOver={e => e.preventDefault()}
            onClick={() => fileInputRef.current?.click()}
            className="mb-6 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border p-12 transition-colors hover:border-primary/50 hover:bg-accent/20"
          >
            <Upload className="mb-3 size-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t('tool.dropImage')}</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0]
                if (file) handleImageUpload(file)
              }}
            />
          </div>
        )}

        {/* Palette display */}
        <div className="mb-6 flex flex-col gap-0 overflow-hidden rounded-xl border shadow-sm sm:flex-row sm:h-64">
          {colors.map((color, i) => (
            <div
              key={`${i}-${color.hex}`}
              className="group relative flex flex-1 cursor-pointer flex-col items-center justify-center p-4 transition-all hover:flex-[1.2] sm:min-h-0 min-h-20"
              style={{ backgroundColor: color.hex }}
              onClick={() => copyColor(color.hex, i)}
            >
              <div
                className="absolute top-2 end-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100"
                style={{ color: getContrastColor(color.hex) }}
              >
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation()
                    toggleLock(i)
                  }}
                  className="rounded-full p-1.5 transition-colors hover:bg-black/10"
                  title={color.locked ? t('tool.unlock') : t('tool.lock')}
                >
                  {color.locked ? <Lock className="size-4" /> : <Unlock className="size-4" />}
                </button>
              </div>
              <div
                className="text-center font-mono text-sm font-semibold opacity-0 transition-opacity group-hover:opacity-100"
                style={{ color: getContrastColor(color.hex) }}
                dir="ltr"
              >
                {copiedIndex === i ? (
                  <span className="flex items-center gap-1">
                    <Check className="size-4" /> {t('tool.copied')}
                  </span>
                ) : (
                  formatColor(color.hex, format)
                )}
              </div>
              {color.locked && (
                <Lock
                  className="absolute bottom-2 size-3.5 opacity-40"
                  style={{ color: getContrastColor(color.hex) }}
                />
              )}
            </div>
          ))}
        </div>

        {/* Action bar */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <div className="flex rounded-lg border border-border overflow-hidden">
            {(['hex', 'rgb', 'hsl'] as ColorFormat[]).map(f => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={`px-3 py-1.5 text-xs font-medium uppercase transition-colors ${
                  format === f
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-card text-muted-foreground hover:bg-accent/50'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <Button variant="outline" size="sm" onClick={copyAll}>
            <Copy className="mr-1.5 size-4" />
            {t('tool.copyAll')}
          </Button>
          <Button variant="outline" size="sm" onClick={exportCss}>
            {t('tool.cssVars')}
          </Button>
          <Button variant="outline" size="sm" onClick={exportTailwind}>
            {t('tool.tailwind')}
          </Button>
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />
      <ShareModal open={shareOpen} onOpenChange={setShareOpen} showDismissOption />
    </div>
  )
}
