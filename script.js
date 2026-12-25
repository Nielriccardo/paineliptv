const backend = "https://rc-iptv-backend.pessoaldaniel1402.workers.dev/";

let hls = null;
let requisicao = 0;
let requisicaoVideo = 0;

// LOGIN

async function conectar() {

    const usuario = document.getElementById("usuario").value;
    const senha = document.getElementById("senha").value;
    const status = document.getElementById("status");

    status.textContent = "Conectando...";

    try {

        const dados = await consultarAPI(usuario, senha);

        if (Number(dados.user_info?.auth) === 1) {

            prepararInterface();

            configurarMenu(usuario, senha);

            document.getElementById("login").style.display = "none";
            document.getElementById("conteudo").style.display = "block";

        } else {

            status.textContent = "Usuário ou senha inválidos!";

        }

    } catch (erro) {

        status.textContent = "Falha no login: " + erro.message;

    }

}


// PREPARAR INTERFACE

function prepararInterface() {

    const lista = document.getElementById("canais");

    if (!lista) {
        throw new Error("Elemento canais não encontrado no HTML.");
    }

    if (!document.getElementById("pesquisa")) {

        const pesquisa = document.createElement("input");

        pesquisa.id = "pesquisa";
        pesquisa.type = "search";
        pesquisa.placeholder = "Pesquisar conteúdo...";

        lista.before(pesquisa);

    }

    const antigo = document.getElementById("carregarcanais");
    if (antigo) {
        if (document.getElementById("carregarMais")) antigo.remove();
        else antigo.id = "carregarMais";
    }

    if (!document.getElementById("carregarMais")) {

        const botao = document.createElement("button");

        botao.id = "carregarMais";
        botao.textContent = "Carregar mais";

        lista.after(botao);

    }

}


// CONSULTAR SERVIDOR

async function consultarAPI(usuario, senha, acao = "", extras = {}) {
    const controle = new AbortController();
    const tempo = setTimeout(() => controle.abort(), acao ? 90000 : 30000);

    try {
        const resposta = await fetch(backend, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                username: usuario,
                password: senha,
                action: acao,
                ...extras
            }),
            signal: controle.signal,
            cache: "no-store"
        });

        console.info("Backend API:", acao || "login", "HTTP", resposta.status);

        if (!resposta.ok) {
            const mensagens = {
                400: "Requisição rejeitada pelo backend.",
                401: "Credenciais recusadas.",
                403: "Acesso negado. Confira SITE no Cloudflare.",
                404: "Endereço do Worker não encontrado.",
                429: "Limite de requisições atingido.",
                500: "Erro interno no Worker.",
                502: "O Worker não conseguiu concluir a consulta ao servidor IPTV.",
                503: "Serviço temporariamente indisponível.",
                504: "Tempo de resposta excedido."
            };
            let detalhe = "";
            try {
                const falha = await resposta.json();
                if (typeof falha.erro === "string") detalhe = falha.erro.slice(0, 300);
            } catch {}
            throw new Error("HTTP " + resposta.status + " — " + (detalhe || mensagens[resposta.status] || "Falha no backend."));
        }

        try {
            return await resposta.json();
        } catch (erro) {
            if (erro.name === "AbortError") throw erro;
            throw new Error("HTTP " + resposta.status + " — O backend retornou dados que não são JSON.");
        }

    } catch (erro) {
        if (erro.name === "AbortError") {
            throw new Error("Tempo de conexão excedido.");
        }
        if (erro.name === "TypeError") {
            throw new Error("Falha de rede ou CORS. Confira a origem do site no Worker.");
        }
        throw erro;
    } finally {
        clearTimeout(tempo);
    }
}


// MENU PRINCIPAL

function configurarMenu(usuario, senha) {

    (document.getElementById("btnCanais") || document.getElementById("btncanais")).onclick = () => {
        carregarCatalogo("get_live_streams", usuario, senha);
    };

    (document.getElementById("btnFilmes") || document.getElementById("btnfilmes")).onclick = () => {
        carregarCatalogo("get_vod_streams", usuario, senha);
    };

    (document.getElementById("btnSeries") || document.getElementById("btnseries")).onclick = () => {
        carregarCatalogo("get_series", usuario, senha);
    };

    carregarCatalogo("get_live_streams", usuario, senha);

}


// CARREGAR CONTEÚDO

