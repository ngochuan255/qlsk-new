import { memo, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Aurora from '../react-bits/Aurora/Aurora.jsx';
import BlurText from '../react-bits/BlurText/BlurText.jsx';
import Carousel from '../react-bits/Carousel/Carousel.jsx';
import SpotlightCard from '../react-bits/SpotlightCard/SpotlightCard.jsx';
import MagicBento from '../react-bits/MagicBento/MagicBento.jsx';
import ScrollReveal from '../react-bits/ScrollReveal/ScrollReveal.jsx';
import Header from './Header.jsx';
import { Action, Brand, GlowAction, Icon, Poster, Reveal } from './ui.jsx';
import { STATUS, dateLabel, eventHref, useHomepageData, useMedia } from './home-data.js';

function Eyebrow({children}){return <p className="eyebrow"><span aria-hidden="true"/>{children}</p>;}
function Badge({event}){return <span className="status-badge" data-status={event.status}><i aria-hidden="true"/>{STATUS[event.status]||event.statusText||'Xem thông tin'}</span>;}
function Metadata({event,compact=false}){return <div className="event-meta"><span><Icon name="calendar"/>{dateLabel(event.startTime)}</span><span><Icon name="pin"/>{event.location||'Địa điểm sẽ được cập nhật'}</span>{!compact&&Number.isFinite(event.remainingSeats)&&Number.isFinite(event.maxAttendees)&&<span><Icon name="users"/>{event.remainingSeats} / {event.maxAttendees} chỗ còn lại</span>}{!compact&&event.averageRating>0&&event.feedbackCount>0&&<span><Icon name="star"/>{event.averageRating} / 5 · {event.feedbackCount} đánh giá</span>}</div>;}
function EventLink({event,children='Xem chi tiết',className=''}){return <a className={`event-link ${className}`} href={eventHref(event)} aria-label={children+': '+event.title}>{children}<Icon name="arrow"/></a>;}

const Hero=memo(function Hero({reduced,mobile}){
  return <section className="home-hero" aria-labelledby="hero-title"><div className="hero-aurora" aria-hidden="true">{!reduced&&!mobile&&<Aurora colorStops={['#ede9fe','#c4b5fd','#a78bfa']} lightMode opacity={0.65} amplitude={0.6} height={0.7} blend={0.8} speed={0.3} intro={false} mouseInteraction={false} dpr={1}/>}</div><div className="hero-orb orb-one" aria-hidden="true"/><div className="hero-orb orb-two" aria-hidden="true"/>
    <div className="shell hero-copy"><Eyebrow>GẶP GỠ · KẾT NỐI · TRẢI NGHIỆM</Eyebrow>
      <h1 id="hero-title" aria-label="Khám phá sự kiện. Kết nối trải nghiệm.">{reduced?<><span>Khám phá sự kiện.</span><span className="accent">Kết nối trải nghiệm.</span></>:<><BlurText text="Khám phá sự kiện." className="hero-line" trigger="load" delay={55} blur={6} distance={16} stepDuration={0.24}/><BlurText text="Kết nối trải nghiệm." className="hero-line accent" trigger="load" delay={65} blur={6} distance={16} stepDuration={0.24}/></>}</h1>
      <p className="hero-description">Những ý tưởng mới, những cuộc gặp đáng nhớ.<br/>Chọn một sự kiện và dành chỗ cho trải nghiệm tiếp theo.</p>
      <div className="hero-actions"><GlowAction reduced={reduced}>Khám phá sự kiện</GlowAction><Action secondary href="#how-it-works">Cách tham gia</Action></div>
      <div className="hero-assurances"><span><Icon name="check"/>Đăng ký trực tuyến</span><span><Icon name="ticket"/>Vé điện tử QR</span><span><Icon name="spark"/>Kết nối trải nghiệm</span></div>
    </div></section>;
});

const Featured=memo(function Featured({events,reduced,mobile}){
  const [active,setActive]=useState(0);
  const slides=useMemo(()=>events.map((event,index)=><div className="featured-poster" key={event.id}><Poster key={event.bannerUrl} event={event} eager={index===0}/><span className="poster-category">{event.categoryName||'Sự kiện tiêu điểm'}</span></div>),[events]);
  if(!events.length)return null;
  const current=events[Math.min(active,events.length-1)];
  return <section id="featured-section" className="shell featured-section" aria-labelledby="featured-title"><div className="section-heading featured-heading"><div><Eyebrow>ĐƯỢC CHỜ ĐÓN</Eyebrow><h2 id="featured-title">Điểm hẹn <em>đáng mong chờ.</em></h2></div><span className="section-note">Một lựa chọn mới.<br/>Một trải nghiệm đáng nhớ.</span></div>
    <article className="featured-event"><Carousel key={String(reduced)} className="featured-carousel" items={slides} baseWidth="100%" aspectRatio={mobile?1.5:2.25} initialIndex={active} onChange={setActive} effect="slide" theme="light" radius={24} frame={false} gap={24} peek={0} autoplay={false} arrows={events.length>1} indicator={events.length>1?'bars':'none'} draggable={events.length>1}/><div className="featured-caption" aria-live="polite"><div><Badge event={current}/><h3><a href={eventHref(current)}>{current.title}</a></h3><Metadata event={current} compact/></div><EventLink event={current}/></div></article>
  </section>;
});

function Search({data,reduced}){
  const field=key=>({value:data.filters[key],onChange:event=>data.setFilters(current=>({...current,[key]:event.target.value}))});
  return <section id="discover" className="shell discover-section" tabIndex={-1} aria-labelledby="search-title"><Reveal reduced={reduced}><SpotlightCard className="search-panel" theme="light" spotlightColor="rgba(167,139,250,0.3)" intensity={0.12} ambient={false} proximity={0}><div className="search-heading"><span className="search-mark"><Icon name="search"/></span><div><h2 id="search-title">Bạn muốn trải nghiệm điều gì?</h2><p>Bắt đầu bằng một điều bạn yêu thích.</p></div><span className="search-note">ĐIỂM HẸN TIẾP THEO CỦA BẠN</span></div>
    <form id="search-form" role="search" onSubmit={data.submit}><div className="search-field keyword-field"><label htmlFor="keyword">Từ khóa</label><input id="keyword" type="search" placeholder="Tên sự kiện, địa điểm…" autoComplete="off" {...field('keyword')}/></div><div className="search-field"><label htmlFor="category-select">Danh mục</label><select id="category-select" {...field('categoryId')}><option value="">Tất cả danh mục</option>{data.categories.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></div><div className="search-field"><label htmlFor="status-select">Trạng thái</label><select id="status-select" {...field('status')}><option value="">Tất cả trạng thái</option>{['OPEN_FOR_REGISTRATION','FULL','ONGOING','COMPLETED'].map(value=><option key={value} value={value}>{STATUS[value]}</option>)}</select></div><button className="action action-primary search-submit" type="submit"><Icon name="search"/>Tìm kiếm</button></form>
    {data.categoryError&&<p className="category-notice">Chưa tải được danh mục. Bạn vẫn có thể tìm theo từ khóa và trạng thái. <button className="text-button" onClick={data.loadCategories} aria-label="Thử lại danh mục">Thử lại</button></p>}
  </SpotlightCard></Reveal></section>;
}

const EventCard=memo(function EventCard({event,reduced,index}){return <Reveal reduced={reduced} delay={(index%3)*0.05} className="event-card-reveal"><SpotlightCard className="event-card" theme="light" spotlightColor="rgba(139,92,246,0.35)" intensity={0.12} borderGlow={0.45} proximity={0} ambient={false}><div className="event-banner"><Poster key={event.bannerUrl} event={event}/><span className="event-category">{event.categoryName||'Khám phá sự kiện'}</span></div><div className="event-content"><Badge event={event}/><h3>{event.title||'Sự kiện'}</h3><Metadata event={event}/><div className="event-footer"><span>HẸN GẶP BẠN TẠI SỰ KIỆN</span><EventLink event={event}/></div></div></SpotlightCard></Reveal>;});
function Catalogue({data,reduced}){
  const chips=[data.applied.keyword&&'Từ khóa: '+data.applied.keyword,data.applied.categoryId&&(data.categories.find(item=>String(item.id)===String(data.applied.categoryId))?.name||'Danh mục đã chọn'),data.applied.status&&STATUS[data.applied.status]].filter(Boolean);
  return <section id="events" className="shell catalogue-section" tabIndex={-1} aria-labelledby="events-title"><Reveal reduced={reduced}><div className="section-heading"><div><Eyebrow>DÀNH CHO BẠN</Eyebrow><h2 id="events-title">Chọn trải nghiệm <em>dành cho bạn.</em></h2><p className="section-description">Tìm theo từ khóa, chủ đề hoặc trạng thái để chọn sự kiện phù hợp.</p></div><span className="results-count" role="status" aria-live="polite">{data.loading?'Đang tải sự kiện':data.eventError?'Chưa tải được sự kiện':`${data.events.length} sự kiện`}</span></div></Reveal>
    {chips.length>0&&<div className="filter-summary"><div>{chips.map(chip=><span className="filter-chip" key={chip}>{chip}</span>)}</div><button className="text-button" onClick={data.clear}>Xóa bộ lọc</button></div>}
    <div id="events-grid" className="events-grid" aria-busy={data.loading}>{data.loading?Array.from({length:3},(_,i)=><div className="event-skeleton" aria-hidden="true" key={i}><div/><span/><span/><span/></div>):data.eventError?<div className="catalogue-message" role="status"><Icon name="search"/><h3>Chưa thể tải sự kiện</h3><p>Kết nối đang gián đoạn. Hãy thử lại để tiếp tục khám phá.</p><button className="action action-primary" aria-label="Thử lại sự kiện" onClick={()=>data.loadEvents(data.applied)}>Thử lại</button></div>:data.events.length?data.events.map((event,index)=><EventCard event={event} key={event.id} reduced={reduced} index={index}/>):<div className="catalogue-message"><Icon name="search"/><h3>Chưa có sự kiện phù hợp</h3><p>Thử đổi từ khóa hoặc bỏ bớt điều kiện để khám phá thêm.</p><button className="action action-primary" onClick={data.clear}>Xóa bộ lọc</button></div>}</div>
  </section>;
}

function JourneyArt({type}){
  if(type==='search')return <div className="journey-art search-art" aria-hidden="true"><div className="mini-search"><Icon name="search"/><span>Một trải nghiệm mới…</span><Icon name="arrow"/></div><div className="mini-event"><span className="art-icon"><Icon name="spark"/></span><div><small>KHÁM PHÁ SỰ KIỆN</small><strong>Ý tưởng. Con người.<br/>Những kết nối mới.</strong></div><Icon name="arrow"/></div><div className="mini-tags"><span>Công nghệ</span><span>Nghệ thuật</span><span>Kỹ năng</span></div></div>;
  if(type==='seats')return <div className="journey-art seats-art" aria-hidden="true"><span className="mini-stage">SÂN KHẤU</span><div className="mini-seats">{Array.from({length:24},(_,i)=><i key={i} className={i===8?'selected':''}/>)}</div><span className="art-footnote"><i/>Vị trí dành cho bạn</span></div>;
  return <div className="journey-art ticket-art" aria-hidden="true"><div className="mini-ticket"><div><span>EVENTHUB PRO</span><Icon name="ticket"/></div><strong>Hẹn gặp bạn<br/>tại sự kiện.</strong><div className="decorative-qr"/><small>MINH HỌA VÉ ĐIỆN TỬ</small></div><span className="ticket-stamp"><Icon name="check"/>SẴN SÀNG KẾT NỐI</span></div>;
}
const Journey=memo(function Journey({reduced,mobile}){
  const items=useMemo(()=>[
    {id:'discover',colSpan:2,content:<><div className="step-label"><span>01 / KHÁM PHÁ</span><Icon name="search"/></div><JourneyArt type="search"/><h3>Khám phá điều bạn yêu thích.</h3><p>Tìm hội thảo, workshop và những sự kiện phù hợp theo tên, địa điểm hoặc lĩnh vực bạn quan tâm.</p><a className="text-link" href="#discover">Tìm sự kiện của bạn <Icon name="arrow"/></a></>},
    {id:'seats',colSpan:1,content:<><div className="step-label"><span>02 / ĐĂNG KÝ</span><Icon name="users"/></div><JourneyArt type="seats"/><h3>Đăng ký. Chọn chỗ.<br/>Sẵn sàng.</h3><p>Xem thông tin, đăng ký sự kiện đang mở và chọn vị trí khi sự kiện hỗ trợ sơ đồ ghế.</p></>},
    {id:'ticket',colSpan:1,content:<><div className="step-label"><span>03 / THAM GIA</span><Icon name="ticket"/></div><JourneyArt type="ticket"/><h3>Một mã QR.<br/>Một cuộc gặp mới.</h3><p>Nhận vé trong tài khoản. Mở mã QR để ban tổ chức kiểm tra khi bạn đến sự kiện.</p></>}
  ],[]);
  return <section id="how-it-works" className="journey-section" tabIndex={-1} aria-labelledby="journey-title"><div className="shell"><Reveal reduced={reduced}><div className="journey-heading"><Eyebrow>ÍT THAO TÁC. NHIỀU TRẢI NGHIỆM.</Eyebrow><h2 id="journey-title">Từ khám phá <em>đến gặp gỡ.</em></h2><p>Một hành trình liền mạch, từ tìm kiếm cảm hứng đến khoảnh khắc bạn có mặt.</p></div></Reveal><Reveal reduced={reduced}><MagicBento key={String(reduced)} items={items} theme="light" columns={4} rowHeight={mobile?460:490} gap={20} radius={24} textAutoHide={false} glowColor="#8b5cf6" intro={false} disableAnimations={reduced||mobile} enableStars={false} enableTilt={false} enableMagnetism={false} clickEffect={false} enableBorderGlow enableSpotlight={!mobile} className="journey-bento"/></Reveal></div></section>;
});
const Footer=memo(function Footer({reduced}){return <><section className="shell final-cta" id="final-cta" aria-label="Bắt đầu khám phá"><div className="cta-orbit" aria-hidden="true"/><Eyebrow>MỖI CUỘC GẶP LÀ MỘT KHỞI ĐẦU</Eyebrow>{reduced?<h2>Trải nghiệm tiếp theo<br/><em>đang chờ bạn.</em></h2>:<ScrollReveal containerClassName="cta-title" textClassName="cta-title-text" baseRotation={0} blurStrength={3} baseOpacity={0.3} mode="scrub">Trải nghiệm tiếp theo đang chờ bạn.</ScrollReveal>}<p>Đi tìm điều bạn thích. Gặp những người cùng cảm hứng.</p><GlowAction reduced={reduced}>Bắt đầu khám phá</GlowAction></section><footer className="home-footer shell"><div className="footer-top"><Brand/><p>Nơi những cuộc gặp trở thành trải nghiệm.</p><nav aria-label="Liên kết cuối trang"><a href="#discover">Khám phá</a><a href="#how-it-works">Cách tham gia</a><a href="/login.html">Tài khoản</a></nav></div><div className="footer-bottom"><span>© 2026 EventHub Pro. Hệ thống quản lý sự kiện & kiểm soát tham dự.</span><span>EXPLORE. CONNECT. EXPERIENCE.</span></div></footer></>;});

function App(){
  const reduced=useMedia('(prefers-reduced-motion: reduce)'),mobile=useMedia('(max-width: 767px)'),small=useMedia('(max-width: 1199px)');const data=useHomepageData();
  const navigate=event=>{const link=event.target.closest('a[href^="#"]');if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;const target=document.getElementById(link.getAttribute('href').slice(1));if(!target)return;event.preventDefault();target.scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});if(!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1');target.focus({preventScroll:true});history.replaceState(null,'',link.getAttribute('href'));};
  return <div onClick={navigate}><a className="skip-link" href="#main-content">Đi đến nội dung chính</a><Header reduced={reduced} small={small}/><main id="main-content" tabIndex={-1}><Hero reduced={reduced} mobile={mobile}/><Featured events={data.featured} reduced={reduced} mobile={mobile}/><Search data={data} reduced={reduced}/><Catalogue data={data} reduced={reduced}/><Journey reduced={reduced} mobile={mobile}/></main><Footer reduced={reduced}/></div>;
}
const root=document.getElementById('home-root');
if(root){const fallback=root.innerHTML;const app=createRoot(root,{onUncaughtError:()=>{queueMicrotask(()=>{app.unmount();root.innerHTML=fallback;});}});app.render(<App/>);}
