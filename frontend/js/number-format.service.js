(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.wealthNumberFormat=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  var STORAGE_KEY='wealthos_number_display';
  var MODES=['full','compact','auto'];
  function normalizeMode(mode){return MODES.indexOf(mode)>=0?mode:'auto';}
  function getPreference(){
    try{return normalizeMode(localStorage.getItem(STORAGE_KEY)||'auto');}catch(error){return 'auto';}
  }
  function setPreference(mode){
    var normalized=normalizeMode(mode);
    try{localStorage.setItem(STORAGE_KEY,normalized);}catch(error){}
    return normalized;
  }
  function number(value){
    if(value===null||value===undefined||value==='')return null;
    var parsed=Number(value);return Number.isFinite(parsed)?parsed:null;
  }
  function full(value){
    return new Intl.NumberFormat('en-BD',{minimumFractionDigits:0,maximumFractionDigits:2}).format(value);
  }
  function scaled(value,divisor,suffix){
    return new Intl.NumberFormat('en-BD',{minimumFractionDigits:0,maximumFractionDigits:2}).format(value/divisor)+suffix;
  }
  function formatNumber(value,options){
    var parsed=number(value);if(parsed===null)return options&&options.invalid!=null?String(options.invalid):'0';
    var absolute=Math.abs(parsed),mode=normalizeMode(options&&options.mode||getPreference());
    if(absolute<100000||mode==='full'||(mode==='auto'&&absolute<10000000))return full(parsed);
    if(absolute>=10000000)return scaled(parsed,10000000,'Cr');
    return scaled(parsed,100000,'L');
  }
  function formatCurrency(value,options){
    options=options||{};var space=options.space===false?'':' ';
    return '\u09F3'+space+formatNumber(value,options);
  }
  return Object.freeze({modes:MODES.slice(),getPreference:getPreference,setPreference:setPreference,formatNumber:formatNumber,formatCurrency:formatCurrency});
});
