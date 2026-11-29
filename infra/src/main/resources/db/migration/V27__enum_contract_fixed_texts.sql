-- 화면과 서버에 남아 있던 고정 이름을 enum 표로 옮긴다
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order,is_active) select id,null,'NONE',null,'일반(비보안)','템플릿에 보안등급이 없을 때 보여 주는 이름. Biz 에 저장되는 값이 아니다',900,false from enum_sets where set_code='BIZ_SECURITY_GRADE_TYPE';
insert into enum_sets (set_code,set_name,description,sort_order) values ('BIZ_CONTRACT_DOC_KIND','계약 문서 구분','계약 기본 정보의 문서 목록에 보여 주는 구분',1230);
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'FINAL',null,'최종 문서',null,0 from enum_sets where set_code='BIZ_CONTRACT_DOC_KIND';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'ATTACHMENT',null,'첨부파일',null,10 from enum_sets where set_code='BIZ_CONTRACT_DOC_KIND';
insert into enum_sets (set_code,set_name,description,sort_order) values ('BIZ_SYSTEM_TEXT','시스템 문구','메일 본문의 치환 값(@@systemname@@ 등)',1240);
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'SYSTEM_NAME',null,'법무관리시스템',null,0 from enum_sets where set_code='BIZ_SYSTEM_TEXT';
