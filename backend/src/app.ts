// ============================================================================
// APP.TS — Ponto central de configuração da API REST (Express + Segurança)
// ============================================================================

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './shared/config/env';
import { errorHandler } from './shared/middleware/errorHandler';

// Rotas do módulo IAM (Identidade, Acesso e Auditoria)
import authRoutes from './modules/iam/infrastructure/routes/auth.routes';
import userRoutes from './modules/iam/infrastructure/routes/user.routes';
import auditRoutes from './modules/iam/infrastructure/routes/audit.routes';

// Rotas do módulo Inventory (Núcleo WMS: Produtos, Lotes FEFO, Kardex, Quarentena e Compras)
import productRoutes from './modules/inventory/infrastructure/routes/product.routes';
import batchRoutes from './modules/inventory/infrastructure/routes/batch.routes';
import movementRoutes from './modules/inventory/infrastructure/routes/movement.routes';
import inspectionRoutes from './modules/inventory/infrastructure/routes/inspection.routes';
import locationRoutes from './modules/inventory/infrastructure/routes/location.routes';
import carrierRoutes from './modules/inventory/infrastructure/routes/carrier.routes';
import clientRoutes from './modules/inventory/infrastructure/routes/client.routes';
import categoryRoutes from './modules/inventory/infrastructure/routes/category.routes';
import supplierRoutes from './modules/inventory/infrastructure/routes/supplier.routes';
import purchaseOrderRoutes from './modules/inventory/infrastructure/routes/purchaseOrder.routes';
import reportRoutes from './modules/inventory/infrastructure/routes/report.routes';

// Rotas de Dashboard executivo, monitoramento (Healthcheck) e tarefas agendadas (Cron)
import dashboardRoutes from './modules/dashboard/infrastructure/routes/dashboard.routes';
import healthRoutes from './health/health.routes';
import cronRoutes from './modules/cron/cron.routes';

// Instância principal da aplicação Express
const app = express();

// Confia no 1º proxy reverso (necessário na Vercel para ler o IP real do cliente no Rate Limit)
app.set('trust proxy', 1);

// Helmet: adiciona cabeçalhos HTTP de segurança contra XSS, Clickjacking e MIME sniffing
app.use(helmet());

// CORS restrito: libera apenas domínios autorizados em CORS_ORIGINS (e localhost/127.0.0.1 fora de produção)
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (env.CORS_ORIGINS.includes(origin)) return callback(null, true);
      if (
        env.NODE_ENV !== 'production' &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true
  })
);

// Parser de JSON com limite de 5 MB (evita travamento por payloads abusivos e suporta importações)
app.use(express.json({ limit: '5mb' }));

// Rate Limiting: protege a API contra força bruta e DDoS (máx. 1.000 req por IP a cada 15 min)
// Validado no teste de carga Autocannon (cenário de pico com 50 conexões simultâneas -> HTTP 429)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false
});

// Aplica o limite de requisições em todas as rotas sob /api/
app.use('/api/', apiLimiter);

// ----------------------------------------------------------------------------
// Registro dos Endpoints da API REST (cada prefixo aponta para seu módulo)
// ----------------------------------------------------------------------------
app.use('/api/auth', authRoutes);                       // Login local, Google OAuth 2.0, JWT (Access/Refresh) e Logout
app.use('/api/users', userRoutes);                      // Gestão de usuários, perfis RBAC e aprovação de contas pendentes
app.use('/api/products', productRoutes);                // Catálogo de SKUs, estoque de segurança e importação .xlsx/.csv
app.use('/api/batches', batchRoutes);                   // Entrada de lotes, validade opcional (não perecíveis) e fila FEFO
app.use('/api/movements', movementRoutes);              // Expedição FEFO (com lock FOR UPDATE), Kardex e ajustes de estoque
app.use('/api/inspections', inspectionRoutes);          // Inspeção de qualidade e liberação/reprovação de lotes em Quarentena
app.use('/api/locations', locationRoutes);              // Endereçamento físico do armazém (corredor, prateleira, posição)
app.use('/api/carriers', carrierRoutes);                // Cadastro de transportadoras vinculadas à expedição
app.use('/api/clients', clientRoutes);                  // Cadastro de clientes destinatários da expedição
app.use('/api/categories', categoryRoutes);             // Categorias de produtos
app.use('/api/dashboard', dashboardRoutes);             // KPIs executivos, lotes a vencer, tendência 7d e perdas por vencimento
app.use('/api/health', healthRoutes);                   // Healthcheck da API e conexão com o PostgreSQL (usado em testes/monitoramento)
app.use('/api/suppliers', supplierRoutes);              // Cadastro de fornecedores usados nas entradas e Ordens de Compra
app.use('/api/purchase-orders', purchaseOrderRoutes);   // Ordens de Compra (ressuprimento automático com hash idempotente e recebimento atômico)
app.use('/api/audit', auditRoutes);                     // Consulta dos logs imutáveis (Audit_Log JSONB) em tempo real
app.use('/api/reports', reportRoutes);                  // Relatórios operacionais do inventário
app.use('/api/cron', cronRoutes);                       // Rotina diária (Vercel Cron) para expirar lotes vencidos automaticamente

// Middleware global de erros: captura qualquer erro das rotas e devolve resposta JSON padronizada
app.use(errorHandler);

// Exporta o app (usado pelo servidor local src/index.ts, testes Jest e adaptador serverless api/index.js)
export default app;
