-- Publish the active 2.x release workstreams in the In Development lane.
-- These are informational roadmap entries, not votable proposals.
insert into public.community_roadmap_features
  (id,title,description,category,status,sort_order,published)
values
  ('release_2_1_0','2.1.0 — Regional Combat Refinements',
   'Regional Combat expansion, encounter refinements and combat polish for the next major release.',
   'Combat','in_progress',5,true),
  ('release_2_2_0','2.2.0 — World Bosses',
   'Server-wide World Boss encounters with preparation, donations, battles and shared rewards.',
   'PvE','in_progress',6,true),
  ('release_2_3_0','2.3.0 — Party Events',
   'Cooperative Party Events with shared objectives, signature encounters and event rewards.',
   'Co-op','in_progress',7,true),
  ('release_2_4_0','2.4.0 — Player Market',
   'A player-to-player market for approved equipment and items with server-authoritative listings and trading safeguards.',
   'Economy','in_progress',8,true)
on conflict (id) do update
set title=excluded.title,
    description=excluded.description,
    category=excluded.category,
    status=excluded.status,
    sort_order=excluded.sort_order,
    published=excluded.published,
    updated_at=now();

-- Keep the older generic entries out of Planned when the versioned workstream
-- is the authoritative roadmap representation.
update public.community_roadmap_features
set published=false, updated_at=now()
where id in ('world_boss','party_events')
  and id not in ('release_2_2_0','release_2_3_0');
