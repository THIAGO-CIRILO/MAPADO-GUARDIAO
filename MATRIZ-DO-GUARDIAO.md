# Matriz do Guardião — sistema automático

Implementado em 2026-12-17 seguindo o prompt corrigido v2 abaixo (estrutura do PDF igual à do Mapa: 15 páginas na R$ 47, 20 na Completa R$ 89).

## Como funciona
- Compra: Kiwify Matriz R$ 47 https://pay.kiwify.com.br/A1j4VR7 e Completa R$ 89 https://pay.kiwify.com.br/3haMo9z (Completa também é order bump do Mapa).
- Webhook: `supabase/functions/kiwify-webhook` aceita os checkouts vT6ZxZd (Mapa), A1j4VR7 e 3haMo9z e grava em `kiwify_compras`. No painel da Kiwify, o webhook precisa estar marcado para os três produtos.
- Banco: aplicar `supabase/matriz.sql` no SQL Editor do Supabase (tabela `matriz_leituras`, `tem_acesso_matriz`, `salvar_matriz`).
- Cliente: página `/matriz` — conta com o e-mail da compra, perguntas uma por tela, geração automática e baixar PDF.
- Servidor: `api/matriz.js` confere acesso, `api/_matriz.js` calcula (numerologia, matriz arcana, astrologia e trânsitos reaproveitando `_ciclos.js` e `_transitos.js`) e monta as páginas, `api/_matriz_pdf.js` gera o PDF no visual do Mapa.
- Casas astrológicas: signos inteiros a partir do Ascendente (convenção atual do Mapa), sem hora não há Ascendente nem casas.

## E-mail pós-compra (Brevo, remetente Gmail de suporte)

Compra aprovada na Kiwify dispara, pelo mesmo webhook `kiwify-webhook`, um e-mail transacional via Brevo com o link certo de cada produto. Thiago escolheu usar contato.energystudio@gmail.com verificado na Brevo como remetente único, sem domínio próprio nesta etapa:

| Produto | Checkout | Link do e-mail |
|---|---|---|
| Mapa do Guardião R$ 37 | `vT6ZxZd` | https://mapado-guardiao.vercel.app/?compra=aprovada |
| Matriz do Guardião R$ 47 | `A1j4VR7` | https://mapado-guardiao.vercel.app/matriz |
| Matriz do Guardião Completa R$ 89 | `3haMo9z` | https://mapado-guardiao.vercel.app/matriz (página reconhece a Completa) |
| Guardião da Alma R$ 647 | `7bCMsMJ` | https://thiagocirilo.cmeterapias.net/tratamento |

Como está montado no código:

- Templates em `supabase/functions/kiwify-webhook/email-pos-compra.js` (assunto, botão grande, instrução de usar o mesmo e-mail da compra onde aplicável, suporte contato.energystudio@gmail.com).
- Envio em `supabase/functions/kiwify-webhook/index.ts`: `POST https://api.brevo.com/v3/smtp/email`, header `api-key`, remetente `Thiago Cervi` com o e-mail de `EMAIL_FROM`, `replyTo` de `EMAIL_REPLY_TO`, assunto/HTML/texto dos templates. O ID retornado pela Brevo (`messageId`) fica registrado como `provider_message_id`.
- Controle em `supabase/email-pos-compra.sql`: tabela `public.pos_compra_emails`, unicidade por `order_id + checkout_code`, estados `sending`/`sent`/`failed`. A função reivindica a linha antes de enviar, então webhook repetido não duplica e-mail; falha fica registrada e pode ser tentada de novo num próximo webhook.
- A liberação da compra acontece primeiro e nunca depende do e-mail: se a Brevo falhar ou não estiver configurada, a compra libera igual e o webhook responde ok com o resultado do e-mail.
- Segredos só por variável de ambiente da função, nenhum valor no código: `BREVO_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`. `EMAIL_FROM` e `EMAIL_REPLY_TO` devem ser contato.energystudio@gmail.com nesta configuração.

