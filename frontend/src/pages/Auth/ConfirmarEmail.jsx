import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import "./Auth.css";

function ConfirmarEmail() {
  const [params] = useSearchParams();
  const token = params.get("token");

  const [loading, setLoading] = useState(false);
  const [resultado, setResultado] = useState(null);

  async function confirmarEmail() {
    if (!token) {
      setResultado({
        sucesso: false,
        mensagem: "O link está incompleto. Solicite um novo e-mail de confirmação."
      });
      return;
    }

    try {
      setLoading(true);

      const response = await fetch("/api/auth/confirmar-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ token })
      });

      const dados = await response.json();

      if (!response.ok) {
        throw new Error(dados.error || "Não foi possível confirmar o e-mail.");
      }

      setResultado({
        sucesso: true,
        mensagem: dados.message || "E-mail confirmado com sucesso!"
      });

    } catch (error) {
      setResultado({
        sucesso: false,
        mensagem: error.message || "Erro ao confirmar o e-mail."
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Confirmar e-mail</h2>

        {!resultado && (
          <>
            <p>
              Confirme seu endereço de e-mail para ativar sua conta
              no Itagi Classificados.
            </p>

            {!token && (
              <div className="error-message">
                O link não contém um código de confirmação válido.
              </div>
            )}

            <button
              type="button"
              className="auth-button"
              onClick={confirmarEmail}
              disabled={loading || !token}
            >
              {loading ? "Confirmando..." : "Confirmar meu e-mail"}
            </button>
          </>
        )}

        {resultado && (
          <>
            <div className={resultado.sucesso ? "success-message" : "error-message"}>
              {resultado.mensagem}
            </div>

            {resultado.sucesso && (
              <p>
                Sua conta está ativada. Você já pode entrar e publicar seus anúncios.
              </p>
            )}

            <Link to="/login" className="auth-button">
              Ir para o login
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

export default ConfirmarEmail;
