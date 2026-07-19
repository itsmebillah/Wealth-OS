(function(root,factory){
  var api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.wealthNativeNotifications=api;
})(typeof window!=='undefined'?window:globalThis,function(root){
  'use strict';
  var STORAGE_KEY='wealthos_native_notification_delivery_v2';
  var LEGACY_KEY='wealthos_native_notification_delivery_v1';
  var ONBOARDING_KEY='wealthos_native_notification_onboarding_v1';
  var MESSAGE_TYPE='WEALTH_OS_SHOW_NOTIFICATION';
  var ROUTE_TYPE='WEALTH_OS_NOTIFICATION_CLICK';
  function supported(){return Boolean(root&&root.Notification&&root.navigator&&root.navigator.serviceWorker);}
  function permission(){return supported()?root.Notification.permission:'unsupported';}
  function defaults(){return {delivered:{},pending:{},history:[],preferences:{enabled:true,sound:true,vibration:true}};}
  function readState(){
    if(!root||!root.localStorage)return defaults();
    try{
      var parsed=JSON.parse(root.localStorage.getItem(STORAGE_KEY)||'null');
      if(!parsed){var legacy=JSON.parse(root.localStorage.getItem(LEGACY_KEY)||'{}');parsed=defaults();parsed.delivered=legacy||{};}
      parsed.delivered=parsed.delivered||{};parsed.pending=parsed.pending||{};parsed.history=Array.isArray(parsed.history)?parsed.history:[];
      parsed.preferences=Object.assign(defaults().preferences,parsed.preferences||{});return parsed;
    }catch(error){return defaults();}
  }
  function writeState(state){if(!root||!root.localStorage)return;try{root.localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch(error){}}
  function notificationKey(item){return String(item&&item.id||'');}
  function route(item){return {id:notificationKey(item),actionType:item.actionType||'page',targetId:item.targetId||item.fallbackPage||'notifications',fallbackPage:item.fallbackPage||'notifications',periodType:item.periodType||''};}
  function payload(item){
    var preferences=readState().preferences;
    return {type:MESSAGE_TYPE,notification:{id:notificationKey(item),title:item.title||'Wealth OS',options:{body:item.message||'',icon:'/icons/icon-192.png',badge:'/icons/favicon-32.png',tag:'wealth-os-'+notificationKey(item),renotify:false,silent:preferences.sound===false,vibrate:preferences.vibration===false?[]:[200,100,200],timestamp:Date.parse(item.createdAtRaw||'')||Date.now(),data:route(item)}}};
  }
  async function registration(){if(!supported())return null;try{return await root.navigator.serviceWorker.ready;}catch(error){return null;}}
  async function serviceWorkerStatus(){var worker=await registration();return worker?(worker.active?'active':'registered'):'unavailable';}
  async function requestPermission(){if(!supported())return 'unsupported';if(root.Notification.permission!=='default')return root.Notification.permission;return root.Notification.requestPermission();}
  function record(state,item,status,error,ownerId){
    var key=notificationKey(item),owner=String(ownerId||'device'),now=new Date().toISOString(),existing=state.history.find(function(row){return row.id===key&&String(row.ownerId||'device')===owner;});
    var row={id:key,ownerId:owner,title:item.title||'Wealth OS',date:item.createdAtRaw||now,delivered:status==='delivered',read:existing?!!existing.read:false,clicked:existing?!!existing.clicked:false,status:status,lastAttempt:now,error:error?String(error.message||error):''};
    state.history=[row].concat(state.history.filter(function(entry){return !(entry.id===key&&String(entry.ownerId||'device')===owner);})).slice(0,120);
  }
  function ownerKey(ownerId,id){return String(ownerId||'device')+':'+id;}
  async function performDelivery(items,ownerId,force){
    var state=readState(),prefs=state.preferences;
    if(!supported()||permission()!=='granted'||prefs.enabled===false)return {delivered:0,failed:0,permission:permission()};
    var pending=Object.keys(state.pending).map(function(key){return state.pending[key];}).filter(function(entry){return entry&&entry.item&&String(entry.ownerId||'device')===String(ownerId||'device');}).map(function(entry){return entry.item;});
    var candidates=pending.concat(items||[]),seen={},visible=candidates.filter(function(item){var id=notificationKey(item),key=ownerKey(ownerId,id);if(!id||seen[key]||(!force&&item.readStatus!=='Unread')||state.delivered[key])return false;seen[key]=true;return true;});
    var worker=await registration();
    if(!worker){visible.forEach(function(item){var key=ownerKey(ownerId,notificationKey(item)),error=new Error('Service worker unavailable');state.pending[key]={item:item,ownerId:ownerId||'device',attemptedAt:new Date().toISOString(),error:error.message};record(state,item,'failed',error,ownerId);});writeState(state);return {delivered:0,failed:visible.length,permission:permission(),serviceWorker:'unavailable'};}
    var delivered=0,failed=0;
    for(var i=0;i<visible.length;i+=1){
      var item=visible[i],key=ownerKey(ownerId,notificationKey(item)),message=payload(item);
      try{await worker.showNotification(message.notification.title,message.notification.options);state.delivered[key]=new Date().toISOString();delete state.pending[key];record(state,item,'delivered',null,ownerId);delivered+=1;}
      catch(error){state.pending[key]={item:item,ownerId:ownerId||'device',attemptedAt:new Date().toISOString(),error:String(error.message||error)};record(state,item,'failed',error,ownerId);failed+=1;}
    }
    writeState(state);return {delivered:delivered,failed:failed,permission:permission()};
  }
  async function deliver(items,ownerId,force){
    if(root&&root.navigator&&root.navigator.locks&&root.navigator.locks.request)return root.navigator.locks.request('wealth-os-native-delivery',function(){return performDelivery(items,ownerId,force);});
    return performDelivery(items,ownerId,force);
  }
  async function sendTest(ownerId){return deliver([{id:'native-test-'+Date.now(),title:'🔔 Wealth OS',message:"Notifications are working correctly.\nYou're ready to receive reminders.",actionType:'page',targetId:'notifications',fallbackPage:'notifications',createdAtRaw:new Date().toISOString(),readStatus:'Unread'}],ownerId||'device',true);}
  function setPreferences(changes){var state=readState();state.preferences=Object.assign(state.preferences,changes||{});writeState(state);return state.preferences;}
  function history(ownerId){return readState().history.filter(function(row){return !ownerId||String(row.ownerId||'device')===String(ownerId);}).slice(0,30);}
  function mark(id,changes){var state=readState(),row=state.history.find(function(entry){return entry.id===String(id||'');});if(row)Object.assign(row,changes||{});writeState(state);}
  function onboardingStatus(ownerId){try{return root.localStorage.getItem(ONBOARDING_KEY+':'+String(ownerId||'device'))||'new';}catch(error){return 'new';}}
  function setOnboardingStatus(value,ownerId){try{root.localStorage.setItem(ONBOARDING_KEY+':'+String(ownerId||'device'),value);}catch(error){}return value;}
  function listenForClicks(handler){if(!supported()||typeof handler!=='function')return;root.navigator.serviceWorker.addEventListener('message',function(event){if(event.data&&event.data.type===ROUTE_TYPE){var item=event.data.notification||{};mark(item.id,{clicked:true,read:true,status:'clicked'});handler(item);}});}
  return Object.freeze({MESSAGE_TYPE:MESSAGE_TYPE,ROUTE_TYPE:ROUTE_TYPE,supported:supported,permission:permission,requestPermission:requestPermission,serviceWorkerStatus:serviceWorkerStatus,deliver:deliver,sendTest:sendTest,payload:payload,history:history,preferences:function(){return readState().preferences;},setPreferences:setPreferences,markRead:function(id){mark(id,{read:true});},markClicked:function(id){mark(id,{clicked:true,read:true,status:'clicked'});},onboardingStatus:onboardingStatus,setOnboardingStatus:setOnboardingStatus,listenForClicks:listenForClicks});
});
