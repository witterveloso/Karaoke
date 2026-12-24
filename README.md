# Videokê

Abra, clique na música e cante: https://witterveloso.github.io/Karaoke/

- 2.712 músicas prontas, cada uma já ligada ao seu vídeo de karaokê no YouTube
- Fila de cantores: cada um escolhe a música, e a tela chama pelo nome
- Busca por música, artista ou número; também aceita link do YouTube

Os vídeos tocam no player oficial do YouTube e pertencem aos canais que os publicaram.
A lista fica em `acervo.json` e é montada por `ferramentas/montar_acervo.py`.

## Minhas músicas
Para usar uma gravação sua, com a letra no ritmo, palavra por palavra:

- Música de um arquivo (MP3, WAV, MP4...) ou de um link do YouTube
- Busca de letras no [LRCLIB](https://lrclib.net). O tempo pronto só é usado se a gravação for a mesma; senão, vem só a letra
- Marcação do ritmo com a tecla Espaço, por frase ou por palavra
- Importa e exporta LRC

## Online
Funciona direto no navegador. As músicas ficam guardadas só no aparelho de quem usa; nada é enviado para um servidor.

## No computador (Windows)
Abra `Abrir Videoke.bat` (precisa de Python 3). Com o [Whisper](https://github.com/openai/whisper) instalado, a letra é encaixada na música automaticamente.
O catálogo pesquisável é opcional: `ferramentas/atualizar_catalogo.py`.

A música de demonstração usa melodia tradicional em domínio público e letra original. Respeite os direitos autorais das músicas que você adicionar.
