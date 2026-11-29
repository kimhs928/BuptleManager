-- 서비스 운영 DB 에서 동기화한 컨피그는 등록한 운영관리 유저가 없으므로 등록 유저를 비울 수 있게 한다.
alter table configs alter column created_by drop not null;
alter table company_configs alter column applied_by drop not null;
