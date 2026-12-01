# Chegada ao cometa

A revisão parte da v0.68, publicação 142 no ChatGPT Sites, e do commit
`f330766` no GitHub. As bases foram comparadas antes da alteração. A direção
visual segue `ANTROPOLOGO_Chegada_Cometa_Original_Preview.html` e as curvas
propostas em `ANTROPOLOGO_Cometa_Integracao_Real_v068.zip`.

## Integração

- O zoom e a paralaxe continuam usando `galacticCamera` e os mesmos
  renderizadores. O foco segue a projeção do destino da viagem, desde o disco
  de acreção até a posição da cabeça do cometa no layout da biblioteca.
- O marcador já usado na viagem recebe um brilho branco-azulado e um rastro
  cuja direção acompanha a tangente projetada da trajetória. O efeito entra
  após 40% da viagem e se dissipa entre 79% e 91%.
- Entre 66% e 87%, o próprio `CometEnvironment` aparece progressivamente no
  foco. A escala cresce de 12% a 100%. Brilho, rastro e cometa usam o quadro
  efetivamente desenhado pela câmera, inclusive se a cadência cair. A
  transformação é removida ao terminar a viagem no enquadramento original.
- A mudança vale para Home → PDFs. O tempo nominal continua em 4,1 s, o
  retorno mantém a curva e o tempo originais e a viagem ao AB10 segue
  independente. Biblioteca, núcleo, coma e poeira mantêm seus renderizadores.

## Validação da prévia

- Chromium em desktop e em viewport de 390 px, temas claro e escuro. A
  referência HTML foi conferida na fase de revelação. A aplicação conservou o
  enquadramento real do site e mostrou o deslocamento da luz junto à paralaxe.
- No teste instrumentado em 390 px, claro, a luz percorreu 41 px nas amostras
  visíveis. Os centros do marcador e do núcleo ficaram a menos de 0,01 px em
  todos os quadros amostrados. O mesmo elemento canvas continuou montado e os
  controles da Biblioteca foram liberados no quadro final, em escala 1.
- Foram conferidos o retorno à Home, Esc, Pular viagem e a viagem completa ao
  AB10, sem o rastro exclusivo dos PDFs. A proteção existente de movimento
  reduzido continua sendo aplicada.
- O Chromium remoto selecionou os caminhos Canvas. Visualização acelerada
  por GPU física fica pendente. Não foi usado o tempo da sessão remota para
  afirmar uma duração medida no equipamento do usuário.
- Suíte completa de 528 testes, TypeScript e build de produção. A
  publicação 142 é a base ativa. Esta branch é destinada à avaliação visual.
