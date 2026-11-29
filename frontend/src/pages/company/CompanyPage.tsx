import { useEffect, useState } from 'react'
import { CompanyShell } from '../../components/layout/CompanyShell'
import { CloseIcon } from '../../components/icons'
import { useCompanyDetail } from '../../hooks/useCompanyDetail'
import { liveUserApi } from '../../lib/liveUserApi'
import type { Audit } from '../../lib/apiWrite'
import { useCompanyConfigs } from '../../hooks/useCompanyConfigs'
import { useLiveUsers } from '../../hooks/useLiveUsers'
import { cn } from '../../lib/cn'
import type { ServicePlatform } from '../../lib/platform'
import { saveSelectedCompany } from '../../lib/selectedCompany'
import type { CompanyDetail } from '../../mocks/companyDetail'
import { MOCK_COMPANY_DETAIL } from '../../mocks/companyDetail'
import { texts } from '../../texts'
import { BasicInfoTab } from './BasicInfoTab'
import { ConfigTab } from './ConfigTab'
import { LiveUsersTab } from './LiveUsersTab'

const t = texts.company

export type CompanyTab = 'basic' | 'config' | 'users'

const tabKeys: Record<CompanyTab, string> = { basic: 'basic', config: 'config', users: 'liveUsers' }

type Props = {
  initialTab?: CompanyTab
  /** 선택한 고객사. 없으면 임시 mock 고객사를 보여 준다 */
  selected?: { platform: ServicePlatform; schema: string }
}

function Dot({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('inline-block size-2 shrink-0 rounded-full', className)} />
}

/** 선택한 고객사를 서버에서 가져온 뒤 고객사 정보 화면을 보여 준다 */
export function CompanyPage({ initialTab = 'basic', selected }: Props) {
  if (!selected) return <CompanyView company={MOCK_COMPANY_DETAIL} initialTab={initialTab} />
  return <SelectedCompany initialTab={initialTab} platform={selected.platform} schema={selected.schema} />
}

function SelectedCompany({ initialTab, platform, schema }: { initialTab: CompanyTab; platform: ServicePlatform; schema: string }) {
  const { company, loading, error } = useCompanyDetail(platform, schema)
  if (company) return <CompanyView company={company} initialTab={initialTab} />
  return (
    <CompanyShell active="company" trail={[{ label: t.breadcrumb.companyInfo }]} company={{ platform, schema, name: schema }}>
      <p role={error ? 'alert' : 'status'} className="m-0 text-[13px] text-ink-3">
        {loading ? t.load.loading : t.load.error}
      </p>
    </CompanyShell>
  )
}

