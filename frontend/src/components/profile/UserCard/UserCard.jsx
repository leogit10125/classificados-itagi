import { useEffect, useState } from "react";
import { PerfilAPI } from "../../../api/perfil";
import "./UserCard.css";

function UserCard() {
    const usuarioLocal = JSON.parse(
        localStorage.getItem("usuario") || "{}"
    );

    const [perfil, setPerfil] = useState({
        nome: usuarioLocal.nome || "Usuário",
        email: usuarioLocal.email || "",
        telefone: "",
        whatsapp_publico: 0
    });

    const [carregando, setCarregando] = useState(true);
    const [salvando, setSalvando] = useState(false);
    const [mensagem, setMensagem] = useState("");

    useEffect(() => {
        let ativo = true;

        async function carregarPerfil() {
            try {
                const dados = await PerfilAPI.dados();

                if (ativo) {
                    setPerfil({
                        nome: dados.nome || "Usuário",
                        email: dados.email || "",
                        telefone: dados.telefone || "",
                        whatsapp_publico: Number(dados.whatsapp_publico) === 1 ? 1 : 0
                    });
                }
            } catch (error) {
                if (ativo) {
                    setMensagem(error.message || "Erro ao carregar seus dados.");
                }
            } finally {
                if (ativo) setCarregando(false);
            }
        }

        carregarPerfil();

        return () => {
            ativo = false;
        };
    }, []);

    async function salvarContato(event) {
        event.preventDefault();
        setSalvando(true);
        setMensagem("");

        try {
            await PerfilAPI.atualizar({
                telefone: perfil.telefone,
                whatsapp_publico: perfil.whatsapp_publico
            });

            setMensagem("Configurações de contato salvas com sucesso.");
        } catch (error) {
            setMensagem(error.message || "Não foi possível salvar.");
        } finally {
            setSalvando(false);
        }
    }

    return (
        <div className="user-card">
            <div className="avatar">
                {perfil.nome.charAt(0).toUpperCase()}
            </div>

            <div className="user-info">
                <h3>{perfil.nome}</h3>
                <p>{perfil.email}</p>
                <span className="plano">Plano Gratuito</span>
            </div>

            <form className="user-contact-form" onSubmit={salvarContato}>
                <h4>Contato nos meus anúncios</h4>

                <label htmlFor="perfil-telefone">
                    Meu telefone / WhatsApp
                </label>

                <input
                    id="perfil-telefone"
                    type="tel"
                    value={perfil.telefone}
                    onChange={(event) => setPerfil({
                        ...perfil,
                        telefone: event.target.value
                    })}
                    placeholder="(DDD) 99999-9999"
                    maxLength={20}
                    disabled={carregando || salvando}
                />

                <label className="whatsapp-consent">
                    <input
                        type="checkbox"
                        checked={perfil.whatsapp_publico === 1}
                        onChange={(event) => setPerfil({
                            ...perfil,
                            whatsapp_publico: event.target.checked ? 1 : 0
                        })}
                        disabled={carregando || salvando}
                    />
                    <span>
                        Autorizo exibir meu telefone nos meus anúncios
                        para contato pelo WhatsApp.
                    </span>
                </label>

                <p className="contact-privacy">
                    Se desmarcar esta opção, seu telefone ficará oculto
                    para os visitantes dos anúncios.
                </p>

                <button
                    type="submit"
                    disabled={carregando || salvando}
                >
                    {carregando ? "Carregando..." : salvando ? "Salvando..." : "Salvar contato"}
                </button>

                {mensagem && (
                    <p className="contact-message" role="status">
                        {mensagem}
                    </p>
                )}
            </form>
        </div>
    );
}

export default UserCard;
