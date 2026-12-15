import ModernNavbar from "@/components/layout/ModernNavbar"

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-brand-ivory">
    <ModernNavbar scope="auth" />
    {children}
  </div>
}
