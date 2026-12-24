
import { Link, useNavigate } from "react-router-dom";
import "./Sidebar.css";

function Sidebar() {
    const navigate = useNavigate();

    function sair() {
        localStorage.removeItem("token");
        localStorage.removeItem("usuario");
        localStorage.removeItem("user");
        navigate("/");
    }

    return (
        <aside className="profile-sidebar">

            <div className="sidebar-heading">
                <h3>Minha conta</h3>
                <p>Gerencie seus anúncios</p>
            </div>

            <nav>
                <Link to="/perfil">Meu painel</Link>

                <Link to="/meus-anuncios">
                    Meus anúncios
                </Link>

                <Link to="/destaques">
                    Destaques
                </Link>

                <Link to="/favoritos">
                    Favoritos
                </Link>

                <Link to="/creditos">
                    Meus créditos
                </Link>
            </nav>

            <div className="sidebar-footer">

                <Link className="novo-anuncio" to="/anunciar">
                    + Novo anúncio
                </Link>

                <button
                    className="logout-button"
                    onClick={sair}
                >
                    Sair da conta
                </button>

            </div>

        </aside>
    );
}

export default Sidebar;
