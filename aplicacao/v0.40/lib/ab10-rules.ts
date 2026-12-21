import type { Rule } from './model.ts';
import { documentFromText, ruleDocumentText, type RuleDocNode, type RuleDocument } from './rule-document.ts';
import circuits1 from './ab10-documentos/circuitos-1.json' with { type: 'json' };
import circuits2 from './ab10-documentos/circuitos-2.json' with { type: 'json' };
import circuits3 from './ab10-documentos/circuitos-3.json' with { type: 'json' };
import combat1 from './ab10-documentos/dados-e-combate-1.json' with { type: 'json' };
import combat2 from './ab10-documentos/dados-e-combate-2.json' with { type: 'json' };
import legacyDocuments from './ab10-documentos/legado-1.json' with { type: 'json' };
import mana1 from './ab10-documentos/mana-1.json' with { type: 'json' };
import mana2 from './ab10-documentos/mana-2.json' with { type: 'json' };
import character1 from './ab10-documentos/personagem-e-progressao-1.json' with { type: 'json' };
import character2 from './ab10-documentos/personagem-e-progressao-2.json' with { type: 'json' };

type SourceTopic = Pick<Rule, 'id' | 'title' | 'status'> & { parent: string | null; document: RuleDocument };
const sources = [
  ...character1, ...character2, ...combat1, ...combat2,
  ...circuits1, ...circuits2, ...circuits3, ...mana1, ...mana2, ...legacyDocuments,
] as SourceTopic[];
const sourceById = new Map(sources.map(topic => [topic.id, topic]));

const official = (id: string, title: string, content: string, children: Rule[] = []): Rule => ({
  id, title, content, status: 'canon', children,
});
const provisional = (id: string, title: string, content: string): Rule => ({
  id, title: title + ' · Provisório', content, status: 'draft', children: [],
});
const references: Record<string, [topicId: string, text: string][]> = {
  welcome: [['resources','Recursos oficiais'],['legacy','AB10 — Legado']],
  derived: [['resource-maxima','Reservas máximas provisórias'],['legacy-reserves','Reservas da edição legada']],
  techniques: [['resources','Uso de UE e DT']],
  'magic-difficulty': [['resources','Uso de UM e DT']],
  'resource-recovery': [['legacy-recovery','Tabelas de recuperação legadas']],
  legacy: [['legacy-reserves','Fórmulas de Estamina e Mana'],['legacy-dice','Rolagens legadas']],
};

function sourceTopic(source: SourceTopic): Rule {
  return {
    id: source.id, title: source.title, status: source.status,
    content: '', document: source.document, children: [],
  };
}

function assembleTopic(topic: Rule): Rule {
  const source = sourceById.get(topic.id);
  const children = [
    ...topic.children,
    ...sources.filter(item => item.parent === topic.id && item.id !== topic.id).map(sourceTopic),
  ].map(assembleTopic);
  const links = references[topic.id];
  if (!source && !links) return { ...topic, children };

  const content: RuleDocNode[] = [];
  if (!source || topic.id === 'welcome') content.push(...documentFromText(topic.content).content!);
  if (source) content.push(...source.document.content!);
  if (links) {
    content.push({ type: 'paragraph', content: links.flatMap(([topicId, text], index) => [
      { type: 'text', text: index === 0 ? 'Leia também: ' : ' · ' },
      { type: 'text', text, marks: [{ type: 'ruleLink', attrs: { kind: 'internal', topicId } }] },
    ]) });
  }
  const document: RuleDocument = { type: 'doc', content };
  return { ...topic, title: source?.title ?? topic.title, content: ruleDocumentText(document), document, children };
}

const chapters = [
  official('welcome', 'AB10 2.0 — Regras oficiais',
    'O AB10 2.0 é a edição padrão do Absolute 10. As reservas da ficha são Unidades de Esforço (UE) e Unidades Místicas (UM). Os tópicos marcados como provisórios descrevem decisões em aberto.\n\nPara jogar com Estamina, Mana e as regras antigas de recuperação, abra o capítulo Legado ou escolha essa edição ao criar a ficha. Fichas anteriores mantêm os dados com que foram salvas.'),
  official('character', 'Criação de personagem', '', [
    official('attributes', 'Atributos', ''),
    official('skills', 'Perícias', ''),
    official('derived', 'Valores derivados', ''),
  ]),
  official('dice', 'Sistema de dados', '', [
    provisional('outside-combat', 'DT fora de combate',
      'O aumento de DT fora de combate fica entre 0 e 3, conforme o teste. A classificação detalhada de quais testes recebem cada valor está em desenvolvimento.'),
  ]),
  official('combat', 'Combate e turnos', '', [
    official('techniques', 'Técnicas e dificuldade',
      'Classifique a dificuldade de uma técnica de 1 a 5. A classificação descreve a dificuldade da técnica. Declarar uma técnica não determina um custo fixo de UE. Se o esforço acumulado elevar a DT, aplique as regras de gasto de UE do capítulo de recursos.'),
  ]),
  official('magic', 'Magia e mana', '', [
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
    'Esta edição opcional usa Estamina e Mana como reservas. As fichas antigas continuam com seus campos, valores, rolagens e vínculos de cálculo. As regras específicas desta edição estão reunidas aqui. Consulte os demais capítulos para as regras compartilhadas.'),
];

export const ab10Rules: Rule[] = [
  ...chapters,
  ...sources.filter(topic => topic.parent === null && topic.id !== 'welcome').map(sourceTopic),
].map(assembleTopic);