async function carregarCatalogo(acao, usuario, senha) {

    const atual = ++requisicao;
    const lista = document.getElementById("canais");

    lista.textContent = "Carregando conteúdo...";

    try {

        prepararInterface();

        document.getElementById("carregarMais").style.display = "none";
        document.getElementById("pesquisa").disabled = true;

        const dados = await consultarAPI(usuario, senha, acao);

        if (atual !== requisicao) return;

        console.info("Categoria:", acao, "Quantidade:", Array.isArray(dados) ? dados.length : "Resposta inválida");

        if (!Array.isArray(dados)) {
            throw new Error("Catálogo inválido.");
        }

        exibirLista(dados, item => {

            if (acao === "get_live_streams") {

                reproduzir(
                    "live",
                    item.stream_id,
                    "m3u8",
                    usuario,
                    senha
                );

            } else if (acao === "get_vod_streams") {

                reproduzir(
                    "movie",
                    item.stream_id,
                    item.container_extension || "mp4",
                    usuario,
                    senha
                );

            } else if (acao === "get_series") {

                carregarEpisodios(
                    item.series_id,
                    usuario,
                    senha
                );

            }

        });

    } catch (erro) {

        if (atual === requisicao) {
            lista.textContent = "Erro: " + erro.message;
        }

    } finally {

        if (atual === requisicao && document.getElementById("pesquisa")) {
            document.getElementById("pesquisa").disabled = false;
        }

    }

}


// EXIBIR CONTEÚDOS

function exibirLista(dados, aoClicar) {

    prepararInterface();

    const lista = document.getElementById("canais");
    const pesquisa = document.getElementById("pesquisa");
    const mais = document.getElementById("carregarMais");

    let limite = 50;

    pesquisa.value = "";
    pesquisa.disabled = false;

    function atualizar() {

        const termo = pesquisa.value.toLowerCase().trim();

        const filtrados = dados.filter(item =>
            String(item.name || "").toLowerCase().includes(termo)
        );

        lista.replaceChildren();

        filtrados.slice(0, limite).forEach(item => {

            const botao = document.createElement("button");

            botao.textContent = item.name || "Sem título";

            botao.onclick = () => aoClicar(item);

            lista.appendChild(botao);

        });

        mais.style.display = filtrados.length > limite
            ? "block"
            : "none";

        if (filtrados.length === 0) {

            lista.textContent = "Nenhum conteúdo encontrado.";

        }

    }

    pesquisa.oninput = () => {

        limite = 50;
        atualizar();

    };

    mais.onclick = () => {

        limite += 50;
        atualizar();

    };

    atualizar();

}


// CARREGAR EPISÓDIOS


async function carregarEpisodios(id, usuario, senha) {

    const atual = ++requisicao;

    const lista = document.getElementById("canais");
    const pesquisa = document.getElementById("pesquisa");

    lista.textContent = "Carregando temporadas...";

    pesquisa.disabled = true;

    document.getElementById("carregarMais").style.display = "none";

    try {

        const dados = await consultarAPI(
            usuario,
            senha,
            "get_series_info",
            { series_id: id }
        );

        if (atual !== requisicao) return;

        const temporadas = Object.entries(dados.episodes || {})
            .filter(([numero, episodios]) => Array.isArray(episodios))
            .map(([numero, episodios]) => ({

                name: "Temporada " + numero,
                numero: numero,
                episodios: episodios

            }));

        function mostrarTemporadas() {

            exibirLista(temporadas, temporada => {

                mostrarEpisodios(temporada);

            });

        }

        function mostrarEpisodios(temporada) {

            const episodios = temporada.episodios.map(ep => ({

                ...ep,

                name: `Episódio ${ep.episode_num} - ${ep.title || ""}`

            }));

            episodios.unshift({
                name: "← Voltar para temporadas",
                voltar: true
            });

            exibirLista(episodios, ep => {

                if (ep.voltar) {

                    mostrarTemporadas();
                    return;

                }

                reproduzir(
                    "series",
                    ep.id,
                    ep.container_extension || "mp4",
                    usuario,
                    senha
                );

            });

        }

        mostrarTemporadas();

    } catch (erro) {

        if (atual === requisicao) {
            lista.textContent = "Erro ao carregar séries: " + erro.message;
        }

    } finally {

        if (atual === requisicao) {
            pesquisa.disabled = false;
        }

    }

}


// REPRODUZIR CANAIS, FILMES E EPISÓDIOS


