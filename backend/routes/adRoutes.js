const express = require("express");
console.log("✅ adRoutes carregado");
const router = express.Router();
console.log("✅ Router criado");

const db = require("../config/db");
const upload = require("../middleware/upload");
const uploadToCloudinary = require("../middleware/uploadToCloudinary");
const authMiddleware = require("../middleware/auth");
const checkAdLimit = require("../middleware/checkAdLimit");
const requireVerifiedEmail = require("../middleware/requireVerifiedEmail");
const fs = require("fs");
const path = require("path");
const { cloudinary } = require("../config/cloudinary");


async function removerImagensCloudinary(files = []) {
    const publicIds = files
        .map(file => file.cloudinaryPublicId)
        .filter(Boolean);

    const resultados = await Promise.allSettled(
        publicIds.map(publicId =>
            cloudinary.uploader.destroy(publicId)
        )
    );

    resultados.forEach(resultado => {
        if (resultado.status === "rejected") {
            console.error(
                "Falha ao remover imagem do Cloudinary:",
                resultado.reason?.message
            );
        }
    });
}

/* ==========================================================
   PROCESSAR IMAGENS
========================================================== */

function processarImagens(imagensRaw) {

    try {

        if (!imagensRaw) return [];

        if (Array.isArray(imagensRaw))
            return imagensRaw;

        if (typeof imagensRaw === "string") {

            // JSON
            if (imagensRaw.startsWith("[")) {

                return JSON.parse(imagensRaw);

            }

            // CSV
            if (imagensRaw.includes(",")) {

                return imagensRaw
                    .split(",")
                    .map(img => img.trim())
                    .filter(Boolean);

            }

            return [imagensRaw];

        }

    } catch (err) {

        console.error("Erro ao converter imagens:", err);

    }

    return [];

}

/* ==========================================================
   ANÚNCIOS GRATUITOS
========================================================== */

async function getGratuitosRestantes(usuarioId) {

    const [rows] = await db.query(

        `SELECT anuncios_gratuitos_restantes
         FROM usuarios
         WHERE id = ?`,

        [usuarioId]

    );

    if (!rows.length) return 0;

    return rows[0].anuncios_gratuitos_restantes;

}

/* ==========================================================
   LISTAR TODOS OS ANÚNCIOS
========================================================== */
console.log("✅ Registrando rotas de anúncios...");
router.get("/", async (req, res) => {

    try {

        const query = `
            SELECT
                a.*,
                u.nome AS usuario_nome,
                CASE 
                    WHEN u.whatsapp_publico = 1 THEN u.telefone 
                    ELSE NULL 
                END AS telefone,
                u.whatsapp_publico
            FROM anuncios a
            LEFT JOIN usuarios u
                ON u.id = a.usuario_id
            WHERE a.status = 'active'
            ORDER BY a.destaque DESC, a.criado_em DESC
        `;
        const [rows] = await db.query(query);

        const anuncios = rows.map(ad => ({

            ...ad,

            preco: Number(ad.preco),

            imagens: processarImagens(ad.imagens)

        }));

        res.json(anuncios);

    } catch (err) {

        console.error(err);

        res.status(500).json({

            error: "Erro ao listar anúncios."

        });

    }

});

/* ==========================================================
   MEUS ANÚNCIOS
========================================================== */

router.get("/meus-anuncios",

authMiddleware,

async (req, res) => {

try{

const usuarioId=req.usuario.id;

const [rows]=await db.query(

`

SELECT

a.*,

u.nome usuario_nome,

u.telefone,

u.email

FROM anuncios a

LEFT JOIN usuarios u

ON u.id=a.usuario_id

WHERE a.usuario_id=?

ORDER BY a.criado_em DESC

`,

[usuarioId]

);

const anuncios=rows.map(ad=>({

...ad,

preco:Number(ad.preco),

imagens:processarImagens(ad.imagens)

}));

res.json({

success:true,

anuncios,

total:anuncios.length

});

}catch(err){

console.error(err);

res.status(500).json({

success:false,

error:"Erro ao buscar anúncios."

});

}

});

/* ==========================================================
   ANÚNCIOS DE UM USUÁRIO
========================================================== */

