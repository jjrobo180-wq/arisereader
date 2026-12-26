-- Live games: the Final Showdown, an optional last round (on by default, the teacher can turn it off).
-- After the last question the two players at the top of the leaderboard each bet some, all or none of
-- their points, then have FINAL seconds to name the answers on a Family Feud-style board. More board
-- points wins the bet, fewer loses it, a tie keeps it. The board question (its answers and points) is
-- chosen by the server from shared/liveFinal.ts and kept on the session when the round begins.
--
-- This also brings in live_advance_expected_question.sql's rule (a click meant for another question
-- does nothing), which the live database never got, and adds the same rule for the screen's status.

alter table public.live_sessions drop constraint if exists live_sessions_status_check;
alter table public.live_sessions add constraint live_sessions_status_check
  check (status in ('lobby','question','results','final_wager','final_question','final_results','finished'));
alter table public.live_sessions add column if not exists final_enabled boolean not null default true;
alter table public.live_sessions add column if not exists final_question_id text;
alter table public.live_sessions add column if not exists final_question jsonb;

create table if not exists public.live_finalists (
  session_id uuid not null,
  user_id integer not null,
  seat smallint not null check (seat in (1,2)),
  score_before integer not null,
  wager integer check (wager >= 0),
  guesses text[] not null default '{}',
  found integer[] not null default '{}',
  board_points integer not null default 0,
  change integer,
  primary key (session_id, user_id),
  unique (session_id, seat),
  foreign key (session_id, user_id) references public.live_players(session_id, user_id) on delete cascade
);
alter table public.live_finalists enable row level security;
revoke all on public.live_finalists from anon, authenticated;
grant all on public.live_finalists to service_role;

drop function if exists public.live_advance_action(uuid, integer, text);
drop function if exists public.live_advance_action(uuid, integer, text, integer);

create or replace function public.live_advance_action(p_session uuid, p_teacher integer, p_action text,
  p_question integer default null, p_status text default null, p_final jsonb default null)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  s public.live_sessions%rowtype;
  q_count integer;
  changed boolean := false;
  n_players integer;
  f1 public.live_finalists%rowtype;
  f2 public.live_finalists%rowtype;
  c1 integer; c2 integer;
begin
  if p_action not in ('start','reveal','next') then raise exception 'Invalid live quiz action'; end if;
  select * into s from public.live_sessions where id = p_session for update;
  if not found or s.teacher_id <> p_teacher then raise exception 'Session not found'; end if;

  -- A click meant for another question, or another step of the game, does nothing.
  if (p_action in ('reveal','next') and p_question is not null and s.current_question <> p_question)
     or (p_status is not null and s.status <> p_status) then
    return jsonb_build_object('status', s.status, 'currentQuestion', s.current_question, 'changed', false);
  end if;

  if p_action = 'start' then
    if s.status = 'lobby' then
      select jsonb_array_length(questions) into q_count from public.live_quizzes where id = s.quiz_id;
      if q_count < 1 then raise exception 'Quiz has no questions'; end if;
      update public.live_sessions set status = 'question', current_question = 0,
        question_started_at = clock_timestamp(), question_deadline = clock_timestamp() + interval '30 seconds'
      where id = p_session returning * into s;
      changed := true;
    end if;

  elsif p_action = 'reveal' then
    if s.status = 'question' then
      update public.live_sessions set status = 'results', question_deadline = null where id = p_session returning * into s;
      changed := true;
    elsif s.status = 'final_question' then
      select * into f1 from public.live_finalists where session_id = p_session and seat = 1;
      select * into f2 from public.live_finalists where session_id = p_session and seat = 2;
      c1 := coalesce(f1.wager, 0) * sign(f1.board_points - f2.board_points);
      c2 := coalesce(f2.wager, 0) * sign(f2.board_points - f1.board_points);
      update public.live_finalists set change = c1 where session_id = p_session and seat = 1;
      update public.live_finalists set change = c2 where session_id = p_session and seat = 2;
      update public.live_players set score = score + c1 where session_id = p_session and user_id = f1.user_id;
      update public.live_players set score = score + c2 where session_id = p_session and user_id = f2.user_id;
      update public.live_sessions set status = 'final_results', question_deadline = null where id = p_session returning * into s;
      changed := true;
    end if;

  elsif p_action = 'next' then
    if s.status = 'results' then
      select jsonb_array_length(questions) into q_count from public.live_quizzes where id = s.quiz_id;
      if s.current_question + 1 < q_count then
        update public.live_sessions set status = 'question', current_question = s.current_question + 1,
          question_started_at = clock_timestamp(), question_deadline = clock_timestamp() + interval '30 seconds'
        where id = p_session returning * into s;
      else
        select count(*) into n_players from public.live_players where session_id = p_session;
        if s.final_enabled and n_players >= 2 and p_final is not null
           and jsonb_typeof(p_final->'answers') = 'array' and jsonb_array_length(p_final->'answers') between 3 and 8 then
          delete from public.live_finalists where session_id = p_session;
          insert into public.live_finalists(session_id, user_id, seat, score_before)
            select p_session, user_id, row_number() over (order by score desc, joined_at asc, user_id asc), score
            from public.live_players where session_id = p_session
            order by score desc, joined_at asc, user_id asc limit 2;
          update public.live_sessions set status = 'final_wager', final_question = p_final, question_deadline = null
          where id = p_session returning * into s;
        else
          update public.live_sessions set status = 'finished', question_deadline = null where id = p_session returning * into s;
        end if;
      end if;
      changed := true;
    elsif s.status = 'final_wager' then
      update public.live_sessions set status = 'final_question',
        question_started_at = clock_timestamp(), question_deadline = clock_timestamp() + interval '45 seconds'
      where id = p_session returning * into s;
      changed := true;
    elsif s.status = 'final_results' then
      update public.live_sessions set status = 'finished', question_deadline = null where id = p_session returning * into s;
      changed := true;
    end if;
  end if;

  return jsonb_build_object('status', s.status, 'currentQuestion', s.current_question, 'changed', changed);
