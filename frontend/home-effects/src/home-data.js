import { useCallback, useEffect, useRef, useState } from 'react';

export const STATUS = {OPEN_FOR_REGISTRATION:'Đang mở đăng ký',FULL:'Đã đủ chỗ',ONGOING:'Đang diễn ra',COMPLETED:'Đã kết thúc',CANCELLED:'Đã hủy',APPROVED:'Đã duyệt',DRAFT:'Bản nháp'};
export const EMPTY_FILTERS = {keyword:'',categoryId:'',status:''};
export const eventHref = event => '/event-detail.html?id='+encodeURIComponent(String(event.id));
export function dateLabel(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(date) : 'Thời gian sẽ được cập nhật';
}
export function safeImage(value) {
  if(typeof value!=='string'||!value)return null;
  try {const url=new URL(value,location.origin);return ['http:','https:'].includes(url.protocol)?url.href:null;}catch{return null;}
}
export function useMedia(query) {
  const [matches,setMatches]=useState(()=>matchMedia(query).matches);
  useEffect(()=>{const media=matchMedia(query);const update=()=>setMatches(media.matches);media.addEventListener('change',update);update();return()=>media.removeEventListener('change',update);},[query]);
  return matches;
}
async function read(endpoint) {
  const result=await window.apiCall(endpoint);
  if(!Array.isArray(result))throw new Error('Invalid list response');
  return result;
}
export function useHomepageData() {
  const [filters,setFilters]=useState(EMPTY_FILTERS),[applied,setApplied]=useState(EMPTY_FILTERS);
  const [events,setEvents]=useState([]),[featured,setFeatured]=useState([]),[categories,setCategories]=useState([]);
  const [loading,setLoading]=useState(true),[eventError,setEventError]=useState(false),[categoryError,setCategoryError]=useState(false);
  const request=useRef(0),initialDone=useRef(false),alive=useRef(true);
  const loadEvents=useCallback(async(values=EMPTY_FILTERS,scroll=false)=>{
    const id=++request.current;setLoading(true);setEventError(false);setApplied(values);
    const params=new URLSearchParams();Object.entries(values).forEach(([key,value])=>{if(value)params.set(key,value);});
    try {
      const result=await read('/events/public'+(params.size?'?'+params:''));
      if(!alive.current)return;
      if(!initialDone.current&&!params.size){
        const rank={OPEN_FOR_REGISTRATION:0,ONGOING:1,FULL:2};
        setFeatured(result.filter(item=>Object.hasOwn(rank,item.status)).sort((a,b)=>rank[a.status]-rank[b.status]).slice(0,6));initialDone.current=true;
      }
      if(id!==request.current)return;
      setEvents(result);
    }catch{if(alive.current&&id===request.current)setEventError(true);}
    finally{if(alive.current&&id===request.current){setLoading(false);if(scroll)document.getElementById('events')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});}}
  },[]);
  const loadCategories=useCallback(async()=>{
    setCategoryError(false);
    try{const result=await read('/categories');if(alive.current)setCategories(result);}catch{if(alive.current)setCategoryError(true);}
  },[]);
  useEffect(()=>{alive.current=true;loadCategories();loadEvents();return()=>{alive.current=false;request.current++;};},[loadCategories,loadEvents]);
  const submit=event=>{event.preventDefault();loadEvents({...filters,keyword:filters.keyword.trim()},true);};
  const clear=()=>{setFilters(EMPTY_FILTERS);loadEvents(EMPTY_FILTERS,true);};
  return {filters,setFilters,applied,events,featured,categories,loading,eventError,categoryError,loadEvents,loadCategories,submit,clear};
}
