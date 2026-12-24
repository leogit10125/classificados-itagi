// backend/routes/pacotesRoutes.js
const express = require('express');
const router = express.Router();
const db = require('../config/db');
const authMiddleware = require('../middleware/auth');
const {
  MercadoPagoConfig,
  Preference,
  Payment,
  WebhookSignatureValidator,
  InvalidWebhookSignatureError
} = require('mercadopago');

// Inicializa o Mercado Pago com o token do .env
const client = new MercadoPagoConfig({
  accessToken: process.env.MERCADO_PAGO_ACCESS_TOKEN || ''
});

// Lista fixa dos pacotes oficiais
const PACOTES_DISPONIVEIS = [
  { id: 1, nome: 'Básico', quantidade: 5, preco: 10.00, destaque: false },
  { id: 2, nome: 'Popular', quantidade: 12, preco: 20.00, destaque: false },
  { id: 3, nome: 'Destaque', quantidade: 30, preco: 40.00, destaque: true },
  { id: 4, nome: 'Anúncio Avulso', quantidade: 1, preco: 2.00, destaque: false }
];

// 1. Listar pacotes disponíveis
router.get('/', (req, res) => {
  res.json(PACOTES_DISPONIVEIS);
});

// 2. CRIAR PREFERÊNCIA DE COMPRA (Gera link do Mercado Pago com Pix/Cartão)
router.post('/comprar', authMiddleware, async (req, res) => {
  try {
    const usuarioId = req.usuario?.id;
    const { pacoteId } = req.body;

    if (!usuarioId) {
      return res.status(401).json({ error: 'Usuário não autenticado' });
    }

    const pacote = PACOTES_DISPONIVEIS.find(p => p.id === Number(pacoteId));
    if (!pacote) {
      return res.status(404).json({ error: 'Pacote não encontrado' });
    }

    // Busca dados do usuário (email e nome)
    const [userRows] = await db.query('SELECT id, nome, email FROM usuarios WHERE id = ?', [usuarioId]);
    const usuario = userRows[0];

    if (!usuario) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    const emailUsuario = String(usuario.email || '').trim();

    if (!emailUsuario || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailUsuario)) {
      return res.status(422).json({ error: 'O cadastro precisa ter um e-mail válido' });
    }

    // Registra intenção de pagamento como 'pendente' no MariaDB
    const [insertResult] = await db.query(
      `INSERT INTO pagamentos (usuario_id, plano, valor, status, metodo) 
       VALUES (?, ?, ?, 'pendente', 'mercadopago')`,
      [usuarioId, pacote.nome, pacote.preco]
    );
    const pagamentoIdInterno = insertResult.insertId;

    // URL base do seu site para redirecionamento após o pagamento
    const siteUrl = process.env.SITE_URL || 'https://www.itagiclassificados.com';

    // Cria a preferência na API do Mercado Pago
    const preference = new Preference(client);
    const resultado = await preference.create({
      body: {
        items: [
          {
            id: String(pacote.id),
            title: `Pacote ${pacote.nome} - ${pacote.quantidade} Créditos (${pacote.destaque ? 'Destaque' : 'Padrão'})`,
            quantity: 1,
            unit_price: Number(pacote.preco),
            currency_id: 'BRL'
          }
        ],
        payer: {
          email: emailUsuario,
          name: usuario?.nome || 'Cliente Itagi'
        },
        external_reference: String(pagamentoIdInterno),
        metadata: {
          usuario_id: usuarioId,
          quantidade_creditos: pacote.quantidade,
          pagamento_id_interno: pagamentoIdInterno
        },
        back_urls: {
          success: `${siteUrl}/anunciar?pagamento=sucesso`,
          pending: `${siteUrl}/anunciar?pagamento=pendente`,
          failure: `${siteUrl}/anunciar?pagamento=falha`
        },
        auto_return: 'approved',
        notification_url: `${siteUrl}/api/pacotes/webhook`
      }
    });

    // Confirma os dados retornados pelo Mercado Pago.
    const preferenceId = String(resultado?.id || '').trim();
    const checkoutUrl = String(resultado?.init_point || '').trim();

    if (!preferenceId || !checkoutUrl) {
      throw new Error('Mercado Pago retornou uma preferência incompleta.');
    }

    // Vincula a preferência ao pagamento interno pendente.
    const [updateResult] = await db.query(
      `UPDATE pagamentos
       SET preference_id = ?
       WHERE id = ?
         AND usuario_id = ?
         AND status = 'pendente'
         AND metodo = 'mercadopago'
         AND preference_id IS NULL`,
      [preferenceId, pagamentoIdInterno, usuarioId]
    );

    if (updateResult.affectedRows !== 1) {
      throw new Error('Não foi possível vincular a preferência ao pagamento interno.');
    }

    // Retorna a URL de checkout do Mercado Pago.
    res.json({
      success: true,
      init_point: checkoutUrl
    });

  } catch (error) {
    console.error('❌ Erro ao criar pagamento no Mercado Pago:', error);
    res.status(500).json({ error: 'Não foi possível iniciar o pagamento. Tente novamente.' });
  }
});

