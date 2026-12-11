-- =====================================================================
-- Smart Stock WMS - Esquema completo do PostgreSQL (15 entidades)
-- Script IDEMPOTENTE: pode ser executado em um banco novo (docker) ou
-- sobre o banco ja existente (backend/run-migration.js) sem perder dados.
-- =====================================================================
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. Perfil_Acesso (IAM)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Perfil_Acesso (
  id_perfil SERIAL PRIMARY KEY,
  nome VARCHAR(30) NOT NULL UNIQUE,
  descricao VARCHAR(150)
);
INSERT INTO Perfil_Acesso (nome, descricao) VALUES
  ('OPERADOR', 'Executa entradas, expedicoes e consultas'),
  ('GERENTE', 'Acesso total: cadastros, usuarios, dashboard e auditoria')
ON CONFLICT (nome) DO NOTHING;

-- ---------------------------------------------------------------------
-- 2. Usuario (IAM)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Usuario (
  id_usuario UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  senha_hash VARCHAR(255) NOT NULL,
  perfil VARCHAR(30) NOT NULL DEFAULT 'OPERADOR',
  ativo BOOLEAN NOT NULL DEFAULT true,
  data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE Usuario ADD COLUMN IF NOT EXISTS id_perfil INT REFERENCES Perfil_Acesso(id_perfil);
ALTER TABLE Usuario ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT true;

-- Mantem Usuario.id_perfil sincronizado com a coluna textual "perfil"
CREATE OR REPLACE FUNCTION public.fn_usuario_perfil() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.perfil_acesso (nome) VALUES (NEW.perfil) ON CONFLICT (nome) DO NOTHING;
  SELECT id_perfil INTO NEW.id_perfil FROM public.perfil_acesso WHERE nome = NEW.perfil;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';
DROP TRIGGER IF EXISTS trg_usuario_perfil ON Usuario;
CREATE TRIGGER trg_usuario_perfil BEFORE INSERT OR UPDATE OF perfil ON Usuario
  FOR EACH ROW EXECUTE FUNCTION fn_usuario_perfil();
UPDATE Usuario SET perfil = perfil WHERE id_perfil IS NULL;

-- ---------------------------------------------------------------------
-- 3. Fornecedor
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Fornecedor (
  id_fornecedor UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cnpj VARCHAR(14) NOT NULL UNIQUE,
  razao_social VARCHAR(200) NOT NULL,
  lead_time_dias INT NOT NULL CHECK (lead_time_dias > 0)
);

-- ---------------------------------------------------------------------
-- 4. Categoria_Produto
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Categoria_Produto (
  id_categoria SERIAL PRIMARY KEY,
  nome VARCHAR(50) NOT NULL UNIQUE,
  descricao VARCHAR(150)
);

-- ---------------------------------------------------------------------
-- 5. Produto (Aggregate Root)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Produto (
  sku VARCHAR(50) PRIMARY KEY NOT NULL,
  id_fornecedor UUID NOT NULL REFERENCES Fornecedor(id_fornecedor),
  nome_produto VARCHAR(150) NOT NULL,
  categoria VARCHAR(50) NOT NULL,
  estoque_seguranca INT NOT NULL DEFAULT 0 CHECK (estoque_seguranca >= 0),
  unidade_medida VARCHAR(10) NOT NULL DEFAULT 'UN'
);
ALTER TABLE Produto ADD COLUMN IF NOT EXISTS id_categoria INT REFERENCES Categoria_Produto(id_categoria);

-- Mantem Produto.id_categoria sincronizado com a coluna textual "categoria"
CREATE OR REPLACE FUNCTION public.fn_produto_categoria() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.categoria_produto (nome) VALUES (NEW.categoria) ON CONFLICT (nome) DO NOTHING;
  SELECT id_categoria INTO NEW.id_categoria FROM public.categoria_produto WHERE nome = NEW.categoria;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';
DROP TRIGGER IF EXISTS trg_produto_categoria ON Produto;
CREATE TRIGGER trg_produto_categoria BEFORE INSERT OR UPDATE OF categoria ON Produto
  FOR EACH ROW EXECUTE FUNCTION fn_produto_categoria();
UPDATE Produto SET categoria = categoria WHERE id_categoria IS NULL;

-- ---------------------------------------------------------------------
-- 6. Localizacao (mapeamento fisico do armazem)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Localizacao (
  id_localizacao UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  corredor VARCHAR(20) NOT NULL,
  prateleira VARCHAR(20) NOT NULL,
  descricao VARCHAR(150),
  UNIQUE (corredor, prateleira)
);

-- ---------------------------------------------------------------------
-- 7. Lote
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Lote (
  id_lote UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku VARCHAR(50) NOT NULL REFERENCES Produto(sku),
  numero_lote VARCHAR(100),
  data_fabricacao DATE NOT NULL,
  data_validade DATE,
  quantidade_inicial INT NOT NULL CHECK (quantidade_inicial > 0),
  quantidade_disponivel INT NOT NULL CHECK (quantidade_disponivel >= 0),
  status_fefo VARCHAR(20) NOT NULL DEFAULT 'DISPONIVEL'
);
ALTER TABLE Lote ADD COLUMN IF NOT EXISTS id_localizacao UUID REFERENCES Localizacao(id_localizacao) ON DELETE SET NULL;
ALTER TABLE Lote ADD COLUMN IF NOT EXISTS numero_lote VARCHAR(100);
-- Inclui QUARENTENA (regra do TDD) e REPROVADO (resultado da inspecao de qualidade)
ALTER TABLE Lote DROP CONSTRAINT IF EXISTS chk_lote_status;
ALTER TABLE Lote ADD CONSTRAINT chk_lote_status
  CHECK (status_fefo IN ('DISPONIVEL', 'QUARENTENA', 'VENCIDO', 'ESGOTADO', 'REPROVADO')) NOT VALID;
ALTER TABLE Lote VALIDATE CONSTRAINT chk_lote_status;
ALTER TABLE Lote ALTER COLUMN data_validade DROP NOT NULL;
ALTER TABLE Lote DROP CONSTRAINT IF EXISTS chk_lote_validade;
ALTER TABLE Lote ADD CONSTRAINT chk_lote_validade CHECK (data_validade IS NULL OR data_validade > data_fabricacao);
ALTER TABLE Lote DROP CONSTRAINT IF EXISTS chk_lote_qtd_disp;
ALTER TABLE Lote ADD CONSTRAINT chk_lote_qtd_disp CHECK (quantidade_disponivel <= quantidade_inicial);
CREATE INDEX IF NOT EXISTS idx_lote_fefo ON Lote (sku, data_validade ASC NULLS LAST) WHERE status_fefo = 'DISPONIVEL';

-- ---------------------------------------------------------------------
-- 8. Inspecao_Qualidade (libera ou reprova lotes em QUARENTENA)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Inspecao_Qualidade (
  id_inspecao UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_lote UUID NOT NULL REFERENCES Lote(id_lote) ON DELETE CASCADE,
  id_inspetor UUID NOT NULL REFERENCES Usuario(id_usuario),
  aprovado BOOLEAN NOT NULL,
  observacao VARCHAR(255),
  data_inspecao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------------------------
-- 9. Cliente (destinatario das expedicoes)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Cliente (
  id_cliente UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  documento VARCHAR(18) NOT NULL UNIQUE,
  nome VARCHAR(150) NOT NULL,
  email VARCHAR(150),
  telefone VARCHAR(20)
);

-- ---------------------------------------------------------------------
-- 10. Transportadora
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Transportadora (
  id_transportadora UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cnpj VARCHAR(18) NOT NULL UNIQUE,
  nome VARCHAR(150) NOT NULL,
  telefone VARCHAR(20)
);

-- ---------------------------------------------------------------------
-- 11. Expedicao (documento de saida)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Expedicao (
  id_expedicao UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_cliente UUID REFERENCES Cliente(id_cliente),
  id_transportadora UUID REFERENCES Transportadora(id_transportadora),
  id_usuario UUID NOT NULL REFERENCES Usuario(id_usuario),
  data_saida TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  observacao VARCHAR(255)
);

-- ---------------------------------------------------------------------
-- 12. Item_Expedicao (lotes despachados em cada expedicao)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Item_Expedicao (
  id_item UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_expedicao UUID NOT NULL REFERENCES Expedicao(id_expedicao) ON DELETE CASCADE,
  id_lote UUID NOT NULL REFERENCES Lote(id_lote),
  quantidade INT NOT NULL CHECK (quantidade > 0)
);

-- ---------------------------------------------------------------------
-- 13. Ordem_Compra
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Ordem_Compra (
  id_ordem UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_fornecedor UUID NOT NULL REFERENCES Fornecedor(id_fornecedor),
  sku VARCHAR(50) NOT NULL REFERENCES Produto(sku),
  idempotency_hash VARCHAR(64) NOT NULL UNIQUE,
  quantidade_solicitada INT NOT NULL CHECK (quantidade_solicitada > 0),
  data_emissao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDENTE',
  preco_unitario NUMERIC(10, 2) NOT NULL DEFAULT 0,
  acionado_por VARCHAR(50) NOT NULL DEFAULT 'SISTEMA',
  observacoes VARCHAR(255)
);
ALTER TABLE Ordem_Compra ADD COLUMN IF NOT EXISTS preco_unitario NUMERIC(10, 2) NOT NULL DEFAULT 0;
ALTER TABLE Ordem_Compra ADD COLUMN IF NOT EXISTS acionado_por VARCHAR(50) NOT NULL DEFAULT 'SISTEMA';
ALTER TABLE Ordem_Compra ADD COLUMN IF NOT EXISTS observacoes VARCHAR(255);
ALTER TABLE Ordem_Compra DROP CONSTRAINT IF EXISTS chk_ordem_compra_status;
ALTER TABLE Ordem_Compra ADD CONSTRAINT chk_ordem_compra_status
  CHECK (status IN ('PENDENTE', 'ENVIADA', 'CONFIRMADA', 'ENTREGUE', 'CANCELADA', 'FALHA'));

-- ---------------------------------------------------------------------
-- 14. Item_Ordem_Compra
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Item_Ordem_Compra (
  id_item UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_ordem UUID NOT NULL REFERENCES Ordem_Compra(id_ordem) ON DELETE CASCADE,
  sku VARCHAR(50) NOT NULL REFERENCES Produto(sku),
  quantidade INT NOT NULL CHECK (quantidade > 0)
);

-- Toda Ordem_Compra gera automaticamente o seu Item_Ordem_Compra
CREATE OR REPLACE FUNCTION public.fn_ordem_compra_item() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.item_ordem_compra (id_ordem, sku, quantidade)
  VALUES (NEW.id_ordem, NEW.sku, NEW.quantidade_solicitada);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';
DROP TRIGGER IF EXISTS trg_ordem_compra_item ON Ordem_Compra;
CREATE TRIGGER trg_ordem_compra_item AFTER INSERT ON Ordem_Compra
  FOR EACH ROW EXECUTE FUNCTION fn_ordem_compra_item();
-- Retroativo: ordens ja existentes
INSERT INTO Item_Ordem_Compra (id_ordem, sku, quantidade)
SELECT o.id_ordem, o.sku, o.quantidade_solicitada FROM Ordem_Compra o
WHERE NOT EXISTS (SELECT 1 FROM Item_Ordem_Compra i WHERE i.id_ordem = o.id_ordem);

-- ---------------------------------------------------------------------
-- 15. Movimentacao_Estoque (Kardex)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Movimentacao_Estoque (
  id_movimentacao UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_lote UUID NOT NULL REFERENCES Lote(id_lote),
  id_usuario UUID REFERENCES Usuario(id_usuario),
  tipo VARCHAR(30) NOT NULL CHECK (tipo IN ('ENTRADA', 'SAIDA', 'AJUSTE', 'PERDA_VENCIMENTO')),
  quantidade INT NOT NULL CHECK (quantidade >= 0),
  observacao VARCHAR(255),
  data_movimentacao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_movimentacao_lote ON Movimentacao_Estoque (id_lote, data_movimentacao DESC);

-- ---------------------------------------------------------------------
-- Auditoria (trilha de seguranca)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tb_log_auditoria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id VARCHAR(255),
  usuario_nome VARCHAR(255),
  acao VARCHAR(50),
  tipo_entidade VARCHAR(50),
  entidade_id VARCHAR(255),
  valor_antigo JSONB,
  valor_novo JSONB,
  ip VARCHAR(50),
  criado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Seed Admin User
INSERT INTO Usuario (nome, email, senha_hash, perfil) VALUES ('Administrador', 'admin@smartstock.com', '$2b$10$v2npm30bs1vzzkRkhCvuReeXxyy5XSUmtulbrAzsivEhVUz1Tel4O', 'GERENTE') ON CONFLICT (email) DO NOTHING;

-- ---------------------------------------------------------------------
-- Indices para Chaves Estrangeiras e Consultas Frequentes
-- ---------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_usuario_id_perfil ON Usuario (id_perfil);
CREATE INDEX IF NOT EXISTS idx_produto_id_fornecedor ON Produto (id_fornecedor);
CREATE INDEX IF NOT EXISTS idx_produto_id_categoria ON Produto (id_categoria);
CREATE INDEX IF NOT EXISTS idx_lote_sku ON Lote (sku);
CREATE INDEX IF NOT EXISTS idx_lote_id_localizacao ON Lote (id_localizacao);
CREATE INDEX IF NOT EXISTS idx_lote_status_validade ON Lote (status_fefo, data_validade);
CREATE INDEX IF NOT EXISTS idx_inspecao_id_lote ON Inspecao_Qualidade (id_lote);
CREATE INDEX IF NOT EXISTS idx_inspecao_id_inspetor ON Inspecao_Qualidade (id_inspetor);
CREATE INDEX IF NOT EXISTS idx_expedicao_id_cliente ON Expedicao (id_cliente);
CREATE INDEX IF NOT EXISTS idx_expedicao_id_transportadora ON Expedicao (id_transportadora);
CREATE INDEX IF NOT EXISTS idx_expedicao_id_usuario ON Expedicao (id_usuario);
CREATE INDEX IF NOT EXISTS idx_item_expedicao_id_expedicao ON Item_Expedicao (id_expedicao);
CREATE INDEX IF NOT EXISTS idx_item_expedicao_id_lote ON Item_Expedicao (id_lote);
CREATE INDEX IF NOT EXISTS idx_ordem_compra_id_fornecedor ON Ordem_Compra (id_fornecedor);
CREATE INDEX IF NOT EXISTS idx_ordem_compra_sku ON Ordem_Compra (sku);
CREATE INDEX IF NOT EXISTS idx_ordem_compra_status ON Ordem_Compra (status);
CREATE INDEX IF NOT EXISTS idx_item_ordem_compra_id_ordem ON Item_Ordem_Compra (id_ordem);
CREATE INDEX IF NOT EXISTS idx_item_ordem_compra_sku ON Item_Ordem_Compra (sku);
CREATE INDEX IF NOT EXISTS idx_movimentacao_id_usuario ON Movimentacao_Estoque (id_usuario);
CREATE INDEX IF NOT EXISTS idx_movimentacao_data ON Movimentacao_Estoque (data_movimentacao DESC);
CREATE INDEX IF NOT EXISTS idx_log_auditoria_criado_em ON tb_log_auditoria (criado_em DESC);

-- ---------------------------------------------------------------------
-- Hardening de Seguranca (RLS, Politicas Restritivas e Privilegios Minimos)
-- Compativel com Supabase (roles anon/authenticated) e Postgres local.
-- ---------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.update_updated_at_column()') IS NOT NULL THEN
    ALTER FUNCTION public.update_updated_at_column() SET search_path = '';
  END IF;
END
$$;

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
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
  REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
  REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    FOREACH tbl IN ARRAY tables LOOP
      EXECUTE format('DROP POLICY IF EXISTS deny_public_api_access ON public.%I;', tbl);
      EXECUTE format(
        'CREATE POLICY deny_public_api_access ON public.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);',
        tbl
      );
    END LOOP;

    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;

    ALTER DEFAULT PRIVILEGES IN SCHEMA public
      REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public
      REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public
      REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
  END IF;
END
$$;
