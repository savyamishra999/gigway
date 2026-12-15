import WorkspaceHeader from "@/components/layout/WorkspaceHeader"

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <><WorkspaceHeader />{children}</>
}
