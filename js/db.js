/* ============================================================
   CURIÓ PROMOS — CAMADA DE BANCO (Firestore)
   ============================================================ */

const CurioDB = (() => {

  // ---------- CATEGORIAS ----------
  async function listarCategorias() {
    const snap = await db.collection('categorias').orderBy('nome').get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async function criarCategoria(nome) {
    return db.collection('categorias').add({ nome: nome.trim(), criadoEm: firebase.firestore.FieldValue.serverTimestamp() });
  }

  async function atualizarCategoria(id, nome) {
    return db.collection('categorias').doc(id).update({ nome: nome.trim(), atualizadoEm: firebase.firestore.FieldValue.serverTimestamp() });
  }

  async function excluirCategoria(id) {
    return db.collection('categorias').doc(id).delete();
  }

  // ---------- LOJAS ----------
  async function listarLojas() {
    const snap = await db.collection('lojas').orderBy('nome').get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async function criarLoja(nome) {
    return db.collection('lojas').add({ nome: nome.trim(), criadoEm: firebase.firestore.FieldValue.serverTimestamp() });
  }

  async function atualizarLoja(id, nome) {
    return db.collection('lojas').doc(id).update({ nome: nome.trim(), atualizadoEm: firebase.firestore.FieldValue.serverTimestamp() });
  }

  async function excluirLoja(id) {
    return db.collection('lojas').doc(id).delete();
  }

  // ---------- PROMOÇÕES ----------
  async function listarPromocoes() {
    const snap = await db.collection('promocoes').orderBy('criadoEm', 'desc').get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async function obterPromocao(id) {
    const doc = await db.collection('promocoes').doc(id).get();
    if (!doc.exists) return null;
    return { id: doc.id, ...doc.data() };
  }

  async function criarPromocao(dados) {
    return db.collection('promocoes').add({
      ...dados,
      criadoEm: firebase.firestore.FieldValue.serverTimestamp(),
      atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  async function atualizarPromocao(id, dados) {
    return db.collection('promocoes').doc(id).update({
      ...dados,
      atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  async function excluirPromocao(id) {
    return db.collection('promocoes').doc(id).delete();
  }

  async function duplicarPromocao(id) {
    const original = await obterPromocao(id);
    if (!original) throw new Error('Promoção não encontrada.');
    const { id: _, criadoEm, atualizadoEm, ...dados } = original;
    return criarPromocao({ ...dados, produto: `${dados.produto} (cópia)`, status: 'pendente' });
  }

  async function contarPromocoes() {
    const snap = await db.collection('promocoes').get();
    return snap.size;
  }

  async function limparPromocoesAntigas() {
    try {
      const limite = new Date();
      limite.setDate(limite.getDate() - 7);
      const limiteTimestamp = firebase.firestore.Timestamp.fromDate(limite);
      const snap = await db.collection('promocoes').where('criadoEm', '<', limiteTimestamp).get();
      if (snap.empty) return;
      const chunks = [];
      for (let i = 0; i < snap.docs.length; i += 400) chunks.push(snap.docs.slice(i, i + 400));
      for (const chunk of chunks) {
        const batch = db.batch();
        chunk.forEach(d => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (e) {
      console.warn('Erro na limpeza:', e);
    }
  }

  // ---------- TEMPLATES ----------
  async function listarTemplates() {
    const snap = await db.collection('templates').orderBy('criadoEm', 'asc').get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async function obterTemplate(id) {
    const doc = await db.collection('templates').doc(id).get();
    if (!doc.exists) return null;
    return { id: doc.id, ...doc.data() };
  }

  async function criarTemplate(dados) {
    if (dados.padrao) await desmarcarTemplatesPadrao();
    return db.collection('templates').add({ nome: dados.nome.trim(), conteudo: dados.conteudo, padrao: !!dados.padrao, criadoEm: firebase.firestore.FieldValue.serverTimestamp() });
  }

  async function atualizarTemplate(id, dados) {
    if (dados.padrao) await desmarcarTemplatesPadrao(id);
    return db.collection('templates').doc(id).update({ nome: dados.nome.trim(), conteudo: dados.conteudo, padrao: !!dados.padrao, atualizadoEm: firebase.firestore.FieldValue.serverTimestamp() });
  }

  async function excluirTemplate(id) {
    return db.collection('templates').doc(id).delete();
  }

  async function desmarcarTemplatesPadrao(excetoId = null) {
    const snap = await db.collection('templates').where('padrao', '==', true).get();
    if (snap.empty) return;
    const batch = db.batch();
    snap.docs.forEach(doc => { if (doc.id !== excetoId) batch.update(doc.ref, { padrao: false }); });
    await batch.commit();
  }

  async function obterTemplatePadrao() {
    const snap = await db.collection('templates').where('padrao', '==', true).limit(1).get();
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...d.data() };
  }

  // ---------- CONFIGURAÇÕES ----------
  async function obterConfiguracoes() {
    const doc = await db.collection('configuracoes').doc('app').get();
    if (!doc.exists) {
      const padrao = { nomeApp: 'Curió Promos', templatePadraoId: '', preferencias: { mostrarImagensCards: true, confirmarExclusao: true }, criadoEm: firebase.firestore.FieldValue.serverTimestamp() };
      await db.collection('configuracoes').doc('app').set(padrao);
      return padrao;
    }
    return { id: doc.id, ...doc.data() };
  }

  async function salvarConfiguracoes(dados) {
    return db.collection('configuracoes').doc('app').set({ ...dados, atualizadoEm: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
  }

  // ---------- HISTÓRICO ----------
  async function registrarDivulgacao(dados) {
    return db.collection('historico_divulgacao').add({
      promocaoId: dados.promocaoId || '', produto: dados.produto || '', dataHora: firebase.firestore.FieldValue.serverTimestamp(),
      linkUtilizado: dados.linkUtilizado || '', templateId: dados.templateId || '', templateNome: dados.templateNome || '',
      mensagemGerada: dados.mensagemGerada || '', status: dados.status || 'copiado'
    });
  }

  async function listarHistorico() {
    const snap = await db.collection('historico_divulgacao').orderBy('dataHora', 'desc').limit(500).get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  // ---------- RELATÓRIOS ----------
  async function gerarRelatorioPorPeriodo(dataInicio, dataFim, apagarHistorico) {
    try {
      const historicoTotal = await listarHistorico();
      
      const formatarDataBR = (dateStr) => {
        const [ano, mes, dia] = dateStr.split('-');
        return `${dia}/${mes}/${ano}`;
      };

      const inicioBR = formatarDataBR(dataInicio);
      const fimBR = formatarDataBR(dataFim);

      const historicoFiltrado = historicoTotal.filter(h => {
        let dataHora;
        if (h.dataHora && typeof h.dataHora.toDate === 'function') dataHora = h.dataHora.toDate();
        else if (h.dataHora) dataHora = new Date(h.dataHora);
        else return false;

        const dataLocalStr = dataHora.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }); 
        const dataNum = parseInt(dataLocalStr.split('/').reverse().join(''));
        const inicioNum = parseInt(inicioBR.split('/').reverse().join(''));
        const fimNum = parseInt(fimBR.split('/').reverse().join(''));

        return dataNum >= inicioNum && dataNum <= fimNum;
      });

      if (historicoFiltrado.length === 0) {
        return { erro: 'Não há divulgações registradas neste período.' };
      }

      const total = historicoFiltrado.length;
      const porLoja = {};
      const produtos = {};

      historicoFiltrado.forEach(h => {
        let loja = 'Outras';
        const link = (h.linkUtilizado || '').toLowerCase();
        if (link.includes('mercadolivre') || link.includes('meli.la')) loja = 'Mercado Livre';
        else if (link.includes('shopee')) loja = 'Shopee';
        else if (link.includes('amazon') || link.includes('amzn')) loja = 'Amazon';
        
        porLoja[loja] = (porLoja[loja] || 0) + 1;
        produtos[h.produto] = (produtos[h.produto] || 0) + 1;
      });

      const topProdutos = Object.entries(produtos).sort((a,b) => b[1] - a[1]).slice(0, 5).map(p => ({ nome: p[0], qtd: p[1] }));
      const dataStr = new Date().toISOString().split('T')[0] + '-' + new Date().getTime();

      const relatorioSimples = {
        semanaInicio: inicioBR,
        semanaFim: fimBR,
        totalDivulgacoes: total,
        porLoja: porLoja,
        topProdutos: topProdutos,
        dataCriacao: new Date().toISOString()
      };

      await db.collection('relatorios').doc(dataStr).set({ dados: JSON.stringify(relatorioSimples) });

      if (apagarHistorico) {
        for (let i = 0; i < historicoFiltrado.length; i += 400) {
          const chunk = historicoFiltrado.slice(i, i + 400);
          const batch = db.batch();
          chunk.forEach(h => batch.delete(db.collection('historico_divulgacao').doc(h.id)));
          await batch.commit();
        }
      }

      return { sucesso: true, total: total, apagou: apagarHistorico };
    } catch (e) {
      console.error("Erro no Firebase:", e);
      return { erro: e.message };
    }
  }

  async function listarRelatorios() {
    try {
      const snap = await db.collection('relatorios').get();
      const lista = snap.docs.map(d => {
        const data = d.data();
        if (data.dados) {
          const obj = JSON.parse(data.dados);
          return { id: d.id, ...obj };
        }
        return { id: d.id, ...data };
      });
      return lista.sort((a, b) => new Date(b.dataCriacao) - new Date(a.dataCriacao));
    } catch (e) {
      console.warn("Aviso ao ler relatórios:", e);
      return [];
    }
  }

  // ---------- EXTRAÇÃO DE OFERTA COM IA ----------
  async function extrairDadosOferta(textoBruto) {
    try {
      if (!window.webllm) throw new Error("Biblioteca de IA não carregada.");
      
      const llm = await window.webllm.CreateMLCEngine("Qwen2.5-0.5B-Instruct-q4f16_1-MLC");
      
      const prompt = `
        Extraia as informações do anúncio abaixo e retorne APENAS um JSON válido, sem formatação markdown.
        Se alguma informação não estiver no texto, retorne null.

        Formato do JSON:
        {
          "produto": "Nome do produto limpo",
          "preco_original": 229.90,
          "preco_promocional": 148.90,
          "desconto": 35,
          "link_original": "url encontrada",
          "cupom": "codigo",
          "comentario": "texto antes do produto"
        }

        Anúncio para extrair:
        "${textoBruto}"
      `;

      const resposta = await llm.chat.completions.create({
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1
      });

      let textoResposta = resposta.choices[0].message.content.trim();
      textoResposta = textoResposta.replace(/```json/g, '').replace(/```/g, '').trim();
      
      return JSON.parse(textoResposta);
    } catch (e) {
      console.error("Erro na extração da IA:", e);
      throw new Error("Não foi possível interpretar o anúncio original.");
    }
  }

  // ---------- SEED E BACKUP ----------
  async function seedInicial() {
    const catSnap = await db.collection('categorias').limit(1).get();
    if (catSnap.empty) {
      const categorias = ['Eletrônicos', 'Informática', 'Casa', 'Cozinha', 'Moda', 'Beleza', 'Games', 'Acessórios', 'Eletrodomésticos', 'Outros'];
      const batch = db.batch();
      categorias.forEach(nome => batch.set(db.collection('categorias').doc(), { nome, criadoEm: firebase.firestore.FieldValue.serverTimestamp() }));
      await batch.commit();
    }

    const lojaSnap = await db.collection('lojas').limit(1).get();
    if (lojaSnap.empty) {
      const lojas = ['Amazon', 'Shopee', 'Mercado Livre', 'Magalu', 'AliExpress', 'Casas Bahia', 'Outras'];
      const batch = db.batch();
      lojas.forEach(nome => batch.set(db.collection('lojas').doc(), { nome, criadoEm: firebase.firestore.FieldValue.serverTimestamp() }));
      await batch.commit();
    }

    const tplSnap = await db.collection('templates').limit(1).get();
    if (tplSnap.empty) {
      const modelos = [
        { nome: '🐦 Padrão Curió Promos', padrao: true, conteudo: `{comentario}\n\n🐦 {produto}\n\n{preco_original_tachado}\n✅ Por: {preco_promocional} ({desconto})\n\n👉 {link}` }
      ];
      const batch = db.batch();
      modelos.forEach(m => batch.set(db.collection('templates').doc(), { ...m, criadoEm: firebase.firestore.FieldValue.serverTimestamp() }));
      await batch.commit();
    }
  }

  async function exportarColecao(nomeColecao) {
    const snap = await db.collection(nomeColecao).get();
    return snap.docs.map(d => {
      const data = d.data();
      const out = { id: d.id };
      Object.keys(data).forEach(k => {
        const v = data[k];
        if (v && typeof v.toDate === 'function') out[k] = v.toDate().toISOString();
        else out[k] = v;
      });
      return out;
    });
  }

  async function exportarTudo() {
    const [promocoes, categorias, lojas, templates, historico, configuracoes] = await Promise.all([
      exportarColecao('promocoes'), exportarColecao('categorias'), exportarColecao('lojas'),
      exportarColecao('templates'), exportarColecao('historico_divulgacao'), exportarColecao('configuracoes')
    ]);
    return { meta: { app: 'Curió Promos', versao: '1.0', exportadoEm: new Date().toISOString() }, colecoes: { promocoes, categorias, lojas, templates, historico_divulgacao: historico, configuracoes } };
  }

  async function importarBackup(backup, modo = 'merge') {
    if (!backup || !backup.colecoes) throw new Error('Arquivo de backup inválido.');
    const resumo = {};
    for (const nome of Object.keys(backup.colecoes)) {
      const docs = backup.colecoes[nome];
      if (!Array.isArray(docs)) continue;
      resumo[nome] = { criados: 0, atualizados: 0, erros: 0 };

      if (modo === 'substituir') {
        const existentes = await db.collection(nome).get();
        const batchDel = db.batch();
        existentes.docs.forEach(d => batchDel.delete(d.ref));
        if (!existentes.empty) await batchDel.commit();
      }

      for (let i = 0; i < docs.length; i += 400) {
        const chunk = docs.slice(i, i + 400);
        const batch = db.batch();
        for (const doc of chunk) {
          try {
            const { id, ...resto } = doc;
            const dadosFinal = {};
            Object.keys(resto).forEach(k => {
              const v = resto[k];
              if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
                const dt = new Date(v);
                if (!isNaN(dt.getTime())) { dadosFinal[k] = firebase.firestore.Timestamp.fromDate(dt); return; }
              }
              dadosFinal[k] = v;
            });
            if (modo === 'substituir' || !id) {
              batch.set(id ? db.collection(nome).doc(id) : db.collection(nome).doc(), dadosFinal);
              resumo[nome].criados++;
            } else {
              batch.set(db.collection(nome).doc(id), dadosFinal, { merge: true });
              resumo[nome].atualizados++;
            }
          } catch (e) { resumo[nome].erros++; }
        }
        await batch.commit();
      }
    }
    return resumo;
  }

  async function limparColecao(nomeColecao) {
    const snap = await db.collection(nomeColecao).get();
    if (snap.empty) return 0;
    const chunks = [];
    for (let i = 0; i < snap.docs.length; i += 400) chunks.push(snap.docs.slice(i, i + 400));
    let total = 0;
    for (const chunk of chunks) {
      const batch = db.batch();
      chunk.forEach(d => batch.delete(d.ref));
      await batch.commit();
      total += chunk.length;
    }
    return total;
  }

  // ---------- RETORNO GERAL ----------
  return {
    listarCategorias, criarCategoria, atualizarCategoria, excluirCategoria,
    listarLojas, criarLoja, atualizarLoja, excluirLoja,
    listarPromocoes, obterPromocao, criarPromocao, atualizarPromocao, excluirPromocao, duplicarPromocao, contarPromocoes, limparPromocoesAntigas,
    listarTemplates, obterTemplate, criarTemplate, atualizarTemplate, excluirTemplate, desmarcarTemplatesPadrao, obterTemplatePadrao,
    obterConfiguracoes, salvarConfiguracoes,
    registrarDivulgacao, listarHistorico, gerarRelatorioPorPeriodo, listarRelatorios,
    extrairDadosOferta, // Exportada aqui
    seedInicial, exportarTudo, exportarColecao, importarBackup, limparColecao
  };
})();