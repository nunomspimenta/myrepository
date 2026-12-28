# Hub do Departamento

Aplicação interna que junta as ferramentas de gestão do departamento. Na página inicial escolhe-se a aplicação:

- **Férias e escritório:** marcação de férias, registo das idas ao escritório e ocupação da equipa
- **Gestão de budget:** orçamento por rubrica, CIs, projetos e ordens de compra, com exportação para Excel

A conta, a lista de pessoas e o histórico são comuns. Cada pessoa tem um perfil próprio em cada aplicação.

O plano completo (requisitos, regras, modelo de dados e tecnologia) está em [docs/plano.md](docs/plano.md).

## Experimentar

Precisa do Node.js 22.13 ou superior. Não há dependências para instalar.

```bash
npm run demo
```

Abra http://localhost:3000 e entre com `ana@exemplo.pt` (gestão), `bruno@exemplo.pt` (equipa, gestor de projeto no budget) ou `eva@exemplo.pt` (equipa, sem acesso ao budget), palavra-passe `demonstracao`.
Os dados são fictícios e ficam em `data/demo.db`; apague esse ficheiro para recomeçar.

## Versão local, sem instalar nada

`hub-local.html` é a aplicação completa num único ficheiro: abre com duplo clique no Edge ou no Chrome e funciona sem rede.
Serve para uso individual ou para demonstrações: os dados ficam só nesse browser, não há palavras-passe e nada é partilhado com outras pessoas.
Limpar os dados do browser apaga-os, por isso use regularmente **Mudar de pessoa › Guardar cópia dos dados**.
A cópia é uma base de dados do hub; para passar para a versão com servidor, indique-a em `DB_PATH` e corra `npm run setup` com o email de quem gere.

Para gerar o ficheiro em `dist/hub-local.html`:

```bash
npm install
```

```bash
npm run build:local
```

## Usar com a equipa

1. Crie a primeira pessoa com perfil de gestão. O comando mostra uma ligação para definir a palavra-passe:

   ```bash
   npm run setup -- "Nome Apelido" email@empresa.pt 2018-05-14
   ```

2. Arranque a aplicação com `npm start`.
3. Em **Pessoas e acessos**, na página inicial, adicione a equipa, escolha o perfil de cada pessoa em cada aplicação e envie-lhe a sua ligação de acesso.
   Por predefinição, só quem é da gestão tem acesso ao budget.
4. Em **Gestão › Feriados**, acrescente o feriado municipal e outros dias em que não se trabalha.

5. Em **Gestão › Cobertura**, na tabela de saldos, indique os dias de férias que cada pessoa traz do ano anterior.
   Nos anos seguintes o valor é calculado automaticamente.
6. Em **Gestão de budget › Configuração**, crie as rubricas do ano, as atividades e os fornecedores.

Se perder o acesso à gestão, repita o passo 1 com o mesmo email para obter uma nova ligação.

### Configuração

| Variável | Predefinição | Para que serve |
| --- | --- | --- |
| `PORT` | `3000` | Porta do servidor |
| `HOST` | `127.0.0.1` | Interface de rede; use `0.0.0.0` dentro de um contentor |
| `DB_PATH` | `data/hub.db` | Ficheiro da base de dados |
| `NODE_ENV` | – | Com `production`, a sessão só funciona por HTTPS |
| `PUBLIC_URL` | `http://localhost:3000` | Endereço usado na ligação criada por `npm run setup` |

Em produção, coloque a aplicação atrás de um proxy com HTTPS que mantenha o cabeçalho `Host`, defina `NODE_ENV=production`
e faça cópias de segurança regulares do ficheiro da base de dados (com a aplicação parada, ou com `sqlite3 hub.db ".backup copia.db"`).

## Desenvolvimento

```bash
npm test
```

- `server/hub.js`: regras de férias, escritório e pessoas · `server/budget.js`: regras do budget
- `server/app.js`: rotas e permissões · `server/auth.js`: palavras-passe, convites e sessões
- `server/routes.js`: rotas comuns às duas versões · `local/`: versão local
- `public/`: interface, um ficheiro por página. Para juntar uma aplicação ao hub, acrescente-a à lista `APPS` em `public/app.js`.