router.get("/usuario/:userId", async (req,res)=>{

try{

const {userId}=req.params;

const [rows]=await db.query(

`

SELECT *

FROM anuncios

WHERE usuario_id=?

ORDER BY criado_em DESC

`,

[userId]

);

const anuncios=rows.map(ad=>({

...ad,

preco:Number(ad.preco),

imagens:processarImagens(ad.imagens)

}));

res.json(anuncios);

}catch(err){

console.error(err);

res.status(500).json({

error:"Erro ao buscar anúncios."

});

}

});

/* ==========================================================
   DESTAQUES
========================================================== */

router.get("/destaques", async (req,res)=>{

try{

const [rows]=await db.query(

`

SELECT

a.*,

u.nome usuario_nome,

u.telefone

FROM anuncios a

LEFT JOIN usuarios u

ON u.id=a.usuario_id

WHERE

a.status='active'

AND

a.destaque=1

ORDER BY

a.criado_em DESC

LIMIT 5

`

);

const anuncios=rows.map(ad=>({

...ad,

preco:Number(ad.preco),

imagens:processarImagens(ad.imagens)

}));

res.json(anuncios);

}catch(err){

console.error(err);

res.status(500).json({

error:"Erro ao buscar destaques."

});

}

});
/* ==========================================================
   BUSCAR ANÚNCIO POR ID
========================================================== */

router.get("/:id", async (req, res) => {

    try {

        const { id } = req.params;


        const query = `
            SELECT
                a.*,
                u.nome AS usuario_nome,
                CASE
                    WHEN u.whatsapp_publico = 1 THEN u.telefone
                    ELSE NULL
                END AS telefone,
                u.whatsapp_publico
            FROM anuncios a
            LEFT JOIN usuarios u
                ON u.id = a.usuario_id
            WHERE a.id = ?
        `;

        const [rows] = await db.query(query, [id]);

        if (!rows.length) {

            return res.status(404).json({

                error: "Anúncio não encontrado."

            });

        }

        const anuncio = rows[0];

        res.json({

            ...anuncio,

            preco: Number(anuncio.preco),

            imagens: processarImagens(anuncio.imagens)

        });

    } catch (err) {

        console.error(err);

        res.status(500).json({

            error: "Erro ao buscar anúncio."

        });

    }

});

/* ==========================================================
   CRIAR NOVO ANÚNCIO
========================================================== */


