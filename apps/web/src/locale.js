import {catalogs} from './locales.js';
let current='zh-CN';
const listeners=new Set();
const beforeListeners=new Set();
export const getLocale=()=>current;
export function setLocale(locale){if(!Object.hasOwn(catalogs,locale))throw Error('UNSUPPORTED_LOCALE');if(current===locale)return;for(const listener of beforeListeners)listener(locale);current=locale;for(const listener of listeners)listener(locale);}
export function onBeforeLocaleChange(listener){beforeListeners.add(listener);return ()=>beforeListeners.delete(listener);}
export function onLocaleChange(listener){listeners.add(listener);return ()=>listeners.delete(listener);}
/** Values are substituted exactly once; HTML renderers must escape them in their own context. */
export function t(key,values={}){const text=catalogs[current][key];if(typeof text!=='string')throw Error('MISSING_TRANSLATION: '+key);return text.replace(/\{([A-Za-z0-9_]+)\}/g,(_,name)=>{if(!Object.hasOwn(values,name))throw Error('MISSING_TRANSLATION_VALUE: '+name);return String(values[name]);});}
export function formatDate(value,options={}){if(value===null||value===undefined)return t('date.unknown');const date=new Date(value);if(!Number.isFinite(date.getTime()))return t('date.unknown');return new Intl.DateTimeFormat(current,{year:'numeric',month:'2-digit',day:'2-digit',...options}).format(date);}
export function formatNumber(value,options={}){return new Intl.NumberFormat(current,options).format(value);}
/** Only explicit interface keys belong here; getters avoid freezing labels at module import time. */
export function localeLabels(entries){const result={};for(const [wire,key]of Object.entries(entries))Object.defineProperty(result,wire,{enumerable:true,get:()=>Array.isArray(key)?key.map(k=>t(k)):t(key)});return Object.freeze(result);}
