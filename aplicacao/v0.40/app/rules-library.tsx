'use client';
import { useEffect,useRef,useState,type ReactNode,type RefObject } from 'react';
import { ArrowDown,ArrowLeft,ArrowRight,ArrowUp,BookOpen,ChevronRight,Dices,Download,FileText,FolderOpen,Info,Layers3,ListTree,LockKeyhole,Orbit,Pencil,Plus,Search,Trash2,X } from 'lucide-react';
import { AB10_RULEBOOK_ID,MAX_RULEBOOKS,MAX_RULE_DEPTH,MAX_RULE_TOPICS,addRulebook,countRules,filterRules,findRule,makeRulebook,mapRules,moveRule,removeCustomRulebook,ruleLocation,serializeRulebook,uid,updateCustomRulebook,type Rule,type Rulebook,type Sheet } from '../lib/model';
import { ContentExportDialog } from './content-export';
import { ContentImportReceipt,contentDragOver,contentDrop } from './content-import';
import { readContentFile,importReceipt,RULEBOOK_FILE_ACCEPT,type ImportedContent } from '../lib/content-file';
import { SheetDialog } from './sheet-dialog';
import { AB10Logo } from './platform-brand';
import type { RuleTopicDraft } from './rule-topic-editor';
import { deferEditor } from './deferred-editor';
import { RuleTopicContent } from './rule-topic-content';
import { ruleAnchorId,ruleDocumentHeadings } from '../lib/rule-document';
import { RulebookMetadataDialog,type RulebookMetadata } from './rulebook-metadata';
import { RulebookSheetLink } from './rulebook-sheet-link';
import { AB10SpellDifficulty } from './ab10-spell-difficulty';
import { RulesIndex } from './rules-index';
import { WorkspaceHeading } from './orbital-workspace';
import { OrbitalSystemScene } from './orbital-system-scene';
import { OrbitalLiquid } from './orbital-liquid';
import type { SystemApproach } from '../lib/system-approach';
import type { OrbitalView } from '../lib/orbital-camera';

const RuleTopicEditor = deferEditor(() => import('./rule-topic-editor.tsx').then(module => module.RuleTopicEditor), 'o editor de regras');

function RulesetGlassLens() {
  return (
    <svg className="ruleset-glass-lens" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id="ruleset-glass-refraction" x="0%" y="0%" width="100%" height="100%"
          primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
          {/* Red and green bend the horizontal and vertical edges. Blue stays neutral. */}
          <feFlood floodColor="#808080" result="center"/>
          <feFlood x="0" y="0" width="1" height=".15" floodColor="#80ee80" result="top"/>
          <feFlood x="0" y=".85" width="1" height=".15" floodColor="#801280" result="bottom"/>
          <feFlood x="0" y="0" width=".034" height="1" floodColor="#ee8080" result="left"/>
          <feFlood x=".966" y="0" width=".034" height="1" floodColor="#128080" result="right"/>
          <feMerge>
            <feMergeNode in="center"/><feMergeNode in="top"/><feMergeNode in="bottom"/>
            <feMergeNode in="left"/><feMergeNode in="right"/>
          </feMerge>
          <feGaussianBlur stdDeviation=".014 .055" edgeMode="duplicate" result="rim"/>
          <feDisplacementMap in="SourceGraphic" in2="rim" scale=".025" xChannelSelector="R" yChannelSelector="B" result="horizontal"/>
          <feDisplacementMap in="horizontal" in2="rim" scale=".25" xChannelSelector="B" yChannelSelector="G"/>
        </filter>
      </defs>
    </svg>
  );
}

