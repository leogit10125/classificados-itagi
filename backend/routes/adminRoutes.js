const express = require('express');
const db = require('../config/db');
const auth = require('../middleware/auth');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

// Todas as rotas exigem autenticação e permissão administrativa.
router.use(auth, requireAdmin);

function paginacao(req) {
    const limite = Math.min(Math.max(Number.parseInt(req.query.limite, 10) || 20, 1), 100);
    const pagina = Math.max(Number.parseInt(req.query.pagina, 10) || 1, 1);

    return {
        limite,
        pagina,
        offset: (pagina - 1) * limite
    };
}

// Resumo geral
router.get('/resumo', async (req, res) => {
    try {
        const [[usuarios]] = await db.query(
            'SELECT COUNT(*) AS total FROM usuarios'
        );

        const [[anuncios]] = await db.query(
            'SELECT COUNT(*) AS total FROM anuncios'
        );

        const [[pagamentos]] = await db.query(
            'SELECT COUNT(*) AS total FROM pagamentos'
        );

        return res.json({
            usuarios: Number(usuarios.total),
            anuncios: Number(anuncios.total),
            pagamentos: Number(pagamentos.total)
        });
    } catch (error) {
        console.error('[ADMIN] Erro no resumo:', error.message);
        return res.status(500).json({ error: 'Erro ao consultar o resumo administrativo.' });
    }
});

