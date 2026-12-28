# Hub do Departamento

Aplicação interna que junta, num só sítio, a marcação de férias e o registo das idas ao escritório.
O plano completo (requisitos, regras, modelo de dados e tecnologia) está em [docs/plano.md](docs/plano.md).

## Experimentar

Precisa apenas do Node.js 22.13 ou superior. Não há dependências para instalar.

```bash
npm run demo
```

Abra http://localhost:3000 e entre com `ana@exemplo.pt` (gestão) ou `bruno@exemplo.pt` (equipa), palavra-passe `demonstracao`.
Os dados são fictícios e ficam em `data/demo.db`; apague esse ficheiro para recomeçar.

## Usar com a equipa

1. Crie a primeira pessoa com perfil de gestão. O comando mostra uma ligação para definir a palavra-passe:

   ```bash
   npm run setup -- "Nome Apelido" email@empresa.pt 2018-05-14
   ```

2. Arranque a aplicação com `npm start`.
3. Em **Gestão › Pessoas**, adicione a equipa e envie a cada pessoa a sua ligação de acesso.
4. Em **Gestão › Feriados**, acrescente o feriado municipal e outros dias em que não se trabalha.

5. Em **Gestão › Cobertura**, na tabela de saldos, indique os dias de férias que cada pessoa traz do ano anterior.
   Nos anos seguintes o valor é calculado automaticamente.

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

- `server/hub.js`: todas as regras de negócio
- `server/app.js`: rotas e permissões · `server/auth.js`: palavras-passe, convites e sessões
- `public/`: interface, um ficheiro por página. Para juntar uma aplicação ao hub, acrescente-a à lista `APPS` em `public/app.js`.
