"use client"
import { useEffect,useState } from "react"
import UtilityCheckout from "@/components/utility/UtilityCheckout"
import type { ResumeReport } from "@/lib/utility/catalog"
type Saved={id:string;title:string;created_at:string}
type Report={id:string;result:Partial<ResumeReport>;locked:boolean}
export default function ResumeAnalyzer({mode="paused"}:{mode?:string}){
 const[text,setText]=useState(""),[role,setRole]=useState(""),[report,setReport]=useState<Report|null>(null),[saved,setSaved]=useState<Saved[]>([]),[error,setError]=useState(""),[loading,setLoading]=useState(false)
 async function history(){const r=await fetch("/api/tools/documents?kind=resume");const d=await r.json();if(!r.ok)throw Error(d.error);setSaved(d.items)}
 useEffect(()=>{void history().catch(e=>setError(e.message))},[])
 async function open(id:string){const r=await fetch(`/api/tools/documents?id=${id}`);const d=await r.json();if(!r.ok)throw Error(d.error);setReport(d)}
 async function submit(){
  setLoading(true);setError("")
  try{const r=await fetch("/api/tools/resume-analyzer",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({resumeText:text,targetRole:role})});const d=await r.json();if(!r.ok)throw Error(d.error||"Analysis failed");setReport(d);await history()}
  catch(e){setError(e instanceof Error?e.message:"Analysis failed")}finally{setLoading(false)}
 }
 const section=(title:string,items?:string[])=>items?.length?<section><h3 className="font-bold text-brand-midnight">{title}</h3><ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-brand-slate">{items.map((x,i)=><li key={i}>{x}</li>)}</ul></section>:null
 const inputClass="mt-2 block w-full rounded-xl border border-slate-400 bg-white p-3 text-base font-normal text-slate-900 placeholder:text-slate-600 focus:border-indigo-600 focus:outline-indigo-600"
 return <div className="space-y-5">
 <label className="block text-sm font-bold text-slate-900">Target role <span className="font-medium text-slate-600">(optional)</span>
  <input value={role} onChange={e=>setRole(e.target.value)} maxLength={120} className={inputClass} placeholder="e.g. Frontend developer" />
 </label>
 <label className="block text-sm font-bold text-slate-900">Your resume
  <textarea value={text} onChange={e=>setText(e.target.value)} minLength={200} maxLength={20000} rows={10} className={inputClass} placeholder="Paste resume text (200–20,000 characters)" />
 </label>
 <p className="text-xs leading-5 text-brand-slate">Remove contact details you do not need reviewed. Your text is sent to our AI provider for analysis; your report is private.</p><button onClick={submit} disabled={loading||text.trim().length<200} className="rounded-xl bg-brand-indigo px-5 py-3 font-bold text-white disabled:opacity-50">{loading?"Checking your resume…":"Get my free score"}</button>{error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
 {report&&<article className="space-y-5 rounded-2xl border bg-white p-5 sm:p-7"><div><h2 className="text-sm font-semibold text-brand-slate">Your resume readiness score</h2><p className="mt-2 text-5xl font-black text-brand-indigo">{report.result.overallScore}<span className="text-xl text-brand-slate">/100</span></p><p className="mt-3 text-xs leading-5 text-brand-slate">AI guidance on your pasted text, not an ATS certification. Original file layout and employer ATS results may differ.</p></div>{section("Strengths",report.result.strengths)}{section("Top improvements",report.result.improvements)}
 {report.locked?<section className="space-y-3 rounded-xl bg-indigo-50 p-4"><h3 className="font-bold">Unlock the full report · ₹49 once</h3><p className="text-sm text-brand-slate">Detailed recommendations, missing sections, skills and formatting review, plus a downloadable PDF. This purchase unlocks this saved report.</p><UtilityCheckout product="resume_report" documentId={report.id} mode={mode} onPaid={()=>open(report.id)}/></section>:<>{section("Missing sections",report.result.missingSections)}{section("Skills analysis",report.result.skillsAnalysis)}{section("Formatting",report.result.formatting)}{section("Recommended actions",report.result.recommendedActions)}<a href={`/api/tools/resume-report/pdf?id=${report.id}`} className="inline-flex rounded-xl bg-brand-indigo px-4 py-3 font-bold text-white">Download PDF report</a></>}</article>}
 {saved.length>0&&<section><h2 className="font-bold">Your saved reports</h2><div className="mt-3 space-y-2">{saved.map(d=><button key={d.id} onClick={()=>{setError("");void open(d.id).catch(e=>setError(e.message))}} className="block w-full rounded-xl border bg-white p-3 text-left text-sm"><b>{d.title}</b><span className="ml-2 text-brand-slate">{new Date(d.created_at).toLocaleDateString("en-IN")}</span></button>)}</div></section>}
 </div>
}
