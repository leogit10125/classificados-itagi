import React, { useState } from "react";
import { AuthAPI } from "../../api";
import "./Registro.css";

function Registro() {
    const [form, setForm] = useState({
        nome: "",
        email: "",
        telefone: "",
        senha: "",
        confirmarSenha: "",
        whatsapp_publico: false
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);

    function handleChange(e) {
        const { name, value, type, checked } = e.target;

        setForm(prev => ({
            ...prev,
            [name]: type === "checkbox" ? checked : value
        }));
    }

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");

        if (form.senha !== form.confirmarSenha) {
            setError("As senhas não conferem.");
            return;
        }

        try {
            setLoading(true);

            await AuthAPI.registro({
                nome: form.nome,
                email: form.email,
                telefone: form.telefone,
                senha: form.senha,
                whatsapp_publico: form.whatsapp_publico
            });

            setSuccess(true);
        } catch (err) {
            console.error(err);
            setError(err.message || "Não foi possível realizar o cadastro.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="registro-page">
            <div className="registro-layout">

                <section className="registro-apresentacao">
                    <div className="registro-marca">
                        <span className="registro-marca-ponto" />
                        ITAGI CLASSIFICADOS
                    </div>

                    <div className="registro-apresentacao-texto">
                        <span className="registro-etiqueta">
                            SEJA BEM-VINDO
                        </span>

                        <h1>
                            Boas oportunidades começam por aqui.
                        </h1>

                        <p>
                            Crie sua conta e anuncie, encontre produtos
                            e negocie com pessoas da nossa região.
                        </p>
                    </div>

                    <div className="registro-apresentacao-rodape">
                        Seu espaço para comprar e vender em Itagi.
                    </div>
                </section>

                <section className="registro-formulario">
                    <header className="registro-cabecalho">
                        <span className="registro-etiqueta">
                            CADASTRO GRATUITO
                        </span>

                        <h2>Crie sua conta</h2>

                        <p>
                            Preencha seus dados para começar.
                        </p>
                    </header>

                    {error && (
                        <div className="registro-mensagem erro" role="alert">
                            {error}
                        </div>
                    )}

                    {success && (
                        <div className="registro-mensagem sucesso" role="status">
                            <strong>Cadastro realizado!</strong>
                            <p>
                                Enviamos um link de confirmação para seu
                                e-mail. Abra a mensagem e confirme sua conta
                                antes de entrar no sistema.
                            </p>
                        </div>
                    )}

                    {!success && (
                        <form onSubmit={handleSubmit} className="registro-form">

                            <div className="registro-campo">
                                <label htmlFor="registro-nome">
                                    Nome completo
                                </label>
                                <input
                                    id="registro-nome"
                                    name="nome"
                                    type="text"
                                    placeholder="Digite seu nome"
                                    value={form.nome}
                                    onChange={handleChange}
                                    autoComplete="name"
                                    required
                                />
                            </div>

                            <div className="registro-campo">
                                <label htmlFor="registro-email">
                                    E-mail
                                </label>
                                <input
                                    id="registro-email"
                                    name="email"
                                    type="email"
                                    placeholder="voce@exemplo.com"
                                    value={form.email}
                                    onChange={handleChange}
                                    autoComplete="email"
                                    required
                                />
                            </div>

                            <div className="registro-campo">
                                <label htmlFor="registro-telefone">
                                    Telefone
                                    <span> (opcional)</span>
                                </label>
                                <input
                                    id="registro-telefone"
                                    name="telefone"
                                    type="tel"
                                    placeholder="(73) 99999-9999"
                                    value={form.telefone}
                                    onChange={handleChange}
                                    autoComplete="tel"
                                />
                            </div>

                            <label className="registro-consentimento">
                                <input
                                    type="checkbox"
                                    name="whatsapp_publico"
                                    checked={form.whatsapp_publico}
                                    onChange={handleChange}
                                />
                                <span>
                                    <strong>Contato pelo WhatsApp</strong>
                                    <small>
                                        Autorizo exibir meu telefone nos meus
                                        anúncios para que interessados possam
                                        entrar em contato. Outros usuários
                                        poderão ver esse número.
                                    </small>
                                </span>
                            </label>

                            <div className="registro-campo">
                                <label htmlFor="registro-senha">
                                    Senha
                                </label>
                                <input
                                    id="registro-senha"
                                    name="senha"
                                    type="password"
                                    placeholder="Mínimo de 8 caracteres"
                                    value={form.senha}
                                    onChange={handleChange}
                                    autoComplete="new-password"
                                    minLength={8}
                                    required
                                />
                            </div>

                            <div className="registro-campo">
                                <label htmlFor="registro-confirmar-senha">
                                    Confirmar senha
                                </label>
                                <input
                                    id="registro-confirmar-senha"
                                    name="confirmarSenha"
                                    type="password"
                                    placeholder="Digite a senha novamente"
                                    value={form.confirmarSenha}
                                    onChange={handleChange}
                                    autoComplete="new-password"
                                    required
                                />
                            </div>

                            <button
                                className="registro-botao"
                                type="submit"
                                disabled={loading}
                            >
                                {loading ? "Criando sua conta..." : "Criar minha conta"}
                            </button>

                            <p className="registro-seguranca">
                                Seus dados são utilizados para criar e
                                administrar sua conta.
                            </p>
                        </form>
                    )}
                </section>
            </div>
        </main>
    );
}

export default Registro;
