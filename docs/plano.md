# Plano: Hub do Departamento

## Problema

O departamento marca férias num documento partilhado, em paralelo com o sistema oficial, e não tem um registo sistemático das idas
ao escritório. O hub junta estas tarefas numa aplicação e mostra a ocupação da equipa em cada dia. A marcação oficial de férias
continua a ser feita no sistema da empresa.

## Requisitos

### Como pessoa do departamento, preciso de:

- Entrar com a minha conta; quem não é do departamento não tem acesso
- Marcar, alterar e desmarcar as minhas férias sempre que quiser, e só as minhas
- Ver o saldo de cada tipo de dia e saber se tenho direito aos dias de antiguidade
- Indicar no meu perfil os dias a que tenho direito
- Usar os Motivos Particulares em dias completos ou em horas
- Ser avisado quando a minha marcação deixa a equipa com pouca cobertura
- Ver no calendário da equipa quem está de férias, quantas pessoas são e que percentagem representam
- Identificar visualmente os dias com menos de 60% e com menos de 50% das pessoas a trabalhar
- Ver os feriados portugueses assinalados, sem poder marcar férias nesses dias
- Definir os meus dias habituais de escritório (mínimo de 3 por semana)
- Registar cada semana, antes ou depois, com justificação quando altero os dias habituais
- Ter os dias de férias bloqueados no registo do escritório
- Ver quantas pessoas estão no escritório em cada dia e a percentagem da equipa

### Como gestão, preciso também de:

- Ver as semanas problemáticas do ano e a distribuição das férias por mês
- Consultar os saldos de cada pessoa
- Acompanhar a ocupação do escritório, os registos em falta e as justificações
- Gerir as pessoas, as datas de admissão e de saída e os acessos
- Gerir os feriados (nacionais automáticos, municipais e outros manuais)
- Ajustar as regras sem alterar o código
- Consultar o histórico: quem alterou o quê, e quando

### Na gestão de budget, preciso de:

- Ver o orçamento global do ano, o que está consumido ou cativo e o que está disponível
- Acompanhar cada rubrica, com aviso visual a partir de 80% e de 100% de utilização
- Registar as CIs e a sua repartição por rubrica, e ver quanto resta de cada uma
- Criar projetos e associá-los a uma atividade, a uma pessoa responsável e a uma CI
- Registar, corrigir e eliminar ordens de compra, e pesquisá-las por texto e período
- Exportar para Excel o orçamento, as ordens de compra, cada CI e cada projeto
- Configurar rubricas (ou copiá-las do ano anterior), atividades e fornecedores

## Regras do budget

| Tema | Regra |
| --- | --- |
| Consumido ou cativo | CIs alocadas à rubrica + ordens de compra sem CI. As ordens com CI já estão cobertas pela CI e não contam outra vez |
| Extra budget | Rubrica sem valor à partida; aparece à parte e não entra nos totais |
| Ultrapassar valores | A aplicação avisa, mas não impede |
| Designação da CI | Formato ANO-NNN-DEPT, por exemplo 2026-001-BC; o ano da CI é o da designação |
| Gestor de projeto | Vê o resumo, as CIs e todas as ordens de compra, mas só os seus projetos; altera as ordens que registou ou dos seus projetos |
| Team leader | Vê e altera todos os projetos, CIs e ordens de compra, e vê o orçamento completo |
| Manager | O mesmo, e altera rubricas, atividades e fornecedores |
| Sem acesso | Não vê a aplicação de budget. É a predefinição para quem não é da gestão |
| Eliminar | Uma CI ou um projeto com ordens de compra associadas não pode ser eliminado |

## Regras e interpretações de férias e escritório

