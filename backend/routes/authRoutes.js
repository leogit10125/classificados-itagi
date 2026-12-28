// backend/routes/authRoutes.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const db = require('../config/db');
const auth = require('../middleware/auth');

// ---------------- CONFIGURAÇÃO DE EMAIL ----------------
const emailConfigurado = Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS);
const emailRemetente = process.env.EMAIL_FROM || process.env.EMAIL_USER;

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp-relay.brevo.com',
  port: Number(process.env.EMAIL_PORT) || 587,
  secure: false,
  ...(emailConfigurado ? {
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  } : {})
});

// Helper para validar formato de e-mail
const isEmailValido = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// Helper para criar hash SHA-256 seguro do token de redefinição
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// ---------------- ROTAS DE AUTENTICAÇÃO ----------------


// ---------------- VERIFICAÇÃO DE E-MAIL ----------------

const gerarTokenVerificacao = () => crypto.randomBytes(32).toString('hex');

async function criarTokenVerificacao(conexao, usuarioId, concederCreditos) {
  const [tokensAnteriores] = await conexao.query(
    `SELECT conceder_creditos
     FROM tokens_verificacao_email
     WHERE usuario_id = ? AND usado_em IS NULL
     FOR UPDATE`,
    [usuarioId]
  );

  const preservarCreditos = tokensAnteriores.some(
    item => Number(item.conceder_creditos) === 1
  );

  const deveConcederCreditos = Boolean(concederCreditos || preservarCreditos);

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);

  await conexao.query(
    `DELETE FROM tokens_verificacao_email
     WHERE usuario_id = ? AND usado_em IS NULL`,
    [usuarioId]
  );

  await conexao.query(
    `INSERT INTO tokens_verificacao_email
     (usuario_id, token_hash, expira_em, conceder_creditos)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 24 HOUR), ?)`,
    [usuarioId, tokenHash, deveConcederCreditos ? 1 : 0]
  );

  return token;
}

async function enviarEmailVerificacao(email, nome, token) {
  if (!emailConfigurado) {
    throw new Error('SMTP_BREVO_NAO_CONFIGURADO');
  }

  const frontendUrl = (
    process.env.FRONTEND_URL || 'https://www.itagiclassificados.com'
  ).replace(/\/$/, '');

  const link = `${frontendUrl}/confirmar-email?token=${encodeURIComponent(token)}`;

  const resultadoEnvio = await transporter.sendMail({
    from: emailRemetente,
    to: email,
    subject: 'Confirme seu e-mail - Itagi Classificados',
    text: `Olá, ${nome}! Confirme seu e-mail acessando: ${link}. Este link expira em 24 horas.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto">
        <h2>Bem-vindo ao Itagi Classificados!</h2>
        <p>Olá, ${nome.replace(/[<>&"]/g, '')}.</p>
        <p>Para confirmar seu endereço de e-mail, clique no botão abaixo:</p>
        <p>
          <a href="${link}"
             style="display:inline-block;padding:12px 22px;background:#f59e0b;color:#111;text-decoration:none;border-radius:6px">
            Confirmar meu e-mail
          </a>
        </p>
        <p>O link expira em 24 horas. Se você não solicitou este cadastro, ignore esta mensagem.</p>
      </div>
    `
  });

  console.info(
    `[EMAIL] Confirmação processada pelo SMTP. messageId=${resultadoEnvio.messageId || "indisponível"}; aceitos=${(resultadoEnvio.accepted || []).length}; rejeitados=${(resultadoEnvio.rejected || []).length}`
  );

  return resultadoEnvio;
}

// ---------------- CADASTRO ----------------

