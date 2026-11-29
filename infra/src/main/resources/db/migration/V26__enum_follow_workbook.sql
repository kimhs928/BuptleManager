-- 계약 참여자 권한의 이름을 엑셀 v3.1 계약-enum 값에 맞춘다
update enum_values set label='계약 마스터', updated_at=now() where value_code='4096' and set_id=(select id from enum_sets where set_code='BIZ_CONTRACTOR_PERMISSION');
update enum_values set label='서명 필요', updated_at=now() where value_code='1' and set_id=(select id from enum_sets where set_code='BIZ_CONTRACTOR_PERMISSION');
update enum_values set label='조회', updated_at=now() where value_code='2' and set_id=(select id from enum_sets where set_code='BIZ_CONTRACTOR_PERMISSION');
update enum_values set label='편집 가능', updated_at=now() where value_code='16' and set_id=(select id from enum_sets where set_code='BIZ_CONTRACTOR_PERMISSION');
update enum_values set label='편집 불가', updated_at=now() where value_code='32' and set_id=(select id from enum_sets where set_code='BIZ_CONTRACTOR_PERMISSION');

-- 선택 가능 표는 어떤 값을 고를 수 있는지만 정한다. 이름은 원래 표에서 읽는다
update enum_values set label='조회', updated_at=now() where value_code='2' and set_id=(select id from enum_sets where set_code='BIZ_CONTRACTOR_PERM_SELECTABLE');
update enum_values set label='서명 필요', updated_at=now() where value_code='1' and set_id=(select id from enum_sets where set_code='BIZ_CONTRACTOR_PERM_SELECTABLE');
update enum_values set label='계약 마스터', updated_at=now() where value_code='4096' and set_id=(select id from enum_sets where set_code='BIZ_CONTRACTOR_PERM_SELECTABLE');
update enum_sets set description='참여 유저 팝업에서 고를 수 있는 권한의 값. 이름은 BIZ_CONTRACTOR_PERMISSION 에서 읽는다' where set_code='BIZ_CONTRACTOR_PERM_SELECTABLE';

-- 엑셀 표(BIZ_SIGN_CLASS, BIZ_LANGUAGE_CODE)와 겹치는 표는 없앤다
delete from enum_values where set_id=(select id from enum_sets where set_code='BIZ_CONTRACTOR_SIGN_CLASS');
delete from enum_sets where set_code='BIZ_CONTRACTOR_SIGN_CLASS';
delete from enum_values where set_id=(select id from enum_sets where set_code='BIZ_CONTRACT_LANGUAGE');
delete from enum_sets where set_code='BIZ_CONTRACT_LANGUAGE';

-- 진행 이력에서 문서 이력 보기 버튼을 숨기는 액션 이름
insert into enum_sets (set_code,set_name,description,sort_order) values ('BIZ_HISTORY_COMPARE_HIDDEN','진행 이력 문서 버튼 숨김 액션','값은 action_text. 문서 버전이어도 이 액션이면 문서 이력 버튼을 숨긴다',1220);
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'검토 의견',null,'검토 의견',null,0 from enum_sets where set_code='BIZ_HISTORY_COMPARE_HIDDEN';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'계약 반려',null,'계약 반려',null,10 from enum_sets where set_code='BIZ_HISTORY_COMPARE_HIDDEN';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'계약 중지',null,'계약 중지',null,20 from enum_sets where set_code='BIZ_HISTORY_COMPARE_HIDDEN';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'계약 재검토 진행',null,'계약 재검토 진행',null,30 from enum_sets where set_code='BIZ_HISTORY_COMPARE_HIDDEN';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'(Migration)',null,'(Migration)',null,40 from enum_sets where set_code='BIZ_HISTORY_COMPARE_HIDDEN';
