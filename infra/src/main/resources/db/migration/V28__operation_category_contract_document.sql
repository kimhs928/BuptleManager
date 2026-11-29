-- 계약 문서 수정을 작업 이력에 남기기 위한 세부 영역
alter table operation_logs drop constraint ck_operation_logs_category2;
alter table operation_logs add constraint ck_operation_logs_category2 check (operation_category2 is null or operation_category2 in
    ('COMPANY_BASIC', 'COMPANY_CONFIG', 'COMPANY_LIVE_USER',
     'CONTRACT_BASIC', 'CONTRACT_MEMBER', 'CONTRACT_WORKFLOW_HISTORY_EMAIL', 'CONTRACT_DOCUMENT',
     'COUNSEL_BASIC', 'COUNSEL_MEMBER', 'COUNSEL_PROCESS_HISTORY_EMAIL', 'COUNSEL_COMMENT',
     'LAWSUIT_BASIC', 'LAWSUIT_MEMBER', 'LAWSUIT_HISTORY_EMAIL',
     'USER_INFO', 'USER_EXPORT', 'USER_TRANSFER_CONTRACT', 'USER_TRANSFER_COUNSEL', 'USER_TRANSFER_LAWSUIT',
     'ERROR_REPORT_CONTRACT', 'ERROR_REPORT_COUNSEL',
     'SYNC_COMPANY', 'SYNC_CONFIG'));
