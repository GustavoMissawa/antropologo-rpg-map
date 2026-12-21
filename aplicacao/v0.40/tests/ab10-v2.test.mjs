import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ab10SpellDifficulty } from '../lib/ab10.ts';
import { characterFromRulebook, findRule, makeAB10Rulebook, makeBlock, makeSheet, parseSheet, syncSheetSystem, validRules } from '../lib/model.ts';
import { createFieldResolver } from '../lib/sheet-engine.ts';
import { readContentFile, serializeExportContent } from '../lib/content-file.ts';
import { embedSuperPng } from '../lib/super-png.ts';

const book = makeAB10Rulebook();
const fields = sheet => sheet.blocks.flatMap(block => block.fields);
const field = (sheet, label) => fields(sheet).find(current => current.label === label);

test('AB10 mantém o conjunto único e os capítulos originais, com a 2.0 como entrada', () => {
  assert.equal(book.id, 'ab10');
  assert.equal(book.chapters[0].id, 'welcome');
  assert.match(book.chapters[0].title, /AB10 2\.0/);
  for (const id of ['attributes','skills','derived','magic','dice','combat']) assert(findRule(book.chapters,id).content);
  assert(validRules(book.chapters));
  assert.equal(findRule(book.chapters,'resource-maxima').status, 'draft');
  assert.equal(findRule(book.chapters,'resource-recovery').status, 'draft');
  assert.equal(findRule(book.chapters,'legacy-reserves'),findRule(findRule(book.chapters,'legacy').children,'legacy-reserves'));
});

test('A edição oficial começa com UE e UM manuais, inclusive depois de exportar e importar', async () => {
  const official = characterFromRulebook(book, 'Lia');
  assert.equal(official.ab10Edition, '2.0');
  assert.deepEqual(fields(official).map(({label,type,value})=>[label,type,value]),[
    ['UE atuais','number',''], ['UE máximas','number',''],
    ['UM atuais','number',''], ['UM máximas','number',''],
  ]);
  field(official,'UE máximas').value=12;
  field(official,'UM máximas').value=0;
  const imported=await readContentFile(new File([serializeExportContent(official)],'lia.ab10'));
  assert.equal(imported.content.ab10Edition,'2.0');
  assert.equal(field(imported.content,'UE máximas').value,12);
  assert.equal(field(imported.content,'UM máximas').value,0);
  assert.equal(field(imported.content,'UE atuais').value,'');
  assert.equal(field(book.sheetTemplate,'UE máximas').value,'');
});

test('O legado calcula as duas reservas, conserva os valores atuais e remapeia as origens no Super PNG', async () => {
  const sheet=characterFromRulebook(book,'Ivo','','legacy');
  const set=(label,value)=>{field(sheet,label).value=value;};
  const stamina=field(sheet,'Estamina'), mana=field(sheet,'Mana');
  assert.equal(createFieldResolver(sheet)(stamina.id,'maximum').value,null);
  set('Constituição',4);set('Destreza',6);set('Poder',8);set('Nível',3);
  set('Estamina',7);set('Mana',11);
  assert.equal(createFieldResolver(sheet)(stamina.id,'maximum').value,22);
  assert.equal(createFieldResolver(sheet)(mana.id,'maximum').value,28);
  assert.equal(createFieldResolver({...sheet,ab10Edition:'2.0'})(mana.id,'maximum').value,null);

  const cover=readFileSync(new URL('./fixtures/theme/super-png-v034.png',import.meta.url));
  const png=embedSuperPng(cover,'character',sheet.name,JSON.parse(serializeExportContent(sheet)));
  const {content:copy}=await readContentFile(new File([png],'ivo.png'));
  assert.equal(copy.ab10Edition,'legacy');
  assert.notEqual(field(copy,'Mana').id,mana.id);
  assert.equal(createFieldResolver(copy)(field(copy,'Estamina').id,'maximum').value,22);
  assert.equal(createFieldResolver(copy)(field(copy,'Mana').id,'maximum').value,28);
  assert.deepEqual([field(copy,'Estamina').value,field(copy,'Mana').value],[7,11]);
});

test('Uma ficha antiga mantém seu próprio máximo configurado e suas rolagens', () => {
  const sheet=makeSheet('Antiga','');
  sheet.system={id:'ab10',name:'AB10 — Absolute 10'};
  const block=makeBlock('resources');
  block.fields=[{id:'old-stamina',label:'Estamina',type:'comparison',value:9,comparison:{maximum:37},roll:{formula:'d10+@atual',variables:[]}}];
  sheet.blocks=[block];
  const imported=parseSheet(JSON.parse(serializeExportContent(sheet)));
  const same=syncSheetSystem(imported,[book]);
  assert.strictEqual(same,imported);
  assert.equal(same.ab10Edition,undefined);
  assert.equal(field(same,'Estamina').value,9);
  assert.equal(field(same,'Estamina').roll.formula,'d10+@atual');
  assert.equal(createFieldResolver(same)(field(same,'Estamina').id,'maximum').value,37);
});