async function reproduzir(tipo, id, extensao, usuario, senha) {
    const player = document.getElementById("player");

    if (!(player instanceof HTMLVideoElement)) {
        alert('Confira o HTML: o vídeo precisa ter id="player".');
        return;
    }

    const atual = ++requisicaoVideo;
    let mensagem = document.getElementById("statusPlayer");

    if (!mensagem) {
        mensagem = document.createElement("p");
        mensagem.id = "statusPlayer";
        mensagem.setAttribute("role", "status");
        mensagem.style.cssText = "color:#fff; margin:12px auto; padding:8px; text-align:center; overflow-wrap:anywhere;";
        player.after(mensagem);
    }

    function informar(texto) {
        if (atual === requisicaoVideo) mensagem.textContent = texto;
    }

    function tentarReproduzir() {
        if (atual !== requisicaoVideo) return;
        player.play().catch(erro => {
            if (atual !== requisicaoVideo) return;
            if (erro.name === "AbortError") return;
            if (erro.name === "NotAllowedError") {
                informar("Vídeo carregado. Aperte Play no player.");
            } else {
                informar("Falha ao iniciar o vídeo: " + erro.name);
            }
        });
    }

    player.hidden = false;
    player.style.display = "block";
    player.style.margin = "15px auto";
    player.controls = true;
    player.playsInline = true;
    player.scrollIntoView({ behavior: "smooth", block: "center" });

    player.onerror = null;
    player.onplaying = null;
    player.onwaiting = null;

    if (hls) {
        hls.destroy();
        hls = null;
    }
    player.pause();
    player.removeAttribute("src");
    player.load();

    informar("Solicitando vídeo ao Cloudflare...");
    console.info("Player:", tipo, "ID:", id, "Formato:", extensao);

    const controle = new AbortController();
    const tempo = setTimeout(() => controle.abort(), 30000);

    try {
        const ext = String(extensao || "mp4").toLowerCase().replace(/^\./, "");

        const resposta = await fetch(
            backend.replace(/\/+$/, "") + "/play",
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: usuario,
                    password: senha,
                    tipo,
                    id,
                    extensao: ext
                }),
                signal: controle.signal,
                cache: "no-store"
            }
        );

        if (atual !== requisicaoVideo) return;

        console.info("Backend /play: HTTP", resposta.status);

        let dados;
        try {
            dados = await resposta.json();
        } catch {
            throw new Error("Backend /play retornou resposta inválida (HTTP " + resposta.status + "). Confira o Deploy.");
        }

        if (!resposta.ok || !dados.url) {
            throw new Error("Backend /play: HTTP " + resposta.status + " — " + (dados.erro || "Vídeo indisponível."));
        }

        const urlVideo = new URL(dados.url);
        if (urlVideo.protocol !== "https:" || urlVideo.origin !== new URL(backend).origin) {
            throw new Error("O backend não retornou um endereço HTTPS de vídeo válido.");
        }

        if (atual !== requisicaoVideo) return;

        informar("Conectando à transmissão...");

        player.onplaying = () => informar("Reproduzindo.");

        player.onwaiting = () => informar("Carregando vídeo...");

        player.onerror = () => {
            if (atual !== requisicaoVideo) return;
            const codigo = player.error?.code;
            const detalhes = {
                1: "Reprodução interrompida.",
                2: "Falha de rede ao carregar a transmissão.",
                3: "Não foi possível decodificar o vídeo.",
                4: "Formato incompatível ou vídeo indisponível."
            };
            informar("Erro de vídeo " + (codigo || "?") + ": " + (detalhes[codigo] || "Falha de reprodução."));
            console.error("Erro do player:", codigo);
        };

        if (ext === "m3u8") {
            if (player.canPlayType("application/vnd.apple.mpegurl")) {
                player.src = urlVideo.href;
                tentarReproduzir();
            } else if (window.Hls && Hls.isSupported()) {

                const instancia = new Hls();
                hls = instancia;

                instancia.on(Hls.Events.MEDIA_ATTACHED, () => {
                    if (atual === requisicaoVideo) instancia.loadSource(urlVideo.href);
                });

                instancia.on(Hls.Events.MANIFEST_PARSED, tentarReproduzir);

                instancia.on(Hls.Events.ERROR, (_, erro) => {
                    if (atual !== requisicaoVideo) return;
                    if (erro.fatal) {
                        const http = erro.response?.code;
                        informar("Erro HLS: " + erro.details + (http ? " (HTTP " + http + ")" : ""));
                        console.error("Erro HLS:", erro.details, "HTTP:", http || "indisponível");
                        const falha = erro.response?.text || erro.response?.data;
                        if (typeof falha === "string") {
                            try {
                                const detalhe = JSON.parse(falha);
                                if (typeof detalhe.erro === "string") informar("Erro HLS: " + detalhe.erro);
                            } catch {}
                        }
                    }
                });

                instancia.attachMedia(player);

            } else {
                throw new Error("HLS.js não carregou ou o navegador não oferece suporte a HLS.");
            }

        } else {
            player.src = urlVideo.href;
            tentarReproduzir();
        }

    } catch (erro) {
        if (atual !== requisicaoVideo) return;
        const texto = erro.name === "AbortError"
            ? "O backend demorou mais de 30 segundos para responder."
            : erro.message;
        informar("Não foi possível reproduzir: " + texto);
        console.error("Falha na reprodução:", erro.name);
    } finally {
        clearTimeout(tempo);
    }
}



