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
  function voiceOptIns(m){
    if(m?.optInEnabled!==true||!(m.optedInChannels instanceof Set))return null;
    const ids=new Set();for(const v of m.optedInChannels){if(!snow(v))return null;ids.add(v);}return ids;
  }
  function voiceCandidates(m,selected,read,S,includeCached=false){
    const ids=voiceOptIns(m);if(!ids||!selected)return null;
    const current=snow(safe(()=>S.UserStore.getCurrentUser().id));if(!current)return null;
    const connected=new Set([snow(safe(()=>S.SelectedChannelStore.getVoiceChannelId())),snow(safe(()=>S.SelectedVoiceChannelStore.getVoiceChannelId())),snow(safe(()=>S.VoiceStateStore.getVoiceStateForUser(current).channelId)),snow(safe(()=>S.VoiceStateStore.getVoiceStateForUser(current).channel_id))].filter(Boolean));
    const normal=entries(m.categories),synthetic=m.voiceChannelsCategory;
    const excluded=new Set([m.noParentCategory,m.recentsCategory,m.favoritesCategory,synthetic,m.guildActionSection,m.channelNoticeSection]);
    const out=new Map();let selectedCount=0,unselectedCount=0,protectedCount=0;
    const cats=normal.filter(([id,cat])=>snow(id)&&obj(cat)&&!excluded.has(cat)&&cat.isCollapsed===true);
    if(obj(synthetic)&&!normal.some(([,cat])=>cat===synthetic)&&![m.noParentCategory,m.recentsCategory,m.favoritesCategory].includes(synthetic))cats.push([null,synthetic]);
    for(const [catId,cat] of cats){
      if(typeof cat.getShownChannelIds!=='function'||(!includeCached&&cat.shownChannelIds!==null))continue;
      for(const [key,row] of entries(cat.channels)){
        const id=rowId(row),parent=parentId(row);
        if(!id||id!==snow(key)||row.category!==cat||![2,13].includes(row.record?.type)||(catId&&parent!==catId)||!writable(row,'renderLevel'))continue;
        if(ids.has(id)||(parent&&ids.has(parent))){selectedCount++;continue;}
        unselectedCount++;
        let protect=id===selected||connected.has(id);
        try{const threads=row.threadIds==null?[]:Array.isArray(row.threadIds)||row.threadIds instanceof Set?[...row.threadIds]:null;protect=protect||read.getMentionCount(id)!==0||!threads||(row.threadCount!=null&&(!Number.isInteger(row.threadCount)||row.threadCount<0||row.threadCount>threads.length))||threads.some(t=>!snow(t)||t===selected||read.getMentionCount(t)!==0);}catch(_){protect=true;}
        if(protect){protectedCount++;continue;}
        out.set(row,{id,parent,cat,synthetic:cat===synthetic});
      }
    }return {out,selectedCount,unselectedCount,protectedCount};
  }
  // The presentation cache can outlive a render-level change. Only inspect exact
  // snowflake membership in a recognized list; never guess at unknown row shapes.
  function shownContains(cat,id){const v=cat?.shownChannelIds;return !!id&&(Array.isArray(v)?v.includes(id):v instanceof Set?v.has(id):false);}
  function createVoiceTracker(){
    const tracked=new Map();let changed=0,restored=0,skipped=0,normal=0,synthetic=0,selected=0,unselected=0,protectedCount=0,cachedCandidates=0,cachedRepairs=0,cachedSkips=0,staleShown=0;
    function restore(row,rec){try{if(row.category===rec.cat&&rowId(row)===rec.id&&parentId(row)===rec.parent&&row.renderLevel===1&&writable(row,'renderLevel')){row.renderLevel=rec.level;restored++;}}catch(_){}tracked.delete(row);}
    function clear(){for(const [r,rec] of tracked)restore(r,rec);}
    // Inspect cached rows without modifying them. Only request the same guarded cache
    // reset already used for late unread activity if a voice visibility change is needed.
    function pending(m,selectedChannel,read,S,allow,manual,fresh){
      const cats=new Set([...entries(m.categories).map(([,cat])=>cat),m.voiceChannelsCategory]);
      const cached=cat=>!fresh||cat.shownChannelIds!==null;
      if(fresh&&![...cats].some(cat=>obj(cat)&&typeof cat.getShownChannelIds==='function'&&cat.shownChannelIds!==null))return null;
      const candidates=allow?voiceCandidates(m,selectedChannel,read,S,true):null;
      const out=candidates?.out;let stale=null;
      for(const [r,rec] of tracked){
        if(!cats.has(rec.cat)||!cached(rec.cat)||r.renderLevel!==1||!writable(r,'renderLevel'))continue;
        if(!out?.has(r)||manual(rec.id,rec.parent)){cachedCandidates++;return {row:r,stale:false};}
        if(shownContains(rec.cat,rec.id)){staleShown++;if(!stale)stale=r;}
      }
      if(out)for(const [r,info] of out){
        if(!cached(info.cat)||manual(info.id,info.parent)||![2,3,4].includes(r.renderLevel))continue;
        // Native updates can overwrite a tracked row's level; reapply on the next fresh pass.
        if(!tracked.has(r)&&tracked.size>=2048)continue;
        cachedCandidates++;return {row:r,stale:false};
      }
      if(stale){cachedCandidates++;return {row:stale,stale:true};}
      return null;
    }
    function cacheResult(ok){if(ok)cachedRepairs++;else cachedSkips++;}
    function process(m,selectedChannel,read,S,allow,before,manual){
      if(!allow){clear();return;}
      const present=new Set([...entries(m.categories).map(([,c])=>c),m.voiceChannelsCategory].filter(obj));
      const presentRows=new Set([...present].flatMap(cat=>entries(cat.channels).map(([,r])=>r)));
      for(const [row,rec] of tracked)if(!present.has(rec.cat)||!presentRows.has(row))restore(row,rec);
      const candidates=voiceCandidates(m,selectedChannel,read,S);if(!candidates){skipped++;const cats=new Set([...entries(m.categories).map(([,cat])=>cat),m.voiceChannelsCategory]);for(const [r,rec] of tracked)if(cats.has(rec.cat)&&rec.cat.shownChannelIds===null)restore(r,rec);return;}
      selected=candidates.selectedCount;unselected=candidates.unselectedCount;protectedCount=candidates.protectedCount;
      const {out}=candidates;
      // Only restore rows of categories whose presentation cache is still fresh.
      const cats=new Set([...entries(m.categories).map(([,cat])=>cat),m.voiceChannelsCategory]);
      for(const [r,rec] of tracked){if(!cats.has(rec.cat)||rec.cat.shownChannelIds!==null)continue;if(!out.has(r)||manual(rec.id,rec.parent)){restore(r,rec);}else if(r.renderLevel!==1)tracked.delete(r);}
      for(const [r,info] of out){if(manual(info.id,info.parent)||tracked.has(r)||![2,3,4].includes(r.renderLevel)||tracked.size>=2048)continue;
        before(r);const level=r.renderLevel;if(![2,3,4].includes(level))continue;
        r.renderLevel=1;tracked.set(r,{...info,level});changed++;if(info.synthetic)synthetic++;else normal++;
      }
    }
    function report(){return ['Voice preview changes: '+changed,'Normal collapsed voice changes: '+normal,'Synthetic voice changes: '+synthetic,'Voice rows restored: '+restored,'Voice opt-in model skips: '+skipped,'Selected voice rows preserved (last fresh read): '+selected,'Unselected voice candidates (last fresh read): '+unselected,'Protected voice candidates (last fresh read): '+protectedCount,'Cached voice candidates: '+cachedCandidates,'Cached voice repairs: '+cachedRepairs,'Cached voice repair skips: '+cachedSkips,'Tracked hidden voice IDs still in shown cache: '+staleShown].join('\n');}
    return {process,clear,release(row){const rec=tracked.get(row);if(rec)restore(row,rec);},report,pending,cacheResult,revision:()=>changed+restored};
  }
  // One native wrapper per method. Independent subscribers cannot unpatch each other.
  const listHooks=new WeakMap();
  function subscribeList(patcher,proto,key,priority,fn){
    let methods=listHooks.get(proto);if(!methods){methods=new Map();listHooks.set(proto,methods);}
    let entry=methods.get(key);
    if(!entry){entry={subscribers:new Set(),cancel:null};const e=entry;
      const cancel=patcher.instead(proto,key,function(args,original){const result=Reflect.apply(original,this,args);for(const item of [...e.subscribers].sort((a,b)=>a.priority-b.priority))if(e.subscribers.has(item))try{item.fn(result,args);}catch(_){}return result;});
      if(typeof cancel!=='function')throw Error('List hook cleanup unavailable');entry.cancel=cancel;methods.set(key,entry);
    }
    const item={priority,fn};entry.subscribers.add(item);let done=false;
    return ()=>{if(done)return;done=true;entry.subscribers.delete(item);if(!entry.subscribers.size){try{entry.cancel();}finally{methods.delete(key);}}};
  }
  function createTrial(c,target,patcher,proto){
    let active=true;const undo=[], touched=new WeakMap(), tracked=new Set(), seen=new WeakSet();
    const voice=createVoiceTracker();
    let categoryProto=Object.getPrototypeOf(target.cat),owner=null,voiceGuild=null,needsValidation=false,failures=0,pauseUntil=0,lastError='none';
    function noteError(e){stats.errors++;lastError=String(e?.name||'Error').slice(0,40);}
    function clearFailure(){failures=0;pauseUntil=0;}
    const weak=typeof WeakRef==='function';
    const deref=rec=>weak?rec.ref.deref():rec.ref;
    const stats={calls:0,guildCalls:0,models:0,targetCalls:0,expanded:0,cached:0,unknown:0,protected:0,changed:0,restored:0,errors:0,capped:0,transitions:0,switches:0,readFailures:0,paused:0,revalidated:0,lateRepairs:0,lateSkips:0,lateCandidates:0,selectedProtected:0,mentionsProtected:0,metadataProtected:0,staleShown:0,staleThrottle:0};
    const shapes=new Set(),cacheAttempts=new WeakMap(),lastCacheRepair=new WeakMap();
    let lastPass='No current-server pass yet';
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
      // Read live stores on every pass. During account/server transitions, leave native rows alone.
      const S=safe(stores);
      const nextOwner=snow(safe(()=>S.UserStore.getCurrentUser().id));
      if(!nextOwner){stats.transitions++;return;}
      if(owner!==null&&nextOwner!==owner){voice.clear();for(const rec of tracked){const row=deref(rec);if(row)restore(row,rec);else tracked.delete(rec);}stats.switches++;needsValidation=true;clearFailure();}
      owner=nextOwner;
      if(Date.now()<pauseUntil){stats.paused++;return;}
      const model=result?.guildChannels??result;
      if(!obj(model?.categories)){stats.unknown++;return;}
      const guild=snow(model.id)||snow(args?.[0]);
      const current=snow(safe(()=>S.SelectedGuildStore.getGuildId()))||snow(safe(()=>S.SelectedGuildStore.getLastSelectedGuildId()));
      if(!guild||guild!==current){lastPass='Getter read a non-current model';return;}
      if(voiceGuild!==null&&voiceGuild!==guild)voice.clear();voiceGuild=guild;
      stats.guildCalls++;
      if(!seen.has(model)){seen.add(model);stats.models++;}
      const selected=snow(safe(()=>S.SelectedChannelStore.getChannelId()));
      const read=safe(()=>S.ReadStateStore);
      if(!selected||typeof read?.getMentionCount!=='function'){stats.transitions++;lastPass='Waiting for selection or mention store';return;}
      const slots=['rows','sections','allChannelsById'];
      const excluded=new Set([model.noParentCategory,model.recentsCategory,model.favoritesCategory,model.voiceChannelsCategory,model.guildActionSection,model.channelNoticeSection]);
      let fresh=slots.every(k=>Object.prototype.hasOwnProperty.call(model,k)&&model[k]===null),lateReset=false;
      const categories=entries(model.categories);
      if(fresh){const present=new Set(categories.flatMap(([,cat])=>entries(cat?.channels).map(([,r])=>r)));
        for(const rec of tracked){const row=deref(rec);if(!row)tracked.delete(rec);else if(rec.guild===guild&&!present.has(row))restore(row,rec);}}
      // Revalidate the native category type only on a verified fresh model after an account switch.
      if(needsValidation||!categories.some(([id,cat])=>snow(id)&&obj(cat)&&!excluded.has(cat)&&Object.getPrototypeOf(cat)===categoryProto)){
        if(!fresh){stats.cached++;return;}
        const verified=choose({model});if(!verified){stats.unknown++;return;}
        categoryProto=Object.getPrototypeOf(verified.cat);needsValidation=false;stats.revalidated++;
      }
      // Native unread updates can reuse a previously built presentation cache. Repair it only
      // when a confirmed row needs a visibility change; do not emit or poll from a getter.
      // Preserve all existing fail-open mention/selection/thread safeguards.
      const isNormal=(id,cat)=>snow(id)&&obj(cat)&&Object.getPrototypeOf(cat)===categoryProto&&!excluded.has(cat)&&typeof cat.isCollapsed==='boolean'&&typeof cat.getShownChannelIds==='function';
      function protectTouched(row){try{const id=rowId(row),threads=row.threadIds==null?[]:[...row.threadIds];return !id||id===selected||read.getMentionCount(id)!==0||!Number.isInteger(row.threadCount)||row.threadCount<0||row.threadCount>threads.length||threads.some(t=>!snow(t)||t===selected||read.getMentionCount(t)!==0);}catch(e){stats.readFailures++;noteError(e);return true;}}
      const list=hideEnabled&&!reveal?currentList()[guild]:null;
      const manual=(id,parent)=>!!(list&&(Object.prototype.hasOwnProperty.call(list.channels,id)||(parent&&Object.prototype.hasOwnProperty.call(list.categories,parent))));
      let candidate=null,voiceCandidate=null,staleCandidate=false;
      const pass={collapsed:0,ordinary4:0,tracked3Shown:0,voiceCached:0};
      try{voiceCandidate=voice.pending(model,selected,read,S,voicePreviewEnabled,manual,fresh);if(voiceCandidate)pass.voiceCached++;}catch(e){noteError(e);}
      for(const [id,cat] of categories){
        if(!isNormal(id,cat))continue;
        if(cat.isCollapsed===true)pass.collapsed++;
        if(fresh&&cat.shownChannelIds===null)continue;
        for(const [key,row] of entries(cat.channels)){
          if(!obj(row)||row.category!==cat||parentId(row)!==id||rowId(row)!==snow(key))continue;
          const rec=touched.get(row);
          if(rec&&row.renderLevel===3&&writable(row,'renderLevel')&&(cat.isCollapsed!==true||protectTouched(row))){candidate=row;staleCandidate=false;break;}
          if(cat.isCollapsed!==true)continue;
          if(rec&&row.renderLevel===3&&writable(row,'renderLevel')&&!manual(rowId(row),id)&&shownContains(cat,rowId(row))&&!protectTouched(row)){
            pass.tracked3Shown++;stats.staleShown++;if(!candidate){candidate=row;staleCandidate=true;}continue;
          }
          if(row.renderLevel!==4)continue;
          try{if(eligible(row,selected,read)){pass.ordinary4++;candidate=row;staleCandidate=false;break;}}catch(e){stats.readFailures++;noteError(e);}
        }
        if(candidate&&!staleCandidate)break;
      }
      if(voiceCandidate&&(!candidate||(staleCandidate&&!voiceCandidate.stale))){candidate=voiceCandidate.row;staleCandidate=voiceCandidate.stale;}
      lastPass='Collapsed categories inspected: '+pass.collapsed+'; cached unread candidates: '+pass.ordinary4+'; tracked hidden IDs still shown: '+pass.tracked3Shown+'; cached voice candidate: '+pass.voiceCached;
      if(candidate){
        stats.lateCandidates++;
        // Limit repeated attempts on a model if its native presentation cache is incompatible.
        // Weak keys prevent retaining server models after navigation.
        const prev=cacheAttempts.get(model),now=Date.now();
        if(staleCandidate&&lastCacheRepair.has(model)&&now-lastCacheRepair.get(model)<3000){stats.staleThrottle++;stats.lateSkips++;}
        else if(prev&&prev.row===candidate&&now-prev.at<1000){stats.lateSkips++;}
        else if(snow(safe(()=>S.SelectedGuildStore.getGuildId()))===guild&&snow(safe(()=>S.UserStore.getCurrentUser().id))===nextOwner){
          cacheAttempts.set(model,{row:candidate,at:now});
          const error=resetCollapseCaches(model,guild);
          if(error){stats.lateSkips++;lastError=error;}
          else{cacheAttempts.delete(model);lastCacheRepair.set(model,now);stats.lateRepairs++;fresh=true;lateReset=true;}
        }else stats.lateSkips++;
      }else cacheAttempts.delete(model);
      if(voiceCandidate)voice.cacheResult(lateReset);
      if(fresh){try{
        voice.process(model,selected,read,S,voicePreviewEnabled,row=>{const rec=touched.get(row);if(rec)restore(row,rec);},manual);
      }catch(e){noteError(e);}}
      for(const [catId,cat] of categories){
        if(!snow(catId)||!obj(cat)||Object.getPrototypeOf(cat)!==categoryProto||excluded.has(cat)||typeof cat.isCollapsed!=='boolean'||typeof cat.getShownChannelIds!=='function')continue;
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
              if(protectTouched(row))restore(row,rec);
              continue;
            }
          }
          if(manual(rowId(row),catId))continue;
          if(row.renderLevel!==4)continue;
          // One unavailable mention lookup must not abort the other rows or detach the hook.
          let canHide=false;try{canHide=eligible(row,selected,read);}catch(e){stats.readFailures++;noteError(e);}
          if(!canHide){stats.protected++;try{const id=rowId(row);if(id===selected||(row.threadIds!=null&&[...row.threadIds].includes(selected)))stats.selectedProtected++;else if(read.getMentionCount(id)>0||(row.threadIds!=null&&[...row.threadIds].some(t=>snow(t)&&read.getMentionCount(t)>0)))stats.mentionsProtected++;else stats.metadataProtected++;}catch(_){stats.metadataProtected++;}continue;}
          makeRoom();
          const entry={ref:weak?new WeakRef(row):row,id:rowId(row),parent:catId,guild};
          row.renderLevel=3;touched.set(row,entry);tracked.add(entry);stats.changed++;
        }
      }
      // Manual hiding runs after this pass in the shared native wrapper.
    }
    function start(){
      try{for(const key of ['getGuild','getGuildChannelRowsOnly']){
        if(typeof proto?.[key]!=='function')continue;
        const cancel=subscribeList(patcher,proto,key,10,(result,args)=>{if(active)try{process(result,args);if(Date.now()>=pauseUntil)clearFailure();}catch(e){noteError(e);failures++;if(failures>=3){pauseUntil=Date.now()+Math.min(15000,2000*Math.pow(2,Math.min(3,failures-3)));}}});
        if(typeof cancel!=='function')throw Error('No unpatch callback for '+key);undo.push(cancel);
      }if(!undo.length)throw Error('No compatible guild-list getter.');}catch(e){stop();throw e;}
    }
    function stop(){active=false;voice.clear();for(const cancel of undo.splice(0).reverse())try{cancel();}catch(_){stats.errors++;}
      for(const rec of tracked)try{const row=deref(rec);if(row)restore(row,rec);}catch(_){stats.errors++;}tracked.clear();}
    function report(){return ['Strict collapse '+(active?'active':'stopped'),'Getter calls: '+stats.calls,'Current-server reads: '+stats.guildCalls,'Distinct models: '+stats.models,'Category reads: '+stats.targetCalls,'Expanded reads: '+stats.expanded,'Skipped cached reads: '+stats.cached,'Cached visibility candidates: '+stats.lateCandidates,'Targeted cached-list repairs: '+stats.lateRepairs,'Cached repair skips: '+stats.lateSkips,'Tracked hidden text IDs still in shown cache: '+stats.staleShown,'Stale cache repair throttle skips: '+stats.staleThrottle,'Last pass: '+lastPass,'Selected-channel exceptions: '+stats.selectedProtected,'Mention exceptions: '+stats.mentionsProtected,'Other safety exceptions: '+stats.metadataProtected,'Unknown reads: '+stats.unknown,'Protected/skipped: '+stats.protected,'Levels changed: '+stats.changed,'Levels restored: '+stats.restored,'Tracking evictions: '+stats.capped,'Account changes: '+stats.switches,'Transition skips: '+stats.transitions,'Category type revalidations: '+stats.revalidated,'Mention lookup failures: '+stats.readFailures,'Temporary backoff skips: '+stats.paused,'Retry backoff: '+Math.max(0,Math.ceil((pauseUntil-Date.now())/1000))+'s','Errors: '+stats.errors,'Last error type: '+lastError,'Cache shapes: '+([...shapes].join(' | ')||'none')].join('\n');}
    return {start,stop,report:()=>report()+'\n'+voice.report(),stats,revision:()=>stats.changed+stats.restored+stats.lateRepairs+voice.revision(),releaseRow(row){const rec=touched.get(row);if(rec)restore(row,rec);voice.release(row);},clearVoice:voice.clear,voiceReport:voice.report,get active(){return active;}};
  }
  function findProto(){const f=valenced.modules.finders;const filter=f.filters.createFilterGenerator(function([],id,exp){return !valenced.modules.metro.isModuleExportBad(exp)&&typeof exp?.default==='function'&&typeof exp.default.prototype?.getGuild==='function'&&typeof exp.default.prototype?.getGuildChannelRowsOnly==='function';},()=> 'itstriplesix.six-qol.fresh-model.v17',f.filters.FilterScopes.Initialized)();return f.lookupModule(filter,{initialize:false,returnNamespace:true})[0]?.default?.prototype;}
  let runtime=null,ctxRef=null,enabled=false,ready=false,alive=false,timer=null,last='Off — enable after opening a server.',saveQueue=Promise.resolve();
  let collapseWatch=null,collapseUserStore=null,collapseListener=null,collapseIdentity=null,collapsePending=false,collapseSince=0,collapseRebinds=0,collapseRefreshes=0,collapseRefreshSkips=0,collapseRefreshNote='No account refresh requested';
  let auditTimer=null,auditBindings=[],auditRunning=false,auditRuntime=null,auditRevision=0,auditEvents=0,auditReads=0,auditNotifications=0,auditSkips=0,auditLast='No audit yet',auditSelection=null,auditEntry=null,auditTarget=null,auditRetries=0,entryRefreshes=0,entrySkips=0;
  function entryKey(owner,g){return owner&&g?owner+':'+g:null;}
  function syncEntryTarget(){const S=safe(stores),key=entryKey(snow(safe(()=>S.UserStore.getCurrentUser().id)),snow(safe(()=>S.SelectedGuildStore.getGuildId())));if(key!==auditTarget){auditTarget=key;auditEntry=null;auditRetries=0;}return key;}
  function retryEntry(){if(!alive||!enabled||!runtime?.active||!auditTarget||auditEntry===auditTarget||auditTimer!==null||auditRetries>=4)return;const delays=[250,500,1000,2000];auditTimer=setTimeout(auditCurrent,delays[auditRetries++]);}
  function clearAudit(){if(auditTimer!==null){clearTimeout(auditTimer);auditTimer=null;}for(const [store,fn] of auditBindings.splice(0))try{store.removeChangeListener(fn);}catch(_){}auditSelection=null;auditRuntime=null;auditRevision=0;auditEntry=null;auditTarget=null;auditRetries=0;}
  function auditCurrent(){
    auditTimer=null;if(!alive||!enabled||collapsePending||!runtime?.active||auditRunning)return;
    const target=syncEntryTarget();
    const identity=collapseSnapshot(),S=identity.S,g=snow(safe(()=>S.SelectedGuildStore.getGuildId())),id=snow(safe(()=>S.SelectedChannelStore.getChannelId()));
    const rec=id&&safe(()=>S.ChannelStore.getChannel(id));
    if(!identity.owner||!g||!id||!sameCollapseIdentity(identity,collapseIdentity)||(snow(rec?.guild_id)||snow(rec?.guildId))!==g){auditSkips++;auditLast='Waiting for selected server/channel';retryEntry();return;}
    const rt=runtime,before=auditRuntime===rt?auditRevision:rt.revision();auditRunning=true;
    try{auditReads++;
      // The first usable list on entry may already be cached, or a UI getter may
      // have changed levels before the audit. Notify once even in that case.
      if(target&&auditEntry!==target){const c=getContext(S);if(refreshCollapse(c,identity,true)){auditEntry=target;auditRetries=0;auditRuntime=rt;auditRevision=rt.revision();auditLast='Entry list refreshed';return;}}
      else S.ChannelListStore.getGuild(g);
      auditRuntime=rt;auditRevision=rt.revision();
      if(rt===runtime&&auditRevision!==before&&sameCollapseIdentity(identity,collapseSnapshot())&&snow(safe(()=>S.SelectedGuildStore.getGuildId()))===g&&typeof S.ChannelListStore.emitChange==='function'){
        S.ChannelListStore.emitChange();auditNotifications++;auditLast='Visibility changed; list notified';
      }else auditLast='No new visibility change';
    }catch(_){auditSkips++;auditLast='Audit unavailable';}finally{auditRunning=false;retryEntry();}
  }
  function requestAudit(){if(!alive||!enabled||auditRunning)return;syncEntryTarget();auditEvents++;if(auditTimer===null){auditRetries=0;auditTimer=setTimeout(auditCurrent,250);}}
  function bindAudit(S){
    const next=[...new Set([S?.SelectedGuildStore,S?.SelectedChannelStore,S?.ChannelListStore,S?.ReadStateStore,S?.VoiceStateStore,S?.SelectedVoiceChannelStore].filter(x=>typeof x?.addChangeListener==='function'&&typeof x?.removeChangeListener==='function'))];
    if(next.length===auditBindings.length&&next.every(x=>auditBindings.some(([store])=>x===store)))return;
    clearAudit();for(const store of next)try{const fn=()=>requestAudit();store.addChangeListener(fn);auditBindings.push([store,fn]);}catch(_){}
  }
  function cancelTimer(){if(timer!==null){clearTimeout(timer);timer=null;}}
  function detachCollapse(){if(runtime){runtime.stop();runtime=null;}}
  function stop(){cancelTimer();clearAudit();detachCollapse();if(collapseWatch!==null){clearInterval(collapseWatch);collapseWatch=null;}if(collapseListener){try{collapseUserStore?.removeChangeListener(collapseListener);}catch(_){}collapseListener=null;}collapseUserStore=null;collapseIdentity=null;collapsePending=false;}
  function collapseSnapshot(){const S=safe(stores);return {S,owner:snow(safe(()=>S.UserStore.getCurrentUser().id)),user:S?.UserStore,list:S?.ChannelListStore,read:S?.ReadStateStore,selected:S?.SelectedChannelStore,guild:S?.SelectedGuildStore};}
  function sameCollapseIdentity(a,b){return !!a&&!!b&&['owner','user','list','read','selected','guild'].every(k=>a[k]===b[k]);}
  function actualCollapseProto(S){const p=methodOwner(S.ChannelListStore,'getGuild');const q=methodOwner(S.ChannelListStore,'getGuildChannelRowsOnly');return p&&p===q?p:findProto();}
  // Reset only recognized local presentation caches, not Discord's channel/relationship preferences.
  function resetCollapseCaches(m,g){
    const plan=[],seen=new Set(),plain=v=>obj(v)&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null||Object.getPrototypeOf(v)?.constructor?.name==='Object');
    function add(o,k,ok){const d=Object.getOwnPropertyDescriptor(o,k);if(!d||!('value'in d)||!d.writable||!ok(d.value))return false;plan.push([o,k,d.value]);return true;}
    if((snow(m.id)&&m.id!==g)||!add(m,'rows',v=>v===null||Array.isArray(v))||!add(m,'sections',v=>v===null||Array.isArray(v)||plain(v))||!add(m,'allChannelsById',v=>v===null||v instanceof Map||plain(v))){return 'Unsupported list cache shape';}
    for(const cat of [...entries(m.categories).map(([,v])=>v),m.noParentCategory,m.recentsCategory,m.favoritesCategory,m.voiceChannelsCategory,m.guildActionSection,m.channelNoticeSection]){if(!obj(cat)||seen.has(cat)||typeof cat.getShownChannelIds!=='function')continue;seen.add(cat);if(!add(cat,'shownChannelIds',v=>v===null||Array.isArray(v)||v instanceof Set)){return 'Unsupported category cache shape';}}
    if(!seen.size)return 'No recognized category caches';
    const applied=[];try{for(const [o,k,v] of plan){if(v===null)continue;o[k]=null;if(o[k]!==null)throw Error('Cache reset rejected');applied.push([o,k,v]);}}
    catch(_){for(const [o,k,v] of applied.reverse())try{if(o[k]===null)o[k]=v;}catch(_){}return 'Cache reset rejected';}
    return null;
  }
  function refreshCollapse(c,identity,entry=false){
    const S=identity.S,m=c.model,g=c.guild,owner=identity.owner;
    if(!sameCollapseIdentity(identity,collapseSnapshot())||snow(safe(()=>S.SelectedGuildStore.getGuildId()))!==g||!owner||!obj(m?.categories)||typeof S.ChannelListStore?.emitChange!=='function'){if(entry)entrySkips++;else collapseRefreshSkips++;collapseRefreshNote='Current server or list notification not ready';return false;}
    const rec=safe(()=>S.ChannelStore.getChannel(c.selected));if(!rec||(snow(rec.guild_id)||snow(rec.guildId))!==g){if(entry)entrySkips++;else collapseRefreshSkips++;collapseRefreshNote='Waiting for current-account channel';return false;}
    const resetError=resetCollapseCaches(m,g);if(resetError){if(entry)entrySkips++;else collapseRefreshSkips++;collapseRefreshNote=resetError;return false;}
    // The next getter runs the normal collapse and custom hiding hooks before notifying the list.
    try{S.ChannelListStore.getGuild(g);S.ChannelListStore.emitChange();if(entry)entryRefreshes++;else collapseRefreshes++;collapseRefreshNote='Current-server list refreshed';return true;}catch(_){if(entry)entrySkips++;else collapseRefreshSkips++;collapseRefreshNote='List notification failed';return false;}
  }
  function observeCollapse(){
    if(!alive||!enabled)return;
    const now=collapseSnapshot();
    bindAudit(now.S);
    syncEntryTarget();
    // Use the existing session observer as a navigation fallback where a store
    // does not expose listeners. No repeated list reads while selection is stable.
    const selection=[now.owner,snow(safe(()=>now.S.SelectedGuildStore.getGuildId())),snow(safe(()=>now.S.SelectedChannelStore.getChannelId()))].join(':');
    if(auditSelection!==null&&auditSelection!==selection)requestAudit();auditSelection=selection;
    if(now.user!==collapseUserStore){if(collapseListener)try{collapseUserStore?.removeChangeListener(collapseListener);}catch(_){}collapseListener=null;collapseUserStore=now.user;if(typeof now.user?.addChangeListener==='function'&&typeof now.user?.removeChangeListener==='function'){const listener=()=>{try{observeCollapse();}catch(_){}};try{now.user.addChangeListener(listener);collapseListener=listener;}catch(_){}}}
    if(!sameCollapseIdentity(now,collapseIdentity)){
      const hadIdentity=collapseIdentity!==null;collapseIdentity=now;
      if(hadIdentity){detachCollapse();collapsePending=true;collapseSince=Date.now();collapseRebinds++;last='Account/session changed — reattaching collapse';schedule(750);}
    }
  }
  function watchCollapse(){if(collapseWatch!==null)return;observeCollapse();collapseWatch=setInterval(()=>{try{observeCollapse();if(enabled&&alive&&!runtime?.active&&timer===null)schedule(750);}catch(_){}},1500);}
  function activate(){
    if(!alive||!enabled)return true;
    watchCollapse();observeCollapse();
    if(runtime?.active&&!collapsePending)return true;
    const identity=collapseSnapshot();
    if(!identity.owner||!identity.S||!identity.list||!sameCollapseIdentity(identity,collapseIdentity)||(collapsePending&&Date.now()-collapseSince<650))return false;
    try{const c=getContext(identity.S),t=choose(c);if(!t)throw Error('No verified native category in the selected server.');
      if(collapsePending){const rec=safe(()=>identity.S.ChannelStore.getChannel(c.selected));if(snow(safe(()=>identity.S.SelectedGuildStore.getGuildId()))!==c.guild||(snow(rec?.guild_id)||snow(rec?.guildId))!==c.guild){last='Account changed — waiting for a server channel';return false;}}
      const proto=actualCollapseProto(identity.S);if(!proto)throw Error('Native guild-list module unavailable.');
      if(!runtime?.active){detachCollapse();const next=createTrial(c,t,valenced.patcher,proto);next.start();runtime=next;auditRuntime=next;auditRevision=next.revision();}
      const recovery=collapsePending,target=syncEntryTarget();
      // Newly attached hooks must also repair the first already-rendered server.
      // Suppress recursive store notifications during this one scoped refresh.
      let refreshed=false;
      if(recovery||target&&auditEntry!==target){auditRunning=true;try{refreshed=refreshCollapse(c,identity,!recovery);if(refreshed&&target){auditEntry=target;auditRetries=0;}}finally{auditRunning=false;}}
      collapsePending=false;auditRuntime=runtime;auditRevision=runtime.revision();
      last=recovery?(refreshed?'Account switch recovered and list refreshed.':'Account switch recovered; waiting for list refresh.'):refreshed?'Active — current server refreshed.':'Active — waiting for first server refresh.';
      if(target&&auditEntry!==target)requestAudit();
      return true;
    }catch(e){last='Waiting for a compatible server: '+(e?.message||'API unavailable');return false;}
  }
  function schedule(delay=2000){cancelTimer();if(!alive||!enabled)return;timer=setTimeout(()=>{timer=null;if(!activate())schedule(Math.min(2000,Math.max(750,delay*2)));},delay);}
  function repairCollapse(){if(!alive||!enabled)return;detachCollapse();collapsePending=true;collapseSince=Date.now()-650;observeCollapse();if(!activate())schedule(750);}
  function status(){return (runtime?runtime.report():last)+'\nSession reattachments requested: '+collapseRebinds+'\nAccount list refreshes: '+collapseRefreshes+'\nRefresh skips: '+collapseRefreshSkips+'\nRefresh status: '+collapseRefreshNote+'\nRecovery pending: '+collapsePending+'\nNative update listeners: '+auditBindings.length+'\nUpdate events: '+auditEvents+'\nDeferred current-server audits: '+auditReads+'\nAudit list notifications: '+auditNotifications+'\nAudit skips: '+auditSkips+'\nLast audit: '+auditLast+'\nStartup/server-entry refreshes: '+entryRefreshes+'\nEntry refresh skips: '+entrySkips+'\nEntry refresh pending: '+Boolean(auditTarget&&auditEntry!==auditTarget);}
  let voicePreviewEnabled=true;
  async function toggleVoicePreview(v){if(!ready||!alive)return;voicePreviewEnabled=v===true;await persist();if(enabled&&alive)repairCollapse();}
  function voicePreviewReport(){try{
    const {model:m}=getContext(stores());
    const fields=o=>obj(o)?Object.keys(o).filter(k=>/^[A-Za-z_$][\w$]*$/.test(k)&&/voice|active|preview|row|shown|opt|collaps|render|member|participant|connect|state/i.test(k)).slice(0,16).join(', ')||'none':'none';
    const categories=entries(m.categories).filter(([id,cat])=>snow(id)&&obj(cat)&&cat.isCollapsed===true);
    const voiceRows=cat=>entries(cat?.channels).map(([,r])=>r).filter(r=>[2,13].includes(r?.record?.type));
    const levelSummary=rs=>{const counts={};for(const r of rs){const l=Number.isInteger(r?.renderLevel)?String(r.renderLevel):'unknown';counts[l]=(counts[l]??0)+1;}return JSON.stringify(counts);};
    const normal=categories.flatMap(([,cat])=>voiceRows(cat));const synthetic=voiceRows(m.voiceChannelsCategory);
    const sample=categories.find(([,cat])=>voiceRows(cat).length)?.[1];
    const selected=m.optedInChannels,kind=selected instanceof Map?'Map':selected instanceof Set?'Set':Array.isArray(selected)?'Array':obj(selected)?'object':typeof selected;
    const cached=Array.isArray(m.rows)?m.rows:[];const shapes=new Set();
    for(const r of cached.slice(0,500)){if(!obj(r))continue;const keys=fields(r);if(keys!=='none'&&shapes.size<5)shapes.add(keys);}
    return ['Voice preview diagnostic (read-only)','Opt-in enabled: '+String(m.optInEnabled===true),'Opt-in collection: '+kind,'Collapsed categories: '+categories.length,'Voice rows in collapsed categories: '+normal.length,'Normal voice render levels: '+levelSummary(normal),'Synthetic voice rows: '+synthetic.length,'Synthetic voice render levels: '+levelSummary(synthetic),'Category fields: '+fields(sample),'Voice row fields: '+fields(normal[0]??synthetic[0]),'Model fields: '+fields(m),'Cached row count: '+cached.length,'Cached row shapes: '+([...shapes].join(' | ')||'none'),runtime?.voiceReport()??'Voice filter not active'].join('\n');
  }catch(_){return 'Voice preview model unavailable. Open the affected server and try again.';}}

  async function toggle(value){
    if(!alive||!ready||!ctxRef)return;
    enabled=value===true;
    if(enabled){if(!activate())schedule();}else{stop();last='Off. Reopen the server if the display is still cached.';try{const identity=collapseSnapshot(),c=getContext(identity.S);if(snow(safe(()=>identity.S.SelectedGuildStore.getGuildId()))===c.guild)refreshCollapse(c,identity,true);}catch(_){}}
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
  const storageEqual=(a,b)=>{if(a===b)return true;if(!obj(a)||!obj(b)||Array.isArray(a)!==Array.isArray(b))return false;const ka=Object.keys(a),kb=Object.keys(b);return ka.length===kb.length&&ka.every(k=>Object.prototype.hasOwnProperty.call(b,k)&&storageEqual(a[k],b[k]));};
  async function writeVerified(ctx,patch){
    if(!alive||ctxRef!==ctx)throw Error('Plugin session changed');
    const previous=await ctx.jsonStorage.get();if(!obj(previous)||Array.isArray(previous))throw Error('Storage unavailable');
    if(!alive||ctxRef!==ctx)throw Error('Plugin session changed');
    // Valenced's merge mode never removes nested keys. Replace a fresh full snapshot,
    // preserving every unrelated key, under the single existing write queue.
    const next={...previous,...patch};await ctx.jsonStorage.set(next,true);
    let disk=await ctx.jsonStorage.get();if(!storageEqual(disk,next)){
      disk=await ctx.jsonStorage.get();if(!storageEqual(disk,next))throw Error('Disk verification failed');
    }
  }
  let storageNotice='';
  function persist(){const ctx=ctxRef,snapshot={strictCategoryCollapse:enabled,configVersion:25,customChannelHiding:hideEnabled,hidden:cleanHidden(hidden),hideUnselectedVoicePreviews:voicePreviewEnabled};if(!ctx||!alive||!ready)return Promise.resolve(false);saveQueue=saveQueue.catch(()=>{}).then(()=>writeVerified(ctx,snapshot));return saveQueue.then(()=>{storageNotice='';return true;},()=>{storageNotice='Could not verify saved preferences. Use Retry saving before restarting.';hideLast=storageNotice;return false;});}
  function changeHidden(g,kind,id,name,remove=false,owner=account()){
    if(!ready||!alive||!owner||owner!==account()||!snow(g)||!snow(id)||!['channels','categories'].includes(kind))return false;
    const gs=hidden[owner]??(hidden[owner]={});const item=gs[g]??(gs[g]={name:guildName(g),channels:{},categories:{}});
    if(remove)delete item[kind][id];else item[kind][id]=String(name||'Unknown channel').slice(0,120);
    if(!Object.keys(item.channels).length&&!Object.keys(item.categories).length)delete gs[g];if(!Object.keys(gs).length)delete hidden[owner];
    refreshHidden(g,owner);persist();return true;
  }
  function restoreGuild(g,owner=account()){if(!ready||!alive||!owner||owner!==account()||!snow(g))return;delete hidden[owner]?.[g];refreshHidden(g,owner);persist();}
  function createHiding(patcher,proto,S,getList){
    let live=true,lastOwner=null;const undo=[],tracked=new Map(),ordered=new Map(),pending=new Map();let failures=0,pauseUntil=0,evictions=0,errors=0,changes=0,categoryChanges=0,cached=0,calls=0,orderSkips=0,refreshes=0,refreshSkips=0,notifications=0,refreshNote="No local refresh requested";const orderShapes=new Set(),MAX=4096;
    function restoreRow(row,r){try{if(row.renderLevel===1&&rowId(row)===r.id&&row.category===r.cat&&writable(row,'renderLevel'))row.renderLevel=r.level;}catch(_){}tracked.delete(row);}
    function restoreOrder(m,r){try{if(m.sortedNamedCategories===r.applied&&r.applied.length===r.expected.length&&r.applied.every((x,i)=>x===r.expected[i]))Object.defineProperty(m,'sortedNamedCategories',r.descriptor);}catch(_){}ordered.delete(m);}
    function restoreTracked(g=null){for(const [row,r] of tracked)if(!g||r.guild===g)restoreRow(row,r);for(const [m,r] of ordered)if(!g||r.guild===g)restoreOrder(m,r);}
    function prune(m,g,work){const present=new Set(work.flatMap(([,cat])=>entries(cat?.channels).map(([,row])=>row)));for(const [row,r] of tracked)if(r.guild===g&&!present.has(row))restoreRow(row,r);for(const [old,r] of ordered)if(r.guild===g&&old!==m)restoreOrder(old,r);}
    function makeRoom(g){if(tracked.size<MAX)return true;for(const [row,r] of tracked)if(r.guild!==g){restoreRow(row,r);evictions++;if(tracked.size<MAX)return true;}return false;}
    function restoreAll(){restoreTracked();pending.clear();}
    function currentOwner(){const current=safe(stores);if(!current||current.UserStore!==S.UserStore||current.ChannelListStore!==S.ChannelListStore)return null;return snow(safe(()=>S.UserStore.getCurrentUser().id));}
    function currentGuild(){return snow(safe(()=>S.SelectedGuildStore.getGuildId()))||snow(safe(()=>S.SelectedGuildStore.getLastSelectedGuildId()));}
    // Only reset the exact native presentation caches already recognized by the fresh-model filter.
    // No synthetic Discord actions, server mutations, polling, or cache changes for other guilds.
    function cachePlan(m,g){
      if(!obj(m?.categories)||!snow(g)||(snow(m.id)&&m.id!==g))return null;
      const out=[],seen=new Set();
      const isRecord=v=>obj(v)&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null||Object.getPrototypeOf(v)?.constructor?.name==='Object');
      function add(o,k,accept){const d=Object.getOwnPropertyDescriptor(o,k);if(!d||!('value'in d)||!d.writable||!accept(d.value))return false;out.push([o,k,d.value]);return true;}
      if(!add(m,'rows',v=>v===null||Array.isArray(v))||!add(m,'sections',v=>v===null||Array.isArray(v)||isRecord(v))||!add(m,'allChannelsById',v=>v===null||v instanceof Map||isRecord(v)))return null;
      const cats=[...entries(m.categories).map(x=>x[1]),m.noParentCategory,m.recentsCategory,m.favoritesCategory,m.voiceChannelsCategory,m.guildActionSection,m.channelNoticeSection];
      let count=0;for(const cat of cats){if(!obj(cat)||seen.has(cat))continue;seen.add(cat);if(typeof cat.getShownChannelIds!=='function')continue;if(!add(cat,'shownChannelIds',v=>v===null||Array.isArray(v)||v instanceof Set))return null;count++;}
      return count?out:null;
    }
    function prepareRefresh(m,g,owner){
      if(pending.get(g)!==owner||currentOwner()!==owner||currentGuild()!==g)return false;
      pending.delete(g);const plan=cachePlan(m,g);if(!plan){refreshSkips++;refreshNote='Unsupported cache shape — reopen server';return false;}
      const applied=[];
      try{for(const [o,k,v] of plan){if(v===null)continue;o[k]=null;if(o[k]!==null)throw Error('Cache not reset');applied.push([o,k,v]);}restoreTracked(g);refreshes++;refreshNote='Presentation cache reset';return true;}
      catch(_){for(const [o,k,v] of applied.reverse())try{if(o[k]===null)o[k]=v;}catch(_){}refreshSkips++;refreshNote='Cache reset failed — reopen server';return false;}
    }
    function request(g,owner){
      if(!live||!snow(g)||!owner||owner!==currentOwner())return false;
      if(pending.size>=128&&!pending.has(g))pending.delete(pending.keys().next().value);
      pending.set(g,owner);
      if(currentGuild()!==g){refreshNote='Queued until server opens';return false;}
      const store=S.ChannelListStore;if(typeof store?.getGuild!=='function'||typeof store.emitChange!=='function'){refreshSkips++;refreshNote='Native list notification unavailable — reopen server';return false;}
      try{const before=refreshes;const result=store.getGuild(g);if(currentOwner()!==owner||currentGuild()!==g)return false;
        // The getter hook normally consumes the queued request. Also support a store facade returning the model directly.
        if(pending.get(g)===owner){preProcess(result,[g]);process(result,[g]);}
        if(refreshes===before)return false;
        store.emitChange();notifications++;refreshNote='Local list refresh notified';return true;
      }catch(_){refreshSkips++;refreshNote='Refresh failed — reopen server';return false;}
    }
    function requestAll(owner,guilds=[]){if(!owner||owner!==currentOwner())return false;const g=currentGuild(),affected=new Set([...guilds,...[...tracked.values(),...ordered.values()].map(r=>r.guild)]);for(const id of affected)if(id!==g)request(id,owner);return g?request(g,owner):false;}
    // Only omit explicitly saved categories from the native ordered presentation list.
    // Keep the category map, child records, row arrays and section caches intact.
    function hideHeaders(m,normal,targets,g){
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
      if(ordered.size>=512&&!ordered.has(m)){for(const [old,r] of ordered){if(r.guild!==g){restoreOrder(old,r);evictions++;break;}}if(ordered.size>=512){orderSkips++;return;}}
      const prev=ordered.get(m);const descriptor=prev&&raw===prev.applied?prev.descriptor:d;
      try{m.sortedNamedCategories=next;if(m.sortedNamedCategories===next){ordered.set(m,{descriptor,applied:next,expected:next.slice(),guild:g});categoryChanges+=raw.length-next.length;}}catch(_){orderSkips++;}
    }
    function preProcess(result,args){
      if(!live||Date.now()<pauseUntil)return;
      const owner=currentOwner();if(owner!==lastOwner){restoreAll();lastOwner=owner;failures=0;pauseUntil=0;}if(!owner)return;
      const m=result?.guildChannels??result,g=snow(m?.id)||snow(args?.[0]);if(!obj(m?.categories)||!g||g!==currentGuild())return;
      if(pending.get(g)===owner){prepareRefresh(m,g,owner);return;}
      const list=getList(g);if(!list)return;
      const cats=[...entries(m.categories).map(([,c])=>c),m.noParentCategory,m.recentsCategory,m.favoritesCategory,m.voiceChannelsCategory].filter(obj);
      const cached=m.rows!==null||m.sections!==null||m.allChannelsById!==null||cats.some(c=>c.shownChannelIds!==null);
      if(!cached)return;
      const wanted=(id,parent)=>!!(id&&(Object.prototype.hasOwnProperty.call(list.channels,id)||(parent&&Object.prototype.hasOwnProperty.call(list.categories,parent))));
      const needs=cats.some(cat=>entries(cat.channels).some(([key,row])=>{const id=rowId(row);return id&&id===snow(key)&&row.category===cat&&wanted(id,parentId(row))&&writable(row,'renderLevel')&&([2,3,4].includes(row.renderLevel)||row.renderLevel===1&&shownContains(cat,id));}));
      if(needs){const now=Date.now(),prev=cacheAttempts.get(m);if(prev!=null&&now-prev<1000)return;cacheAttempts.set(m,now);pending.set(g,owner);prepareRefresh(m,g,owner);}
    }
    const cacheAttempts=new WeakMap();
    function process(result,args){if(!live||Date.now()<pauseUntil)return;calls++;const owner=currentOwner();if(owner!==lastOwner){restoreAll();lastOwner=owner;}if(!owner)return;const m=result?.guildChannels??result;if(!obj(m?.categories))return;const g=snow(m.id)||snow(args?.[0]);const cur=snow(safe(()=>S.SelectedGuildStore.getGuildId()))||snow(safe(()=>S.SelectedGuildStore.getLastSelectedGuildId()));if(!g||g!==cur)return;const list=getList(g);if(!list)return;if(!['rows','sections','allChannelsById'].every(k=>Object.prototype.hasOwnProperty.call(m,k)&&m[k]===null)){cached++;return;}
      const normal=entries(m.categories).filter(([k,c])=>snow(k)&&obj(c));const excluded=new Set([m.recentsCategory,m.favoritesCategory,m.voiceChannelsCategory,m.guildActionSection,m.channelNoticeSection]);
      const targets=new Set();const work=[...normal];if(obj(m.noParentCategory))work.push([null,m.noParentCategory]);for(const synthetic of [m.recentsCategory,m.favoritesCategory,m.voiceChannelsCategory])if(obj(synthetic))work.push([null,synthetic]);
      prune(m,g,work);
      for(const [catId,cat] of work){if(!obj(cat)||cat.shownChannelIds!==null||typeof cat.getShownChannelIds!=='function')continue;const real=catId&&!excluded.has(cat);const hideCat=!!(real&&Object.prototype.hasOwnProperty.call(list.categories,catId));let matched=0,unmatched=0;
        for(const [key,row] of entries(cat.channels)){if(!obj(row)||row.category!==cat||rowId(row)!==snow(key)||row.record?.type===4){unmatched++;continue;}const id=rowId(row),parent=parentId(row);if(real&&parent!==catId){unmatched++;continue;}const manual=Object.prototype.hasOwnProperty.call(list.channels,id)||!!(parent&&Object.prototype.hasOwnProperty.call(list.categories,parent));if(!manual){unmatched++;continue;}matched++;if(![2,3,4].includes(row.renderLevel)||!writable(row,'renderLevel'))continue;if(!tracked.has(row)&&!makeRoom(g)){orderSkips++;continue;}if(typeof runtime!=='undefined'&&runtime?.active)runtime.releaseRow(row);if(![2,3,4].includes(row.renderLevel))continue;tracked.set(row,{id,level:row.renderLevel,guild:g,cat});row.renderLevel=1;changes++;}
        if(hideCat&&unmatched===0&&matched===entries(cat.channels).length&&entries(cat.channels).every(([,r])=>r.renderLevel===1))targets.add(catId);
      }
      hideHeaders(m,normal,targets,g);
    }
    function guarded(fn,result,args){if(!live||Date.now()<pauseUntil)return;try{fn(result,args);if(fn===process)failures=0;}catch(_){errors++;if(++failures>=3)pauseUntil=Date.now()+Math.min(15000,1000*Math.pow(2,Math.min(4,failures-3)));}}
    function start(){try{const onUser=()=>{const a=currentOwner();if(a!==lastOwner){restoreAll();lastOwner=a;failures=0;pauseUntil=0;}};lastOwner=currentOwner();if(typeof S.UserStore?.addChangeListener==='function'&&typeof S.UserStore?.removeChangeListener==='function'){S.UserStore.addChangeListener(onUser);undo.push(()=>S.UserStore.removeChangeListener(onUser));}let count=0;for(const k of ['getGuild','getGuildChannelRowsOnly']){if(typeof proto?.[k]!=='function')continue;undo.push(subscribeList(patcher,proto,k,0,(r,a)=>guarded(preProcess,r,a)));undo.push(subscribeList(patcher,proto,k,20,(r,a)=>guarded(process,r,a)));count++;}if(!count)throw Error('No getter');}catch(e){stop();throw e;}}
    function stop(){live=false;for(const f of undo.splice(0).reverse())try{f();}catch(_){}restoreAll();}
    return {start,stop,restoreAll,request,requestAll,process,report:()=>`Getter calls: ${calls}\nHidden row changes: ${changes}\nCategory headers omitted from order: ${categoryChanges}\nUnrecognized/unchanged category order: ${orderSkips}\nOrder shapes: ${[...orderShapes].join(' | ')||'none'}\nCached models skipped: ${cached}\nLocal cache refreshes: ${refreshes}\nList notifications: ${notifications}\nRefresh skips: ${refreshSkips}\nRefresh status: ${refreshNote}\nTracking evictions: ${evictions}\nRetry backoff: ${Math.max(0,Math.ceil((pauseUntil-Date.now())/1000))}s\nErrors: ${errors}`,get active(){return live;}};
  }
  function refreshHidden(g=guildNow(),owner=account()){if(!g||!owner)return false;if(!hideRuntime?.active&&hideEnabled)activateHide();return hideRuntime?.request(g,owner)===true;}
  let hideWatch=null,hideIdentity=null,hideEntry=null,hideAttemptAt=0,hideEntryTarget=null,hideAttempts=0;
  function stopHide(){if(hideTimer!==null){clearTimeout(hideTimer);hideTimer=null;}if(hideWatch!==null){clearInterval(hideWatch);hideWatch=null;}hideRuntime?.stop();hideRuntime=null;hideIdentity=null;hideEntry=null;hideAttemptAt=0;hideEntryTarget=null;hideAttempts=0;stopMenus();}
  function observeHide(){if(!alive||!hideEnabled)return;const now=collapseSnapshot(),g=snow(safe(()=>now.S.SelectedGuildStore.getGuildId())),key=entryKey(now.owner,g);
    if(!sameCollapseIdentity(now,hideIdentity)){hideRuntime?.stop();hideRuntime=null;hideIdentity=now;hideEntry=null;hideAttemptAt=0;hideEntryTarget=null;hideAttempts=0;stopMenus();}
    if(key!==hideEntryTarget){hideEntryTarget=key;hideEntry=null;hideAttemptAt=0;hideAttempts=0;}if(!key)return;if(!hideRuntime?.active){if(!activateHide())return;}
    if(!menuCancel)startMenus();if(hideEntry===key||Date.now()<hideAttemptAt||hideAttempts>=4)return;
    const id=snow(safe(()=>now.S.SelectedChannelStore.getChannelId())),record=id&&safe(()=>now.S.ChannelStore.getChannel(id));if((snow(record?.guild_id)||snow(record?.guildId))!==g)return;
    // Also refresh entries without rules: a previously used account may have left
    // stale cached rows or omitted headers behind. Never poll a stable list.
    hideAttempts++;hideAttemptAt=Date.now()+2000;if(hideRuntime.request(g,now.owner))hideEntry=key;
  }
  function activateHide(){if(!alive||!hideEnabled)return true;if(hideWatch===null)hideWatch=setInterval(()=>safe(observeHide),1000);if(hideRuntime?.active)return true;try{const S=stores();if(!snow(safe(()=>S.UserStore.getCurrentUser().id))||typeof S.ChannelListStore?.getGuild!=='function'||typeof S.SelectedGuildStore?.getGuildId!=='function')throw Error('Discord not ready');const proto=actualCollapseProto(S);if(!proto)throw Error('Open a server first');hideIdentity=collapseSnapshot();hideRuntime=createHiding(valenced.patcher,proto,S,g=>hideEnabled&&!reveal?currentList()[g]:null);hideRuntime.start();startMenus();hideLast='Active. Local refresh on visibility changes.';return true;}catch(e){hideRuntime?.stop();hideRuntime=null;hideLast='Waiting for a compatible server.';return false;}}
  function scheduleHide(delay=750){if(hideTimer!==null)clearTimeout(hideTimer);hideTimer=null;if(!alive||!hideEnabled)return;hideTimer=setTimeout(()=>{hideTimer=null;if(!activateHide())scheduleHide(Math.min(3000,Math.max(750,delay*2)));else observeHide();},delay);}
  function toggleHide(v){if(!ready||!alive)return Promise.resolve(false);hideEnabled=v===true;reveal=false;if(hideEnabled){if(!activateHide())scheduleHide();else observeHide();}else{refreshHidden();stopHide();hideLast='Off. Reopen the server if a cached list remains.';}return persist();}
  function setReveal(v){reveal=v===true;if(!hideRuntime?.active&&hideEnabled)activateHide();hideRuntime?.requestAll(account(),Object.keys(currentList()));}
  let menuCancel=null;const menuStats={attempts:0,added:0};
  function stopMenus(){try{menuCancel?.();}catch(_){}menuCancel=null;menuHooks=0;}
  function sheetTarget(key,props){if(typeof key!=='string'||!/channel|category/i.test(key)||/message|permission|invite|notification|settings|edit|create|delete|thread/i.test(key)||!obj(props))return null;const id=snow(props.channel?.id)||snow(props.category?.id)||snow(props.channelId)||snow(props.categoryId)||snow(props.channel_id);const rec=id&&channelRecord(id),g=recordGuild(rec),a=account();if(!id||!g||!a||g!==guildNow()||!Number.isInteger(rec?.type)||[1,3,10,11,12].includes(rec.type))return null;return {id,g,a,name:rec.name,kind:rec.type===4?'categories':'channels'};}
  function addMenuRow(tree,t){const R=valenced.react.React,D=valenced.discord.design.Design;const Row=D.ActionSheetRow,Group=Row?.Group;if(!R.isValidElement(tree)||!Row||!Group)return tree;let done=false;const exists=!!currentList()[t.g]?.[t.kind]?.[t.id];const item=R.createElement(Row,{key:'six-qol-hide',label:exists?'Unhide '+(t.kind==='categories'?'Category':'Channel'):'Hide '+(t.kind==='categories'?'Category':'Channel'),onPress:()=>{if(t.a!==account()||!hideEnabled)return;safe(()=>valenced.discord.actions.ActionSheetActionCreators.hideActionSheet());const apply=()=>{if(changeHidden(t.g,t.kind,t.id,t.name,exists,t.a))safe(()=>valenced.discord.actions.ToastActionCreators.open('six-qol-hide',{text:'Channel list refresh requested. Check settings for save errors.'}));};if(!exists&&t.kind==='categories')valenced.react.ReactNative.Alert.alert('Hide category?', 'Hide this category and its channels locally?', [{text:'Cancel',style:'cancel'},{text:'Hide',onPress:apply}]);else apply();}});
    function walk(node,depth=0){if(depth>24||done)return node;if(Array.isArray(node)){let changed=false;const out=node.map(x=>{const n=walk(x,depth+1);if(n!==x)changed=true;return n});return changed?out:node;}if(!R.isValidElement(node))return node;const typeName=node.type?.displayName||node.type?.name||'';if(node.type===Group||typeName==='ActionSheetRowGroup'){const ch=R.Children.toArray(node.props.children);if(ch.some(x=>x?.key==='six-qol-hide')){done=true;return node;}done=true;return R.cloneElement(node,{},...ch,item);}const old=node.props?.children,next=walk(old,depth+1);return next===old?node:R.cloneElement(node,{},next);}
    const result=walk(tree);if(done)menuStats.added++;return result;}
  function wrapSheet(module,t){if(!module||!hideEnabled||!alive)return module;const R=valenced.react.React,original=module.default;function wrap(fn,depth=0){return function(props){const tree=Reflect.apply(fn,this,[props]);if(!alive||!hideEnabled||account()!==t.a)return tree;try{const actual=sheetTarget('channel',props)||t;if(actual.id!==t.id)return tree;const result=addMenuRow(tree,t);if(result!==tree)return result;const typ=tree?.type;if(depth<2&&typ!==fn&&typeof typ==='function'&&/channel|category/i.test(typ.name||typ.displayName||'')){const Inner=wrap(typ,depth+1);return R.createElement(Inner,{...tree.props,key:tree.key});}return tree;}catch(_){return tree;}};}
    if(typeof original==='function')return {...module,default:wrap(original)};if(typeof original?.type==='function'&&original.$$typeof===Symbol.for('react.memo'))return {...module,default:R.memo(wrap(original.type),original.compare)};return module;}
  function startMenus(){if(menuCancel)return;try{const target=valenced.discord.actions.ActionSheetActionCreators;if(typeof target?.openLazy!=='function')return;menuCancel=valenced.patcher.instead(target,'openLazy',function(args,original){let actual=args;try{const t=hideEnabled&&sheetTarget(args[1],args[2]);if(t&&typeof args[0]?.then==='function'){menuStats.attempts++;actual=[...args];actual[0]=args[0].then(m=>{try{return wrapSheet(m,t);}catch(_){return m;}});}}catch(_){}return Reflect.apply(original,this,actual);});if(typeof menuCancel==='function')menuHooks=1;}catch(_){menuCancel=null;}}

  // Independent message filtering. The two channel runtimes and their save path are unchanged.
  const BLOCK_KEYS=['hideBlocked','hideBlockedReplies','hideIgnored','hideIgnoredReplies'];
  const blockDefaults=()=>({hideBlocked:false,hideBlockedReplies:false,hideIgnored:false,hideIgnoredReplies:false});
  const normalizeBlock=v=>Object.fromEntries(BLOCK_KEYS.map(k=>[k,v?.[k]===true]));
  const blockOn=v=>BLOCK_KEYS.some(k=>v?.[k]===true);
  const blockEqual=(a,b)=>BLOCK_KEYS.every(k=>a?.[k]===b?.[k]);
  const cleanBlock=v=>Object.fromEntries(entries(v).filter(([a,b])=>snow(a)&&obj(b)).map(([a,b])=>[a,normalizeBlock(b)]));
  let blockPrefs={},blockDrafts={},blockBusy=false,blockError='',blockReady=false,blockWatcher=null,blockTimer=null,blockHooks=[],blockPatched=new WeakSet(),blockGeneration=0,blockStatus='Off',blockPending=new Set(),blockRetryTimer=null,blockRetryDelay=2000;
  let blockCache=new Map(),blockCacheOwner=null,blockSessionWatch=null,blockSession=null;
  const newBlockStats=()=>({rows:0,blockedGroups:0,ignoredGroups:0,direct:0,blockedReplies:0,ignoredReplies:0,unknownReplies:0,authorCacheHits:0,mixedGroups:0,errors:0});
  let blockStats=newBlockStats();
  const blockFor=a=>blockPrefs[a]??blockDefaults();
  const blockDraft=a=>blockDrafts[a]??blockFor(a);
  const blockAuthor=m=>snow(m?.authorId)||snow(m?.author?.id)||snow(m?.author_id);
  const blockRelationship=(S,who,which)=>!!who&&safe(()=>S.RelationshipStore[which](who),false)===true;
  function blockGuild(m,S){const ch=snow(m?.channelId)||snow(m?.channel_id);if(!ch)return null;const c=safe(()=>S.ChannelStore.getChannel(ch));return snow(c?.guild_id)||snow(c?.guildId)?ch:null;}
  function rememberAuthor(ch,mid,who){if(!snow(ch)||!snow(mid)||!snow(who))return;const k=ch+':'+mid;blockCache.delete(k);blockCache.set(k,who);if(blockCache.size>4096)blockCache.delete(blockCache.keys().next().value);}
  function blockReference(m,S,ch){
    const r=m?.referencedMessage,mid=snow(m?.id),direct=m?.messageReference??m?.message_reference;
    // Fast path: row already supplies the author; otherwise use the verified MessageStore lookup.
    let target=blockAuthor(r?.message??r);if(target){const ref=direct;rememberAuthor(snow(ref?.channel_id)||snow(ref?.channelId)||ch,snow(ref?.message_id)||snow(ref?.messageId)||snow(r?.message?.id),target);return target;}
    const full=mid?safe(()=>S.MessageStore.getMessage(ch,mid)):null;
    const ref=full?.messageReference??full?.message_reference??direct;
    if(!r&&!ref&&m?.type!==19&&full?.type!==19&&!full?.referencedMessage&&!full?.referenced_message)return null;
    const rid=snow(ref?.message_id)||snow(ref?.messageId)||snow(r?.message?.id),rch=snow(ref?.channel_id)||snow(ref?.channelId)||ch;
    const inline=full?.referencedMessage??full?.referenced_message;
    target=blockAuthor(inline?.message??inline);
    if(!target&&rid)target=blockAuthor(safe(()=>S.MessageStore.getMessage(rch,rid)));
    if(target){rememberAuthor(rch,rid,target);return target;}
    if(rid){target=blockCache.get(rch+':'+rid);if(target){blockStats.authorCacheHits++;return target;}}
    blockStats.unknownReplies++;return null;
  }
  function blockFilter(row,S,f,owner){
    if(blockCacheOwner!==owner){blockCache.clear();blockCacheOwner=owner;}
    blockStats.rows++;
    if(row?.type===2||row?.type===6){
      const children=row.content;if(!Array.isArray(children)||!children.length||children.length>200)return false;
      const blocked=row.type===2,method=blocked?'isBlocked':'isIgnored';let matched=0;
      for(const c of children){const m=c?.message,ch=blockGuild(m,S),who=blockAuthor(m);if(!ch)continue;rememberAuthor(ch,snow(m?.id),who);if((blocked?f.hideBlocked:f.hideIgnored)&&blockRelationship(S,who,method))matched++;}
      if(matched===children.length){if(blocked)blockStats.blockedGroups++;else blockStats.ignoredGroups++;return true;}
      if(matched)blockStats.mixedGroups++;return false;
    }
    if(row?.type!==1)return false;const m=row.message,ch=blockGuild(m,S);if(!ch)return false;
    const who=blockAuthor(m);rememberAuthor(ch,snow(m?.id),who);
    if((f.hideBlocked&&blockRelationship(S,who,'isBlocked'))||(f.hideIgnored&&blockRelationship(S,who,'isIgnored'))){blockStats.direct++;return true;}
    if(!f.hideBlockedReplies&&!f.hideIgnoredReplies)return false;
    const target=blockReference(m,S,ch);const b=f.hideBlockedReplies&&blockRelationship(S,target,'isBlocked'),i=f.hideIgnoredReplies&&blockRelationship(S,target,'isIgnored');
    if(b||i){if(b)blockStats.blockedReplies++;if(i)blockStats.ignoredReplies++;return true;}return false;
  }
  function stopBlock(){blockGeneration++;if(blockSessionWatch!==null)clearInterval(blockSessionWatch);blockSessionWatch=null;blockSession=null;if(blockRetryTimer!==null)clearTimeout(blockRetryTimer);blockRetryTimer=null;blockRetryDelay=2000;if(blockTimer!==null)clearTimeout(blockTimer);blockTimer=null;safe(()=>blockWatcher?.());blockWatcher=null;for(const c of blockHooks.splice(0).reverse())safe(c);blockPatched=new WeakSet();blockCache.clear();blockCacheOwner=null;}
  function watchBlockSession(){if(blockSessionWatch!==null)return;
    const snapshot=()=>{const S=safe(stores);return [S?.UserStore,S?.MessageStore,S?.RelationshipStore];};blockSession=snapshot();
    blockSessionWatch=setInterval(()=>{if(!alive||!blockReady)return;const next=snapshot();if(next.some((v,i)=>v!==blockSession?.[i])){stopBlock();blockStatus='Session changed — waiting for ChatManager';scheduleBlock(750);}},1500);
  }
  function startBlock(){
    if(!alive||!blockReady||!Object.values(blockPrefs).some(blockOn)||blockWatcher||blockHooks.length)return;
    watchBlockSession();const gen=blockGeneration;blockStatus='Waiting for ChatManager';
    try{const f=valenced.modules.finders;blockWatcher=f.getModules(f.filters.withName('ChatManager'),m=>{
      if(!alive||gen!==blockGeneration)return;
      for(const cls of [m,m?.default,m?.ChatManager]){const p=cls?.prototype;if(!p||typeof p.createRow!=='function'||blockPatched.has(p))continue;
        try{const cancel=valenced.patcher.instead(p,'createRow',function(args,original){
          try{if(alive&&gen===blockGeneration){const a=account();if(a!==blockCacheOwner){blockCache.clear();blockCacheOwner=a;}const f=a&&blockPrefs[a];if(blockOn(f)&&blockFilter(args[0],stores(),f,a))return;}}
          catch(_){blockStats.errors++;}return Reflect.apply(original,this,args);
        });if(typeof cancel!=='function')throw Error('Cleanup unavailable');blockPatched.add(p);blockHooks.push(cancel);blockStatus='Hook attached';if(blockRetryTimer!==null)clearTimeout(blockRetryTimer);blockRetryTimer=null;blockRetryDelay=2000;}catch(_){blockStats.errors++;blockStatus='Hook failed';}
      }
    },{initialize:false,max:1});}catch(_){blockStats.errors++;blockStatus='Finder failed';}
    if(!blockHooks.length&&blockRetryTimer===null){blockRetryTimer=setTimeout(()=>{blockRetryTimer=null;if(!alive||gen!==blockGeneration||blockHooks.length)return;safe(()=>blockWatcher?.());blockWatcher=null;blockGeneration++;blockPatched=new WeakSet();blockStatus='Retrying ChatManager attachment';const delay=blockRetryDelay;blockRetryDelay=Math.min(15000,delay*2);scheduleBlock(delay);},2500);}
  }
  function scheduleBlock(delay=2000){if(!alive||!blockReady||blockTimer!==null||!Object.values(blockPrefs).some(blockOn)||blockWatcher||blockHooks.length)return;blockTimer=setTimeout(()=>{blockTimer=null;if(!alive||!blockReady)return;const S=safe(stores);if(snow(safe(()=>S.UserStore.getCurrentUser().id))&&typeof safe(()=>S.RelationshipStore.isBlocked)==='function'&&typeof safe(()=>S.RelationshipStore.isIgnored)==='function'&&typeof safe(()=>S.MessageStore.getMessage)==='function'&&typeof safe(()=>S.ChannelStore.getChannel)==='function')startBlock();if(!blockWatcher&&!blockHooks.length&&blockRetryTimer===null)scheduleBlock(Math.min(30000,Math.max(2000,delay*2)));},delay);}
  function stageBlock(a,k){if(!alive||!blockReady||!lockReady||lockBusy||isLocked(a)||blockBusy||!a||a!==account()||!BLOCK_KEYS.includes(k))return;const d=normalizeBlock(blockDraft(a));d[k]=!d[k];blockDrafts[a]=d;blockError='';}
  async function saveBlock(a){
    if(!alive||!blockReady||!lockReady||lockBusy||isLocked(a)||blockBusy||!a||a!==account())return false;
    const ctx=ctxRef,next=normalizeBlock(blockDraft(a));blockBusy=true;blockError='';
    // Serialize a verified replacement of this feature's key while preserving every other key.
    try{const snapshot=cleanBlock({...blockPrefs,[a]:next});const task=saveQueue.catch(()=>{}).then(async()=>{
      if(!alive||ctxRef!==ctx||a!==account())throw Error('Account changed before save');
      await writeVerified(ctx,{blockFiltersV26:snapshot});
    });saveQueue=task;await task;if(!alive||ctxRef!==ctx)return false;
    blockPrefs=snapshot;delete blockDrafts[a];blockPending.add(a);if(Object.values(blockPrefs).some(blockOn)){if(!blockHooks.length)scheduleBlock(0);}else{stopBlock();blockStatus='Off';}return true;
    }catch(_){blockError='Save could not be verified. Previous active settings retained. Try again before restarting.';return false;}finally{if(ctxRef===ctx)blockBusy=false;}
  }
  function blockReport(){return ['beta37 · '+blockStatus,'Hooks: '+blockHooks.length,'Rows inspected: '+blockStats.rows,'Hidden blocked groups: '+blockStats.blockedGroups,'Hidden ignored groups: '+blockStats.ignoredGroups,'Hidden direct rows: '+blockStats.direct,'Hidden replies to blocked: '+blockStats.blockedReplies,'Hidden replies to ignored: '+blockStats.ignoredReplies,'Unknown reply authors: '+blockStats.unknownReplies,'Author cache hits: '+blockStats.authorCacheHits,'Mixed groups kept: '+blockStats.mixedGroups,'Errors: '+blockStats.errors].join('\n');}

  // Impulse control is independent of the three tested beta26 runtimes.
  const LOCK_KEY='impulseV27', QOL_ID='dev.itstriplesix.six-qol';
  const TYPES=['arithmetic','memory','reverse','sort','pattern','transcribe','match','tap'];
  const LABEL={arithmetic:'Arithmetic',memory:'Memory',reverse:'Reverse sequence',sort:'Number sorting',pattern:'Pattern recognition',transcribe:'Transcription',match:'Symbol matching',tap:'Sequential tapping'};
  const WAIT=15000,FALLBACK=60000,FINAL=30000;
  const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  const rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
  const shuffled=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=rnd(0,i);[a[i],a[j]]=[a[j],a[i]];}return a;};
  const chars='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const randomString=n=>Array.from({length:n},()=>chars[rnd(0,chars.length-1)]).join('');
  const blankStats=()=>({unlocks:0,started:0,abandoned:0,failed:0,fallback:0,totalLockedMs:0,longestMs:0,lastUnlock:0});
  const timestamp=v=>int(v,0,8640000000000000)?v:0;
  const clone=v=>JSON.parse(JSON.stringify(v));
  function cleanChallenge(c){
    if(!obj(c)||!TYPES.includes(c.type)||typeof c.prompt!=='string'||c.prompt.length>500||typeof c.answer!=='string'||c.answer.length>100)return null;
    const x={type:c.type,prompt:c.prompt,answer:c.answer};
    if(c.type==='memory'){if(!/^[A-Z2-9]{6}$/.test(c.display)||c.display!==c.answer)return null;x.display=c.display;x.revealAt=timestamp(c.revealAt);}
    if(c.type==='tap'||c.type==='match'){if(!Array.isArray(c.buttons)||c.buttons.length>20||!c.buttons.every(b=>typeof b==='string'&&b.length<=10)||new Set(c.buttons).size!==c.buttons.length)return null;x.buttons=c.buttons;x.picked=Array.isArray(c.picked)?c.picked.filter(b=>x.buttons.includes(b)).slice(0,x.buttons.length):[];if(new Set(x.picked).size!==x.picked.length)x.picked=[];}
    return x;
  }
  function cleanSession(s){
    if(!obj(s)||!['challenge','retry','fallback','ready','confirm'].includes(s.phase))return null;
    const phase=s.phase,failed=int(s.failed,0,5)?s.failed:0;
    const tasks=Array.isArray(s.tasks)?s.tasks.map(cleanChallenge):[];
    if(phase==='challenge'&&(tasks.length!==3||tasks.some(x=>!x)||new Set(tasks.map(x=>x.type)).size!==3||!int(s.index,0,2)))return null;
    if(phase==='retry'&&(!failed||failed>=5))return null;
    if(phase==='fallback'&&failed!==5)return null;
    return {phase,failed,tasks:tasks.every(Boolean)?tasks.slice(0,3):[],index:int(s.index,0,3)?s.index:0,until:timestamp(s.until),lastFailed:TYPES.includes(s.lastFailed)?s.lastFailed:null,viaFallback:s.viaFallback===true,paused:s.paused===true};
  }
  function makeChallenge(type){
    switch(type){
      case 'arithmetic':{const a=rnd(12,29),b=rnd(3,8),c=rnd(11,49);return {type,prompt:`Calculate (${a} × ${b}) − ${c}.`,answer:String(a*b-c)};}
      case 'memory':{const display=randomString(6);return {type,prompt:'Remember the six characters. They disappear after eight seconds. Enter them in the same order.',display,answer:display,revealAt:0};}
      case 'reverse':{const s=randomString(9);return {type,prompt:`Enter these characters in reverse order:\n${s}`,answer:[...s].reverse().join('')};}
      case 'sort':{const a=shuffled(Array.from({length:90},(_,i)=>10+i)).slice(0,8);return {type,prompt:`Sort these numbers from smallest to largest. Separate them with spaces.\n${a.join('  ')}`,answer:[...a].sort((a,b)=>a-b).join(' ')};}
      case 'pattern':{const a=rnd(3,18),b=rnd(3,9),inc=rnd(1,4),seq=[a];for(let i=0;i<5;i++)seq.push(seq[i]+b+i*inc);return {type,prompt:`Each gap increases by the same amount. What comes next?\n${seq.slice(0,5).join(', ')}, ?`,answer:String(seq[5])};}
      case 'transcribe':{const s=randomString(32);return {type,prompt:`Type the characters below in order. Spaces between groups are optional.\n${s.match(/.{1,4}/g).join(' ')}`,answer:s};}
      case 'match':{const ids=shuffled(Array.from({length:16},(_,i)=>String(i+1))),target=chars[rnd(0,chars.length-1)],positions=new Set(shuffled(Array.from({length:16},(_,i)=>i)).slice(0,rnd(3,5))),other=[...chars].filter(c=>c!==target),grid=ids.map((id,i)=>[id,positions.has(i)?target:other[rnd(0,other.length-1)]]);const answer=grid.filter(x=>x[1]===target).map(x=>x[0]).sort((a,b)=>Number(a)-Number(b)).join(' ');return {type,prompt:`Find all cells containing ${target}. Tap their cell numbers (in any order).`,buttons:grid.map(x=>x.join(': ')),answer,picked:[]};}
      case 'tap':{const a=shuffled(Array.from({length:12},(_,i)=>String(i+1)));return {type,prompt:'Tap every number from 1 through 12 in order.',buttons:a,answer:Array.from({length:12},(_,i)=>String(i+1)).join(' '),picked:[]};}
    }
  }
  function makeTasks(d,lastFailed){const pool=TYPES.filter(t=>t!==lastFailed),chosen=[];while(chosen.length<3){const weights=pool.map(t=>1/(1+(d.weakness[t]||0)));let r=Math.random()*weights.reduce((a,b)=>a+b,0),i=0;while(i<weights.length-1&&(r-=weights[i])>=0)i++;chosen.push(pool.splice(i,1)[0]);}return chosen.map(makeChallenge);}
  function startAttempt(d,now=Date.now()){const prev=d.session;d.session={phase:'challenge',failed:prev?.failed||0,tasks:makeTasks(d,prev?.lastFailed),index:0,until:0,lastFailed:prev?.lastFailed||null,viaFallback:false,paused:false};d.stats.started++;}
  function correctAnswer(c,answer){let a=String(answer).trim().toUpperCase();if(['reverse','transcribe','memory'].includes(c.type))a=a.replace(/\s+/g,'');else if(c.type==='sort')a=a.split(/[\s,]+/).join(' ');else if(c.type==='match')a=[...c.picked].map(x=>x.split(':')[0]).sort((a,b)=>Number(a)-Number(b)).join(' ');else if(c.type==='tap')a=c.picked.join(' ');return a===c.answer;}
  function applyAnswer(d,answer,now=Date.now()){
    const s=d.session;if(!d.locked||s?.phase!=='challenge'||s.paused)return false;const c=s.tasks[s.index];if(c.type==='memory'&&(!c.revealAt||now<c.revealAt+8000))return false;
    if(!correctAnswer(c,answer)){d.stats.failed++;d.weakness[c.type]=Math.min(100,(d.weakness[c.type]||0)+1);s.failed++;s.lastFailed=c.type;s.tasks=[];s.index=0;s.phase=s.failed>=5?'fallback':'retry';s.until=now+(s.failed>=5?FALLBACK:WAIT);s.viaFallback=s.failed>=5;return true;}
    if(d.weakness[c.type])d.weakness[c.type]--;s.index++;if(s.index>=3){s.tasks=[];s.phase='ready';s.until=0;}return true;
  }
  function lockAccount(d,now=Date.now()){if(d.locked)return false;d.locked=true;d.lockedAt=now;d.session=null;return true;}
  function beginOrResume(d,now=Date.now()){if(!d.locked)return false;const s=d.session;if(!s){startAttempt(d,now);return true;}if(s.phase==='retry'&&now>=s.until){startAttempt(d,now);return true;}if(s.paused){s.paused=false;return true;}return false;}
  function pauseAttempt(d){if(!d.locked||d.session?.phase!=='challenge'||d.session.paused)return false;d.session.paused=true;d.stats.abandoned++;return true;}
  function startConfirm(d,now=Date.now()){const s=d.session;if(!d.locked||!s||!(s.phase==='ready'||(s.phase==='fallback'&&now>=s.until)))return false;s.phase='confirm';s.until=now+FINAL;return true;}
  function finishUnlock(d,now=Date.now()){const s=d.session;if(!d.locked||s?.phase!=='confirm'||now<s.until)return false;const elapsed=Math.max(0,now-d.lockedAt);d.stats.totalLockedMs+=elapsed;d.stats.longestMs=Math.max(d.stats.longestMs,elapsed);d.stats.unlocks++;if(s.viaFallback)d.stats.fallback++;d.stats.lastUnlock=now;d.locked=false;d.lockedAt=0;d.session=null;return true;}
  function formatDuration(ms){const n=Math.floor(Math.max(0,ms)/1000),days=Math.floor(n/86400),h=Math.floor(n%86400/3600),m=Math.floor(n%3600/60);return days?`${days}d ${h}h`:h?`${h}h ${m}m`:`${m}m ${n%60}s`;}


  const blankLock=()=>({locked:false,lockedAt:0,session:null,stats:blankStats(),weakness:{}});
  function cleanLocks(raw){const out={};for(const [a,v] of entries(raw)){if(!snow(a)||!obj(v))continue;const d=blankLock();d.locked=v.locked===true;d.lockedAt=d.locked?(timestamp(v.lockedAt)||Date.now()):0;d.session=d.locked?cleanSession(v.session):null;for(const k of Object.keys(d.stats))d.stats[k]=timestamp(v.stats?.[k]);for(const t of TYPES)if(int(v.weakness?.[t],1,100))d.weakness[t]=v.weakness[t];out[a]=d;}return out;}
  let locks={},lockReady=false,lockBusy=false,lockError='',claimCancel=null,shortcutCleanup=null,settingsWait=null,guardTimer=null,guardStatus='Not active',guardGeneration=0;
  const lockFor=a=>locks[a]??blankLock();
  const isLocked=a=>!!a&&locks[a]?.locked===true;
  const anyLocked=()=>Object.values(locks).some(v=>v.locked);
  // Register a usable settings route before hiding the ordinary plugin card. No internal lifecycle hooks.
  function stopGuard(){guardGeneration++;if(guardTimer!==null)clearTimeout(guardTimer);guardTimer=null;safe(()=>claimCancel?.());claimCancel=null;safe(()=>settingsWait?.());settingsWait=null;safe(()=>shortcutCleanup?.());shortcutCleanup=null;guardStatus='Not active';}
  function syncGuard(){
    if(!alive||!lockReady||!anyLocked()){stopGuard();return;}
    if(claimCancel||shortcutCleanup||settingsWait)return;
    const gen=guardGeneration,ctx=ctxRef;
    try{const m=valenced.discord.modules.settings,api=ctx?.pluginSettings;
      if(typeof api?.claimPlugins!=='function'||typeof api.openPluginSettings!=='function'||typeof m?.registerSettingsItem!=='function'||typeof m?.addSettingsItemToSection!=='function'||typeof m?.onSettingsModulesLoaded!=='function'||typeof m?.refreshSettings!=='function')throw Error('Supported settings APIs unavailable');
      const register=()=>{if(!alive||ctx!==ctxRef||gen!==guardGeneration||!anyLocked()||shortcutCleanup)return;let unregister,remove,claim;try{
        const key='ITS666_SIX_QOL_LOCKED_SETTINGS_V27';
        unregister=m.registerSettingsItem(key,{parent:null,type:'pressable',withArrow:true,useTitle:()=>"Six's QoL (locked)",usePredicate:()=>alive&&anyLocked(),onPress:()=>api.openPluginSettings(QOL_ID),IconComponent:()=>valenced.react.React.createElement(api.components.PluginIcon,{icon:'PuzzlePieceIcon',size:20})});
        if(typeof unregister!=='function')throw Error('No shortcut cleanup');
        remove=m.addSettingsItemToSection('VALENCED',key,-1);if(typeof remove!=='function')throw Error('No section cleanup');
        m.refreshSettings();
        claim=api.claimPlugins(p=>p.id===QOL_ID);if(typeof claim!=='function')throw Error('No claim cleanup');
        claimCancel=claim;shortcutCleanup=()=>{safe(remove);safe(unregister);safe(()=>m.refreshSettings());};guardStatus='Active — open Six’s QoL (locked) in Valenced settings';
      }catch(_){safe(claim);safe(remove);safe(unregister);claimCancel=null;shortcutCleanup=null;guardStatus='Unavailable — ordinary plugin manager remains accessible';scheduleGuard(10000);}};
      guardStatus='Waiting for settings shortcut';settingsWait=m.onSettingsModulesLoaded(register)||(()=>{});
    }catch(_){guardStatus='Unavailable — ordinary plugin manager remains accessible';}
  }
  function scheduleGuard(delay=10000){if(guardTimer!==null)clearTimeout(guardTimer);guardTimer=null;if(!alive||!anyLocked())return;guardTimer=setTimeout(()=>{guardTimer=null;if(!claimCancel&&!shortcutCleanup&&settingsWait){safe(()=>settingsWait?.());settingsWait=null;}syncGuard();if(!claimCancel&&!guardTimer)scheduleGuard(10000);},delay);}
  async function lockChange(a,mutate){
    if(!alive||!lockReady||lockBusy||blockBusy||!a||a!==account())return false;
    const ctx=ctxRef,prev=locks[a],next=clone(lockFor(a));
    try{if(mutate(next)===false)return false;}catch(_){lockError='Action could not be completed.';return false;}
    lockBusy=true;lockError='';
    try{const snapshot=cleanLocks({...locks,[a]:next});const task=saveQueue.catch(()=>{}).then(async()=>{
      if(!alive||ctxRef!==ctx||a!==account())throw Error('Account changed');
      await writeVerified(ctx,{[LOCK_KEY]:snapshot});
    });saveQueue=task;await task;if(!alive||ctxRef!==ctx)return false;
    locks=snapshot;if(locks[a].locked)delete blockDrafts[a];if(!anyLocked())stopGuard();else if(!claimCancel)scheduleGuard(800);return true;
    }catch(_){lockError='Could not verify saved lock state. Previous state retained.';return false;}finally{if(ctxRef===ctx)lockBusy=false;}
  }

  // UserStore emits changes for profile, presence and other updates, not just account switches.
  function accountChangeListener(getAccount, onSwitch){let previous=getAccount();return ()=>{const next=getAccount();if(next===previous)return;previous=next;onSwitch();};}
  function Settings(){
    const R=valenced.react.React,N=valenced.react.ReactNative,h=R.createElement;
    const [page,setPage]=R.useState(['home']),[query,setQuery]=R.useState(''),[tick,update]=R.useReducer(x=>x+1,0),[busy,setBusy]=R.useState(false),[notice,setNotice]=R.useState('');
    const owner=account(),list=currentList();const [p,g,kind]=page;
    const go=(...v)=>{setQuery('');setNotice('');setPage(v);};
    function back(){if(p==='home')return false;if(p==='strict'||p==='hiding'||p==='advanced')go('home');else if(p==='lock'||p==='impulsestats'){if(p==='lock'&&lockFor(owner).session?.phase==='challenge'&&!lockFor(owner).session.paused)lockChange(owner,pauseAttempt).then(()=>update());go('advanced');}else if(p==='servers'||p==='browse')go('hiding');else if(p==='guild')go('servers');else if(p==='items')go('guild',g);else if(p==='pick')go('browse');return true;}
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
    if(p==='home'){items.push(header("Six's QoL"),small('Small improvements to Discord.'),row('Strict Category Collapse',enabled?'Enabled':'Disabled',()=>go('strict')),row('Custom Channel Hiding',hideEnabled?'Enabled':'Disabled',()=>go('hiding')),row('Advanced Block & Ignore',blockOn(blockFor(owner))?'Enabled':'Disabled',()=>go('advanced')));}
    if(p==='strict'){items.push(header('Strict Category Collapse'),small('Hide activity in collapsed categories. Mentions and the selected channel remain protected.'),switchRow('Enable strict collapse','Refreshes the current server on startup and server entry.',enabled,toggle),switchRow('Hide unselected voice previews','Community servers only; selected channels and active voice connection remain protected when identifiable. Applies with strict collapse enabled.',voicePreviewEnabled,toggleVoicePreview),row('Status / retry',runtime?.active?'Active':last,()=>{if(enabled&&!runtime?.active){if(!activate())schedule();}setNotice(status());update();}),row('Repair collapse now','Reattach the hook and refresh the current server without restarting.',()=>{repairCollapse();setNotice(status());update();}),row('Voice preview diagnostic','Counts and field shapes only — no names or IDs.',()=>{setNotice(voicePreviewReport());update();}));}
    if(p==='hiding'){items.push(header('Custom Channel Hiding'),switchRow('Enable channel hiding','Hide selected channels independently of mute or unread status.',hideEnabled,toggleHide),row('Manage hidden servers',`${Object.keys(list).length} servers with saved hidden items`,()=>go('servers')));if(hideEnabled){items.push(switchRow('Temporarily reveal hidden items','Session only; your selections are kept.',reveal,v=>{setReveal(v);}),row('Hide channels or categories','Browse the last opened server as an alternative to long-press.',()=>go('browse')),row('How to use','Long-press a channel or category and choose Hide. To restore, use Manage hidden servers.',()=>N.Alert.alert('How to use','Hiding and unhiding request an immediate local list refresh. If your client cannot refresh its cached list, switch away and back or expand/collapse the category. No mute or server settings are changed.')),row('Refresh current server','Retry the local list refresh without restarting.',()=>{refreshHidden();setNotice(hideRuntime?.report()??hideLast);update();}),row('Test status',hideRuntime?.active?'Active':'Waiting',()=>{if(!hideRuntime?.active)activateHide();setNotice((hideRuntime?.report()??hideLast)+'\nMenu hook: '+menuHooks+'\nMatched sheets: '+menuStats.attempts+'\nMenu insertions: '+menuStats.added);update();}));}}
    if(p==='servers'){items.push(header('Manage hidden servers'),input('Search servers'));const rows=Object.entries(list).filter(([id,v])=>match(guildName(id)==='Server'?v.name:guildName(id))).sort((a,b)=>a[1].name.localeCompare(b[1].name));if(!rows.length)items.push(small('No matching hidden servers.'));for(const [id,v] of rows)items.push(row(guildName(id)==='Server'?v.name:guildName(id),`${count(v,'categories')} categories · ${count(v,'channels')} channels`,()=>go('guild',id)));}
    if(p==='guild'){const v=list[g];items.push(header(v?.name||'Server'),row('Hidden categories',`${count(v,'categories')} saved`,()=>go('items',g,'categories')),row('Hidden channels',`${count(v,'channels')} saved`,()=>go('items',g,'channels')),row('Restore everything in this server','Remove all saved hiding rules for this server.',()=>confirm('Restore all?','Restore all hidden channels and categories in this server?',()=>{restoreGuild(g,owner);go('servers');}), '↺',true));}
    if(p==='items'){const v=list[g]?.[kind]??{};items.push(header(kind==='categories'?'Hidden categories':'Hidden channels'),input('Search hidden items'));const rows=Object.entries(v).filter(([id,n])=>match(recordName(id,n))).sort((a,b)=>a[1].localeCompare(b[1]));if(!rows.length)items.push(small('No matching hidden items.'));for(const [id,n] of rows)items.push(row(recordName(id,n),kind==='categories'?'Restore category; individually hidden channels stay hidden.':'Restore channel',()=>{changeHidden(g,kind,id,n,true,owner);update();},'Unhide'));}
    if(p==='browse'){const id=guildNow();items.push(header('Hide items in current server'),small(id?guildName(id):'Open a server first.'));if(id){items.push(row('Choose categories','Hide a category and its children.',()=>go('pick',id,'categories')),row('Choose channels','Hide individual channels.',()=>go('pick',id,'channels')));}}
    if(p==='pick'){items.push(header(kind==='categories'?'Choose categories':'Choose channels'),input('Search channels or categories'));const model=safe(()=>stores().ChannelListStore.getGuild(g).guildChannels);const records=new Map();for(const [id,c] of entries(safe(()=>stores().ChannelStore.getMutableGuildChannelsForGuild(g)))){if(snow(id)&&recordGuild(c)===g)records.set(id,c);}for(const [id,c] of entries(model?.categories)){const rec=channelRecord(id);if(rec&&recordGuild(rec)===g)records.set(id,rec);for(const [,r] of entries(c?.channels))if(rowId(r)&&recordGuild(r.record)===g)records.set(rowId(r),r.record);}for(const [,r] of entries(model?.noParentCategory?.channels))if(rowId(r)&&recordGuild(r.record)===g)records.set(rowId(r),r.record);
      const rows=[...records].filter(([id,c])=>Number.isInteger(c.type)&&![1,3,10,11,12].includes(c.type)&&(kind==='categories'?c.type===4:c.type!==4)&&match(c.name)).sort((a,b)=>String(a[1].name).localeCompare(String(b[1].name)));if(!rows.length)items.push(small('No matching items. Open the server and try again.'));for(const [id,c] of rows){const exists=Object.prototype.hasOwnProperty.call(list[g]?.[kind]??{},id);const parent=recordName(snow(c.parent_id)||snow(c.parentId),'Uncategorized');items.push(row(String(c.name||'Unnamed'),kind==='channels'?parent:null,()=>{const apply=()=>{changeHidden(g,kind,id,c.name,exists,owner);update();};if(!exists&&kind==='categories')confirm('Hide category?','Hide all channels within this category?',apply);else apply();},exists?'Unhide':'Hide'));}}
    const d=lockFor(owner),s=d.session,now=Date.now(),locked=d.locked;
    const [answer,setAnswer]=R.useState('');
    const filtersPending=!blockEqual(blockDraft(owner),blockFor(owner));
    const task=s?.phase==='challenge'?s.tasks[s.index]:null;
    R.useEffect(()=>{setAnswer('');},[owner,p,s?.index,s?.failed,task?.prompt]);
    R.useEffect(()=>{if(p!=='lock'||!locked)return;const id=setInterval(update,500);return()=>clearInterval(id);},[p,locked]);
    const action=async fn=>{if(busy||lockBusy||blockBusy||!lockReady)return;setBusy(true);try{await lockChange(owner,x=>{if(locks[owner]!==d&&locks[owner]!==undefined)return false;return fn(x);});update();}finally{setBusy(false);}};
    const advButton=(label,sub,fn,disabled=false)=>h(N.Pressable,{key:label,disabled:disabled||busy||lockBusy||blockBusy||!owner||!lockReady,accessibilityRole:'button',accessibilityState:{disabled:disabled||busy||lockBusy||blockBusy||!owner||!lockReady},onPress:fn,style:{backgroundColor:color.card,padding:14,borderRadius:10,marginBottom:6,opacity:disabled?0.45:1}},text(label,{fontWeight:'600'}),sub?small(sub):null);
    const seconds=t=>Math.ceil(Math.max(0,t-now)/1000);
    if(p==='advanced'){
      const draft=locked?blockFor(owner):blockDraft(owner),dirty=!blockEqual(draft,blockFor(owner)),disabled=!owner||!blockReady||!lockReady||lockBusy||locked||blockBusy;
      const choice=(label,sub,value,action)=>h(N.Pressable,{key:label,disabled,accessibilityRole:'switch',accessibilityState:{checked:value,disabled},onPress:action,style:{flexDirection:'row',alignItems:'center',backgroundColor:color.card,borderRadius:10,padding:14,marginBottom:6,opacity:disabled?0.5:1}},h(N.View,{style:{flex:1,paddingRight:12}},text(label,{fontWeight:'600'}),small(sub)),text(value?'ON':'OFF',{color:value?'#6BDE97':color.sub,fontWeight:'700'}));
      items.push(header('Advanced Block & Ignore'),small('Automatically uses the active account’s blocked and ignored users. Server messages only. Tap each row to change it.'),
        choice('Hide blocked','Remove blocked messages and placeholders.',draft.hideBlocked,()=>{stageBlock(owner,'hideBlocked');update();}),
        choice('Hide replies to blocked','Remove direct replies to blocked users.',draft.hideBlockedReplies,()=>{stageBlock(owner,'hideBlockedReplies');update();}),
        choice('Hide ignored','Remove ignored messages and placeholders.',draft.hideIgnored,()=>{stageBlock(owner,'hideIgnored');update();}),
        choice('Hide replies to ignored','Remove direct replies to ignored users.',draft.hideIgnoredReplies,()=>{stageBlock(owner,'hideIgnoredReplies');update();}));
      items.push(small(locked?'Locked — unlock to change these four filters.':!owner?'No active account.':!blockReady?'Loading settings…':blockBusy?'Saving…':dirty?'Unsaved changes':blockPending.has(owner)?'Saved — reopen channels or restart Discord once.':'Saved settings'));
      if(dirty&&!disabled){items.push(row('Save changes','Save all four switches together.',async()=>{const pending=saveBlock(owner);update();await pending;update();},'Save'),row('Discard changes',null,()=>{if(!isLocked(owner)&&!lockBusy&&owner===account())delete blockDrafts[owner];update();},'Discard'));}
      if(!dirty&&!disabled&&blockPending.has(owner))items.push(row('Restart after saving','Refresh existing chat rows. Force-closing Discord also works.',()=>{if(owner!==account()||blockBusy)return;try{if(typeof ctxRef?.plugin?.requireReload==='function')ctxRef.plugin.requireReload();else N.Alert.alert('Saved','Force-close and reopen Discord.');}catch(_){N.Alert.alert('Saved','Force-close and reopen Discord.');}},'Restart'));
      items.push(row('Help / status',blockStatus,()=>{setNotice(blockReport());update();}),row('Impulse Control Lock',locked?'Locked · Protected filters':'Off · Optional self-control barrier',()=>go('lock')),row('Impulse Control Statistics','Local unlocks and locked streaks.',()=>go('impulsestats')));
      if(blockError)items.push(small(blockError));
    }
    if(p==='lock'){
      items.push(header('Impulse Control Lock'));
      if(!locked){items.push(small('Optional, self-imposed friction. Locks all four filters. Other QoL settings remain available.'),small('Three random challenges per attempt; 15 seconds between failed attempts; five failures allow a 60-second fallback, then a 30-second final confirmation. Recovery Mode remains available.'),advButton('Enable Impulse Control Lock',filtersPending||blockPending.has(owner)?'Save your filter changes and restart before locking.':blockStatus!=='Hook attached'?'Wait for the message filter hook to attach.':blockOn(blockFor(owner))?'You can still unlock using challenges or the timed fallback.':'Turn on at least one filter first.',()=>N.Alert.alert('Enable lock?','You will need to complete the unlock process to change these preferences. Normal plugin manager controls may be replaced by a dedicated Valenced settings shortcut. Emergency recovery remains available.',[{text:'Cancel',style:'cancel'},{text:'Enable lock',onPress:()=>action(x=>{if(!blockOn(blockFor(owner))||!blockEqual(blockDraft(owner),blockFor(owner))||blockPending.has(owner)||blockStatus!=='Hook attached')return false;return lockAccount(x);})}]),!blockOn(blockFor(owner))||filtersPending||blockPending.has(owner)||blockStatus!=='Hook attached'));}
      else{
        items.push(small('Locked · '+formatDuration(now-d.lockedAt)),small('Whole-plugin controls: '+guardStatus));
        if(!s)items.push(advButton('Begin unlock','Complete three different randomized tasks.',()=>action(x=>beginOrResume(x))));
        else if(s.phase==='retry')items.push(small(`${s.failed}/5 failed attempts. A different challenge type will replace ${LABEL[s.lastFailed]||'the failed task'}.`),advButton(seconds(s.until)?`Try again in ${seconds(s.until)}s`:'Start new attempt',null,()=>action(x=>beginOrResume(x)),now<s.until));
        else if(s.phase==='fallback')items.push(small('Five attempts failed. You may use the timed fallback; no more challenges are required.'),advButton(seconds(s.until)?`Fallback available in ${seconds(s.until)}s`:'Request timed unlock',null,()=>action(x=>startConfirm(x)),now<s.until));
        else if(s.phase==='ready')items.push(small('All three tasks completed.'),advButton('Request unlock','Start the 30-second confirmation cooldown.',()=>action(x=>startConfirm(x))));
        else if(s.phase==='confirm')items.push(small('Protected settings remain locked during the cooldown. Other settings remain accessible.'),advButton(seconds(s.until)?`Confirmation available in ${seconds(s.until)}s`:'Confirm unlock','This turns off the lock, not your existing filtering preferences.',()=>action(x=>finishUnlock(x)),now<s.until));
        else if(s.phase==='challenge'&&task){
          items.push(small(`Challenge ${s.index+1} of 3 · ${s.failed}/5 failed attempts`));
          if(s.paused)items.push(advButton('Resume challenge','The same challenge is kept; no reroll.',()=>action(x=>beginOrResume(x))));
          else {
            items.push(text(LABEL[task.type],{fontWeight:'700',fontSize:18}),text(task.prompt,{lineHeight:23}));
            if(task.type==='memory'){
              const show=task.revealAt>0&&now<task.revealAt+8000;
              items.push(text(show?task.display:'••••••',{fontSize:28,letterSpacing:4,textAlign:'center'}),advButton(show?`Remember for ${seconds(task.revealAt+8000)}s`:'View same sequence for 8 seconds','Replaying does not reroll the sequence.',()=>action(x=>{const c=x.session?.tasks[x.session.index];if(!x.locked||x.session?.phase!=='challenge'||x.session.paused||c?.type!=='memory'||c.prompt!==task.prompt||c.answer!==task.answer||(c.revealAt&&Date.now()<c.revealAt+8000))return false;c.revealAt=Date.now();}),show));
            }
            if(task.buttons){
              items.push(h(N.View,{style:{flexDirection:'row',flexWrap:'wrap',gap:7}},...task.buttons.map(b=>h(N.Pressable,{key:b,disabled:busy||lockBusy||task.picked.includes(b),onPress:()=>action(x=>{const c=x.session?.tasks[x.session.index];if(!x.locked||x.session?.phase!=='challenge'||x.session.paused||!c?.buttons?.includes(b)||c.answer!==task.answer||c.type!==task.type||c.picked.includes(b))return false;c.picked.push(b);}),style:{backgroundColor:task.picked.includes(b)?'#42445A':color.card,padding:13,borderRadius:8,minWidth:54}},text(b,{textAlign:'center'})))),small('Selected: '+(task.picked.join(' · ')||'None')),advButton('Clear selections',null,()=>action(x=>{const c=x.session?.tasks[x.session.index];if(!x.locked||x.session?.phase!=='challenge'||x.session.paused||!c?.buttons||c.answer!==task.answer||c.type!==task.type)return false;c.picked=[];}),!task.picked.length));
            }else items.push(h(N.TextInput,{key:'challengeAnswer',value:answer,onChangeText:setAnswer,placeholder:'Your answer',placeholderTextColor:'#92959B',autoCorrect:false,autoCapitalize:'characters',contextMenuHidden:task.type==='transcribe',style:{backgroundColor:color.card,color:color.fg,padding:14,borderRadius:8,fontSize:18}}));
            items.push(advButton('Submit answer',null,()=>action(x=>{const c=x.session?.tasks[x.session.index];if(c?.type!==task.type||c.answer!==task.answer||x.session.index!==s.index||x.session.failed!==s.failed)return false;return applyAnswer(x,answer);}),task.buttons?!task.picked.length:!answer.trim()||(task.type==='memory'&&(!task.revealAt||now<task.revealAt+8000))),advButton('Leave challenge','Keep the lock and resume this same challenge later.',()=>{action(x=>pauseAttempt(x));}));
          }
        }
      }
    }
    if(p==='impulsestats'){
      const stats=d.stats,streak=locked?Math.max(0,now-d.lockedAt):0;items.push(header('Impulse Control Statistics'),small('Stored on this device for the current Discord account. Unlocks are counted without assuming why you unlocked.'),text(`Times unlocked: ${stats.unlocks}`),text(`Challenge attempts started: ${stats.started}`),text(`Attempts paused: ${stats.abandoned}`),text(`Failed attempts: ${stats.failed}`),text(`Timed fallback unlocks: ${stats.fallback}`),text('Current locked streak: '+formatDuration(streak)),text('Longest locked streak: '+formatDuration(Math.max(stats.longestMs,streak))),text('Total time locked: '+formatDuration(stats.totalLockedMs+streak)),advButton('Reset statistics',locked?'Unlock first.':'Clear these local counts.',()=>N.Alert.alert('Reset statistics?','This cannot be undone.',[{text:'Cancel',style:'cancel'},{text:'Reset',onPress:()=>action(x=>{if(x.locked)return false;x.stats=blankStats();})}]),locked));
    }
    if(lockError&&['advanced','lock','impulsestats'].includes(p))items.push(small(lockError));

    if(storageNotice)items.push(small(storageNotice));if(storageNotice&&ready)items.push(row('Retry saving channel preferences',null,async()=>{await persist();update();}));
    if(notice)items.push(text(notice,{fontSize:12,lineHeight:18,marginTop:10}));
    return h(N.ScrollView,{key:page.join(':'),keyboardShouldPersistTaps:'handled',contentContainerStyle:{padding:16,paddingBottom:40,gap:8}},...items.map((v,i)=>R.isValidElement(v)?R.cloneElement(v,{key:(p==='lock'||p==='impulsestats')&&v.key!=null?String(v.key):i}):v));
  }

  exports.default=plugin({jsonStorage:{load:true,default:{strictCategoryCollapse:false,configVersion:25,customChannelHiding:false,hidden:{},hideUnselectedVoicePreviews:true}},async start(ctx){
    ctxRef=ctx;alive=true;ready=false;storageNotice='';enabled=false;collapseRebinds=collapseRefreshes=collapseRefreshSkips=0;collapseRefreshNote='No account refresh requested';auditEvents=auditReads=auditNotifications=auditSkips=0;auditLast='No audit yet';entryRefreshes=entrySkips=0;voicePreviewEnabled=true;hideEnabled=false;reveal=false;hidden={};blockReady=false;blockPrefs={};blockDrafts={};blockPending=new Set();blockBusy=false;blockError='';blockStatus='Off';blockStats=newBlockStats();locks={};lockReady=false;lockBusy=false;lockError='';guardStatus='Not active';
    ctx.cleanup(()=>{alive=false;ready=false;blockReady=false;lockReady=false;stopGuard();stopBlock();stopHide();stop();ctxRef=null;enabled=false;hideEnabled=false;reveal=false;});
    try{const saved=await ctx.jsonStorage.get();if(!alive||ctxRef!==ctx)return;if(!obj(saved)||Array.isArray(saved))throw Error('Unreadable storage');enabled=[17,18,19,20,21,22,23,24,25].includes(saved?.configVersion)&&saved?.strictCategoryCollapse===true;hideEnabled=[18,19,20,21,22,23,24,25].includes(saved?.configVersion)&&saved?.customChannelHiding===true;hidden=cleanHidden(saved?.hidden);voicePreviewEnabled=saved?.hideUnselectedVoicePreviews!==false;blockPrefs=cleanBlock(saved?.blockFiltersV26);blockReady=true;locks=cleanLocks(saved?.[LOCK_KEY]);lockReady=true;}
    catch(_){blockReady=false;lockReady=false;last='Could not load preferences. Restart before changing settings.';storageNotice=last;return;}
    if(!alive||ctxRef!==ctx)return;ready=true;if(enabled){last='Enabled — waiting for Discord to initialize.';schedule(750);}if(hideEnabled)scheduleHide(750);if(blockReady)scheduleBlock();if(lockReady&&anyLocked())scheduleGuard();
  },SettingsComponent:Settings});
  return exports;
})({});
