-- =====================================================================
-- Smart Stock WMS - Supabase PostgreSQL Schema Sync & Security Hardening
-- Idempotent script: synchronizes missing columns/constraints/indexes,
-- enables RLS, adds restrictive deny-all policies for PostgREST roles
-- (anon, authenticated), revokes direct public/API privileges, tightens
-- default privileges, and pins function search_path.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Pin immutable search_path on all public functions
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_usuario_perfil()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.perfil_acesso (nome) VALUES (NEW.perfil) ON CONFLICT (nome) DO NOTHING;
  SELECT id_perfil INTO NEW.id_perfil FROM public.perfil_acesso WHERE nome = NEW.perfil;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_produto_categoria()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.categoria_produto (nome) VALUES (NEW.categoria) ON CONFLICT (nome) DO NOTHING;
  SELECT id_categoria INTO NEW.id_categoria FROM public.categoria_produto WHERE nome = NEW.categoria;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_ordem_compra_item()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.item_ordem_compra (id_ordem, sku, quantidade)
  VALUES (NEW.id_ordem, NEW.sku, NEW.quantidade_solicitada);
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regprocedure('public.update_updated_at_column()') IS NOT NULL THEN
    ALTER FUNCTION public.update_updated_at_column() SET search_path = '';
  END IF;
END
$$;

-- ---------------------------------------------------------------------
-- 2. Synchronize columns, constraints and indexes
-- ---------------------------------------------------------------------
ALTER TABLE public.usuario ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.lote ADD COLUMN IF NOT EXISTS numero_lote VARCHAR(100);
ALTER TABLE public.lote VALIDATE CONSTRAINT chk_lote_status;
ALTER TABLE public.lote DROP CONSTRAINT IF EXISTS chk_lote_validade;
ALTER TABLE public.lote ADD CONSTRAINT chk_lote_validade CHECK (data_validade > data_fabricacao);
ALTER TABLE public.lote DROP CONSTRAINT IF EXISTS chk_lote_qtd_disp;
ALTER TABLE public.lote ADD CONSTRAINT chk_lote_qtd_disp CHECK (quantidade_disponivel <= quantidade_inicial);

ALTER TABLE public.ordem_compra ADD COLUMN IF NOT EXISTS preco_unitario NUMERIC(10, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.ordem_compra ADD COLUMN IF NOT EXISTS acionado_por VARCHAR(50) NOT NULL DEFAULT 'SISTEMA';
ALTER TABLE public.ordem_compra ALTER COLUMN acionado_por TYPE VARCHAR(50);
ALTER TABLE public.ordem_compra ADD COLUMN IF NOT EXISTS observacoes VARCHAR(255);
ALTER TABLE public.ordem_compra DROP CONSTRAINT IF EXISTS chk_ordem_compra_status;
ALTER TABLE public.ordem_compra ADD CONSTRAINT chk_ordem_compra_status
  CHECK (status IN ('PENDENTE', 'ENVIADA', 'CONFIRMADA', 'ENTREGUE', 'CANCELADA', 'FALHA'));

CREATE INDEX IF NOT EXISTS idx_usuario_id_perfil ON public.usuario (id_perfil);
CREATE INDEX IF NOT EXISTS idx_produto_id_fornecedor ON public.produto (id_fornecedor);
CREATE INDEX IF NOT EXISTS idx_produto_id_categoria ON public.produto (id_categoria);
CREATE INDEX IF NOT EXISTS idx_lote_sku ON public.lote (sku);
CREATE INDEX IF NOT EXISTS idx_lote_id_localizacao ON public.lote (id_localizacao);
CREATE INDEX IF NOT EXISTS idx_lote_status_validade ON public.lote (status_fefo, data_validade);
CREATE INDEX IF NOT EXISTS idx_inspecao_id_lote ON public.inspecao_qualidade (id_lote);
CREATE INDEX IF NOT EXISTS idx_inspecao_id_inspetor ON public.inspecao_qualidade (id_inspetor);
CREATE INDEX IF NOT EXISTS idx_expedicao_id_cliente ON public.expedicao (id_cliente);
CREATE INDEX IF NOT EXISTS idx_expedicao_id_transportadora ON public.expedicao (id_transportadora);
CREATE INDEX IF NOT EXISTS idx_expedicao_id_usuario ON public.expedicao (id_usuario);
CREATE INDEX IF NOT EXISTS idx_item_expedicao_id_expedicao ON public.item_expedicao (id_expedicao);
CREATE INDEX IF NOT EXISTS idx_item_expedicao_id_lote ON public.item_expedicao (id_lote);
CREATE INDEX IF NOT EXISTS idx_ordem_compra_id_fornecedor ON public.ordem_compra (id_fornecedor);
CREATE INDEX IF NOT EXISTS idx_ordem_compra_sku ON public.ordem_compra (sku);
CREATE INDEX IF NOT EXISTS idx_ordem_compra_status ON public.ordem_compra (status);
CREATE INDEX IF NOT EXISTS idx_item_ordem_compra_id_ordem ON public.item_ordem_compra (id_ordem);
CREATE INDEX IF NOT EXISTS idx_item_ordem_compra_sku ON public.item_ordem_compra (sku);
CREATE INDEX IF NOT EXISTS idx_movimentacao_id_usuario ON public.movimentacao_estoque (id_usuario);
CREATE INDEX IF NOT EXISTS idx_movimentacao_data ON public.movimentacao_estoque (data_movimentacao DESC);
CREATE INDEX IF NOT EXISTS idx_log_auditoria_criado_em ON public.tb_log_auditoria (criado_em DESC);

-- ---------------------------------------------------------------------
-- 3. Enable Row Level Security (RLS) on all 16 public tables
--    Note: FORCE ROW LEVEL SECURITY is intentionally omitted so table
--    owner / backend role (postgres) retains uninterrupted access.
-- ---------------------------------------------------------------------
ALTER TABLE public.categoria_produto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cliente ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expedicao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fornecedor ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspecao_qualidade ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_expedicao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_ordem_compra ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.localizacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lote ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimentacao_estoque ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ordem_compra ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfil_acesso ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tb_log_auditoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transportadora ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuario ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- 4. Explicit restrictive deny-all policies for PostgREST API roles
-- ---------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'categoria_produto',
    'cliente',
    'expedicao',
    'fornecedor',
    'inspecao_qualidade',
    'item_expedicao',
    'item_ordem_compra',
    'localizacao',
    'lote',
    'movimentacao_estoque',
    'ordem_compra',
    'perfil_acesso',
    'produto',
    'tb_log_auditoria',
    'transportadora',
    'usuario'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    FOREACH tbl IN ARRAY tables LOOP
      EXECUTE format('DROP POLICY IF EXISTS deny_public_api_access ON public.%I;', tbl);
      EXECUTE format(
        'CREATE POLICY deny_public_api_access ON public.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);',
        tbl
      );
    END LOOP;
  END IF;
END
$$;

-- ---------------------------------------------------------------------
-- 5. Principle of Least Privilege: revoke direct grants & defaults
--    (Keep schema USAGE intact for PostgREST health/introspection)
-- ---------------------------------------------------------------------
DO $$
BEGIN
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
  REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
  REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;

    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
      REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
      REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
      REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
  END IF;
END
$$;

COMMIT;

-- ---------------------------------------------------------------------
-- 6. Reload PostgREST schema cache
-- ---------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
