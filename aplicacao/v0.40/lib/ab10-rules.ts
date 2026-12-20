import type { Rule } from './model.ts';
import { documentFromText, type RuleDocNode } from './rule-document.ts';

const official = (id: string, title: string, content: string, children: Rule[] = []): Rule => ({
  id, title, content, status: 'canon', children,
});
const provisional = (id: string, title: string, content: string): Rule => ({
  id, title: title + ' · Provisório', content, status: 'draft', children: [],
});
const legacy = (id: string, title: string, content: string): Rule => ({
  id, title: title + ' · Legado', content, status: 'canon', children: [],
});
const references: Record<string, [topicId: string, text: string][]> = {
  welcome: [['resources','Recursos oficiais'],['legacy','AB10 — Legado']],
  derived: [['resource-maxima','Reservas máximas provisórias'],['legacy-reserves','Reservas da edição legada']],
  techniques: [['resources','Uso de UE e DT']],
  'magic-difficulty': [['resources','Uso de UM e DT']],
  'resource-recovery': [['legacy-recovery','Tabelas de recuperação legadas']],
  legacy: [['legacy-reserves','Fórmulas de Estamina e Mana'],['legacy-dice','Rolagens legadas']],
};

function linkTopics(topic: Rule): Rule {
  const children=topic.children.map(linkTopics),links=references[topic.id];
  if(!links)return {...topic,children};
  const linkNodes:RuleDocNode[]=links.flatMap(([topicId,text],index)=>[
    {type:'text',text:index===0?'Leia também: ':' · '},
    {type:'text',text,marks:[{type:'ruleLink',attrs:{kind:'internal',topicId}}]},
  ]);
  const document=documentFromText(topic.content);
  document.content!.push({type:'paragraph',content:linkNodes});
  return {...topic,children,document};
}

