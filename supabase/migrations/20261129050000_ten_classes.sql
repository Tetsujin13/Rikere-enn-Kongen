-- Ten classes (M10): the old ids become warriors. Heroes reset their weapons
-- and talents in the client; gold, castle, materials and armour stay.
alter table players alter column class_id set default 'warrior';
update players set class_id = 'warrior' where class_id in ('knight', 'barbarian');
update raids set class_id = 'warrior' where class_id in ('knight', 'barbarian');