Estado em 2026-12-20: SQL anti-duplicidade aplicado no Supabase, webhook da Kiwify abrangendo todos os produtos do produtor e função publicada ainda na versão anterior do provedor. A adaptação para Brevo fica no GitHub até a conta/remetente serem criados e verificados.

Passo manual restante, nesta ordem:

1. **Brevo**: criar a conta, cadastrar e verificar contato.energystudio@gmail.com como remetente único (confirmação enviada para esse Gmail) e gerar a API key transacional.
2. **Supabase**: cadastrar os segredos da Edge Function `kiwify-webhook`: `BREVO_API_KEY`, `EMAIL_FROM` e `EMAIL_REPLY_TO` (além dos que já existem: `KIWIFY_WEBHOOK_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`). Não deixar segredo do provedor anterior em uso pelo código.
3. **Supabase**: republicar a função `kiwify-webhook` na versão Brevo (com `index.ts` + `email-pos-compra.js`).
4. **Teste real**: uma compra de teste de cada produto, conferindo o e-mail recebido, o link certo e que reenviar o mesmo webhook não manda o e-mail de novo. Conferir também a linha em `pos_compra_emails` com status `sent` e `provider_message_id` preenchido.

---

PROMPT COMPLETO — IMPLEMENTAR A MATRIZ DO GUARDIÃO NA PÁGINA EXISTENTE

Você vai implementar, na página que já existe do Mapa do Guardião, um produto novo e separado chamado MATRIZ DO GUARDIÃO, com duas versões. Não altere o produto atual Mapa do Guardião (R$ 37), nem o teste grátis, nem o PDF atual dele. A Matriz é um produto além do Mapa, vendido na DM e como próximo passo depois do Mapa. Reaproveite o visual, as cores, o formulário, a área da cliente e o gerador de PDF que já existem.

==================================================
1. OS TRÊS PRODUTOS (NÃO CONFUNDIR)
==================================================

A) MAPA DO GUARDIÃO — R$ 37 (já existe, não mexer)
Responde: quem é o Guardião dela e como ele segura a vida antiga.
PDF atual de 15 páginas, nesta estrutura: capa com a pergunta dela e a resposta direta; como ler o mapa (vários Guardiões); Balança da Culpa e termômetro dos quatro elementos; tabela Reconhecer/Honrar/Atualizar com plano de 72 horas; Estação da Alma, setênio, ciclo pessoal, arcano pessoal e elementos; próximos meses (foco, o que fazer, um cuidado); as respostas dela lidas; como o Guardião entra em ação; as 12 áreas (casas); situações se o rumo mudar; prática de 5 minutos; sete dias para experimentar; convite para a sessão ao vivo de R$ 495.
A Matriz segue ESTA MESMA estrutura visual e de escrita, trocando o conteúdo pelos capítulos dela.

B) MATRIZ DO GUARDIÃO — R$ 47 (novo)
Descubra o que o nome e a data de nascimento revelam sobre ela.
Itens da entrega:
- Talentos naturais e dons ocultos
- Missão e propósito de vida
- Principais bloqueios e desafios
- Como ela se comporta no amor
- Potencial para atrair dinheiro e prosperidade
- Padrões que se repetem na vida dela
- Quem é o Guardião dela e como ele segura a vida antiga
PDF de 15 páginas, na MESMA estrutura, na MESMA ordem de páginas do PDF atual do Mapa (seção 5). Não criar outra estrutura.

C) MATRIZ DO GUARDIÃO COMPLETA — R$ 89 (novo)
Análise profunda cruzando nome, data de nascimento, numerologia, astrologia e trânsitos.
Itens da entrega:
- Missão espiritual e propósito nesta vida
- Canal de dinheiro e prosperidade
- Destino amoroso e padrões nos relacionamentos
- Dívidas e lições kármicas
- Bloqueios energéticos e padrões familiares
- Talentos, dons e potenciais adormecidos
- Desafios que podem estar impedindo a evolução dela
- Ciclos de vida e períodos de transformação
- Trânsitos atuais e dos próximos 12 meses: momento de agir e momento de esperar
- Qual Guardião atua no dinheiro, no amor e no trabalho
- Como atualizar o Guardião para viver a nova realidade
PDF de 20 páginas: o MESMO esqueleto de 15 páginas do PDF atual, na mesma ordem, com 5 páginas acrescentadas depois da página 3 (seção 5). Não criar outra estrutura.

