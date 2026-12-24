// =====================================
// IMPORTS
// =====================================
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');

// =====================================
// CONFIGURAÇÃO INICIAL E AMBIENTE
// =====================================
dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET;

// Trava de segurança no boot
if (!JWT_SECRET) {
  console.error('❌ ERRO CRÍTICO: JWT_SECRET não configurado nas variáveis de ambiente!');
  process.exit(1);
}

console.log('📦 Configuração carregada:');
console.log(`   DB_HOST: ${process.env.DB_HOST || 'não informado'}`);
console.log(`   DB_NAME: ${process.env.DB_NAME || 'não informado'}`);

// =====================================
// CRIAÇÃO DO APP
// =====================================
const app = express();

// 🛡️ Remove a assinatura "X-Powered-By: Express"
app.disable('x-powered-by');

// 🛡️ CRUCIAL: Identifica o IP real do usuário atrás de Nginx/Cloudflare/Dado Cloud
app.set('trust proxy', 1);

// =====================================
// CONEXÃO COM O BANCO DE DADOS
// =====================================
const db = require('./config/db');

// =====================================
// CABEÇALHOS DE SEGURANÇA HTTP (OWASP DEFENSE)
// =====================================
app.use((req, res, next) => {
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
});

// =====================================
// CONTROLE DE ACESSO (CORS)
// =====================================
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'https://www.itagiclassificados.com',
  'https://itagiclassificados.com',
  'http://localhost:5173',
  'http://localhost:3000'
].filter(Boolean);

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// ========================================================
// 🛡️ SISTEMA COMPLETO DE RATE LIMITING (POR CATEGORIA)
// ========================================================


// ========================================================
// SISTEMA DE RATE LIMITING
// ========================================================

// 1. LOGIN: até 5 tentativas com falha em 15 minutos
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Muitas tentativas com senha incorreta. Aguarde 15 minutos.'
  }
});

// 2. CADASTRO: até 5 tentativas por hora
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Limite de criação de contas atingido. Tente novamente mais tarde.'
  }
});

// 3. RECUPERAÇÃO DE SENHA: até 3 solicitações por hora
const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Muitas solicitações de recuperação. Aguarde uma hora.'
  }
});

// 4. VALIDAÇÃO E REDEFINIÇÃO DE SENHA: até 10 por 15 minutos
const passwordTokenLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Muitas tentativas de validação. Aguarde alguns minutos.'
  }
});

// 5. REENVIO DE CONFIRMAÇÃO: até 3 por hora
const resendEmailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Limite de reenvio atingido. Tente novamente mais tarde.'
  }
});

// 6. CONFIRMAÇÃO DE E-MAIL: até 10 por 15 minutos
const verifyEmailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Muitas tentativas de confirmação. Aguarde alguns minutos.'
  }
});

// 7. PAGAMENTOS: até 10 por 15 minutos
const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Muitas solicitações de pagamento. Aguarde alguns minutos.'
  }
});

// 8. LIMITE GLOBAL DA API: até 300 por 15 minutos
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Muitas requisições. Tente novamente mais tarde.'
  }
});

// ========================================================
// APLICAÇÃO DOS LIMITADORES
// ========================================================

// Proteção global
app.use('/api/', apiLimiter);

// Login: todos os aliases compartilham o mesmo limite
app.use(['/api/auth/login', '/api/login'], loginLimiter);

// Cadastro: todos os aliases compartilham o mesmo limite
app.use([
  '/api/auth/register',
  '/api/auth/registro',
  '/api/register',
  '/api/registro'
], registerLimiter);

// Solicitação de recuperação de senha
app.use([
  '/api/auth/esqueci-senha',
  '/api/auth/recuperar-senha',
  '/api/esqueci-senha',
  '/api/recuperar-senha'
], passwordResetLimiter);

// Validação e redefinição usando token
app.use([
  '/api/auth/resetar-senha',
  '/api/auth/redefinir-senha',
  '/api/resetar-senha',
  '/api/redefinir-senha'
], passwordTokenLimiter);

// Reenvio de confirmação
app.use([
  '/api/auth/reenviar-confirmacao',
  '/api/reenviar-confirmacao'
], resendEmailLimiter);

// Confirmação de e-mail
app.use([
  '/api/auth/confirmar-email',
  '/api/auth/verify-email',
  '/api/confirmar-email',
  '/api/verify-email'
], verifyEmailLimiter);

// Compra de créditos
app.use('/api/pacotes/comprar', checkoutLimiter);