router.post(
    "/",
    authMiddleware,
    requireVerifiedEmail,
    checkAdLimit,
    upload.array("imagens", 5),
    uploadToCloudinary,
    async (req, res) => {
        const usuarioId = req.usuario.id;
        let connection;
        let transacaoIniciada = false;
        let transacaoConfirmada = false;

        const rejeitar = async (status, dados) => {
            await removerImagensCloudinary(req.files || []);
            return res.status(status).json(dados);
        };

        try {
            const {
                titulo,
                descricao,
                preco,
                categoria,
                localizacao
            } = req.body;

            // Validações dos dados recebidos
            if (!titulo || typeof titulo !== "string" || titulo.trim().length < 3) {
                return await rejeitar(400, {
                    error: "O título deve ter pelo menos 3 caracteres."
                });
            }

            if (titulo.trim().length > 100) {
                return await rejeitar(400, {
                    error: "O título pode ter no máximo 100 caracteres."
                });
            }

            if (!descricao || typeof descricao !== "string" || descricao.trim().length < 5) {
                return await rejeitar(400, {
                    error: "A descrição deve ter pelo menos 5 caracteres."
                });
            }

            if (descricao.trim().length > 3000) {
                return await rejeitar(400, {
                    error: "A descrição pode ter no máximo 3000 caracteres."
                });
            }

            const precoNumerico = Number(preco);

            if (!Number.isFinite(precoNumerico) || precoNumerico < 0) {
                return await rejeitar(400, {
                    error: "Informe um preço válido (maior ou igual a zero)."
                });
            }

            if (precoNumerico > 99999999.99) {
                return await rejeitar(400, {
                    error: "O valor informado excede o limite máximo permitido."
                });
            }

            if (!categoria || typeof categoria !== "string" || categoria.trim() === "") {
                return await rejeitar(400, {
                    error: "Selecione uma categoria válida para o anúncio."
                });
            }

            if (!localizacao || typeof localizacao !== "string" || localizacao.trim() === "") {
                return await rejeitar(400, {
                    error: "A localização do anúncio é obrigatória."
                });
            }

            const imagens = (req.files || []).map(file => file.filename);

            // Obter uma conexão exclusiva para esta transação
            connection = await db.getConnection();

            await connection.beginTransaction();
            transacaoIniciada = true;

            // Bloquear a linha do usuário até o fim da transação
            const [usuarios] = await connection.query(
                `SELECT
                    anuncios_gratuitos_restantes,
                    pacote_anuncios,
                    anuncios_pagos
                 FROM usuarios
                 WHERE id = ?
                 FOR UPDATE`,
                [usuarioId]
            );

            if (!usuarios.length) {
                const erro = new Error("Usuário não encontrado.");
                erro.code = "USUARIO_NAO_ENCONTRADO";
                throw erro;
            }

            const usuario = usuarios[0];

            const gratuitos = Number(usuario.anuncios_gratuitos_restantes) || 0;
            const creditosPacote = Number(usuario.pacote_anuncios) || 0;
            const creditosPagos = Number(usuario.anuncios_pagos) || 0;

            // A decisão definitiva acontece com a linha bloqueada
            let tipoCredito;

            if (gratuitos > 0) {
                tipoCredito = "gratuito";
            } else if (creditosPacote > 0) {
                tipoCredito = "pacote";
            } else if (creditosPagos > 0) {
                tipoCredito = "pago";
            } else {
                const erro = new Error("Créditos insuficientes.");
                erro.code = "SEM_CREDITOS";
                throw erro;
            }

            // Inserir o anúncio dentro da mesma transação
            const [resultado] = await connection.query(
                `INSERT INTO anuncios (
                    titulo,
                    descricao,
                    preco,
                    categoria,
                    localizacao,
                    imagens,
                    usuario_id,
                    criado_em
                ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
                [
                    titulo.trim(),
                    descricao.trim(),
                    precoNumerico,
                    categoria.toLowerCase().trim(),
                    localizacao.toLowerCase().trim(),
                    JSON.stringify(imagens),
                    usuarioId
                ]
            );

            // Debitar exatamente um crédito
            let colunaCredito;

            if (tipoCredito === "gratuito") {
                colunaCredito = "anuncios_gratuitos_restantes";
            } else if (tipoCredito === "pacote") {
                colunaCredito = "pacote_anuncios";
            } else {
                colunaCredito = "anuncios_pagos";
            }

            const [debito] = await connection.query(
                `UPDATE usuarios
                 SET ${colunaCredito} = ${colunaCredito} - 1
                 WHERE id = ? AND ${colunaCredito} > 0`,
                [usuarioId]
            );

            if (debito.affectedRows !== 1) {
                throw new Error("Não foi possível confirmar o débito do crédito.");
            }

            let restantes;

            if (tipoCredito === "gratuito") {
                const [saldo] = await connection.query(
                    `SELECT anuncios_gratuitos_restantes
                     FROM usuarios
                     WHERE id = ?`,
                    [usuarioId]
                );

                restantes = Number(saldo[0].anuncios_gratuitos_restantes);
            }

            // Confirma anúncio e débito juntos
            await connection.commit();
            transacaoConfirmada = true;

            if (tipoCredito === "gratuito") {
                return res.status(201).json({
                    success: true,
                    id: resultado.insertId,
                    imagens,
                    restantes,
                    mensagem: `✅ Anúncio criado com sucesso. Restam ${restantes} anúncio(s) gratuito(s).`
                });
            }

            return res.status(201).json({
                success: true,
                id: resultado.insertId,
                imagens,
                mensagem: "✅ Anúncio publicado com sucesso."
            });

        } catch (err) {
            if (connection && transacaoIniciada && !transacaoConfirmada) {
                try {
                    await connection.rollback();
                } catch (erroRollback) {
                    console.error("Falha no rollback:", erroRollback.message);
                }
            }

            if (!transacaoConfirmada) {
                await removerImagensCloudinary(req.files || []);
            }

            if (err.code === "SEM_CREDITOS") {
                return res.status(402).json({
                    error: "Limite de anúncios gratuitos atingido.",
                    precisaPagar: true,
                    mensagem: "Você já utilizou seus 2 anúncios gratuitos. Adquira um pacote de créditos para continuar publicando."
                });
            }

            if (err.code === "USUARIO_NAO_ENCONTRADO") {
                return res.status(404).json({
                    error: "Usuário não encontrado."
                });
            }

            console.error("Erro ao criar anúncio:", err);

            return res.status(500).json({
                error: "Erro ao criar anúncio."
            });

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

/* ==========================================================
   TORNAR ANÚNCIO PREMIUM
========================================================== */

/* ==========================================================
   TORNAR ANÚNCIO PREMIUM (EXIGE E CONSOME 1 CRÉDITO)
========================================================== */
router.post(
    "/:id/destaque",
    authMiddleware,
    async (req, res) => {
        let connection;
        let transacaoIniciada = false;
        let transacaoConfirmada = false;

        try {
            const { id } = req.params;
            const usuarioId = req.usuario.id;

            connection = await db.getConnection();

            await connection.beginTransaction();
            transacaoIniciada = true;

            // 1. Bloquear o anúncio para evitar destaques simultâneos.
            const [anuncios] = await connection.query(
                `SELECT id, destaque
                 FROM anuncios
                 WHERE id = ? AND usuario_id = ?
                 FOR UPDATE`,
                [id, usuarioId]
            );

            if (!anuncios.length) {
                const erro = new Error("Anúncio não encontrado.");
                erro.code = "ANUNCIO_NAO_ENCONTRADO";
                throw erro;
            }

            if (Number(anuncios[0].destaque) === 1) {
                const erro = new Error("Este anúncio já está em destaque.");
                erro.code = "ANUNCIO_JA_DESTACADO";
                throw erro;
            }

            // 2. Bloquear a conta e consultar os três tipos de crédito.
            const [usuarios] = await connection.query(
                `SELECT
                    id,
                    anuncios_gratuitos_restantes,
                    pacote_anuncios,
                    anuncios_pagos
                 FROM usuarios
                 WHERE id = ?
                 FOR UPDATE`,
                [usuarioId]
            );

            if (!usuarios.length) {
                const erro = new Error("Usuário não encontrado.");
                erro.code = "USUARIO_NAO_ENCONTRADO";
                throw erro;
            }

            const usuario = usuarios[0];

            const gratuitos = Number(usuario.anuncios_gratuitos_restantes) || 0;
            const creditosPacote = Number(usuario.pacote_anuncios) || 0;
            const creditosAvulsos = Number(usuario.anuncios_pagos) || 0;

            // 3. Prioridade: gratuito, pacote e avulso.
            let colunaCredito;
            let tipoCredito;

            if (gratuitos > 0) {
                colunaCredito = "anuncios_gratuitos_restantes";
                tipoCredito = "gratuito";
            } else if (creditosPacote > 0) {
                colunaCredito = "pacote_anuncios";
                tipoCredito = "pacote";
            } else if (creditosAvulsos > 0) {
                colunaCredito = "anuncios_pagos";
                tipoCredito = "avulso";
            } else {
                const erro = new Error("Você não possui créditos disponíveis.");
                erro.code = "SEM_CREDITOS";
                throw erro;
            }

            // 4. Debitar exatamente um crédito.
            const [debito] = await connection.query(
                `UPDATE usuarios
                 SET ${colunaCredito} = ${colunaCredito} - 1
                 WHERE id = ? AND ${colunaCredito} > 0`,
                [usuarioId]
            );

            if (debito.affectedRows !== 1) {
                const erro = new Error("Não foi possível confirmar o débito.");
                erro.code = "FALHA_DEBITO";
                throw erro;
            }

            // 5. Ativar o destaque.
            const [atualizacao] = await connection.query(
                `UPDATE anuncios
                 SET destaque = 1
                 WHERE id = ? AND usuario_id = ?
                   AND (destaque IS NULL OR destaque = 0)`,
                [id, usuarioId]
            );

            if (atualizacao.affectedRows !== 1) {
                const erro = new Error("Não foi possível ativar o destaque.");
                erro.code = "FALHA_ATIVACAO";
                throw erro;
            }

            // 6. Registrar a operação no histórico financeiro.
            await connection.query(
                `INSERT INTO pagamentos
                    (usuario_id, plano, valor, status, metodo)
                 VALUES (?, 'destaque_anuncio', 0, 'pago', 'credito_saldo')`,
                [usuarioId]
            );

            // 7. Confirmar todas as operações juntas.
            await connection.commit();
            transacaoConfirmada = true;

            return res.json({
                success: true,
                message: "Anúncio promovido para destaque com sucesso! 1 crédito foi utilizado.",
                creditoUtilizado: tipoCredito
            });

        } catch (err) {
            if (connection && transacaoIniciada && !transacaoConfirmada) {
                try {
                    await connection.rollback();
                } catch (erroRollback) {
                    console.error("Falha no rollback do destaque:", erroRollback.message);
                }
            }

            if (err.code === "ANUNCIO_NAO_ENCONTRADO") {
                return res.status(404).json({ error: err.message });
            }

            if (err.code === "ANUNCIO_JA_DESTACADO") {
                return res.status(400).json({ error: err.message });
            }

            if (err.code === "USUARIO_NAO_ENCONTRADO") {
                return res.status(404).json({ error: err.message });
            }

            if (err.code === "SEM_CREDITOS") {
                return res.status(402).json({
                    error: "Você não possui créditos para destacar este anúncio.",
                    precisaCreditos: true
                });
            }

            console.error("Erro ao destacar anúncio:", err);

            return res.status(500).json({
                error: "Erro interno ao promover anúncio."
            });

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

/* ==========================================================
   EXCLUIR ANÚNCIO
========================================================== */

router.delete(
    "/:id",
    authMiddleware,
    async (req, res) => {

        try {

            const { id } = req.params;
            const usuarioId = req.usuario.id;

            // Buscar somente anúncio pertencente ao usuário logado
            const [rows] = await db.query(
                `
                SELECT id, imagens
                FROM anuncios
                WHERE id = ?
                AND usuario_id = ?
                `,
                [id, usuarioId]
            );

            if (!rows.length) {

                return res.status(404).json({
                    error: "Anúncio não encontrado."
                });

            }

            const anuncio = rows[0];

            // Processar nomes das imagens
            const imagens = processarImagens(anuncio.imagens);

            // Remover arquivos físicos
            for (const imagem of imagens) {

                if (!imagem) continue;

                const caminhoImagem = path.join(
                    __dirname,
                    "..",
                    "uploads",
                    imagem
                );

                try {

                    if (fs.existsSync(caminhoImagem)) {

                        fs.unlinkSync(caminhoImagem);

                        console.log(
                            `🗑️ Imagem removida: ${imagem}`
                        );

                    }

                } catch (erroImagem) {

                    console.error(
                        `⚠️ Erro ao remover imagem ${imagem}:`,
                        erroImagem.message
                    );

                }

            }

            // Remover anúncio
            await db.query(
                `
                DELETE FROM anuncios
                WHERE id = ?
                AND usuario_id = ?
                `,
                [id, usuarioId]
            );

            res.json({

                success: true,

                message: "Anúncio excluído com sucesso."

            });

        } catch (err) {

            console.error(err);

            res.status(500).json({

                error: "Erro ao excluir anúncio."

            });

        }

    }
);
/* ==========================================================
   ATUALIZAR ANÚNCIO
========================================================== */

router.put(
    "/:id",
    authMiddleware,
    async (req, res) => {

        try {

            const { id } = req.params;
            const usuarioId = req.usuario.id;

            const {
                titulo,
                descricao,
                preco,
                categoria,
                localizacao
            } = req.body;

            // Verificar se o anúncio pertence ao usuário
            const [rows] = await db.query(
                `
                SELECT id
                FROM anuncios
                WHERE id = ?
                AND usuario_id = ?
                `,
                [id, usuarioId]
            );

            if (!rows.length) {

                return res.status(404).json({
                    error: "Anúncio não encontrado."
                });

            }

            // Atualizar somente os dados do anúncio
            await db.query(
                `
                UPDATE anuncios
                SET
                    titulo = ?,
                    descricao = ?,
                    preco = ?,
                    categoria = ?,
                    localizacao = ?
                WHERE id = ?
                AND usuario_id = ?
                `,
                [
                    titulo,
                    descricao,
                    preco !== undefined && preco !== ""
                        ? Number(preco)
                        : null,
                    categoria,
                    localizacao,
                    id,
                    usuarioId
                ]
            );

            // Buscar anúncio atualizado
            const [atualizados] = await db.query(
                `
                SELECT *
                FROM anuncios
                WHERE id = ?
                AND usuario_id = ?
                `,
                [id, usuarioId]
            );

            const anuncio = atualizados[0];

            res.json({
                success: true,
                message: "Anúncio atualizado com sucesso.",
                anuncio: {
                    ...anuncio,
                    preco: Number(anuncio.preco),
                    imagens: processarImagens(anuncio.imagens)
                }
            });

        } catch (err) {

            console.error(err);

            res.status(500).json({
                error: "Erro ao atualizar anúncio."
            });

        }

    }
);
module.exports = router;