==================================================
2. CAMINHO COMPLETO DA CLIENTE
==================================================

1. Ela escolhe a Opção 1 (R$ 47) ou a Opção 2 (R$ 89) e paga.
2. Depois do pagamento aprovado, ela cai no formulário da Matriz. Uma pergunta por tela, tudo clicável, instrução curta, botão grande Continuar. Quase nada para digitar além do nome e da cidade.
3. Perguntas do formulário, nesta ordem:
   a. Nome completo de nascimento (como está no documento)
   b. Nome que você usa hoje (se for igual, botão "É o mesmo")
   c. Data de nascimento
   d. Hora de nascimento, com botão grande "Não sei a hora"
   e. Cidade onde nasceu (busca com autocomplete, guardando latitude, longitude e fuso horário)
   f. Área que você quer olhar agora: Dinheiro / Amor / Trabalho / Corpo e saúde / Propósito (clicável)
   g. A sua pergunta de agora, com as palavras dela (campo aberto curto, igual ao Mapa atual)
   h. Três cenas concretas clicáveis da área escolhida (ex.: "Ganho e o dinheiro some", "Atraio o mesmo tipo de pessoa", "Começo e paro no meio") — ela marca as que acontecem com ela
   i. O que você quer que mude (campo aberto curto)
   j. O seu maior receio hoje (campo aberto curto)
   Se ela já fez o teste do Guardião ou já comprou o Mapa, reaproveite as respostas e o Guardião dela; não pergunte de novo.
4. Ao enviar, o sistema calcula tudo (seção 3), faz as correlações (seção 4), gera os textos capítulo por capítulo (seção 5), monta o PDF no mesmo padrão visual do Mapa atual (seção 6), roda a conferência automática (seção 7) e entrega na área da cliente, com aviso por e-mail e WhatsApp com o link do PDF.
5. Na última página do PDF e na área da cliente: quem comprou a Opção 1 recebe a oferta de completar para a Completa pagando a diferença; as duas versões terminam com o convite para a sessão ao vivo Guardião da Alma, R$ 495, igual à última página do PDF atual.

==================================================
3. CÁLCULOS — CONTA FECHADA, NUNCA INVENTAR DADO
==================================================

Regra de ouro: número, signo, casa, aspecto e trânsito são CALCULADOS por código, nunca gerados pela IA. A IA só interpreta os dados calculados. Se um dado não puder ser calculado, ele não entra no PDF.

3.1 NUMEROLOGIA (sistema pitagórico)
Tabela de letras: AJS=1, BKT=2, CLU=3, DMV=4, ENW=5, FOX=6, GPY=7, HQZ=8, IR=9. Acentos são ignorados (Á=A, Ç=C). Calcular:
- Caminho de Vida: soma de todos os dígitos da data completa, reduzindo até 1–9, preservando 11 e 22 como números mestres (não reduzir 11 nem 22).
- Número do Destino/Expressão: soma de todas as letras do nome completo de nascimento.
- Número da Alma: soma só das vogais do nome completo.
- Número da Personalidade: soma só das consoantes do nome completo.
- Talento do dia: dia de nascimento reduzido (preservar 11 e 22).
- Ano pessoal: dia + mês de nascimento + ano atual, reduzido. Mês pessoal: ano pessoal + mês atual, reduzido.
- Ciclos de vida (pináculos e desafios): pelas somas padrão de dia/mês/ano, com as idades de cada ciclo.
- Número de maturidade: Caminho de Vida + Destino, reduzido.
- Arcano pessoal: número natal (soma da data) reduzido a 1–22, ligado ao arcano maior correspondente.

