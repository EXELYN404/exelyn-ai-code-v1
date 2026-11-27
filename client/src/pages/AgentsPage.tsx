import { useRecentAgents } from './useRecentAgents'
import { DesktopAgentsPage, desktopAgentBridge } from './DesktopAgentsPage'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, ExternalLink, Globe } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { useI18n } from '@/i18n'
import { PageHeader } from '@/components/page-header'
import { CopyButton } from '@/components/copy-button'
import { AgentIcon } from '@/components/agent-icons'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import toolCatalog from '@/data/agent-tools.json'

interface KeyResponse {
  apiKey: string
}

// Agents whose built-in web search tool the gateway serves from the search
// keys (#1174): Claude Code's WebSearch and Codex's web_search.
const WEB_SEARCH_TOOL_KEYS: Record<string, string> = {
  claude: 'search.agentsBadgeClaude',
  codex: 'search.agentsBadgeCodex',
}

function masked(value: string): string {
  if (value.length < 12) return '••••••••'
  return `${value.slice(0, 8)}${'•'.repeat(12)}${value.slice(-4)}`
}

export default function AgentsPage() {
  const bridge = desktopAgentBridge()
  return bridge ? <DesktopAgentsPage bridge={bridge} /> : <WebAgentsPage />
}

function WebAgentsPage() {
  const { t } = useI18n()
  const [revealKey, setRevealKey] = useState(false)
  const [selectedId, setSelectedId] = useState<string>(toolCatalog[0]?.id ?? '')
  const { data: keyData } = useQuery<KeyResponse>({
    queryKey: ['api-key'],
    queryFn: () => apiFetch('/api/settings/api-key'),
  })
  const seen = useRecentAgents()
  const origin = import.meta.env.DEV
    ? `http://${window.location.hostname}:${__SERVER_PORT__}`
    : window.location.origin
  const shownKey = keyData?.apiKey
    ? (revealKey ? keyData.apiKey : masked(keyData.apiKey))
    : '…'
  const selected = toolCatalog.find(tl => tl.id === selectedId) ?? toolCatalog[0]

  const renderDetail = (tool: typeof toolCatalog[number]) => {
    const traffic = seen(tool.id)
    const command = `npx exelyn-ai ${tool.command} --url ${origin}`
    const endpoint = tool.baseUrlSupport === 'root' ? origin : `${origin}/v1`
    const realConnection = `BASE_URL=${endpoint}\nAPI_KEY=${keyData?.apiKey ?? '<unified-key>'}`
    const shownConnection = `BASE_URL=${endpoint}\nAPI_KEY=${shownKey}`
    const descriptionKey = `agents.descriptions.${tool.id}`
    const description = t(descriptionKey)
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <AgentIcon id={tool.id} name={tool.name} className="size-10 rounded-xl" />
            <div>
              <h2 className="text-xl font-semibold tracking-tight">{tool.name}</h2>
              <p className="text-sm text-muted-foreground">
                {description === descriptionKey ? `${tool.protocol} · ${tool.baseUrlSupport}` : description}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {traffic && (
              <Badge variant="outline" className="border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 />
                {t('agents.seenRecently')}
              </Badge>
            )}
            {WEB_SEARCH_TOOL_KEYS[tool.id] && (
              <Badge variant="outline" className="border-sky-600/30 text-sky-700 dark:text-sky-300">
                <Globe />
                {t(WEB_SEARCH_TOOL_KEYS[tool.id])}
              </Badge>
            )}
          </div>
        </div>

        <div className="lg-surface rounded-2xl p-4">
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">{t('agents.setupLabel')}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {tool.configType === 'guide' ? t('agents.setupGuideHint') : t('agents.setupHint')}
          </p>
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5">
            <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-xs text-zinc-200">{command}</code>
            <CopyButton text={command} className="size-8 shrink-0 rounded-full" label={t('common.copy')} />
          </div>
        </div>

        <div className="lg-surface rounded-2xl p-4">
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">{t('agents.manualLabel')}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t('agents.manualHint')}</p>
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-3">
            <code className="min-w-0 flex-1 whitespace-pre-wrap break-all font-mono text-xs text-zinc-200">{shownConnection}</code>
            <CopyButton text={realConnection} className="size-8 shrink-0 rounded-full" label={t('common.copy')} />
          </div>
        </div>

        <a
          href={tool.docsUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          {t('agents.documentation')} <ExternalLink className="size-3" />
        </a>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={t('agents.title')}
        description={t('agents.description')}
        actions={
          <Button variant="outline" size="sm" onClick={() => setRevealKey(value => !value)}>
            {revealKey ? t('common.hide') : t('common.show')} {t('agents.apiKey')}
          </Button>
        }
      />

      <section className="mb-6 lg-elevated rounded-3xl p-5">
        <h2 className="text-sm font-medium">{t('agents.quickstartTitle')}</h2>
        <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">{t('agents.quickstart')}</p>
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5">
          <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-xs text-zinc-200">
            npx exelyn-ai setup-claude --url {origin}
          </code>
          <CopyButton
            text={`npx exelyn-ai setup-claude --url ${origin}`}
            className="size-8 shrink-0 rounded-full"
            label={t('common.copy')}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span>{t('agents.currentKey')}</span>
          <code className="font-mono break-all">{shownKey}</code>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="lg-surface rounded-3xl p-3 max-h-[70vh] overflow-y-auto">
          <div className="space-y-1">
            {toolCatalog.map(tool => {
              const active = tool.id === selected?.id
              const traffic = seen(tool.id)
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setSelectedId(tool.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all ${active ? 'bg-white/[0.08] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]' : 'border border-transparent hover:bg-white/[0.04]'}`}
                >
                  <AgentIcon id={tool.id} name={tool.name} className="size-8 rounded-lg shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{tool.name}</span>
                      {traffic && <span className="size-1.5 rounded-full bg-emerald-400 shrink-0" />}
                    </div>
                    <p className="truncate text-[11px] text-muted-foreground">{tool.protocol} · {tool.baseUrlSupport}</p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
        <div className="lg-surface rounded-3xl p-6 min-h-[420px]">
          {selected && renderDetail(selected)}
        </div>
      </div>
    </div>
  )
}