test('A dificuldade soma núcleo e cada runa, sem criar um custo de UM', () => {
  assert.equal(ab10SpellDifficulty(2,[1,3,1]),7);
  assert.equal(ab10SpellDifficulty(3,[]),3);
  assert.throws(()=>ab10SpellDifficulty(NaN,[2]));
  assert.throws(()=>ab10SpellDifficulty(2,[Infinity]));
});

test('A referência oficial governa a edição padrão, mesmo com identificadores fora da ordem numérica', async () => {
  const { makeSheet, makeRulebook, parseRulebook, serializeRulebook } = await import('../lib/model.ts');
  const entry=(id)=>({id,title:id,content:'Regras',status:'canon',children:[]});
  const original={...makeRulebook('Outro sistema'),chapters:[entry('anterior'),entry('vigente')],
    officialEdition:{id:'9',label:'Oficial anterior',topicId:'anterior'},sheetTemplate:makeSheet('Modelo anterior','')};
  const stored=characterFromRulebook(original,'Mara');
  const current={...original,officialEdition:{id:'3',label:'Nova oficial',topicId:'vigente'},
    previousEditions:[{...original.officialEdition,sheetTemplate:original.sheetTemplate}],sheetTemplate:undefined};
  assert.equal(characterFromRulebook(current,'Rui').systemEdition,'3');
  assert.equal(characterFromRulebook(current,'Rui','','9').systemEdition,'9');
  assert.throws(()=>characterFromRulebook(current,'Rui','','5'),/edição/i);
  assert.strictEqual(syncSheetSystem(stored,[current]),stored);
  assert.equal(parseSheet(JSON.parse(serializeExportContent(stored))).systemEdition,'9');
  const imported=parseRulebook(JSON.parse(serializeRulebook(current)));
  assert.equal(findRule(imported.chapters,imported.officialEdition.topicId).title,'vigente');
  assert.equal(findRule(imported.chapters,imported.previousEditions[0].topicId).title,'anterior');
});

test('A edição documental preserva as tabelas de economia e recuperação e o vínculo entre ações', async () => {
  const { parseRulebook, serializeRulebook } = await import('../lib/model.ts');
  const { ruleDocumentHeadings } = await import('../lib/rule-document.ts');
  const imported = parseRulebook(JSON.parse(serializeRulebook(book)));
  const topic = id => findRule(book.chapters, id);
  const nodes = node => [node, ...(node.content ?? []).flatMap(nodes)];
  const importedTopic = id => {
    const title = topic(id).title;
    const flatten = chapters => chapters.flatMap(chapter => [chapter, ...flatten(chapter.children)]);
    return flatten(imported.chapters).find(chapter => chapter.title === title);
  };
  const tables = id => nodes(importedTopic(id).document).filter(node => node.type === 'table');

  assert.equal(tables('economy')[0].content.length, 5);
  assert.match(topic('economy').content, /10\.000 GD/);
  assert.equal(tables('life-recovery').length, 1);
  assert.match(topic('life-recovery').content, /Constituição × \(Nível \+ 1\)/);
  assert.equal(tables('legacy-recovery').length, 3);
  assert.match(topic('legacy-reserves').content, /PE = Constituição \+ \(Destreza × Nível\)/);
  assert.match(topic('legacy-intensification').content, /24 Mana/);

  const visit = chapters => chapters.forEach(chapter => {
    if (chapter.document) {
      for (const mark of nodes(chapter.document).flatMap(node => node.marks ?? [])) {
        if (mark.type !== 'ruleLink' || mark.attrs.kind !== 'internal') continue;
        const target = findRule(imported.chapters, mark.attrs.topicId);
        assert.ok(target, chapter.id + ' → ' + mark.attrs.topicId);
        if (mark.attrs.anchorId) {
          assert.ok(ruleDocumentHeadings(target.document).some(heading => heading.id === mark.attrs.anchorId));
        }
      }
    }
    visit(chapter.children);
  });
  visit(imported.chapters);
  assert.match(topic('precision').content, /6d8/);
  assert.equal(topic('feira-das-apostas').status, 'test');
  assert.equal(topic('development-map').status, 'draft');
});
