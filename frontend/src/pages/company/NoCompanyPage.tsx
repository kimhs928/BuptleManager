import { CompanyShell } from '../../components/layout/CompanyShell'
import { texts } from '../../texts'

/** 고객사에 속한 화면에 고객사를 고르지 않고 들어온 경우 */
export function NoCompanyPage() {
  return (
    <CompanyShell active="company" noCompany trail={[{ label: texts.company.breadcrumb.companyInfo }]}>
      <p role="status" className="m-0 text-[13px] text-ink-3">
        {texts.company.noSelection}
      </p>
    </CompanyShell>
  )
}
