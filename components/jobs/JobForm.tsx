"use client"
import { ActivationView, trackActivation, useTrackFormStart } from "@/components/onboarding/ActivationTracking"

import IndiaLocationSelect from "@/components/marketplace/IndiaLocationSelect"

import PurchaseButton from "@/components/marketplace/PurchaseButton"
import InternshipFields from "./InternshipFields"
import ListingLocation from "@/components/marketplace/ListingLocation"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import VerificationPrompt from "@/components/utility/VerificationPrompt"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { X, Plus } from "lucide-react"
import MarketplaceShareButton from "@/components/social/MarketplaceShareButton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const CATEGORIES = [
  "Web Development", "Mobile Development", "Design", "Marketing",
  "Writing", "Data Science", "Finance", "Sales", "HR", "Operations", "Other",
]

export default function JobForm({ userId, hasMobile, hasDistrict, organizations = [], initialOrganizationId = "", initialType = "job" }: { userId: string; hasMobile?: boolean; hasDistrict?: boolean; organizations?: { id: string; name: string; entity_type: "company" | "organization" }[]; initialOrganizationId?: string; initialType?: "job" | "internship" }) {
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [companyName, setCompanyName] = useState("")
  const [location, setLocation] = useState("")
  const [listingType, setListingType] = useState(initialType)
  const [local, setLocal] = useState(false)
  const internship = listingType === "internship"
  const [jobType, setJobType] = useState("full-time")
  const [salaryMin, setSalaryMin] = useState("")
  const [salaryMax, setSalaryMax] = useState("")
  const [category, setCategory] = useState("Other")
  const [experienceRequired, setExperienceRequired] = useState("")
  const [deadline, setDeadline] = useState("")
  const [skillInput, setSkillInput] = useState("")
  const [skills, setSkills] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [organizationId, setOrganizationId] = useState(initialOrganizationId)
  const [paymentRequired,setPaymentRequired] = useState(false)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const supabase = createClient()
  const router = useRouter()

  const addSkill = (skill: string) => {
    const trimmed = skill.trim()
    if (trimmed && !skills.includes(trimmed)) {
      setSkills(prev => [...prev, trimmed])
    }
    setSkillInput("")
  }

  const startForm = useTrackFormStart("post_job")

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    startForm()
    const locationFields = Object.fromEntries(new FormData(e.currentTarget))
    setLoading(true)
    setError("")

    const response = await fetch("/api/jobs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...locationFields, title, description, company_name: companyName || null, location: location || null, job_type: internship ? "internship" : jobType, salary_min: salaryMin ? parseInt(salaryMin) : null, salary_max: salaryMax ? parseInt(salaryMax) : null, skills_required: skills, category, experience_required: experienceRequired || null, deadline: deadline || null, organizationId: organizationId || undefined }) }).catch(() => null)
    const result = (await response?.json().catch(() => ({}))) ?? {}
    setLoading(false)
    trackActivation("post_job", response?.ok ? "save_succeeded" : "save_failed")
    if (!response?.ok) {
      setError(result.error || "Error posting job")
      return
    }
    setPaymentRequired(result.payment_required === true)
    setCreatedId(result.job_id)
  }

  if (createdId && paymentRequired) return <Card className="bg-white text-slate-900">
    <CardContent className="space-y-3 p-6">
      <h1 className="text-xl font-bold">Listing saved as a draft</h1>
      <p className="text-sm">You have used this month's two free listings. Feature this draft to publish it.</p>
      <PurchaseButton product="featured_job" target={createdId} enabled />
      <Link href={`/jobs/${createdId}`} className="block text-sm font-semibold text-indigo-700">Open listing</Link>
    </CardContent>
  </Card>
  if (createdId) return <Card className="bg-white/5 border-white/10"><CardContent className="p-6 sm:p-8"><h1 className="text-2xl font-bold text-white">{internship ? "Internship" : "Job"} posted successfully.</h1><p className="mt-2 text-sm text-gray-300">Share it with your professional network when you&apos;re ready.</p><div className="mt-6 flex flex-wrap gap-3"><Link href={`/jobs/${createdId}`} className="rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold text-white">View listing</Link><MarketplaceShareButton objectType="job" objectId={createdId} isOwner /></div></CardContent></Card>

  return (
    <Card className="bg-white/5 border-white/10">
      <CardHeader className="border-b border-white/10">
        <CardTitle className="text-white text-2xl">Post a Job or Internship</CardTitle>
      </CardHeader>
      <CardContent className="p-6">
        <form onChange={startForm} onSubmit={handleSubmit} className="space-y-5">
          <ActivationView journey="post_job" />
          <label className="block text-sm font-semibold text-white">Opportunity type
            <select name="listing_type" value={listingType} onChange={event => setListingType(event.target.value === "internship" ? "internship" : "job")} className="mt-1 block w-full rounded-lg bg-white px-3 py-2 text-brand-midnight">
              <option value="job">Job</option><option value="internship">Internship</option>
            </select>
          </label>
          <p className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-950">Your first two job or internship posts each month are free. Additional listings are saved as drafts and cost ₹299 to publish as a Featured Listing.</p>
          <ListingLocation job onModeChange={setLocal} />
          {!hasMobile && <label className="block text-sm font-semibold text-white">Mobile number (private)<input name="mobile" type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[0-9]{10}" required className="mt-1 block w-full rounded-lg border bg-white p-2 text-slate-900" /></label>}
          {!hasDistrict && !local && <fieldset className="rounded-lg bg-white p-3 text-slate-900"><IndiaLocationSelect /></fieldset>}
          {internship && <InternshipFields />}
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {error}
            </div>
          )}

          {organizations.length > 0 && <div className="space-y-2"><Label className="text-gray-300">Post as</Label><Select value={organizationId || "personal"} onValueChange={value => setOrganizationId(value === "personal" ? "" : value)}><SelectTrigger className="bg-white/5 border-white/10 text-white"><SelectValue /></SelectTrigger><SelectContent className="bg-[#1a1a1a] border-white/10 text-white"><SelectItem value="personal">Personal account</SelectItem>{organizations.map(org => <SelectItem key={org.id} value={org.id}>{org.name} · {org.entity_type === "company" ? "Workplace / Company" : "Workplace"}</SelectItem>)}</SelectContent></Select></div>}

          <div className="space-y-2">
            <Label className="text-gray-300">{internship ? "Internship Title" : "Job Title"} *</Label>
            <Input
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Senior React Developer"
              required
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#FFD700]"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-gray-300">Company Name</Label>
            <Input
              value={companyName}
              onChange={e => setCompanyName(e.target.value)}
              placeholder="e.g. Acme Corp"
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#FFD700]"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-gray-300">Description (optional)</Label>
            <Textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Describe the role, responsibilities, requirements..."
              rows={6}
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#FFD700]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-gray-300">Category *</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="bg-white/5 border-white/10 text-white">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent className="bg-[#1a1a1a] border-white/10 text-white">
                  {CATEGORIES.map(c => (
                    <SelectItem key={c} value={c.toLowerCase().replace(/\s+/g, "-")}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div hidden={internship} className="space-y-2">
              <Label className="text-gray-300">Job Type *</Label>
              <Select value={jobType} onValueChange={setJobType}>
                <SelectTrigger className="bg-white/5 border-white/10 text-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#1a1a1a] border-white/10 text-white">
                  <SelectItem value="full-time">Full-time</SelectItem>
                  <SelectItem value="part-time">Part-time</SelectItem>
                  <SelectItem value="remote">Remote</SelectItem>
                  <SelectItem value="contract">Contract</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-gray-300">Location</Label>
            <Input
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="e.g. Bangalore, India or Remote"
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#FFD700]"
            />
          </div>

          <div className={internship ? "hidden" : "grid grid-cols-1 gap-4 sm:grid-cols-2"}>
            <div className="space-y-2">
              <Label className="text-gray-300">Salary Min (₹)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">₹</span>
                <Input
                  type="number"
                  min="0"
                  value={salaryMin}
                  onChange={e => setSalaryMin(e.target.value)}
                  placeholder="e.g. 500000"
                  className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#FFD700] pl-7"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-gray-300">Salary Max (₹)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">₹</span>
                <Input
                  type="number"
                  min="0"
                  value={salaryMax}
                  onChange={e => setSalaryMax(e.target.value)}
                  placeholder="e.g. 1000000"
                  className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#FFD700] pl-7"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-gray-300">Experience Required</Label>
            <Input
              value={experienceRequired}
              onChange={e => setExperienceRequired(e.target.value)}
              placeholder="e.g. 2+ years in React development"
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#FFD700]"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-gray-300">Application Deadline</Label>
            <Input
              type="date"
              value={deadline}
              onChange={e => setDeadline(e.target.value)}
              min={new Date().toISOString().split("T")[0]}
              className="bg-white/5 border-white/10 text-white focus:border-[#FFD700]"
            />
          </div>

          {/* Skills Required */}
          <div className="space-y-2">
            <Label className="text-gray-300">Skills Required</Label>
            <div className="flex flex-wrap gap-2 mb-2">
              {skills.map(skill => (
                <Badge
                  key={skill}
                  className="bg-[#FFD700]/20 text-[#FFD700] border-[#FFD700]/30 flex items-center gap-1"
                >
                  {skill}
                  <button type="button" onClick={() => setSkills(prev => prev.filter(s => s !== skill))}>
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={skillInput}
                onChange={e => setSkillInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault()
                    addSkill(skillInput)
                  }
                }}
                placeholder="Add required skill (press Enter)"
                className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#FFD700]"
              />
              <Button
                type="button"
                onClick={() => addSkill(skillInput)}
                disabled={!skillInput.trim()}
                className="bg-white/10 hover:bg-white/20 text-white"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <VerificationPrompt />
          <div className="flex gap-4 pt-2">
            <Button
              type="submit"
              disabled={loading}
              className="bg-[#FFD700] hover:bg-[#FFD700]/90 text-black font-bold px-8"
            >
              {loading ? "Posting..." : internship ? "Post Internship" : "Post Job"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
              className="border-white/20 text-gray-300 hover:bg-white/10"
            >
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
