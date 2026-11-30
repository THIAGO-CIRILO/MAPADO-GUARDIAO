# Mapa do Guardião — site de verdade (celular e computador)

## Teste grátis

A tela inicial oferece cinco perguntas do motor original (índices 0, 1, 3, 4 e 7).
O cadastro confirma a conta automaticamente no servidor e entra nas perguntas
com a senha escolhida. Não é necessário abrir um link no e-mail. O resultado é
calculado no navegador, com os
mesmos pesos do questionário completo e textos fixos para os oito Guardiões.
Empates são mostrados. O teste grátis não chama o gerador, a biblioteca nem a IA.

`supabase/teste-gratis.sql` acrescenta `perfis.teste_gratis`, protegida pelas
políticas já existentes de proprietário e administrador. O perfil salva somente
a versão e as cinco alternativas, com validação no banco. Aplique esse script
antes de publicar o novo fluxo. Respostas em andamento ficam neste navegador;
o resultado concluído também fica na conta. Uma falha ao salvar oferece uma
nova tentativa e mantém o resultado disponível no navegador.

O resultado explica a proteção, mostra escolhas da pessoa e propõe um primeiro
passo. A oferta seguinte apresenta o PDF completo de 12 páginas por R$ 37 e
abre o checkout Kiwify existente. O pagamento continua sendo conferido antes
do questionário completo. Em um questionário novo, as cinco alternativas do
teste grátis são aproveitadas e a pessoa responde às cinco restantes. Rascunhos
pagos em andamento e leituras salvas seguem o seu fluxo original.

`/?teste=gratis` abre a entrada gratuita. `/?compra=aprovada` continua sendo a
entrada para quem comprou e ainda precisa criar a conta.

### Cadastro direto

Aplique `supabase/cadastro-direto.sql` e publique a Edge Function
`supabase/functions/cadastro-direto/index.ts` antes do site. A função usa as
variáveis padrão do Supabase e confirma somente contas novas com
`email_confirm: true`. A chave administrativa fica no servidor. Em seguida,
o navegador faz o login normal com a senha informada, que mantém a sessão.
Contas existentes mantêm sua senha e seus dados; o endereço do administrador
é reservado e não pode ser criado por essa função.

A função aceita a chave pública do projeto, restringe a origem ao domínio do
site e limita cada conexão a 30 tentativas em 15 minutos. A tabela privada
guarda somente o identificador HMAC da conexão. Registros com mais de duas
horas são apagados na próxima tentativa de cadastro.
Somente `service_role` pode executar a função de limite ou acessar essa tabela.
O cadastro não chama IA. A configuração global de confirmação de e-mail do
projeto não precisa ser alterada.

**Como funciona:** a cliente entra, faz o cadastro, responde passo a passo e recebe o mapa. Tudo fica salvo; você vê tudo em `/admin`.
A chave do Claude fica **só no servidor** (Vercel). Nunca coloque ela em arquivo do site.

Peças: **Supabase** (login + banco de dados), **Vercel** (site + função que chama o Claude), **Anthropic Console** (chave da IA).