3.2 MATRIZ ARCANA DE NASCIMENTO (posições da data)
Reduzir cada soma ao intervalo 1–22 (se passar de 22, subtrair 22; se der 0, usar 22). Posições:
- Talento: dia de nascimento
- Missão: dia + mês
- Propósito: dia + mês + ano (soma dos dígitos do ano)
- Canal de dinheiro: mês + ano
- Amor e relacionamentos: dia + ano
- Desafio que se repete: diferença entre dia e mês (valor absoluto; se der 0, usar a soma dia+mês)
- Padrão familiar herdado: soma dos dígitos do ano
- Dom adormecido: Talento + Missão
- Centro da matriz: soma de Talento + Missão + Propósito
Cada posição recebe o arcano maior de 1 a 22 correspondente e entra no capítulo da área dela.

3.3 ASTROLOGIA NATAL
Usar biblioteca de efemérides real (Swiss Ephemeris ou equivalente), zodíaco tropical, casas Placidus, com latitude, longitude e fuso da cidade de nascimento. Calcular: Sol, Lua, Mercúrio, Vênus, Marte, Júpiter, Saturno, Urano, Netuno, Plutão (signo, grau e casa), Ascendente e Meio do Céu, aspectos principais entre planetas (conjunção, sextil, quadratura, trígono, oposição; orbe máxima 6 graus, 8 para Sol e Lua) e contagem de elementos (fogo, terra, ar, água) nas 10 posições, igual ao PDF atual.
SE ELA NÃO SOUBER A HORA: calcular os planetas para o meio-dia local, NÃO mostrar Ascendente, Meio do Céu nem casas, e escrever no PDF, com clareza: "Sem a hora de nascimento, o seu mapa não mostra Ascendente nem as casas. Tudo o resto foi calculado com a sua data e a sua cidade." Se a Lua trocar de signo naquele dia, marcar "Lua de fronteira" e interpretar os dois signos brevemente, sem afirmar um só.

3.4 TRÂNSITOS (o momento dela)
Calcular para a data da compra e os 12 meses seguintes:
- Trânsitos de Júpiter, Saturno, Urano, Netuno e Plutão sobre Sol, Lua, Vênus, Marte, Júpiter, Saturno, Ascendente e Meio do Céu natais (conjunção, quadratura, oposição, trígono), com o mês de maior força de cada um.
- Retorno solar do ano (tema do ano dela) e ano pessoal/mês pessoal da numerologia.
- Estação da Alma e setênio: reutilizar exatamente as funções que a página já usa no PDF atual; não criar outra lógica.
- Janelas do ano: 3 períodos de agir (trânsitos harmônicos de Júpiter/Vênus + mês pessoal favorável) e 3 períodos de esperar/revisar (Saturno em tensão ou Mercúrio retrógrado sobre pontos natais), sempre com mês e ano.
- Calendário dos próximos 12 meses, um bloco por mês, no mesmo formato do PDF atual: estação, título do mês, FOCO, O QUE FAZER, UM CUIDADO. Cada mês nasce do cruzamento: trânsito mais forte do mês + mês pessoal + área que ela escolheu.

==================================================
4. COMO FAZER A CORRELAÇÃO (O CORAÇÃO DO SISTEMA)
==================================================

Nenhum capítulo é lista solta de características. Cada capítulo cruza QUATRO camadas, sempre nesta ordem:
1. O DADO: o número, o arcano, o signo ou o trânsito calculado (ex.: "Seu Caminho de Vida é 8", "Vênus em Peixes na casa 2").
2. A CENA: onde isso aparece na vida real dela, usando a pergunta, as cenas marcadas e as palavras que ela escreveu no formulário. Sem cena concreta, o capítulo está errado.
3. O GUARDIÃO: qual dos 8 Guardiões protege esse padrão, a frase que ele repete na cabeça dela, o que ele tenta proteger e o custo disso hoje.
4. A ATUALIZAÇÃO: uma ação pequena e datada (hoje, em 72 horas ou no mês indicado), no formato Reconhecer / Honrar / Atualizar que o PDF atual já usa.

Os 8 Guardiões são somente estes: O Perfeito, O Vigia, O Carregador, O Agradador, O Adiador, O que Precisa Provar, O Invisível e O Distante. Nunca inventar outro nome. Atenção: é O Invisível, nunca "O Escondido".

