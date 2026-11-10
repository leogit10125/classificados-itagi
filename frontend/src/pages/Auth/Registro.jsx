import React, { useState } from "react";

import { AuthAPI } from "../../api";

import "./Auth.css";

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

        setForm({
            ...form,
            [name]: type === "checkbox" ? checked : value
        });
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

            setError(err.message);

        } finally {

            setLoading(false);

        }

    }

    return (

        <div className="auth-container">

            <div className="auth-card">

                <h2>Criar Conta</h2>

                {error &&

                    <div className="error-message">

                        {error}

                    </div>

                }

                {success && (
                    <div className="success-message">
                        Cadastro realizado! Enviamos um link de confirmação
                        para seu e-mail. Abra a mensagem e confirme sua conta
                        antes de entrar no sistema.
                    </div>
                )}

                {!success && <form onSubmit={handleSubmit}>

                    <input
                        name="nome"
                        placeholder="Nome"
                        value={form.nome}
                        onChange={handleChange}
                        required
                    />

                    <input
                        name="email"
                        type="email"
                        placeholder="Email"
                        value={form.email}
                        onChange={handleChange}
                        required
                    />

                    <input
                        name="telefone"
                        placeholder="Telefone"
                        value={form.telefone}
                        onChange={handleChange}
                    />
                    <label className="whatsapp-consent">
                        <input
                            type="checkbox"
                            name="whatsapp_publico"
                            checked={form.whatsapp_publico}
                            onChange={handleChange}
                        />
                         <span>
                             Autorizo exibir meu telefone nos meus anúncios para contato
                             pelo WhatsApp. Outros usuários poderão ver esse número.
                        </span>
                    </label>

                    <input
                        name="senha"
                        type="password"
                        placeholder="Senha"
                        value={form.senha}
                        onChange={handleChange}
                        minLength={8}
                        required
                    />

                    <input
                        name="confirmarSenha"
                        type="password"
                        placeholder="Confirmar senha"
                        value={form.confirmarSenha}
                        onChange={handleChange}
                        required
                    />

                    <button
                        className="auth-button"
                        disabled={loading}
                    >

                        {loading
                            ? "Cadastrando..."
                            : "Cadastrar"}

                    </button>

                </form>}

            </div>

        </div>

    );

}

export default Registro;