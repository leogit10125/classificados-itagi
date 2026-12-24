// src/pages/Anunciar/Anunciar.jsx
import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import imageCompression from 'browser-image-compression';
import { API_URL } from "../../config/api";
import "./Anunciar.css";

function Anunciar() {
  const navigate = useNavigate();
  
  const [formData, setFormData] = useState({
    titulo: '',
    descricao: '',
    preco: '',
    categoria: '',
    localizacao: 'itagi'
  });
  
  const [images, setImages] = useState([]);
  const [previewImages, setPreviewImages] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // STATES PARA LIMITE E COMPRA DE CRÉDITOS
  const [creditInfo, setCreditInfo] = useState(null);
  const [showPacotes, setShowPacotes] = useState(false);
  const [pacotes, setPacotes] = useState([]);
  const [mensagemPagamento, setMensagemPagamento] = useState(null);

  // Lista completa de cidades da região e povoados de Itagi
  const localizacoes = [
    // Cidades principais da região
    { value: 'itagi', label: 'Itagi' },
    { value: 'jequie', label: 'Jequié' },
    { value: 'ipiau', label: 'Ipiaú' },
    { value: 'jitauna', label: 'Jitaúna' },
    { value: 'apitanga', label: 'Apuarema' },
    { value: 'wenceslau_guimaraes', label: 'Wenceslau Guimarães' },
    { value: 'ubaíra', label: 'Ubaíra' },
    { value: 'nova_itarana', label: 'Nova Itarana' },
    { value: 'itaquara', label: 'Itaquara' },
    { value: 'planaltino', label: 'Planaltino' },
    { value: 'lajedo_do_tabocal', label: 'Lajedo do Tabocal' },
    { value: 'mara', label: 'Maraú' },
    { value: 'itatim', label: 'Itatim' },
    { value: 'milagres', label: 'Milagres' },
    { value: 'brejões', label: 'Brejões' },
    { value: 'cravolandia', label: 'Cravolândia' },
    { value: 'sta_ines', label: 'Santa Inês' },
    { value: 'valenca', label: 'Valença' },
    
    // Povoados e distritos de Itagi
    { value: 'santa_rita', label: 'Santa Rita' },
    { value: 'itambe', label: 'Itambé' },
    { value: 'cafezal', label: 'Cafezal' },
    { value: 'baixao', label: 'Baixão' },
    { value: 'boa_vista', label: 'Boa Vista' },
    { value: 'sao_jose', label: 'São José' },
    { value: 'gameleira', label: 'Gameleira' },
    { value: 'lagoa_do_meio', label: 'Lagoa do Meio' },
    { value: 'pedra_branca', label: 'Pedra Branca' },
    { value: 'ponto_novo', label: 'Ponto Novo' },
    { value: 'tapirama', label: 'Tapirama' },
    { value: 'vitoria', label: 'Vitória' },
    { value: 'sapucaia', label: 'Sapucaia' },
    { value: 'areia_branca', label: 'Areia Branca' },
    { value: 'cascalheira', label: 'Cascalheira' },
    { value: 'limoeiro', label: 'Limoeiro' },
    { value: 'morro_redondo', label: 'Morro Redondo' },
    { value: 'novo_horizonte', label: 'Novo Horizonte' },
    { value: 'palmeira', label: 'Palmeira' },
    { value: 'serra_verde', label: 'Serra Verde' },
    { value: 'tabocas', label: 'Tabocas' },
    { value: 'terra_nova', label: 'Terra Nova' },
    { value: 'zumbi', label: 'Zumbi' }
  ];

  const localizacoesAgrupadas = {
    cidades: localizacoes.slice(0, 16),
    povoados: localizacoes.slice(16)
  };

  // Carregar informações de créditos do usuário
  const carregarCreditos = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    
    try {
      const response = await fetch(`${API_URL}/pacotes/creditos`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        setCreditInfo(data);
      }
    } catch (err) {
      console.error('Erro ao carregar créditos:', err);
    }
  };

  // Carregar pacotes da API
  const carregarPacotes = async () => {
    try {
      const response = await fetch(`${API_URL}/pacotes`);
      const data = await response.json();
      setPacotes(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Erro ao carregar pacotes:', err);
    }
  };

  // Abrir tela de compra de créditos
  const handleAbrirCheckout = async () => {
    await carregarPacotes();
    setShowPacotes(true);
  };

  // Processar compra de pacote com redirecionamento ao Mercado Pago
  const comprarPacote = async (pacote) => {
    const token = localStorage.getItem('token');
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/pacotes/comprar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          pacoteId: pacote.id
        })
      });

      const result = await response.json();

      if (response.ok && result.init_point) {
        // Redireciona na hora para o checkout oficial do Mercado Pago (Pix/Cartão)
        window.location.href = result.init_point;
      } else {
        alert(result.error || 'Erro ao gerar pagamento');
      }
    } catch (err) {
      console.error('Erro na compra:', err);
      alert('Erro de conexão ao gerar pagamento');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const parametros = new URLSearchParams(window.location.search);
    const retorno = parametros.get('pagamento');

    const mensagens = {
      sucesso: {
        tipo: 'sucesso',
        texto: 'Retorno recebido do Mercado Pago. Estamos aguardando a confirmação do pagamento para atualizar seus créditos.'
      },
      pendente: {
        tipo: 'pendente',
        texto: 'Seu pagamento está pendente. Assim que o Mercado Pago confirmar, seus créditos serão atualizados.'
      },
      falha: {
        tipo: 'falha',
        texto: 'O pagamento não foi concluído. Você pode tentar novamente.'
      }
    };

    if (retorno && mensagens[retorno]) {
      setMensagemPagamento(mensagens[retorno]);
      carregarCreditos();

      // Remove o parâmetro da URL sem recarregar a página.
      window.history.replaceState(
        {},
        document.title,
        window.location.pathname + window.location.hash
      );
    } else {
      carregarCreditos();
    }
  }, []);

  // Upload inteligente: permite adicionar fotos aos poucos até o limite de 5
  const handleImageChange = async (e) => {
    const novosArquivos = Array.from(e.target.files);
    if (novosArquivos.length === 0) return;

    // Valida o limite total de 5 fotos
    const totalFuturo = images.length + novosArquivos.length;
    if (totalFuturo > 5) {
      alert(`Você só pode ter no máximo 5 fotos no anúncio. Você já tem ${images.length} e tentou adicionar mais ${novosArquivos.length}.`);
      e.target.value = '';
      return;
    }

    setLoading(true);

    const options = {
      maxSizeMB: 0.8,
      maxWidthOrHeight: 1280,
      useWebWorker: true,
      fileType: 'image/webp'
    };

    try {
      const arquivosComprimidos = [];
      const novasPreviews = [];

      for (const file of novosArquivos) {
        if (file.type.startsWith('image/')) {
          const compressedBlob = await imageCompression(file, options);
          const nomeSemExtensao = file.name.replace(/\.[^/.]+$/, "");
          const novoArquivo = new File([compressedBlob], `${nomeSemExtensao}.webp`, {
            type: 'image/webp'
          });
          
          arquivosComprimidos.push(novoArquivo);
          novasPreviews.push(URL.createObjectURL(novoArquivo));
        }
      }

      // Acumula com as fotos que já foram adicionadas anteriormente
      setImages(prev => [...prev, ...arquivosComprimidos]);
      setPreviewImages(prev => [...prev, ...novasPreviews]);

    } catch (error) {
      console.error("Erro ao comprimir imagem:", error);
      alert("Erro ao processar as fotos. Tente novamente.");
    } finally {
      setLoading(false);
      // Limpa o campo para poder clicar e adicionar mais fotos novamente
      e.target.value = '';
    }
  };

  // Remover foto individualmente pelo botão [✕]
  const handleRemoverImagem = (indexParaRemover) => {
    URL.revokeObjectURL(previewImages[indexParaRemover]);
    setImages(prev => prev.filter((_, index) => index !== indexParaRemover));
    setPreviewImages(prev => prev.filter((_, index) => index !== indexParaRemover));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      const token = localStorage.getItem('token');
      
      if (!token) {
        alert('Você precisa estar logado para anunciar!');
        navigate('/login');
        return;
      }

      // Se não tiver créditos suficientes, abre os pacotes
      if (creditInfo) {
        const temGratuito = creditInfo.anunciosGratuitosRestantes > 0;
        const temPago = creditInfo.creditosPagosDisponiveis > 0;
        
        if (!temGratuito && !temPago) {
          await carregarPacotes();
          setShowPacotes(true);
          setLoading(false);
          return;
        }
      }

      const formDataObj = new FormData();
      formDataObj.append('titulo', formData.titulo);
      formDataObj.append('descricao', formData.descricao);
      formDataObj.append('preco', formData.preco);
      formDataObj.append('categoria', formData.categoria);
      formDataObj.append('localizacao', formData.localizacao);
      
      // Adiciona todas as fotos da lista ao envio
      images.forEach((file) => {
        formDataObj.append('imagens', file);
      });

      const response = await fetch(`${API_URL}/ads`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formDataObj
      });
      
      const result = await response.json();
      
      if (response.status === 402) {
        setPacotes(result.pacotes || []);
        setShowPacotes(true);
        setLoading(false);
        return;
      }
      
      if (!response.ok) {
        throw new Error(result.error || result.message || 'Erro ao criar anúncio');
      }
      
      alert(result.mensagem || '✅ Anúncio criado com sucesso!');
      navigate('/meus-anuncios');
      
    } catch (error) {
      console.error('❌ Erro:', error);
      alert('Erro ao criar anúncio: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const categorias = [
    { value: 'vendas', label: 'Vendas' },
    { value: 'servicos', label: 'Serviços' },
    { value: 'imoveis', label: 'Imóveis' },
    { value: 'empregos', label: 'Empregos' },
    { value: 'veiculos', label: 'Veículos' },
    { value: 'eletronicos', label: 'Eletrônicos' },
    { value: 'eletrodomesticos', label: 'Eletrodomésticos' },
    { value: 'informatica', label: 'Informática' },
    { value: 'moda', label: 'Moda' },
    { value: 'esportes', label: 'Esportes' },
    { value: 'outros', label: 'Outros' }
  ];

  return (
    <div className="anunciar-container">
      <h2 className="anunciar-title">Criar Novo Anúncio</h2>

      {mensagemPagamento && (
        <div
          className={`pagamento-retorno pagamento-${mensagemPagamento.tipo}`}
          role="status"
          aria-live="polite"
        >
          {mensagemPagamento.texto}
        </div>
      )}
      
      {/* EXIBIÇÃO DE CRÉDITOS + CARD AMARELO-ALARANJADO DE COMPRA */}
      {creditInfo && (
        <div className="credit-info-container">
          <div className="credit-card gratuitos">
            <span>🎁 Gratuitos</span>
            <strong>{creditInfo.anunciosGratuitosRestantes}</strong>
            <small>restante(s)</small>
          </div>

          <div className="credit-card pagos">
            <span>💰 Pagos</span>
            <strong>{creditInfo.creditosPagosDisponiveis}</strong>
            <small>disponível(is)</small>
          </div>

          {/* ⚡ CARD 3: CTA AMARELO-ALARANJADO PARA COMPRA DE CRÉDITOS */}
          <div 
            className="credit-card comprar" 
            onClick={handleAbrirCheckout}
            role="button"
            tabIndex={0}
            title="Clique para comprar créditos para publicar ou destacar anúncios"
          >
            <span>⚡ Adquirir</span>
            <strong className="comprar-btn-text">+ Comprar</strong>
            <small>Créditos & Destaques</small>
          </div>

          {creditInfo.anunciosGratuitosRestantes === 0 && creditInfo.creditosPagosDisponiveis === 0 && (
            <div className="credit-warning">
              ⚠️ Você atingiu o limite de anúncios gratuitos. Adquira um pacote de créditos!
            </div>
          )}
        </div>
      )}
      
      <form onSubmit={handleSubmit} className="anunciar-form">
        <div className="form-group">
          <label>Título:</label>
          <input
            type="text"
            value={formData.titulo}
            onChange={(e) => setFormData({...formData, titulo: e.target.value})}
            required
            className="form-input"
            placeholder="Ex: iPhone 12, Sofá 3 lugares..."
          />
        </div>
        
        <div className="form-group">
          <label>Descrição:</label>
          <textarea
            value={formData.descricao}
            onChange={(e) => setFormData({...formData, descricao: e.target.value})}
            className="form-textarea"
            placeholder="Descreva o produto em detalhes..."
            required
          />
        </div>
        
        <div className="form-group">
          <label>Preço (R$):</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={formData.preco}
            onChange={(e) => setFormData({...formData, preco: e.target.value})}
            required
            className="form-input"
            placeholder="0.00"
          />
        </div>
        
        <div className="form-group">
          <label>Categoria:</label>
          <select
            value={formData.categoria}
            onChange={(e) => setFormData({...formData, categoria: e.target.value})}
            className="form-select"
            required
          >
            <option value="">Selecione uma categoria</option>
            {categorias.map(cat => (
              <option key={cat.value} value={cat.value}>{cat.label}</option>
            ))}
          </select>
        </div>
        
        <div className="form-group">
          <label>Localização:</label>
          <select
            value={formData.localizacao}
            onChange={(e) => setFormData({...formData, localizacao: e.target.value})}
            className="form-select"
            required
          >
            <optgroup label="🏙️ Cidades da Região">
              {localizacoesAgrupadas.cidades.map(loc => (
                <option key={loc.value} value={loc.value}>
                  {loc.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="🏘️ Povoados de Itagi">
              {localizacoesAgrupadas.povoados.map(loc => (
                <option key={loc.value} value={loc.value}>
                  {loc.label}
                </option>
              ))}
            </optgroup>
          </select>
          <small className="location-hint">
            Selecione a cidade ou povoado onde o anúncio será publicado
          </small>
        </div>
        
        {/* ÁREA DE IMAGENS ATUALIZADA (ATÉ 5 FOTOS COM MINIATURAS E EXCLUSÃO) */}
        <div className="form-group">
          <div className="label-fotos-container">
            <label>Fotos do Anúncio (máximo 5 fotos):</label>
            <span className="contador-fotos">
              {images.length}/5 fotos selecionadas
            </span>
          </div>

          {/* O campo só aparece enquanto houver espaço para mais fotos */}
          {images.length < 5 && (
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={handleImageChange}
              className="form-input"
              disabled={loading}
            />
          )}

          {/* Grade de Fotos com botão [✕] para remover */}
          {previewImages.length > 0 && (
            <div className="preview-grid">
              {previewImages.map((src, index) => (
                <div key={index} className="preview-card">
                  <img 
                    src={src} 
                    alt={`Foto ${index + 1}`} 
                    className="preview-img"
                  />
                  {index === 0 && (
                    <span className="tag-capa">Principal</span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoverImagem(index)}
                    className="btn-remover-foto"
                    title="Remover esta foto"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        
        <button 
          type="submit" 
          disabled={loading}
          className="submit-button"
        >
          {loading ? 'Enviando anúncio...' : '📢 Publicar Anúncio'}
        </button>
      </form>

      {/* MODAL DE PACOTES / CHECKOUT */}
      {showPacotes && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2>💰 Adquirir Créditos / Destaques</h2>
            <p>Escolha um pacote para publicar mais anúncios ou destacar seus produtos em Itagi:</p>
            
            <div className="packages-grid">
              {pacotes.map(pacote => (
                <div key={pacote.id} className="package-card">
                  <h3>{pacote.nome}</h3>
                  <p className="quantity">{pacote.quantidade} créditos</p>
                  <p className="price">R$ {Number(pacote.preco).toFixed(2)}</p>
                  {pacote.destaque && <span className="badge">⭐ Destaque</span>}
                  <button onClick={() => comprarPacote(pacote)}>
                    Comprar Agora
                  </button>
                </div>
              ))}
            </div>
            
            <button className="close-modal" onClick={() => setShowPacotes(false)}>
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Anunciar;