Como escolher o Guardião de cada área (dinheiro, amor, trabalho, corpo):
- Partir do Guardião principal do teste dela, se existir.
- Somar sinais: cenas marcadas no formulário + respostas abertas + posição da matriz daquela área + planeta da área (dinheiro: Vênus, Júpiter e casa 2; amor: Vênus, Lua e casa 7; trabalho: Marte, Saturno, Sol e casa 10; corpo: Lua, Ascendente e casa 1) + número da área na numerologia.
- O Guardião com mais sinais na área é o Guardião da área. Se empatar com o principal, o principal fica e o outro entra como "outro Guardião pode aparecer", igual ao PDF atual.
- Nunca afirmar diagnóstico. A linguagem é: "pode aparecer", "vale observar", "na situação que você trouxe".

Correlações obrigatórias entre os sistemas (é isso que faz a leitura ser uma só, e não três leituras coladas):
- Missão: Caminho de Vida + posição Missão da matriz + Sol e Meio do Céu. Os três apontam para a mesma frase de missão; se divergirem, mostrar a tensão como parte da leitura.
- Dinheiro: canal de dinheiro da matriz + Vênus/Júpiter/casa 2 + número do Destino. Fechar com um número prático (meta, preço ou valor a guardar), como o PDF atual faz.
- Amor: posição Amor da matriz + Vênus/Lua/casa 7 + número da Alma.
- Família e karma: padrão familiar da matriz + Lua/Saturno natais + desafio que se repete. Dívida kármica é lida de forma simbólica (padrão herdado e lição), nunca como sentença nem culpa.
- Momento: trânsito mais forte agora + ano pessoal + Estação da Alma dizem a mesma coisa em três linguagens; o capítulo de momento junta os três numa orientação só.
- Nome: Alma (o que ela quer por dentro) x Personalidade (o que ela mostra) x Destino (o que ela veio expressar). Se o nome de uso for diferente do nome de nascimento, calcular os dois e mostrar a diferença em um parágrafo.

==================================================
5. ESTRUTURA DO PDF DE CADA VERSÃO
==================================================

Mesmo padrão do PDF atual: capa com nome dela, "SUA LEITURA", a pergunta dela, a resposta direta em um parágrafo, "POR ONDE COMEÇAR" com uma ação para hoje, índice "VÁ DIRETO AO PONTO", botão de ouvir a meditação de preparação de 5 minutos, rodapé "MATRIZ DO GUARDIÃO · THIAGO CERVI" com número da página, cores bege, laranja queimado e marrom, letra grande, páginas cheias sem espaços em branco grandes, imagens grandes no estilo do Mapa.

OPÇÃO 1 — MATRIZ DO GUARDIÃO (15 páginas, página por página igual ao PDF atual):
1. SUA PERGUNTA DE AGORA: capa com a pergunta dela, A RESPOSTA PARA SUA QUESTÃO, POR ONDE COMEÇAR com ação para hoje, SEU GUARDIÃO e SEU LUGAR DE POTÊNCIA lado a lado, VÁ DIRETO AO PONTO e ouvir a meditação de preparação de 5 min
2. COMO LER A SUA MATRIZ: você pode ter vários Guardiões; o que o Guardião pode proteger; outro Guardião pode aparecer; dois Guardiões na mesma decisão; como honrar e seguir em frente (Reconhecer / Honrar / Atualizar)
3. DOIS EXERCÍCIOS PARA UMA SITUAÇÃO: Balança da Culpa e termômetro dos quatro elementos, com exemplo da cena dela
4. RECONHECER · HONRAR · ATUALIZAR: tabela Na hora em que acontecer, com as situações dela
5. SEU MOMENTO DE VIDA: Sua Estação da Alma, setênio, ciclo pessoal, arcano pessoal e elementos
6. MESES 1 A 6: seus próximos meses, cada um com foco, o que fazer e um cuidado
7. MESES 7 A 12: seus próximos meses, no mesmo formato
8. AS SUAS PALAVRAS E A LEITURA: pergunta, cena, reação, receio e o que ela quer, lidos um a um
9. O QUE A SUA MATRIZ ACRESCENTA: talentos naturais e dons ocultos, missão e propósito, bloqueios e desafios, como se comporta no amor, potencial para dinheiro e prosperidade, padrões que se repetem e quem é o Guardião dela — tudo dentro desta página, cruzando nome, data, numerologia, astrologia e trânsitos
10. AS 12 ÁREAS DO SEU MAPA: sua rotina e seus recursos (casas 1 a 6, cada uma com EXPERIMENTE; sem hora, planetas por área, sem casas)
11. AS 12 ÁREAS DO SEU MAPA: seus acordos e suas escolhas (casas 7 a 12, no mesmo formato)
12. RECONHECER · HONRAR · ATUALIZAR: se a situação mudar de rumo, com SEU PLANO PARA AS PRÓXIMAS 72 HORAS
13. UMA PRÁTICA DEPOIS DA LEITURA: cinco minutos para preparar sua resposta, minuto a minuto
14. PARA LEVAR A LEITURA À PRÁTICA: sete dias para experimentar
15. MAPA DO GUARDIÃO DA ALMA: um convite, não uma oferta — convite para completar para a Matriz Completa e para a sessão ao vivo de R$ 495

