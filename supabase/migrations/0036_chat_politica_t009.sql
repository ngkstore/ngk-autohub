-- T-009 (13/12/2026): robô de chat resolve sozinho e não promete retorno.
-- 1) Auditoria de toda gravação em plataforma feita por tarefa da fila.
create table if not exists public.plataforma_gravacoes (
  id bigserial primary key,
  tarefa text not null,
  marketplace text not null,
  loja_id uuid,
  alvo text not null,              -- conversation_id (chat) ou outro id do alvo
  acao text not null,              -- enviada | escalada_enviada | resolvida_sem_envio | fora_janela | erro
  texto text,
  motivo text,
  ok boolean not null default true,
  resposta jsonb,
  criado_em timestamptz not null default now()
);
create index if not exists plataforma_gravacoes_tarefa_idx on public.plataforma_gravacoes (tarefa, criado_em);
alter table public.plataforma_gravacoes enable row level security;

-- 2) Contagem real da tela Atendimento Pendente (a lista corta em 200).
create or replace function public.atendimento_pendente_contagem(p_loja_ids uuid[] default null)
returns table (loja_id uuid, marketplace text, motivo text, conversas bigint)
language sql
stable
as $function$
  select c.loja_id, c.marketplace, coalesce(nullif(c.motivo_escala, ''), 'sem motivo') as motivo, count(*) as conversas
  from chat_conversas c
  where c.escalada
    and (p_loja_ids is null or c.loja_id = any(p_loja_ids))
  group by 1, 2, 3
$function$;