type Props={orbital?:boolean;nebulae?:boolean;systemApproach:RefObject<SystemApproach|null>;approaching:boolean;createRequested?:boolean;onCreateRequestHandled?:()=>void;books:Rulebook[];onChange:(update:(books:Rulebook[])=>Rulebook[])=>void;activeId:string|null;onActiveChange:(id:string|null)=>void;topicId?:string;anchorId?:string;view?:'orbit';onTopicChange:(topicId?:string,anchorId?:string,replace?:boolean,view?:'orbit')=>boolean;notify:(message:string)=>void;characters:Sheet[];onEditTemplate:(book:Rulebook,createNew?:boolean)=>void;onLinkTemplate:(book:Rulebook,sheet:Sheet|undefined)=>void;onCreateCharacter:(book:Rulebook)=>void;onImportCharacter:(result:ImportedContent)=>void;unsavedTemplateBookId?:string;onEditorDirtyChange?:(dirty:boolean)=>void};
const statuses={draft:'Rascunho',test:'Em teste',canon:'Canônico'};
function RulesetVisual({book}:{book:Rulebook}){const [broken,setBroken]=useState(false);return <span className="ruleset-cover-title ruleset-visual">{book.id===AB10_RULEBOOK_ID?<AB10Logo/>:book.logo&&!broken?<img src={book.logo} alt={'Logo de '+book.name} onError={()=>setBroken(true)}/>:<span className="ruleset-name-fallback">{book.name}</span>}</span>;}
function Tool({label,children,...props}:{label:string;children:ReactNode;disabled?:boolean;onClick:()=>void}){return <button type="button" className="icon-button" title={label} aria-label={label} {...props}>{children}</button>;}

