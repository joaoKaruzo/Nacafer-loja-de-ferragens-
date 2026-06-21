/* ═══════════════════════════════════════════════════════════════
   NACAFER — script.js  (versão 3.0)
   ─────────────────────────────────────────────────────────────
   • Carrinho persistente via localStorage
   • Busca inteligente por nome + categoria + tags
   • Destaque de produto via MutationObserver (não depende de delay)
   • Funciona em index.html e em todas as páginas de categoria
═══════════════════════════════════════════════════════════════ */

'use strict';

/* ─── CONFIGURAÇÃO ─── */
const WPP_NUMBER = '5511947096983'; // ← troque pelo número real
const CART_KEY   = 'nacafer_cart';

/* ═══════════════════════════════════════════════════════════════
   BANCO DE PRODUTOS — lido do Firebase Firestore (com fallback
   automático para localStorage caso o Firebase não esteja
   disponível ou a página ainda não tenha carregado os SDKs).
   ─────────────────────────────────────────────────────────────
   Os produtos são gerenciados pelo painel admin.html e ficam
   salvos na coleção "produtos" do Firestore — visíveis para
   QUALQUER pessoa que acesse o site, em qualquer navegador.

   ► Para adicionar/editar/excluir produtos: abra admin.html
═══════════════════════════════════════════════════════════════ */

/* cache em memória — preenchido depois que o Firestore responde */
let _todosProdutosCache = [];
let produtosQuery = [];  // usado pela busca; populado assincronamente

/**
 * Converte um documento do formato do admin para o formato da busca.
 */
function _converterParaBusca(p) {
  return {
    nome:      p.nome,
    categoria: p.categoria,
    link:      p.pagina + '#' + p.slug,
    icone:     p.icone || 'fa-box',
    tags:      p.tags  || '',
  };
}

/**
 * Lê produtos do localStorage (modo offline / fallback).
 */