| Tema | Regra |
| --- | --- |
| Saldos anuais | 25 dias de férias, 1 dia de tolerância e 14h de Motivos Particulares (1 dia = 7h) |
| Antiguidade | 2 dias, utilizáveis a partir do dia em que a pessoa completa 5 anos de casa. A gestão pode dar ou retirar o direito a cada pessoa |
| Transição de saldo | Os dias de férias base por gozar podem ser usados até 30 de abril do ano seguinte e são os primeiros a ser gastos. Depois expiram. O mês limite é ajustável nas regras |
| Transição de outros dias | A tolerância, os Motivos Particulares e a antiguidade não transitam |
| Transição no primeiro ano | Sem o ano anterior registado, a aplicação não calcula: mostra "Por confirmar" e a gestão indica os dias de cada pessoa |
| Ano de admissão | 2 dias úteis de férias por cada mês completo de trabalho até ao final do ano, no máximo 20. Os outros tipos não são reduzidos |
| Direito indicado no perfil | Cada pessoa pode corrigir, por ano, os dias a que tem direito. O valor indicado substitui o automático, fica no histórico e é assinalado à gestão |
| Cobertura | Abaixo de 60% ou de 50% há um aviso, mas a marcação não é impedida |
| Percentagens | Calculadas sobre as pessoas ativas no departamento nesse dia |
| Horas | Uma ausência de parte do dia não conta como pessoa de férias nem bloqueia o escritório |
| Privacidade | A equipa vê que a pessoa está ausente; o tipo de ausência só é visível para a própria e para a gestão |
| Justificação | Uma por semana, sempre que os dias registados diferem dos habituais disponíveis (sem férias nem feriados) |
| Semana por registar | O calendário mostra os dias habituais como previstos |
| Férias alteradas depois do registo | Se surgir uma diferença por justificar, a semana fica com o estado "Precisa de revisão" |
| Novo feriado | Retira as férias marcadas nesse dia e devolve-as ao saldo |
| Mudança dos dias habituais | Vale da semana escolhida em diante e não altera semanas anteriores |

## Processos

1. **Planear e acompanhar férias:** a pessoa marca no seu calendário → o saldo e a cobertura são validados → o calendário da equipa é atualizado → a gestão acompanha as semanas problemáticas.
2. **Planear e registar o escritório:** a pessoa define os dias habituais → confirma ou altera cada semana → justifica as diferenças → a gestão acompanha a ocupação.
3. **Manter regras e dados de referência:** a gestão mantém pessoas, feriados e regras, que alimentam os dois processos anteriores.

## Modelo de dados

| Tabela | Conteúdo |
| --- | --- |
| `people` | Nome, email, perfil (equipa ou gestão), admissão, saída, exceção de antiguidade |
| `leave_days` | Uma linha por pessoa e dia: tipo e horas (vazio = dia completo) |
| `schedules` | Dias habituais de cada pessoa, com a data de início |
| `office_weeks` | Registo semanal: dias no escritório e justificação |
| `holidays`, `holiday_years` | Feriados e anos já preenchidos com os feriados nacionais |
| `entitlements` | Direito anual indicado pela própria pessoa, por tipo de dia |
| `carryovers` | Dias transitados indicados pela gestão, por pessoa e ano |
| `settings` | Regras ajustáveis |
| `audit` | Histórico de alterações |
| `invites`, `sessions` | Ligações de acesso e sessões (guarda-se apenas o hash) |

Do budget (tabelas `budget_…`, valores em cêntimos): rubricas, atividades, fornecedores, CIs e a sua repartição, projetos e ordens de
compra. As pessoas são as mesmas do hub; `people.budget_role` guarda o perfil no budget.

## Tecnologia

- **Servidor:** Node.js, sem dependências externas
- **Dados:** SQLite, num único ficheiro. Adequado a um departamento, com um só servidor
- **Interface:** HTML, CSS e JavaScript, para computador e telemóvel
- **Acesso:** convite individual criado pela gestão e palavra-passe. As permissões são verificadas no servidor

## Versão local

Um único ficheiro HTML, com o mesmo código e as mesmas regras, para uso num só computador. Os dados ficam no browser, não há
palavras-passe e não é partilhada entre pessoas. Para a equipa usar em conjunto é necessária a versão com servidor.

## Fora desta versão

- Entrada com a conta da empresa (por exemplo, Microsoft Entra ID)
- Ligação ao sistema oficial de férias
- Notificações por email ou Teams
