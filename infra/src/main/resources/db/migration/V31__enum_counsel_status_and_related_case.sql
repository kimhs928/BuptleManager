-- Biz 는 CIR_REPLY_COMPLETE 를 DB 에 저장하지 않아 고를 수 없게 한다 (이름 표시에는 계속 쓴다)
update enum_values set is_active=false, updated_at=now() where value_code='CIR_REPLY_COMPLETE' and set_id=(select id from enum_sets where set_code='BIZ_COUNSEL_STATUS');
insert into enum_sets (set_code,set_name,description,sort_order) values ('BIZ_COUNSEL_RELATED_CASE_TYPE','자문 연관 사건 구분','counsel_bcounsel_related_case.type',1340);
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'CONTRACT',null,'계약',null,0 from enum_sets where set_code='BIZ_COUNSEL_RELATED_CASE_TYPE';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'COUNSEL',null,'자문',null,10 from enum_sets where set_code='BIZ_COUNSEL_RELATED_CASE_TYPE';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'LAWSUIT',null,'소송',null,20 from enum_sets where set_code='BIZ_COUNSEL_RELATED_CASE_TYPE';
