module.exports = (req, res, next) => {
    if (Number(req.usuario?.email_verificado) !== 1) {
        return res.status(403).json({
            error: "Confirme seu e-mail antes de publicar anúncios.",
            code: "EMAIL_NAO_VERIFICADO"
        });
    }

    next();
};