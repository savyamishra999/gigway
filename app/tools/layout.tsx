import WorkspaceHeader from "@/components/layout/WorkspaceHeader"

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return <><WorkspaceHeader tools />{children}</>
}