router.post(['/register', '/registro'], async (req, res) => {
  let conexao;

  try {
    const nome = String(req.body.nome || req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const senha = req.body.senha || req.body.password;
    const telefone = String(req.body.telefone || req.body.phone || '').trim();
    const whatsappPublico = req.body.whatsapp_publico === true ? 1 : 0;

    if (!nome || !email || !senha) {
      return res.status(400).json({
        error: 'Nome, email e senha são obrigatórios.'
      });
    }

    if (nome.length > 255 || telefone.length > 20) {
      return res.status(400).json({ error: 'Dados informados excedem o limite permitido.' });
    }

    if (typeof senha !== 'string' || senha.length < 8) {
      return res.status(400).json({
        error: 'A senha deve ter pelo menos 8 caracteres.'
      });
    }

    if (!isEmailValido(email) || email.length > 255) {
      return res.status(400).json({ error: 'Formato de e-mail inválido.' });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ error: 'Serviço de autenticação indisponível.' });
    }

    const senhaHash = await bcrypt.hash(senha, 12);

    conexao = await db.getConnection();
    await conexao.beginTransaction();

    const [existentes] = await conexao.query(
      'SELECT id FROM usuarios WHERE email = ? FOR UPDATE',
      [email]
    );

    if (existentes.length > 0) {
      await conexao.rollback();
      return res.status(409).json({
        error: 'Este e-mail já está cadastrado. Se necessário, solicite o reenvio da confirmação.'
      });
    }

    const [resultado] = await conexao.query(
      `INSERT INTO usuarios
       (nome, email, senha, telefone, anuncios_gratuitos_restantes,
        whatsapp_publico, email_verificado)
       VALUES (?, ?, ?, ?, 0, ?, 0)`,
      [nome, email, senhaHash, telefone, whatsappPublico]
    );

    const token = await criarTokenVerificacao(
      conexao,
      resultado.insertId,
      true
    );

    await conexao.commit();

    let emailEnviado = true;

    try {
      await enviarEmailVerificacao(email, nome, token);
    } catch (emailError) {
      emailEnviado = false;
      console.error('Falha no envio da confirmação de cadastro:', emailError.message);
    }

    return res.status(201).json({
      success: true,
      message: emailEnviado
        ? 'Cadastro criado! Confira seu e-mail para ativar sua conta.'
        : 'Cadastro criado, mas não foi possível enviar o e-mail. Solicite o reenvio da confirmação.',
      emailEnviado,
      emailPendente: true
    });

  } catch (error) {
    if (conexao) {
      try { await conexao.rollback(); } catch (_) {}
    }

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
    }

    console.error('Erro no cadastro:', error.message);
    return res.status(500).json({ error: 'Erro interno ao realizar cadastro.' });

  } finally {
    if (conexao) conexao.release();
  }
});

// ---------------- REENVIO DA CONFIRMAÇÃO ----------------

router.post('/reenviar-confirmacao', async (req, res) => {
  let conexao;

  const respostaGenerica = {
    success: true,
    message: 'Se houver uma conta pendente para este e-mail, enviaremos uma nova confirmação.'
  };

  try {
    const email = String(req.body.email || '').trim().toLowerCase();

    if (!isEmailValido(email)) {
      return res.json(respostaGenerica);
    }

    if (!emailConfigurado) {
      console.error('Reenvio indisponível: SMTP não configurado.');
      return res.json(respostaGenerica);
    }

    conexao = await db.getConnection();
    await conexao.beginTransaction();

    const [usuarios] = await conexao.query(
      `SELECT id, nome, email, email_verificado
       FROM usuarios WHERE email = ? FOR UPDATE`,
      [email]
    );

    if (!usuarios.length || Number(usuarios[0].email_verificado) === 1) {
      await conexao.commit();
      return res.json(respostaGenerica);
    }

    const usuario = usuarios[0];

    const [recentes] = await conexao.query(
      `SELECT id FROM tokens_verificacao_email
       WHERE usuario_id = ?
         AND criado_em >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)
       LIMIT 1`,
      [usuario.id]
    );

    if (recentes.length) {
      await conexao.commit();
      return res.json(respostaGenerica);
    }

    const token = await criarTokenVerificacao(
      conexao,
      usuario.id,
      false
    );

    await conexao.commit();

    try {
      await enviarEmailVerificacao(usuario.email, usuario.nome, token);
    } catch (emailError) {
      console.error('Falha no reenvio de confirmação:', emailError.message);
    }

    return res.json(respostaGenerica);

  } catch (error) {
    if (conexao) {
      try { await conexao.rollback(); } catch (_) {}
    }
    console.error('Erro no reenvio de confirmação:', error.message);
    return res.json(respostaGenerica);

  } finally {
    if (conexao) conexao.release();
  }
});

