import React, { useEffect, useState, useCallback } from "react";
import { api } from "../../api/client";
import "./Admin.css";

const abas = ["Visão geral", "Usuários", "Anúncios", "Pagamentos"];

function Admin() {
    const [aba, setAba] = useState("Visão geral");
    const [resumo, setResumo] = useState(null);
    const [usuarios, setUsuarios] = useState([]);
    const [anuncios, setAnuncios] = useState([]);
    const [pagamentos, setPagamentos] = useState([]);
    const [busca, setBusca] = useState("");
    const [loading, setLoading] = useState(true);
    const [erro, setErro] = useState("");
    const [usuarioEmAtualizacao, setUsuarioEmAtualizacao] = useState(null);
    const [usuarioLiberandoCreditos, setUsuarioLiberandoCreditos] = useState(null);

    const carregarResumo = useCallback(async () => {
        const dados = await api("/admin/resumo");
        setResumo(dados);
    }, []);

    const carregarUsuarios = useCallback(async () => {
        const dados = await api(
            `/admin/usuarios?busca=${encodeURIComponent(busca)}`
        );
        setUsuarios(dados.usuarios || []);
    }, [busca]);
    const alterarStatusUsuario = async (id, status) => {
    const acao = status === "bloqueado" ? "bloquear" : "desbloquear";

    const confirmado = window.confirm(
        `Tem certeza de que deseja ${acao} este usuário?`
    );

    if (!confirmado) return;

    try {
        setUsuarioEmAtualizacao(id);
        setErro("");

        await api(`/admin/usuarios/${id}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status })
        });

        await carregarUsuarios();
    } catch (error) {
        setErro(error.message || "Não foi possível alterar o usuário.");
    } finally {
        setUsuarioEmAtualizacao(null);
    }
};

const liberarAnunciosGratuitos = async (id) => {
    const confirmado = window.confirm(
        "Deseja liberar 10 anúncios gratuitos para este usuário?"
    );

    if (!confirmado) return;

    try {
        setUsuarioLiberandoCreditos(id);
        setErro("");

        await api(`/admin/usuarios/${id}/creditos`, {
            method: "PATCH",
            body: JSON.stringify({ quantidade: 10 })
        });

        await carregarUsuarios();

        window.alert("10 anúncios gratuitos liberados com sucesso!");
    } catch (error) {
        setErro(error.message || "Não foi possível liberar os anúncios.");
    } finally {
        setUsuarioLiberandoCreditos(null);
    }
};
    const carregarAnuncios = useCallback(async () => {
        const dados = await api("/admin/anuncios");
        setAnuncios(dados.anuncios || []);
    }, []);

    const carregarPagamentos = useCallback(async () => {
        const dados = await api("/admin/pagamentos");
        setPagamentos(dados.pagamentos || []);
    }, []);

    const carregarDados = useCallback(async () => {
        try {
            setLoading(true);
            setErro("");

            if (aba === "Visão geral") await carregarResumo();
            if (aba === "Usuários") await carregarUsuarios();
            if (aba === "Anúncios") await carregarAnuncios();
            if (aba === "Pagamentos") await carregarPagamentos();

        } catch (error) {
            setErro(error.message || "Não foi possível carregar os dados.");
        } finally {
            setLoading(false);
        }
    }, [
        aba,
        carregarResumo,
        carregarUsuarios,
        carregarAnuncios,
        carregarPagamentos
    ]);

    useEffect(() => {
        carregarDados();
    }, [carregarDados]);

    return (
        <main className="admin-container">
            <header className="admin-header">
                <div>
                    <span className="admin-label">ITAGI CLASSIFICADOS</span>
                    <h1>Painel administrativo</h1>
                    <p>Gerenciamento da plataforma</p>
                </div>

                <button
                    className="admin-refresh"
                    onClick={carregarDados}
                    disabled={loading}
                >
                    Atualizar
                </button>
            </header>

            <nav className="admin-tabs">
                {abas.map((item) => (
                    <button
                        key={item}
                        className={aba === item ? "active" : ""}
                        onClick={() => setAba(item)}
                    >
                        {item}
                    </button>
                ))}
            </nav>

            {erro && (
                <div className="admin-error">
                    <strong>Não foi possível acessar os dados.</strong>
                    <p>{erro}</p>
                    <button onClick={carregarDados}>Tentar novamente</button>
                </div>
            )}

            {loading && !erro && (
                <p className="admin-loading">Carregando informações...</p>
            )}

            {!loading && !erro && aba === "Visão geral" && resumo && (
                <section className="admin-cards">
                    <article>
                        <span>Usuários cadastrados</span>
                        <strong>{resumo.usuarios}</strong>
                    </article>
                    <article>
                        <span>Anúncios publicados</span>
                        <strong>{resumo.anuncios}</strong>
                    </article>
                    <article>
                        <span>Pagamentos registrados</span>
                        <strong>{resumo.pagamentos}</strong>
                    </article>
                </section>
            )}

            {!loading && !erro && aba === "Usuários" && (
                <section className="admin-section">
                    <h2>Gerenciar usuários</h2>

                    <input
                        type="search"
                        placeholder="Pesquisar por nome ou e-mail..."
                        value={busca}
                        onChange={(event) => setBusca(event.target.value)}
                    />

                    <button onClick={carregarUsuarios}>Pesquisar</button>

                    <div className="admin-table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Nome</th>
                                    <th>E-mail</th>
                                    <th>Perfil</th>
                                    <th>Status</th>
                                    <th>Ação</th>
                                    <th>Liberar gratuitos</th>
                                    <th>Gratuitos</th>
                                    <th>Pacote</th>
                                    <th>Avulsos</th>
                                </tr>
                            </thead>
                            <tbody>
                                {usuarios.map((usuario) => (
                                    <tr key={usuario.id}>
                                        <td>{usuario.id}</td>
                                        <td>{usuario.nome}</td>
                                        <td>{usuario.email}</td>
                                        <td>{usuario.role}</td>
                                        <td>
                                          {usuario.status_conta === "bloqueado" ? "Bloqueado" : "Ativo"}
                                        </td>

                                        <td>
                                          {usuario.role !== "admin" && (
                                              <button
                                                  onClick={() =>
                                                      alterarStatusUsuario(
                                                          usuario.id,
                                                          usuario.status_conta === "bloqueado"
                                                              ? "ativo"
                                                              : "bloqueado"
                                                      )
                                                  }
                                                  disabled={usuarioEmAtualizacao === usuario.id}
                                                 >
                                                  {usuarioEmAtualizacao === usuario.id
                                                      ? "Aguarde..."
                                                      : usuario.status_conta === "bloqueado"
                                                          ? "Desbloquear"
                                                          : "Bloquear"}
                                               </button>
                                           )}
                                        </td>
                                        <td>
                                            <button
                                                onClick={() => liberarAnunciosGratuitos(usuario.id)}
                                                disabled={usuarioLiberandoCreditos === usuario.id}
                                            >
                                                {usuarioLiberandoCreditos === usuario.id
                                                   ? "Liberando..."
                                                   : "Liberar 10 gratuitos"}
                                            </button>
                                        </td>

                                  <td>{usuario.anuncios_gratuitos_restantes}</td>
                                        <td>{usuario.pacote_anuncios}</td>
                                        <td>{usuario.anuncios_pagos}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {usuarios.length === 0 && <p>Nenhum usuário encontrado.</p>}
                </section>
            )}

            {!loading && !erro && aba === "Anúncios" && (
                <section className="admin-section">
                    <h2>Gerenciar anúncios</h2>

                    <div className="admin-table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Título</th>
                                    <th>Preço</th>
                                    <th>Categoria</th>
                                    <th>Usuário</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {anuncios.map((anuncio) => (
                                    <tr key={anuncio.id}>
                                        <td>{anuncio.id}</td>
                                        <td>{anuncio.titulo}</td>
                                        <td>
                                            {Number(anuncio.preco).toLocaleString(
                                                "pt-BR",
                                                { style: "currency", currency: "BRL" }
                                            )}
                                        </td>
                                        <td>{anuncio.categoria}</td>
                                        <td>{anuncio.usuario_id}</td>
                                        <td>{anuncio.status}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {!loading && !erro && aba === "Pagamentos" && (
                <section className="admin-section">
                    <h2>Consultar pagamentos</h2>

                    <div className="admin-table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Usuário</th>
                                    <th>Plano</th>
                                    <th>Valor</th>
                                    <th>Método</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {pagamentos.map((pagamento) => (
                                    <tr key={pagamento.id}>
                                        <td>{pagamento.id}</td>
                                        <td>{pagamento.usuario_id}</td>
                                        <td>{pagamento.plano}</td>
                                        <td>
                                            {Number(pagamento.valor).toLocaleString(
                                                "pt-BR",
                                                { style: "currency", currency: "BRL" }
                                            )}
                                        </td>
                                        <td>{pagamento.metodo}</td>
                                        <td>{pagamento.status}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
        </main>
    );
}

export default Admin;