function _lerProdutosLocalStorage() {
  try {
    const raw = localStorage.getItem('nacafer_produtos');
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

/**
 * Busca todos os produtos do Firestore. Retorna uma Promise.
 * Se o Firebase não estiver configurado (variável `db` ausente),
 * cai automaticamente no localStorage.
 */
async function carregarProdutosFirestore() {
  if (typeof db === 'undefined') {
    /* Firebase não carregado nesta página — usa localStorage */
    return _lerProdutosLocalStorage();
  }
  try {
    const snap = await db.collection(PRODUTOS_COLLECTION).get();
    const lista = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    /* mantém uma cópia local como cache para abrir mais rápido depois
       e funcionar mesmo se a internet cair momentaneamente */
    localStorage.setItem('nacafer_produtos', JSON.stringify(lista));
    return lista;
  } catch (err) {
    console.warn('Firestore indisponível, usando cache local:', err);
    return _lerProdutosLocalStorage();
  }
}

/**
 * Inicializa o banco de produtos: busca do Firestore, preenche o
 * cache e o array de busca, e dispara um evento customizado
 * "produtosCarregados" para que outras funções (renderCategoryPage,
 * busca) saibam que já podem usar os dados.
 */
async function initProdutos() {
  _todosProdutosCache = await carregarProdutosFirestore();
  produtosQuery = _todosProdutosCache.map(_converterParaBusca);
  document.dispatchEvent(new CustomEvent('produtosCarregados'));
}
/* ─── FIM DO BANCO ─── */


/* ═══════════════════════════════════════════════════════════════
   UTILITÁRIO — NORMALIZAR TEXTO
   Remove acentos e deixa tudo minúsculo para comparações.
═══════════════════════════════════════════════════════════════ */
function norm(str) {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/* ─── SLUG: gera id de âncora a partir do nome ─── */
function slugify(str) {
  return norm(str)
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}


/* ═══════════════════════════════════════════════════════════════
   RENDERIZAÇÃO DE PÁGINA DE CATEGORIA
   ─────────────────────────────────────────────────────────────
   Lê os produtos do localStorage filtrados pela categoria,
   renderiza os cards no #productsGrid e ativa o scroll reveal.

   USO em cada página de categoria (substitui CATEGORY_PRODUCTS):
     document.addEventListener('DOMContentLoaded', () => {
       renderCategoryPage('Ferramentas');
     });
═══════════════════════════════════════════════════════════════ */
function renderCategoryPage(categoria) {
  const grid = document.getElementById('productsGrid');
  if (!grid) return;

  /* mostra um loading enquanto busca do Firestore */
  grid.innerHTML = `
    <div style="grid-column:1/-1;text-align:center;padding:4rem 2rem;color:#7A6040">
      <i class="fa-solid fa-spinner fa-spin" style="font-size:2.2rem;opacity:0.4;display:block;margin-bottom:1rem"></i>
      <p style="font-family:'Barlow Condensed',sans-serif;font-size:1rem;font-weight:700;text-transform:uppercase;letter-spacing:0.08em">
        Carregando produtos...
      </p>
    </div>`;

  function desenhar() {
    /* filtra pela categoria desta página usando o cache já carregado */
    const lista = _todosProdutosCache.filter(p =>
      norm(p.categoria) === norm(categoria)
    );

    if (!lista.length) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:4rem 2rem;color:#7A6040">
          <i class="fa-solid fa-box-open" style="font-size:3rem;opacity:0.2;display:block;margin-bottom:1rem"></i>
          <p style="font-family:'Barlow Condensed',sans-serif;font-size:1.1rem;font-weight:700;
             text-transform:uppercase;letter-spacing:0.08em">
            Nenhum produto cadastrado nesta categoria ainda.
          </p>
          <p style="font-size:0.88rem;margin-top:0.5rem">
            Acesse o <a href="admin.html" style="color:#9B1C1C;font-weight:600">painel admin</a> para adicionar produtos.
          </p>
        </div>`;
      return;
    }

    grid.innerHTML = lista.map(p => {
      const id    = p.slug || slugify(p.nome || '');
      const nome  = p.nome  || '';
      const cat   = p.categoria || '';
      const desc  = p.desc  || '';
      const preco = parseFloat(p.preco) || 0;
      const img   = p.img   || '';
      const badge = p.badge || null;

      const cartObj = {
        id:    p.id,
        name:  nome,
        cat:   cat,
        desc:  desc,
        price: preco,
        img:   img
      };

      return `
        <div class="product-card reveal" id="${id}">
          <div class="product-img-wrap">
            <img src="${img || 'https://placehold.co/500x200/e8e0d4/7A6040?text=Nacafer'}"
              alt="${nome}" loading="lazy"
              onerror="this.src='https://placehold.co/500x200/e8e0d4/7A6040?text=Nacafer'">
            ${badge ? `<span class="product-badge ${badge.cls}">${badge.text}</span>` : ''}
          </div>
          <div class="product-info">
            <p class="product-cat">${cat}</p>
            <h3 class="product-name">${nome}</h3>
            <p class="product-desc">${desc}</p>
            <div class="product-footer">
              <div class="product-price">
                <small>por apenas</small>
                ${fmt(preco)}
              </div>
              <button class="btn-add-cart"
                onclick="addToCart(${JSON.stringify(cartObj).replace(/"/g,'&quot;')}, this)">
                <i class="fa-solid fa-cart-plus"></i> Adicionar
              </button>
            </div>
          </div>
        </div>`;
    }).join('');

    /* scroll reveal */
    grid.querySelectorAll('.reveal').forEach((el, i) => {
      el.style.transitionDelay = `${(i % 4) * 0.08}s`;
      const obs = new IntersectionObserver(entries => {
        entries.forEach(e => {
          if (e.isIntersecting) { el.classList.add('visible'); obs.unobserve(el); }
        });
      }, { threshold: 0.1 });
      obs.observe(el);
    });

    /* destaque por hash, agora que os cards existem */
    _aplicarHashHighlight();
  }

  /* se os produtos já foram carregados, desenha direto.
     senão, espera o evento disparado por initProdutos(). */
  if (_todosProdutosCache.length > 0 || produtosQuery.length > 0) {
    desenhar();
  } else {
    document.addEventListener('produtosCarregados', desenhar, { once: true });
  }
}


/* ═══════════════════════════════════════════════════════════════
   CARRINHO — PERSISTÊNCIA
═══════════════════════════════════════════════════════════════ */
function cartLoad() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; }
  catch { return []; }
}
function cartSave(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}


/* ═══════════════════════════════════════════════════════════════
   CARRINHO — OPERAÇÕES
═══════════════════════════════════════════════════════════════ */
function addToCart(product, btn) {
  const cart = cartLoad();
  const existing = cart.find(i => String(i.product.id) === String(product.id));
  if (existing) { existing.qty++; } else { cart.push({ product, qty: 1 }); }
  cartSave(cart);
  updateCartUI();

  if (btn) {
    const original = btn.innerHTML;
    btn.classList.add('added');
    btn.innerHTML = '<i class="fa-solid fa-check"></i> Adicionado!';
    btn.disabled = true;
    setTimeout(() => {
      btn.classList.remove('added');
      btn.innerHTML = original;
      btn.disabled = false;
    }, 1400);
  }

  showToast(`<i class="fa-solid fa-check"></i> ${product.name} adicionado!`);
  openCart();
}

function removeFromCart(productId) {
  /* compara como string para funcionar com ids como 'd401' e numéricos */
  cartSave(cartLoad().filter(i => String(i.product.id) !== String(productId)));
  updateCartUI();
}

function changeQty(productId, delta) {
  const cart = cartLoad();
  const item  = cart.find(i => String(i.product.id) === String(productId));
  if (!item) return;
  item.qty += delta;
  cartSave(item.qty <= 0
    ? cart.filter(i => String(i.product.id) !== String(productId))
    : cart);
  updateCartUI();
}

function limparCarrinho() {
  if (!cartLoad().length) return;
  if (!confirm('Tem certeza que deseja limpar o carrinho?')) return;
  cartSave([]);
  updateCartUI();
}

function cartTotal(cart) { return cart.reduce((s, i) => s + i.product.price * i.qty, 0); }
function cartCount(cart) { return cart.reduce((s, i) => s + i.qty, 0); }


/* ═══════════════════════════════════════════════════════════════
   CARRINHO — UI
═══════════════════════════════════════════════════════════════ */
function updateCartUI() {
  const cart  = cartLoad();
  const count = cartCount(cart);

  const badge = document.getElementById('cartBadge');
  if (badge) {
    badge.textContent = count;
    badge.classList.toggle('visible', count > 0);
  }

  const container = document.getElementById('cartItems');
  if (container) {
    if (!cart.length) {
      container.innerHTML = `
        <div class="cart-empty">
          <i class="fa-solid fa-cart-shopping"></i>
          <p>Carrinho vazio</p>
          <span>Navegue pelas categorias e adicione produtos.</span>
        </div>`;
    } else {
      container.innerHTML = cart.map(item => `
        <div class="cart-item">
          <img class="cart-item-img"
            src="${item.product.img}"
            alt="${item.product.name}"
            onerror="this.src='https://placehold.co/64x64/e8e0d4/7A6040?text=N'">
          <div class="cart-item-info">
            <p class="cart-item-name">${item.product.name}</p>
            <p class="cart-item-unit">${fmt(item.product.price)} / un.</p>
            <p class="cart-item-subtotal">${fmt(item.product.price * item.qty)}</p>
          </div>
          <div class="cart-item-controls">
            <div class="qty-group">
              <button class="qty-btn" onclick="changeQty('${item.product.id}', -1)">−</button>
              <span class="qty-display">${item.qty}</span>
              <button class="qty-btn" onclick="changeQty('${item.product.id}', +1)">+</button>
            </div>
            <button class="btn-remove" onclick="removeFromCart('${item.product.id}')">
              <i class="fa-solid fa-trash-can"></i> Remover
            </button>
          </div>
        </div>`).join('');
    }
  }

  const totalEl = document.getElementById('cartTotal');
  if (totalEl) totalEl.textContent = fmt(cartTotal(cart));

  const btnCO = document.getElementById('btnCheckout');
  if (btnCO) btnCO.disabled = !cart.length;
}

function openCart() {
  document.getElementById('cartDrawer')?.classList.add('open');
  document.getElementById('cartOverlay')?.classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeCart() {
  document.getElementById('cartDrawer')?.classList.remove('open');
  document.getElementById('cartOverlay')?.classList.remove('open');
  document.body.style.overflow = '';
}

function finalizarPedido() {
  const cart = cartLoad();
  if (!cart.length) return;
  const itens = cart.map(i =>
    `• ${i.qty}x ${i.product.name} — ${fmt(i.product.price * i.qty)}`).join('\n');
  const msg =
    `*Pedido Nacafer para Retirada* 🔧\n\n${itens}\n\n` +
    `*Total estimado: ${fmt(cartTotal(cart))}*\n\n` +
    `_Gostaria de confirmar disponibilidade para retirada na loja._`;
  window.open(`https://wa.me/${WPP_NUMBER}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
}


/* ═══════════════════════════════════════════════════════════════
   UTILITÁRIO — MOEDA
═══════════════════════════════════════════════════════════════ */
function fmt(v) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

let _toastTimer;
function showToast(html) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.innerHTML = html;
  el.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}


