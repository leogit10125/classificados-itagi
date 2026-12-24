// Proteção de acesso às rotas administrativas.
// Deve ser executado depois do middleware auth.js.

module.exports = (req, res, next) => {
    const usuario = req.usuario;

    if (!usuario) {
        return res.status(401).json({
            error: 'Autenticação necessária.',
            code: 'AUTH_REQUIRED'
        });
    }

    if (usuario.role !== 'admin') {
        return res.status(403).json({
            error: 'Acesso restrito à administração.',
            code: 'ADMIN_REQUIRED'
        });
    }

    next();
};
