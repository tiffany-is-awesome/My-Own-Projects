/* Genius in other languages (the editor itself, not the user's site).
   Works by swapping known English labels on screen, so every tool keeps working
   and anything not in the list simply stays in English. */
(function () {
  const LANGS = [["en", "English"], ["fil", "Filipino"], ["es", "Español"], ["fr", "Français"], ["pt", "Português"], ["id", "Bahasa Indonesia"]];
  // English, Filipino, Spanish, French, Portuguese, Indonesian
  const ROWS = [
    // top bar and account
    ["My projects", "Mga proyekto ko", "Mis proyectos", "Mes projets", "Meus projetos", "Proyek saya"],
    ["Sign out", "Mag-sign out", "Cerrar sesión", "Se déconnecter", "Sair", "Keluar"],
    ["Sign in", "Mag-sign in", "Iniciar sesión", "Se connecter", "Entrar", "Masuk"],
    ["Get started", "Magsimula", "Empezar", "Commencer", "Começar", "Mulai"],
    ["← Projects", "← Mga proyekto", "← Proyectos", "← Projets", "← Projetos", "← Proyek"],
    ["Help", "Tulong", "Ayuda", "Aide", "Ajuda", "Bantuan"],
    ["History", "Kasaysayan", "Historial", "Historique", "Histórico", "Riwayat"],
    ["Desktop", "Desktop", "Escritorio", "Ordinateur", "Computador", "Desktop"],
    ["Tablet", "Tablet", "Tableta", "Tablette", "Tablet", "Tablet"],
    ["Phone", "Telepono", "Móvil", "Téléphone", "Celular", "Ponsel"],
    ["↗ View live", "↗ Tingnan online", "↗ Ver en línea", "↗ Voir en ligne", "↗ Ver online", "↗ Lihat online"],
    ["Go live", "I-online", "Publicar", "Mettre en ligne", "Publicar", "Tayangkan"],
    ["Share", "Ibahagi", "Compartir", "Partager", "Compartilhar", "Bagikan"],
    ["Preview", "Silipin", "Vista previa", "Aperçu", "Prévia", "Pratinjau"],
    ["Live", "Online", "En línea", "En ligne", "No ar", "Online"],
    ["Draft", "Draft", "Borrador", "Brouillon", "Rascunho", "Draf"],
    ["Saving…", "Sine-save…", "Guardando…", "Enregistrement…", "Salvando…", "Menyimpan…"],
    ["Saved ✓", "Naka-save ✓", "Guardado ✓", "Enregistré ✓", "Salvo ✓", "Tersimpan ✓"],
    // tool rail
    ["Templates", "Mga template", "Plantillas", "Modèles", "Modelos", "Template"],
    ["Content", "Nilalaman", "Contenido", "Contenu", "Conteúdo", "Isi"],
    ["Blog info", "Tungkol sa blog", "Info del blog", "Infos du blog", "Info do blog", "Info blog"],
    ["Posts", "Mga post", "Entradas", "Articles", "Posts", "Tulisan"],
    ["Sections", "Mga bahagi", "Secciones", "Sections", "Seções", "Bagian"],
    ["Design", "Disenyo", "Diseño", "Style", "Design", "Desain"],
    ["Graphics", "Mga larawan", "Gráficos", "Graphismes", "Gráficos", "Grafis"],
    ["Any part", "Anumang bahagi", "Cualquier parte", "N'importe quoi", "Qualquer parte", "Bagian mana pun"],
    ["Animate", "Galaw", "Animar", "Animer", "Animar", "Animasi"],
    ["Sound", "Tunog", "Sonido", "Son", "Som", "Suara"],
    ["Pages", "Mga pahina", "Páginas", "Pages", "Páginas", "Halaman"],
    ["Buttons", "Mga button", "Botones", "Boutons", "Botões", "Tombol"],
    ["Check", "Suriin", "Revisar", "Vérifier", "Revisar", "Periksa"],
    ["More tools", "Iba pang tool", "Más herramientas", "Plus d'outils", "Mais ferramentas", "Alat lainnya"],
    ["Fewer", "Bawasan", "Menos", "Moins", "Menos", "Lebih sedikit"],
    ["Hide", "Itago", "Ocultar", "Masquer", "Ocultar", "Sembunyikan"],
    ["Show", "Ipakita", "Mostrar", "Afficher", "Mostrar", "Tampilkan"],
    // common buttons
    ["Cancel", "Kanselahin", "Cancelar", "Annuler", "Cancelar", "Batal"],
    ["Done", "Tapos na", "Listo", "Terminé", "Pronto", "Selesai"],
    ["Delete", "Burahin", "Eliminar", "Supprimer", "Excluir", "Hapus"],
    ["Remove", "Alisin", "Quitar", "Retirer", "Remover", "Hapus"],
    ["Open", "Buksan", "Abrir", "Ouvrir", "Abrir", "Buka"],
    ["Next", "Susunod", "Siguiente", "Suivant", "Próximo", "Lanjut"],
    ["Back", "Bumalik", "Atrás", "Retour", "Voltar", "Kembali"],
    ["Skip", "Laktawan", "Saltar", "Passer", "Pular", "Lewati"],
    ["Start making", "Simulan na", "Empezar a crear", "Commencer à créer", "Começar a criar", "Mulai membuat"],
    ["Copy link", "Kopyahin ang link", "Copiar enlace", "Copier le lien", "Copiar link", "Salin tautan"],
    ["+ New post", "+ Bagong post", "+ Nueva entrada", "+ Nouvel article", "+ Novo post", "+ Tulisan baru"],
    ["Translate", "Isalin", "Traducir", "Traduire", "Traduzir", "Terjemahkan"],
    ["See it", "Tingnan", "Verlo", "Voir", "Ver", "Lihat"],
    ["Languages", "Mga wika", "Idiomas", "Langues", "Idiomas", "Bahasa"],
    // helper
    ["What next?", "Ano ang susunod?", "¿Y ahora qué?", "Et maintenant ?", "E agora?", "Selanjutnya apa?"],
    ["What goes here?", "Ano ang ilalagay dito?", "¿Qué va aquí?", "Qu'est-ce qu'on met ici ?", "O que vai aqui?", "Apa yang diisi di sini?"],
    ["What does this do?", "Para saan ito?", "¿Qué hace esto?", "À quoi ça sert ?", "Para que serve?", "Ini untuk apa?"],
    ["I'm stuck", "Naiipit ako", "Estoy atascado", "Je suis bloqué", "Estou travado", "Saya bingung"],
    ["Take the 1-minute tour", "Sumama sa 1-minutong tour", "Hacer el recorrido de 1 minuto", "Faire la visite d'une minute", "Fazer o tour de 1 minuto", "Ikuti tur 1 menit"],
    ["Close", "Isara", "Cerrar", "Fermer", "Fechar", "Tutup"],
    ["Send feedback", "Magpadala ng puna", "Enviar comentarios", "Envoyer un avis", "Enviar feedback", "Kirim masukan"],
    ["Helper", "Katulong", "Asistente", "Assistant", "Assistente", "Pemandu"],
    // tour
    ["This is your resume", "Ito ang resume mo", "Este es tu currículum", "Voici ton CV", "Este é o seu currículo", "Ini resume kamu"],
    ["This is your blog", "Ito ang blog mo", "Este es tu blog", "Voici ton blog", "Este é o seu blog", "Ini blog kamu"],
    ["It's a real website. Tap any words on it to change them right there.", "Totoong website ito. I-tap ang kahit anong salita para palitan agad.", "Es un sitio web real. Toca cualquier texto para cambiarlo ahí mismo.", "C'est un vrai site. Touche n'importe quel texte pour le modifier sur place.", "É um site de verdade. Toque em qualquer texto para mudá-lo ali mesmo.", "Ini situs sungguhan. Ketuk tulisan mana pun untuk langsung mengubahnya."],
    ["Tap Preview any time to see it. Then tap any words on it to change them.", "I-tap ang Silipin para makita ito. Tapos i-tap ang kahit anong salita para palitan.", "Toca Vista previa para verlo. Luego toca cualquier texto para cambiarlo.", "Touche Aperçu pour le voir. Puis touche un texte pour le modifier.", "Toque em Prévia para ver. Depois toque em qualquer texto para mudá-lo.", "Ketuk Pratinjau untuk melihatnya. Lalu ketuk tulisan mana pun untuk mengubahnya."],
    ["Write posts", "Magsulat ng post", "Escribe entradas", "Écris des articles", "Escreva posts", "Tulis tulisan"],
    ["Write, publish and pin your posts here.", "Dito ka magsulat, mag-publish at mag-pin ng mga post.", "Escribe, publica y fija tus entradas aquí.", "Écris, publie et épingle tes articles ici.", "Escreva, publique e fixe seus posts aqui.", "Tulis, terbitkan, dan sematkan tulisanmu di sini."],
    ["Your details", "Mga detalye mo", "Tus datos", "Tes infos", "Seus dados", "Detail kamu"],
    ["Type your jobs, school and skills here if you'd rather use boxes.", "Dito i-type ang trabaho, paaralan at skills kung mas gusto mo ng mga kahon.", "Escribe aquí tus trabajos, estudios y habilidades si prefieres usar casillas.", "Tape ici tes emplois, études et compétences si tu préfères des cases.", "Digite aqui seus empregos, estudos e habilidades se preferir usar caixas.", "Ketik pekerjaan, sekolah, dan keahlianmu di sini kalau lebih suka pakai kotak."],
    ["Change the whole look", "Palitan ang buong itsura", "Cambia todo el aspecto", "Change tout le style", "Mude o visual todo", "Ganti seluruh tampilan"],
    ["Pick another template. Your words stay put.", "Pumili ng ibang template. Hindi mawawala ang mga sinulat mo.", "Elige otra plantilla. Tus textos se quedan.", "Choisis un autre modèle. Tes textes restent.", "Escolha outro modelo. Seus textos ficam.", "Pilih template lain. Tulisanmu tetap ada."],
    ["Colors and fonts", "Kulay at font", "Colores y fuentes", "Couleurs et polices", "Cores e fontes", "Warna dan huruf"],
    ["One tap on a style kit restyles everything.", "Isang tap sa style kit, bago na ang lahat.", "Un toque en un estilo lo cambia todo.", "Un seul clic sur un style change tout.", "Um toque num estilo muda tudo.", "Satu ketuk pada gaya mengubah semuanya."],
    ["Change any part", "Palitan ang kahit anong bahagi", "Cambia cualquier parte", "Change n'importe quoi", "Mude qualquer parte", "Ubah bagian mana pun"],
    ["Tap anything on your page to give it its own color, size or animation.", "I-tap ang kahit ano sa pahina para bigyan ito ng sariling kulay, laki o galaw.", "Toca lo que sea en tu página para darle su propio color, tamaño o animación.", "Touche n'importe quel élément pour lui donner sa couleur, sa taille ou son animation.", "Toque em qualquer coisa na página para dar cor, tamanho ou animação próprios.", "Ketuk apa saja di halaman untuk memberi warna, ukuran, atau animasi sendiri."],
    ["Check before you share", "Suriin bago ibahagi", "Revisa antes de compartir", "Vérifie avant de partager", "Revise antes de compartilhar", "Periksa sebelum dibagikan"],
    ["It finds typos, missing details and broken links for you.", "Hinahanap nito ang mali sa spelling, kulang na detalye at sirang link.", "Encuentra erratas, datos que faltan y enlaces rotos por ti.", "Il trouve les fautes, les infos manquantes et les liens cassés.", "Ele encontra erros, dados faltando e links quebrados.", "Ini menemukan salah ketik, detail yang kurang, dan tautan rusak."],
    ["Oops? Undo", "Nagkamali? I-undo", "¿Ups? Deshacer", "Oups ? Annuler", "Ops? Desfazer", "Ups? Urungkan"],
    ["Every change saves itself. Undo or open History to go back.", "Kusang nase-save ang bawat pagbabago. I-undo o buksan ang Kasaysayan para bumalik.", "Cada cambio se guarda solo. Deshaz o abre el Historial para volver.", "Chaque changement s'enregistre tout seul. Annule ou ouvre l'Historique pour revenir.", "Cada mudança salva sozinha. Desfaça ou abra o Histórico para voltar.", "Setiap perubahan tersimpan sendiri. Urungkan atau buka Riwayat untuk kembali."],
    ["One switch gives you a real link to share. Only you see drafts.", "Isang switch lang, may totoong link ka nang maibabahagi. Ikaw lang ang nakakakita ng draft.", "Un interruptor te da un enlace real para compartir. Solo tú ves los borradores.", "Un seul bouton te donne un vrai lien à partager. Toi seul vois les brouillons.", "Um botão te dá um link real para compartilhar. Só você vê os rascunhos.", "Satu sakelar memberimu tautan asli untuk dibagikan. Hanya kamu yang melihat draf."],
    ["Stuck? Tap Help", "Naiipit? I-tap ang Tulong", "¿Atascado? Toca Ayuda", "Bloqué ? Touche Aide", "Travou? Toque em Ajuda", "Bingung? Ketuk Bantuan"],
    ["It tells you what to do next, explains every tool and answers common problems. The tour lives there too.", "Sasabihin nito ang susunod na gagawin, ipapaliwanag ang bawat tool at sasagutin ang mga karaniwang problema. Nandoon din ang tour.", "Te dice qué hacer después, explica cada herramienta y responde dudas comunes. El recorrido también está ahí.", "Elle te dit quoi faire ensuite, explique chaque outil et répond aux questions courantes. La visite est là aussi.", "Diz o que fazer a seguir, explica cada ferramenta e responde dúvidas comuns. O tour também fica lá.", "Ini memberi tahu langkah berikutnya, menjelaskan setiap alat, dan menjawab masalah umum. Tur juga ada di sana."],
  ];
  const IDX = Object.fromEntries(LANGS.map((l, i) => [l[0], i]));
  const pick = () => {
    let v = ""; try { v = localStorage.getItem("genius.ui") || ""; } catch (e) { }
    if (IDX[v] != null) return v;
    for (const n of navigator.languages || [navigator.language || ""]) { const c = String(n).toLowerCase().split("-")[0]; const c2 = c === "tl" ? "fil" : c; if (IDX[c2] != null) return c2; }
    return "en";
  };
  let lang = pick(), map = null;
  const build = () => { const i = IDX[lang]; map = i ? new Map(ROWS.map((r) => [r[0], r[i]])) : null; };
  build();
  const SKIP = "SCRIPT,STYLE,TEXTAREA,INPUT,SELECT,OPTION,IFRAME,CODE,PRE";
  function swapNode(n) {
    const raw = n.nodeValue, t = raw.trim(); if (!t || t.length > 200) return;
    const v = map.get(t); if (v == null || v === t) return;
    const p = n.parentElement; if (!p || p.closest(SKIP.split(",").join(",") + ",[contenteditable=true]")) return;
    n.nodeValue = raw.replace(t, v);
  }
  function swapAttrs(el) { ["title", "placeholder", "aria-label"].forEach((a) => { const v = el.getAttribute && el.getAttribute(a); if (v && map.has(v.trim())) el.setAttribute(a, map.get(v.trim())); }); }
  function walk(root) {
    if (!map || !root) return;
    if (root.nodeType === 3) return swapNode(root);
    if (root.nodeType !== 1 || root.matches(SKIP)) return;
    swapAttrs(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = tw.nextNode())) { if (n.nodeType === 3) swapNode(n); else swapAttrs(n); }
  }
  // The full word list for a language lives in lang/<code>.js and is added here when it arrives.
  let packed = !map;
  function pack(m) { if (!map) return; Object.keys(m || {}).forEach((k) => { if (!map.has(k)) map.set(k, m[k]); }); packed = true; start(); }
  if (map) {
    const sc = document.createElement("script");
    sc.src = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/i18n\.js.*$/, "") : "") + "lang/" + lang + ".js";
    sc.onerror = () => { packed = true; start(); };
    document.head.appendChild(sc);
  }
  let obs;
  function start() {
    document.documentElement.lang = lang;
    if (!map || obs || !packed || !document.body) return;
    walk(document.body);
    obs = new MutationObserver((ms) => ms.forEach((m) => { if (m.type === "characterData") swapNode(m.target); else m.addedNodes.forEach(walk); }));
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
  window.GeniusUI = {
    LANGS, pack, get lang() { return lang; },
    t: (en) => (map && map.get(en)) || en,
    set(c) { if (IDX[c] == null) return; try { localStorage.setItem("genius.ui", c); } catch (e) { } location.reload(); },
  };
})();