/* ═══════════════════════════════════════════════════════════════
   BUSCA INTELIGENTE
   ─────────────────────────────────────────────────────────────
   Separa o texto digitado em palavras e exige que TODAS estejam
   presentes em pelo menos um dos campos: nome, categoria ou tags.
   Isso permite "disco starret" encontrar "Disco de Corte Starrett".
═══════════════════════════════════════════════════════════════ */
function buscarProdutos(query, max = 5) {
  if (!query || query.trim().length < 2) return [];

  /* divide em palavras individuais, normaliza cada uma */
  const palavras = norm(query).split(/\s+/).filter(Boolean);

  return produtosQuery.filter(p => {
    /* texto de busca unificado do produto */
    const haystack = norm(`${p.nome} ${p.categoria} ${p.tags || ''}`);
    /* TODAS as palavras precisam aparecer no haystack */
    return palavras.every(w => haystack.includes(w));
  }).slice(0, max);
}


/* ─── highlight: negrita o trecho encontrado ─── */
function escapeRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function highlight(text, query) {
  const palavras = norm(query).split(/\s+/).filter(Boolean);
  let result = text;
  palavras.forEach(w => {
    const re = new RegExp(`(${escapeRegex(w)})`, 'gi');
    result = result.replace(re, '<mark>$1</mark>');
  });
  return result;
}


