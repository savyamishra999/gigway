import ModernNavbar from "@/components/layout/ModernNavbar"

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <><ModernNavbar moment={null} scope="workspace" />{children}</>
}
