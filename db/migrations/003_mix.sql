-- A group doesn't have to wear one design. decision.design_id is what most of them wear,
-- and this holds everyone who wears something else.
create table decision_wear (
  decision_id uuid not null references decision,
  member_id   uuid not null references member,
  design_id   uuid not null references design,
  primary key (decision_id, member_id)
);

-- How much of the person is in the garment's own colours, 0 to 1. Measured on our server.
alter table render add column colour_match real check (colour_match between 0 and 1);

-- Sheets already issued said one design for everybody. Same facts, new shape.
update order_sheet set snapshot = (snapshot - 'design') || jsonb_build_object(
  'designs', jsonb_build_array(snapshot->'design'),
  'members', coalesce((select jsonb_agg(m || jsonb_build_object('designId', snapshot->'design'->>'id')) from jsonb_array_elements(snapshot->'members') m), '[]'::jsonb))
where snapshot ? 'design';
