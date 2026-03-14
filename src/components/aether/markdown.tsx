"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import remarkMath from "remark-math"
import remarkGemoji from "remark-gemoji"
import rehypeKatex from "rehype-katex"
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter"
import {
  oneDark,
  oneLight,
} from "react-syntax-highlighter/dist/esm/styles/prism"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { Copy, Check, Link as LinkIcon } from "lucide-react"

type MarkdownAstNode = {
  type?: string
  value?: string
  children?: MarkdownAstNode[]
  data?: {
    hName?: string
  }
}

function asAstNode(value: unknown): MarkdownAstNode | null {
  if (!value || typeof value !== "object") return null
  return value as MarkdownAstNode
}

function getChildren(node: MarkdownAstNode): MarkdownAstNode[] | undefined {
  return Array.isArray(node.children) ? node.children : undefined
}

function isTextNode(node: MarkdownAstNode | undefined): node is MarkdownAstNode & { type: "text"; value: string } {
  return node?.type === "text" && typeof node.value === "string"
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "") // Remove special chars
    .replace(/[\s_-]+/g, "-") // Replace spaces/underscores with -
    .replace(/^-+|-+$/g, "") // Remove leading/trailing dashes
}

function remarkHighlightEquals() {
  return (tree: unknown) => {
    function walk(nodeLike: unknown) {
      const node = asAstNode(nodeLike)
      if (!node) return

      const children = getChildren(node)
      if (!children) return

      for (let i = 0; i < children.length; i += 1) {
        const child = children[i]

        // Skip code blocks / inline code.
        if (child?.type === "code" || child?.type === "inlineCode") continue

        if (isTextNode(child)) {
          const value: string = child.value
          if (!value.includes("==")) continue

          const parts: MarkdownAstNode[] = []
          let pos = 0

          while (pos < value.length) {
            const start = value.indexOf("==", pos)
            if (start === -1) {
              const tail = value.slice(pos)
              if (tail) parts.push({ type: "text", value: tail })
              break
            }

            const before = value.slice(pos, start)
            if (before) parts.push({ type: "text", value: before })

            const end = value.indexOf("==", start + 2)
            if (end === -1) {
              // Unclosed ==... treat as plain text.
              parts.push({ type: "text", value: value.slice(start) })
              break
            }

            const highlighted = value.slice(start + 2, end)
            if (highlighted) {
              parts.push({
                type: "emphasis",
                children: [{ type: "text", value: highlighted }],
                data: { hName: "mark" },
              })
            } else {
              // Empty marker (====) -> keep literal.
              parts.push({ type: "text", value: "====" })
            }

            pos = end + 2
          }

          if (parts.length) {
            children.splice(i, 1, ...parts)
            i += parts.length - 1
            continue
          }
        }

        walk(child)
      }
    }

    walk(tree)
  }
}

function remarkSupSub() {
  return (tree: unknown) => {
    function splitDelimitedText(args: {
      value: string
      open: string
      close: string
      tag: "sup" | "sub"
    }): MarkdownAstNode[] {
      const { value, open, close, tag } = args
      const parts: MarkdownAstNode[] = []
      let pos = 0

      while (pos < value.length) {
        const start = value.indexOf(open, pos)
        if (start === -1) {
          const tail = value.slice(pos)
          if (tail) parts.push({ type: "text", value: tail })
          break
        }

        // For single-tilde subscript, avoid matching double tildes (~~) used for strikethrough.
        if (open === "~" && value[start + 1] === "~") {
          const chunk = value.slice(pos, start + 2)
          if (chunk) parts.push({ type: "text", value: chunk })
          pos = start + 2
          continue
        }

        const before = value.slice(pos, start)
        if (before) parts.push({ type: "text", value: before })

        const end = value.indexOf(close, start + open.length)
        if (end === -1) {
          parts.push({ type: "text", value: value.slice(start) })
          break
        }

        // Avoid matching ~~ for subscript (closing).
        if (close === "~" && value[end + 1] === "~") {
          parts.push({ type: "text", value: value.slice(start, end + 2) })
          pos = end + 2
          continue
        }

        const inner = value.slice(start + open.length, end)
        if (inner) {
          parts.push({
            type: "emphasis",
            children: [{ type: "text", value: inner }],
            data: { hName: tag },
          })
        } else {
          parts.push({ type: "text", value: open + close })
        }

        pos = end + close.length
      }

      return parts
    }

    function walk(nodeLike: unknown) {
      const node = asAstNode(nodeLike)
      if (!node) return
      const children = getChildren(node)
      if (!children) return

      for (let i = 0; i < children.length; i += 1) {
        const child = children[i]
        if (child?.type === "code" || child?.type === "inlineCode") continue

        if (isTextNode(child)) {
          const value: string = child.value
          if (!value.includes("^") && !value.includes("~")) continue

          // Apply ^...^ first, then ~...~.
          let parts: MarkdownAstNode[] = [{ type: "text", value }]

          const apply = (
            current: MarkdownAstNode[],
            open: string,
            close: string,
            tag: "sup" | "sub"
          ): MarkdownAstNode[] => {
            const next: MarkdownAstNode[] = []
            for (const p of current) {
              if (isTextNode(p)) {
                next.push(
                  ...splitDelimitedText({ value: p.value, open, close, tag })
                )
              } else {
                next.push(p)
              }
            }
            return next
          }

          parts = apply(parts, "^", "^", "sup")
          parts = apply(parts, "~", "~", "sub")

          // Only replace if we actually created tagged nodes.
          if (parts.some((p) => p.data?.hName === "sup" || p.data?.hName === "sub")) {
            children.splice(i, 1, ...parts)
            i += parts.length - 1
            continue
          }
        }

        walk(child)
      }
    }

    walk(tree)
  }
}

