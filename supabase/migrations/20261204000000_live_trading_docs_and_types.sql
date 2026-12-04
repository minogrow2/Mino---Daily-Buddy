-- Live Trading overhaul:
-- 1. Allow tagging prop_accounts by account_type (prop_firm, demo, personal_live).
-- 2. Extend trading_documents with 'live_log' and 'live_note' kinds plus optional account_id
--    so each live account can keep its own inline Docs Logger & General Notes, while
--    account_id IS NULL holds general Live Trading journal notes outside any specific account.
-- Existing RLS policies on prop_accounts, trading_documents, and trading_document_pages remain active.

alter table public.prop_accounts
  add column if not exists account_type text not null default 'prop_firm'
  check (account_type in ('prop_firm', 'demo', 'personal_live'));

alter table public.trading_documents
  drop constraint if exists trading_documents_kind_check;

alter table public.trading_documents
  add constraint trading_documents_kind_check
  check (kind in ('concept', 'backtest', 'template', 'live_log', 'live_note'));

alter table public.trading_documents
  add column if not exists account_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'trading_documents_account_fk'
  ) then
    alter table public.trading_documents
      add constraint trading_documents_account_fk
      foreign key (user_id, account_id)
      references public.prop_accounts (user_id, id)
      on delete cascade;
  end if;
end $$;

create index if not exists trading_documents_account_idx
  on public.trading_documents (user_id, account_id, kind, archived, updated_at desc);
