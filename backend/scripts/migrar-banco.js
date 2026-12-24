const db = require('../config/db');

async function garantirColunas(tabela, colunas) {
  for (const [nome, definicao] of Object.entries(colunas)) {
    const [encontradas] = await db.query(
      `SHOW COLUMNS FROM \`${tabela}\` LIKE ?`,
      [nome]
    );

    if (encontradas.length === 0) {
      await db.query(
        `ALTER TABLE \`${tabela}\` ADD COLUMN \`${nome}\` ${definicao}`
      );

      console.log(`[MIGRAÇÃO] Coluna criada: ${tabela}.${nome}`);
    }
  }
}

async function garantirIndiceUnicoTransacaoId() {
  const [indices] = await db.query(`
    SELECT INDEX_NAME
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'pagamentos'
      AND NON_UNIQUE = 0
    GROUP BY INDEX_NAME
    HAVING COUNT(*) = 1
       AND MAX(COLUMN_NAME = 'transacao_id') = 1
    LIMIT 1
  `);

  if (indices.length > 0) {
    console.log('[MIGRAÇÃO] Índice único de transacao_id já existe.');
    return;
  }

  const [duplicados] = await db.query(`
    SELECT transacao_id, COUNT(*) AS quantidade
    FROM pagamentos
    WHERE transacao_id IS NOT NULL
    GROUP BY transacao_id
    HAVING COUNT(*) > 1
    LIMIT 1
  `);

  if (duplicados.length > 0) {
    throw new Error(
      '[MIGRAÇÃO] Existem transações duplicadas. ' +
      'Índice único não foi criado para preservar os dados.'
    );
  }

  await db.query(`
    CREATE UNIQUE INDEX uq_pagamentos_transacao_id
    ON pagamentos (transacao_id)
  `);

  console.log('[MIGRAÇÃO] Índice único de transacao_id criado.');
}