export const ab10Rules: Rule[] = [
  official('welcome', 'AB10 2.0 — Regras oficiais',
    'O AB10 2.0 é a edição padrão do Absolute 10. As reservas da ficha são Unidades de Esforço (UE) e Unidades Místicas (UM). Os tópicos marcados como provisórios descrevem decisões em aberto.\n\nPara jogar com Estamina, Mana e as regras antigas de recuperação, abra o capítulo Legado ou escolha essa edição ao criar a ficha. Fichas anteriores mantêm os dados com que foram salvas.'),
  official('character', 'Criação de personagem',
    'Registre a identidade, os atributos, as perícias e os valores derivados do personagem. A ficha oficial começa com campos de UE e UM atuais e máximas. Use a edição Legado para criar uma ficha com Estamina e Mana.', [
    official('attributes', 'Atributos', 'Os nove atributos do Absolute 10 são Força, Destreza, Constituição, Vitalidade, Poder, Sorte, Inteligência, Sabedoria e Carisma. Use o atributo exigido pelo teste.'),
    official('skills', 'Perícias', 'As perícias representam o treinamento e acrescentam dados ao teste quando se aplicam. Cada ponto na perícia relevante concede um d10 adicional.'),
    official('derived', 'Valores derivados', 'Os Pontos de Vida correspondem à base do tamanho mais Vitalidade × Nível. CA = Nível. CE = Nível + metade da Destreza. A CA reduz dano e a CE representa a capacidade de evitar o golpe.\n\nAs reservas máximas de UE e UM ficam em preenchimento manual até a definição das fórmulas. Estamina e Mana como reservas pertencem ao Legado.'),
  ]),
  official('dice', 'Sistema de dados',
    'Os testes de acerto usam um pool de d10. Comece com 1d10, acrescente os d10 da perícia e os dados extras definidos pela ação. Ao resolver o pool, some os resultados válidos e o atributo exigido. Compare o total ao número-alvo do teste.\n\nO 10 natural conta como crítico e gera outro d10. O 1 natural é falha crítica e remove um dado. Os dados especiais de vantagem ou desvantagem ajustam o resultado e não geram críticos. A atualização de recursos mantém o motor de rolagens já usado pela ficha.', [
    provisional('outside-combat', 'DT fora de combate',
      'O aumento de DT fora de combate fica entre 0 e 3, conforme o teste. A classificação detalhada de quais testes recebem cada valor está em desenvolvimento.'),
  ]),
  official('combat', 'Combate e turnos',
    'A iniciativa parte de 1d10 + Destreza ou Sabedoria. O turno mantém uma ação de movimento fracionável, uma ação simples e um orçamento variável de ações principais. O orçamento segue a regra de dividir Prontidão + Nível + bônus por quatro e arredondar para cima.\n\nO acúmulo de Precisão, os testes de acerto, a defesa e o dano continuam seguindo a resolução da ação. Garantir a execução, quando a regra permitir, leva a ação à resolução. Ainda é preciso determinar teste, acerto e resultado quando aplicáveis.', [
    official('techniques', 'Técnicas e dificuldade',
      'Classifique a dificuldade de uma técnica de 1 a 5. A classificação descreve a dificuldade da técnica. Declarar uma técnica não determina um custo fixo de UE. Se o esforço acumulado elevar a DT, aplique as regras de gasto de UE do capítulo de recursos.'),
    official('precision', 'Precisão e aprimoramento do ataque',
      'Declare os níveis de aprimoramento antes do teste. Cada nível reduz o Acerto em 5 e o total de aprimoramentos não pode superar o Nível do personagem. No ataque corpo a corpo, cada aprimoramento acrescenta os dados base do golpe ao dano, caso o ataque acerte.\n\nEm ataques à distância com alvo ou trajetória definidos, cada nível acrescenta Precisão. O Mestre julga o efeito dessa Precisão no contexto da cena; ela não aumenta o dano base. Ataques de área ficam fora dessa regra em condições normais.'),
    official('turn-duration', 'Duração narrativa da rodada',
      'Conte os personagens ativos no grid. Com 2 a 3, a rodada dura 6 segundos. Com 4 a 5, dura 8. Com 6, dura 10. Com 7 a 8, dura 12. Com 9, dura 14. A partir de 10, dura 15 segundos.'),
  ]),
  official('magic', 'Magia e mana',
    'Mana é a energia que percorre o circuito mágico. Unidades Místicas são a reserva mecânica registrada na ficha. As propriedades e os tipos de mana, incluindo Prismática, Sagrada, Negra, Selvagem e Negativa, continuam seguindo as regras próprias da magia.\n\nA composição mantém o circuito hexagonal. O núcleo define a origem e a natureza do fluxo. As peças de mapa conectam o trajeto, as runas modificam o fluxo e a borda do mapa representa sua manifestação. A leitura segue do núcleo às runas e à borda.', [
    official('magic-difficulty', 'Dificuldade da magia',
      'Dificuldade da magia = dificuldade do núcleo + soma das dificuldades das runas da composição. Some todas as runas utilizadas. Uma composição sem runas usa somente a dificuldade do núcleo, se essa composição for permitida pelas regras de circuito.\n\nO total indica dificuldade. Se a ação permitir gastar UM, aplique a regra de esforço e DT. A composição não determina um custo fixo de UM.'),
  ]),
  official('resources', 'Recursos oficiais · UE e UM',
    'Use Unidades de Esforço (UE) para sustentar ações físicas e técnicas. Use Unidades Místicas (UM) como reserva de gasto das ações mágicas.\n\nQuando o esforço acumulado elevar a DT, o jogador pode usar a reserva correspondente para reduzir ou normalizar a dificuldade. Onde as regras permitirem, o jogador também pode gastar unidades para garantir a execução. Acerto e resultado ainda dependem da resolução da ação. A relação numérica entre unidades e DT está em desenvolvimento.', [
    provisional('resource-maxima', 'Reservas máximas',
      'Metade da média é uma hipótese de balanceamento. Ainda faltam a base da média, os atributos envolvidos, o arredondamento, os modificadores e a fórmula definitiva. Registre as reservas atuais e máximas manualmente na ficha oficial.'),
    provisional('resource-recovery', 'Descansos, poções e Exaustão',
      'Descansos e poções recuperam UE e UM. Quantidades, tempos, limites, condições e interação com Exaustão aguardam recalibração. As tabelas anteriores e o limite de 50% por Exaustão continuam no Legado.'),
  ]),
  official('legacy', 'AB10 — Legado',
    'Esta edição opcional usa Estamina e Mana como reservas. As fichas antigas continuam com seus campos, valores, rolagens e vínculos de cálculo. As regras específicas desta edição estão reunidas aqui. Consulte os demais capítulos para as regras compartilhadas.', [
    legacy('legacy-reserves', 'Estamina e Mana',
      'Estamina máxima = Constituição + (Destreza × Nível).\n\nMana máxima = Constituição + (Poder × Nível).\n\nNa ficha legada, preencha Constituição, Destreza, Poder e Nível para ver os máximos. As reservas atuais são independentes e permanecem como o jogador registrar.'),
    legacy('legacy-recovery', 'Recuperação e Exaustão',
      'Vida: descanso curto de 1 h recupera Nível; longo de 6 h recupera Constituição + Nível; total de 2 dias recupera Constituição × (Nível + 1).\n\nEstamina: curto de 30 min recupera Constituição + Nível; longo de 2 h recupera Constituição × (Nível + 1); total de 5 h recupera completamente.\n\nMana: curto de 1 h recupera Constituição + Nível; longo de 8 h recupera Constituição × (Nível + 1); total de 1 dia recupera completamente.\n\nQualquer Exaustão limita a recuperação de PV, Estamina e Mana a 50% do máximo. Cada descanso completo de Vida, com 2 dias de sono e repouso, remove 1 ponto de Exaustão.'),
    legacy('legacy-dice', 'Rolagens e falhas críticas',
      'Monte o pool com 1d10, mais d10 de perícia e condições. Resolva os 10 naturais primeiro: cada 10 conta no total e gera outro d10, que também pode gerar críticos ou falhas. Um 1 remove o maior dado bem-sucedido, com prioridade dos dados extras de crítico; em lançamentos subsequentes, as falhas da nova rodada afetam os dados extras daquela rodada. Some os d10 válidos e o atributo. Dados especiais ajustam o total para vantagem ou desvantagem, sem críticos.\n\nFalha absoluta: todos os d10 válidos anulados, total igual ou menor que zero, ou quatro falhas críticas na mesma pool. Em sobrecarga, retire os menores resultados se houver mais de dez dados válidos e acrescente metade do valor de cada dado retirado, arredondada para baixo.'),
    legacy('legacy-luck', 'Ações de Sorte',
      'Manipular um dado de acerto custa 5 pontos de Sorte: transforme 1 em 2 para evitar o Desastre ou 9 em 10 para ativar o Triunfo e a rolagem em cadeia. Forçar um teste custa de 0 a 10, conforme a justificativa julgada pelo Mestre. Viabilizar uma ação improvável custa ao menos 3, sem limite máximo definido. Relançar dano custa 1 ponto de Sorte por dado relançado.'),
    legacy('legacy-reactions', 'Reações e Exaustão Expert',
      'Esquiva Total = CE + metade da Destreza. A esquiva com movimento permite até 1 metro por reação, gastando 1 de Estamina por unidade de movimento. Bloqueio = CA + Vitalidade, com o bônus de equipamento aplicável. O item de bloqueio recebe metade do ataque antes do bloqueio.\n\nNo modo Expert, Estamina ou Mana em até 2 × Nível aciona Exaustão. Na rodada seguinte, perca uma ação principal, com mínimo de uma, e reduza o movimento pela metade. Após cinco minutos de combate intenso sem recuperação, aplicam-se as penalidades acumulativas do modo Expert.'),
    legacy('legacy-intensification', 'Intensificação por Mana',
      'Cada nível de Intensificação repete o custo original de Mana da magia e aumenta sua faixa de falha crítica em 1. O limite de níveis de Intensificação é o Nível do personagem. No exemplo histórico, uma magia de 3d6 e 8 Mana, com duas Intensificações, passa a 9d6 e 24 Mana e falha criticamente em 1, 2 ou 3. Esta ação depende do custo original de Mana e pertence ao Legado.'),
  ]),
].map(linkTopics);
