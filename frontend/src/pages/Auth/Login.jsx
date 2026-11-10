import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthAPI } from "../../api";
import "./Auth.css";

function Login() {
    const navigate = useNavigate();

    const [email, setEmail] = useState("");
    const [senha, setSenha] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [reenviando, setReenviando] = useState(false);
    const [error, setError] = useState("");
    const [mensagem, setMensagem] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError("");
        setMensagem("");

        try {
            const data = await AuthAPI.login(email, senha);

            if (data.token) {
                localStorage.setItem("token", data.token);
            }

            if (data.user || data.usuario) {
                localStorage.setItem(
                    "usuario",
                    JSON.stringify(data.user || data.usuario)
                );
            }

            navigate("/");
        } catch (err) {
            setError(err.message || "Email ou senha inválidos.");
        } finally {
            setLoading(false);
        }
    };

    const handleReenvio = async () => {
        if (!email.trim()) {
            setError("Informe seu e-mail para solicitar a confirmação.");
            return;
        }

        setReenviando(true);
        setError("");
        setMensagem("");

        try {
            const resposta = await AuthAPI.reenviarConfirmacao(email.trim());
            setMensagem(
                resposta.message ||
                "Se houver uma conta pendente para este e-mail, enviaremos uma nova confirmação."
            );
        } catch (err) {
            setError("Não foi possível solicitar o reenvio. Tente novamente.");
        } finally {
            setReenviando(false);
        }
    };

    return (
        <div className="auth-container">
            <div className="auth-card">
                <h2>🔐 Login</h2>

                {error && (
                    <div className="error-message">{error}</div>
                )}

                {mensagem && (
                    <div className="success-message">{mensagem}</div>
                )}

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label>Email</label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Senha</label>
                        <div className="password-wrapper">
                            <input
                                type={showPassword ? "text" : "password"}
                                value={senha}
                                onChange={(e) => setSenha(e.target.value)}
                                required
                            />

                            <button
                                type="button"
                                className="toggle-password"
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {showPassword ? "🙈" : "👁"}
                            </button>
                        </div>
                    </div>

                    <div className="forgot-password">
                        <button
                            type="button"
                            onClick={() => navigate("/recuperar-senha")}
                        >
                            Esqueceu sua senha?
                        </button>
                    </div>

                    <button
                        type="submit"
                        className="auth-button"
                        disabled={loading}
                    >
                        {loading ? "Entrando..." : "Entrar"}
                    </button>
                </form>

                <button
                    type="button"
                    className="auth-button"
                    onClick={handleReenvio}
                    disabled={reenviando}
                    style={{ marginTop: "12px" }}
                >
                    {reenviando ? "Solicitando..." : "Reenviar confirmação de e-mail"}
                </button>

                <div className="register-link">
                    Não tem uma conta?
                    <button onClick={() => navigate("/registro")}>
                        Cadastre-se
                    </button>
                </div>
            </div>
        </div>
    );
}

export default Login;