// Conceder anúncios gratuitos a um usuário
router.patch('/usuarios/:id/creditos', async (req, res) => {
    const id = Number(req.params.id);
    const quantidade = Number(req.body?.quantidade);

    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID de usuário inválido.' });
    }

    if (!Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > 1000) {
        return res.status(400).json({
            error: 'Informe uma quantidade inteira entre 1 e 1000.'
        });
    }

    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [usuarios] = await connection.query(
            `SELECT id, anuncios_gratuitos_restantes
             FROM usuarios
             WHERE id = ?
             FOR UPDATE`,
            [id]
        );

        if (!usuarios.length) {
            await connection.rollback();
            return res.status(404).json({
                error: 'Usuário não encontrado.'
            });
        }

        await connection.query(
            `UPDATE usuarios
             SET anuncios_gratuitos_restantes =
                 COALESCE(anuncios_gratuitos_restantes, 0) + ?
             WHERE id = ?`,
            [quantidade, id]
        );

        const [resultado] = await connection.query(
            `SELECT anuncios_gratuitos_restantes
             FROM usuarios
             WHERE id = ?`,
            [id]
        );

        await connection.commit();

        return res.json({
            message: `${quantidade} anúncios gratuitos liberados com sucesso.`,
            usuario_id: id,
            anuncios_gratuitos_restantes:
                Number(resultado[0].anuncios_gratuitos_restantes)
        });
    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => {});
        }

        console.error('[ADMIN] Erro ao conceder anúncios gratuitos:', error.message);

        return res.status(500).json({
            error: 'Erro ao liberar anúncios gratuitos.'
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// Listagem e pesquisa de usuários
router.get('/usuarios', async (req, res) => {
    try {
        const { limite, pagina, offset } = paginacao(req);
        const busca = String(req.query.busca || '').trim();

        const where = busca
            ? 'WHERE nome LIKE ? OR email LIKE ?'
            : '';

        const parametros = busca
            ? [`%${busca}%`, `%${busca}%`]
            : [];

        const [usuarios] = await db.query(
            `SELECT
                id, nome, email, telefone, role, email_verificado,
                status_conta,
                anuncios_gratuitos_restantes, pacote_anuncios,
                anuncios_pagos, created_at
             FROM usuarios
             ${where}
             ORDER BY id DESC
             LIMIT ? OFFSET ?`,
            [...parametros, limite, offset]
        );

        const [[contagem]] = await db.query(
            `SELECT COUNT(*) AS total FROM usuarios ${where}`,
            parametros
        );

        return res.json({
            usuarios,
            total: Number(contagem.total),
            pagina,
            limite
        });
    } catch (error) {
        console.error('[ADMIN] Erro ao listar usuários:', error.message);
        return res.status(500).json({ error: 'Erro ao consultar usuários.' });
    }
});


// Bloquear ou desbloquear usuário
router.patch('/usuarios/:id/status', async (req, res) => {
    const id = Number(req.params.id);
    const status = req.body?.status;

    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID de usuário inválido.' });
    }

    if (!['ativo', 'bloqueado'].includes(status)) {
        return res.status(400).json({
            error: 'Estado inválido. Use ativo ou bloqueado.'
        });
    }

    if (Number(req.usuario.id) === id) {
        return res.status(403).json({
            error: 'Você não pode alterar o estado da própria conta.'
        });
    }

    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [usuarios] = await connection.query(
            `SELECT id, role, status_conta
             FROM usuarios
             WHERE id = ?
             FOR UPDATE`,
            [id]
        );

        if (!usuarios.length) {
            await connection.rollback();
            return res.status(404).json({
                error: 'Usuário não encontrado.'
            });
        }

        const usuario = usuarios[0];

        if (usuario.role === 'admin') {
            await connection.rollback();
            return res.status(403).json({
                error: 'Não é permitido alterar o estado de uma conta administrativa.'
            });
        }

        if (usuario.status_conta === status) {
            await connection.rollback();
            return res.json({
                message: 'A conta já está nesse estado.',
                status: usuario.status_conta
            });
        }

        await connection.query(
            'UPDATE usuarios SET status_conta = ? WHERE id = ?',
            [status, id]
        );

        await connection.commit();

        return res.json({
            message: status === 'bloqueado'
                ? 'Usuário bloqueado com sucesso.'
                : 'Usuário desbloqueado com sucesso.',
            usuario_id: id,
            status
        });
    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => {});
        }

        console.error('[ADMIN] Erro ao alterar estado do usuário:', error.message);

        return res.status(500).json({
            error: 'Erro ao alterar o estado do usuário.'
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
});


// Listagem e pesquisa de anúncios
router.get('/anuncios', async (req, res) => {
    try {
        const { limite, pagina, offset } = paginacao(req);
        const busca = String(req.query.busca || '').trim();

        const where = busca ? 'WHERE titulo LIKE ?' : '';
        const parametros = busca ? [`%${busca}%`] : [];

        const [anuncios] = await db.query(
            `SELECT
                id, titulo, preco, categoria, localizacao,
                usuario_id, destaque, status, criado_em
             FROM anuncios
             ${where}
             ORDER BY id DESC
             LIMIT ? OFFSET ?`,
            [...parametros, limite, offset]
        );

        const [[contagem]] = await db.query(
            `SELECT COUNT(*) AS total FROM anuncios ${where}`,
            parametros
        );

        return res.json({
            anuncios,
            total: Number(contagem.total),
            pagina,
            limite
        });
    } catch (error) {
        console.error('[ADMIN] Erro ao listar anúncios:', error.message);
        return res.status(500).json({ error: 'Erro ao consultar anúncios.' });
    }
});

// Consulta de pagamentos
router.get('/pagamentos', async (req, res) => {
    try {
        const { limite, pagina, offset } = paginacao(req);

        const [pagamentos] = await db.query(
            `SELECT
                id, usuario_id, anuncio_id, plano, valor,
                status, metodo, transacao_id, created_at
             FROM pagamentos
             ORDER BY id DESC
             LIMIT ? OFFSET ?`,
            [limite, offset]
        );

        const [[contagem]] = await db.query(
            'SELECT COUNT(*) AS total FROM pagamentos'
        );

        return res.json({
            pagamentos,
            total: Number(contagem.total),
            pagina,
            limite
        });
    } catch (error) {
        console.error('[ADMIN] Erro ao listar pagamentos:', error.message);
        return res.status(500).json({ error: 'Erro ao consultar pagamentos.' });
    }
});

module.exports = router;
