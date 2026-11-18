/**
 * ============================================================================
 * CONEXAO COM O BANCO DE DADOS (SUPABASE POSTGRESQL)
 * ============================================================================
 * Este arquivo gerencia o pool de conexoes ativas com o banco de dados
 * PostgreSQL 16 hospedado na nuvem (Supabase em Sao Paulo via Supavisor Pooler).
 * 
 * Localizacao original na arquitetura:
 * -> backend/src/shared/database/postgres.ts
 */

export { pgPool, connectPostgres } from '../shared/database/postgres';
