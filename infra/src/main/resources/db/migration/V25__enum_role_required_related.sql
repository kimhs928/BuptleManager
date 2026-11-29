-- 참여 유저 팝업의 선택 역할에 필수 관련인(2)을 더한다. 관련인(조회)(5, 순서 70) 바로 앞에 둔다
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'2','CONTOR_USER_DEFAULT','필수 관련인',null,65 from enum_sets where set_code='BIZ_CONTRACTOR_ROLE_SELECTABLE';