// =====================================
// PARSERS E ARQUIVOS ESTÁTICOS
// =====================================
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Log de requisições
app.use((req, res, next) => {
  console.log(`📨 ${req.method} ${req.url}`);
  next();
});

// =====================================
// IMPORTS DAS ROTAS MODULARES
// =====================================
const authRoutes = require('./routes/authRoutes');
const adRoutes = require('./routes/adRoutes');
const statsRoutes = require('./routes/statsRoutes');
const categoriaRoutes = require('./routes/categoriaRoutes');
const pacotesRoutes = require('./routes/pacotesRoutes');
const adminRoutes = require('./routes/adminRoutes');

if (categoriaRoutes && typeof categoriaRoutes === 'function') {
  app.use('/api/categorias', categoriaRoutes);
  console.log('✅ Rota /api/categorias carregada');
}

if (authRoutes && typeof authRoutes === 'function') {
  app.use('/api/auth', authRoutes);
  app.use('/api', authRoutes);
  console.log('✅ Rota /api/auth carregada');
}

if (adRoutes && typeof adRoutes === 'function') {
  app.use('/api/ads', adRoutes);
  console.log('✅ Rota /api/ads carregada');
}

if (statsRoutes && typeof statsRoutes === 'function') {
  app.use('/api', statsRoutes);
  console.log('✅ Rota /api/stats carregada');
}

if (pacotesRoutes && typeof pacotesRoutes === 'function') {
  app.use('/api/pacotes', pacotesRoutes);
  console.log('✅ Rota /api/pacotes carregada');
}

if (adminRoutes && typeof adminRoutes === 'function') {
  app.use('/api/admin', adminRoutes);
  console.log('✅ Rota /api/admin carregada');
}

// =====================================
// // ROTA MEUS ANÚNCIOS
// =====================================
app.get('/api/meus-anuncios', async (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Não autorizado. Faça login novamente.',
      anuncios: []
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.id;

    const anunciosQuery = `
      SELECT a.*, a.categoria as categoria_nome
      FROM anuncios a
      WHERE a.usuario_id = ?
      ORDER BY a.criado_em DESC
    `;

    const [anuncios] = await db.query(anunciosQuery, [userId]);

    res.json({
      success: true,
      anuncios: anuncios || [],
      total: anuncios.length
    });
  } catch (error) {
    console.error('❌ Erro ao buscar anúncios:', error);
    res.status(401).json({
      success: false,
      error: 'Sessão expirada ou token inválido.',
      anuncios: []
    });
  }
});

// =====================================
// ROTAS DE STATUS E HEALTHCHECK
// =====================================
app.get('/api/status', (req, res) => {
  res.json({
    servidor: 'online',
    banco: 'MariaDB',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/test', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT COUNT(*) as total FROM usuarios');
    const usuarios = rows[0];
    res.json({ status: '✅ Conexão OK', total_usuarios: usuarios?.total || 0 });
  } catch (error) {
    console.error('❌ Erro no teste do banco:', error);
    res.status(500).json({ error: 'Falha ao conectar com o banco de dados.' });
  }
});

// =====================================
// SERVIR O FRONTEND REACT (PRODUÇÃO)
// =====================================
const possibleDistPaths = [
  '/usr/share/nginx/html',
  path.join(__dirname, '../frontend/dist'),
  '/app/frontend/dist'
];

const distPath = possibleDistPaths.find(p => fs.existsSync(p));

if (distPath) {
  console.log(`✅ Servindo frontend React da pasta: ${distPath}`);
  app.use(express.static(distPath));

  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ error: 'Endpoint da API não encontrado.' });
    }
    res.sendFile(path.join(distPath, 'index.html'));
  });
} else {
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Endpoint da API não encontrado.' });
  });
}

// ========================================================
// 🛡️ TRATAMENTO CENTRALIZADO DE ERROS (ERROR BOUNDARY)
// ========================================================
app.use((err, req, res, next) => {
  console.error('💥 Erro não tratado na aplicação:', err);
  res.status(err.status || 500).json({
    error: 'Ocorreu um erro interno no servidor. Tente novamente mais tarde.'
  });
});

// =====================================
// INICIALIZAÇÃO DO SERVIDOR
// =====================================
const PORT = process.env.PORT || process.env.BACKEND_PORT || 8080;
const migrarBanco = require('./scripts/migrar-banco');

migrarBanco()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Servidor seguro rodando na porta ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('❌ [MIGRAÇÃO] Falha crítica na inicialização:', error.message);
    process.exit(1);
  });