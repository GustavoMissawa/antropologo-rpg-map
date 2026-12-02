# Auditoria técnica do ANTROPOLOGO RPG

2 de dezembro de 2026. Base GitHub `a44bed12`, `main`. Base Sites v0.74, publicação 148, fonte `a1bd3e5`. As correções estão na branch `dev/manutencao-geral-v075`, com histórico por assunto. A publicação 148 segue ativa. O bloqueio de segurança está descrito abaixo.

## Concluído e validado

| Gravidade e área | Problema observado e correção | Evidência |
|---|---|---|
| Segurança das dependências | Next 16.4.1 → 16.4.5, ws 8.21.0 → 8.23.0 e Terser 5.47.1 → 5.51.3. Instalação com lockfile e política de confiança do projeto. | Auditoria de produção de 7 avisos para 0. Auditoria completa de 15 para 6. |
| Média · Agenda | Se outra aba excluísse uma sessão entre a leitura e a gravação, o editor recebia sucesso. A rota agora verifica a linha efetivamente atualizada. | Regressão em SQLite retorna 404. No navegador, uma série mensal pôde ser criada, editada e recuperada após recarga e login. |
| Média · PDFs | Dois envios podiam iniciar a mesma leitura. Esc podia fechar o diálogo nativo durante o envio. Uma leitura pendente podia criar uma URL após a desmontagem. | Testes com envio repetido e desmontagem. A aplicação libera as URLs dos PDFs locais. Envio inválido, filtro, prévia, download e remoção passaram no navegador. |
| Média · Leitura em tela pequena | O aviso de que os PDFs são temporários tinha contraste insuficiente. O texto usa agora a cor de leitura do tema. | A 390 px, claro de 4,03:1 para 10,57:1 e escuro de 6,27:1 para 10,43:1. |
| Baixa · Agenda e Home | A grade instanciava um formatador para cada dia. A galáxia reescrevia três propriedades CSS mesmo quando a máscara permanecia igual. | Mediana para os 42 rótulos de 4,77 para 0,10 ms, p90 de 5,37 para 0,14 ms, com as mesmas strings. Na Home, 105 escritas em 35 quadros em repouso antes e 0 em 29 quadros depois, em janelas de 2,2 s. |
| Baixa · Manutenção | Removidos imports, um SVG auxiliar sem chamadas e o estado de viagem sem leitores. O leitor de regras passa a chave React explicitamente aos títulos. | TypeScript também passou com checagem de variáveis e parâmetros sem uso. Nenhum arquivo histórico removido. |

A suíte da aplicação passou de 535 para **538 testes aprovados**, sem falhas ou ignorados. TypeScript e build de produção passaram. O atlas do repositório teve 11 testes aprovados e build válido. A manutenção não exige migração de dados.

No Chromium, conferimos Home, catálogo, AB10, Fichas, PDFs e Agenda nos dois temas, em desktop e a 390 px. As 24 combinações de página e apresentação couberam na largura. Verificamos as viagens completas de ida e retorno, Esc e Pular, D20 por teclado, movimento reduzido, persistência do modo Clássico, links e histórico. Exercitamos cadastro e login com conta descartável, sistema e capítulo com recarga, criação de ficha, exportação, reimportação e rolagem. WebGL2 por software passou para Canvas 2D e voltou ao WebGL2 após a restauração do contexto. A checagem de 13 regras de acessibilidade em dez telas terminou sem violações automáticas. O contraste de textos sobre fundos procedurais requer também inspeção humana.

O JavaScript da página passou de 115.369 para 115.622 bytes gzip. O editor de regras permaneceu em 134.538 bytes gzip. A 390 px, sem movimento e usando Canvas 2D, a mediana de três carregamentos locais até a interface pronta foi, em ms, Home 287 → 299, AB10 381 → 367, Fichas 309 → 288 e Agenda 312 → 319. Um teste alternado específico dos PDFs, com 12 carregamentos por versão, mediu mediana de 312,5 → 316 ms e p90 de 354 → 375 ms. Essas medições locais não demonstram ganho geral de carregamento ou de FPS.

## Identificado e pendente

- **Bloqueio de implantação.** O lockfile ainda contém `cross-spawn@7.0.6` via ESLint. O aviso crítico afeta execução de arquivos de lote no Windows. O pnpm recusou a correção compatível `7.1.0` em uma resolução isolada com a política real de 10.080 minutos. A versão alcança essa idade em **5/12/2026 às 15h49** de Brasília, arredondado para o minuto seguinte. Restam também quatro avisos moderados e um baixo em esbuild, minimatch e satori, classificados como desenvolvimento pelo pnpm. A troca de cadeia de ferramentas requer validação de compatibilidade própria. [Aviso do mantenedor](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)
- A consulta de versões encontrou 43 dependências diretas com versão posterior. O patch seguinte do Drizzle Kit continua declarando o mesmo carregador que traz a versão antiga de esbuild.
- O navegador isolado usou fontes de fallback em ambos os builds porque o serviço de fontes externo não respondeu. GPU física, celular físico, leitores de tela reais e memória de GPU ficaram sem medição. Os dados de teste ficaram no ambiente local. A versão candidata não foi enviada ao site oficial.
