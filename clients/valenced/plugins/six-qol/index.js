(function(exports){
  'use strict';
  Object.defineProperty(exports,Symbol.toStringTag,{value:'Module'});
  const obj=v=>v!==null&&typeof v==='object';
  const snow=v=>typeof v==='string'&&/^\d{1,22}$/.test(v)?v:null;
  const entries=v=>v instanceof Map?[...v.entries()]:obj(v)?Object.entries(v):[];
  const writable=(o,k)=>{const d=Object.getOwnPropertyDescriptor(o,k);return !!(d&&'value'in d&&d.writable);};
  const methodOwner=(o,k)=>{for(let p=Object.getPrototypeOf(o),i=0;p&&p!==Object.prototype&&i<5;p=Object.getPrototypeOf(p))if(typeof Object.getOwnPropertyDescriptor(p,k)?.value==='function')return p;return null;};
  const rowId=r=>snow(r?.record?.id)||snow(r?.id);
  const parentId=r=>snow(r?.record?.parent_id)||snow(r?.record?.parentId);
  function eligible(row,selected,read){
    const id=rowId(row);if(!id||!selected||id===selected||row.record?.type===4||row.renderLevel!==4||!writable(row,'renderLevel')||read.getMentionCount(id)!==0)return false;
    const threads=row.threadIds;if(threads!=null&&!Array.isArray(threads)&&!(threads instanceof Set))return false;
    const list=threads==null?[]:[...threads];if(!Number.isInteger(row.threadCount)||row.threadCount<0||row.threadCount>list.length)return false;
    return !list.some(t=>!snow(t)||t===selected||read.getMentionCount(t)!==0);
  }
  function getContext(stores){
    const guild=snow(stores.SelectedGuildStore?.getGuildId?.())||snow(stores.SelectedGuildStore?.getLastSelectedGuildId?.());
    const selected=snow(stores.SelectedChannelStore?.getChannelId?.());
    if(!guild||!selected)throw Error('Open an affected server and channel first.');
    const model=stores.ChannelListStore?.getGuild?.(guild)?.guildChannels, read=stores.ReadStateStore;
    if(!obj(model?.categories)||typeof read?.getMentionCount!=='function')throw Error('Native model or mention getter unavailable.');
    return {guild,selected,model,read,stores};
  }
  function choose(c){
    const m=c.model, excluded=new Set([m.noParentCategory,m.recentsCategory,m.favoritesCategory,m.voiceChannelsCategory,m.guildActionSection,m.channelNoticeSection]);
    for(const [key,cat] of entries(m.categories)){
      if(!snow(key)||!obj(cat)||excluded.has(cat)||typeof cat.isCollapsed!=='boolean'||typeof cat.getShownChannelIds!=='function')continue;
      if(entries(cat.channels).some(([k,r])=>obj(r)&&r.category===cat&&parentId(r)===key&&rowId(r)===snow(k)&&writable(r,'renderLevel')&&[1,2,3,4].includes(r.renderLevel)))return {id:key,cat};
    }return null;
  }
  function createTrial(c,target,patcher,proto){
    let active=true;const undo=[], touched=new WeakMap(), tracked=new Set(), seen=new WeakSet();
    const weak=typeof WeakRef==='function';
    const deref=rec=>weak?rec.ref.deref():rec.ref;
    const stats={calls:0,guildCalls:0,models:0,targetCalls:0,expanded:0,cached:0,unknown:0,protected:0,changed:0,restored:0,errors:0,capped:0};
    const shapes=new Set();
    function restore(row,rec){
      if(row.category && rowId(row)===rec.id && parentId(row)===rec.parent && row.renderLevel===3&&writable(row,'renderLevel')){row.renderLevel=4;stats.restored++;}
      touched.delete(row);tracked.delete(rec);
    }
    function makeRoom(){
      if(tracked.size<2048)return;
      for(const rec of tracked){if(!deref(rec))tracked.delete(rec);}
      while(tracked.size>=2048){const rec=tracked.values().next().value;const row=deref(rec);if(row)restore(row,rec);else tracked.delete(rec);stats.capped++;}
    }
    function process(result,args){
      if(!active)return;
      stats.calls++;
      const model=result?.guildChannels??result;
      if(!obj(model?.categories)){stats.unknown++;return;}
      const guild=snow(model.id)||snow(args?.[0]);
      const current=snow(c.stores.SelectedGuildStore?.getGuildId?.())||snow(c.stores.SelectedGuildStore?.getLastSelectedGuildId?.());
      if(!guild||guild!==current)return;
      stats.guildCalls++;
      if(!seen.has(model)){seen.add(model);stats.models++;}
      const selected=snow(c.stores.SelectedChannelStore?.getChannelId?.());
      if(!selected)return;
      const slots=['rows','sections','allChannelsById'];
      const excluded=new Set([model.noParentCategory,model.recentsCategory,model.favoritesCategory,model.voiceChannelsCategory,model.guildActionSection,model.channelNoticeSection]);
      const fresh=slots.every(k=>Object.prototype.hasOwnProperty.call(model,k)&&model[k]===null);
      for(const [catId,cat] of entries(model.categories)){
        if(!snow(catId)||!obj(cat)||Object.getPrototypeOf(cat)!==Object.getPrototypeOf(target.cat)||excluded.has(cat))continue;
        stats.targetCalls++;
        const shape=slots.map(k=>k+':'+(model[k]===null?'null':Array.isArray(model[k])?'array':typeof model[k])).join(', ')+', shown:'+(cat.shownChannelIds===null?'null':Array.isArray(cat.shownChannelIds)?'array':typeof cat.shownChannelIds);
        if(shapes.size<6)shapes.add(shape);
        if(cat.isCollapsed!==true){stats.expanded++;if(fresh&&cat.shownChannelIds===null)for(const [,row] of entries(cat.channels)){const rec=touched.get(row);if(rec)restore(row,rec);}continue;}
        if(!fresh||cat.shownChannelIds!==null){stats.cached++;continue;}
        for(const [key,row] of entries(cat.channels)){
          if(!obj(row)||row.category!==cat||parentId(row)!==catId||rowId(row)!==snow(key))continue;
          const rec=touched.get(row);
          if(rec){
            if(row.renderLevel!==3){touched.delete(row);tracked.delete(rec);}
            else {
              let protect=true;try{const id=rowId(row);const threads=row.threadIds==null?[]:[...row.threadIds];protect=!id||id===selected||c.read.getMentionCount(id)!==0||!Number.isInteger(row.threadCount)||row.threadCount<0||row.threadCount>threads.length||threads.some(t=>!snow(t)||t===selected||c.read.getMentionCount(t)!==0);}catch(_){}
              if(protect)restore(row,rec);
              continue;
            }
          }
          if(row.renderLevel!==4)continue;
          if(!eligible(row,selected,c.read)){stats.protected++;continue;}
          makeRoom();
          const entry={ref:weak?new WeakRef(row):row,id:rowId(row),parent:catId};
          row.renderLevel=3;touched.set(row,entry);tracked.add(entry);stats.changed++;
        }
      }
    }
    function start(){
      try{for(const key of ['getGuild','getGuildChannelRowsOnly']){
        if(typeof proto?.[key]!=='function')continue;
        const cancel=patcher.instead(proto,key,function(args,original){const result=Reflect.apply(original,this,args);if(active)try{process(result,args);}catch(_){stats.errors++;if(stats.errors>=3){active=false;setTimeout(stop,0);}}return result;});
        if(typeof cancel!=='function')throw Error('No unpatch callback for '+key);undo.push(cancel);
      }if(!undo.length)throw Error('No compatible guild-list getter.');}catch(e){stop();throw e;}
    }
    function stop(){active=false;for(const cancel of undo.splice(0).reverse())try{cancel();}catch(_){stats.errors++;}
      for(const rec of tracked)try{const row=deref(rec);if(row)restore(row,rec);}catch(_){stats.errors++;}tracked.clear();}
    function report(){return ['Strict collapse '+(active?'active':'stopped'),'Getter calls: '+stats.calls,'Current-server reads: '+stats.guildCalls,'Distinct models: '+stats.models,'Category reads: '+stats.targetCalls,'Expanded reads: '+stats.expanded,'Skipped cached reads: '+stats.cached,'Unknown reads: '+stats.unknown,'Protected/skipped: '+stats.protected,'Levels changed: '+stats.changed,'Levels restored: '+stats.restored,'Tracking evictions: '+stats.capped,'Errors: '+stats.errors,'Cache shapes: '+([...shapes].join(' | ')||'none')].join('\n');}
    return {start,stop,report,stats,get active(){return active;}};
  }
  function findProto(){const f=valenced.modules.finders;const filter=f.filters.createFilterGenerator(function([],id,exp){return !valenced.modules.metro.isModuleExportBad(exp)&&typeof exp?.default==='function'&&typeof exp.default.prototype?.getGuild==='function'&&typeof exp.default.prototype?.getGuildChannelRowsOnly==='function';},()=> 'itstriplesix.six-qol.fresh-model.v17',f.filters.FilterScopes.Initialized)();return f.lookupModule(filter,{initialize:false,returnNamespace:true})[0]?.default?.prototype;}
  let runtime=null,ctxRef=null,enabled=false,ready=false,alive=false,timer=null,last='Off — enable after opening a server.',saveQueue=Promise.resolve();
  function cancelTimer(){if(timer!==null){clearTimeout(timer);timer=null;}}
  function stop(){cancelTimer();if(runtime){runtime.stop();last=runtime.report()+'\nReopen or expand/collapse categories if the display is still cached.';runtime=null;}}
  function activate(){
    if(!alive||!enabled||runtime?.active)return true;
    if(runtime){runtime.stop();runtime=null;}
    try{const c=getContext(valenced.discord.flux.Stores),t=choose(c);if(!t)throw Error('No verified native category in the selected server.');
      const proto=findProto();if(!proto)throw Error('Native guild-list module unavailable.');
      const next=createTrial(c,t,valenced.patcher,proto);next.start();runtime=next;
      last='Active across servers. Existing cached categories may need one expand/collapse.';return true;
    }catch(e){last='Waiting for a compatible server: '+(e?.message||'API unavailable');return false;}
  }
  // Never touch Discord APIs synchronously during plugin initialization.
  function schedule(delay=2000,remaining=15){cancelTimer();if(!alive||!enabled)return;timer=setTimeout(()=>{timer=null;if(!activate()&&remaining>0)schedule(4000,remaining-1);},delay);}
  function status(){return runtime?runtime.report():last;}
  async function toggle(value){
    if(!alive||!ready||!ctxRef)return;
    enabled=value===true;
    if(enabled){if(!activate())schedule();}else{stop();last='Off. Reopen the server if the display is still cached.';}
    await persist();
  }
  // Custom hiding is independent from strict collapse and only processes confirmed fresh models.
  let hideEnabled=false, reveal=false, hidden={}, hideRuntime=null, hideTimer=null, hideLast='Off', menuHooks=0;
  const safe=(f,d=null)=>{try{return f()??d;}catch(_){return d;}};
  const stores=()=>valenced.discord.flux.Stores;
  const account=()=>snow(safe(()=>stores().UserStore.getCurrentUser().id));
  const guildNow=()=>snow(safe(()=>stores().SelectedGuildStore.getGuildId()))||snow(safe(()=>stores().SelectedGuildStore.getLastSelectedGuildId()));
  function cleanHidden(input){const out={};for(const [a,gs] of entries(input)){if(!snow(a))continue;for(const [g,data] of entries(gs)){if(!snow(g)||!obj(data))continue;const record={name:typeof data.name==='string'?data.name.slice(0,120):'Server',channels:{},categories:{}};for(const kind of ['channels','categories'])for(const [id,n] of entries(data[kind]))if(snow(id)&&typeof n==='string')record[kind][id]=n.slice(0,120);if(Object.keys(record.channels).length+Object.keys(record.categories).length){(out[a]??={})[g]=record;}}}return out;}
  const guildName=g=>safe(()=>stores().GuildStore.getGuild(g).name,'Server');
  const channelRecord=id=>safe(()=>stores().ChannelStore.getChannel(id));
  const recordGuild=r=>snow(r?.guild_id)||snow(r?.guildId);
  const recordName=(id,fallback)=>safe(()=>channelRecord(id).name,fallback||'Unknown channel');
  const currentList=()=>{const a=account();return a?hidden[a]??{}:{}};
  function persist(){const ctx=ctxRef,snapshot={strictCategoryCollapse:enabled,configVersion:19,customChannelHiding:hideEnabled,hidden:cleanHidden(hidden)};if(!ctx||!alive)return Promise.resolve(false);saveQueue=saveQueue.catch(()=>{}).then(()=>ctx.jsonStorage.set(snapshot));return saveQueue.then(()=>true,()=>{hideLast='Could not save preferences. Retry before restarting.';return false;});}
  function changeHidden(g,kind,id,name,remove=false,owner=account()){
    if(!owner||owner!==account()||!snow(g)||!snow(id)||!['channels','categories'].includes(kind))return false;
    const gs=hidden[owner]??(hidden[owner]={});const item=gs[g]??(gs[g]={name:guildName(g),channels:{},categories:{}});
    if(remove)delete item[kind][id];else item[kind][id]=String(name||'Unknown channel').slice(0,120);
    if(!Object.keys(item.channels).length&&!Object.keys(item.categories).length)delete gs[g];if(!Object.keys(gs).length)delete hidden[owner];
    hideRuntime?.restoreAll();persist();return true;
  }
  function restoreGuild(g,owner=account()){if(!owner||owner!==account()||!snow(g))return;delete hidden[owner]?.[g];hideRuntime?.restoreAll();persist();}
  function createHiding(patcher,proto,S,getList){
    let live=true,lastOwner=null;const undo=[],tracked=new Map(),ordered=new Map();let errors=0,changes=0,categoryChanges=0,cached=0,calls=0,orderSkips=0;const orderShapes=new Set(),MAX=4096;
    function restoreAll(){for(const [row,r] of tracked){try{if(row.renderLevel===1&&rowId(row)===r.id&&writable(row,'renderLevel'))row.renderLevel=r.level;}catch(_){}}tracked.clear();for(const [m,r] of ordered)try{if(m.sortedNamedCategories===r.applied&&r.applied.length===r.expected.length&&r.applied.every((x,i)=>x===r.expected[i]))Object.defineProperty(m,'sortedNamedCategories',r.descriptor);}catch(_){}ordered.clear();}
    // Only omit explicitly saved categories from the native ordered presentation list.
    // Keep the category map, child records, row arrays and section caches intact.
    function hideHeaders(m,normal,targets){
      if(!targets.size)return;
      const d=Object.getOwnPropertyDescriptor(m,'sortedNamedCategories'),raw=m.sortedNamedCategories;
      const shape=Array.isArray(raw)?'array:'+([...new Set(raw.slice(0,8).map(x=>Array.isArray(x)?'tuple':obj(x)?'object':typeof x))].join(',')||'empty'):raw===null?'null':typeof raw;
      if(orderShapes.size<8)orderShapes.add(shape);
      if(!d||!('value'in d)||!d.writable||!Array.isArray(raw)){orderSkips++;return;}
      const byId=new Map(normal),byCat=new Map(normal.map(([id,cat])=>[cat,id]));
      function identify(x){
        if(byCat.has(x))return byCat.get(x);
        if(snow(x)&&byId.has(x))return x;
        if(Array.isArray(x)&&x.length===2&&byId.get(snow(x[0]))===x[1])return x[0];
        if(obj(x)){
          for(const v of [x.category,x.record,x.channel])if(byCat.has(v))return byCat.get(v);
          const id=snow(x.id)||snow(x.record?.id)||snow(x.channel?.id)||snow(x.category?.id);
          if(id&&byId.has(id)&&(x===byId.get(id)||x.category===byId.get(id)||x.type===4||x.record?.type===4||x.channel?.type===4))return id;
        }return null;
      }
      const next=raw.filter(x=>!targets.has(identify(x)));
      if(next.length===raw.length){if(!ordered.has(m))orderSkips++;return;}
      if(ordered.size>=512&&!ordered.has(m)){orderSkips++;return;}
      const prev=ordered.get(m);const descriptor=prev&&raw===prev.applied?prev.descriptor:d;
      try{m.sortedNamedCategories=next;if(m.sortedNamedCategories===next){ordered.set(m,{descriptor,applied:next,expected:next.slice()});categoryChanges+=raw.length-next.length;}}catch(_){orderSkips++;}
    }
    function process(result,args){calls++;const owner=snow(safe(()=>S.UserStore.getCurrentUser().id));if(owner!==lastOwner){restoreAll();lastOwner=owner;}if(!owner)return;const m=result?.guildChannels??result;if(!obj(m?.categories))return;const g=snow(m.id)||snow(args?.[0]);const cur=snow(safe(()=>S.SelectedGuildStore.getGuildId()))||snow(safe(()=>S.SelectedGuildStore.getLastSelectedGuildId()));if(!g||g!==cur)return;const list=getList(g);if(!list)return;if(!['rows','sections','allChannelsById'].every(k=>Object.prototype.hasOwnProperty.call(m,k)&&m[k]===null)){cached++;return;}
      const normal=entries(m.categories).filter(([k,c])=>snow(k)&&obj(c));const excluded=new Set([m.recentsCategory,m.favoritesCategory,m.voiceChannelsCategory,m.guildActionSection,m.channelNoticeSection]);
      const targets=new Set();const work=[...normal];if(obj(m.noParentCategory))work.push([null,m.noParentCategory]);for(const synthetic of [m.recentsCategory,m.favoritesCategory,m.voiceChannelsCategory])if(obj(synthetic))work.push([null,synthetic]);
      for(const [catId,cat] of work){if(!obj(cat)||cat.shownChannelIds!==null||typeof cat.getShownChannelIds!=='function')continue;const real=catId&&!excluded.has(cat);const hideCat=!!(real&&Object.prototype.hasOwnProperty.call(list.categories,catId));let matched=0,unmatched=0;
        for(const [key,row] of entries(cat.channels)){if(!obj(row)||row.category!==cat||rowId(row)!==snow(key)||row.record?.type===4){unmatched++;continue;}const id=rowId(row),parent=parentId(row);if(real&&parent!==catId){unmatched++;continue;}const manual=Object.prototype.hasOwnProperty.call(list.channels,id)||!!(parent&&Object.prototype.hasOwnProperty.call(list.categories,parent));if(!manual){unmatched++;continue;}matched++;if(![2,3,4].includes(row.renderLevel)||!writable(row,'renderLevel'))continue;if(tracked.size>=MAX)continue;const old=tracked.get(row);if(!old||row.renderLevel!==1)tracked.set(row,{id,level:row.renderLevel});row.renderLevel=1;changes++;}
        if(hideCat&&unmatched===0&&matched===entries(cat.channels).length&&entries(cat.channels).every(([,r])=>r.renderLevel===1))targets.add(catId);
      }
      hideHeaders(m,normal,targets);
    }
    function start(){try{const onUser=()=>{const a=snow(safe(()=>S.UserStore.getCurrentUser().id));if(a!==lastOwner){restoreAll();lastOwner=a;}};lastOwner=snow(safe(()=>S.UserStore.getCurrentUser().id));if(typeof S.UserStore?.addChangeListener==='function'&&typeof S.UserStore?.removeChangeListener==='function'){S.UserStore.addChangeListener(onUser);undo.push(()=>S.UserStore.removeChangeListener(onUser));}for(const k of ['getGuild','getGuildChannelRowsOnly']){if(typeof proto?.[k]!=='function')continue;const cancel=patcher.instead(proto,k,function(args,original){const result=Reflect.apply(original,this,args);if(live)try{process(result,args);}catch(_){if(++errors>=3){live=false;setTimeout(stop,0);}}return result;});if(typeof cancel!=='function')throw Error('No cleanup');undo.push(cancel);}if(typeof proto?.getGuild!=='function'&&typeof proto?.getGuildChannelRowsOnly!=='function')throw Error('No getter');}catch(e){stop();throw e;}}
    function stop(){live=false;for(const f of undo.splice(0).reverse())try{f();}catch(_){}restoreAll();}
    return {start,stop,restoreAll,process,report:()=>`Getter calls: ${calls}\nHidden row changes: ${changes}\nCategory headers omitted from order: ${categoryChanges}\nUnrecognized/unchanged category order: ${orderSkips}\nOrder shapes: ${[...orderShapes].join(' | ')||'none'}\nCached models skipped: ${cached}\nErrors: ${errors}`,get active(){return live;}};
  }
  function stopHide(){if(hideTimer!==null){clearTimeout(hideTimer);hideTimer=null;}hideRuntime?.stop();hideRuntime=null;stopMenus();}
  function activateHide(){if(!alive||!hideEnabled)return true;if(hideRuntime?.active)return true;try{const proto=findProto();if(!proto)throw Error('Open a server first');hideRuntime=createHiding(valenced.patcher,proto,stores(),g=>hideEnabled&&!reveal?currentList()[g]:null);hideRuntime.start();startMenus();hideLast='Active. Reopen or rebuild the server list to apply changes.';return true;}catch(e){hideRuntime?.stop();hideRuntime=null;hideLast='Waiting for a compatible server.';return false;}}
  function scheduleHide(delay=4000,n=15){if(hideTimer!==null)clearTimeout(hideTimer);if(!alive||!hideEnabled)return;hideTimer=setTimeout(()=>{hideTimer=null;if(!activateHide()&&n>0)scheduleHide(4000,n-1);},delay);}
  function toggleHide(v){hideEnabled=v===true;reveal=false;if(hideEnabled){if(!activateHide())scheduleHide();}else{stopHide();hideLast='Off. Reopen the server to restore cached rows.';}return persist();}
  function setReveal(v){reveal=v===true;hideRuntime?.restoreAll();}
  let menuCancel=null;const menuStats={attempts:0,added:0};
  function stopMenus(){try{menuCancel?.();}catch(_){}menuCancel=null;menuHooks=0;}
  function sheetTarget(key,props){if(typeof key!=='string'||!/channel|category/i.test(key)||/message|permission|invite|notification|settings|edit|create|delete|thread/i.test(key)||!obj(props))return null;const id=snow(props.channel?.id)||snow(props.category?.id)||snow(props.channelId)||snow(props.categoryId)||snow(props.channel_id);const rec=id&&channelRecord(id),g=recordGuild(rec),a=account();if(!id||!g||!a||g!==guildNow()||!Number.isInteger(rec?.type)||[1,3,10,11,12].includes(rec.type))return null;return {id,g,a,name:rec.name,kind:rec.type===4?'categories':'channels'};}
  function addMenuRow(tree,t){const R=valenced.react.React,D=valenced.discord.design.Design;const Row=D.ActionSheetRow,Group=Row?.Group;if(!R.isValidElement(tree)||!Row||!Group)return tree;let done=false;const exists=!!currentList()[t.g]?.[t.kind]?.[t.id];const item=R.createElement(Row,{key:'six-qol-hide',label:exists?'Unhide '+(t.kind==='categories'?'Category':'Channel'):'Hide '+(t.kind==='categories'?'Category':'Channel'),onPress:()=>{if(t.a!==account()||!hideEnabled)return;safe(()=>valenced.discord.actions.ActionSheetActionCreators.hideActionSheet());const apply=()=>{if(changeHidden(t.g,t.kind,t.id,t.name,exists,t.a))safe(()=>valenced.discord.actions.ToastActionCreators.open('six-qol-hide',{text:'Saved. Reopen the server if the list is cached.'}));};if(!exists&&t.kind==='categories')valenced.react.ReactNative.Alert.alert('Hide category?', 'Hide this category and its channels locally?', [{text:'Cancel',style:'cancel'},{text:'Hide',onPress:apply}]);else apply();}});
    function walk(node,depth=0){if(depth>24||done)return node;if(Array.isArray(node)){let changed=false;const out=node.map(x=>{const n=walk(x,depth+1);if(n!==x)changed=true;return n});return changed?out:node;}if(!R.isValidElement(node))return node;const typeName=node.type?.displayName||node.type?.name||'';if(node.type===Group||typeName==='ActionSheetRowGroup'){const ch=R.Children.toArray(node.props.children);if(ch.some(x=>x?.key==='six-qol-hide')){done=true;return node;}done=true;return R.cloneElement(node,{},...ch,item);}const old=node.props?.children,next=walk(old,depth+1);return next===old?node:R.cloneElement(node,{},next);}
    const result=walk(tree);if(done)menuStats.added++;return result;}
  function wrapSheet(module,t){if(!module||!hideEnabled||!alive)return module;const R=valenced.react.React,original=module.default;function wrap(fn,depth=0){return function(props){const tree=Reflect.apply(fn,this,[props]);if(!alive||!hideEnabled||account()!==t.a)return tree;try{const actual=sheetTarget('channel',props)||t;if(actual.id!==t.id)return tree;const result=addMenuRow(tree,t);if(result!==tree)return result;const typ=tree?.type;if(depth<2&&typ!==fn&&typeof typ==='function'&&/channel|category/i.test(typ.name||typ.displayName||'')){const Inner=wrap(typ,depth+1);return R.createElement(Inner,{...tree.props,key:tree.key});}return tree;}catch(_){return tree;}};}
    if(typeof original==='function')return {...module,default:wrap(original)};if(typeof original?.type==='function'&&original.$$typeof===Symbol.for('react.memo'))return {...module,default:R.memo(wrap(original.type),original.compare)};return module;}
  function startMenus(){if(menuCancel)return;try{const target=valenced.discord.actions.ActionSheetActionCreators;if(typeof target?.openLazy!=='function')return;menuCancel=valenced.patcher.instead(target,'openLazy',function(args,original){let actual=args;try{const t=hideEnabled&&sheetTarget(args[1],args[2]);if(t&&typeof args[0]?.then==='function'){menuStats.attempts++;actual=[...args];actual[0]=args[0].then(m=>{try{return wrapSheet(m,t);}catch(_){return m;}});}}catch(_){}return Reflect.apply(original,this,actual);});if(typeof menuCancel==='function')menuHooks=1;}catch(_){menuCancel=null;}}

  // UserStore emits changes for profile, presence and other updates, not just account switches.
  function accountChangeListener(getAccount, onSwitch){let previous=getAccount();return ()=>{const next=getAccount();if(next===previous)return;previous=next;onSwitch();};}
  function Settings(){
    const R=valenced.react.React,N=valenced.react.ReactNative,h=R.createElement;
    const [page,setPage]=R.useState(['home']),[query,setQuery]=R.useState(''),[tick,update]=R.useReducer(x=>x+1,0),[busy,setBusy]=R.useState(false),[notice,setNotice]=R.useState('');
    const owner=account(),list=currentList();const [p,g,kind]=page;
    const go=(...v)=>{setQuery('');setNotice('');setPage(v);};
    function back(){if(p==='home')return false;if(p==='strict'||p==='hiding')go('home');else if(p==='servers'||p==='browse')go('hiding');else if(p==='guild')go('servers');else if(p==='items')go('guild',g);else if(p==='pick')go('browse');return true;}
    R.useEffect(()=>{const s=N.BackHandler?.addEventListener?.('hardwareBackPress',back);return()=>s?.remove?.();},[p,g,kind]);
    R.useEffect(()=>{const s=safe(()=>stores().UserStore);const cb=accountChangeListener(account,()=>{go('home');update();});safe(()=>s?.addChangeListener?.(cb));return()=>safe(()=>s?.removeChangeListener?.(cb));},[]);
    const color={fg:'#F2F3F5',sub:'#B5BAC1',border:'#303136',card:'#1C1D20',accent:'#8B95FF',red:'#FA777C'};
    const text=(s,style={})=>h(N.Text,{style:{color:color.fg,fontSize:16,...style}},s);
    const small=s=>text(s,{color:color.sub,fontSize:13,lineHeight:19,marginTop:4});
    const header=s=>text(s,{fontSize:22,fontWeight:'700',marginBottom:6});
    const row=(label,sub,action,right='›',danger=false)=>h(N.Pressable,{key:label,accessibilityRole:'button',onPress:action,style:{flexDirection:'row',alignItems:'center',backgroundColor:color.card,borderRadius:10,padding:14,marginBottom:6}},h(N.View,{style:{flex:1,paddingRight:12}},text(label,{fontWeight:'600',color:danger?color.red:color.fg}),sub?small(sub):null),text(right,{color:danger?color.red:color.sub,fontSize:16}));
    const switchRow=(label,sub,value,fn)=>h(N.View,{key:label,style:{flexDirection:'row',alignItems:'center',backgroundColor:color.card,borderRadius:10,padding:14,marginBottom:6}},h(N.View,{style:{flex:1,paddingRight:12}},text(label,{fontWeight:'600'}),small(sub)),h(N.Switch,{value,disabled:busy,onValueChange:async v=>{setBusy(true);try{await fn(v);update();}finally{setBusy(false);}},accessibilityLabel:label}));
    const input=placeholder=>h(N.TextInput,{value:query,onChangeText:setQuery,placeholder,placeholderTextColor:'#92959B',style:{backgroundColor:color.card,color:color.fg,padding:12,borderRadius:8,marginBottom:12},autoCorrect:false});
    const match=s=>String(s).toLowerCase().includes(query.trim().toLowerCase());
    const count=(v,k)=>Object.keys(v?.[k]??{}).length;
    const confirm=(title,body,fn)=>N.Alert.alert(title,body,[{text:'Cancel',style:'cancel'},{text:'Confirm',onPress:()=>{fn();update();}}]);
    const items=[];if(p!=='home')items.push(row('‹ Back',null,back,''));
    if(p==='home'){items.push(header("Six's QoL"),small('Small improvements to Discord.'),row('Strict Category Collapse',enabled?'Enabled':'Disabled',()=>go('strict')),row('Custom Channel Hiding',hideEnabled?'Enabled':'Disabled',()=>go('hiding')));}
    if(p==='strict'){items.push(header('Strict Category Collapse'),small('Hide activity in collapsed categories. Mentions and the selected channel remain protected.'),switchRow('Enable strict collapse','Existing categories may need one expand/collapse.',enabled,toggle),row('Status / retry',runtime?.active?'Active':last,()=>{if(enabled&&!runtime?.active){stop();if(!activate())schedule();}setNotice(status());update();}));}
    if(p==='hiding'){items.push(header('Custom Channel Hiding'),switchRow('Enable channel hiding','Hide selected channels independently of mute or unread status.',hideEnabled,toggleHide),row('Manage hidden servers',`${Object.keys(list).length} servers with saved hidden items`,()=>go('servers')));if(hideEnabled){items.push(switchRow('Temporarily reveal hidden items','Session only; your selections are kept.',reveal,v=>{setReveal(v);}),row('Hide channels or categories','Browse the last opened server as an alternative to long-press.',()=>go('browse')),row('How to use','Long-press a channel or category and choose Hide. To restore, use Manage hidden servers.',()=>N.Alert.alert('How to use','After hiding or unhiding, switch away and back, or expand/collapse the category. If still cached, restart Discord. No mute or server settings are changed.')),row('Test status',hideRuntime?.active?'Active':'Waiting',()=>{if(!hideRuntime?.active)activateHide();setNotice((hideRuntime?.report()??hideLast)+'\nMenu hook: '+menuHooks+'\nMatched sheets: '+menuStats.attempts+'\nMenu insertions: '+menuStats.added);update();}));}}
    if(p==='servers'){items.push(header('Manage hidden servers'),input('Search servers'));const rows=Object.entries(list).filter(([id,v])=>match(guildName(id)==='Server'?v.name:guildName(id))).sort((a,b)=>a[1].name.localeCompare(b[1].name));if(!rows.length)items.push(small('No matching hidden servers.'));for(const [id,v] of rows)items.push(row(guildName(id)==='Server'?v.name:guildName(id),`${count(v,'categories')} categories · ${count(v,'channels')} channels`,()=>go('guild',id)));}
    if(p==='guild'){const v=list[g];items.push(header(v?.name||'Server'),row('Hidden categories',`${count(v,'categories')} saved`,()=>go('items',g,'categories')),row('Hidden channels',`${count(v,'channels')} saved`,()=>go('items',g,'channels')),row('Restore everything in this server','Remove all saved hiding rules for this server.',()=>confirm('Restore all?','Restore all hidden channels and categories in this server?',()=>{restoreGuild(g,owner);go('servers');}), '↺',true));}
    if(p==='items'){const v=list[g]?.[kind]??{};items.push(header(kind==='categories'?'Hidden categories':'Hidden channels'),input('Search hidden items'));const rows=Object.entries(v).filter(([id,n])=>match(recordName(id,n))).sort((a,b)=>a[1].localeCompare(b[1]));if(!rows.length)items.push(small('No matching hidden items.'));for(const [id,n] of rows)items.push(row(recordName(id,n),kind==='categories'?'Restore category; individually hidden channels stay hidden.':'Restore channel',()=>{changeHidden(g,kind,id,n,true,owner);update();},'Unhide'));}
    if(p==='browse'){const id=guildNow();items.push(header('Hide items in current server'),small(id?guildName(id):'Open a server first.'));if(id){items.push(row('Choose categories','Hide a category and its children.',()=>go('pick',id,'categories')),row('Choose channels','Hide individual channels.',()=>go('pick',id,'channels')));}}
    if(p==='pick'){items.push(header(kind==='categories'?'Choose categories':'Choose channels'),input('Search channels or categories'));const model=safe(()=>stores().ChannelListStore.getGuild(g).guildChannels);const records=new Map();for(const [id,c] of entries(safe(()=>stores().ChannelStore.getMutableGuildChannelsForGuild(g)))){if(snow(id)&&recordGuild(c)===g)records.set(id,c);}for(const [id,c] of entries(model?.categories)){const rec=channelRecord(id);if(rec&&recordGuild(rec)===g)records.set(id,rec);for(const [,r] of entries(c?.channels))if(rowId(r)&&recordGuild(r.record)===g)records.set(rowId(r),r.record);}for(const [,r] of entries(model?.noParentCategory?.channels))if(rowId(r)&&recordGuild(r.record)===g)records.set(rowId(r),r.record);
      const rows=[...records].filter(([id,c])=>Number.isInteger(c.type)&&![1,3,10,11,12].includes(c.type)&&(kind==='categories'?c.type===4:c.type!==4)&&match(c.name)).sort((a,b)=>String(a[1].name).localeCompare(String(b[1].name)));if(!rows.length)items.push(small('No matching items. Open the server and try again.'));for(const [id,c] of rows){const exists=Object.prototype.hasOwnProperty.call(list[g]?.[kind]??{},id);const parent=recordName(snow(c.parent_id)||snow(c.parentId),'Uncategorized');items.push(row(String(c.name||'Unnamed'),kind==='channels'?parent:null,()=>{const apply=()=>{changeHidden(g,kind,id,c.name,exists,owner);update();};if(!exists&&kind==='categories')confirm('Hide category?','Hide all channels within this category?',apply);else apply();},exists?'Unhide':'Hide'));}}
    if(notice)items.push(text(notice,{fontSize:12,lineHeight:18,marginTop:10}));
    return h(N.ScrollView,{key:page.join(':'),keyboardShouldPersistTaps:'handled',contentContainerStyle:{padding:16,paddingBottom:40,gap:8}},...items.map((v,i)=>R.isValidElement(v)?R.cloneElement(v,{key:i}):v));
  }

  exports.default=plugin({jsonStorage:{load:true,default:{strictCategoryCollapse:false,configVersion:19,customChannelHiding:false,hidden:{}}},async start(ctx){
    ctxRef=ctx;alive=true;ready=false;enabled=false;hideEnabled=false;reveal=false;hidden={};
    ctx.cleanup(()=>{alive=false;ready=false;stopHide();stop();ctxRef=null;enabled=false;hideEnabled=false;reveal=false;});
    try{const saved=await ctx.jsonStorage.get();if(!alive||ctxRef!==ctx)return;enabled=[17,18,19].includes(saved?.configVersion)&&saved?.strictCategoryCollapse===true;hideEnabled=[18,19].includes(saved?.configVersion)&&saved?.customChannelHiding===true;hidden=cleanHidden(saved?.hidden);}
    catch(_){last='Could not load preference. Defaulting to off.';}
    if(!alive||ctxRef!==ctx)return;ready=true;if(enabled){last='Enabled — waiting for Discord to initialize.';schedule(4000);}if(hideEnabled)scheduleHide(5500);
  },SettingsComponent:Settings});
  return exports;
})({});
