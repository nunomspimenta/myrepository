# Fidelidade – scraper do site institucional

Este script percorre (crawl) o mini-site institucional da Fidelidade a partir de

```
https://www.fidelidade.pt/PT/a-fidelidade/Paginas/institucional.aspx
```

segue apenas links dentro de `/PT/a-fidelidade/`, extrai o **conteúdo relevante
de cada página** (títulos, parágrafos, listas, tabelas, links do corpo do
texto) e ignora automaticamente menus de navegação, cabeçalhos, rodapés,
formulários, banners de cookies e outros elementos de "boilerplate". No fim,
gera:

- `output/fidelidade-institucional.md` — ficheiro Markdown único com todas as
  páginas (com índice no topo)
- `output/pages/<slug>.md` — um ficheiro Markdown por página
- `output/crawl-log.json` — registo de auditoria (páginas visitadas e
  ignoradas, com o motivo)

## Nota importante sobre este ambiente

Este script foi desenvolvido e testado (extração de conteúdo, deteção de
links, âmbito do crawl) num ambiente Claude Code on the web cuja política de
rede bloqueia o acesso de saída a `fidelidade.pt` (o proxy da organização
devolve `403` ao domínio). Por isso **não foi possível correr o crawl
completo nem gerar o `.md` final a partir daqui** — só foi possível validar a
lógica com HTML de exemplo. Para o correr até ao fim, usa este script:

- localmente, no teu computador, ou
- numa sessão Claude Code on the web configurada com rede sem restrições.

## Instalação

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Utilização

```bash
python fidelidade_scraper.py
```

Opções úteis:

```bash
python fidelidade_scraper.py \
  --start-url https://www.fidelidade.pt/PT/a-fidelidade/Paginas/institucional.aspx \
  --path-prefix /PT/a-fidelidade/ \
  --max-pages 300 \
  --delay 1.0 \
  --output-dir output
```

- `--path-prefix ""` remove a restrição de caminho e segue qualquer link
  dentro do domínio `www.fidelidade.pt` (usa com cuidado — o site tem muito
  mais conteúdo além da secção institucional).
- `--max-pages` é um limite de segurança para não fazer um crawl indefinido.
- `--delay` controla o intervalo entre pedidos (por defeito 1s, para não
  sobrecarregar o servidor).
- O script respeita `robots.txt` por defeito (`--ignore-robots` desativa
  isto, não recomendado).

## Como funciona a extração de conteúdo

1. `requests` + `BeautifulSoup` fazem o crawl (descoberta de links) e impõem
   o âmbito (mesmo domínio + prefixo de caminho, exclui ficheiros como PDF,
   imagens, etc.).
2. `trafilatura` extrai o conteúdo principal de cada página HTML, excluindo
   automaticamente menus, footers, formulários, cookie banners e outros
   elementos de navegação/boilerplate, e converte o resultado para Markdown.
3. Os resultados são agregados num único ficheiro Markdown com índice, e
   também guardados individualmente por página.

## Limitações a ter em conta

- Se o site usar muito JavaScript para carregar conteúdo (client-side
  rendering), este scraper (baseado em pedidos HTTP simples) pode não ver
  esse conteúdo. Se isso acontecer, adaptar para usar Playwright/Selenium
  para renderizar a página antes de extrair.
- Sites institucionais por vezes têm proteção anti-bot (WAF). Se o pedido for
  bloqueado com 403/429 mesmo fora deste ambiente, pode ser necessário
  ajustar o `User-Agent`, adicionar mais delay, ou usar um browser
  automatizado.