end;
$$;

-- A finalist's bet: 0 up to all of their points, changeable until the board opens.
create or replace function public.live_final_wager(p_session uuid, p_user integer, p_wager integer)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare s public.live_sessions%rowtype; pts integer;
begin
  select * into s from public.live_sessions where id = p_session for update;
  if not found or s.status <> 'final_wager' then raise exception 'Bets are closed'; end if;
  if not exists(select 1 from public.live_finalists where session_id = p_session and user_id = p_user) then
    raise exception 'Only the two finalists bet';
  end if;
  select score into pts from public.live_players where session_id = p_session and user_id = p_user;
  if p_wager is null or p_wager < 0 or p_wager > greatest(coalesce(pts, 0), 0) then
    raise exception 'Bet from 0 up to all of your points';
  end if;
  update public.live_finalists set wager = p_wager where session_id = p_session and user_id = p_user;
  return jsonb_build_object('wager', p_wager);
end;
$$;

-- A finalist's guess. The server matches it to the board (p_index, -1 for a miss); this keeps it, and
-- counts the answer's points once, while the board is open and the finalist has guesses left.
create or replace function public.live_final_guess(p_session uuid, p_user integer, p_guess text, p_index integer)
returns jsonb language plpgsql security invoker set search_path = public as $$
#variable_conflict use_column
declare s public.live_sessions%rowtype; f public.live_finalists%rowtype; pts integer := 0; is_new boolean := false;
begin
  select * into s from public.live_sessions where id = p_session for update;
  if not found or s.status <> 'final_question' or clock_timestamp() > s.question_deadline then
    raise exception 'Time is up';
  end if;
  select * into f from public.live_finalists where session_id = p_session and user_id = p_user for update;
  if not found then raise exception 'Only the two finalists play the board'; end if;
  if coalesce(array_length(f.guesses, 1), 0) >= 10 then raise exception 'No guesses left'; end if;
  if p_index is not null and p_index >= 0 and p_index < jsonb_array_length(s.final_question->'answers')
     and not (p_index = any(f.found)) then
    is_new := true;
    pts := coalesce((s.final_question->'answers'->p_index->>'points')::integer, 0);
  end if;
  update public.live_finalists set
    guesses = array_append(guesses, left(btrim(coalesce(p_guess, '')), 60)),
    found = case when is_new then array_append(found, p_index) else found end,
    board_points = board_points + pts
  where session_id = p_session and user_id = p_user returning * into f;
  return jsonb_build_object('found', to_jsonb(f.found), 'boardPoints', f.board_points, 'hit', is_new,
    'guessesLeft', 10 - coalesce(array_length(f.guesses, 1), 0));
end;
$$;

revoke all on function public.live_advance_action(uuid,integer,text,integer,text,jsonb),
  public.live_final_wager(uuid,integer,integer), public.live_final_guess(uuid,integer,text,integer)
  from public, anon, authenticated;
grant execute on function public.live_advance_action(uuid,integer,text,integer,text,jsonb),
  public.live_final_wager(uuid,integer,integer), public.live_final_guess(uuid,integer,text,integer)
  to service_role;
