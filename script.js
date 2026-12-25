
const servidor = "http://prsu.shop/";
const backend = "https://rc-iptv-backend.pessoaldaniel1402.workers.dev/"

let hls = null;
let requisicao = 0;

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

            document.getElementById("login").style.display = "none";
            document.getElementById("conteudo").style.display = "block";

            configurarMenu(usuario, senha);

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

    if (!document.getElementById("carregarMais")) {

        const botao = document.createElement("button");

        botao.id = "carregarMais";
        botao.textContent = "Carregar mais";

        lista.after(botao);

    }

}


// CONSULTAR SERVIDOR

async function consultarAPI(usuario, senha, acao = "", extras = {}) {

    const resposta = await fetch(backend, {

        method: "POST",

        headers: {
            "Content-Type": "application/json"
        },

        body: JSON.stringify({

            username: usuario,
            password: senha,
            action: acao,
            ...extras

        })

    });

    if (!resposta.ok) {

        throw new Error("Erro na conexão com o backend");

    }

    return resposta.json();

}


// MENU PRINCIPAL

function configurarMenu(usuario, senha) {

    document.getElementById("btnCanais").onclick = () => {
        carregarCatalogo("get_live_streams", usuario, senha);
        console.log("Categoria:", acao);

console.log("Quantidade:", 
    Array.isArray(dados) ? dados.length : "Resposta inválida"
);
    };

    document.getElementById("btnFilmes").onclick = () => {
        carregarCatalogo("get_vod_streams", usuario, senha);
    };

    document.getElementById("btnSeries").onclick = () => {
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
    player.hidden = false;
player.style.display = "block";

player.scrollIntoView({
    behavior: "smooth"
});

console.log("Player iniciado:", tipo, id, extensao);

player.onerror = () => {
    console.error("Erro no vídeo:", player.error?.code);
};

    try {

        const resposta = await fetch(
            backend.replace(/\/+$/, "") + "/play",
            {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({

                    username: usuario,
                    password: senha,
                    tipo: tipo,
                    id: id,
                    extensao: extensao

                })

            }
        );

        const dados = await resposta.json();

        if (!resposta.ok || !dados.url) {

            throw new Error(dados.erro || "Vídeo indisponível");

        }

        if (hls) {

            hls.destroy();
            hls = null;

        }

        player.pause();
        player.removeAttribute("src");
        player.load();

        if (extensao.toLowerCase() === "m3u8"
            && !player.canPlayType("application/vnd.apple.mpegurl")
            && window.Hls && Hls.isSupported()) {

            hls = new Hls();

            hls.loadSource(dados.url);
            hls.attachMedia(player);

            hls.on(Hls.Events.MANIFEST_PARSED, () => {

                player.play().catch(console.error);

            });

            hls.on(Hls.Events.ERROR, (evento, erro) => {

                if (erro.fatal) {

                    alert("Erro na transmissão: " + erro.details);

                }

            });

        } else {

            player.src = dados.url;

            player.play().catch(console.error);

        }

        player.scrollIntoView({
            behavior: "smooth"
        });

    } catch (erro) {

        alert(erro.message);

    }

}

