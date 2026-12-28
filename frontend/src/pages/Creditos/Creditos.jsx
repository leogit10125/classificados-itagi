import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PacotesAPI } from "../../api/pacotes";
import "./Creditos.css";

function Creditos() {
  const [creditos, setCreditos] = useState(null);
  const [pacotes, setPacotes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [comprandoId, setComprandoId] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;

    async function carregarDados() {
      if (!localStorage.getItem("token")) {
        setCarregando(false);
        return;
      }

      try {
        const [dadosCreditos, dadosPacotes] = await Promise.all([
          PacotesAPI.creditos(),
          PacotesAPI.listar()
        ]);

        if (!ativo) return;

        setCreditos(dadosCreditos);
        setPacotes(Array.isArray(dadosPacotes) ? dadosPacotes : []);
      } catch (error) {
        if (ativo) {
          setErro(error.message || "Não foi possível carregar seus créditos.");
        }
      } finally {
        if (ativo) setCarregando(false);
      }
    }

    carregarDados();

    return () => {
      ativo = false;
    };
  }, []);

  async function comprarPacote(pacote) {
    if (!localStorage.getItem("token")) {
      setErro("Entre na sua conta para comprar créditos.");
      return;
    }

    try {
      setErro("");
      setComprandoId(pacote.id);

      const resultado = await PacotesAPI.comprar({
        pacoteId: pacote.id
      });

      if (resultado?.init_point) {
        window.location.assign(resultado.init_point);
      } else {
        setErro("O pagamento não retornou um endereço válido.");
      }
    } catch (error) {
      setErro(error.message || "Não foi possível iniciar a compra.");
    } finally {
      setComprandoId(null);
    }
  }

  const totalCreditos = creditos
    ? Number(creditos.anunciosGratuitosRestantes || 0) +
      Number(creditos.creditosPagosDisponiveis || 0)
    : 0;

  if (!localStorage.getItem("token")) {
    return (
      <main className="credits-page">
        <section className="credits-empty">
          <h1>Meus créditos</h1>
          <p>Entre na sua conta para consultar seu saldo.</p>
          <Link className="credits-primary-button" to="/login">
            Entrar na conta
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="credits-page">
      <header className="credits-header">
        <div>
          <span className="credits-eyebrow">SUA CONTA</span>
          <h1>Meus créditos</h1>
          <p>Acompanhe seu saldo e escolha um pacote para publicar mais anúncios.</p>
        </div>

        <Link className="credits-back-link" to="/perfil">
          Voltar ao meu painel
        </Link>
      </header>

      {erro && (
        <div className="credits-error" role="alert">
          {erro}
        </div>
      )}

      {carregando ? (
        <p className="credits-loading">Carregando suas informações...</p>
      ) : (
        <>
          <section className="credits-balance">
            <div className="credits-total">
              <span>Saldo total</span>
              <strong>{totalCreditos}</strong>
              <small>créditos disponíveis</small>
            </div>

            <div className="credits-breakdown">
              <div>
                <span>Anúncios gratuitos restantes</span>
                <strong>{creditos?.anunciosGratuitosRestantes ?? 0}</strong>
              </div>

              <div>
                <span>Créditos pagos disponíveis</span>
                <strong>{creditos?.creditosPagosDisponiveis ?? 0}</strong>
              </div>

              <div>
                <span>Anúncios publicados</span>
                <strong>{creditos?.totalAnuncios ?? 0}</strong>
              </div>
            </div>
          </section>

          <section className="credits-packages-section">
            <div className="credits-section-heading">
              <h2>Pacotes disponíveis</h2>
              <p>Escolha a quantidade de créditos que deseja adicionar.</p>
            </div>

            {pacotes.length === 0 ? (
              <p className="credits-loading">
                Nenhum pacote disponível no momento.
              </p>
            ) : (
              <div className="credits-packages-grid">
                {pacotes.map((pacote) => (
                  <article className="credits-package-card" key={pacote.id}>
                    {pacote.destaque && (
                      <span className="credits-package-badge">Destaque</span>
                    )}

                    <h3>{pacote.nome}</h3>
                    <strong className="credits-package-quantity">
                      {pacote.quantidade}
                    </strong>
                    <span className="credits-package-unit">créditos</span>

                    <p className="credits-package-price">
                      {Number(pacote.preco).toLocaleString("pt-BR", {
                        style: "currency",
                        currency: "BRL"
                      })}
                    </p>

                    <button
                      type="button"
                      className="credits-buy-button"
                      disabled={comprandoId !== null}
                      onClick={() => comprarPacote(pacote)}
                    >
                      {comprandoId === pacote.id
                        ? "Preparando pagamento..."
                        : "Comprar pacote"}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

export default Creditos;