// ---------------- CONFIRMAR E-MAIL ----------------

router.post(['/confirmar-email', '/verify-email'], async (req, res) => {
  let conexao;

  try {
    const token = String(req.body.token || '');

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({ error: 'Link de confirmação inválido ou expirado.' });
    }

    const tokenHash = hashToken(token);

    conexao = await db.getConnection();
    await conexao.beginTransaction();

    const [tokens] = await conexao.query(
      `SELECT id, usuario_id, conceder_creditos
       FROM tokens_verificacao_email
       WHERE token_hash = ?
         AND usado_em IS NULL
         AND expira_em > NOW()
       FOR UPDATE`,
      [tokenHash]
    );

    if (!tokens.length) {
      await conexao.rollback();
      return res.status(400).json({
        error: 'Link de confirmação inválido, expirado ou já utilizado.'
      });
    }

    const registro = tokens[0];

    const [usuarios] = await conexao.query(
      'SELECT id, email_verificado FROM usuarios WHERE id = ? FOR UPDATE',
      [registro.usuario_id]
    );

    if (!usuarios.length) {
      await conexao.rollback();
      return res.status(400).json({ error: 'Conta não encontrada.' });
    }

    if (Number(usuarios[0].email_verificado) === 0) {
      await conexao.query(
        'UPDATE usuarios SET email_verificado = 1 WHERE id = ?',
        [registro.usuario_id]
      );

      if (Number(registro.conceder_creditos) === 1) {
        await conexao.query(
          `UPDATE usuarios
           SET anuncios_gratuitos_restantes = anuncios_gratuitos_restantes + 2
           WHERE id = ?`,
          [registro.usuario_id]
        );
      }
    }

    await conexao.query(
      'UPDATE tokens_verificacao_email SET usado_em = NOW() WHERE id = ?',
      [registro.id]
    );

    await conexao.commit();

    return res.json({
      success: true,
      message: 'E-mail confirmado com sucesso. Sua conta está ativada.'
    });

  } catch (error) {
    if (conexao) {
      try { await conexao.rollback(); } catch (_) {}
    }
    console.error('Erro ao confirmar e-mail:', error.message);
    return res.status(500).json({ error: 'Não foi possível confirmar o e-mail.' });

  } finally {
    if (conexao) conexao.release();
  }
});

// ---------------- LOGIN ----------------

router.post('/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const senha = req.body.senha || req.body.password;

    if (!email || !senha) {
      return res.status(400).json({ error: 'Email e senha são obrigatórios.' });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ error: 'Serviço de autenticação indisponível.' });
    }

    const [usuarios] = await db.query(
      `SELECT id, nome, email, telefone, senha, role, email_verificado,
              status_conta
       FROM usuarios WHERE email = ?`,
      [email]
    );

    if (!usuarios.length) {
      return res.status(401).json({ error: 'Email ou senha inválidos.' });
    }

    const user = usuarios[0];
    const senhaValida = await bcrypt.compare(senha, user.senha);

    if (!senhaValida) {
      return res.status(401).json({ error: 'Email ou senha inválidos.' });
    }

    if (user.status_conta === 'bloqueado') {
      return res.status(403).json({
        code: 'CONTA_BLOQUEADA',
        error: 'Esta conta está bloqueada. Entre em contato com o suporte.'
      });
    }

    if (Number(user.email_verificado) !== 1) {
      return res.status(403).json({
        code: 'EMAIL_NAO_VERIFICADO',
        error: 'Confirme seu e-mail antes de entrar. Você também pode solicitar o reenvio do link.'
      });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, nome: user.nome },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      success: true,
      token,
      user: {
        id: user.id,
        name: user.nome,
        nome: user.nome,
        email: user.email,
        telefone: user.telefone,
        role: user.role
      }
    });

  } catch (error) {
    console.error('Erro no login:', error.message);
    return res.status(500).json({ error: 'Erro interno ao realizar login.' });
  }
});

// ---------------- RESTAURAR SESSÃO ----------------