OPÇÃO 2 — MATRIZ DO GUARDIÃO COMPLETA (20 páginas, mesmo esqueleto, com 5 páginas a mais):
1. SUA PERGUNTA DE AGORA: igual à página 1 da Opção 1, com Matriz do Guardião Completa e R$ 89
2. COMO LER A SUA MATRIZ: igual à página 2 da Opção 1
3. DOIS EXERCÍCIOS PARA UMA SITUAÇÃO: Balança da Culpa e quatro elementos, igual à página 3 da Opção 1
4. SUA MATRIZ DE NASCIMENTO: o desenho da matriz com as posições e os arcanos, explicado em linguagem simples
5. NUMEROLOGIA COMPLETA: seu nome e a sua data (Alma, Personalidade, Destino; Caminho de Vida, talento do dia, maturidade, arcano pessoal; nome de uso x nome de nascimento)
6. GUARDIÃO POR ÁREA: quem atua no dinheiro, no amor e no trabalho, com canal de dinheiro, destino amoroso e como atualizar cada um
7. KARMA E FAMÍLIA: dívidas e lições kármicas e padrões familiares, leitura simbólica, sem culpa
8. ASTROLOGIA E TRÂNSITOS: seu mapa natal em linguagem simples (Sol, Lua, Ascendente se houver hora, elementos) e os trânsitos atuais, com o momento de agir e o momento de esperar
9. RECONHECER · HONRAR · ATUALIZAR: tabela Na hora em que acontecer
10. SEU MOMENTO DE VIDA: Sua Estação da Alma e os ciclos de vida e períodos de transformação
11. MESES 1 A 6: seus próximos meses, com os trânsitos de cada mês
12. MESES 7 A 12: seus próximos meses, no mesmo formato
13. AS SUAS PALAVRAS E A LEITURA: as respostas dela lidas um a um
14. O QUE A SUA MATRIZ ACRESCENTA: talentos, missão espiritual, dinheiro, amor, desafios e potenciais adormecidos
15. AS 12 ÁREAS DO SEU MAPA: sua rotina e seus recursos (casas 1 a 6)
16. AS 12 ÁREAS DO SEU MAPA: seus acordos e suas escolhas (casas 7 a 12)
17. RECONHECER · HONRAR · ATUALIZAR: se a situação mudar de rumo, com plano de 72 horas
18. UMA PRÁTICA DEPOIS DA LEITURA: cinco minutos para preparar sua resposta
19. PARA LEVAR A LEITURA À PRÁTICA: sete dias para experimentar
20. MAPA DO GUARDIÃO DA ALMA: um convite, não uma oferta — sessão ao vivo de R$ 495