/* ═══════════════════════════════════════════════════════════════
   BUSCA — RENDER E EVENTOS
═══════════════════════════════════════════════════════════════ */
function renderSuggestions(resultados, query) {
  const box   = document.getElementById('searchSuggestions');
  const input = document.getElementById('searchInput');
  if (!box) return;

  if (!resultados.length) {
    box.innerHTML = `<p class="search-no-result">Nenhum resultado para "<strong>${query}</strong>"</p>`;
    box.classList.add('open');
    input?.setAttribute('aria-expanded', 'true');
    return;
  }

  const header = `<div class="search-suggestions-header">${resultados.length} resultado${resultados.length > 1 ? 's' : ''}</div>`;
  const itens  = resultados.map((p, idx) => `
    <a class="search-suggestion-item" href="${p.link}" data-index="${idx}" role="option" tabindex="-1">
      <span class="suggest-icon"><i class="fa-solid ${p.icone || 'fa-magnifying-glass'}"></i></span>
      <span class="suggest-text">
        <span class="suggest-name">${highlight(p.nome, query)}</span>
        <span class="suggest-cat">${p.categoria}</span>
      </span>
    </a>`).join('');

  box.innerHTML = header + itens;
  box.classList.add('open');
  input?.setAttribute('aria-expanded', 'true');
}

function closeSuggestions() {
  document.getElementById('searchSuggestions')?.classList.remove('open');
  document.getElementById('searchInput')?.setAttribute('aria-expanded', 'false');
}

function submitSearch() {
  const query = document.getElementById('searchInput')?.value.trim() || '';
  const first = buscarProdutos(query, 1)[0];
  window.location.href = first ? first.link : 'index.html#categorias';
}

function initSearch() {
  const input = document.getElementById('searchInput');
  const btn   = document.getElementById('searchBtn');
  const box   = document.getElementById('searchSuggestions');
  if (!input || !box) return;

  input.addEventListener('input', () => {
    const q = input.value.trim();
    q.length < 2 ? closeSuggestions() : renderSuggestions(buscarProdutos(q), q);
  });

  input.addEventListener('keydown', e => {
    const items  = [...box.querySelectorAll('.search-suggestion-item')];
    const active = box.querySelector('.search-suggestion-item.active');
    let idx = active ? Number(active.dataset.index) : -1;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      idx = Math.min(idx + 1, items.length - 1);
      items.forEach(i => i.classList.remove('active'));
      items[idx]?.classList.add('active');
      items[idx]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      idx = Math.max(idx - 1, 0);
      items.forEach(i => i.classList.remove('active'));
      items[idx]?.classList.add('active');
      items[idx]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active) { window.location.href = active.href; }
      else { submitSearch(); }
    } else if (e.key === 'Escape') {
      closeSuggestions(); input.blur();
    }
  });

  btn?.addEventListener('click', submitSearch);

  document.addEventListener('click', e => {
    if (!document.getElementById('searchWrap')?.contains(e.target)) closeSuggestions();
  });

  input.addEventListener('focus', () => {
    const q = input.value.trim();
    if (q.length >= 2) renderSuggestions(buscarProdutos(q), q);
  });
}