## 1) Supabase (grátis para começar)
1. Crie conta em supabase.com → *New project*.
2. Menu **SQL Editor** → cole todo o conteúdo de `supabase/schema.sql` → *Run*.
3. **Authentication → Providers → Email**: ligado. Para o cadastro direto, aplique `supabase/cadastro-direto.sql` e publique a função `cadastro-direto` conforme a seção acima.
4. **Authentication → URL Configuration**: em *Site URL* coloque o endereço final do site (ex.: https://mapa.seudominio.com.br).
5. **Project Settings → API**: copie *Project URL*, a chave *anon public* e a chave *service_role* (esta é secreta).
6. Abra `public/config.js` e preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY`.

## 2) Chave do Claude (pagamento da IA)
O Claude **da API é cobrado à parte** da assinatura do Claude.ai.
1. Entre em https://platform.claude.com/settings/billing com a conta e a organização da API usada no site.
2. **Billing**: adicione cartão e crédito (ex.: US$ 20). Defina um **limite mensal de gasto**.
3. **API Keys → Create Key**. Copie (`sk-ant-...`). Ela só aparece uma vez.
4. Cada mapa novo é gerado em seis partes. O custo depende do modelo e do tamanho da leitura. Acompanhe em *Usage*.
5. O painel `/admin` tem o botão **Ver saldo e recarregar créditos**, que abre o faturamento oficial em outra aba. O saldo e a compra de créditos são administrados no Claude Console.

## 3) Vercel
1. Suba esta pasta para um repositório no GitHub (ou use `npx vercel` nesta pasta).
2. vercel.com → *Add New Project* → importe o repositório.
3. **Settings → Environment Variables**:
   - `SUPABASE_URL` = Project URL
   - `SUPABASE_ANON_KEY` = chave anon
   - `SUPABASE_SERVICE_ROLE_KEY` = chave service_role
   - `ANTHROPIC_API_KEY` = sua chave `sk-ant-...`
   - opcionais: `ANTHROPIC_MODEL` (padrão `claude-sonnet-5-5`), `ADMIN_EMAIL` (padrão contato.energystudio@gmail.com), `MAX_MAPAS` (mapas por pessoa a cada 24h; padrão 3)
4. *Deploy*. Depois, em **Domains**, ligue o seu domínio.
5. Sempre que mudar variável, faça *Redeploy*.

## 4) Primeiro acesso (você, administrador)
1. Abra o site e entre na sua conta usando **contato.energystudio@gmail.com**.
2. Entre em `seusite.com.br/admin` com esse e-mail: lista de todas as cadastradas, filtro, exportar CSV e botão **Abrir mapa** de cada leitura.
3. Só esse e-mail enxerga o admin (regra aplicada no banco, não só na tela). Você não tem limite de mapas.

## Instalar como app no celular
Abrir o site no navegador → menu → *Adicionar à tela inicial*.

## Atenções
- **Tempo:** a função tem limite de 60 s (o plano gratuito da Vercel pode limitar a menos). Por isso o mapa é gerado em seis etapas, em lotes de duas chamadas paralelas. Se der tempo esgotado, use plano Pro ou reduza `max_tokens` em `api/_prompt.js`/`gerar.js`.
- **LGPD:** a cliente marca a concordância antes de gerar. Inclua política de privacidade no site e avise que dados de nascimento ficam guardados.
- **Texto do mapa:** o prompt trata ferida/guardião como hipótese, sem diagnóstico, sem causa de origem. Mantenha isso na comunicação comercial.
- **Validação:** os testes usam Supabase e Claude simulados. Cobrem o cadastro com confirmação automática no servidor, o login subsequente, contas existentes e a proteção da função administrativa.
- **Cobrar das clientes (Hotmart, Stripe, Pix):** ainda não incluído. Dá para ligar depois (pagamento libera o acesso).



## Edição de consulta rápida (versão 2)

Novos questionários começam pela questão atual e quatro campos: cena, reação,
receio e resultado desejado. As dez perguntas fixas mantêm o motor original e
têm uma apresentação própria. Rascunhos antigos com alternativas já respondidas
preservam a assinatura e não recebem campos novos no teste enviado à IA; novos
rascunhos e novas atualizações usam `contextoVersion=1`. Três perguntas complementares sobre ritmo, apoio
e tamanho do próximo passo acrescentam contexto, sem criar uma pontuação clínica.
As dez alternativas continuam no campo `respostas`. Os cinco campos abertos
ficam em `teste.contexto_atual` no histórico privado e em
`resultado.entrada_consulta` no mapa salvo. O rascunho local usa
`respostas._consulta`. As escolhas complementares ficam em
`teste.contextos_complementares` e `resultado.contextos_complementares`; o
rascunho local usa `contextosComplementares`. O fluxo de novos mapas mantém a estrutura das tabelas existentes.

A IA recebe o contexto, todas as alternativas escolhidas, o mapa natal com suas
12 áreas e a numerologia. O servidor calcula o arcano pelo método AP-22: soma dos
algarismos da data, repetida enquanto o resultado exceder 22 (Justiça 8, Força 11,
Louco 22). A fórmula fica identificada no PDF. A busca privada cruza questão,
desejo, cena, reação, receio, alternativas fixas e os resultados de Guardião e
potencial com a base do método. As demais obras apoiam as áreas e os ciclos.
As referências são dados de estudo: exemplos de terceiros não viram biografia
da pessoa e a leitura digital não executa os procedimentos de mesa da apostila.
O texto completo da apostila pertence à biblioteca privada, fora deste repositório.
Em produção, indisponibilidade da base do método preserva as respostas e permite
tentar novamente antes de gastar uma chamada de geração.

`supabase/biblioteca-contexto.sql` mantém a pesquisa administrativa antiga e
acrescenta a busca por categoria usada pelo gerador. `supabase/sinteses-salvas.sql`
permite revisar a síntese de mapas completos por jobs administrativos privados.
Cada job exige um token aleatório de 256 bits, tem validade curta e preserva o
resultado anterior. O executor `/api/atualizar-sintese` não cria jobs e publica
apenas `objetivo` e `sintese_respostas`, após validação; o resto do mapa fica igual.

## Estações da Alma

Novos questionários incluem `versao_estacoes: 1`. Rascunhos já respondidos
continuam com a assinatura original. A hora, o fuso e a informação de horário
de verão já coletados seguem para o servidor, junto das coordenadas.

`api/_transitos.js` usa Astronomy Engine 2.1.19 (MIT) para posições geocêntricas
tropicais. Os alvos natais são calculados no servidor; Ascendente e Meio do Céu
exigem hora, fuso e coordenadas válidas. Sem hora/fuso confiáveis, o cálculo usa
12h UTC e exclui Lua e ângulos dos trânsitos. As casas são por signo inteiro a
partir do Ascendente ou, quando indisponível, solares.

Júpiter, Saturno, Urano, Netuno e Plutão são amostrados diariamente às 12h UTC
até o último dia do 12º mês. Os aspectos usados são 0°, 60°, 90°, 120° e 180°;
o orbe é 3° para Júpiter/Saturno e 2° para os demais. As janelas são limitadas ao
período estudado e a aproximação máxima tem precisão diária. Cada mês recebe
até quatro referências de maior peso pessoal. Isso não é previsão de eventos.

A IA interpreta Inverno, Primavera, Verão ou Outono com os dados calculados,
setênio, numerologia e respostas da pessoa. A classificação é uma síntese
simbólica do método, não uma estação astronômica. Não se força uma sequência de
quatro estações. IDs de referência são validados por mês antes da gravação; a
busca privada também usa os planetas envolvidos para selecionar os livros.

`consulta-estacoes.js` centraliza nomes e cores para navegador e os dois motores
de PDF. A Estação da Alma fica na página 3, junto das referências da leitura.
As páginas 4 e 5 mostram seis meses cada, com o nome e a cor da estação, um foco
e uma ação por mês. Antes de salvar a síntese nova, o servidor verifica a geração
do PDF.

`supabase/estacoes-salvas.sql` e `/api/atualizar-estacoes` permitem uma atualização
administrativa de mapas com respostas completas, em duas etapas (F e D). O
resultado anterior fica preservado até a publicação atômica. Cada token é
aleatório, limitado a um mapa, com validade curta e até três tentativas por etapa.
Clientes não podem criar trabalhos nem ler a fila privada. A fase D agora fica preparada
em privado; a administração confere o PDF completo antes de publicar F + D no mesmo mapa,
com comparação do snapshot anterior. Em instalações que já têm a fila, aplique
`supabase/revisar-estacoes-salvas.sql`. O esquema de saída identifica cada ANO-MÊS. Referências são índices locais,
resolvidos somente dentro daquele período; meses e áreas repetidos ou ausentes são
bloqueados. As áreas usam uma lista compacta para respeitar o limite do provedor.
Os limites de palavras orientam a redação; a validação de espaço usa caracteres
e a medição de todas as caixas do PDF. Uma recusa indica o mês ou área e o campo
que deve ser ajustado, preservando as respostas e a versão anterior.

Os testes comparam 40 posições e quatro Ascendentes com dados independentes
JPL DE421/Skyfield, conferem ausência de Lua/ângulos sem hora, mudança de setênio,
referências inválidas, retomada de etapas e PDFs de 12 páginas.

A fase B também gera `lugar_potencia` (título concreto, leitura e gesto), a partir
dos recursos do teste e da questão atual. Ele aparece na capa, junto da frase
“O seu lugar de potência é onde a sua energia rende mais e custa menos.” Leituras
já salvas sem esse campo destacam o potencial e o primeiro gesto existentes, sem
regerar a IA.

A saída nova contém `areas_vida` (12 áreas), `tabela_consulta` (6 situações) e o
plano de aplicação. Ela é validada antes de salvar cada fase. Os meses são
calculados no servidor; a IA recebe os valores e escreve a interpretação.

A tela de preparação toca `/audio/preparacao-5min.mp3` antes da abertura do mapa.
O áudio é a gravação de cinco minutos enviada pelo Thiago em 02/11/2026,
convertida para MP3 de 128 kbps estéreo, preservando os dois canais do original para entrega na web. A duração é de cerca de
300 segundos. Não há reprodução automática nem bloqueio para quem prefere ler
sem ouvir. A pessoa pode repetir em `/meditacao`. O roteiro anterior foi retirado
da tela de áudio para não ser confundido com a gravação enviada.

O PDF completo tem 12 páginas no servidor e no navegador. A primeira
responde à questão, mostra o Guardião e destaca o lugar de potência. A segunda
traz o plano de 72 horas e a primeira tabela. A Estação da Alma e os 12 meses
ocupam as páginas 3 a 5. As páginas 6 a 12 trazem as cinco respostas interpretadas,
o Guardião em ação, as 12 áreas, as outras três situações e as práticas. A primeira
página tem atalhos para consultar as demais. O painel também permite abrir
os detalhes. Quem já tem uma leitura de consulta rápida salva pode baixar o
arquivo completo com os dados existentes. As cores das estações aparecem
quando a leitura salva contém a classificação do período. O áudio continua
disponível antes da leitura e tem um atalho no PDF.

### Atualizar uma leitura anterior

Execute `supabase/atualizar-consulta.sql` no projeto existente antes de publicar
esta correção. O script cria uma tabela em schema privado e um RPC autenticado;
não modifica as leituras existentes durante a instalação.

Leituras antigas mostram **Atualizar meu mapa**. O link
`/?atualizar=1` abre o mesmo fluxo depois do login. A pessoa responde aos cinco
campos abertos e às três perguntas do momento atual, e confirma o consentimento. Nascimento e alternativas salvas são
reutilizados. Não há outra compra.

A atualização tem suas próprias reservas, assinatura imutável e cache de seis
fases. Uma tentativa interrompida retoma o contexto já enviado, inclusive em outro
navegador. O mesmo limite diário de chamadas continua aplicado. Ao finalizar,
o banco exige as seis partes, 12 áreas, seis situações, 12 meses e sete dias;
só então atualiza o mesmo mapa. O resultado anterior e o perfil ficam preservados
em `guardiao_private.atualizacoes_consulta.anterior`. O RPC permite atualizar
somente a leitura do próprio usuário com acesso liberado. O PDF anterior continua
disponível até a conclusão da atualização.


Validação local: `npm ci` e `npm test`. Os testes usam dados fictícios e respostas
simuladas da IA; não fazem compras nem gastam créditos reais do Claude.

A página `/venda` usa `venda.html` como fonte, com a paleta da marca
(marrom #3A2C26, laranja #B04F1E e bege #F0E8DB). O fluxo de perguntas usa
a mesma paleta, inclusive nas cores de seleção e no tema escuro. Preço, checkout, garantia e acesso
continuam os mesmos. Exemplos de leitura são identificados como fictícios.

Na primeira página, `objetivo.leitura` responde à pergunta da cliente. No painel,
as cinco interpretações em `sintese_respostas` podem ser abertas junto dos relatos
originais. A etapa D é gerada por último, recebendo
as áreas, a tabela, o plano e os meses já preparados. O número de chamadas continua
sendo seis e as reservas concluídas continuam reutilizadas depois de uma falha.
Mapas já salvos sem `sintese_respostas` mantêm o conteúdo e a apresentação anterior.
As páginas das áreas não repetem a instrução genérica de procurar uma aplicação.
Questão e desejo têm prioridade sobre receios, apoios e referências simbólicas.
A revisão bloqueia respostas alheias ao pedido, cópias literais do relato na síntese
e textos ou ações quase idênticos em quatro ou mais áreas. Isso não substitui a
revisão do conteúdo de cada leitura.
