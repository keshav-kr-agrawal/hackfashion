-- A visitor who opens the demo gets an account and a group of their own, made from the files in demo/.
-- Nothing in it was ever a real person, it can't spend a credit, and it goes after three days.
alter table organizer add column is_demo boolean not null default false;