/* ═══════════════════════════════════════════════════════════════
   DESTAQUE DE PRODUTO VIA HASH DA URL
   ─────────────────────────────────────────────────────────────
   _aplicarHashHighlight() — chamada por renderCategoryPage()
     DEPOIS que os cards já existem no DOM. Rola e pisca direto.

   initHashHighlight() — chamada no DOMContentLoaded como fallback
     para páginas estáticas. Usa MutationObserver caso os cards
     ainda não existam.
═══════════════════════════════════════════════════════════════ */
function _aplicarHashHighlight() {
  const hash = window.location.hash;
  if (!hash || hash.length < 2) return;

  const card = document.getElementById(hash.slice(1));
  if (!card) return;

  /* aguarda 120ms para o browser terminar de pintar */
  setTimeout(() => {
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card.classList.add('produto-destacado');
    setTimeout(() => card.classList.remove('produto-destacado'), 3500);
  }, 120);
}

function initHashHighlight() {
  const hash = window.location.hash;
  if (!hash || hash.length < 2) return;

  const targetId = hash.slice(1);

  /* tenta imediatamente — funciona se o card já está no DOM */
  const cardImediato = document.getElementById(targetId);
  if (cardImediato) {
    setTimeout(() => {
      cardImediato.scrollIntoView({ behavior: 'smooth', block: 'center' });
      cardImediato.classList.add('produto-destacado');
      setTimeout(() => cardImediato.classList.remove('produto-destacado'), 3500);
    }, 120);
    return;
  }

  /*
   * Card ainda não existe — renderCategoryPage() ainda não rodou.
   * MutationObserver age assim que o card aparece no DOM.
   */
  const observer = new MutationObserver(() => {
    const card = document.getElementById(targetId);
    if (!card) return;
    observer.disconnect();
    setTimeout(() => {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.add('produto-destacado');
      setTimeout(() => card.classList.remove('produto-destacado'), 3500);
    }, 120);
  });

  observer.observe(document.body, { childList: true, subtree: true });

  /* segurança: desliga após 8 s */
  setTimeout(() => observer.disconnect(), 8000);
}


/* ═══════════════════════════════════════════════════════════════
   INICIALIZAÇÃO — roda em todas as páginas
═══════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {

  /* carrega produtos do Firestore (ou localStorage como fallback) */
  initProdutos();

  updateCartUI();
  initSearch();
  initHashHighlight();

  document.getElementById('cartOverlay')?.addEventListener('click', closeCart);

  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCart(); });

  document.getElementById('menuToggle')?.addEventListener('click', () =>
    document.getElementById('mainNav')?.classList.toggle('open')
  );

  /* smooth scroll para âncoras internas */
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const target = document.querySelector(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      window.scrollTo({
        top: target.getBoundingClientRect().top + window.scrollY - (68 + 36),
        behavior: 'smooth'
      });
      document.getElementById('mainNav')?.classList.remove('open');
    });
  });

  /* sombra do header ao rolar */
  const hdr = document.querySelector('header');
  window.addEventListener('scroll', () => {
    if (!hdr) return;
    hdr.style.boxShadow = window.scrollY > 30
      ? '0 4px 30px rgba(0,0,0,0.45)'
      : '0 2px 20px rgba(0,0,0,0.35)';
  }, { passive: true });

  /* scroll reveal */
  const revealObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('visible'); revealObs.unobserve(e.target); }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.reveal').forEach((el, i) => {
    el.style.transitionDelay = `${(i % 4) * 0.08}s`;
    revealObs.observe(el);
  });

  setTimeout(() => document.getElementById('heroGrid')?.classList.add('visible'), 300);
});