/** 고객사 정보 화면 (기본 정보 · 컨피그 · 실시간 접속 유저) */
function CompanyView({ company, initialTab }: { company: CompanyDetail; initialTab: CompanyTab }) {
  const [tab, setTab] = useState<CompanyTab>(initialTab)
  const live = useLiveUsers(company.platform, company.schema)
  const configs = useCompanyConfigs(company.platform, company.schema)
  // 강제 로그아웃한 유저는 다시 불러오는 동안 목록에서 먼저 뺀다
  const [loggedOut, setLoggedOut] = useState<string[]>([])
  const users = live.users.filter((u) => !loggedOut.includes(u.id))
  const [toast, setToast] = useState('')
  // 주소로 바로 들어온 경우에도 다른 화면이 같은 고객사를 쓰도록 기억한다
  useEffect(() => {
    if (company !== MOCK_COMPANY_DETAIL) saveSelectedCompany({ platform: company.platform, schema: company.schema, name: company.name })
  }, [company])
  // 고객사를 가리키는 주소. 새로고침해도 같은 고객사가 열린다
  const base = `/company?schema=${encodeURIComponent(company.schema)}&platform=${company.platform}`

  const counts: Record<CompanyTab, number | undefined> = { basic: undefined, config: configs.items.length, users: users.length }

  const changeTab = (next: CompanyTab) => {
    setTab(next)
    // 새로고침해도 같은 탭이 열리도록 주소만 갱신한다
    window.history.replaceState(null, '', `${base}${next === 'basic' ? '' : `&tab=${next}`}`)
  }

  const forceLogout = async (ids: string[], audit: Audit) => {
    const targets = users.filter((u) => ids.includes(u.id))
    const sessionIds = targets.map((u) => u.sessionId).filter((s): s is string => !!s)
    const res = await liveUserApi.forceLogout(company.schema, sessionIds, audit)
    // 서버가 실제로 끊은 유저만 보여 준다
    const done = res.loggedOut
    setLoggedOut((prev) => [...prev, ...done.map((d) => d.id)])
    setToast(t.toast.forceLogoutDone(done.length, done.map((d) => d.name).join(', '), audit.ticket))
    live.reload()
  }

  const tabLabel = t.tabs[tabKeys[tab] as keyof typeof t.tabs]

  return (
    <CompanyShell active="company" company={company} trail={[{ label: t.breadcrumb.companyInfo, href: base }, { label: tabLabel }]}>
          <div className="flex flex-col gap-[18px]">
            {toast && (
              <div role="status" className="flex items-center gap-2.5 rounded-xl border border-success-line bg-success-soft px-3.5 py-2.5 text-[13px] text-success-ink">
                <Dot className="bg-success" />
                <span className="flex-1">{toast}</span>
                <a href="#history" className="font-medium text-link hover:underline">
                  {t.toast.history}
                </a>
                <button type="button" aria-label={t.toast.close} onClick={() => setToast('')} className="inline-flex size-6 items-center justify-center rounded-md text-success-ink hover:bg-success-line/60">
                  <CloseIcon size={14} />
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-3">
                <Dot className={company.active ? 'bg-success' : 'bg-line-strong'} />
                {company.active ? t.summary.active : t.summary.inactive}
              </span>
              <h1 className="m-0 text-[26px] font-bold leading-tight tracking-[-0.02em]">{company.name}</h1>
              <dl className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                {(
                  [
                    [t.summary.users, t.summary.count(company.users)],
                    [t.summary.schema, company.schema],
                    [t.summary.domain, company.domain],
                  ] as const
                ).map(([label, value], i) => (
                  <div key={label} className="inline-flex items-center gap-3">
                    {i > 0 && <span aria-hidden="true" className="size-[3px] rounded-full bg-ink-5" />}
                    <span className="inline-flex items-center gap-1.5">
                      <dt className="text-ink-4">{label}</dt>
                      <dd className="m-0 font-medium tabular-nums text-ink">{value}</dd>
                    </span>
                  </div>
                ))}
              </dl>
            </div>

            <div role="tablist" aria-label={t.tabs.label} className="flex gap-6 border-b border-line-strong">
              {(Object.keys(tabKeys) as CompanyTab[]).map((key) => {
                const active = key === tab
                const count = counts[key]
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    id={`company-tab-${key}`}
                    aria-selected={active}
                    aria-controls="company-tabpanel"
                    onClick={() => changeTab(key)}
                    className={cn(
                      '-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 py-2.5 text-sm',
                      active ? 'border-primary font-semibold text-ink' : 'border-transparent font-medium text-ink-3 hover:text-ink',
                    )}
                  >
                    {t.tabs[tabKeys[key] as keyof typeof t.tabs]}
                    {count !== undefined && <span className="rounded-full bg-fill px-[7px] text-[11px] font-semibold leading-[18px] text-ink-2">{count}</span>}
                  </button>
                )
              })}
            </div>
          </div>

          <div id="company-tabpanel" role="tabpanel" aria-labelledby={`company-tab-${tab}`}>
            {tab === 'basic' && <BasicInfoTab company={company} liveUserCount={users.length} configCount={configs.items.length} />}
            {tab === 'config' && <ConfigTab {...configs} />}
            {tab === 'users' && <LiveUsersTab company={company} users={users} duplicatedSessionAllowed={live.duplicatedSessionAllowed} loading={live.loading} error={live.error} onRefresh={() => { setLoggedOut([]); live.reload() }} onForceLogout={forceLogout} />}
          </div>
    </CompanyShell>
  )
}
