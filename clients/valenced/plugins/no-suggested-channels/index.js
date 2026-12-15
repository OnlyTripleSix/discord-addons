(function(exports) {
  'use strict';
  Object.defineProperty(exports, Symbol.toStringTag, {value: 'Module'});

  // Only recognize explicit suggestion markers, never a real channel's name.
  const normalized = value => typeof value === 'string' ? value.toLowerCase().replace(/[^a-z]/g, '') : '';
  const names = new Set(['suggested','suggestions','suggestedchannels','suggestedchannel','suggestedcategory','suggestedchannelscategory','suggestedchannelsection','suggestedchannelssection','suggestedsection','channelsuggestions','guildsuggestedchannels','suggestedchannelids','suggestedchannelrows']);
  const marked = value => names.has(normalized(value));
  const markerKeys = ['type','kind','key','id','sectionId','categoryId','sectionType','categoryType','rowType','sectionKey','categoryKey'];
  const flagKeys = ['isSuggested','isSuggestedChannel','isSuggestedCategory','isSuggestedSection'];
  const isObject = value => value !== null && typeof value === 'object';
  function isSuggestion(value) {
    if (!isObject(value)) return false;
    try {
      // A real channel can be named Suggested. Do not inspect channel names.
      return markerKeys.some(key => marked(value[key])) || flagKeys.some(key => value[key] === true);
    } catch (_) { return false; }
  }
  function isSuggestionRow(value, known) {
    if (!isObject(value)) return false;
    if (known.has(value) || isSuggestion(value)) return true;
    for (const key of ['section','category','parentCategory','group','row']) {
      const v = value[key];
      if (marked(v) || (isObject(v) && (known.has(v) || isSuggestion(v)))) return true;
    }
    return false;
  }
  function filterList(list, known) {
    if (!Array.isArray(list)) return list;
    const result = list.filter(row => !isSuggestionRow(row, known));
    return result.length === list.length ? list : result;
  }
  function createRuntime({finders, patcher, refresh, logger}) {
    let active = true, pending;
    const undo = [], watchers = [], patched = new WeakMap(), tracked = new Map(), models = new Set();
    const known = new WeakSet(), recentTargets = new WeakSet();
    const recentSamples = new Set();
    let recentHits = 0, recentRowCalls = 0;
    const info = {hooked:0, reads:0, categories:0, rows:0, errors:0, modelKeys:new Set(), rowKeys:new Set(), categoryKeys:new Set()};
    function warn() { info.errors++; if (info.errors === 1) logger?.warn?.('No Suggested Channels: a channel-list hook could not be applied safely.'); }
    function keysTo(set, obj) { if (!isObject(obj)) return; try { for (const k of Object.keys(obj)) if (set.size < 70 && /^[A-Za-z_$][\w$]*$/.test(k)) set.add(k); } catch (_) {} }
    function recordChange(obj,key,newValue) {
      if (!isObject(obj) || obj[key] === newValue) return false;
      try {
        const descriptor = Object.getOwnPropertyDescriptor(obj,key);
        if (!descriptor || !('value' in descriptor) || !descriptor.writable) return false;
        let record = tracked.get(obj);
        if (!record) {record = new Map(); tracked.set(obj,record);}
        const old = record.get(key);
        if (!old || obj[key] !== old.applied) record.set(key,{descriptor,applied:newValue});
        else old.applied = newValue;
        obj[key] = newValue;
        return obj[key] === newValue;
      } catch (_) {warn();return false;}
    }
    function clearCache(model) {
      // The existing guild-list model uses these nullable cache slots.
      for (const key of ['rows','sections','allChannelsById']) {
        const d = Object.getOwnPropertyDescriptor(model,key);
        if (d && 'value' in d && d.writable) try {model[key] = null;} catch (_) {}
      }
      const d = Object.getOwnPropertyDescriptor(model,'version');
      if (d && d.writable && typeof model.version === 'number') try {model.version++;} catch (_) {}
    }
    function emptyLike(v) {
      if (Array.isArray(v)) return v.length ? [] : v;
      if (v instanceof Map) return v.size ? new Map() : v;
      if (v instanceof Set) return v.size ? new Set() : v;
      if (isObject(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null)) return Object.keys(v).length ? Object.create(Object.getPrototypeOf(v)) : v;
      return v;
    }
    function hideCategory(category) {
      if (!isObject(category)) return false;
      known.add(category); keysTo(info.categoryKeys,category);
      let changed = false;
      for (const k of ['channels','channelIds','shownChannelIds','rows','items','suggestedChannels','suggestedChannelIds']) {
        if (!Object.prototype.hasOwnProperty.call(category,k)) continue;
        const old = category[k], next = emptyLike(old);
        if (next !== old && recordChange(category,k,next)) {changed = true; info.rows += Array.isArray(old) ? old.length : old instanceof Map || old instanceof Set ? old.size : Object.keys(old).length;}
      }
      if (changed) info.categories++;
      return changed;
    }
    function filterCategories(model, key) {
      const old = model[key];
      if (!isObject(old)) return false;
      if (Array.isArray(old)) {
        const next = old.filter(v => !isSuggestionRow(v,known));
        for (const v of old) if (!next.includes(v) && isObject(v)) known.add(v);
        if (next.length !== old.length && recordChange(model,key,next)) {info.categories += old.length-next.length;return true;}
      } else if (old instanceof Map) {
        const next = new Map(old);
        for (const [k,v] of old) if (marked(k) || isSuggestionRow(v,known)) {if(isObject(v)) known.add(v); next.delete(k);}
        if (next.size !== old.size && recordChange(model,key,next)) {info.categories += old.size-next.size;return true;}
      } else if (Object.getPrototypeOf(old) === Object.prototype || Object.getPrototypeOf(old) === null) {
        const next = Object.create(Object.getPrototypeOf(old)); let removed=0;
        for (const [k,v] of Object.entries(old)) {
          if (marked(k) || isSuggestionRow(v,known)) {if (isObject(v)) known.add(v);removed++;}
          else Object.defineProperty(next,k,Object.getOwnPropertyDescriptor(old,k));
        }
        if (removed && recordChange(model,key,next)) {info.categories+=removed;return true;}
      }
      return false;
    }
    function filterResult(result) {
      if (Array.isArray(result)) {
        for (const row of result.slice(0,12)) keysTo(info.rowKeys,row);
        const next=filterList(result,known);info.rows+=result.length-next.length;return next;
      }
      if (!isObject(result)) return result;
      return processModel(result);
    }
    function hook(target,key,callback) {
      if (!target || typeof target[key] !== 'function') return;
      let set=patched.get(target);if (!set){set=new Set();patched.set(target,set);}
      if(set.has(key)) return;
      try {
        const cancel=patcher.instead(target,key,function(args,original){
          const result=Reflect.apply(original,this,args);
          if(!active) return result;
          try{return callback(result,this,args);}catch(_){warn();return result;}
        });
        if(typeof cancel==='function'){set.add(key);undo.push(cancel);info.hooked++;}
      } catch(_){warn();}
    }
    function collectionSize(value) {
      if(Array.isArray(value)) return value.length;
      if(value instanceof Map || value instanceof Set) return value.size;
      if(isObject(value)) return Object.keys(value).length;
      return value == null ? 'null' : typeof value;
    }
    function describeRecents(model,cat) {
      const fields = Object.keys(cat).slice(0,24).map(k => k + ':' + collectionSize(cat[k]));
      const methods = [];
      for(let p=Object.getPrototypeOf(cat),i=0;p&&p!==Object.prototype&&i<3;p=Object.getPrototypeOf(p),i++) {
        for(const k of Object.getOwnPropertyNames(p)) if(k!=='constructor' && typeof Object.getOwnPropertyDescriptor(p,k)?.value==='function' && !methods.includes(k)) methods.push(k);
      }
      const sample = 'Opt-in '+String(model.optInEnabled)+'; recent section '+String(model.recentsSectionNumber??'none')+'; '+fields.join(', ')+'; methods '+methods.slice(0,20).join(', ');
      if(recentSamples.size<3) recentSamples.add(sample);
    }
    function handleRecents(model) {
      const cat = model.recentsCategory;
      if(!isObject(cat)) return false;
      describeRecents(model,cat);
      // In opt-in servers the synthetic recents bucket is the candidate for Suggested.
      // Never clear real categories or the user's opted-in channel set.
      const normal = Object.values(model.categories??{});
      if(model.optInEnabled!==true || normal.includes(cat) || cat===model.noParentCategory || cat===model.favoritesCategory || cat===model.voiceChannelsCategory) {
        recentTargets.delete(cat); return false;
      }
      recentTargets.add(cat); recentHits++;
      let changed=hideCategory(cat);
      for(const k of ['recentChannels','recentChannelIds','visibleChannelIds','renderedRows','channelRows']) {
        const old=cat[k], next=emptyLike(old);
        if(next!==old && recordChange(cat,k,next)) {info.rows+=Number(collectionSize(old))||0;changed=true;}
      }
      // Filter the synthetic category at the producer, not the paired section-count array.
      for(let p=cat,i=0;p&&p!==Object.prototype&&i<4;p=Object.getPrototypeOf(p),i++) {
        for(const k of ['getRows','getChannelRows','getShownChannelIds','getChannelIds','getVisibleChannelIds']) {
          if(typeof Object.getOwnPropertyDescriptor(p,k)?.value!=='function') continue;
          hook(p,k,(result,receiver)=>{
            if(!recentTargets.has(receiver)) return result;
            recentRowCalls++;
            if(Array.isArray(result)&&result.length){info.rows+=result.length;return [];}
            if(result instanceof Map && result.size){info.rows+=result.size;return new Map();}
            if(result instanceof Set && result.size){info.rows+=result.size;return new Set();}
            return result;
          });
        }
      }
      return changed;
    }
    function processModel(model) {
      info.reads++; keysTo(info.modelKeys,model);
      let changed=handleRecents(model);
      // Explicit synthetic category slots are safe to empty; no preference writes.
      for (const key of Object.keys(model)) {
        if (!marked(key)) continue;
        const value=model[key];
        if (Array.isArray(value)||value instanceof Set||value instanceof Map) {
          const empty=emptyLike(value);
          if(empty!==value && recordChange(model,key,empty)){info.rows+=value.length??value.size;changed=true;}
        } else if (isObject(value)) {
          if (/category|section/.test(normalized(key)) || 'channels' in value) changed=hideCategory(value)||changed;
          else {const empty=emptyLike(value);if(empty!==value && recordChange(model,key,empty)) {info.rows+=Object.keys(value).length;changed=true;}}
        }
      }
      for(const key of ['categories','channelCategories']) if(Object.prototype.hasOwnProperty.call(model,key)) changed=filterCategories(model,key)||changed;
      if(changed){models.add(model);clearCache(model);}
      // Filter explicit markers from already-computed list data. Do not guess numeric section boundaries.
      for(const key of ['rows','channelRows','sections','channelSections']) {
        if(!Array.isArray(model[key])) continue;
        const old=model[key];for(const row of old.slice(0,12)) keysTo(info.rowKeys,row);
        const next=filterList(old,known);
        // Parallel numeric section counts must not be invalidated independently.
        const paired = key==='rows' && Array.isArray(model.sections) && model.sections.some(v=>typeof v==='number');
        if(!paired && next!==old && recordChange(model,key,next)){info.rows+=old.length-next.length;models.add(model);}
      }
      const proto=Object.getPrototypeOf(model);
      if(proto && proto!==Object.prototype) for(const key of ['getRows','getChannelRows','getSections','getChannelSections']) {
        if(Object.prototype.hasOwnProperty.call(proto,key)) hook(proto,key,result=>Array.isArray(result)?filterResult(result):result);
      }
      return model;
    }
    function install(module) {
      const p=module?.default?.prototype;
      if(!p || typeof p.getGuild!=='function'||typeof p.getGuildChannelRowsOnly!=='function') return;
      hook(p,'getGuild',filterResult);hook(p,'getGuildChannelRowsOnly',filterResult);
    }
    function queueRefresh(){if(pending)clearTimeout(pending);pending=setTimeout(()=>{pending=undefined;if(active)refresh();},0);}
    function start(){
      const filter=finders.filters.createFilterGenerator(function([],id,exp){
        return !valenced.modules.metro.isModuleExportBad(exp)&&typeof exp?.default==='function'&&typeof exp.default.prototype?.getGuild==='function'&&typeof exp.default.prototype?.getGuildChannelRowsOnly==='function';
      },()=> 'itstriplesix.no-suggested-channels.guild-list.v1',finders.filters.FilterScopes.Initialized)();
      try{install(finders.lookupModule(filter,{initialize:false,returnNamespace:true})[0]);}catch(_){warn();}
      try{const cancel=finders.getModules(filter,()=>{if(active){install(finders.lookupModule(filter,{initialize:false,returnNamespace:true})[0]);queueRefresh();}},{initialize:false,returnNamespace:true,max:1});if(typeof cancel==='function')watchers.push(cancel);}catch(_){warn();}
      queueRefresh();
    }
    function stop(){
      active=false;if(pending)clearTimeout(pending);
      for(const cancel of watchers.reverse())try{cancel();}catch(_){}
      for(const cancel of undo.reverse())try{cancel();}catch(_){}
      // Restore only values that remain ours; never overwrite later native changes.
      for(const [obj,fields] of tracked) for(const [key,record] of fields) try{if(obj[key]===record.applied)Object.defineProperty(obj,key,record.descriptor);}catch(_){}
      for(const model of models)try{clearCache(model);}catch(_){}
      tracked.clear();models.clear();refresh();
    }
    function diagnostics(){return ['Hooks installed: '+info.hooked,'Channel-list reads: '+info.reads,'Suggestion groups removed: '+info.categories,'Suggestion entries removed: '+info.rows,'Hook errors: '+info.errors,'Opt-in recent bucket hits: '+recentHits,'Recent producer calls: '+recentRowCalls,'','Recent bucket details: '+([...recentSamples].join('\n')||'none'),'','Model fields: '+([...info.modelKeys].join(', ')||'none'),'Row fields: '+([...info.rowKeys].join(', ')||'none'),'Suggestion group fields: '+([...info.categoryKeys].join(', ')||'none')].join('\n');}
    return {start,stop,diagnostics,processModel,filterResult,install,info};
  }
  let runtime;
  exports.default=plugin({
    start(ctx){
      const refresh=()=>{try{valenced.discord.flux.Stores.ChannelListStore?.emitChange?.();valenced.discord.flux.Stores.GuildChannelStore?.emitChange?.();}catch(_){}};
      const instance=createRuntime({finders:valenced.modules.finders,patcher:valenced.patcher,logger:ctx.logger,refresh});
      runtime=instance;ctx.cleanup(()=>{instance.stop();if(runtime===instance)runtime=undefined;});instance.start();
    }
  });
  return exports;
})({});
