/* GPL-3.0-only; adapted from hongguo-downloader App.jsx, copyright its contributors.
 * Modified by Ton Samith, 2026-12-30. Original license and notices retained. */
import React,{useState,useEffect,useCallback} from 'react';
import {Context} from './context';
import {translator} from './locale';
import {Home,Download,Film,Layers,Settings as SettingsIcon,Globe,AlertCircle} from './components/icons';
import Browse from './components/Browse';
import HongguoDownload from './components/HongguoDownload';
import DownloadManager from './components/DownloadManager';
import Player from './components/Player';
import Settings,{Marketplace,About} from './components/Settings';
import './index.css';
import './ported.css';
const api=window.honggua;
const initial={language:'en',theme:'light',collections:[],jobs:[],media:[],merges:[],license:{status:'unverified'},version:'0.0.1'};
const menus=[['library','browse',Home],['add','downloadPage',Download],['player','player',Film],['queue','manager',Layers],['settings','settings',SettingsIcon],['market','market',Globe],['about','about',AlertCircle]];
export default function App(){
 const [state,setState]=useState(initial),[page,setPage]=useState('library'),[target,setTarget]=useState(null),[toast,setToast]=useState(''),[ready,setReady]=useState(false);const t=translator(state.language);
 useEffect(()=>{api.state().then(s=>{setState(s);setReady(true)}).catch(()=>setToast('OPERATION_FAILED'));return api.onState(setState)},[]);
 useEffect(()=>{document.documentElement.lang=state.language;document.documentElement.dataset.theme=state.theme;},[state.language,state.theme]);
 useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(''),4500);return()=>clearTimeout(id)},[toast]);
 const run=useCallback(async(fn,notify=true)=>{try{const result=await fn();if(result?.media&&result?.jobs)setState(result);if(notify)setToast('done');return result}catch(e){const code=String(e?.message||e).match(/\b[A-Z][A-Z_]{3,}\b/g)?.pop();setToast(code&&translator('en')(code)!==code?code:'OPERATION_FAILED');return null}},[]);
 const openPlayer=(collectionId,episodeId)=>{setTarget({collectionId,episodeId});setPage('player')};
 const visible={library:Browse,add:HongguoDownload,player:Player,queue:DownloadManager,settings:Settings,market:Marketplace,about:About};const View=visible[page];
 return <Context.Provider value={{api,state,t,run,setPage,openPlayer,target,setToast}}><div className="app-layout"><aside className="sidebar"><div className="sidebar-brand"><div className="logo"><Film size={23}/></div><div><div className="brand-text">Honggua</div><div className="brand-sub">Movie Manager</div></div></div><nav className="sidebar-menu">{menus.map(([key,label,Icon])=><button key={key} data-action={'nav:'+key} aria-current={page===key?'page':undefined} className={'sidebar-item '+(page===key?'active':'')} onClick={()=>setPage(key)} title={t(label)}><Icon size={18}/><span>{t(label)}</span></button>)}</nav><div className="sidebar-footer"><div>v{state.version} · Ton Samith</div><div className="mini-langs"><button onClick={()=>run(()=>api.settings({language:'en'}),false)} aria-pressed={state.language==='en'}>EN</button><button onClick={()=>run(()=>api.settings({language:'km'}),false)} aria-pressed={state.language==='km'}>ខ្មែរ</button></div></div></aside><div className="main-wrapper"><main className="main-content">{ready?<View/>:<p>{t('loading')}</p>}</main></div>{toast&&<div className="dm-toast" role="status">{t(toast)}</div>}</div></Context.Provider>
}
