import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PillNav from '../react-bits/PillNav/PillNav.jsx';
import { Action, Brand, HoverControl, Icon } from './ui.jsx';

const items=[{label:'Khám phá',href:'#discover'},{label:'Sự kiện',href:'#events'},{label:'Cách tham gia',href:'#how-it-works'}];
function Account(){
  const user=window.getUser();
  if(!user)return <><HoverControl as="a" className="account-login" href="/login.html">Đăng nhập</HoverControl><Action href="/register.html">Đăng ký tham gia</Action></>;
  const role=String(user.role||'').replace(/^ROLE_/,'');
  return <>{role==='ADMIN'?<HoverControl as="a" href="/admin/index.html">Quản trị Admin</HoverControl>:role==='ORGANIZER'?<HoverControl as="a" href="/organizer/index.html">Kênh Ban tổ chức</HoverControl>:<><HoverControl as="a" href="/registered-events.html">Sự kiện đã đăng ký</HoverControl><HoverControl as="a" href="/my-tickets.html">Vé của tôi</HoverControl></>}<HoverControl as="a" className="profile-link" title={user.fullName||'Tài khoản'} href={role==='ORGANIZER'?'/organizer/profile.html':'/profile.html'}>{user.fullName||'Tài khoản'}</HoverControl><HoverControl className="text-button" onClick={()=>window.logout()}>Đăng xuất</HoverControl></>;
}
export default memo(function Header({reduced,small}){
  const [open,setOpen]=useState(false);const trigger=useRef(null),dialog=useRef(null),restore=useRef(true);
  useEffect(()=>{if(!small)setOpen(false);},[small]);
  useEffect(()=>{
    if(!open)return;
    const previous=document.body.style.overflow;document.body.style.overflow='hidden';
    dialog.current.querySelector('button,a')?.focus();
    const key=event=>{
      if(event.key==='Escape'){event.preventDefault();restore.current=true;setOpen(false);}
      if(event.key==='Tab'){
        const nodes=[...dialog.current.querySelectorAll('button,a[href]')];const first=nodes[0],last=nodes.at(-1);
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    };
    document.addEventListener('keydown',key);
    return()=>{document.body.style.overflow=previous;document.removeEventListener('keydown',key);if(restore.current)trigger.current?.focus();};
  },[open]);
  const close=()=>{restore.current=true;setOpen(false);};
  return <header className="site-header"><div className="header-shell"><Brand/>
    {!small&&<div className="desktop-navigation"><PillNav key={String(reduced)} theme="light" layout="joined" surface="glass" collapse="never" items={items} highlightColor="#6D28D9" highlightTextColor="#fff" textColor="#5b4a70" barColor="#fff" intro={!reduced} ariaLabel="Điều hướng chính" className="eventhub-nav"/></div>}
    <div className="header-account"><Account/></div>
    <HoverControl ref={trigger} className="menu-toggle icon-button" aria-label="Mở menu điều hướng" aria-expanded={open} aria-controls="mobile-menu" onClick={()=>{restore.current=true;setOpen(true);}}><Icon name="menu"/></HoverControl>
    {open&&createPortal(<div className="menu-backdrop" onClick={event=>{if(event.target===event.currentTarget)close();}}><div ref={dialog} className="mobile-dialog" id="mobile-menu" role="dialog" aria-modal="true" aria-label="Điều hướng" onClick={event=>{if(event.target.closest('a[href^="#"]')){restore.current=false;setOpen(false);}}}><div className="mobile-heading"><Brand/><HoverControl className="icon-button" aria-label="Đóng menu điều hướng" onClick={close}><Icon name="close"/></HoverControl></div><nav>{items.map(item=><HoverControl as="a" key={item.href} href={item.href}>{item.label}<Icon name="arrow"/></HoverControl>)}</nav><div className="mobile-account"><Account/></div><p>Một điểm hẹn. Nhiều kết nối.</p></div></div>,document.body)}
  </div></header>;
});
