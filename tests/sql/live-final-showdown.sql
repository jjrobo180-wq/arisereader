-- The Final Showdown's database functions, played through on a real Postgres (not run by `npm test`).
-- Run on a scratch database that has public.users and the three live-game migrations:
--   psql -d scratch -c "create role service_role; create role anon; create role authenticated;
--     create table public.users(id integer primary key); insert into users select generate_series(1,20);"
--   psql -d scratch -f migrations/live_quiz_rooms.sql -f migrations/live_change_answer.sql \
--     -f migrations/live_final_showdown.sql -f tests/sql/live-final-showdown.sql
-- Each block raises an error naming the step that went wrong, or a NOTICE ending in OK.
\set ON_ERROR_STOP 1
insert into live_quizzes(teacher_id,title,questions) values (1,'Test game','[{"prompt":"q1","options":["a","b","c","d"],"correct":"A"},{"prompt":"q2","options":["a","b","c","d"],"correct":"B"}]');
insert into live_sessions(id,code,quiz_id,teacher_id) values ('00000000-0000-0000-0000-000000000001','ABCDEF',1,1);
insert into live_players(session_id,user_id,display_name,joined_at) values
 ('00000000-0000-0000-0000-000000000001',2,'Ana',now()-interval '3 min'),('00000000-0000-0000-0000-000000000001',3,'Ben',now()-interval '2 min'),('00000000-0000-0000-0000-000000000001',4,'Cy',now()-interval '1 min');
do $$ declare r jsonb; S uuid := '00000000-0000-0000-0000-000000000001'; FQ jsonb := '{"id":"pet","prompt":"Name a pet","answers":[{"text":"Dog","points":40},{"text":"Cat","points":30},{"text":"Fish","points":12},{"text":"Hamster","points":8},{"text":"Bird","points":6},{"text":"Rabbit","points":4}]}';
  sc integer; err text;
begin
  r := live_advance_action(S,1,'start'); assert r->>'status'='question' and (r->>'changed')::boolean, 'start';
  perform live_submit_answer(S,2,0,'A'); perform live_submit_answer(S,3,0,'A'); perform live_submit_answer(S,4,0,'C');
  -- a stale reveal for another question does nothing
  r := live_advance_action(S,1,'reveal',5); assert not (r->>'changed')::boolean, 'stale reveal';
  r := live_advance_action(S,1,'reveal',0,'question'); assert r->>'status'='results', 'reveal';
  -- the same click twice: the second (still showing "question") does nothing
  r := live_advance_action(S,1,'reveal',0,'question'); assert not (r->>'changed')::boolean, 'double reveal';
  r := live_advance_action(S,1,'next',0,'results',FQ); assert r->>'status'='question' and r->>'currentQuestion'='1', 'next to q2';
  -- a late joiner, mid-game, can answer the open question
  insert into live_players(session_id,user_id,display_name) values (S,5,'Dee');
  perform live_submit_answer(S,5,1,'B'); perform live_submit_answer(S,2,1,'C'); perform live_submit_answer(S,3,1,'B');
  r := live_advance_action(S,1,'reveal',1,'question'); assert r->>'status'='results';
  -- a double click on Next at the last results: the second one (still showing "results") does nothing
  r := live_advance_action(S,1,'next',1,'results',FQ); assert r->>'status'='final_wager', 'to final wager: '||r::text;
  r := live_advance_action(S,1,'next',1,'results',FQ); assert not (r->>'changed')::boolean and r->>'status'='final_wager', 'double next';
  assert (select count(*) from live_finalists where session_id=S)=2, 'two finalists';
  assert (select user_id from live_finalists where session_id=S and seat=1)=3, 'Ben leads (two right)';
  raise notice 'scores: %', (select jsonb_agg(jsonb_build_object('u',user_id,'s',score) order by score desc) from live_players where session_id=S);
  -- bets: only finalists, 0..their points
  begin perform live_final_wager(S,4,10); raise exception 'non-finalist bet allowed'; exception when others then err := sqlerrm; assert err like 'Only the two finalists%', err; end;
  select score into sc from live_players where session_id=S and user_id=3;
  begin perform live_final_wager(S,3,sc+1); raise exception 'over-bet allowed'; exception when others then err := sqlerrm; assert err like 'Bet from 0%', err; end;
  begin perform live_final_wager(S,3,-1); raise exception 'negative bet allowed'; exception when others then err := sqlerrm; assert err like 'Bet from 0%', err; end;
  perform live_final_wager(S,3,sc);         -- Ben bets everything
  perform live_final_wager(S,3,500);        -- and changes his mind
  -- guesses before the board opens are refused
  begin perform live_final_guess(S,3,'dog',0); raise exception 'early guess'; exception when others then err := sqlerrm; assert err='Time is up', err; end;
  r := live_advance_action(S,1,'next',1,'final_wager'); assert r->>'status'='final_question';
  -- bets close once the board opens
  begin perform live_final_wager(S,2,1); raise exception 'late bet'; exception when others then err := sqlerrm; assert err='Bets are closed', err; end;
  r := live_final_guess(S,3,'Dog',0); assert (r->>'hit')::boolean and (r->>'boardPoints')::int=40, 'ben dog '||r::text;
  r := live_final_guess(S,3,'dogs',0); assert not (r->>'hit')::boolean and (r->>'boardPoints')::int=40, 'ben dog twice counts once';
  r := live_final_guess(S,3,'zebra',-1); assert not (r->>'hit')::boolean;
  r := live_final_guess(S,2,'Cat',1); r := live_final_guess(S,2,'Fish',2); r := live_final_guess(S,2,'bird',4); assert (r->>'boardPoints')::int=48, 'ana 48';
  r := live_final_guess(S,2,'x',99); assert (r->>'boardPoints')::int=48, 'index out of range ignored';
  begin perform live_final_guess(S,4,'dog',0); raise exception 'non-finalist guess'; exception when others then err := sqlerrm; assert err like 'Only the two finalists%', err; end;
  r := live_advance_action(S,1,'reveal',1,'final_question'); assert r->>'status'='final_results';
  -- Ana (48) beat Ben (40): Ana never bet (0 change), Ben loses his 500
  assert (select change from live_finalists where session_id=S and user_id=3)=-500, 'ben loses bet';
  assert (select change from live_finalists where session_id=S and user_id=2)=0, 'ana no bet';
  assert (select score from live_players where session_id=S and user_id=3)=sc-500, 'ben score';
  r := live_advance_action(S,1,'reveal',1,'final_question'); assert not (r->>'changed')::boolean, 'reveal twice applies once';
  assert (select score from live_players where session_id=S and user_id=3)=sc-500, 'ben score once';
  r := live_advance_action(S,1,'next',1,'final_results'); assert r->>'status'='finished';
  -- guesses after the end are refused
  begin perform live_final_guess(S,2,'dog',0); raise exception 'guess after end'; exception when others then err := sqlerrm; assert err='Time is up', err; end;
  raise notice 'FULL GAME OK';
