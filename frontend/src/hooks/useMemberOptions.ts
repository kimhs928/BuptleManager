import { useEnumLabels } from './useEnumLabels'

/** 계약 참여 유저 팝업의 선택지와 값 이름. 모두 enum 표(DB)에서 읽는다 */
export function useMemberOptions() {
  const selectable = useEnumLabels('BIZ_CONTRACTOR_ROLE_SELECTABLE')
  const roles = useEnumLabels('BIZ_CONTRACTOR_ROLE')
  const permSelectable = useEnumLabels('BIZ_CONTRACTOR_PERM_SELECTABLE')
  const perms = useEnumLabels('BIZ_CONTRACTOR_PERMISSION')
  const signClass = useEnumLabels('BIZ_SIGN_CLASS')
  const status = useEnumLabels('BIZ_SIGN_STATUS')
  return {
    // 어떤 역할을 고를 수 있는지는 선택 가능 표, 이름은 역할 표를 따른다
    roles: selectable.options.map((o) => roles.label(o.code)),
    /** 외부 유저의 역할 (코드 1) */
    externalRole: roles.label('1'),
    perms: permSelectable.options.map((o) => perms.label(o.code)),
    /** 이 권한이 있어야 서명 정보를 고칠 수 있다 (비트 1) */
    signPerm: perms.label('1'),
    signMethods: signClass.options.map((o) => o.label),
    signDone: status.label('DONE'),
    signPending: status.label('PENDING'),
  }
}

/** 계약 · 참여자 언어의 선택지와 이름 */
export function useLanguages() {
  const { options, label } = useEnumLabels('BIZ_LANGUAGE_CODE')
  return { options, label }
}
