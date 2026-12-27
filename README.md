# Videokê

A música toca no videokê e o celular mostra a letra: digite o código, abra em tela cheia, cante, saia e busque outra.

- Busca por código, música ou artista
- Letra no ritmo ([LRCLIB](https://lrclib.net)): toque quando o canto começar; tocar em uma frase acerta o tempo
- O ritmo corrigido fica guardado no celular para a próxima vez
- Sem letra na internet, dá para colar

`codigos.json` traz os códigos do repertório da Videokê Delivery. A versão anterior, com arquivos de música, está em `computador.html`.

## Online
Funciona direto no navegador. As músicas ficam guardadas só no aparelho de quem usa; nada é enviado para um servidor.

## No computador (Windows)
Abra `Abrir Videoke.bat` (precisa de Python 3). Com o [Whisper](https://github.com/openai/whisper) instalado, a letra é encaixada na música automaticamente.
O catálogo pesquisável é opcional: `ferramentas/atualizar_catalogo.py`.

A música de demonstração usa melodia tradicional em domínio público e letra original. Respeite os direitos autorais das músicas que você adicionar.
