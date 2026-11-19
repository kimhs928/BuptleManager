-- 수정 팝업에서 '수정불가'로 보여 준 값을 항목 이름 → 값(key, value) 형태로 함께 남긴다.
alter table operation_targets add column readonly_data jsonb;