async function migrarBanco() {
  console.log('[MIGRAÇÃO] Verificando estrutura do banco...');

  // USUÁRIOS
  await db.query(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INT NOT NULL AUTO_INCREMENT,
      nome VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      senha VARCHAR(255) NOT NULL,
      telefone VARCHAR(20) DEFAULT NULL,
      role VARCHAR(50) DEFAULT 'user',
      creditos INT DEFAULT 0,
      anuncios_gratuitos_restantes INT NOT NULL DEFAULT 0,
      anuncios_pagos INT NOT NULL DEFAULT 0,
      pacote_anuncios INT NOT NULL DEFAULT 0,
      whatsapp_publico TINYINT(1) NOT NULL DEFAULT 0,
      email_verificado TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_usuarios_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await garantirColunas('usuarios', {
    nome: 'VARCHAR(255) NULL',
    email: 'VARCHAR(255) NULL',
    senha: 'VARCHAR(255) NULL',
    telefone: 'VARCHAR(20) DEFAULT NULL',
    role: "VARCHAR(50) DEFAULT 'user'",
    creditos: 'INT DEFAULT 0',
    anuncios_gratuitos_restantes: 'INT NOT NULL DEFAULT 0',
    anuncios_pagos: 'INT NOT NULL DEFAULT 0',
    pacote_anuncios: 'INT NOT NULL DEFAULT 0',
    whatsapp_publico: 'TINYINT(1) NOT NULL DEFAULT 0',
    email_verificado: 'TINYINT(1) NOT NULL DEFAULT 0',
    status_conta: "VARCHAR(20) NOT NULL DEFAULT 'ativo'",
    created_at: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'
  });

  // Corrige somente os padrões, sem alterar os valores existentes.
  await db.query(`
    ALTER TABLE usuarios
    ALTER COLUMN anuncios_gratuitos_restantes SET DEFAULT 0
  `);

  await db.query(`
    ALTER TABLE usuarios
    ALTER COLUMN email_verificado SET DEFAULT 0
  `);

  // ANÚNCIOS
  await db.query(`
    CREATE TABLE IF NOT EXISTS anuncios (
      id INT NOT NULL AUTO_INCREMENT,
      titulo VARCHAR(255) NOT NULL,
      descricao TEXT DEFAULT NULL,
      preco DECIMAL(10,2) DEFAULT NULL,
      categoria VARCHAR(100) DEFAULT NULL,
      localizacao VARCHAR(100) DEFAULT NULL,
      imagens TEXT DEFAULT NULL,
      usuario_id INT DEFAULT NULL,
      destaque TINYINT(1) DEFAULT 0,
      views INT DEFAULT 0,
      status VARCHAR(50) DEFAULT 'active',
      criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      atualizado_em TIMESTAMP NULL DEFAULT NULL
        ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_anuncios_usuario (usuario_id),
      KEY idx_anuncios_status (status),
      CONSTRAINT fk_anuncios_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await garantirColunas('anuncios', {
    titulo: 'VARCHAR(255) NULL',
    descricao: 'TEXT DEFAULT NULL',
    preco: 'DECIMAL(10,2) DEFAULT NULL',
    categoria: 'VARCHAR(100) DEFAULT NULL',
    localizacao: 'VARCHAR(100) DEFAULT NULL',
    imagens: 'TEXT DEFAULT NULL',
    usuario_id: 'INT DEFAULT NULL',
    destaque: 'TINYINT(1) DEFAULT 0',
    views: 'INT DEFAULT 0',
    status: "VARCHAR(50) DEFAULT 'active'",
    criado_em: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP',
    atualizado_em: 'TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP'
  });

  // PAGAMENTOS
    // PAGAMENTOS
  await db.query(`
    CREATE TABLE IF NOT EXISTS pagamentos (
      id INT NOT NULL AUTO_INCREMENT,
      usuario_id INT NOT NULL,
      anuncio_id INT DEFAULT NULL,
      plano VARCHAR(50) DEFAULT NULL,
      valor DECIMAL(10,2) DEFAULT NULL,
      status VARCHAR(50) DEFAULT NULL,
      metodo VARCHAR(50) DEFAULT NULL,
      transacao_id VARCHAR(100) DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_pagamentos_usuario (usuario_id),
      KEY idx_pagamentos_anuncio (anuncio_id),
      CONSTRAINT fk_pagamentos_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE CASCADE,
      CONSTRAINT fk_pagamentos_anuncio
        FOREIGN KEY (anuncio_id) REFERENCES anuncios(id)
        ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Garante a coluna em bancos que já tinham a tabela pagamentos.
  await garantirColunas('pagamentos', {
    preference_id: 'VARCHAR(100) DEFAULT NULL',
    transacao_id: 'VARCHAR(100) DEFAULT NULL'
  });

  // Garante que uma transação não seja vinculada a mais de um pagamento.
  await garantirIndiceUnicoTransacaoId();

  // RECUPERAÇÃO DE SENHA
  await db.query(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id INT NOT NULL AUTO_INCREMENT,
      usuario_id INT NOT NULL,
      token VARCHAR(255) NOT NULL,
      expira_em DATETIME NOT NULL,
      criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_password_reset_usuario (usuario_id),
      UNIQUE KEY uq_password_reset_token (token),
      CONSTRAINT fk_password_reset_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // IMAGENS DOS ANÚNCIOS
  await db.query(`
    CREATE TABLE IF NOT EXISTS anuncio_images (
      id INT NOT NULL AUTO_INCREMENT,
      anuncio_id INT NOT NULL,
      imagem_path VARCHAR(255) NOT NULL,
      ordem INT DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_anuncio_images_anuncio (anuncio_id),
      CONSTRAINT fk_anuncio_images_anuncio
        FOREIGN KEY (anuncio_id) REFERENCES anuncios(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // TOKENS DE VERIFICAÇÃO DE E-MAIL
  await db.query(`
    CREATE TABLE IF NOT EXISTS tokens_verificacao_email (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      usuario_id INT NOT NULL,
      token_hash CHAR(64) NOT NULL,
      expira_em DATETIME NOT NULL,
      conceder_creditos TINYINT(1) NOT NULL DEFAULT 0,
      usado_em DATETIME DEFAULT NULL,
      criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_token_verificacao_hash (token_hash),
      KEY idx_token_verificacao_usuario (usuario_id),
      KEY idx_token_verificacao_expiracao (expira_em),
      CONSTRAINT fk_token_verificacao_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Compatibilidade com uma tabela de tokens já existente.
  await garantirColunas('tokens_verificacao_email', {
    conceder_creditos: 'TINYINT(1) NOT NULL DEFAULT 0'
  });

  console.log('[MIGRAÇÃO] Estrutura do banco verificada.');
}

module.exports = migrarBanco;
