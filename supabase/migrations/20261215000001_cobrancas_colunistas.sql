-- ==============================================================================
-- MIGRATION: 20261215000001_cobrancas_colunistas.sql
-- DESCRIÇÃO: Logs de régua de cobrança via WhatsApp, status 'suspensa' em
--            colunas (se houver constraint) e correção do valor padrão de 97 -> 250.
-- ==============================================================================

-- 1. Garantir que o valor padrão na tabela configuracoes esteja atualizado para 250
update public.configuracoes
set valor = '250'::jsonb
where chave = 'colunista_mensalidade_valor'
  and valor::text in ('97', '"97"');

-- 2. Tabela de histórico / idempotência dos disparos de cobrança WhatsApp
create table if not exists public.assinaturas_cobrancas_logs (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid references public.portais(id) on delete cascade,
  assinatura_id uuid not null references public.assinaturas_colunistas(id) on delete cascade,
  colunista_id uuid not null references public.profiles(id) on delete cascade,
  etapa text not null check (etapa in ('D-3', 'D0', 'D+3', 'D+7', 'manual')),
  data_referencia date not null,
  canal text not null default 'whatsapp_api',
  status text not null default 'enviado' check (status in ('enviado', 'falha', 'nao_configurado', 'sem_telefone', 'manual')),
  telefone text,
  mensagem text,
  link_renovacao text,
  detalhe_erro text,
  created_at timestamptz not null default now()
);

create index if not exists idx_cobrancas_logs_assinatura
  on public.assinaturas_cobrancas_logs(assinatura_id, created_at desc);

create index if not exists idx_cobrancas_logs_colunista
  on public.assinaturas_cobrancas_logs(colunista_id, created_at desc);

-- Garante que cada etapa automática (D-3, D0, D+3, D+7) seja enviada no máximo 1x por ciclo de vencimento
create unique index if not exists uq_cobrancas_enviado_ciclo
  on public.assinaturas_cobrancas_logs(assinatura_id, etapa, data_referencia)
  where etapa in ('D-3', 'D0', 'D+3', 'D+7') and status = 'enviado';