function remarkMathBackslashDelimiters() {
  // Convert \( ... \) and \[ ... \] to $...$ / $$...$$ so remark-math can parse it.
  return (tree: unknown) => {
    function walk(nodeLike: unknown) {
      const node = asAstNode(nodeLike)
      if (!node) return
      const children = getChildren(node)
      if (!children) return

      for (const child of children) {
        if (child?.type === "code" || child?.type === "inlineCode") continue
        if (isTextNode(child)) {
          child.value = child.value
            .replace(/\\\(([^]*?)\\\)/g, (_match: string, inner: string) => `$${inner}$`)
            .replace(/\\\[([^]*?)\\\]/g, (_match: string, inner: string) => `$$${inner}$$`)
        } else {
          walk(child)
        }
      }
    }

    walk(tree)
  }
}

function parseHlLines(className?: string): number[] {
  if (!className) return []

  // Add length check to prevent ReDoS
  if (className.length > 1000) return []

  // Match {hl_lines=["1", "3-5", "7"]} or hl_lines="1 3-5"
  // Use negated character class to prevent catastrophic backtracking
  const braceMatch = className.match(/hl_lines\s*=\s*\[([^\]]{1,500})\]/)
  if (braceMatch) {
    const lines = braceMatch[1]
      .replace(/["']/g, "")
      .split(",")
      .map((s) => s.trim())
      .flatMap((s) => {
        if (s.includes("-")) {
          const [start, end] = s.split("-").map(Number)
          // Limit range to prevent performance issues
          const maxRange = 100
          const safeEnd = Math.min(end, start + maxRange)
          const result: number[] = []
          for (let i = start; i <= safeEnd; i++) result.push(i)
          return result
        }
        return Number(s)
      })
      .filter((n) => Number.isFinite(n))
    return lines
  }

  // Match hl_lines="1 3-5" or hl_lines=1,3,5
  // Use negated character class to prevent catastrophic backtracking
  const simpleMatch = className.match(/hl_lines[=:]\s*([^\s,]{1,500})/)
  if (simpleMatch) {
    const lines = simpleMatch[1]
      .split(/[,\s]+/)
      .filter(Boolean)
      .flatMap((s) => {
        if (s.includes("-")) {
          const [start, end] = s.split("-").map(Number)
          // Limit range to prevent performance issues
          const maxRange = 100
          const safeEnd = Math.min(end, start + maxRange)
          const result: number[] = []
          for (let i = start; i <= safeEnd; i++) result.push(i)
          return result
        }
        return Number(s)
      })
      .filter((n) => Number.isFinite(n))
    return lines
  }

  return []
}

function CodeBlock({
  className,
  children,
  style,
}: {
  className?: string
  children: string
  style: Record<string, React.CSSProperties>
}) {
  const t = useTranslations("chat")

  const match = /language-(\w+)/.exec(className ?? "")
  const language = match?.[1]

  // Parse highlight lines from className
  const hlLines = React.useMemo(() => parseHlLines(className), [className])

  const [copied, setCopied] = React.useState(false)
  const code = children.replace(/\n$/, "")

  const { resolvedTheme } = useTheme()

  if (language === "mermaid") {
    return <MermaidBlock code={code} theme={resolvedTheme === "dark" ? "dark" : "default"} />
  }

  return (
    <div className="group relative overflow-hidden rounded-lg border bg-muted">
      <div className="absolute right-2 top-2 z-10 flex items-center gap-2">
        {hlLines.length > 0 && (
          <span className="rounded bg-muted-foreground/20 px-1.5 py-0.5 text-xs text-muted-foreground">
            {hlLines.length} line{hlLines.length > 1 ? "s" : ""}
          </span>
        )}
        <Button
          type="button"
          size="icon-sm"
          variant="secondary"
          className="opacity-100 md:opacity-0 md:group-hover:opacity-100 active:scale-95"
          onClick={async () => {
            await navigator.clipboard.writeText(code)
            setCopied(true)
            window.setTimeout(() => setCopied(false), 2000)
          }}
          aria-label={copied ? t("copied") : t("copyCode")}
        >
          {copied ? <Check /> : <Copy />}
        </Button>
      </div>

      <SyntaxHighlighter
        language={language}
        style={style}
        customStyle={{
          margin: 0,
          background: "transparent",
        }}
        codeTagProps={{
          style: {
            fontFamily: "inherit",
          },
        }}
        wrapLongLines
        hlLines={hlLines}
        lineProps={(lineNumber) => {
          const isHighlighted = hlLines.includes(lineNumber)
          return {
            className: isHighlighted ? "code-line-highlighted" : undefined,
          }
        }}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  )
}

function MermaidBlock({
  code,
  theme,
}: {
  code: string
  theme: "default" | "dark"
}) {
  const containerRef = React.useRef<HTMLDivElement | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let cancelled = false

    ;(async () => {
      try {
        setError(null)

        const mermaidMod = await import("mermaid")
        const mermaid = mermaidMod.default

        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme,
        })

        const id = `mmd-${Math.random().toString(36).slice(2)}`
        const rendered = await mermaid.render(id, code)
        const svg = typeof rendered === "string" ? rendered : rendered.svg

        if (cancelled) return
        if (containerRef.current) {
          containerRef.current.innerHTML = svg
        }
      } catch (e) {
        if (cancelled) return
        const msg = e instanceof Error ? e.message : "Failed to render Mermaid diagram"
        setError(msg)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [code, theme])

  return (
    <div className="overflow-x-auto rounded-lg border bg-background p-3">
      {error ? (
        <pre className="whitespace-pre-wrap text-xs text-muted-foreground">
          {error}
        </pre>
      ) : (
        <div ref={containerRef} />
      )}
    </div>
  )
}

export const Markdown = React.memo(function Markdown({ content }: { content: string }) {
  const { resolvedTheme } = useTheme()
  const syntaxStyle = resolvedTheme === "light" ? oneLight : oneDark

  return (
    <div className="space-y-3 text-sm leading-6">
      <ReactMarkdown
        // Keep raw HTML disabled for safety.
        remarkPlugins={[
          remarkGfm,
          remarkMathBackslashDelimiters,
          remarkMath,
          remarkGemoji,
          remarkHighlightEquals,
          remarkSupSub,
        ]}
        rehypePlugins={[rehypeKatex]}
        components={{
          h1({ children, ...props }) {
            const id = props.id || slugify(String(children))
            return (
              <h1 className="group flex items-center gap-2 text-xl font-semibold leading-7">
                <a id={id} href={`#${id}`} className="anchor-link" />
                {children}
                <a href={`#${id}`} className="anchor-icon opacity-0 group-hover:opacity-100 transition-opacity" aria-label="Link to heading">
                  <LinkIcon className="h-4 w-4" />
                </a>
              </h1>
            )
          },
          h2({ children, ...props }) {
            const id = props.id || slugify(String(children))
            return (
              <h2 className="group flex items-center gap-2 text-lg font-semibold leading-7">
                <a id={id} href={`#${id}`} className="anchor-link" />
                {children}
                <a href={`#${id}`} className="anchor-icon opacity-0 group-hover:opacity-100 transition-opacity" aria-label="Link to heading">
                  <LinkIcon className="h-4 w-4" />
                </a>
              </h2>
            )
          },
          h3({ children, ...props }) {
            const id = props.id || slugify(String(children))
            return (
              <h3 className="group flex items-center gap-2 text-base font-semibold leading-7">
                <a id={id} href={`#${id}`} className="anchor-link" />
                {children}
                <a href={`#${id}`} className="anchor-icon opacity-0 group-hover:opacity-100 transition-opacity" aria-label="Link to heading">
                  <LinkIcon className="h-4 w-4" />
                </a>
              </h3>
            )
          },
          h4({ children, ...props }) {
            const id = props.id || slugify(String(children))
            return (
              <h4 className="group flex items-center gap-2 text-sm font-semibold leading-6">
                <a id={id} href={`#${id}`} className="anchor-link" />
                {children}
                <a href={`#${id}`} className="anchor-icon opacity-0 group-hover:opacity-100 transition-opacity" aria-label="Link to heading">
                  <LinkIcon className="h-4 w-4" />
                </a>
              </h4>
            )
          },
          h5({ children, ...props }) {
            const id = props.id || slugify(String(children))
            return (
              <h5 className="group flex items-center gap-2 text-sm font-semibold leading-6">
                <a id={id} href={`#${id}`} className="anchor-link" />
                {children}
                <a href={`#${id}`} className="anchor-icon opacity-0 group-hover:opacity-100 transition-opacity" aria-label="Link to heading">
                  <LinkIcon className="h-4 w-4" />
                </a>
              </h5>
            )
          },
          h6({ children, ...props }) {
            const id = props.id || slugify(String(children))
            return (
              <h6 className="group flex items-center gap-2 text-sm font-semibold leading-6 text-muted-foreground">
                <a id={id} href={`#${id}`} className="anchor-link" />
                {children}
                <a href={`#${id}`} className="anchor-icon opacity-0 group-hover:opacity-100 transition-opacity" aria-label="Link to heading">
                  <LinkIcon className="h-4 w-4" />
                </a>
              </h6>
            )
          },
          p({ children }) {
            return <p className="text-sm leading-6">{children}</p>
          },
          hr() {
            return <hr className="my-3 border-muted-foreground/20" />
          },
          ul({ children }) {
            return <ul className="ml-5 list-disc space-y-1">{children}</ul>
          },
          ol({ children }) {
            return <ol className="ml-5 list-decimal space-y-1">{children}</ol>
          },
          li({ children }) {
            return <li className="leading-6">{children}</li>
          },
          input({ checked, type, ...props }) {
            // Task list checkboxes (GFM). Render as non-interactive UI.
            if (type === "checkbox") {
              return (
                <input
                  type="checkbox"
                  checked={Boolean(checked)}
                  readOnly
                  disabled
                  className="mr-2 align-middle"
                  {...props}
                />
              )
            }
            return <input type={type} {...props} />
          },
          del({ children }) {
            return <del className="opacity-80">{children}</del>
          },
          mark({ children }) {
            return (
              <mark className="rounded bg-accent px-1 py-0.5 text-accent-foreground">
                {children}
              </mark>
            )
          },
          sup({ children }) {
            return <sup className="align-super text-xs">{children}</sup>
          },
          sub({ children }) {
            return <sub className="align-sub text-xs">{children}</sub>
          },
          a({ href, children }) {
            return (
              <a
                href={href}
                className="underline underline-offset-4"
                target="_blank"
                rel="noopener noreferrer"
              >
                {children}
              </a>
            )
          },
          img({ src, alt }) {
            // Plain <img> is allowed (no raw HTML). Keep it responsive.
            if (!src) return null
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={src}
                alt={alt ?? ""}
                loading="lazy"
                className="max-h-[420px] w-auto max-w-full rounded-lg border"
              />
            )
          },
          blockquote({ children }) {
            return (
              <blockquote className="border-l-2 pl-4 text-muted-foreground">
                {children}
              </blockquote>
            )
          },
          section({ children, ...props }) {
            // Footnotes produced by remark-gfm often render as <section data-footnotes>...
            if (Object.prototype.hasOwnProperty.call(props, "data-footnotes")) {
              return (
                <section className="mt-4 rounded-lg border bg-muted/20 p-3" {...props}>
                  <div className="mb-2 text-xs font-medium text-muted-foreground">Footnotes</div>
                  <div className="text-sm">{children}</div>
                </section>
              )
            }
            return <section {...props}>{children}</section>
          },
          dl({ children }) {
            return <dl className="space-y-2">{children}</dl>
          },
          dt({ children }) {
            return <dt className="font-medium">{children}</dt>
          },
          dd({ children }) {
            return <dd className="ml-4 text-muted-foreground">{children}</dd>
          },
          table({ children }) {
            return (
              <div className="w-full overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[400px] text-left text-sm">{children}</table>
              </div>
            )
          },
          thead({ children }) {
            return <thead className="bg-muted/50 sticky top-0 z-10">{children}</thead>
          },
          tbody({ children }) {
            return <tbody className="divide-y divide-border/50">{children}</tbody>
          },
          tr({ children }) {
            return <tr className="transition-colors hover:bg-muted/30">{children}</tr>
          },
          th({ children }) {
            return <th className="px-3 py-2.5 font-semibold">{children}</th>
          },
          td({ children }) {
            return <td className="px-3 py-2.5 align-top">{children}</td>
          },
          code({ className, children, ...props }) {
            const text = String(children)
            const isBlock = Boolean(className)
            if (!isBlock) {
              return (
                <code
                  className="rounded bg-muted px-1 py-0.5 font-mono text-sm"
                  {...props}
                >
                  {children}
                </code>
              )
            }

            return <CodeBlock className={className} style={syntaxStyle}>{text}</CodeBlock>
          },
          pre({ children }) {
            return <>{children}</>
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
})
