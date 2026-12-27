# Videokê

Catálogo do videokê no celular: escolha a música, digite o código no aparelho e, se quiser, acompanhe a letra.

- Busca por música, cantor, começo da letra ou código
- "Na dúvida": sorteio e catálogo geral por cantor, de A a Z
- Só mostra os cartuchos marcados em "Meus cartuchos"
- "Vou cantar" e favoritas, guardadas em cada celular
- Letra em tela cheia, no ritmo ([LRCLIB](https://lrclib.net)); tocar em uma frase acerta o tempo

`musicas.json` é a lista dos modelos VMP2500 e VMP3700, montada por `ferramentas/montar_lista.py`; `meus` define os cartuchos já marcados. O cartucho 22 não está na planilha: foi deduzido pela sequência dos códigos (2781 a 2940). A versão antiga, com arquivos de música, está em `computador.html`.

## Online
Funciona direto no navegador. As músicas ficam guardadas só no aparelho de quem usa; nada é enviado para um servidor.

## No computador (Windows)
Abra `Abrir Videoke.bat` (precisa de Python 3). Com o [Whisper](https://github.com/openai/whisper) instalado, a letra é encaixada na música automaticamente.
O catálogo pesquisável é opcional: `ferramentas/atualizar_catalogo.py`.

A música de demonstração usa melodia tradicional em domínio público e letra original. Respeite os direitos autorais das músicas que você adicionar.