REGRA DE ESTRUTURA (não negociável): a ordem acima é a ordem do PDF atual do Mapa do Guardião que o Thiago aprovou. Não reordenar, não resumir páginas, não trocar por capítulos soltos por tema. A Opção 1 tem exatamente 15 páginas e a Completa exatamente 20, com as 5 páginas extras nas posições 4 a 8. O índice VÁ DIRETO AO PONTO da capa aponta para as páginas reais de cada versão.

==================================================
6. REGRAS DE ESCRITA (VOZ DO THIAGO)
==================================================

- Português brasileiro, falando direto com ela, pelo nome, em linguagem simples de pessoa leiga. Termo técnico só depois da explicação simples.
- Verdade direta com carinho e com saída: nunca só dor, nunca só positividade. Cada capítulo termina com o que fazer.
- PROIBIDO usar a palavra "trava" e derivados (travando, travado, destrava). Dizer: o Guardião protege, segura, escolhe por ela, mantém a realidade antiga.
- Nada de texto genérico que serviria para qualquer pessoa. Cada capítulo cita pelo menos um dado calculado dela e uma cena ou palavra dela.
- Não repetir a mesma frase em capítulos diferentes. Não encher página com texto repetido.
- Sem promessa de resultado, sem garantia de dinheiro, amor ou cura. Sem diagnóstico médico ou psicológico. Saúde entra só como rotina, corpo e energia, com orientação de procurar profissional quando for o caso.
- A oferta e o convite final falam com autoridade direta, sem pedir desculpa e sem súplica. Dizer o que é, sem definir pelo que não é.
- Evitar a expressão "me conta".

==================================================
7. CONFERÊNCIA AUTOMÁTICA ANTES DE ENTREGAR
==================================================

Antes de liberar o PDF, o sistema confere e só entrega se passar em tudo:
- Todos os números, signos, casas e trânsitos citados batem com os dados calculados (nenhum dado inventado).
- Sem hora de nascimento: nenhum Ascendente, Meio do Céu ou casa citado.
- Nenhuma ocorrência da palavra proibida e derivados.
- Nome dela correto em todas as páginas; pergunta e cenas dela usadas de verdade.
- Guardiões citados pertencem à lista dos 8, com O Invisível grafado certo.
- Número exato de páginas da versão comprada (15 na Opção 1, 20 na Completa), títulos e ordem iguais à seção 5, sem página quase vazia, rodapé e numeração certos, e índice da capa apontando para as páginas reais.
- Calendário de 12 meses com os meses e anos certos a partir da data da compra.
Se algo falhar, regenerar só o capítulo com problema, sem cobrar nada dela e sem entregar PDF quebrado.

==================================================
8. ENTREGA E REGISTRO
==================================================

- PDF salvo na área da cliente, na mesma biblioteca onde já fica o PDF do Mapa, com nome de arquivo Matriz_do_Guardiao_Nome_Dela.pdf (ou Matriz_do_Guardiao_Completa_Nome_Dela.pdf).
- Aviso de entrega por e-mail e WhatsApp com o link, em texto curto e direto.
- Guardar no cadastro dela: versão comprada, dados de nascimento, dados calculados, Guardiões por área e data da geração, para o recall e para ela não precisar preencher de novo se comprar a outra versão ou a sessão.
- Quem comprou a Opção 1 e depois completar para a Completa paga só a diferença e recebe o PDF completo novo, reaproveitando as respostas.

==================================================
9. COMO VOCÊ DEVE EXECUTAR E ME MOSTRAR
==================================================

1. Implemente o cálculo como módulo separado e testável (numerologia, matriz arcana, astrologia, trânsitos), sem depender da IA para nenhum número ou posição.
2. Teste os cálculos com 3 datas de nascimento conhecidas e me mostre os resultados conferidos (números, signos, Ascendente e um trânsito) antes de gerar qualquer PDF.
3. Gere um PDF de exemplo de cada versão com dados fictícios, no visual do Mapa atual, e me mostre página por página para eu aprovar.
4. Só depois ligue formulário, pagamento e entrega automática.
5. Me responda em português simples, mostrando o que está pronto, o que falta e o próximo passo. Não anuncie pronto sem ter testado cada botão e cada fluxo de ponta a ponta.
