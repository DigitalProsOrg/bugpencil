export type Category = 'environment' | 'performance' | 'interactions' | 'network' | 'console' | 'errors' | 'metadata'
export type Diagnostics = Partial<Record<Category, unknown>>
export interface Report {
  version: 1
  id: string
  createdAt: string
  title?: string
  actual: string
  expected?: string
  diagnostics: Diagnostics
  screenshot?: { name: 'screenshot.png'; width: number; height: number; bytes: number }
}
export interface Appearance {
  position?: 'top-left' | 'top-right' | 'middle-left' | 'middle-right' | 'bottom-left' | 'bottom-right'
  variant?: 'tab' | 'button' | 'icon'
  icon?: 'pencil' | 'bug' | 'message'
  size?: 'small' | 'medium' | 'large'
  offset?: number
  radius?: number
  shadow?: boolean
  label?: string
  background?: string
  textColor?: string
  color?: string
}
export interface Options extends Appearance {
  /** Public, browser-accessible URL. Use a server for secret integrations. */
  endpoint: string
  /** A host-owned API client can send the reviewed multipart body. Reject on failure. */
  submit?: (body: FormData, signal: AbortSignal) => Promise<void>
  /** Overrides at widths up to 650 CSS pixels. */
  mobile?: Appearance
  /** Selector for a fixed element such as a chat dock. */
  avoid?: string
  mask?: string
  exclude?: () => boolean
  categories?: Category[]
  /** Return only explicitly safe data. Omit private identifiers and credentials. */
  metadata?: () => Record<string, string | number | boolean>
  /** Map a pathname to a safe route template. No raw URLs collected by default. */
  route?: (pathname: string) => string | undefined
  /** Supply an allowlist for diagnostic text. Return undefined to discard. */
  filterText?: (source: 'console' | 'error' | 'stack' | 'title', text: string) => string | undefined
  /** Extract safe fields from short same-origin JSON fetch payloads. */
  filterBody?: (direction: 'request' | 'response', pathname: string, json: unknown) => Record<string, string | number | boolean> | undefined
  maxBytes?: number
  timeoutMs?: number
  /** Local review only. No HTTP request is made when this callback is provided. */
  preview?: (report: Report, image?: Blob) => void
}
