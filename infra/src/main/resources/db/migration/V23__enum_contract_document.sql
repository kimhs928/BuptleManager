-- 계약 문서(contract_bdocument)의 구분값. Biz main/CONS.py 의 상수와 같다
insert into enum_sets (set_code,set_name,description,sort_order) values ('BIZ_DOCUMENT_CLASSIFICATION','문서 구분','contract_bdocument.classification',1010);
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'0','CONT_CLS_ONLINE','전자계약',null,0 from enum_sets where set_code='BIZ_DOCUMENT_CLASSIFICATION';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'1','CONT_CLS_PAPER','문서계약',null,10 from enum_sets where set_code='BIZ_DOCUMENT_CLASSIFICATION';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'3','CONT_CLS_API','API 계약',null,20 from enum_sets where set_code='BIZ_DOCUMENT_CLASSIFICATION';
insert into enum_sets (set_code,set_name,description,sort_order) values ('BIZ_DOCUMENT_TYPE','문서 공개 대상','contract_bdocument.type',1020);
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'0','CONT_TYPE_INNER','내부 직원만 조회',null,0 from enum_sets where set_code='BIZ_DOCUMENT_TYPE';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'1','CONT_TYPE_OUTER','외부인도 조회',null,10 from enum_sets where set_code='BIZ_DOCUMENT_TYPE';
insert into enum_sets (set_code,set_name,description,sort_order) values ('BIZ_DOCUMENT_STATUS','문서 상태','contract_bdocument.status',1030);
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'0','DOC_STS_TEMP','임시저장',null,0 from enum_sets where set_code='BIZ_DOCUMENT_STATUS';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'1','DOC_STS_SAVE','저장완료',null,10 from enum_sets where set_code='BIZ_DOCUMENT_STATUS';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'2','DOC_STS_TEMPLATE','템플릿 초기버전',null,20 from enum_sets where set_code='BIZ_DOCUMENT_STATUS';
insert into enum_sets (set_code,set_name,description,sort_order) values ('BIZ_DOCUMENT_REVIEW_TYPE','문서 검토 상태','contract_bdocument.review_type',1040);
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'0','CONT_REVIEW_EDIT','검토 중',null,0 from enum_sets where set_code='BIZ_DOCUMENT_REVIEW_TYPE';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'1','CONT_REVIEW_END','검토 완료',null,10 from enum_sets where set_code='BIZ_DOCUMENT_REVIEW_TYPE';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'2','CONT_REVIEW_NOT','검토 아님',null,20 from enum_sets where set_code='BIZ_DOCUMENT_REVIEW_TYPE';