export function RulesLibrary({orbital=false,nebulae=true,systemApproach,approaching,createRequested,onCreateRequestHandled,books,onChange,activeId,onActiveChange,topicId,anchorId,view,onTopicChange,notify,characters,onEditTemplate,onLinkTemplate,onCreateCharacter,onImportCharacter,unsavedTemplateBookId,onEditorDirtyChange}:Props){
 const fileInput=useRef<HTMLInputElement>(null),article=useRef<HTMLElement>(null),sceneHeading=useRef<HTMLHeadingElement>(null),indexTrigger=useRef<HTMLButtonElement>(null),importRequest=useRef(0);
 useEffect(()=>()=>{importRequest.current++;},[]);
 const [mobile,setMobile]=useState(false),[indexOpen,setIndexOpen]=useState(false);
 useEffect(()=>{const media=window.matchMedia('(max-width:790px)'),update=()=>{setMobile(media.matches);if(!media.matches)setIndexOpen(false);};update();media.addEventListener('change',update);return()=>media.removeEventListener('change',update);},[]);
 const [exporting,setExporting]=useState<Rulebook|null>(null),[receipt,setReceipt]=useState('');
 const [libraryQuery,setLibraryQuery]=useState('');
 const [query,setQuery]=useState(''),[editor,setEditor]=useState<RuleTopicDraft|null>(null),[metadata,setMetadata]=useState<RulebookMetadata|null>(null),[importError,setImportError]=useState(''),[loading,setLoading]=useState(false),[confirmation,setConfirmation]=useState<{title:string;text:string;action:()=>void}|null>(null);
 useEffect(()=>{if(createRequested){setMetadata({name:'',description:''});onCreateRequestHandled?.();}},[createRequested,onCreateRequestHandled]);
 const [customizationViews,setCustomizationViews]=useState<Record<string,boolean>>({});
 const [editorDirty,setEditorDirty]=useState(false),[pending,setPending]=useState<(()=>void)|null>(null);
 function markEditorDirty(value:boolean){setEditorDirty(value);onEditorDirtyChange?.(value);}
 useEffect(()=>()=>onEditorDirtyChange?.(false),[onEditorDirtyChange]);
 useEffect(()=>{
  setEditor(null);
  setEditorDirty(false);
  setPending(null);
  setIndexOpen(false);
  onEditorDirtyChange?.(false);
 },[activeId,topicId,anchorId,onEditorDirtyChange]);
 const book=books.find(b=>b.id===activeId),fixed=book?.id===AB10_RULEBOOK_ID,customCount=books.filter(b=>b.id!==AB10_RULEBOOK_ID).length;
 const requested=book&&topicId!==undefined?findRule(book.chapters,topicId):undefined;
 const selected=requested||(book?.officialEdition?findRule(book.chapters,book.officialEdition.topicId):book?.chapters[0]),location=book&&selected?ruleLocation(book.chapters,selected.id):undefined;
 const missingTopic=!!book&&topicId!==undefined&&!requested;
 const selectedAnchor=anchorId&&requested&&ruleDocumentHeadings(requested.document).some(h=>h.id===anchorId)?anchorId:undefined;
 const sceneView:OrbitalView=(!orbital||editor||anchorId||topicId!==undefined&&view!=='orbit')?'reading':requested?'focus':'exploration';
 const liquid = orbital && book && !approaching && sceneView !== 'reading';
 const legacyTopic=fixed&&(selected?.id==='legacy'||selected?.id.startsWith('legacy-'));
 const indexSelection=editor?.id??(orbital&&sceneView==='exploration'?undefined:selected?.id);
 const total=book?countRules(book.chapters):0,canAdd=!!book&&!fixed&&total<MAX_RULE_TOPICS,filtered=book?filterRules(book.chapters,query):[];
 function guarded(action:()=>void){if(editor&&editorDirty){setPending(()=>action);return;}setEditor(null);markEditorDirty(false);setPending(null);action();}
 function openBook(id:string){guarded(()=>{setIndexOpen(false);onActiveChange(id);setQuery('');setImportError('');});}
 function back(){guarded(()=>{setIndexOpen(false);onActiveChange(null);setQuery('');});}
 function focusArticle(scroll:boolean){
  if(scroll)article.current?.scrollIntoView({behavior:'instant',block:'start'});
  article.current?.focus({preventScroll:true});
 }
 function choose(id:string,anchor?:string,fromLink=false,fromMap=false){
  if(!book)return;
  const target=findRule(book.chapters,id);
  if(!target||anchor&&!ruleDocumentHeadings(target.document).some(h=>h.id===anchor)){
   notify('O destino deste link não está mais disponível.');
   return;
  }
  setIndexOpen(false);
  if(mobile&&editor&&editorDirty)requestAnimationFrame(()=>focusArticle(true));
  guarded(()=>{
   const focusInOrbit=orbital&&!anchor&&!fromLink&&(fromMap||sceneView!=='reading');
   if(!onTopicChange(id,anchor,false,focusInOrbit?'orbit':undefined))return;
   if(anchor&&id===topicId&&anchor===selectedAnchor){
    const heading=document.getElementById(ruleAnchorId(id,anchor));
    heading?.scrollIntoView({behavior:'instant',block:'start'});
    heading?.focus({preventScroll:true});
   }else if(focusInOrbit&&!fromMap){
    requestAnimationFrame(()=>sceneHeading.current?.focus({preventScroll:true}));
   }else if(!anchor&&!focusInOrbit){
    requestAnimationFrame(()=>focusArticle(mobile||fromLink));
   }
  });
 }
 function readFromOrbit(){
  if(!requested)return;
  guarded(()=>{
   if(onTopicChange(requested.id))requestAnimationFrame(()=>focusArticle(mobile));
  });
 }
 function returnToOrbit(){
  guarded(()=>{
   if(!onTopicChange(requested?.id,undefined,false,requested?'orbit':undefined))return;
   window.scrollTo({top:0,behavior:'instant'});
   requestAnimationFrame(()=>sceneHeading.current?.focus({preventScroll:true}));
  });
 }
 function closeIndex(){setIndexOpen(false);requestAnimationFrame(()=>indexTrigger.current?.focus({preventScroll:true}));}
 useEffect(()=>{
  if(!selectedAnchor||topicId===undefined)return;
  const heading=document.getElementById(ruleAnchorId(topicId,selectedAnchor));
  heading?.scrollIntoView({behavior:'instant',block:'start'});
  heading?.focus({preventScroll:true});
 },[activeId,topicId,selectedAnchor]);
 function apply(next:Rulebook){const updated={...next,updatedAt:new Date().toISOString()};serializeRulebook(updated);onChange(all=>updateCustomRulebook(all,updated));}
 function startChapter(parent?:string){if(!canAdd)return;guarded(()=>{markEditorDirty(false);setEditor({id:uid(),parent,isNew:true,title:'',content:'',status:'draft'});requestAnimationFrame(()=>article.current?.scrollIntoView({behavior:'smooth',block:'start'}));});}
 function startEdit(){if(!selected||fixed)return;markEditorDirty(false);setPending(null);setEditor({...selected});}
 function saveTopic(draft:RuleTopicDraft){if(!book||fixed)throw new Error('Este conjunto é somente para consulta.');const item:Rule={id:draft.id,title:draft.title,content:draft.content,document:draft.document,status:draft.status,children:draft.isNew?[]:findRule(book.chapters,draft.id)?.children||[]};const chapters=draft.isNew?(draft.parent?mapRules(book.chapters,draft.parent,r=>({...r,children:[...r.children,item]})):[...book.chapters,item]):mapRules(book.chapters,item.id,()=>item);apply({...book,chapters});setEditor(null);markEditorDirty(false);setPending(null);onTopicChange(item.id,undefined,true);notify('Tópico salvo no conjunto. Use Salvar regras para baixar sua cópia.');}
 function cancelTopic(){setEditor(null);markEditorDirty(false);setPending(null);}
 function download(book:Rulebook){if(editor||book.id===unsavedTemplateBookId){notify(book.id===unsavedTemplateBookId?'Salve ou descarte as alterações da ficha-modelo no editor antes de baixar este conjunto.':'Salve ou cancele a edição do tópico antes de baixar o conjunto.');return;}setExporting(book);}
 async function importFile(file?:File){if(!file)return;const request=++importRequest.current;setImportError('');setLoading(true);try{const result=await readContentFile(file);if(request!==importRequest.current)return;if(result.kind==='ruleset')addRulebook(books,result.content);guarded(()=>{if(request!==importRequest.current)return;if(result.kind==='character'){onImportCharacter(result);return;}onChange(all=>addRulebook(all,result.content));onActiveChange(result.content.id);setQuery('');setImportError('');const message=importReceipt(result);setReceipt(result.source==='super-png'?message:'');notify(message);});}catch(e){if(request===importRequest.current){const message=(e as Error).message;setImportError(message);notify(message);}}finally{if(request===importRequest.current){setLoading(false);if(fileInput.current)fileInput.current.value='';}}}
 function removeBook(target:Rulebook){if(target.id===AB10_RULEBOOK_ID)return;setConfirmation({title:'Remover conjunto desta página?',text:`Salve uma cópia de “${target.name}” se quiser carregá-lo depois. Seus capítulos e subseções serão removidos desta página.`,action:()=>{onChange(all=>removeCustomRulebook(all,target.id));if(activeId===target.id)onActiveChange(null);notify('Conjunto removido desta página.');}});}
 function removeChapter(){if(!book||!selected||fixed)return;const target=selected;setConfirmation({title:'Remover tópico?',text:`“${target.title}” e suas ${countRules(target.children)} subseções serão removidos deste conjunto.`,action:()=>{const remove=(tree:Rule[]):Rule[]=>tree.filter(r=>r.id!==target.id).map(r=>({...r,children:remove(r.children)}));apply({...book,chapters:remove(book.chapters)});onTopicChange(undefined,undefined,true);notify('Tópico removido.');}});}
 function reorder(delta:-1|1){if(!book||!selected||fixed)return;try{apply({...book,chapters:moveRule(book.chapters,selected.id,delta)});notify('Ordem dos tópicos atualizada.');}catch(e){notify((e as Error).message);}}
 function tree(items:Rule[]):ReactNode{return items.map(r=><div className="rule-node" key={r.id}>{r.children.length?<details open key={r.id+':'+query}><summary><ChevronRight size={14}/><button type="button" className={indexSelection===r.id?'active':''} aria-current={indexSelection===r.id?'page':undefined} onClick={e=>{e.preventDefault();choose(r.id);}}>{r.title}</button></summary><div className="rule-children">{tree(r.children)}</div></details>:<button type="button" className={'rule-link '+(indexSelection===r.id?'active':'')} aria-current={indexSelection===r.id?'page':undefined} onClick={()=>choose(r.id)}><span className="tiny-dot"/>{r.title}</button>}</div>);}
 const canCreate=!loading&&customCount<MAX_RULEBOOKS;
 const importButton=<button type="button" className="button secondary" disabled={!canCreate} onClick={()=>fileInput.current?.click()}><FolderOpen size={17}/>{loading?'Carregando…':'Carregar regras'}</button>;
 const createBook=()=>setMetadata({name:'',description:''});
 const editBook=(item:Rulebook)=>setMetadata({id:item.id,name:item.name,description:item.description,logo:item.logo,dice:item.dice,visuals:item.visuals});
 const bookActions=(item:Rulebook)=><>
  <Tool label={'Salvar regras de '+item.name} onClick={()=>download(item)}><Download size={17}/></Tool>
  {item.id!==AB10_RULEBOOK_ID&&<><Tool label={'Editar conjunto '+item.name} onClick={()=>editBook(item)}><Pencil size={16}/></Tool><Tool label={'Remover conjunto '+item.name} onClick={()=>removeBook(item)}><Trash2 size={16}/></Tool></>}
 </>;
 const visibleBooks=books.filter(item=>(item.name+' '+item.description).toLocaleLowerCase('pt-BR').includes(libraryQuery.trim().toLocaleLowerCase('pt-BR')));
 const readerActions=book&&<><button type="button" className="button secondary ruleset-save" onClick={()=>download(book)}><Download size={17}/> Salvar regras</button>{!fixed&&<button type="button" className="button primary ruleset-add" disabled={!canAdd} onClick={()=>startChapter()}><Plus size={17}/> Novo capítulo</button>}</>;
 return <section className={"rules-library"+(book?" rules-reader"+(orbital?" rules-orbital":""):"")} aria-label="Biblioteca de conjuntos de regras" data-orbital-liquid={liquid ? true : undefined} data-approaching={approaching||undefined} inert={approaching} onDragOver={contentDragOver} onDrop={e=>contentDrop(e,file=>{void importFile(file);},notify)}>
  {liquid&&nebulae&&<OrbitalLiquid bookId={book.id}/>}
  {receipt&&<ContentImportReceipt message={receipt} onClose={()=>setReceipt('')}/>}
  {exporting&&<ContentExportDialog content={exporting} onClose={()=>setExporting(null)} notify={notify}/>}
  <input ref={fileInput} type="file" accept={RULEBOOK_FILE_ACCEPT} aria-label="Arquivo de conjunto de regras" hidden onChange={e=>importFile(e.target.files?.[0])}/>
  {!book?<>{orbital?<WorkspaceHeading area="rules" title="Sistemas" description="Consulte o AB10 e organize os sistemas da sua mesa." actions={<>{importButton}<button type="button" className="button primary" disabled={!canCreate} onClick={createBook}><Plus size={17}/> Criar sistema</button></>}/>:<><div className="page-eyebrow">CADA SISTEMA, UM NOVO UNIVERSO</div><div className="page-title-row"><div><h1>Sistemas<span className="accent">.</span></h1><p>O AB10 — Absolute 10 é um dos sistemas do ANTROPOLOGO RPG. Crie ou carregue os seus.</p></div>{importButton}</div></>}
   {importError&&<p className="ruleset-import-error" role="alert">{importError}</p>}
   {orbital?<div className="orbital-system-catalog">
     <aside className="orbital-collection-sidebar"><h2>Biblioteca</h2><p>{books.length} {books.length===1?'sistema':'sistemas'} · {customCount} {customCount===1?'próprio':'próprios'}</p><label className="form-label">Buscar sistemas<input type="search" value={libraryQuery} placeholder="Nome ou descrição" onChange={event=>setLibraryQuery(event.target.value)}/></label></aside>
     <div className="orbital-system-results">
      {([{title:'Catálogo da plataforma',official:true},{title:'Seus sistemas',official:false}] as const).map(({title,official})=>{
        const matches=visibleBooks.filter(item=>(item.id===AB10_RULEBOOK_ID)===official);
        return <section key={title} aria-label={title}><div className="orbital-collection-heading"><h2>{title}</h2><span>{matches.length}</span></div>
          {matches.length?<div className="orbital-system-list">{matches.map(item=><article key={item.id} className="orbital-system-entry" data-official={official}>
            <button type="button" className="orbital-system-open" aria-label={'Abrir regras de '+item.name} onClick={()=>openBook(item.id)}>
              <span className="orbital-system-emblem">{official?<RulesetVisual book={item}/>:item.logo?<RulesetVisual key={item.logo} book={item}/>:<BookOpen size={26} aria-hidden="true"/>}</span>
              <span className="orbital-system-copy"><strong>{item.name}</strong>{item.description&&<span>{item.description}</span>}<small>{countRules(item.chapters)} tópicos{official?' · Somente consulta':''}</small></span><ArrowRight size={18} aria-hidden="true"/>
            </button><div className="orbital-entry-actions">{bookActions(item)}</div>
          </article>)}</div>:<p className="orbital-list-empty">{libraryQuery.trim()?'Nenhum sistema corresponde à busca.':'Os sistemas que você criar ou carregar aparecem aqui.'}</p>}
        </section>;
      })}
     </div>
   </div>:<>
    <div className="ruleset-section-heading"><h2>Escolha um conjunto</h2><span>{customCount} {customCount===1?'conjunto criado':'conjuntos criados'} por você</span></div>
    <div className="ruleset-grid">{books.map(item=>{const official=item.id===AB10_RULEBOOK_ID;return <article className={'ruleset-card '+(official?'ruleset-fixed':'')} key={item.id}><button type="button" className="ruleset-open" aria-label={'Abrir regras de '+item.name} onClick={()=>openBook(item.id)}><div className="ruleset-card-top"><span className="ruleset-cover-icon">{official?<Dices size={29}/>:<BookOpen size={28}/>}</span><span className="ruleset-badge">{official?<><LockKeyhole size={12}/> FIXO DO SITE</>:'SUAS REGRAS'}</span></div><RulesetVisual key={item.logo||item.name} book={item}/><h3>{item.name}</h3><p>{item.description||(official?'Os fundamentos do Absolute 10.':'Seu universo, escrito capítulo por capítulo.')}</p><span className="ruleset-open-label">{official?'Consultar o AB10':'Abrir conjunto'}<ArrowRight size={17}/></span></button><div className="ruleset-card-footer"><span><Layers3 size={14}/>{countRules(item.chapters)} tópicos</span><div>{bookActions(item)}</div></div></article>;})}
     <button type="button" className="ruleset-new" disabled={!canCreate} onClick={createBook}><span className="ruleset-new-plus"><Plus size={33}/></span><strong>Suas regras</strong><span>{customCount?'Crie mais um conjunto de regras.':'Crie seu próprio conjunto de regras.'}</span><small>{customCount>=MAX_RULEBOOKS?'Limite de 50 conjuntos nesta página':'Dê nome ao sistema e comece a escrever.'}</small></button>
    </div>
   </>}
   <div className="ruleset-library-note"><FileText size={20}/><div><strong>{orbital?'Importação e cópias locais':'Suas regras vão com você.'}</strong><p>Use Salvar para baixar cada conjunto como JSON ou Super PNG e Carregar regras para continuar depois. Os sistemas usam o cache local desta sessão. Exporte suas cópias para guardar com segurança.</p><small>JSON / .regras: até 20 MiB · Super PNG: até 30 MiB · também pode arrastar o arquivo aqui</small></div></div>
  </>:<>
   <div className={'ruleset-reader-top'+(fixed?' is-readonly':'')+(book.sheetTemplate?' has-sheet-model':'')}>
   <button type="button" className="ruleset-back text-button" onClick={back}><ArrowLeft size={17}/> Conjuntos de regras</button>
   {orbital?<WorkspaceHeading area="rules" title={book.name} description={book.description||undefined} actions={readerActions}/>:<>
    <div className="page-eyebrow">{fixed?'ABSOLUTE 10 / CONJUNTO FIXO':'SEU SISTEMA, SUAS HISTÓRIAS'}</div>
    <div className="page-title-row ruleset-title"><div className="ruleset-heading-copy"><h1>{book.name}<span className="accent">.</span></h1><p className="ruleset-desktop-description">{book.description||'Organize o seu sistema em capítulos e subseções.'}</p>{book.description&&<details className="ruleset-mobile-description"><summary><Info size={14}/> Sobre o sistema</summary><p>{book.description}</p></details>}</div><div className="action-group wrap ruleset-header-actions">{readerActions}</div></div>
   </>}
   {book.officialEdition&&<div className="action-group wrap" role="group" aria-label="Edições do sistema">
    {[book.officialEdition,...(book.previousEditions||[])].map(edition=><button key={edition.id} type="button" className="button secondary" onClick={()=>choose(edition.topicId,undefined,true)}>{edition.label}</button>)}
   </div>}
   <div className="ruleset-compact-context">{orbital && !liquid && <RulesetGlassLens/>}
   <div className="ruleset-context-block"><div className="ruleset-context-info"><span>{fixed?<><LockKeyhole size={14}/> Conjunto fixo · somente consulta</>:<><BookOpen size={14}/> Seu conjunto · edição livre</>}</span><span className="ruleset-topic-count">{total}/{MAX_RULE_TOPICS} tópicos</span></div>{!fixed&&<button type="button" className="button secondary ruleset-edit" onClick={()=>{setMetadata({id:book.id,name:book.name,description:book.description,logo:book.logo,dice:book.dice,visuals:book.visuals});}}><Pencil size={16}/> Editar sistema</button>}</div>
   <RulebookSheetLink notify={notify} key={book.id} book={book} characters={characters} onCreate={()=>guarded(()=>onEditTemplate(book,true))} onOpen={()=>guarded(()=>onEditTemplate(book))} onCharacter={()=>guarded(()=>onCreateCharacter(book))} onLink={source=>onLinkTemplate(book,source)} onUnlink={()=>onLinkTemplate(book,undefined)}/>
   </div><button ref={indexTrigger} type="button" className="button secondary ruleset-index-trigger" disabled={!total} aria-haspopup="dialog" aria-expanded={indexOpen} onClick={()=>setIndexOpen(true)}><ListTree size={18}/> Índice <span>{total}</span></button>
   </div>
   {importError&&<p className="ruleset-import-error" role="alert">{importError}</p>}
   {missingTopic&&<p className="orbital-list-empty" role="status">O tópico deste link não está neste sistema. O índice continua disponível.</p>}
   {anchorId&&!selectedAnchor&&!missingTopic&&<p className="orbital-list-empty" role="status">A seção deste link não está no tópico. O conteúdo disponível está abaixo.</p>}
   <div className={"rules-layout"+(!total?" rules-without-index":"")}>{total>0&&<RulesIndex mobile={mobile} open={indexOpen} total={total} onClose={closeIndex}><div className="index-head">ÍNDICE DO SISTEMA <span>{total}</span></div><label className="search small-search"><Search size={16}/><input aria-label="Buscar neste conjunto" placeholder="Buscar tópicos…" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<Tool label="Limpar busca de regras" onClick={()=>setQuery('')}><X size={15}/></Tool>}</label><nav className="rule-tree" aria-label={'Capítulos de '+book.name}>{tree(filtered)}{!filtered.length&&<p className="muted empty-search">{query?'Nenhum tópico encontrado.':'Os capítulos aparecerão aqui.'}</p>}</nav><div className="index-foot"><Layers3 size={15}/><span>{fixed?'Os capítulos do AB10 ficam sempre disponíveis.':'Crie capítulos e subdivida os assuntos em subseções.'}</span></div></RulesIndex>}
    <div className="rules-content" data-orbital-view={orbital?sceneView:undefined}>
     {orbital&&<OrbitalSystemScene key={book.id} book={book} topicId={requested?.id} approachRef={systemApproach}
      view={sceneView} headingRef={sceneHeading} onTopic={id=>choose(id,undefined,false,true)} onRead={readFromOrbit}
      onOverview={()=>guarded(()=>{if(onTopicChange())requestAnimationFrame(()=>sceneHeading.current?.focus({preventScroll:true}));})}/>}
    <article ref={article} inert={orbital&&sceneView!=='reading'} aria-hidden={orbital&&sceneView!=='reading'||undefined} tabIndex={-1} className="rule-article" id={selected?ruleAnchorId(selected.id):undefined} aria-label={editor?'Editor do tópico':'Leitura do tópico'}>
     {orbital&&!editor&&<div className="orbital-reading-toolbar">
      <button type="button" className="text-button" onClick={returnToOrbit}><Orbit size={17} aria-hidden="true"/> {requested?'Voltar à órbita':'Mapa do sistema'}</button>
     </div>}
     {pending&&<div className="rule-unsaved-notice" role="alert">Há alterações neste tópico. Salve ou cancele antes de navegar.<div><button type="button" className="button secondary" onClick={()=>setPending(null)}>Continuar edição</button><button type="button" className="button secondary" onClick={()=>{const action=pending;cancelTopic();action();}}>Descartar e seguir</button></div></div>}
     {editor&&!fixed?<RuleTopicEditor key={editor.id} initial={editor} book={book} onSave={saveTopic} onCancel={cancelTopic} onDirtyChange={markEditorDirty}/>:selected?<><div className="article-top"><span className={'status '+selected.status}><span/>{legacyTopic?'Legado':fixed&&selected.status==='draft'?'Provisório':statuses[selected.status]}</span>{!fixed&&<div className="action-group"><Tool label="Mover tópico para cima" disabled={location?.index===0} onClick={()=>reorder(-1)}><ArrowUp size={17}/></Tool><Tool label="Mover tópico para baixo" disabled={location?.index===(location?.count||0)-1} onClick={()=>reorder(1)}><ArrowDown size={17}/></Tool><Tool label="Editar tópico" onClick={startEdit}><Pencil size={17}/></Tool><Tool label="Remover tópico" onClick={removeChapter}><Trash2 size={17}/></Tool></div>}</div>
      <nav className="ruleset-chapter-path" aria-label="Caminho do tópico">{location?.trail.map((item,i)=><span key={item.id}>{i>0&&<ChevronRight size={12}/>}<button type="button" onClick={()=>choose(item.id)} aria-current={item.id===selected.id?'page':undefined}>{item.title}</button></span>)}</nav><h2>{selected.title}</h2><div className="article-divider"/>{selected.content||selected.document?.content?.some(n=>n.type!=='paragraph')?<RuleTopicContent topic={selected} book={book} onNavigate={(id,anchor)=>choose(id,anchor,true)}/>:<div className="reserved"><BookOpen size={29}/><h3>{fixed?'Conteúdo em preparação.':'Este capítulo está pronto para crescer.'}</h3><p>{fixed?'Este espaço está reservado para o conteúdo do AB10, o conjunto fixo do site.':'Escreva as regras deste assunto e crie subseções para organizar os detalhes.'}</p>{!fixed&&<button type="button" className="button secondary" onClick={startEdit}><Pencil size={16}/> Escrever conteúdo</button>}</div>}
      {fixed&&selected.id==='magic-difficulty'&&<AB10SpellDifficulty/>}
      {selected.children.length>0&&<div className="subsection-list"><h3>Neste tópico</h3>{selected.children.map((r,i)=><button type="button" key={r.id} onClick={()=>choose(r.id)}><span>{String(i+1).padStart(2,'0')}</span>{r.title}<ArrowRight size={16}/></button>)}</div>}
      {!fixed&&<><button type="button" className="add-subsection" disabled={!canAdd||(location?.depth||0)>=MAX_RULE_DEPTH-1} onClick={()=>startChapter(selected.id)}><Plus size={17}/> Adicionar subseção</button>{(location?.depth||0)>=MAX_RULE_DEPTH-1&&<p className="ruleset-limit-note">Este tópico chegou ao limite de 12 níveis de subdivisão.</p>}</>}
     </>:<div className="ruleset-empty-book"><span><BookOpen size={34}/></span><h2>O primeiro capítulo é seu.</h2><p>{fixed?'Este conjunto ainda não possui capítulos.':<>Use <strong>Novo capítulo</strong> para começar pela apresentação do sistema, criação de personagens ou outro assunto.</>}</p></div>}
    </article>
    </div>
   </div><p className="ruleset-draft-note">{fixed?'Para escrever seu próprio sistema, volte aos conjuntos e escolha Suas regras.':'Rascunho temporário · use Salvar regras para guardar capítulos, textos, ordem, subseções e a ficha-modelo vinculada.'}</p>
  </>}
  {metadata&&<RulebookMetadataDialog key={metadata.id||'new'} initial={metadata} book={books.find(b=>b.id===metadata.id)} onClose={()=>setMetadata(null)} initialCustomizing={metadata.id?customizationViews[metadata.id]:undefined} onSave={(value,customizing)=>{const {name,description,logo,dice,visuals}=value;if(value.id){const current=books.find(b=>b.id===value.id);if(!current||current.id===AB10_RULEBOOK_ID)return;apply({...current,name,description,logo,dice,visuals});setCustomizationViews(all=>({...all,[current.id]:customizing}));notify('Conjunto atualizado.');}else{const next={...makeRulebook(name,description,logo),...(dice?{dice}:{}),...(visuals?{visuals}:{})};addRulebook(books,next);onChange(all=>addRulebook(all,next));setCustomizationViews(all=>({...all,[next.id]:customizing}));openBook(next.id);notify('Conjunto criado. Adicione seu primeiro capítulo.');}setMetadata(null);}}/>}

  {confirmation&&<SheetDialog title={confirmation.title} onClose={()=>setConfirmation(null)}><p className="modal-intro">{confirmation.text}</p><div className="modal-footer"><button type="button" className="button secondary" onClick={()=>setConfirmation(null)}>Cancelar</button><button type="button" className="button danger" onClick={()=>{confirmation.action();setConfirmation(null);}}>Remover <Trash2 size={16}/></button></div></SheetDialog>}
 </section>;
}
