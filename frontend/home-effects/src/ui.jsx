import { useState } from 'react';
import StarBorder from '../react-bits/StarBorder/StarBorder.jsx';
import AnimatedContent from '../react-bits/AnimatedContent/AnimatedContent.jsx';
import { safeImage } from './home-data.js';

const paths={arrow:'M5 12h14m-6-6 6 6-6 6',ticket:'M15 5v2m0 4v2m0 4v2M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4Z',spark:'m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z',search:'m16 16 5 5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0',pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Zm-5.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',calendar:'M16 3v4M8 3v4M3 11h18M6 5h12a3 3 0 0 1 3 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a3 3 0 0 1 3-3',users:'M3 21v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 4v2M12 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0',check:'m5 12 4 4L19 6',close:'m6 6 12 12M18 6 6 18',menu:'M4 7h16M4 12h16M4 17h16',star:'m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z'};
export function Icon({name,...props}){return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={paths[name]||paths.spark}/></svg>;}
export function Brand(){return <a className="brand" href="/" aria-label="EventHub Pro — Trang chủ"><span className="brand-mark"><Icon name="ticket"/></span><span>EventHub<sup>Pro</sup></span></a>;}
export function Action({children,href='#discover',secondary=false,className='',...props}){
  return <a href={href} className={`action ${secondary?'action-secondary':'action-primary'} ${className}`} {...props}>{children}<Icon name="arrow"/></a>;
}
export function GlowAction({children,href='#discover',reduced=false,className=''}){
  const [active,setActive]=useState(false);
  return <StarBorder as="a" href={href} className={`action glow-action ${className}`} key={String(reduced)} color="#c4b5fd" trailColor="#ede9fe" backgroundColor="#6D28D9" borderColor="#7c3aed" radius={999} glow={0.4} hover="reveal" active={active} clickPulse={false} onFocus={()=>setActive(true)} onBlur={()=>setActive(false)}>{children}<Icon name="arrow"/></StarBorder>;
}
export function Reveal({children,reduced=false,delay=0,className=''}){return reduced?<div className={className}>{children}</div>:<AnimatedContent className={className} distance={20} duration={0.5} threshold={0.06} delay={delay} once>{children}</AnimatedContent>;}
export function Poster({event,eager=false}){
  const source=safeImage(event.bannerUrl);const [failed,setFailed]=useState(false);
  return source&&!failed?<img src={source} alt={'Poster: '+event.title} width="1200" height="632" loading={eager?'eager':'lazy'} fetchPriority={eager?'high':undefined} decoding="async" draggable="false" onError={()=>setFailed(true)}/>:<div className="image-fallback" role="img" aria-label="Sự kiện chưa có ảnh"><Icon name="ticket"/><span>EVENTHUB / EXPERIENCE</span></div>;
}
