(function(exports){
  'use strict';
  Object.defineProperty(exports,Symbol.toStringTag,{value:'Module'});
  const ID='dev.itstriplesix.settings-pins',PREFIX='ITS666_VALENCED_PIN_',VERSION='0.1.5-beta6';
  const KNOWN=[
    ['dev.itstriplesix.account-switcher','Account Switcher','UserIcon'],
    ['dev.itstriplesix.purge-tools','Purge Tools','TrashIcon'],
    [ID,'Settings Pins','PuzzlePieceIcon'],
    ['dev.itstriplesix.quick-mock','Quick Mock','PencilIcon'],
    ['dev.itstriplesix.hidden-channels','Hidden Channels','LockIcon'],
    ['dev.itstriplesix.autoconvert','AutoConvert','PuzzlePieceIcon'],
    ['dev.itstriplesix.no-suggested-channels','Fuck your suggestion','PuzzlePieceIcon'],
    ['dev.itstriplesix.six-qol',"Six's QoL",'PuzzlePieceIcon']
  ];
  const known=new Map(KNOWN.map(([id,name,icon])=>[id,{id,name,icon}]));
  const defaults=new Set([KNOWN[0][0],KNOWN[1][0]]);
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const safe=(fn,d=null)=>{try{return fn()??d}catch(_){return d}};
  const validId=id=>typeof id==='string'&&id.length<=160&&/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(id)&&!['__proto__','constructor','prototype'].includes(id);
  const validKey=k=>typeof k==='string'&&k.length>0&&k.length<=256&&!['__proto__','constructor','prototype'].includes(k);
  const protectedKey=k=>!validKey(k)||/^valenced|^reload$|recovery|(?:six[_ .-]*qol.*locked|locked.*six[_ .-]*qol)|^ITS666_VALENCED_PIN_/i.test(k);
  const rowKey=id=>PREFIX+encodeURIComponent(id);
  const clone=x=>JSON.parse(JSON.stringify(x));
  function stable(v){return Array.isArray(v)?v.map(stable):object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v}
  const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
  function clean(raw){
    const out={version:2,pins:{},shortcuts:{},manual:{}};
    if(!object(raw))return out;
    for(const [k,v] of Object.entries(object(raw.pins)?raw.pins:{}))if(validId(k)&&typeof v==='boolean')out.pins[k]=v;
    for(const [k,v] of Object.entries(object(raw.shortcuts)?raw.shortcuts:{}))if(validKey(k)&&typeof v==='boolean')out.shortcuts[k]=v;
    for(const [k,v] of Object.entries(object(raw.manual)?raw.manual:{}))if(validId(k)&&!known.has(k)&&object(v))out.manual[k]={name:typeof v.name==='string'&&v.name.trim()?v.name.trim().slice(0,100):k};
    return out;
  }
  function createManager(ctx,raw){
    if(!object(raw))throw Error('Settings storage could not be loaded');
    const api=ctx.pluginSettings, U=ctx.unscoped;
    let state=clean(raw),extras=clone(raw),saved=clone(state),live=false,ready=false,queue=Promise.resolve(),busy=0,error='',timer=null,retry=0,hiddenRef=null,unsubscribeHidden=null,unsubscribeReady=null,revision=0,overrideGeneration=0,taps=0,lastTap=null,nativeTimer=null;
    const delays=[100,250,500,1000,2000,4000,8000,15000],listeners=new Set(),rows=new Map(),overrides=new Map(),learned=new Map(),installed=new Map();
    let scanTask=null,scanTimer=null,scanAttempts=0,scanStatus='Not scanned yet',scanCount=0;
    const settings=()=>U.discord.modules.settings;
    const publicAvailable=()=>typeof api?.hasPluginSettings==='function'&&typeof api?.openPluginSettings==='function';
    const available=id=>publicAvailable()&&safe(()=>api.hasPluginSettings(id),false)===true;
    const privatePlugins=()=>safe(()=>U.hidden.plugins.internal);
    const privateSettings=()=>safe(()=>U.hidden.discord.settings);
    const notify=()=>{for(const fn of [...listeners])safe(fn)};
    const refreshNative=()=>safe(()=>settings().refreshSettings());
    function scheduleNativeRefresh(){if(nativeTimer!==null)clearTimeout(nativeTimer);nativeTimer=setTimeout(()=>{nativeTimer=null;if(live)refreshNative()},180)}
    const pinned=id=>own(state.pins,id)?state.pins[id]===true:defaults.has(id);
    const visible=key=>protectedKey(key)||state.shortcuts[key]!==false;
    function catalog(){
      const result=new Map(known);
      for(const [id,meta] of installed)result.set(id,meta);
      for(const [id,meta] of learned)result.set(id,meta);
      for(const id of Object.keys(state.pins))if(!result.has(id))result.set(id,{id,name:id,icon:'PuzzlePieceIcon'});
      for(const [id,data] of Object.entries(state.manual))result.set(id,{id,name:data.name,icon:result.get(id)?.icon||'PuzzlePieceIcon'});
      return [...result.values()].map(x=>({...x,pinned:pinned(x.id),available:available(x.id),manual:own(state.manual,x.id),known:known.has(x.id)})).sort((a,b)=>a.name.localeCompare(b.name));
    }
    const describe=id=>{const meta=learned.get(id)||installed.get(id)||known.get(id)||{id,name:id,icon:'PuzzlePieceIcon'};return {...meta,name:state.manual[id]?.name||meta.name}};
    function toast(message){safe(()=>U.discord.actions.ToastActionCreators.open('SETTINGS_PINS',{text:message}))}
    function open(id){if(!live||!available(id)){toast('Enable the plugin first and check that it has settings.');return false}try{api.openPluginSettings(id);return true}catch(_){toast('Could not open plugin settings.');return false}}
    function cancelTimer(){if(timer!==null){clearTimeout(timer);timer=null}}
    function later(){if(!live||timer!==null)return;timer=setTimeout(()=>{timer=null;sync()},delays[Math.min(retry++,delays.length-1)])}
    function cleanupRow(id){const f=rows.get(id);rows.delete(id);if(f)safe(f)}
    function register(meta){
      if(rows.has(meta.id))return true;
      const id=meta.id,key=rowKey(id),m=settings();let unregister=null,remove=null;
      try{
        unregister=m.registerSettingsItem(key,{parent:null,type:'pressable',withArrow:true,useTitle:()=>describe(id).name,IconComponent:()=>U.react.React.createElement(api.components.PluginIcon,{icon:describe(id).icon,size:20}),usePredicate:()=>live&&pinned(id)&&available(id),onPress:()=>open(id)});
        if(typeof unregister!=='function')throw Error('No settings cleanup');
        remove=m.addSettingsItemToSection('VALENCED',key,-1);
        if(typeof remove!=='function')throw Error('No section cleanup');
        rows.set(id,()=>{safe(remove);safe(unregister)});return true;
      }catch(_){if(typeof remove==='function')safe(remove);if(typeof unregister==='function')safe(unregister);return false}
    }
    // Optional compatibility mode. Only access internal registries when Developer Mode already exposed them.
    function restoreOverride(key,rec){
      try{if(rec.item.usePredicate===rec.wrapper){if(rec.descriptor)Object.defineProperty(rec.item,'usePredicate',rec.descriptor);else delete rec.item.usePredicate}}catch(_){}
      overrides.delete(key);
    }
    function shortcutRows(){const p=privateSettings();if(!p)return [];const list=safe(()=>p.sSections.VALENCED.settings,[]);if(!Array.isArray(list))return [];return [...new Set(list)].filter(k=>!protectedKey(k)).map(key=>({key,item:safe(()=>p.sConfig[key])})).filter(({item})=>item&&item.parent===null&&['route','pressable'].includes(item.type));}
    function syncOverrides(){
      const found=shortcutRows(),current=new Map(found.map(x=>[x.key,x.item]));
      for(const [key,rec] of [...overrides])if(current.get(key)!==rec.item||rec.item.usePredicate!==rec.wrapper)restoreOverride(key,rec);
      for(const {key,item} of found){if(overrides.has(key))continue;const d=Object.getOwnPropertyDescriptor(item,'usePredicate');if(d&&(!('value'in d)||!d.configurable||!d.writable))continue;if(!d&&(!Object.isExtensible(item)||'usePredicate'in item))continue;const prev=typeof item.usePredicate==='function'?item.usePredicate:null;
        const wrapper=function(...args){const native=prev?Reflect.apply(prev,this,args):true;return native&&visible(key)};
        try{item.usePredicate=wrapper;if(item.usePredicate===wrapper)overrides.set(key,{item,descriptor:d,wrapper,generation:++overrideGeneration})}catch(_){}
      }
    }
    // Valenced 1.3.0 exposes the native installed-plugin inventory independently
    // of Developer Mode. Read the list only; never execute, log, persist or share
    // scripts, sources, errors or other fields returned by the bridge.
    function cancelScanRetry(){if(scanTimer!==null){clearTimeout(scanTimer);scanTimer=null}}
    function discover(reset=false){
      if(!live)return Promise.resolve(false);
      if(reset){scanAttempts=0;cancelScanRetry()}
      if(scanTask)return scanTask;
      const token=revision;
      scanStatus='Scanning installed plugins…';notify();
      const task=Promise.resolve().then(async()=>{
        const bridge=U.modules?.native;
        if(typeof bridge?.callNativeMethod!=='function')throw Error('Installed-plugin inventory unavailable');
        const response=await bridge.callNativeMethod('valenced.plugins.list',[]);
        // Public bridge unwraps the outer result; plugin system adds its own envelope.
        if(!object(response)||own(response,'error')||!Array.isArray(response.result))throw Error('Installed-plugin inventory unavailable');
        const next=new Map();
        for(const item of response.result){
          if(!object(item)||item.internal===true)continue;
          const m=item.manifest;
          if(!object(m)||!validId(m.id)||typeof m.name!=='string'||!m.name.trim())continue;
          const icon=typeof m.icon==='string'&&m.icon.length<=4096?m.icon:'PuzzlePieceIcon';
          next.set(m.id,{id:m.id,name:m.name.trim().slice(0,100),icon});
        }
        if(!live||token!==revision)return false;
        installed.clear();for(const [id,meta] of next)installed.set(id,meta);
        scanCount=next.size;scanStatus='Discovered '+scanCount+' installed plugins';scanAttempts=0;cancelScanRetry();
        sync();return true;
      }).catch(()=>{
        if(!live||token!==revision)return false;
        scanStatus='Automatic discovery unavailable — saved pins retained';notify();
        if(scanAttempts<3&&scanTimer===null){const delay=[500,1500,4000][scanAttempts++];scanTimer=setTimeout(()=>{scanTimer=null;discover()},delay)}
        return false;
      }).finally(()=>{if(scanTask===task)scanTask=null});
      scanTask=task;return task;
    }
    function syncHidden(){
      const p=privatePlugins();if(p!==hiddenRef){if(unsubscribeHidden)safe(unsubscribeHidden);unsubscribeHidden=null;hiddenRef=p;const emitter=p?.pEmitter;if(typeof emitter?.on==='function'&&typeof emitter?.off==='function'){const events=['register','unregister','stateUpdate','statusUpdate','metadataUpdate'],fn=()=>requestSync();const added=[];for(const ev of events){try{emitter.on(ev,fn);added.push(ev)}catch(_){}}unsubscribeHidden=()=>{for(const ev of added)safe(()=>emitter.off(ev,fn))}}}
      if(p?.pList&&typeof p.pList.values==='function'){
        try{const next=new Map();for(const item of p.pList.values()){const m=item?.manifest;if(!validId(m?.id)||typeof m?.name!=='string')continue;next.set(m.id,{id:m.id,name:m.name.slice(0,100),icon:typeof m.icon==='string'?m.icon:'PuzzlePieceIcon'})}learned.clear();for(const [id,x] of next)learned.set(id,x)}catch(_){}
      }
      // If Developer Mode disappears, retain metadata only for saved or manually registered plugins.
      else for(const id of [...learned.keys()])if(!own(state.pins,id)&&!own(state.manual,id))learned.delete(id);
      syncOverrides();
    }
    function sync(){
      if(!live)return false;
      if(!ready&&safe(()=>settings().isSettingsModulesLoaded(),false))ready=true;
      if(!ready||!publicAvailable()){later();notify();return false}
      try{syncHidden();const list=catalog(),ids=new Set(list.map(x=>x.id));for(const id of [...rows.keys()])if(!ids.has(id))cleanupRow(id);let ok=true;for(const meta of list)if(!register(meta))ok=false;if(!ok){later();notify();return false}cancelTimer();retry=0;notify();scheduleNativeRefresh();return true}catch(_){later();notify();return false}
    }
    let syncQueued=false;
    function requestSync(){if(!live||syncQueued)return;syncQueued=true;const token=revision;Promise.resolve().then(()=>{syncQueued=false;if(live&&token===revision)sync()}).catch(()=>{})}
    // Display state is updated synchronously, independently of disk I/O.
    // Every accepted snapshot is saved in order; a slow or failed save must not
    // replace newer UI state. A failed write remains visible as unsaved, with retry.
    function persist(next){
      const token=revision;busy++;notify();
      const job=queue.catch(()=>{}).then(async()=>{
        const payload={...extras,...next};
        try{
          await ctx.jsonStorage.set(clone(payload),true);
          let read=await ctx.jsonStorage.get();
          if(!object(read)||!same(clean(read),next)){
            // Some native storage implementations can finish a read before a write settles.
            await new Promise(resolve=>setTimeout(resolve,120));
            read=await ctx.jsonStorage.get();
          }
          if(!object(read)||!same(clean(read),next))throw Error('Saved data did not match the requested change');
          extras=clone(read);saved=clone(next);error='';return true;
        }catch(e){error='Changes are active for this session but could not be saved. '+String(e?.message||e).slice(0,180);throw e}
      });
      queue=job.catch(()=>{});
      return job.finally(()=>{busy--;if(live&&token===revision)notify()});
    }
    function mutate(fn){
      if(!live)return Promise.reject(Error('Plugin is not active'));
      try{
        const next=clone(state);fn(next);state=next;
        // Notify only after state changes; native shortcut predicates see the same value.
        requestSync();return persist(clone(next));
      }catch(e){return Promise.reject(e)}
    }
    function start(){
      if(live)return;live=true;revision++;try{const m=settings();unsubscribeReady=m.onSettingsModulesLoaded(()=>{if(live){ready=true;sync()}});if(!ready&&safe(()=>m.isSettingsModulesLoaded(),false)){ready=true;sync()}}catch(_){ready=false}
      discover(true);
      if(!ready){const tick=()=>{if(!live)return;try{const m=settings();if(m.isSettingsModulesLoaded?.()){ready=true;sync();return}}catch(_){}timer=setTimeout(()=>{timer=null;tick()},1000)};if(timer===null)timer=setTimeout(()=>{timer=null;tick()},1000)}
    }
    async function stop(){if(!live){await queue;return}live=false;revision++;cancelTimer();cancelScanRetry();if(nativeTimer!==null){clearTimeout(nativeTimer);nativeTimer=null}if(unsubscribeReady)safe(unsubscribeReady);if(unsubscribeHidden)safe(unsubscribeHidden);unsubscribeReady=unsubscribeHidden=null;for(const [key,rec] of [...overrides])restoreOverride(key,rec);for(const id of [...rows.keys()])cleanupRow(id);refreshNative();await queue;listeners.clear()}
    return {start,stop,catalog,open,refresh(){sync();return discover(true)},subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},
      retrySave(){return live?persist(clone(state)):Promise.reject(Error('Plugin is not active'))},
      setPinned(id,value){if(typeof value!=='boolean')return Promise.reject(Error('Invalid switch value'));if(!validId(id)||!catalog().some(x=>x.id===id))return Promise.reject(Error('Unknown plugin'));return mutate(n=>{n.pins[id]=value===true;if(value===true&&!known.has(id)&&!own(n.manual,id)&&(learned.has(id)||installed.has(id)))n.manual[id]={name:describe(id).name}})},
      togglePin(id){if(!validId(id)||!catalog().some(x=>x.id===id))return Promise.reject(Error('Unknown plugin'));const next=!pinned(id);taps++;lastTap={id,name:describe(id).name,value:next};return this.setPinned(id,next)},
      toggleShortcut(key){if(protectedKey(key)||!overrides.has(key))return Promise.reject(Error('Protected or unavailable shortcut'));return this.setShortcutVisible(key,!visible(key))},
      addManual(id,name){id=String(id).trim();name=String(name??'').trim().slice(0,100);if(!validId(id))return Promise.reject(Error('Enter a valid plugin ID, not its display name.'));if(known.has(id))return mutate(n=>{n.pins[id]=true});return mutate(n=>{n.manual[id]={name:name||learned.get(id)?.name||installed.get(id)?.name||id};n.pins[id]=true})},
      removeManual(id){if(known.has(id))return Promise.reject(Error('Built-in entries cannot be removed'));return mutate(n=>{delete n.manual[id];delete n.pins[id]})},
      existing(){return shortcutRows().filter(x=>overrides.has(x.key)).map(x=>({...x,visible:visible(x.key),generation:overrides.get(x.key).generation}))},
      setShortcutVisible(key,value){if(protectedKey(key)||!overrides.has(key))return Promise.reject(Error('Protected or unavailable shortcut'));return mutate(n=>{n.shortcuts[key]=value===true})},
      status(){return {live,ready,publicAvailable:publicAvailable(),developerAccess:!!privatePlugins()&&!!privateSettings(),busy:busy>0,dirty:!same(state,saved),error,registered:rows.size,advanced:overrides.size,scanStatus,scanCount,taps,lastTap:lastTap?{...lastTap,active:pinned(lastTap.id),saved:own(saved.pins,lastTap.id)?saved.pins[lastTap.id]===true:defaults.has(lastTap.id),registered:rows.has(lastTap.id),available:available(lastTap.id)}:null}},
      // All existing pins stay on disk even when the corresponding plugin is disabled.
    };
  }
  let manager=null,ctxRef=null,epoch=0,loadError='';
  // A native useTitle implementation may use React hooks. Render each existing shortcut
  // in its own component, with a fresh key if its native settings object is replaced.
  function ExistingShortcut({U,row,disabled,onChange}){
    const R=U.react.React,N=U.react.ReactNative,h=R.createElement;
    const title=typeof row.item.useTitle==='function'?row.item.useTitle():row.key;
    const name=typeof title==='string'?title:row.key;
    return h(N.View,{style:{flexDirection:'row',alignItems:'center',paddingVertical:10,borderBottomWidth:1,borderBottomColor:'#3f4147'}},h(N.Text,{style:{flex:1,color:'#f2f3f5',fontSize:15}},name),h(N.TouchableOpacity,{disabled,onPress:()=>onChange(),accessibilityRole:'button',accessibilityLabel:'Show '+name,style:{padding:12,minWidth:88,borderRadius:8,backgroundColor:row.visible?'#375d45':'#444953'}},h(N.Text,{style:{color:'#f2f3f5',textAlign:'center',fontWeight:'600'}},row.visible?'Shown':'Hidden')));
  }
  // Bind the stable ID explicitly, outside the list-building loop. Never read a
  // mutable row variable, index or event to identify the target of a press.
  function runBound(run,action,update,success){
    return function(){const result=run(action,success);update();return result};
  }
  function renderPinRow(p,m,ui){
    const {h,N,label,button,run,update,muted,border,status}=ui;
    const id=String(p.id),name=String(p.name);
    const action=m.togglePin.bind(m,id);
    const remove=m.removeManual.bind(m,id);
    return h(N.View,{key:'plugin-'+id,style:{borderBottomWidth:1,borderBottomColor:border,paddingVertical:10}},
      h(N.View,{style:{flexDirection:'row',alignItems:'center'}},
        h(N.View,{style:{flex:1,paddingRight:8}},label(name,{fontSize:16,fontWeight:'600'}),
          label(p.available?'Settings available':id==='dev.itstriplesix.no-suggested-channels'?'No settings page in the current release':'Settings unavailable — enable/install if needed',{color:muted,fontSize:12,marginTop:4}),
          p.manual?label(id,{color:muted,fontSize:11}):null),
        h(N.TouchableOpacity,{key:'pin-'+id,onPress:runBound(run,action,update),disabled:!p.available&&!p.pinned,accessibilityRole:'button',accessibilityLabel:'Pin '+name,accessibilityHint:id,style:{padding:12,minWidth:90,borderRadius:8,backgroundColor:p.pinned?'#375d45':p.available?'#444953':'#35363a',opacity:!p.available&&!p.pinned?0.5:1}},label(p.pinned?'Pinned':p.available?'Pin':'Unavailable',{fontWeight:'600',textAlign:'center'}))),
      p.manual?button('Remove saved plugin',runBound(run,remove,update,'Saved plugin removed.'),status.busy,'remove-'+id):null);
  }
  function renderExistingRow(p,m,ui,U){
    const action=m.toggleShortcut.bind(m,String(p.key));
    return ui.h(ExistingShortcut,{key:'shortcut-'+p.key+'-'+p.generation,U,row:p,disabled:false,onChange:runBound(ui.run,action,ui.update)});
  }
  function Settings({api}={}){
    const U=api?.unscoped||ctxRef?.unscoped;if(!U)return null;const R=U.react.React,N=U.react.ReactNative;const h=R.createElement;
    const [,update]=R.useReducer(x=>x+1,0),[manualId,setId]=R.useState(''),[manualName,setName]=R.useState(''),[message,setMessage]=R.useState(''),[showUnavailable,setShowUnavailable]=R.useState(false);
    R.useEffect(()=>{const m=manager;const unsub=m?.subscribe(update);m?.refresh();return()=>unsub?.()},[]);
    const text='#f2f3f5',muted='#b5bac1',border='#3f4147';
    const label=(value,style={},key)=>h(N.Text,{key,style:{color:text,fontSize:14,...style}},String(value));
    const button=(title,onPress,disabled=false,key)=>h(N.TouchableOpacity,{key,onPress,disabled,accessibilityRole:'button',style:{padding:12,marginVertical:4,borderRadius:8,backgroundColor:disabled?'#35363a':'#444953'}},label(title,{fontWeight:'600',textAlign:'center'}));
    const run=async(fn,success)=>{try{setMessage('');await fn();if(success)setMessage(success)}catch(e){setMessage(String(e?.message||'Could not complete the change.'))}};
    const m=manager;if(!m)return h(N.View,{style:{padding:16,backgroundColor:'#111214'}},label(loadError||'Settings Pins is loading.'));
    const status=m.status(),all=m.catalog(),items=[];
    items.push(label('Settings Pins',{fontSize:22,fontWeight:'700'},'title'),label('Automatically find installed plugins and pin their settings without Developer Mode. Pins appear when the target provides a settings page.',{color:muted,marginBottom:10},'intro'));
    if(status.error||status.dirty||status.busy){items.push(label(status.busy?'Saving changes…':status.error||'Changes not saved yet.',{color:status.error?'#f23f43':muted,marginVertical:8},'saveStatus'));if(!status.busy&&status.dirty)items.push(button('Retry saving changes',()=>run(()=>m.retrySave(),'Changes saved.'),false,'retrySave'));}
    const last=status.lastTap;
    items.push(label('v'+VERSION+' · Tap count: '+status.taps+' · '+status.registered+' registered shortcuts',{color:muted,fontSize:12,marginTop:8},'buildStatus'));
    if(last)items.push(label(last.name+' ['+last.id+']: requested '+(last.value?'PIN':'UNPIN')+' · active '+(last.active?'ON':'OFF')+' · saved '+(last.saved?'ON':'OFF')+' · shortcut '+(last.registered?'registered':'missing')+' · target '+(last.available?'available':'unavailable'),{color:muted,fontSize:12,marginVertical:5},'lastTap'));
    if(message)items.push(label(message,{color:muted,marginVertical:6},'actionMessage'));
    items.push(label(status.scanStatus,{color:muted,fontSize:12,marginVertical:6},'discoveryStatus'));
    items.push(button('Refresh plugin list',()=>run(async()=>{await m.refresh()}),false,'refresh'));
    items.push(label('Installed plugins and saved pins',{fontSize:17,fontWeight:'700',marginTop:12,marginBottom:4},'section'));
    const ui={h,N,label,button,run,update,muted,border,status};
    const availableRows=all.filter(p=>p.available),unavailableRows=all.filter(p=>!p.available);
    if(!availableRows.length)items.push(label('No available plugin settings found. Enable a plugin or refresh the list.',{color:muted,marginVertical:8},'emptyAvailable'));
    for(const p of availableRows)items.push(renderPinRow(p,m,ui));
    if(unavailableRows.length){
      items.push(button((showUnavailable?'Hide':'Show')+' unavailable entries ('+unavailableRows.length+')',()=>setShowUnavailable(v=>!v),false,'unavailableToggle'));
      if(showUnavailable)for(const p of unavailableRows)items.push(renderPinRow(p,m,ui));
    }
    items.push(label('Add another plugin',{fontSize:17,fontWeight:'700',marginTop:22},'manualTitle'),label('Enter its manifest ID (not its display name). A label is optional. No Developer Mode needed.',{color:muted,marginVertical:6},'manualHelp'));
    const field=(value,onChangeText,placeholder,key)=>h(N.TextInput,{key,value,onChangeText,placeholder,placeholderTextColor:muted,autoCorrect:false,autoCapitalize:'none',style:{color:text,backgroundColor:'#232428',borderColor:border,borderWidth:1,borderRadius:8,padding:12,marginVertical:4},accessibilityLabel:placeholder});
    items.push(field(manualId,setId,'Plugin ID','manualId'),field(manualName,setName,'Display name (optional)','manualName'),button('Add and pin plugin',()=>run(async()=>{await m.addManual(manualId,manualName);setId('');setName('')},'Plugin saved. Its shortcut appears when settings are available.'),status.busy||!manualId.trim(),'addManual'));
    items.push(label('Existing shortcuts (optional advanced controls)',{fontSize:17,fontWeight:'700',marginTop:22},'advancedTitle'));
    if(!status.developerAccess)items.push(label('Developer Mode is off. Automatic plugin discovery and normal pinning do not require it. Hiding shortcuts registered by unrelated plugins still requires Valenced’s optional internal API. Core settings and the Six’s QoL locked recovery shortcut are protected.',{color:muted,marginVertical:8},'advancedOff'));
    else{const existing=m.existing();if(!existing.length)items.push(label('No supported existing shortcuts detected.',{color:muted,marginVertical:8},'emptyAdvanced'));for(const p of existing)items.push(renderExistingRow(p,m,ui,U));}
    items.push(label('v'+VERSION+' · '+status.registered+' registered shortcuts',{color:muted,fontSize:12,marginTop:16},'version'));
    return h(N.ScrollView,{style:{flex:1,backgroundColor:'#111214'},contentContainerStyle:{padding:16,paddingBottom:40}},...items);
  }
  exports.default=plugin({jsonStorage:{load:true,default:{version:2,pins:{},shortcuts:{},manual:{}}},async start(ctx){
    const token=++epoch;ctxRef=ctx;loadError='';let m=null;try{const raw=await ctx.jsonStorage.get();if(token!==epoch)return;m=createManager(ctx,raw);manager=m;ctx.cleanup(()=>m.stop());m.start()}catch(_){loadError='Could not load saved Settings Pins preferences. Reload the app and retry.';if(m)await m.stop()}
  },async stop(){epoch++;const m=manager;manager=null;if(m)await m.stop();ctxRef=null},SettingsComponent:Settings});
  return exports;
})({});
