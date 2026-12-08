"use client";
import { useState } from "react";
import Image from "next/image";
import { Download, FileText, UploadCloud, X } from "lucide-react";
import { API, send } from "@/lib/api";
import { usePoll } from "@/lib/live";
export type Attachment={id:string;name:string;mime:string;size:number;url?:string};
export function AttachmentView({attachment}:{attachment:Attachment}){
 const [record,,error]=usePoll<Attachment>(`/api/uploads/${attachment.id}`,0);
 const url=record?.url?`${API}${record.url}`:null;
 return <div className="attachment-record">{url&&record?.mime.startsWith('image/')?<a href={url} target="_blank" rel="noreferrer"><Image src={url} unoptimized alt={record.name} width={180} height={110} className="rounded-lg object-contain"/></a>:<FileText size={21}/>}<div className="min-w-0"><strong>{attachment.name}</strong><span>{Math.ceil(attachment.size/1024)} KB{error?' · Preview unavailable':''}</span>{url&&<a href={`${url}&download=true`} className="inline-flex min-h-9 items-center gap-1 text-blue-600"><Download size={13}/>Download attachment</a>}</div></div>;
}
export default function AttachmentUpload({purpose,value,onChange,onBusyChange,imagesOnly=false}:{purpose:'breakdown'|'grievance'|'maintenance'|'lost-found';value:Attachment|null;onChange:(value:Attachment|null)=>void;onBusyChange?:(busy:boolean)=>void;imagesOnly?:boolean}){
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 async function upload(file:File){setError('');if(!file.size||file.size>8*1024*1024){setError('Choose a non-empty file up to 8 MB.');return;}setBusy(true);onBusyChange?.(true);try{const data=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(new Error('File could not be read.'));r.readAsDataURL(file);});const result=await send<Attachment>('/api/uploads',{name:file.name,mime:file.type,data,purpose});onChange(result);}catch(e){setError(e instanceof Error?e.message:'Upload failed. Please try again.');}finally{setBusy(false);onBusyChange?.(false);}}
 return <div className="attachment-upload"><label className="attachment-picker"><UploadCloud size={22}/><span><strong>{busy?'Uploading file…':'Attach evidence'}</strong><small>{imagesOnly?'PNG, JPEG or WebP':'PNG, JPEG, WebP or PDF'} · Up to 8 MB</small></span><input aria-label="Upload evidence file" type="file" accept={imagesOnly?'image/png,image/jpeg,image/webp':'image/png,image/jpeg,image/webp,application/pdf'} disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);}}/></label>{error&&<p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}{value&&<><AttachmentView key={value.id} attachment={value}/><button type="button" className="mt-2 inline-flex min-h-9 items-center gap-1 text-xs text-slate-500" onClick={()=>onChange(null)}><X size={13}/>Remove from this report</button></>}</div>;
}