// 3. WEBHOOK AUTOMÁTICO (Mercado Pago avisa aqui quando o Pix foi pago!)
router.post('/webhook', async (req, res) => {
  let connection;

  try {
    const tipo = req.query.type || req.body?.type;

    // Outros eventos não são processados por esta integração.
    if (tipo !== 'payment') {
      return res.sendStatus(200);
    }

    const secret = process.env.MP_WEBHOOK_SECRET;

    if (!secret) {
      console.error('[WEBHOOK] MP_WEBHOOK_SECRET não configurada.');
      return res.sendStatus(500);
    }

    const paymentId = req.query['data.id'];
    const xSignature = req.headers['x-signature'];
    const xRequestId = req.headers['x-request-id'];

    if (!paymentId || !/^\d+$/.test(String(paymentId))) {
      console.error('[WEBHOOK] ID de pagamento ausente ou inválido.');
      return res.sendStatus(400);
    }

    // Valida a assinatura HMAC enviada pelo Mercado Pago.
    try {
      WebhookSignatureValidator.validate({
        xSignature,
        xRequestId,
        dataId: paymentId,
        secret,
        toleranceSeconds: 300
      });
    } catch (error) {
      if (error instanceof InvalidWebhookSignatureError) {
        console.warn('[WEBHOOK] Assinatura inválida:', {
          motivo: error.reason,
          requestId: error.requestId
        });
        return res.sendStatus(401);
      }

      throw error;
    }

    // Consulta a fonte oficial: API do Mercado Pago.
    const paymentClient = new Payment(client);
    const paymentInfo = await paymentClient.get({ id: paymentId });

    if (String(paymentInfo.id) !== String(paymentId)) {
      console.error('[WEBHOOK] ID retornado não corresponde à notificação.');
      return res.sendStatus(200);
    }

    // Somente pagamentos aprovados em produção e em reais geram créditos.
    if (
      paymentInfo.status !== 'approved' ||
      paymentInfo.live_mode !== true ||
      paymentInfo.currency_id !== 'BRL'
    ) {
      return res.sendStatus(200);
    }

    const metadata = paymentInfo.metadata || {};

    const numeroSeguro = valor => {
      const numero = Number(valor);
      return Number.isSafeInteger(numero) && numero > 0 ? numero : null;
    };

    const referenciaExterna = String(
      paymentInfo.external_reference || ''
    ).trim();

    const idReferencia = numeroSeguro(referenciaExterna);
    const idMetadata = numeroSeguro(metadata.pagamento_id_interno);
    const usuarioId = numeroSeguro(metadata.usuario_id);
    const creditosMetadata = numeroSeguro(metadata.quantidade_creditos);

    // Os dois identificadores são obrigatórios e devem corresponder.
    if (
      !idReferencia ||
      !idMetadata ||
      idReferencia !== idMetadata ||
      !usuarioId ||
      !creditosMetadata
    ) {
      console.error('[WEBHOOK] Metadados ou referência inconsistentes.');
      return res.sendStatus(200);
    }

    const pagamentoIdInterno = idReferencia;

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Bloqueia o registro durante a validação e o crédito.
    const [pagamentoRows] = await connection.query(
      `SELECT id, usuario_id, plano, valor, status, metodo, transacao_id
       FROM pagamentos
       WHERE id = ?
       FOR UPDATE`,
      [pagamentoIdInterno]
    );

    if (pagamentoRows.length === 0) {
      await connection.rollback();
      return res.sendStatus(200);
    }

    const pagamento = pagamentoRows[0];

    // Confere se a notificação pertence exatamente à compra registrada.
    const pacote = PACOTES_DISPONIVEIS.find(
      item => item.nome === pagamento.plano
    );

    const valorBancoCentavos = Math.round(Number(pagamento.valor) * 100);
    const valorMercadoPagoCentavos = Math.round(
      Number(paymentInfo.transaction_amount) * 100
    );

    if (
      pagamento.metodo !== 'mercadopago' ||
      Number(pagamento.usuario_id) !== usuarioId ||
      !pacote ||
      pacote.quantidade !== creditosMetadata ||
      !Number.isFinite(valorBancoCentavos) ||
      !Number.isFinite(valorMercadoPagoCentavos) ||
      valorBancoCentavos !== valorMercadoPagoCentavos
    ) {
      await connection.rollback();
      console.error('[WEBHOOK] Divergência entre pagamento e registro interno.');
      return res.sendStatus(200);
    }

    // Notificação repetida do mesmo pagamento: não credita novamente.
    if (pagamento.status === 'pago') {
      await connection.rollback();

      if (String(pagamento.transacao_id) === String(paymentInfo.id)) {
        return res.sendStatus(200);
      }

      console.error('[WEBHOOK] Registro já pago com outra transação.');
      return res.sendStatus(200);
    }

    if (
      pagamento.status !== 'pendente' ||
      (pagamento.transacao_id &&
        String(pagamento.transacao_id) !== String(paymentInfo.id))
    ) {
      await connection.rollback();
      return res.sendStatus(200);
    }

    // Impede que a mesma transação seja vinculada a outro pagamento.
    const [transacaoRows] = await connection.query(
      'SELECT id FROM pagamentos WHERE transacao_id = ? AND id <> ?',
      [String(paymentInfo.id), pagamentoIdInterno]
    );

    if (transacaoRows.length > 0) {
      await connection.rollback();
      console.error('[WEBHOOK] Transação já vinculada a outro registro.');
      return res.sendStatus(200);
    }

    const [creditoResult] = await connection.query(
      `UPDATE usuarios
       SET pacote_anuncios = pacote_anuncios + ?
       WHERE id = ?`,
      [pacote.quantidade, usuarioId]
    );

    if (creditoResult.affectedRows !== 1) {
      throw new Error('Usuário não encontrado para receber os créditos.');
    }

    const [pagamentoResult] = await connection.query(
      `UPDATE pagamentos
       SET status = 'pago', transacao_id = ?
       WHERE id = ? AND status = 'pendente'`,
      [String(paymentInfo.id), pagamentoIdInterno]
    );

    if (pagamentoResult.affectedRows !== 1) {
      throw new Error('Não foi possível confirmar a atualização do pagamento.');
    }

    await connection.commit();

    console.log(
      `[WEBHOOK] Pagamento #${paymentInfo.id} aprovado. ` +
      `${pacote.quantidade} créditos adicionados ao usuário #${usuarioId}.`
    );

    return res.sendStatus(200);

  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('[WEBHOOK] Erro no rollback:', rollbackError.message);
      }
    }

    console.error('[WEBHOOK] Erro ao processar notificação:', error.message);
    return res.sendStatus(500);

  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// 4. Verificar status dos créditos
router.get('/creditos', authMiddleware, async (req, res) => {
  try {
    const usuarioId = req.usuario?.id;

    if (!usuarioId) {
      return res.status(401).json({ error: 'Usuário não autenticado' });
    }
    
    const [userRows] = await db.query(
      'SELECT anuncios_gratuitos_restantes, pacote_anuncios, anuncios_pagos FROM usuarios WHERE id = ?',
      [usuarioId]
    );
    const usuario = userRows[0];

    const [adRows] = await db.query(
      'SELECT COUNT(*) as total FROM anuncios WHERE usuario_id = ?',
      [usuarioId]
    );
    const anunciosCount = adRows[0];

    const gratuitosUsados = 2 - (usuario?.anuncios_gratuitos_restantes || 0);
    const creditosPagos = (usuario?.pacote_anuncios || 0) + (usuario?.anuncios_pagos || 0);

    res.json({
      limiteGratuito: 2,
      anunciosGratuitosUsados: gratuitosUsados < 0 ? 0 : gratuitosUsados,
      anunciosGratuitosRestantes: usuario?.anuncios_gratuitos_restantes || 0,
      creditosPagosDisponiveis: creditosPagos,
      totalAnuncios: anunciosCount?.total || 0
    });

  } catch (error) {
    console.error('❌ Erro ao buscar créditos:', error);
    res.status(500).json({ error: 'Erro ao verificar créditos', details: error.message });
  }
});

module.exports = router;
