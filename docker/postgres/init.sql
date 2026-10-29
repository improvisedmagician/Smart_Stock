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
  data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE Usuario ADD COLUMN IF NOT EXISTS id_perfil INT REFERENCES Perfil_Acesso(id_perfil);

-- Mantem Usuario.id_perfil sincronizado com a coluna textual "perfil"
CREATE OR REPLACE FUNCTION fn_usuario_perfil() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO Perfil_Acesso (nome) VALUES (NEW.perfil) ON CONFLICT (nome) DO NOTHING;
  SELECT id_perfil INTO NEW.id_perfil FROM Perfil_Acesso WHERE nome = NEW.perfil;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_usuario_perfil ON Usuario;
CREATE TRIGGER trg_usuario_perfil BEFORE INSERT OR UPDATE OF perfil ON Usuario
  FOR EACH ROW EXECUTE FUNCTION fn_usuario_perfil();
UPDATE Usuario SET perfil = perfil;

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
CREATE OR REPLACE FUNCTION fn_produto_categoria() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO Categoria_Produto (nome) VALUES (NEW.categoria) ON CONFLICT (nome) DO NOTHING;
  SELECT id_categoria INTO NEW.id_categoria FROM Categoria_Produto WHERE nome = NEW.categoria;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_produto_categoria ON Produto;
CREATE TRIGGER trg_produto_categoria BEFORE INSERT OR UPDATE OF categoria ON Produto
  FOR EACH ROW EXECUTE FUNCTION fn_produto_categoria();
UPDATE Produto SET categoria = categoria;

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
  data_fabricacao DATE NOT NULL,
  data_validade DATE NOT NULL,
  quantidade_inicial INT NOT NULL CHECK (quantidade_inicial > 0),
  quantidade_disponivel INT NOT NULL CHECK (quantidade_disponivel >= 0),
  status_fefo VARCHAR(20) NOT NULL DEFAULT 'DISPONIVEL'
);
ALTER TABLE Lote ADD COLUMN IF NOT EXISTS id_localizacao UUID REFERENCES Localizacao(id_localizacao) ON DELETE SET NULL;
-- Inclui QUARENTENA (regra do TDD) e REPROVADO (resultado da inspecao de qualidade)
ALTER TABLE Lote DROP CONSTRAINT IF EXISTS chk_lote_status;
ALTER TABLE Lote ADD CONSTRAINT chk_lote_status
  CHECK (status_fefo IN ('DISPONIVEL', 'QUARENTENA', 'VENCIDO', 'ESGOTADO', 'REPROVADO')) NOT VALID;
CREATE INDEX IF NOT EXISTS idx_lote_fefo ON Lote (sku, data_validade ASC) WHERE status_fefo = 'DISPONIVEL';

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
  status VARCHAR(20) NOT NULL DEFAULT 'PENDENTE'
);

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
CREATE OR REPLACE FUNCTION fn_ordem_compra_item() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO Item_Ordem_Compra (id_ordem, sku, quantidade)
  VALUES (NEW.id_ordem, NEW.sku, NEW.quantidade_solicitada);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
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
INSERT INTO Usuario (nome, email, senha_hash, perfil) VALUES ('Administrador', 'admin@smartstock.com', '$2b$10$v2npm30bs1vzzkRkhCvuReeXxyy5XSUmtulbrAzsivEhVUz1Tel4O', 'GERENTE') ON CONFLICT (email) DO UPDATE SET senha_hash = EXCLUDED.senha_hash;
