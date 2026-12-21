"use client"
import { useEffect,useState } from "react"
import UtilityCheckout from "@/components/utility/UtilityCheckout"
import type { ResumeReport } from "@/lib/utility/catalog"
type Saved={id:string;title:string;created_at:string}
type Report={id:string;result:Partial<ResumeReport>;locked:boolean}
export default function ResumeAnalyzer({mode="paused"}:{mode?:string}){
 const[report,setReport]=useState<Report|null>(null),[saved,setSaved]=useState<Saved[]>([]),[error,setError]=useState("")
 async function history(){const r=await fetch("/api/tools/documents?kind=resume");const d=await r.json();if(!r.ok)throw Error(d.error);setSaved(d.items)}
 useEffect(()=>{void history().catch(e=>setError(e.message))},[])
 async function open(id:string){const r=await fetch(`/api/tools/documents?id=${id}`);const d=await r.json();if(!r.ok)throw Error(d.error);setReport(d)}
 const section=(title:string,items?:string[])=>items?.length?<section><h3 className="font-bold text-brand-midnight">{title}</h3><ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-brand-slate">{items.map((x,i)=><li key={i}>{x}</li>)}</ul></section>:null
 return <div className="space-y-5">{error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
 {report&&<article className="space-y-5 rounded-2xl border bg-white p-5 sm:p-7"><div><h2 className="text-sm font-semibold text-brand-slate">Your resume readiness score</h2><p className="mt-2 text-5xl font-black text-brand-indigo">{report.result.overallScore}<span className="text-xl text-brand-slate">/100</span></p><p className="mt-3 text-xs leading-5 text-brand-slate">AI guidance on your pasted text, not an ATS certification. Original file layout and employer ATS results may differ.</p></div>{section("Strengths",report.result.strengths)}{section("Top improvements",report.result.improvements)}
 {report.locked?<section className="space-y-3 rounded-xl bg-indigo-50 p-4"><p className="text-sm text-brand-slate">Restore this report if you paid for it earlier.</p><UtilityCheckout product="resume_report" documentId={report.id} mode={mode} onPaid={()=>open(report.id)}/></section>:<>{section("Missing sections",report.result.missingSections)}{section("Skills analysis",report.result.skillsAnalysis)}{section("Formatting",report.result.formatting)}{section("Recommended actions",report.result.recommendedActions)}<a href={`/api/tools/resume-report/pdf?id=${report.id}`} className="inline-flex rounded-xl bg-brand-indigo px-4 py-3 font-bold text-white">Download PDF report</a></>}</article>}
 {saved.length>0&&<section><h2 className="font-bold">Your saved reports</h2><div className="mt-3 space-y-2">{saved.map(d=><button key={d.id} onClick={()=>{setError("");void open(d.id).catch(e=>setError(e.message))}} className="block w-full rounded-xl border bg-white p-3 text-left text-sm"><b>{d.title}</b><span className="ml-2 text-brand-slate">{new Date(d.created_at).toLocaleDateString("en-IN")}</span></button>)}</div></section>}
 </div>
}
