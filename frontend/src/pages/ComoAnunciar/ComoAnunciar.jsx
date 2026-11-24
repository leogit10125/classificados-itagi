
import { Link } from "react-router-dom";
import "./ComoAnunciar.css";

function ComoAnunciar() {
  const passos = [
    {
      numero: "01",
      titulo: "Crie sua conta",
      descricao:
        "Cadastre-se gratuitamente no Itagi Classificados para começar."
    },
    {
      numero: "02",
      titulo: "Faça seu login",
      descricao:
        "Entre na plataforma com seu e-mail e senha."
    },
    {
      numero: "03",
      titulo: "Cadastre seu anúncio",
      descricao:
        "Escolha a categoria, informe o título, preço, descrição e adicione fotos."
    },
    {
      numero: "04",
      titulo: "Publique seu anúncio",
      descricao:
        "Revise as informações e publique para alcançar compradores de Itagi e região."
    }
  ];

  return (
    <main className="como-anunciar">
      <section className="como-anunciar-hero">
        <span className="como-anunciar-tag">
          ITAGI E REGIÃO
        </span>

        <h1>Anunciar é simples!</h1>

        <p>
          Divulgue seus produtos e serviços e conecte-se
          com pessoas que estão procurando o que você oferece.
        </p>

        <Link to="/anunciar" className="como-anunciar-botao">
          Começar a anunciar
        </Link>
      </section>

      <section className="como-anunciar-passos">
        <div className="como-anunciar-titulo">
          <h2>Como anunciar no Itagi Classificados?</h2>
          <p>São apenas quatro etapas para colocar seu anúncio no ar.</p>
        </div>

        <div className="como-anunciar-grid">
          {passos.map((passo) => (
            <article className="como-anunciar-card" key={passo.numero}>
              <span className="como-anunciar-numero">
                {passo.numero}
              </span>

              <h3>{passo.titulo}</h3>

              <p>{passo.descricao}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="como-anunciar-dicas">
        <h2>Dicas para um bom anúncio</h2>

        <ul>
          <li>Utilize fotos nítidas e reais do produto.</li>
          <li>Escolha um título claro e objetivo.</li>
          <li>Informe o preço e os detalhes corretamente.</li>
          <li>Escreva uma descrição completa.</li>
          <li>Mantenha seus dados de contato atualizados.</li>
        </ul>
      </section>

      <section className="como-anunciar-final">
        <h2>Pronto para anunciar?</h2>
        <p>Faça parte do marketplace de Itagi e região.</p>

        <Link to="/anunciar" className="como-anunciar-botao">
          Anunciar agora
        </Link>
      </section>
    </main>
  );
}

export default ComoAnunciar;
