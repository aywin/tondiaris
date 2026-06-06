-- Schéma Supabase — Tondiaris
-- Exécuter dans l'éditeur SQL de Supabase

create table if not exists conversations (
    id          uuid primary key default gen_random_uuid(),
    title       text not null default 'Nouvelle conversation',
    llm_id      text not null default 'gemini',
    model_id    text not null default 'gemini-2.5-flash',
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);

create table if not exists messages (
    id              uuid primary key default gen_random_uuid(),
    conversation_id uuid not null references conversations(id) on delete cascade,
    role            text not null check (role in ('user', 'assistant')),
    content         text not null,
    model_id        text,
    created_at      timestamptz not null default now()
);

-- Index pour récupérer les messages d'une conversation rapidement
create index if not exists idx_messages_conversation_id on messages(conversation_id);

-- Mise à jour automatique de updated_at sur conversations
create or replace function update_updated_at()
returns trigger as $$
begin
    new.updated_at = now();
    return new;
end;
$$ language plpgsql;

drop trigger if exists trg_conversations_updated_at on conversations;
create trigger trg_conversations_updated_at
    before update on conversations
    for each row execute function update_updated_at();


-- ── Documents ──────────────────────────────────────────────────────────────────
-- Un document par (conversation, type) — state persisté entre sessions

create table if not exists documents (
    id              uuid primary key default gen_random_uuid(),
    conversation_id uuid not null references conversations(id) on delete cascade,
    doc_type        text not null,
    meta            jsonb not null default '{}',
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now(),
    unique(conversation_id, doc_type)
);

create table if not exists document_sections (
    id          uuid primary key default gen_random_uuid(),
    document_id uuid not null references documents(id) on delete cascade,
    key         text not null,
    title       text not null,
    content     text not null default '',
    position    integer not null default 0,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now(),
    unique(document_id, key)
);

create index if not exists idx_documents_conversation_id on documents(conversation_id);
create index if not exists idx_document_sections_document_id on document_sections(document_id);

drop trigger if exists trg_documents_updated_at on documents;
create trigger trg_documents_updated_at
    before update on documents
    for each row execute function update_updated_at();

drop trigger if exists trg_document_sections_updated_at on document_sections;
create trigger trg_document_sections_updated_at
    before update on document_sections
    for each row execute function update_updated_at();