router.get('/verify', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({ error: 'Token não fornecido.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const [usuarios] = await db.query(
      `SELECT id, nome, email, telefone, role,
              anuncios_gratuitos_restantes, pacote_anuncios,
              email_verificado, status_conta
       FROM usuarios WHERE id = ?`,
      [decoded.id]
    );

    if (!usuarios.length) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    if (usuarios[0].status_conta === 'bloqueado') {
      return res.status(403).json({
        code: 'CONTA_BLOQUEADA',
        error: 'Esta conta está bloqueada. Entre em contato com o suporte.'
      });
    }

    if (Number(usuarios[0].email_verificado) !== 1) {
      return res.status(403).json({
        code: 'EMAIL_NAO_VERIFICADO',
        error: 'Confirme seu e-mail para acessar sua conta.'
      });
    }

    return res.json({ user: usuarios[0] });

  } catch (error) {
    console.error('Erro na verificação da sessão:', error.message);
    return res.status(401).json({ error: 'Token inválido ou sessão expirada.' });
  }
});


// =======================================================
// 🔐 ROTAS DE RECUPERAÇÃO DE SENHA (PADRÃO OWASP)
// =======================================================

// 📌 1. Solicitar redefinição (Aceita '/esqueci-senha' e '/recuperar-senha')
router.post(['/esqueci-senha', '/recuperar-senha'], async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'O email é obrigatório.' });
    }

    const emailLimpo = email.toLowerCase().trim();

    // 🛡️ Segurança: Resposta genérica para evitar enumeração de contas
    const respostaPadrao = { message: 'Se o email estiver cadastrado, você receberá um link de redefinição.' };

    const [userRows] = await db.query('SELECT id, nome FROM usuarios WHERE email = ?', [emailLimpo]);
    if (!userRows || userRows.length === 0) {
      return res.json(respostaPadrao);
    }

    const usuario = userRows[0];

    // Gera token aleatório de 64 caracteres
    const tokenClaro = crypto.randomBytes(32).toString('hex');
    
    // 🛡️ OWASP: Grava no banco apenas o HASH do token (evita roubo se o banco vazar)
    const tokenHash = hashToken(tokenClaro);
    const expiraEm = new Date(Date.now() + 3600000); // 1 hora de validade

    await db.query(
      `INSERT INTO password_resets (usuario_id, token, expira_em) 
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE token = VALUES(token), expira_em = VALUES(expira_em)`,
      [usuario.id, tokenHash, expiraEm]
    );

    const frontendUrl = process.env.FRONTEND_URL || 'https://www.itagiclassificados.com';
    const resetLink = `${frontendUrl}/redefinir-senha?token=${tokenClaro}`;

    if (!emailConfigurado) {
      console.warn('⚠️ EMAIL_USER e EMAIL_PASS não configurados. Link de recuperação:', resetLink);
      return res.json(respostaPadrao);
    }

    await transporter.sendMail({
      from: `"Itagi Classificados" <${emailRemetente}>`,
      to: emailLimpo,
      subject: 'Redefinição de Senha - Itagi Classificados',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #051937;">Recuperação de Senha</h2>
          <p>Olá, <strong>${usuario.nome}</strong>!</p>
          <p>Recebemos uma solicitação para redefinir a sua senha no <strong>Itagi Classificados</strong>.</p>
          <p>Clique no botão abaixo para cadastrar uma nova senha:</p>
          <div style="text-align: center; margin: 25px 0;">
            <a href="${resetLink}" style="background-color: #2563eb; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Redefinir Minha Senha</a>
          </div>
          <p style="color: #64748b; font-size: 13px;">Ou copie este link no seu navegador: <br><a href="${resetLink}">${resetLink}</a></p>
          <p style="color: #94a3b8; font-size: 12px; margin-top: 25px;">Este link expira em 1 hora. Se você não solicitou esta alteração, ignore este e-mail com segurança.</p>
        </div>
      `
    });

    console.log('✅ Email de redefinição enviado com sucesso para:', emailLimpo);
    res.json(respostaPadrao);

  } catch (error) {
    console.error('❌ Erro ao solicitar redefinição de senha:', error);
    res.status(500).json({ error: 'Erro ao processar solicitação de recuperação.' });
  }
});

// 📌 2. Verificar se o token é válido
router.get(['/resetar-senha/:token', '/redefinir-senha/:token'], async (req, res) => {
  try {
    const { token } = req.params;
    const tokenHash = hashToken(token);

    const [resets] = await db.query(
      'SELECT id FROM password_resets WHERE token = ? AND expira_em > NOW()',
      [tokenHash]
    );

    if (!resets || resets.length === 0) {
      return res.status(400).json({ error: 'Link de recuperação inválido ou expirado.' });
    }

    res.json({ valid: true });

  } catch (error) {
    console.error('❌ Erro ao verificar token de redefinição:', error);
    res.status(500).json({ error: 'Erro ao validar o link de recuperação.' });
  }
});

// 📌 3. Redefinir a senha (Efetivar nova senha)
router.post(['/resetar-senha/:token', '/redefinir-senha/:token'], async (req, res) => {
  try {
    const { token } = req.params;
    const { senha, novaSenha } = req.body;
    const senhaFinal = novaSenha || senha;

    if (!senhaFinal || senhaFinal.length < 6) {
      return res.status(400).json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' });
    }

    const tokenHash = hashToken(token);

    // Busca o registro com o hash do token dentro do prazo de validade
    const [resetRows] = await db.query(
      'SELECT * FROM password_resets WHERE token = ? AND expira_em > NOW()',
      [tokenHash]
    );

    if (!resetRows || resetRows.length === 0) {
      return res.status(400).json({ error: 'Link de recuperação inválido ou expirado.' });
    }

    const reset = resetRows[0];

    // Criptografa a nova senha com bcrypt
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(senhaFinal, salt);

    // Atualiza a senha do usuário
    await db.query(
      'UPDATE usuarios SET senha = ? WHERE id = ?',
      [hashedPassword, reset.usuario_id]
    );

    // Invalida o token imediatamente para não poder ser reutilizado
    await db.query('DELETE FROM password_resets WHERE usuario_id = ?', [reset.usuario_id]);

    console.log('✅ Senha redefinida com sucesso para o usuário ID:', reset.usuario_id);
    res.json({ message: 'Senha alterada com sucesso! Você já pode entrar com sua nova senha.' });

  } catch (error) {
    console.error('❌ Erro ao redefinir senha:', error);
    res.status(500).json({ error: 'Erro interno ao redefinir a senha.' });
  }
});



// ==========================================
// PERFIL DO USUÁRIO — TELEFONE E WHATSAPP
// ==========================================

router.get('/perfil', auth, async (req, res) => {
  try {
    const [usuarios] = await db.query(
      `SELECT id, nome, email, telefone, whatsapp_publico
       FROM usuarios
       WHERE id = ?`,
      [req.usuario.id]
    );

    if (!usuarios.length) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    return res.json(usuarios[0]);

  } catch (error) {
    console.error('Erro ao carregar perfil:', error.message);
    return res.status(500).json({ error: 'Não foi possível carregar o perfil.' });
  }
});

router.patch('/perfil', auth, async (req, res) => {
  try {
    const telefone = String(req.body.telefone || '').trim();
    const autorizacao = req.body.whatsapp_publico;

    if (telefone.length > 20) {
      return res.status(400).json({ error: 'Telefone excede o limite permitido.' });
    }

    if (![true, false, 0, 1].includes(autorizacao)) {
      return res.status(400).json({ error: 'Autorização de WhatsApp inválida.' });
    }

    const digitos = telefone.replace(/\D/g, '');

    if (telefone && ![10, 11, 12, 13].includes(digitos.length)) {
      return res.status(400).json({
        error: 'Informe um telefone válido com DDD.'
      });
    }

    if (Number(autorizacao) === 1 && !telefone) {
      return res.status(400).json({
        error: 'Informe seu telefone antes de autorizar a divulgação.'
      });
    }

    await db.query(
      `UPDATE usuarios
       SET telefone = ?, whatsapp_publico = ?
       WHERE id = ?`,
      [telefone || null, Number(autorizacao), req.usuario.id]
    );

    return res.json({
      success: true,
      message: 'Configurações de contato atualizadas.'
    });

  } catch (error) {
    console.error('Erro ao atualizar perfil:', error.message);
    return res.status(500).json({ error: 'Não foi possível atualizar o perfil.' });
  }
});


module.exports = router;