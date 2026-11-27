import { useEffect, useState, type ClipboardEvent, type KeyboardEvent, type RefObject } from 'react'
import { ArrowUp, Globe, Paperclip, Plus } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { DictationButton, type DictationButtonProps, type DictationPhase } from './dictation-button'
import { DictationWave } from './dictation-wave'
import { composerHeight, sendButtonInteractive } from '@/lib/composer-geometry'

export interface LiquidComposerProps {
  inputRef: RefObject<HTMLTextAreaElement | null>
  value: string
  onChange: (value: string) => void
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void
  onPaste: (e: ClipboardEvent<HTMLTextAreaElement>) => void
  placeholder: string
  hasContent: boolean
  loading: boolean
  onSend: () => void
  onAttach: () => void
  labels: { add: string; attach: string; send: string; sending: string }
  dictation: Pick<DictationButtonProps, 'onUnavailable' | 'model' | 'apiKey' | 'onText'>
  webSearch?: { enabled: boolean; available: boolean; label: string; unavailableHint: string; onToggle: (on: boolean) => void }
}

export function LiquidComposer({
  inputRef, value, onChange, onKeyDown, onPaste, placeholder, hasContent, loading, onSend, onAttach, labels, dictation, webSearch,
}: LiquidComposerProps) {
  const [grownByInput, setGrown] = useState(false)
  const grown = grownByInput && value !== ''
  const [dictationPhase, setDictationPhase] = useState<DictationPhase>('idle')
  const [micStream, setMicStream] = useState<MediaStream | null>(null)
  const recording = dictationPhase === 'recording' && micStream !== null
  const showMic = !hasContent || dictationPhase !== 'idle'

  useEffect(() => {
    if (value !== '') return
    const el = inputRef.current
    if (el) el.style.height = 'auto'
  }, [value, inputRef])

  const interactive = sendButtonInteractive(hasContent, loading)

  return (
    <div
      className="lg-elevated rounded-3xl p-3 transition-all focus-within:border-white/25"
      data-testid="liquid-composer"
    >
      <div className="relative">
        <textarea
          ref={inputRef}
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          placeholder={placeholder}
          rows={1}
          className={`block min-h-[44px] w-full resize-none bg-transparent px-2 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground transition-opacity ${recording ? 'opacity-0' : ''}`}
          style={{ height: 'auto', overflow: 'hidden' }}
          onInput={e => {
            const el = e.target as HTMLTextAreaElement
            el.style.height = 'auto'
            const next = composerHeight(el.scrollHeight)
            el.style.height = `${next.height}px`
            setGrown(next.grown)
          }}
        />
        {recording && (
          <DictationWave stream={micStream} className="pointer-events-none absolute inset-y-0 left-2 right-2 h-full w-[calc(100%-1rem)] text-foreground" />
        )}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger
              className={`${buttonVariants({ variant: 'ghost', size: 'icon-sm' })} relative shrink-0 rounded-full border border-white/10 bg-white/[0.03] text-muted-foreground hover:text-foreground data-popup-open:text-foreground`}
              disabled={loading}
              aria-label={webSearch?.enabled ? `${labels.add} · ${webSearch.label}` : labels.add}
              title={webSearch?.enabled ? `${labels.add} · ${webSearch.label}` : labels.add}
            >
              <Plus className={`size-4 ${webSearch?.enabled ? 'text-sky-300' : ''}`} />
              {webSearch?.enabled && (
                <span
                  data-testid="web-search-indicator"
                  className="pointer-events-none absolute top-1 right-1 size-1.5 rounded-full bg-sky-400"
                />
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" sideOffset={8} className="w-56">
              <DropdownMenuItem onClick={onAttach}>
                <Paperclip />
                {labels.attach}
              </DropdownMenuItem>
              {webSearch && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    closeOnClick={false}
                    disabled={!webSearch.available}
                    onClick={() => webSearch.onToggle(!webSearch.enabled)}
                    title={webSearch.available ? undefined : webSearch.unavailableHint}
                    aria-checked={webSearch.enabled}
                    role="menuitemcheckbox"
                  >
                    <Globe />
                    <span className="flex-1">{webSearch.label}</span>
                    <Switch
                      size="sm"
                      checked={webSearch.enabled}
                      tabIndex={-1}
                      aria-hidden
                      className="pointer-events-none"
                    />
                  </DropdownMenuItem>
                  {!webSearch.available && (
                    <p className="px-1.5 pt-0.5 pb-1 text-[11px] leading-snug text-muted-foreground">{webSearch.unavailableHint}</p>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <div data-show={showMic} className={`shrink-0 transition-opacity duration-150 ${showMic ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
            <DictationButton
              {...dictation}
              disabled={loading}
              onPhaseChange={setDictationPhase}
              onStreamChange={setMicStream}
            />
          </div>

          <div className="hidden sm:inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-muted-foreground">
            {grown ? '…' : 'EXELYN AI'}
          </div>
        </div>

        <button
          type="button"
          onClick={onSend}
          disabled={!interactive}
          aria-label={loading ? labels.sending : labels.send}
          title={loading ? labels.sending : labels.send}
          className="lg-btn-primary inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-all disabled:cursor-default disabled:opacity-45"
        >
          <ArrowUp className={`size-4 ${loading ? 'opacity-50' : ''}`} />
        </button>
      </div>
    </div>
  )
}
