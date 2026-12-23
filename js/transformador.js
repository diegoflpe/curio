/* ============================================================
   CURIÓ PROMOS — TRANSFORMADOR DE OFERTAS (REGEX + LISTA NEGRA)
   ============================================================ */

const CurioTransformador = (() => {
  let textoOriginal = "";
  let dadosExtraidos = null;

  function $(id) { return document.getElementById(id); }

  async function initIA() {
    if (window.webllm) return; 
    $('status-ia').textContent = "Carregando motor...";
  }

  // ---------- EXTRAÇÃO COM REGEX ----------
  function extrairDadosRegex(texto, linkManual) {
    // 1. Encontrar o Link
    const linkMatch = texto.match(/(https?:\/\/[^\s]+)/g);
    const linkOriginal = linkMatch ? linkMatch[0] : '';
    const linkFinal = linkManual || linkOriginal;

    // 2. Encontrar preços
    const precosTexto = [...texto.matchAll(/R\$\s*([\d.,]+)/g)].map(m => m[1]);
    const precosNumeros = precosTexto.map(p => parseFloat(p.replace(/\./g, '').replace(',', '.')));
    
    let precoOriginal = 0;
    let precoPromocional = 0;
    let desconto = 0;

    if (precosNumeros.length >= 2) {
      precoOriginal = Math.max(precosNumeros[0], precosNumeros[1]);
      precoPromocional = Math.min(precosNumeros[0], precosNumeros[1]);
      desconto = Math.round(((precoOriginal - precoPromocional) / precoOriginal) * 100);
    } else if (precosNumeros.length === 1) {
      precoPromocional = precosNumeros[0];
    }

    // 3. Encontrar Cupom
    const cupomMatch = texto.match(/(?:cupom|código|code)[:\s]*([A-Z0-9]+)/i);
    const cupom = cupomMatch ? cupomMatch[1].toUpperCase() : '';

    // 4. Nome do Produto (Lista Negra de palavras que não são produto)
    const linhas = texto.split('\n');
    let produtoBruto = '';
    const palavrasProibidas = ['corre', 'corree', 'menor valor', 'achadinho', 'preço baixou', 'promoção', 'oferta', 'relâmpago'];

    for (const linha of linhas) {
      const l = linha.trim().toLowerCase();
      
      // Se a linha estiver vazia, tiver preço, link ou cupom, pula
      if (!l || l.includes('r$') || l.includes('http') || l.includes('cupom')) continue;
      
      // Se a linha tiver alguma palavra da lista negra, pula
      if (palavrasProibidas.some(p => l.includes(p))) continue;

      // Se passar por tudo, é o nome do produto!
      produtoBruto = linha;
      break;
    }

    // Limpa emojis residuais e pontuação extra
    produtoBruto = produtoBruto.replace(/[🐦🔥🚨⚡✅❌👉🎟️]/g, '').replace(/^[,\s]+|[,\s]+$/g, '').trim();
    
    // Se não achou nada, usa o fallback
    if (!produtoBruto) produtoBruto = 'Produto sem nome';

    return {
      produto: produtoBruto,
      precoOriginal,
      precoPromocional,
      desconto,
      cupom,
      linkFinal
    };
  }

  // ---------- TRANSFORMAR ----------
  async function transformar() {
    textoOriginal = $('input-anuncio').value.trim();
    const linkAfiliadoManual = $('input-link-afiliado').value.trim();

    if (!textoOriginal) {
      CurioUtils.toast('Cole um anúncio para transformar.', 'aviso');
      return;
    }

    const btn = $('btn-transformar');
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner" style="width:14px;height:14px;"></div> Processando...';
    $('status-ia').textContent = "Analisando dados...";

    try {
      const dados = extrairDadosRegex(textoOriginal, linkAfiliadoManual);
      
      if (!dados.linkFinal) {
        throw new Error("Nenhum link encontrado no anúncio ou inserido manualmente.");
      }

      const lojaNome = detectarLoja(dados.linkFinal);
      
      // Monta o objeto de promoção
      const promoObj = {
        produto: dados.produto,
        precoOriginal: dados.precoOriginal,
        precoPromocional: dados.precoPromocional,
        desconto: dados.desconto,
        lojaNome: lojaNome,
        linkOferta: dados.linkFinal,
        linkAfiliado: dados.linkFinal,
        cupom: dados.cupom,
        comentarioPessoal: ''
      };

      // Template Oficial
      const templatePadrao = `
🐦 {produto}

{preco_original_tachado}
✅ Por: {preco_promocional} ({desconto})

👉 {link}

_*⚡ Aproveite! Condição especial por tempo limitado.*_
      `.trim();

      const textoFinal = CurioDivulgacao.gerar(templatePadrao, promoObj);

      $('resultado-transformado').textContent = textoFinal;
      dadosExtraidos = promoObj; 
      
      $('btn-copiar-resultado').disabled = false;
      $('btn-salvar-central').disabled = false;
      $('status-ia').textContent = "Concluído!";
      CurioUtils.toast('Anúncio transformado!', 'sucesso');

    } catch (e) {
      console.error(e);
      $('status-ia').textContent = "Erro.";
      CurioUtils.toast(e.message, 'erro');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i data-lucide="sparkles"></i> Transformar Anúncio';
      if (typeof lucide !== 'undefined') lucide.createIcons();
    }
  }

  // ---------- SALVAR NA CENTRAL ----------
  async function salvarNaCentral() {
    if (!dadosExtraidos) return;

    try {
      const dadosParaSalvar = {
        produto: dadosExtraidos.produto,
        precoOriginal: dadosExtraidos.precoOriginal,
        precoPromocional: dadosExtraidos.precoPromocional,
        desconto: dadosExtraidos.desconto,
        lojaNome: dadosExtraidos.lojaNome,
        linkOferta: dadosExtraidos.linkOferta,
        linkAfiliado: dadosExtraidos.linkAfiliado,
        cupom: dadosExtraidos.cupom,
        comentarioPessoal: dadosExtraidos.comentarioPessoal,
        status: 'pendente',
        categoriaNome: 'Outros',
        imagemUrl: ''
      };

      await CurioDB.criarPromocao(dadosParaSalvar);
      CurioUtils.toast('Salvo na central de ofertas!', 'sucesso');
    } catch (e) {
      CurioUtils.toast('Erro ao salvar.', 'erro');
    }
  }

  function detectarLoja(url) {
    if (!url) return 'Outras';
    if (url.includes('shopee')) return 'Shopee';
    if (url.includes('amazon') || url.includes('amzn')) return 'Amazon';
    if (url.includes('mercadolivre') || url.includes('meli.la')) return 'Mercado Livre';
    return 'Outras';
  }

  // ---------- INIT ----------
  async function init() {
    await initIA();
    
    $('btn-transformar').onclick = transformar;
    $('btn-limpar').onclick = () => {
      $('input-anuncio').value = '';
      $('input-link-afiliado').value = '';
      $('resultado-transformado').textContent = 'O resultado aparecerá aqui...';
      $('btn-copiar-resultado').disabled = true;
      $('btn-salvar-central').disabled = true;
      dadosExtraidos = null;
    };
    $('btn-copiar-resultado').onclick = () => {
      CurioUtils.copiarTexto($('resultado-transformado').textContent).then(ok => {
        if (ok) CurioUtils.toast('Copiado!', 'sucesso');
      });
    };
    $('btn-salvar-central').onclick = salvarNaCentral;
  }

  return { init };
})();