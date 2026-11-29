-- 계약 템플릿 보안등급의 종류 (security_grades_bsecuritygrade.type)
insert into enum_sets (set_code,set_name,description,sort_order) values ('BIZ_SECURITY_GRADE_TYPE','보안등급 종류','security_grades_bsecuritygrade.type. 계약 상세에서 보안등급 이름 뒤에 괄호로 보여 준다',1000);
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'DEFAULT','SECURITY_GRADES_DEFAULT','일반 등급',null,0 from enum_sets where set_code='BIZ_SECURITY_GRADE_TYPE';
insert into enum_values (set_id,group_id,value_code,const_name,label,remark,sort_order) select id,null,'H','SECURITY_GRADES_H','H 등급','누구도 볼 수 없고 법틀 내부에서만 관리',10 from enum_sets where set_code='BIZ_SECURITY_GRADE_TYPE';
