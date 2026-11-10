const db = require('../config/db');

async function migrar() {
  try {
    console.log('Iniciando migração de verificação de e-mail...');

    // 1. Adiciona a coluna somente se ela ainda não existir.
    const [colunas] = await db.query(
      "SHOW COLUMNS FROM usuarios LIKE 'email_verificado'"
    );

    if (colunas.length === 0) {
      await db.query(`
        ALTER TABLE usuarios
        ADD COLUMN email_verificado TINYINT(1) NOT NULL DEFAULT 0
      `);
      console.log('Coluna email_verificado criada.');
    } else {
      console.log('Coluna email_verificado já existe.');
    }

    // 2. Novos usuários começam com zero anúncios gratuitos.
    // Os saldos atuais dos usuários não são alterados.
    await db.query(`
      ALTER TABLE usuarios
      MODIFY COLUMN anuncios_gratuitos_restantes INT NOT NULL DEFAULT 0
    `);

    console.log('Padrão de anúncios gratuitos ajustado para zero.');

    // 3. Tabela de tokens de confirmação.
    await db.query(`
      CREATE TABLE IF NOT EXISTS tokens_verificacao_email (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        usuario_id INT NOT NULL,
        token_hash CHAR(64) NOT NULL,
        expira_em DATETIME NOT NULL,
        usado_em DATETIME DEFAULT NULL,
        criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_token_verificacao_hash (token_hash),
        KEY idx_token_verificacao_usuario (usuario_id),
        KEY idx_token_verificacao_expiracao (expira_em),
        CONSTRAINT fk_token_verificacao_usuario
          FOREIGN KEY (usuario_id)
          REFERENCES usuarios(id)
          ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    console.log('Tabela tokens_verificacao_email criada ou já existente.');
    console.log('Migração concluída.');
  } catch (error) {
    console.error('Erro na migração:', error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

migrar();