end $$;
-- the Showdown turned off, and a one-player game: the last Next finishes the game
insert into live_sessions(id,code,quiz_id,teacher_id,final_enabled) values ('00000000-0000-0000-0000-000000000002','ABCDEG',1,1,false),('00000000-0000-0000-0000-000000000003','ABCDEH',1,1,true);
insert into live_players(session_id,user_id,display_name) values ('00000000-0000-0000-0000-000000000002',2,'Ana'),('00000000-0000-0000-0000-000000000002',3,'Ben'),('00000000-0000-0000-0000-000000000003',2,'Ana');
do $$ declare r jsonb; FQ jsonb := '{"answers":[{"text":"a","points":1},{"text":"b","points":1},{"text":"c","points":1}]}'; s uuid;
begin
  foreach s in array array['00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003']::uuid[] loop
    perform live_advance_action(s,1,'start'); perform live_advance_action(s,1,'reveal'); perform live_advance_action(s,1,'next',null,null,FQ);
    perform live_advance_action(s,1,'reveal'); r := live_advance_action(s,1,'next',null,null,FQ);
    assert r->>'status'='finished', 'finishes without a showdown: '||r::text;
  end loop;
  -- old callers (3 arguments) still work
  r := live_advance_action('00000000-0000-0000-0000-000000000002'::uuid,1,'next'); assert not (r->>'changed')::boolean;
  -- a tie on the board keeps both bets
  raise notice 'OFF / ONE PLAYER / OLD CALLERS OK';
end $$;

insert into live_sessions(id,code,quiz_id,teacher_id) values ('00000000-0000-0000-0000-000000000006','ABCDEM',1,1),('00000000-0000-0000-0000-000000000007','ABCDEN',1,1);
insert into live_players(session_id,user_id,display_name,score) values ('00000000-0000-0000-0000-000000000006',2,'Ana',0),('00000000-0000-0000-0000-000000000006',3,'Ben',0),('00000000-0000-0000-0000-000000000007',2,'Ana',0),('00000000-0000-0000-0000-000000000007',3,'Ben',0);
do $$ declare r jsonb; FQ jsonb := '{"answers":[{"text":"Dog","points":40},{"text":"Cat","points":30},{"text":"Fish","points":12}]}'; s4 uuid := '00000000-0000-0000-0000-000000000006'; s5 uuid := '00000000-0000-0000-0000-000000000007';
begin
  perform live_advance_action(s4,1,'start'); perform live_submit_answer(s4,2,0,'A'); perform live_submit_answer(s4,3,0,'A');
  perform live_advance_action(s4,1,'reveal'); perform live_advance_action(s4,1,'next'); perform live_submit_answer(s4,2,1,'B');
  perform live_advance_action(s4,1,'reveal'); perform live_advance_action(s4,1,'next',null,null,FQ);
  perform live_final_wager(s4,2,700); perform live_final_wager(s4,3,300);
  perform live_advance_action(s4,1,'next');
  perform live_final_guess(s4,3,'dog',0); perform live_final_guess(s4,2,'cat',1);   -- Ben (2nd) wins 40 to 30
  perform live_advance_action(s4,1,'reveal');
  assert (select change from live_finalists where session_id=s4 and user_id=3)=300 and (select change from live_finalists where session_id=s4 and user_id=2)=-700, 'win/lose';
  -- tie: both find the same points, no bet changes
  perform live_advance_action(s5,1,'start'); perform live_submit_answer(s5,2,0,'A'); perform live_submit_answer(s5,3,0,'A');
  perform live_advance_action(s5,1,'reveal'); perform live_advance_action(s5,1,'next'); perform live_advance_action(s5,1,'reveal');
  perform live_advance_action(s5,1,'next',null,null,FQ); perform live_final_wager(s5,2,100); perform live_final_wager(s5,3,100);
  perform live_advance_action(s5,1,'next'); perform live_final_guess(s5,3,'dog',0); perform live_final_guess(s5,2,'dog',0);
  perform live_advance_action(s5,1,'reveal');
  assert (select sum(abs(change)) from live_finalists where session_id=s5)=0, 'tie keeps bets';
  raise notice 'WIN/LOSE AND TIE OK';
end $$;
